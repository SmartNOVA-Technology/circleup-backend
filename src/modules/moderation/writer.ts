import { NotFoundException } from '@nestjs/common';
import type {
  Prisma,
  ModerationDecision,
  ModerationCase,
} from '../../generated/prisma/client.js';
import { writeRecipient } from '../notifications/writer.js';
export async function messageCase(
  tx: Prisma.TransactionClient,
  reportId: string,
) {
  const report = await tx.chatMessageReport.findUnique({
    where: { id: reportId },
    select: {
      reporterId: true,
      message: {
        select: { senderId: true, workspaceId: true, conversationId: true },
      },
    },
  });
  if (!report) throw new NotFoundException();
  const old = await tx.moderationCase.findUnique({
    where: { messageReportId: reportId },
  });
  if (old) return old;
  return tx.moderationCase.create({
    data: {
      messageReportId: reportId,
      kind: report.message.conversationId ? 'DIRECT_MESSAGE' : 'WORKSPACE_CHAT',
      reporterUserId: report.reporterId,
      subjectUserId: report.message.senderId,
      workspaceId: report.message.workspaceId,
    },
  });
}
export async function commentCase(
  tx: Prisma.TransactionClient,
  reportId: string,
) {
  const report = await tx.taskCommentReport.findUnique({
    where: { id: reportId },
    select: {
      reporterUserId: true,
      workspaceId: true,
      comment: { select: { authorUserId: true } },
    },
  });
  if (!report) throw new NotFoundException();
  const old = await tx.moderationCase.findUnique({
    where: { commentReportId: reportId },
  });
  if (old) return old;
  return tx.moderationCase.create({
    data: {
      commentReportId: reportId,
      kind: 'TASK_COMMENT',
      reporterUserId: report.reporterUserId,
      subjectUserId: report.comment.authorUserId,
      workspaceId: report.workspaceId,
    },
  });
}
export async function moderationNotice(
  tx: Prisma.TransactionClient,
  row: ModerationCase,
  kind: string,
  entityId: string,
) {
  const event = await tx.outboxEvent.create({
    data: { kind, safePayload: { caseId: row.id, entityId } },
  });
  for (const userId of new Set([row.subjectUserId, row.reporterUserId]))
    await writeRecipient(tx, event.id, userId, kind, null, entityId);
}
export async function workspaceDecision(
  tx: Prisma.TransactionClient,
  reportId: string,
  userId: string,
  reason: string,
  action: 'HIDE' | 'UNHIDE' | 'RESOLVE' | 'NO_CHANGE',
  beforeStatus?: 'ACTIVE' | 'MODERATED',
  beforeVersion?: number,
) {
  const row = await messageCase(tx, reportId);
  const decision = await tx.moderationDecision.create({
    data: {
      caseId: row.id,
      caseVersionBefore: row.version,
      actorUserId: userId,
      purposeCode: 'WORKSPACE_REPORT_REVIEW',
      rationale: reason,
      action,
      ...(beforeVersion !== undefined
        ? {
            beforeStatus,
            afterStatus:
              action === 'HIDE' ? ('MODERATED' as const) : ('ACTIVE' as const),
            targetVersionBefore: beforeVersion,
            targetVersionAfter: beforeVersion + 1,
          }
        : {}),
    },
  });
  await tx.moderationCase.update({
    where: { id: row.id },
    data: {
      ...(action === 'RESOLVE'
        ? {
            status: (await tx.moderationAppeal.count({
              where: { caseId: row.id, status: 'PENDING' },
            }))
              ? ('APPEALED' as const)
              : ('RESOLVED' as const),
          }
        : {}),
      version: { increment: 1 },
    },
  });
  if (action !== 'NO_CHANGE')
    await moderationNotice(tx, row, 'MODERATION_DECISION_NOTICE', decision.id);
  return decision;
}
export function appealRoles(
  c: ModerationCase,
  d: Pick<ModerationDecision, 'action'>,
  userId: string,
): ('AUTHOR' | 'REPORTER')[] {
  const roles: ('AUTHOR' | 'REPORTER')[] = [];
  if (c.subjectUserId === userId && ['HIDE', 'UNHIDE'].includes(d.action))
    roles.push('AUTHOR');
  if (
    c.reporterUserId === userId &&
    ['HIDE', 'UNHIDE', 'DISMISS', 'RESOLVE'].includes(d.action)
  )
    roles.push('REPORTER');
  return roles;
}
