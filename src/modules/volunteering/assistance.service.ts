import {
  Injectable,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { DatabaseService } from '../../database/database.module.js';
import { PlanTaskAccess, taskSelect } from '../plans/access.js';
import { WorkspaceEvents } from '../workspaces/events.js';
import { AssistanceInvalidation } from '../workspaces/assistance-invalidation.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import type { PageInput } from '../workspaces/dto.js';
import type { RequestHelpInput } from './dto.js';
@Injectable()
export class AssistanceClock {
  now() {
    return new Date();
  }
}
export const assistanceSelect = {
  id: true,
  workspaceId: true,
  taskId: true,
  requestedByUserId: true,
  helperUserId: true,
  status: true,
  version: true,
  helperRespondedAt: true,
  reviewStartsAt: true,
  autoApproveAt: true,
  remindedAt: true,
  reviewedAt: true,
  reviewedByUserId: true,
  resolvedAt: true,
  createdAt: true,
} as const;
type Assistance = Prisma.TaskAssistanceRequestGetPayload<{
  select: typeof assistanceSelect;
}>;
@Injectable()
export class AssistanceService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: PlanTaskAccess,
    private readonly events: WorkspaceEvents,
    private readonly invalidation: AssistanceInvalidation,
    private readonly clock: AssistanceClock,
  ) {}
  claim(c: CustomerContext, w: string, p: string, t: string, version: number) {
    return this.access.run(c, w, true, async (tx) => {
      await this.access.plan(tx, w, p);
      const task = await this.access.task(tx, w, p, t);
      this.access.version(task.version, version);
      const row = await tx.task.findUniqueOrThrow({
        where: { id: t },
        select: { everAssigned: true },
      });
      const history = await tx.auditEvent.findFirst({
        where: {
          workspaceId: w,
          entityType: 'Task',
          entityId: t,
          action: {
            in: [
              'TASK_ASSIGNED',
              'TASK_REASSIGNED',
              'TASK_VOLUNTEERED',
              'TASK_UNASSIGNED_ON_DEPARTURE',
              'TASK_UNASSIGNED_ON_RESTORE',
            ],
          },
        },
        select: { id: true },
      });
      if (task.assigneeUserId || row.everAssigned !== false || history)
        throw new ConflictException();
      const updated = await tx.task.update({
        where: { id: t },
        data: {
          assigneeUserId: c.userId,
          assignmentSource: 'VOLUNTEERED',
          version: { increment: 1 },
        },
        select: taskSelect,
      });
      await this.events.record(
        tx,
        w,
        c.userId,
        'TASK_VOLUNTEERED',
        'Task',
        t,
        [task.createdById],
        { assigneeUserId: c.userId },
      );
      const collabs = await tx.taskCollaborator.findMany({
        where: {
          taskId: t,
          removedAt: null,
          membership_userId: { status: 'ACTIVE' },
        },
        select: { userId: true },
        orderBy: { userId: 'asc' },
      });
      return { ...updated, collaboratorUserIds: collabs.map((r) => r.userId) };
    });
  }
  async reviewers(tx: Prisma.TransactionClient, w: string, creator: string) {
    return (
      await tx.workspaceMember.findMany({
        where: {
          workspaceId: w,
          status: 'ACTIVE',
          user: {
            status: 'ACTIVE',
            emailVerifiedAt: { not: null },
            deletedAt: null,
          },
          OR: [{ userId: creator }, { role: { in: ['OWNER', 'ADMIN'] } }],
        },
        select: { userId: true },
        orderBy: { userId: 'asc' },
      })
    ).map((r) => r.userId);
  }
  async valid(tx: Prisma.TransactionClient, r: Assistance) {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id IN (${r.requestedByUserId}::uuid,${r.helperUserId}::uuid) ORDER BY id FOR SHARE`;
    const task = await tx.task.findFirst({
      where: { id: r.taskId, workspaceId: r.workspaceId },
      include: { plan: { include: { workspace: true } } },
    });
    if (
      !task ||
      task.deletedAt ||
      task.plan.deletedAt ||
      task.plan.archivedAt ||
      task.plan.workspace.status !== 'ACTIVE' ||
      task.assigneeUserId !== r.requestedByUserId
    )
      return false;
    const count = await tx.workspaceMember.count({
      where: {
        workspaceId: r.workspaceId,
        userId: { in: [r.requestedByUserId, r.helperUserId] },
        status: 'ACTIVE',
        user: {
          status: 'ACTIVE',
          emailVerifiedAt: { not: null },
          deletedAt: null,
        },
      },
    });
    return count === 2;
  }
  async event(
    tx: Prisma.TransactionClient,
    r: Assistance,
    actor: string | null,
    kind: string,
    recipients: string[],
    extra: Prisma.InputJsonObject = {},
  ) {
    await this.events.record(
      tx,
      r.workspaceId,
      actor,
      kind,
      'TaskAssistanceRequest',
      r.id,
      recipients,
      { actorType: actor ? 'CUSTOMER' : 'SYSTEM', ...extra },
    );
  }
  request(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    input: RequestHelpInput,
  ) {
    return this.access.run(c, w, true, async (tx) => {
      await this.access.plan(tx, w, p);
      const task = await this.access.task(tx, w, p, t);
      this.access.version(task.version, input.version);
      if (task.assigneeUserId !== c.userId) throw new ForbiddenException();
      if (input.helperUserId === c.userId) throw new ConflictException();
      await this.access.eligible(tx, w, input.helperUserId);
      if (
        await tx.taskCollaborator.findFirst({
          where: { taskId: t, userId: input.helperUserId, removedAt: null },
        })
      )
        throw new ConflictException();
      if (
        await tx.taskAssistanceRequest.findFirst({
          where: {
            taskId: t,
            helperUserId: input.helperUserId,
            status: {
              in: [
                'PENDING_HELPER',
                'PENDING_APPROVAL',
                'APPROVED',
                'AUTO_APPROVED',
              ],
            },
          },
        })
      )
        throw new ConflictException();
      const r = await tx.taskAssistanceRequest.create({
        data: {
          workspaceId: w,
          taskId: t,
          requestedByUserId: c.userId,
          helperUserId: input.helperUserId,
          requestMessage: input.requestMessage,
        },
        select: assistanceSelect,
      });
      await this.event(tx, r, c.userId, 'ASSISTANCE_REQUESTED', [c.userId]);
      await this.event(tx, r, c.userId, 'ASSISTANCE_HELPER_INVITED', [
        r.helperUserId,
      ]);
      return r;
    });
  }
  read(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    page: PageInput,
    id?: string,
  ) {
    return this.access.run(c, w, false, async (tx) => {
      await this.access.plan(tx, w, p, 'read');
      await this.access.task(tx, w, p, t);
      if (id) {
        const r = await tx.taskAssistanceRequest.findFirst({
          where: { id, workspaceId: w, taskId: t },
          select: assistanceSelect,
        });
        if (!r) throw new NotFoundException();
        return r;
      }
      const rows = await tx.taskAssistanceRequest.findMany({
        where: {
          workspaceId: w,
          taskId: t,
          ...(page.cursor ? { id: { gt: page.cursor } } : {}),
        },
        select: assistanceSelect,
        orderBy: { id: 'asc' },
        take: page.limit + 1,
      });
      return {
        items: rows.slice(0, page.limit),
        nextCursor: rows.length > page.limit ? rows[page.limit - 1].id : null,
      };
    });
  }
  decision(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    id: string,
    version: number,
    action: 'accept' | 'decline' | 'approve' | 'reject' | 'cancel',
    reason?: string | null,
  ) {
    return this.access
      .run(c, w, true, async (tx, role) => {
        await this.access.plan(tx, w, p);
        const task = await this.access.task(tx, w, p, t);
        const r = await tx.taskAssistanceRequest.findFirst({
          where: { id, workspaceId: w, taskId: t },
          select: assistanceSelect,
        });
        if (!r) throw new NotFoundException();
        if (action === 'accept' || action === 'decline') {
          if (r.helperUserId !== c.userId) throw new ForbiddenException();
        } else if (action === 'cancel') {
          if (
            c.userId !== r.requestedByUserId &&
            c.userId !== r.helperUserId &&
            task.createdById !== c.userId &&
            !this.access.admin(role)
          )
            throw new ForbiddenException();
        } else this.access.creator(role, task.createdById, c.userId);
        this.access.version(r.version, version);
        if (r.status !== 'PENDING_HELPER' && r.status !== 'PENDING_APPROVAL')
          throw new ConflictException();
        if (!(await this.valid(tx, r))) {
          await this.invalidation.pending(tx, w, c.userId, { id });
          return { invalid: true as const };
        }
        const now = this.clock.now();
        if (action === 'accept') {
          if (r.status !== 'PENDING_HELPER') throw new ConflictException();
          const updated = await tx.taskAssistanceRequest.update({
            where: { id },
            data: {
              status: 'PENDING_APPROVAL',
              helperRespondedAt: now,
              reviewStartsAt: now,
              autoApproveAt: new Date(now.getTime() + 86400000),
              version: { increment: 1 },
            },
            select: assistanceSelect,
          });
          await this.event(
            tx,
            updated,
            c.userId,
            'ASSISTANCE_HELPER_ACCEPTED',
            [r.requestedByUserId],
          );
          await this.event(
            tx,
            updated,
            c.userId,
            'ASSISTANCE_REVIEW_REQUESTED',
            await this.reviewers(tx, w, task.createdById),
          );
          return updated;
        }
        if (action === 'approve' || action === 'reject') {
          if (r.status !== 'PENDING_APPROVAL') throw new ConflictException();
          return this.resolve(
            tx,
            r,
            c.userId,
            action === 'approve' ? 'APPROVED' : 'REJECTED',
            reason,
          );
        }
        if (action === 'decline' && r.status !== 'PENDING_HELPER')
          throw new ConflictException();
        const updated = await tx.taskAssistanceRequest.update({
          where: { id },
          data: {
            status: action === 'decline' ? 'DECLINED' : 'CANCELLED',
            ...(action === 'decline' ? { helperRespondedAt: now } : {}),
            resolvedAt: now,
            version: { increment: 1 },
          },
          select: assistanceSelect,
        });
        await this.event(
          tx,
          updated,
          c.userId,
          action === 'decline'
            ? 'ASSISTANCE_HELPER_DECLINED'
            : 'ASSISTANCE_CANCELLED',
          [r.requestedByUserId, r.helperUserId],
        );
        return updated;
      })
      .then((result) => {
        if ('invalid' in result) throw new ConflictException();
        return result;
      });
  }
  async resolve(
    tx: Prisma.TransactionClient,
    r: Assistance,
    actor: string | null,
    status: 'APPROVED' | 'REJECTED' | 'AUTO_APPROVED',
    reason?: string | null,
  ) {
    const now = this.clock.now();
    const updated = await tx.taskAssistanceRequest.update({
      where: { id: r.id },
      data: {
        status,
        reviewedByUserId: actor,
        reviewedAt: actor ? now : null,
        reviewReason: reason,
        resolvedAt: now,
        version: { increment: 1 },
      },
      select: assistanceSelect,
    });
    if (status !== 'REJECTED') {
      const old = await tx.taskCollaborator.findUnique({
        where: { taskId_userId: { taskId: r.taskId, userId: r.helperUserId } },
      });
      if (!old || old.removedAt) {
        await tx.taskCollaborator.upsert({
          where: {
            taskId_userId: { taskId: r.taskId, userId: r.helperUserId },
          },
          create: {
            workspaceId: r.workspaceId,
            taskId: r.taskId,
            userId: r.helperUserId,
            addedByUserId: actor ?? r.requestedByUserId,
          },
          update: {
            removedAt: null,
            addedByUserId: actor ?? r.requestedByUserId,
          },
        });
        await tx.task.update({
          where: { id: r.taskId },
          data: { version: { increment: 1 } },
        });
      }
    }
    await this.event(
      tx,
      updated,
      actor,
      'ASSISTANCE_' + status,
      [r.requestedByUserId, r.helperUserId],
      status === 'REJECTED' ? { message: 'Assistance request declined.' } : {},
    );
    return updated;
  }
  async batch(after?: string) {
    return this.db.taskAssistanceRequest.findMany({
      where: {
        status: { in: ['PENDING_HELPER', 'PENDING_APPROVAL'] },
        ...(after ? { id: { gt: after } } : {}),
      },
      orderBy: { id: 'asc' },
      take: 100,
      select: { id: true, workspaceId: true, taskId: true },
    });
  }
  async process(id: string, w: string, t: string) {
    return this.access.background(w, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: t, workspaceId: w },
        include: { plan: { include: { workspace: true } } },
      });
      if (!task) return;
      // Existing frozen-child guard remains authoritative. API lifecycle hooks cancel before freeze.
      if (task.deletedAt || task.plan.archivedAt || task.plan.deletedAt) return;
      await tx.$queryRaw`SELECT id FROM "Plan" WHERE id=${task.planId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "Task" WHERE id=${t}::uuid FOR UPDATE`;
      const r = await tx.taskAssistanceRequest.findFirst({
        where: { id, workspaceId: w, taskId: t },
        select: assistanceSelect,
      });
      if (!r || !['PENDING_HELPER', 'PENDING_APPROVAL'].includes(r.status))
        return;
      if (!(await this.valid(tx, r))) {
        await this.invalidation.pending(tx, w, null, { id });
        return;
      }
      if (
        r.status !== 'PENDING_APPROVAL' ||
        !r.helperRespondedAt ||
        !r.reviewStartsAt ||
        !r.autoApproveAt
      )
        return;
      const capture = await this.access.compatibilityCapture(
        tx,
        [r.requestedByUserId, r.helperUserId],
        w,
      );
      await this.access.compatibilityRecheck(tx, capture);
      const now = this.clock.now();
      if (r.autoApproveAt <= now) {
        // SQL's own clock guard prevents early approval even with a skewed application host.
        const [{ now: databaseNow }] = await tx.$queryRaw<
          Array<{ now: Date }>
        >`SELECT clock_timestamp() AS now`;
        if (r.autoApproveAt <= databaseNow)
          await this.resolve(tx, r, null, 'AUTO_APPROVED');
      } else if (
        !r.remindedAt &&
        now.getTime() >= r.autoApproveAt.getTime() - 14400000
      ) {
        const updated = await tx.taskAssistanceRequest.update({
          where: { id },
          data: { remindedAt: now, version: { increment: 1 } },
          select: assistanceSelect,
        });
        await this.event(
          tx,
          updated,
          null,
          'ASSISTANCE_REVIEW_REMINDER',
          await this.reviewers(tx, w, task.createdById),
        );
      }
    });
  }
}
