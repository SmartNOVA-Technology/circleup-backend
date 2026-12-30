import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.module.js';
import { WorkspaceAccess } from '../workspaces/access.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { PageInput } from '../workspaces/dto.js';
import type { PreferencesInput } from './dto.js';
import { disclosure, policies } from '../chat/policy.js';
import type { ChatHistoryPolicy } from '../../generated/prisma/client.js';
import { category, knownKind } from './policy.js';
const select = {
  id: true,
  userId: true,
  workspaceId: true,
  kind: true,
  safePayload: true,
  readAt: true,
  deliveredAt: true,
  createdAt: true,
} as const;
const visible = { retiredAt: null, inAppState: 'AVAILABLE' };
function view(r: Prisma.NotificationGetPayload<{ select: typeof select }>) {
  const data = r.safePayload as Record<string, unknown>;
  return {
    id: r.id,
    kind: knownKind(r.kind) ? r.kind : 'ACTIVITY_NOTICE',
    category: category(r.kind),
    workspaceId: r.workspaceId,
    resourceId:
      typeof data?.entityId === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(data.entityId)
        ? data.entityId
        : null,
    message:
      r.kind === 'CHAT_POLICY_CHANGED' &&
      policies.includes(data.historyPolicy as ChatHistoryPolicy)
        ? 'Workspace chat history policy changed. ' +
          disclosure(data.historyPolicy as ChatHistoryPolicy)
        : r.kind === 'ASSISTANCE_REJECTED'
          ? 'Assistance request declined.'
          : category(r.kind) === 'SECURITY'
            ? 'Account security activity.'
            : 'You have an update.',
    readAt: r.readAt,
    deliveredAt: r.deliveredAt,
    createdAt: r.createdAt,
  };
}
@Injectable()
export class NotificationsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
  ) {}
  private run<T>(
    c: CustomerContext,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, c);
      return fn(tx);
    });
  }
  list(c: CustomerContext, page: PageInput) {
    return this.run(c, async (tx) => {
      const rows = await tx.notification.findMany({
        where: {
          userId: c.userId,
          ...visible,
          ...(page.cursor ? { id: { gt: page.cursor } } : {}),
        },
        select,
        orderBy: { id: 'asc' },
        take: page.limit + 1,
      });
      return {
        items: rows.slice(0, page.limit).map(view),
        nextCursor: rows.length > page.limit ? rows[page.limit - 1].id : null,
      };
    });
  }
  count(c: CustomerContext) {
    return this.run(c, async (tx) => ({
      count: await tx.notification.count({
        where: { userId: c.userId, ...visible, readAt: null },
      }),
    }));
  }
  read(c: CustomerContext, id: string, read: boolean) {
    return this.run(c, async (tx) => {
      const old = await tx.notification.findFirst({
        where: { id, userId: c.userId, ...visible },
        select,
      });
      if (!old) throw new NotFoundException();
      if (read === !!old.readAt) return view(old);
      const updated = await tx.notification.update({
        where: { id },
        data: { readAt: read ? new Date() : null },
        select,
      });
      await tx.auditEvent.create({
        data: {
          actorUserId: c.userId,
          entityType: 'Notification',
          entityId: id,
          action: read ? 'NOTIFICATION_READ' : 'NOTIFICATION_UNREAD',
        },
      });
      return view(updated);
    });
  }
  readAll(c: CustomerContext) {
    return this.run(c, async (tx) => {
      const result = await tx.notification.updateMany({
        where: {
          userId: c.userId,
          ...visible,
          readAt: null,
          createdAt: { lte: new Date() },
        },
        data: { readAt: new Date() },
      });
      if (result.count)
        await tx.auditEvent.create({
          data: {
            actorUserId: c.userId,
            entityType: 'User',
            entityId: c.userId,
            action: 'NOTIFICATIONS_READ_ALL',
            metadata: { count: result.count },
          },
        });
      return { count: result.count };
    });
  }
  preferences(c: CustomerContext, input?: PreferencesInput) {
    return this.run(c, async (tx) => {
      const changes = Object.fromEntries(
        Object.entries(input ?? {}).filter(([, v]) => v !== undefined),
      );
      if (input && !Object.keys(changes).length)
        throw new BadRequestException();
      const old = await tx.notificationPreference.findUnique({
        where: { userId: c.userId },
      });
      const data = {
        inAppActivity: old?.inAppActivity ?? true,
        emailActivity: old?.emailActivity ?? false,
        emailReminders: old?.emailReminders ?? true,
        ...changes,
      };
      if (input) {
        await tx.notificationPreference.upsert({
          where: { userId: c.userId },
          create: { userId: c.userId, ...data },
          update: data,
        });
        if (
          Object.entries(changes).some(
            ([k, v]) =>
              v !== (old as unknown as Record<string, unknown> | null)?.[k],
          )
        )
          await tx.auditEvent.create({
            data: {
              actorUserId: c.userId,
              entityType: 'User',
              entityId: c.userId,
              action: 'NOTIFICATION_PREFERENCES_UPDATED',
              metadata: { fields: Object.keys(changes) },
            },
          });
      }
      return { ...data, securityRequired: true, authorizationRequired: true };
    });
  }
}
