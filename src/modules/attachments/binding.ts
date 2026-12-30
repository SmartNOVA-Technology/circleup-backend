import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type {
  ChatMessage,
  Prisma,
  StoredFile,
} from '../../generated/prisma/client.js';
export async function lockFile(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "StoredFile" WHERE id=${id}::uuid FOR UPDATE`;
  const file = await tx.storedFile.findUnique({ where: { id } });
  if (!file) throw new NotFoundException();
  return file;
}
export const fileView = (f: StoredFile) => ({
  id: f.id,
  state: f.state,
  displayName: 'download.' + f.extension,
  reservedBytes: Number(f.reservedBytes),
  sizeBytes: f.observedBytes === null ? null : Number(f.observedBytes),
  mimeType: f.state === 'READY' ? f.verifiedMime : null,
  createdAt: f.createdAt,
  expiresAt: f.expiresAt,
});
export async function bindMessageFiles(
  tx: Prisma.TransactionClient,
  userId: string,
  m: ChatMessage,
  ids: string[],
) {
  if (new Set(ids).size !== ids.length || ids.length > 5)
    throw new ConflictException();
  for (const id of [...ids].sort()) {
    const f = await lockFile(tx, id);
    if (
      f.ownerUserId !== userId ||
      f.state !== 'READY' ||
      f.verifiedSha256 !== f.expectedSha256 ||
      (m.roomId
        ? f.context !== 'WORKSPACE_CHAT' ||
          f.roomId !== m.roomId ||
          f.workspaceId !== m.workspaceId
        : f.context !== 'DIRECT_MESSAGE' ||
          f.conversationId !== m.conversationId)
    )
      throw new NotFoundException();
    const bound = await tx.chatAttachment.findUnique({ where: { fileId: id } });
    if (bound) {
      if (bound.messageId !== m.id || bound.status !== 'READY')
        throw new ConflictException();
      continue;
    }
    if (
      (await tx.chatAttachment.count({
        where: { messageId: m.id, status: { not: 'DELETED' } },
      })) >= 5
    )
      throw new ConflictException();
    await fileEvent(tx, f, 'FILE_BOUND', userId);
    await tx.chatAttachment.create({
      data: {
        fileId: id,
        messageId: m.id,
        uploadedById: userId,
        storageKey: f.storageKey,
        originalName: f.originalName,
        claimedMime: f.claimedMime,
        verifiedMime: f.verifiedMime,
        byteSize: f.observedBytes!,
        status: 'READY',
        scannedAt: f.scannedAt,
        workspaceId: m.workspaceId,
        roomId: m.roomId,
        conversationId: m.conversationId,
      },
    });
  }
}
export async function fileEvent(
  tx: Prisma.TransactionClient,
  f: StoredFile,
  action: string,
  actorUserId: string | null = null,
) {
  const a = await tx.auditEvent.create({
    data: {
      workspaceId: f.workspaceId,
      actorUserId,
      action,
      entityType: 'StoredFile',
      entityId: f.id,
      metadata: { context: f.context },
    },
  });
  await tx.outboxEvent.create({
    data: {
      kind: action,
      safePayload: { entityType: 'StoredFile', entityId: f.id, eventId: a.id },
    },
  });
}
export function attachmentIds(input: { attachmentIds?: string[] }) {
  if (input.attachmentIds !== undefined && !Array.isArray(input.attachmentIds))
    throw new BadRequestException();
  return [...(input.attachmentIds ?? [])].map((id) => id.toLowerCase()).sort();
}
export async function bindTaskFiles(
  tx: Prisma.TransactionClient,
  userId: string,
  scope: { workspaceId: string; planId: string; taskId: string },
  ids: string[],
  limit: number,
  commentId?: string,
) {
  if (new Set(ids).size !== ids.length) throw new ConflictException();
  for (const id of [...ids].sort()) {
    const f = await lockFile(tx, id);
    if (
      f.ownerUserId !== userId ||
      f.state !== 'READY' ||
      f.context !== 'TASK' ||
      f.taskId !== scope.taskId ||
      f.workspaceId !== scope.workspaceId ||
      f.planId !== scope.planId
    )
      throw new NotFoundException();
    const old = await tx.taskAttachment.findUnique({ where: { fileId: id } });
    if (old) {
      if (old.deletedAt || (old.commentId && old.commentId !== commentId))
        throw new ConflictException();
      if (commentId && !old.commentId)
        await tx.taskAttachment.update({
          where: { id: old.id },
          data: { commentId },
        });
      else continue;
    } else {
      if (
        (await tx.taskAttachment.count({
          where: { taskId: scope.taskId, deletedAt: null },
        })) >= limit
      )
        throw new ConflictException();
      await tx.taskAttachment.create({
        data: {
          fileId: id,
          taskId: scope.taskId,
          workspaceId: scope.workspaceId,
          uploadedByUserId: userId,
          objectKey: f.storageKey,
          originalFilename: f.originalName,
          mimeType: f.verifiedMime!,
          sizeBytes: f.observedBytes!,
          scanStatus: 'CLEAN',
          commentId,
        },
      });
    }
    await fileEvent(tx, f, 'FILE_BOUND', userId);
  }
}
export async function commentFileEvent(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  userId: string,
  commentId: string,
) {
  await tx.taskComment.update({
    where: { id: commentId },
    data: { version: { increment: 1 } },
  });
  const audit = await tx.auditEvent.create({
    data: {
      workspaceId,
      actorUserId: userId,
      action: 'TASK_COMMENT_FILES_CHANGED',
      entityType: 'TaskComment',
      entityId: commentId,
    },
  });
  await tx.outboxEvent.create({
    data: {
      kind: 'TASK_COMMENT_FILES_CHANGED',
      safePayload: { workspaceId, entityId: commentId, eventId: audit.id },
    },
  });
}
