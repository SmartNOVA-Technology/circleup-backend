import type { Prisma } from '../../generated/prisma/client.js';
import { category } from './policy.js';
export async function writeRecipient(
  tx: Prisma.TransactionClient,
  eventId: string,
  userId: string,
  kind: string,
  workspaceId: string | null,
  entityId: string,
) {
  const epoch =
    kind === 'CHAT_POLICY_CHANGED'
      ? await tx.chatPolicyEpoch.findUniqueOrThrow({ where: { id: entityId } })
      : null;
  const pref = await tx.notificationPreference.findUnique({
    where: { userId },
  });
  const visible =
    category(kind) !== 'ACTIVITY' || (pref?.inAppActivity ?? true);
  return tx.notification.upsert({
    where: { eventId_userId: { eventId, userId } },
    create: {
      eventId,
      userId,
      workspaceId,
      kind,
      inAppState: visible ? 'AVAILABLE' : 'SUPPRESSED',
      emailState: 'PENDING',
      deliveredAt: visible ? new Date() : null,
      safePayload: {
        ...(epoch ? { historyPolicy: epoch.policy } : {}),
        ...(workspaceId ? { workspaceId } : {}),
        entityId,
        eventId,
        ...(kind === 'ASSISTANCE_REJECTED'
          ? { message: 'Assistance request declined.' }
          : {}),
      },
    },
    update: {},
  });
}
export async function securityNotice(
  tx: Prisma.TransactionClient,
  userId: string,
  kind: string,
  auditId: string,
) {
  const event = await tx.outboxEvent.create({
    data: { kind, safePayload: { entityId: userId, eventId: auditId } },
  });
  await writeRecipient(tx, event.id, userId, kind, null, userId);
}
