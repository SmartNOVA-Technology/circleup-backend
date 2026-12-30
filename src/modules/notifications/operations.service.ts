import {
  Injectable,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.module.js';
import type { ManagementContext } from '../management-auth/management-auth.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
@Injectable()
export class DeliveryOperations {
  constructor(private readonly db: DatabaseService) {}
  async audit(
    tx: Prisma.TransactionClient,
    data: Prisma.ManagementAuditEventUncheckedCreateInput,
  ) {
    await tx.managementAuditEvent.create({ data });
  }
  private run<T>(
    c: ManagementContext,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "ManagementStaff" WHERE id=${c.staffId}::uuid FOR SHARE`;
      const session = await tx.managementSession.findUnique({
        where: { id: c.sessionId },
        include: { staff: true },
      });
      if (
        !session ||
        session.staffId !== c.staffId ||
        session.revokedAt ||
        session.rotatedAt ||
        session.expiresAt <= new Date() ||
        session.staff.role !== 'SUPER_ADMIN' ||
        session.staff.status !== 'ACTIVE' ||
        session.staff.disabledAt ||
        session.staff.mustChangePassword ||
        !session.staff.mfaEnrolledAt ||
        !session.staff.emailVerifiedAt
      )
        throw new ForbiddenException();
      return fn(tx);
    });
  }
  health(c: ManagementContext) {
    return this.run(c, async (tx) => {
      const rows = await tx.outboxEvent.groupBy({
        by: ['status'],
        _count: { _all: true },
      });
      const n = (s: string) =>
        rows.find((r) => r.status === s)?._count._all ?? 0;
      await this.audit(tx, {
        actorStaffId: c.staffId,
        action: 'OUTBOX_DIAGNOSTICS_READ',
        targetType: 'OutboxEvent',
        outcome: 'SUCCESS',
      });
      return {
        pending: n('PENDING'),
        retry: n('RETRY'),
        processing: n('PROCESSING'),
        dead: n('DEAD'),
        overdue: await tx.outboxEvent.count({
          where: {
            OR: [
              {
                status: { in: ['PENDING', 'RETRY'] },
                availableAt: { lt: new Date(Date.now() - 60000) },
              },
              { status: 'PROCESSING', leaseUntil: { lt: new Date() } },
            ],
          },
        }),
      };
    });
  }
  replay(c: ManagementContext, id: string, purposeCode: string) {
    return this.run(c, async (tx) => {
      await tx.$queryRaw`SELECT id FROM "OutboxEvent" WHERE id=${id}::uuid FOR UPDATE`;
      const job = await tx.outboxEvent.findUnique({ where: { id } });
      if (!job) throw new NotFoundException();
      if (job.status !== 'DEAD') throw new ConflictException();
      if (job.notificationId) {
        const n = await tx.notification.findUniqueOrThrow({
          where: { id: job.notificationId },
        });
        if (n.retiredAt) throw new ConflictException();
        await tx.notification.update({
          where: { id: n.id },
          data: { emailState: 'PENDING' },
        });
      }
      const result = await tx.outboxEvent.update({
        where: { id },
        data: {
          status: 'PENDING',
          attempts: 0,
          availableAt: new Date(),
          leaseToken: null,
          leaseUntil: null,
          lastErrorCode: null,
          replayCount: { increment: 1 },
        },
        select: {
          id: true,
          status: true,
          attempts: true,
          lastErrorCode: true,
          availableAt: true,
        },
      });
      await this.audit(tx, {
        actorStaffId: c.staffId,
        action: 'OUTBOX_REPLAYED',
        targetType: 'OutboxEvent',
        targetId: id,
        purposeCode,
        outcome: 'SUCCESS',
      });
      return result;
    });
  }
  retire(c: ManagementContext, id: string, purposeCode: string) {
    return this.run(c, async (tx) => {
      const n = await tx.notification.findUnique({ where: { id } });
      if (!n) throw new NotFoundException();
      if (
        await tx.legalHold.findFirst({
          where: { subjectUserId: n.userId, status: 'ACTIVE' },
          select: { id: true },
        })
      )
        throw new ConflictException();
      if (!n.retiredAt)
        await tx.notification.update({
          where: { id },
          data: { retiredAt: new Date() },
        });
      await this.audit(tx, {
        actorStaffId: c.staffId,
        action: 'NOTIFICATION_RETIRED',
        targetType: 'Notification',
        targetId: id,
        purposeCode,
        outcome: 'SUCCESS',
      });
      return { count: n.retiredAt ? 0 : 1 };
    });
  }
}
