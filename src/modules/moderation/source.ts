import type { LifecycleCompatibility } from '../../database/lifecycle-compatibility.js';
import { readableWorkspace } from '../../database/lifecycle-policy.js';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { WorkspaceAccess } from '../workspaces/access.js';
import { pairKey } from '../direct-messages/dm.service.js';
export const caseInclude = {
  messageReport: {
    select: {
      reportedVersion: true,
      reason: true,
      message: {
        select: {
          id: true,
          version: true,
          status: true,
          text: true,
          conversationId: true,
          workspaceId: true,
        },
      },
    },
  },
  commentReport: {
    select: {
      reportedVersion: true,
      reason: true,
      comment: {
        select: {
          id: true,
          version: true,
          deletedAt: true,
          moderatedAt: true,
          body: true,
          workspaceId: true,
          task: {
            select: {
              deletedAt: true,
              plan: { select: { deletedAt: true, archivedAt: true } },
            },
          },
        },
      },
    },
  },
} as const;
export type CaseData = Prisma.ModerationCaseGetPayload<{
  include: typeof caseInclude;
}>;
export async function loadCase(tx: Prisma.TransactionClient, id: string) {
  const row = await tx.moderationCase.findUnique({
    where: { id },
    include: caseInclude,
  });
  if (!row) throw new NotFoundException();
  return row;
}
export function source(row: CaseData) {
  const message = row.messageReport?.message;
  const comment = row.commentReport?.comment;
  if (message)
    return {
      id: message.id,
      version: message.version,
      status: message.status,
      text: message.text,
      reportedVersion: row.messageReport!.reportedVersion,
      reportReason: row.messageReport!.reason,
      conversationId: message.conversationId,
      workspaceId: message.workspaceId,
    };
  if (comment)
    return {
      id: comment.id,
      version: comment.version,
      status: comment.deletedAt
        ? ('DELETED' as const)
        : comment.moderatedAt
          ? ('MODERATED' as const)
          : ('ACTIVE' as const),
      text: comment.body,
      reportedVersion: row.commentReport!.reportedVersion,
      reportReason: row.commentReport!.reason,
      conversationId: null,
      workspaceId: comment.workspaceId,
    };
  throw new ConflictException();
}
export async function lockCaseContext(
  tx: Prisma.TransactionClient,
  access: WorkspaceAccess,
  id: string,
) {
  let row = await loadCase(tx, id);
  const s = source(row);
  if (s.workspaceId) await access.lock(tx, s.workspaceId);
  else if (s.conversationId) {
    const ids = (
      await tx.directConversationParticipant.findMany({
        where: { conversationId: s.conversationId },
        select: { userId: true },
      })
    )
      .map((p) => p.userId)
      .sort();
    if (ids.length !== 2) throw new ConflictException();
    await tx.$queryRaw`SELECT id FROM "User" WHERE id IN (${ids[0]}::uuid,${ids[1]}::uuid) ORDER BY id FOR NO KEY UPDATE`;
    const key = pairKey(ids[0]!, ids[1]!);
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('dm-pair:'||${key},0))::text`;
  }
  await tx.$queryRaw`SELECT id FROM "ModerationCase" WHERE id=${id}::uuid FOR UPDATE`;
  if (row.kind === 'TASK_COMMENT')
    await tx.$queryRaw`SELECT id FROM "TaskComment" WHERE id=${s.id}::uuid FOR UPDATE`;
  else
    await tx.$queryRaw`SELECT id FROM "ChatMessage" WHERE id=${s.id}::uuid FOR UPDATE`;
  row = await loadCase(tx, id);
  return row;
}
export async function availableContext(
  tx: Prisma.TransactionClient,
  row: CaseData,
  write = false,
  compatibility?: LifecycleCompatibility,
) {
  const s = source(row);
  if (s.workspaceId) {
    const w = await tx.workspace.findUnique({ where: { id: s.workspaceId } });
    if (!w || !readableWorkspace(w.status) || (write && w.status !== 'ACTIVE'))
      throw new ConflictException('Case context unavailable');
    await compatibility?.workspace(tx, s.workspaceId);
    if (row.commentReport) {
      const t = row.commentReport.comment.task;
      if (t.deletedAt || t.plan.deletedAt || (write && t.plan.archivedAt))
        throw new ConflictException('Case context unavailable');
    }
  } else if (s.conversationId) {
    const d = await tx.directConversation.findUnique({
      where: { id: s.conversationId },
      select: {
        closedAt: true,
        participants: {
          select: {
            userId: true,
            user: {
              select: { status: true, emailVerifiedAt: true, deletedAt: true },
            },
          },
        },
        consentRequest: { select: { status: true } },
      },
    });
    if (compatibility && d)
      for (const p of d.participants) await compatibility.account(tx, p.userId);
    if (
      !d ||
      d.closedAt ||
      d.consentRequest?.status !== 'ACCEPTED' ||
      d.participants.length !== 2 ||
      d.participants.some(
        (p) =>
          p.user.status !== 'ACTIVE' ||
          !p.user.emailVerifiedAt ||
          p.user.deletedAt,
      )
    )
      throw new ConflictException('Case context unavailable');
    const [a, b] = d.participants.map((p) => p.userId);
    if (
      await tx.userBlock.count({
        where: {
          OR: [
            { blockerId: a, blockedId: b },
            { blockerId: b, blockedId: a },
          ],
        },
      })
    )
      throw new ConflictException('Case context unavailable');
  } else throw new ConflictException();
}
export async function reportedText(
  tx: Prisma.TransactionClient,
  row: CaseData,
) {
  const s = source(row);
  if (
    s.status === 'DELETED' ||
    !s.reportedVersion ||
    s.reportedVersion > s.version
  )
    return null;
  if (row.kind === 'TASK_COMMENT') {
    const revision = await tx.taskCommentRevision.findFirst({
      where: { commentId: s.id, version: { gte: s.reportedVersion } },
      orderBy: { version: 'asc' },
      select: { previousBody: true },
    });
    return revision?.previousBody ?? s.text;
  }
  const revision = await tx.chatMessageRevision.findFirst({
    where: { messageId: s.id, version: { gte: s.reportedVersion } },
    orderBy: { version: 'asc' },
    select: { previousText: true },
  });
  return revision ? revision.previousText : s.text;
}
