import {
  Injectable,
  ForbiddenException,
  ConflictException,
  NotFoundException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma, TaskComment } from '../../generated/prisma/client.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import { PlanTaskAccess, taskSelect } from '../plans/access.js';
import { WorkspaceEvents } from '../workspaces/events.js';
import { ChatService, dbTime } from '../chat/chat.service.js';
import { normalizeText } from '../chat/policy.js';
import { bindTaskFiles } from '../attachments/binding.js';
import { commentCase } from '../moderation/writer.js';
import type {
  CommentCreateInput,
  CommentEditInput,
  CommentPageInput,
  CommentReportInput,
} from './dto.js';
export const commentStatus = (
  row: Pick<TaskComment, 'deletedAt' | 'moderatedAt'>,
) => (row.deletedAt ? 'DELETED' : row.moderatedAt ? 'MODERATED' : 'ACTIVE');
@Injectable()
export class DiscussionsService {
  constructor(
    private readonly access: PlanTaskAccess,
    private readonly events: WorkspaceEvents,
    private readonly chat: ChatService,
    private readonly config: ConfigService,
  ) {}
  async participant(
    tx: Prisma.TransactionClient,
    c: CustomerContext,
    task: Prisma.TaskGetPayload<{ select: typeof taskSelect }>,
    role: string,
  ) {
    return (
      this.access.admin(role) ||
      task.createdById === c.userId ||
      task.assigneeUserId === c.userId ||
      !!(await tx.taskCollaborator.findFirst({
        where: {
          workspaceId: task.workspaceId,
          taskId: task.id,
          userId: c.userId,
          removedAt: null,
        },
      }))
    );
  }
  async run<T>(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    write: boolean,
    fn: (
      tx: Prisma.TransactionClient,
      canWrite: boolean,
      now: Date,
    ) => Promise<T>,
  ) {
    return this.access
      .run(c, w, write, async (tx, role) => {
        await this.access.plan(tx, w, p, write ? 'active' : 'read');
        const task = await this.access.task(tx, w, p, t);
        const participant = await this.participant(tx, c, task, role);
        if (write && !participant) throw new ForbiddenException();
        return fn(tx, participant, await dbTime(tx));
      })
      .catch((error: unknown) => {
        if (
          error instanceof Error &&
          /edit deadline or version conflict|invalid discussion revision/.test(
            error.message,
          )
        )
          throw new ConflictException();
        throw error;
      });
  }
  async comment(
    tx: Prisma.TransactionClient,
    w: string,
    t: string,
    id: string,
  ) {
    await tx.$queryRaw`SELECT id FROM "TaskComment" WHERE id=${id}::uuid AND "workspaceId"=${w}::uuid AND "taskId"=${t}::uuid FOR UPDATE`;
    const row = await tx.taskComment.findFirst({
      where: { id, workspaceId: w, taskId: t },
    });
    if (!row) throw new NotFoundException();
    return row;
  }
  async view(
    tx: Prisma.TransactionClient,
    row: TaskComment,
    canFiles: boolean,
  ) {
    const status = commentStatus(row);
    return {
      id: row.id,
      taskId: row.taskId,
      authorUserId: row.authorUserId,
      body:
        status === 'DELETED'
          ? 'Comment deleted'
          : status === 'MODERATED'
            ? 'Comment hidden'
            : row.body,
      status,
      version: row.version,
      createdAt: row.createdAt,
      editedAt: row.editedAt,
      attachments:
        status === 'ACTIVE' && canFiles
          ? (
              await tx.taskAttachment.findMany({
                where: {
                  commentId: row.id,
                  deletedAt: null,
                  scanStatus: 'CLEAN',
                  file: { state: 'READY' },
                },
                include: { file: true },
                orderBy: { createdAt: 'asc' },
              })
            )
              .filter((a) => a.file)
              .map((a) => ({
                fileId: a.fileId!,
                displayName: 'download.' + a.file!.extension,
                mimeType: a.file!.verifiedMime!,
                sizeBytes: Number(a.file!.observedBytes!),
              }))
          : [],
    };
  }
  async files(
    tx: Prisma.TransactionClient,
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    commentId: string,
    ids: string[] | undefined,
  ) {
    if (ids === undefined) return;
    if (!Array.isArray(ids)) throw new BadRequestException();
    if (ids.length === 0) return;
    const limit = Number(this.config.get('TASK_FILE_LIMIT'));
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000)
      throw new ServiceUnavailableException();
    await bindTaskFiles(
      tx,
      c.userId,
      { workspaceId: w, planId: p, taskId: t },
      ids.map((id) => id.toLowerCase()),
      limit,
      commentId,
    );
  }
  async event(
    tx: Prisma.TransactionClient,
    c: CustomerContext,
    w: string,
    kind: string,
    id: string,
  ) {
    await this.events.record(tx, w, c.userId, kind, 'TaskComment', id);
  }
  list(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    page: CommentPageInput,
  ) {
    return this.run(c, w, p, t, false, async (tx, allowed) => {
      const cursor = page.cursor
        ? await this.comment(tx, w, t, page.cursor)
        : null;
      const rows = await tx.taskComment.findMany({
        where: {
          workspaceId: w,
          taskId: t,
          ...(cursor
            ? {
                OR: [
                  { createdAt: { gt: cursor.createdAt } },
                  { createdAt: cursor.createdAt, id: { gt: cursor.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: page.limit + 1,
      });
      return {
        items: await Promise.all(
          rows.slice(0, page.limit).map((row) => this.view(tx, row, allowed)),
        ),
        nextCursor: rows.length > page.limit ? rows[page.limit - 1]!.id : null,
      };
    });
  }
  get(c: CustomerContext, w: string, p: string, t: string, id: string) {
    return this.run(c, w, p, t, false, async (tx, allowed) =>
      this.view(tx, await this.comment(tx, w, t, id), allowed),
    );
  }
  create(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    input: CommentCreateInput,
  ) {
    return this.run(c, w, p, t, true, async (tx, allowed, now) => {
      const body = normalizeText(input.body);
      normalizeText(input.clientCommentId);
      const old = await tx.taskComment.findUnique({
        where: {
          authorUserId_clientCommentId: {
            authorUserId: c.userId,
            clientCommentId: input.clientCommentId,
          },
        },
      });
      if (old) {
        const original = await tx.taskCommentRevision.findFirst({
          where: { commentId: old.id },
          orderBy: { version: 'asc' },
        });
        if (
          old.workspaceId !== w ||
          old.taskId !== t ||
          (original?.previousBody ?? old.body) !== body ||
          (input.attachmentIds ?? [])
            .map((id) => id.toLowerCase())
            .sort()
            .join() !== old.initialFileIds.slice().sort().join()
        )
          throw new ConflictException();
        return this.view(tx, old, allowed);
      }
      await this.chat.limit(tx, c.userId, 'TASK_COMMENT', 60, 30, now);
      const row = await tx.taskComment.create({
        data: {
          workspaceId: w,
          taskId: t,
          authorUserId: c.userId,
          body,
          clientCommentId: input.clientCommentId,
          initialFileIds: (input.attachmentIds ?? []).map((id) =>
            id.toLowerCase(),
          ),
          createdAt: now,
        },
      });
      await this.files(tx, c, w, p, t, row.id, input.attachmentIds);
      await this.event(tx, c, w, 'TASK_COMMENT_CREATED', row.id);
      return this.view(tx, row, allowed);
    });
  }
  edit(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    id: string,
    input: CommentEditInput,
  ) {
    return this.run(c, w, p, t, true, async (tx, allowed, now) => {
      const old = await this.comment(tx, w, t, id);
      if (old.authorUserId !== c.userId) throw new ForbiddenException();
      if (
        commentStatus(old) !== 'ACTIVE' ||
        old.version !== input.version ||
        now.getTime() >= old.createdAt.getTime() + 900000
      )
        throw new ConflictException();
      if (input.body === null) throw new BadRequestException();
      const body =
        input.body === undefined ? old.body : normalizeText(input.body);
      const before = await tx.taskAttachment.count({
        where: { commentId: id },
      });
      await this.files(tx, c, w, p, t, id, input.attachmentIds);
      const after = await tx.taskAttachment.count({ where: { commentId: id } });
      if (body === old.body && before === after)
        return this.view(tx, old, allowed);
      if (body !== old.body)
        await tx.taskCommentRevision.create({
          data: {
            commentId: id,
            editedByUserId: c.userId,
            version: old.version,
            previousBody: old.body,
            newBody: body,
          },
        });
      const row = await tx.taskComment.update({
        where: { id, version: input.version },
        data: { body, editedAt: now, version: { increment: 1 } },
      });
      await this.event(tx, c, w, 'TASK_COMMENT_UPDATED', id);
      return this.view(tx, row, allowed);
    });
  }
  remove(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    id: string,
    version: number,
  ) {
    return this.run(c, w, p, t, true, async (tx, allowed, now) => {
      const old = await this.comment(tx, w, t, id);
      if (old.authorUserId !== c.userId) throw new ForbiddenException();
      if (old.version !== version) throw new ConflictException();
      if (old.deletedAt) return this.view(tx, old, allowed);
      const row = await tx.taskComment.update({
        where: { id },
        data: {
          deletedAt: now,
          deletedById: c.userId,
          version: { increment: 1 },
        },
      });
      await this.event(tx, c, w, 'TASK_COMMENT_DELETED', id);
      return this.view(tx, row, allowed);
    });
  }
  report(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    id: string,
    input: CommentReportInput,
  ) {
    return this.access.run(c, w, true, async (tx) => {
      await this.access.plan(tx, w, p);
      await this.access.task(tx, w, p, t);
      const comment = await this.comment(tx, w, t, id);
      if (comment.deletedAt) throw new NotFoundException();
      if (input.version !== undefined && input.version !== comment.version)
        throw new ConflictException();
      const reason = normalizeText(input.reason);
      if ([...reason].length > 500) throw new BadRequestException();
      let r = await tx.taskCommentReport.findFirst({
        where: { commentId: id, reporterUserId: c.userId, status: 'OPEN' },
      });
      if (!r) {
        await this.chat.limit(
          tx,
          c.userId,
          'REPORT',
          3600,
          10,
          await dbTime(tx),
        );
        r = await tx.taskCommentReport.create({
          data: {
            commentId: id,
            workspaceId: w,
            reporterUserId: c.userId,
            reportedVersion: comment.version,
            reason,
          },
        });
        await this.event(tx, c, w, 'TASK_COMMENT_REPORTED', id);
      }
      const support = await commentCase(tx, r.id);
      return { id: r.id, commentId: id, caseId: support.id, status: r.status };
    });
  }
}
