import { LifecycleCompatibility } from '../../database/lifecycle-compatibility.js';
import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../database/database.module.js';
import type { Prisma, OutboxEvent } from '../../generated/prisma/client.js';
import { NotificationEmail, DeliveryFailure } from './email.js';
import { knownKind, category, optionalEmail, templates } from './policy.js';
@Injectable()
export class DeliveryClock {
  now() {
    return new Date();
  }
  random() {
    return Math.random();
  }
}
@Injectable()
export class OutboxWorker {
  constructor(
    private readonly db: DatabaseService,
    private readonly email: NotificationEmail,
    private readonly clock: DeliveryClock,
    private readonly compatibility: LifecycleCompatibility,
  ) {}
  async claim() {
    return this.db.$transaction(async (tx) => {
      const now = this.clock.now();
      const rows = await tx.$queryRaw<
        OutboxEvent[]
      >`SELECT * FROM "OutboxEvent" WHERE ((status IN ('PENDING','RETRY') AND "availableAt"<=${now}) OR (status='PROCESSING' AND "leaseUntil"<=${now})) ORDER BY "availableAt",id LIMIT 1 FOR UPDATE SKIP LOCKED`;
      const row = rows[0];
      if (!row) return null;
      if (row.attempts >= 5) {
        await tx.outboxEvent.update({
          where: { id: row.id },
          data: {
            status: 'DEAD',
            leaseToken: null,
            leaseUntil: null,
            lastErrorCode: 'LEASE_EXHAUSTED',
          },
        });
        if (row.notificationId)
          await tx.notification.update({
            where: { id: row.notificationId },
            data: { emailState: 'DEAD' },
          });
        return null;
      }
      return tx.outboxEvent.update({
        where: { id: row.id },
        data: {
          status: 'PROCESSING',
          leaseToken: randomUUID(),
          leaseUntil: new Date(now.getTime() + 30000),
          attempts: { increment: 1 },
        },
      });
    });
  }
  async owned(tx: Prisma.TransactionClient, job: OutboxEvent) {
    await tx.$queryRaw`SELECT id FROM "OutboxEvent" WHERE id=${job.id}::uuid FOR UPDATE`;
    return tx.outboxEvent.findFirst({
      where: { id: job.id, status: 'PROCESSING', leaseToken: job.leaseToken },
    });
  }
  private complete(tx: Prisma.TransactionClient, id: string) {
    return tx.outboxEvent.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        processedAt: this.clock.now(),
        leaseToken: null,
        leaseUntil: null,
        lastErrorCode: null,
      },
    });
  }
  async fanout(job: OutboxEvent) {
    return this.db.$transaction(async (tx) => {
      if (!(await this.owned(tx, job))) return;
      if (!knownKind(job.kind))
        throw new DeliveryFailure('UNSUPPORTED_EVENT', false);
      const recipients = await tx.notification.findMany({
        where: { eventId: job.id },
        select: { id: true },
      });
      // Legacy records retain their original state; no migration-triggered external email blast.
      for (const n of recipients)
        await tx.outboxEvent.upsert({
          where: { dedupeKey: `notification:${n.id}:EMAIL` },
          create: {
            kind: 'NOTIFICATION_EMAIL',
            availableAt: this.clock.now(),
            channel: 'EMAIL',
            notificationId: n.id,
            dedupeKey: `notification:${n.id}:EMAIL`,
            safePayload: {},
          },
          update: {},
        });
      await this.complete(tx, job.id);
    });
  }
  async prepare(job: OutboxEvent) {
    return this.db.$transaction(async (tx) => {
      if (!(await this.owned(tx, job))) return null;
      const n = await tx.notification.findUniqueOrThrow({
        where: { id: job.notificationId! },
        include: {
          user: {
            select: {
              emailNormalized: true,
              status: true,
              emailVerifiedAt: true,
              deletedAt: true,
              notificationSettings: true,
            },
          },
        },
      });
      const capture = await this.compatibility.capture(tx, [n.userId]);
      let skip: string | null = null;
      if (n.retiredAt) skip = 'RETIRED';
      else if (
        n.user.status !== 'ACTIVE' ||
        !n.user.emailVerifiedAt ||
        n.user.deletedAt
      )
        skip = 'INELIGIBLE';
      else if (!optionalEmail(n.kind, n.user.notificationSettings))
        skip = 'SUPPRESSED';
      else if (n.kind === 'CUSTOMER_PASSWORD_RESET') skip = 'LEGACY'; // Existing compatible security-change email remains on its established path.
      // Chat categories are in-app/realtime only pending external dispatch policy approval.
      if (
        n.kind.startsWith('MODERATION_') ||
        n.kind.startsWith('TASK_COMMENT_') ||
        n.kind.startsWith('FILE_') ||
        n.kind.startsWith('CHAT_') ||
        n.kind.startsWith('DM_')
      )
        skip = 'SUPPRESSED';
      if (!knownKind(n.kind))
        throw new DeliveryFailure('UNSUPPORTED_TEMPLATE', false);
      if (n.kind === 'ASSISTANCE_REVIEW_REMINDER') {
        const payload = n.safePayload as Record<string, unknown>;
        const request =
          typeof payload.entityId === 'string'
            ? await tx.taskAssistanceRequest.findUnique({
                where: { id: payload.entityId },
                include: {
                  task: { include: { plan: { include: { workspace: true } } } },
                },
              })
            : null;
        if (
          !request ||
          request.status !== 'PENDING_APPROVAL' ||
          !request.autoApproveAt ||
          request.autoApproveAt <= this.clock.now() ||
          request.task.deletedAt ||
          request.task.plan.archivedAt ||
          request.task.plan.deletedAt ||
          request.task.plan.workspace.status !== 'ACTIVE'
        )
          skip = 'SUPPRESSED';
      }
      const current = await this.compatibility.recheck(tx, capture);
      if (
        current?.accounts.some(
          (a) =>
            a.userStatus !== 'ACTIVE' ||
            a.deletedAt !== null ||
            !a.emailVerifiedAt,
        )
      )
        skip = 'INELIGIBLE';
      if (skip) {
        await tx.notification.update({
          where: { id: n.id },
          data: { emailState: skip },
        });
        await this.complete(tx, job.id);
        return null;
      }
      return {
        to: n.user.emailNormalized,
        template: templates[category(n.kind)],
        notificationId: n.id,
        eventKind: n.kind,
      };
    });
  }
  async acknowledge(job: OutboxEvent) {
    return this.db.$transaction(async (tx) => {
      if (!(await this.owned(tx, job))) return;
      await tx.notification.update({
        where: { id: job.notificationId! },
        data: { emailState: 'ACCEPTED' },
      });
      await this.complete(tx, job.id);
    });
  }
  async fail(job: OutboxEvent, error: unknown) {
    const failure =
      error instanceof DeliveryFailure
        ? error
        : new DeliveryFailure('PROCESSING_FAILED', true);
    const allowed = new Set([
      'EMAIL_DISABLED',
      'TEMPLATE_DENIED',
      'PROVIDER_RETRYABLE',
      'PROVIDER_REJECTED',
      'PROVIDER_ACK_UNKNOWN',
      'UNSUPPORTED_EVENT',
      'UNSUPPORTED_TEMPLATE',
      'PROCESSING_FAILED',
    ]);
    const safeCode = allowed.has(failure.safeCode)
      ? failure.safeCode
      : 'PROCESSING_FAILED';
    await this.db.$transaction(async (tx) => {
      if (!(await this.owned(tx, job))) return;
      const dead = !failure.retryable || job.attempts >= 5;
      const delay =
        Math.min(3600000, 1000 * 2 ** (job.attempts - 1)) *
        (1 + this.clock.random() * 0.25);
      await tx.outboxEvent.update({
        where: { id: job.id },
        data: {
          status: dead ? 'DEAD' : 'RETRY',
          availableAt: new Date(this.clock.now().getTime() + delay),
          leaseToken: null,
          leaseUntil: null,
          lastErrorCode: safeCode,
        },
      });
      if (job.notificationId)
        await tx.notification.update({
          where: { id: job.notificationId },
          data: {
            emailState: dead
              ? safeCode === 'EMAIL_DISABLED'
                ? 'DISABLED'
                : 'DEAD'
              : 'PENDING',
          },
        });
    });
  }
  async process(job: OutboxEvent) {
    try {
      if (job.channel === null) await this.fanout(job);
      else {
        const mail = await this.prepare(job);
        if (mail) {
          await this.email.send(mail, job.dedupeKey!);
          await this.acknowledge(job);
        }
      }
    } catch (error) {
      await this.fail(job, error);
    }
  }
  async runBatch(limit = 100) {
    let count = 0;
    for (; count < limit; count++) {
      const job = await this.claim();
      if (!job) break;
      await this.process(job);
    }
    return { processed: count };
  }
}
