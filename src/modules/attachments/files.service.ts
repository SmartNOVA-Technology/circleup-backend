import { commentFileEvent } from './binding.js';
import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
  PayloadTooLargeException,
  HttpException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma, StoredFile } from '../../generated/prisma/client.js';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import { DatabaseService } from '../../database/database.module.js';
import { ChatService } from '../chat/chat.service.js';
import { DmService } from '../direct-messages/dm.service.js';
import { PlanTaskAccess } from '../plans/access.js';
import { WorkspaceAccess } from '../workspaces/access.js';
import { PrivateObjectStore, MalwareScanner } from './adapters.js';
import { fileName, MAX_FILE_BYTES, FREE_QUOTA_BYTES } from './policy.js';
import { fileEvent, fileView, lockFile, bindMessageFiles } from './binding.js';
import { dbTime } from '../chat/chat.service.js';
import { randomUUID, createHash } from 'node:crypto';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { once } from 'node:events';
import type { Response } from 'express';
import type { FileIntentInput, FileBindInput } from './dto.js';
type Context = Pick<
  StoredFile,
  'context' | 'workspaceId' | 'roomId' | 'conversationId' | 'taskId' | 'planId'
>;
type Scope = {
  now: Date;
  where?: Prisma.ChatMessageWhereInput;
  roomId?: string;
};
@Injectable()
export class FilesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly customerAuth: CustomerAuthService,
    private readonly chat: ChatService,
    private readonly dm: DmService,
    private readonly tasks: PlanTaskAccess,
    private readonly access: WorkspaceAccess,
    private readonly config: ConfigService,
    private readonly store: PrivateObjectStore,
    private readonly scanner: MalwareScanner,
  ) {}
  providers() {
    if (!this.store.enabled() || !this.scanner.enabled())
      throw new ServiceUnavailableException();
  }
  taskLimit() {
    const n = Number(this.config.get('TASK_FILE_LIMIT'));
    if (!Number.isInteger(n) || n < 1 || n > 1000)
      throw new ServiceUnavailableException();
    return n;
  }
  async context<T>(
    c: CustomerContext,
    f: Context,
    write: boolean,
    fn: (tx: Prisma.TransactionClient, scope: Scope) => Promise<T>,
  ) {
    if (
      f.context === 'WORKSPACE_CHAT' &&
      f.workspaceId &&
      !f.conversationId &&
      !f.taskId &&
      !f.planId
    )
      return this.chat.run(
        c,
        f.workspaceId,
        write,
        async (tx, r, where, _role, now) => {
          if (f.roomId && f.roomId !== r.id) throw new NotFoundException();
          return fn(tx, { now, where, roomId: r.id });
        },
      );
    if (
      f.context === 'DIRECT_MESSAGE' &&
      f.conversationId &&
      !f.workspaceId &&
      !f.roomId &&
      !f.taskId &&
      !f.planId
    )
      return this.dm.scope(c, f.conversationId, async (tx, _d, where, now) =>
        fn(tx, { now, where }),
      );
    if (
      f.context === 'TASK' &&
      f.workspaceId &&
      f.taskId &&
      f.planId &&
      !f.roomId &&
      !f.conversationId
    )
      return this.tasks.run(c, f.workspaceId, write, async (tx, role) => {
        await this.tasks.plan(
          tx,
          f.workspaceId!,
          f.planId!,
          write ? 'active' : 'read',
        );
        const task = await this.tasks.task(
          tx,
          f.workspaceId!,
          f.planId!,
          f.taskId!,
        );
        if (
          !this.tasks.admin(role) &&
          task.createdById !== c.userId &&
          task.assigneeUserId !== c.userId &&
          !(await tx.taskCollaborator.findFirst({
            where: {
              taskId: task.id,
              workspaceId: f.workspaceId!,
              userId: c.userId,
              removedAt: null,
            },
          }))
        )
          throw new NotFoundException();
        return fn(tx, { now: await dbTime(tx) });
      });
    throw new BadRequestException();
  }
  async available(
    tx: Prisma.TransactionClient,
    c: CustomerContext,
    f: StoredFile,
    scope: Scope,
  ) {
    const a = await tx.chatAttachment.findUnique({ where: { fileId: f.id } });
    const t = await tx.taskAttachment.findUnique({ where: { fileId: f.id } });
    if (a?.messageId) {
      const m = await this.chat.message(tx, scope.where!, a.messageId);
      if (m.status !== 'ACTIVE') throw new NotFoundException();
    } else if (t) {
      if (
        t.commentId &&
        !(await tx.taskComment.findFirst({
          where: { id: t.commentId, deletedAt: null, moderatedAt: null },
        }))
      )
        throw new NotFoundException();
      if (t.deletedAt && f.state !== 'DELETED') throw new NotFoundException();
    } else if (f.ownerUserId !== c.userId) throw new NotFoundException();
    return { a, t };
  }
  async scoped<T>(
    c: CustomerContext,
    id: string,
    write: boolean,
    fn: (
      tx: Prisma.TransactionClient,
      f: StoredFile,
      s: Scope,
      links: Awaited<ReturnType<FilesService['available']>>,
    ) => Promise<T>,
  ) {
    const initial = await this.db.storedFile.findUnique({ where: { id } });
    if (!initial) throw new NotFoundException();
    return this.context(c, initial, write, async (tx, s) => {
      const f = await lockFile(tx, id);
      const links = await this.available(tx, c, f, s);
      return fn(tx, f, s, links);
    });
  }
  async quota(c: CustomerContext) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, c);
      const q = await tx.fileQuota.findUnique({ where: { userId: c.userId } });
      return {
        usedBytes: Number(q?.usedBytes ?? 0),
        limitBytes: FREE_QUOTA_BYTES,
      };
    });
  }
  intent(c: CustomerContext, input: FileIntentInput) {
    this.providers();
    const meta = fileName(input.filename, input.mimeType);
    if (input.sizeBytes > MAX_FILE_BYTES) throw new PayloadTooLargeException();
    const ctx: Context = {
      context: input.context,
      workspaceId: input.workspaceId?.toLowerCase() ?? null,
      roomId: null,
      conversationId: input.conversationId?.toLowerCase() ?? null,
      taskId: input.taskId?.toLowerCase() ?? null,
      planId: input.planId?.toLowerCase() ?? null,
    };
    return this.context(c, ctx, true, async (tx, s) => {
      if (ctx.context === 'TASK') this.taskLimit();
      ctx.roomId = s.roomId ?? null;
      const old = await tx.storedFile.findUnique({
        where: {
          ownerUserId_clientUploadId: {
            ownerUserId: c.userId,
            clientUploadId: input.clientUploadId,
          },
        },
      });
      if (old) {
        if (
          old.context !== ctx.context ||
          old.workspaceId !== ctx.workspaceId ||
          old.roomId !== ctx.roomId ||
          old.conversationId !== ctx.conversationId ||
          old.taskId !== ctx.taskId ||
          old.planId !== ctx.planId ||
          old.originalName !== meta.name ||
          old.claimedMime !== input.mimeType ||
          old.reservedBytes !== BigInt(input.sizeBytes) ||
          old.expectedSha256 !== input.sha256
        )
          throw new ConflictException();
        await this.available(tx, c, old, s);
        return fileView(old);
      }
      const rate = Number(this.config.get('FILE_INTENTS_PER_MINUTE'));
      if (!Number.isInteger(rate) || rate < 1)
        throw new ServiceUnavailableException();
      await this.chat.limit(tx, c.userId, 'FILE_INTENT', 60, rate, s.now);
      const q = await tx.fileQuota.findUnique({ where: { userId: c.userId } });
      if (Number(q?.usedBytes ?? 0) + input.sizeBytes > FREE_QUOTA_BYTES)
        throw new ConflictException('Storage quota exhausted');
      const ttl = Number(this.config.get('FILE_UPLOAD_INTENT_TTL_SECONDS'));
      const f = await tx.storedFile.create({
        data: {
          ...ctx,
          ownerUserId: c.userId,
          clientUploadId: input.clientUploadId,
          originalName: meta.name,
          extension: meta.extension,
          claimedMime: input.mimeType,
          reservedBytes: input.sizeBytes,
          chargedBytes: input.sizeBytes,
          expectedSha256: input.sha256,
          storageKey: 'quarantine/' + randomUUID() + '/' + randomUUID(),
          expiresAt:
            Number.isInteger(ttl) && ttl > 0
              ? new Date(s.now.getTime() + ttl * 1000)
              : null,
        },
      });
      await fileEvent(tx, f, 'FILE_UPLOAD_INTENT_CREATED', c.userId);
      return fileView(f);
    });
  }
  status(c: CustomerContext, id: string) {
    return this.scoped(c, id, false, async (_tx, f) => fileView(f));
  }
  async upload(
    c: CustomerContext,
    id: string,
    source: Readable,
    contentType: string | undefined,
    contentLength: string | undefined,
  ) {
    this.providers();
    if (
      contentType !== 'application/octet-stream' ||
      !contentLength ||
      !/^\d+$/.test(contentLength)
    )
      throw new BadRequestException();
    const length = Number(contentLength);
    if (length > MAX_FILE_BYTES) throw new PayloadTooLargeException();
    const timeout = Number(this.config.get('FILE_UPLOAD_TIMEOUT_MS'));
    if (!Number.isInteger(timeout) || timeout < 1)
      throw new ServiceUnavailableException();
    const f = await this.scoped(c, id, true, async (tx, f, s) => {
      if (f.ownerUserId !== c.userId) throw new NotFoundException();
      if (
        f.state !== 'PENDING_UPLOAD' ||
        f.uploadStartedAt ||
        (f.expiresAt && f.expiresAt <= s.now)
      )
        throw new ConflictException();
      if (length < 1 || length > Number(f.reservedBytes))
        throw new PayloadTooLargeException();
      return tx.storedFile.update({
        where: { id },
        data: { uploadStartedAt: s.now },
      });
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    timer.unref();
    let bytes = 0;
    const hash = createHash('sha256');
    const check = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytes += chunk.length;
        if (bytes > length || bytes > MAX_FILE_BYTES)
          callback(new PayloadTooLargeException());
        else {
          hash.update(chunk);
          callback(null, chunk);
        }
      },
    });
    try {
      const [identity] = await Promise.all([
        this.store.put(
          f.storageKey,
          check,
          length,
          f.expectedSha256,
          controller.signal,
        ),
        pipeline(source, check, { signal: controller.signal }),
      ]);
      if (
        bytes !== length ||
        identity.bytes !== bytes ||
        !identity.version ||
        hash.digest('hex') !== f.expectedSha256
      )
        throw new ConflictException();
      await this.scoped(c, id, true, async (tx, current, s) => {
        if (current.state !== 'PENDING_UPLOAD' || current.objectVersion)
          throw new ConflictException();
        await tx.storedFile.update({
          where: { id },
          data: {
            objectVersion: identity.version,
            observedBytes: bytes,
            uploadedAt: s.now,
          },
        });
        await fileEvent(tx, current, 'FILE_UPLOAD_STORED', c.userId);
      });
    } catch (e) {
      controller.abort();
      check.destroy();
      source.destroy();
      await this.db.$transaction(async (tx) => {
        const row = await lockFile(tx, id);
        if (row.state === 'PENDING_UPLOAD') {
          await tx.storedFile.update({
            where: { id },
            data: { state: 'REJECTED', failureCode: 'UPLOAD_FAILED' },
          });
          await fileEvent(tx, row, 'FILE_UPLOAD_FAILED', c.userId);
        }
      });
      if (e instanceof HttpException) throw e;
      throw new ServiceUnavailableException();
    } finally {
      clearTimeout(timer);
    }
  }
  async complete(c: CustomerContext, id: string) {
    this.providers();
    return this.scoped(c, id, true, async (tx, f, s) => {
      if (f.ownerUserId !== c.userId) throw new NotFoundException();
      if (f.state === 'READY' || f.state === 'SCANNING') return fileView(f);
      if (
        f.state !== 'PENDING_UPLOAD' ||
        !f.uploadedAt ||
        !f.objectVersion ||
        !f.observedBytes
      )
        throw new ConflictException();
      if (f.expiresAt && f.expiresAt <= s.now) throw new ConflictException();
      let head;
      try {
        head = await this.store.head(f.storageKey, f.objectVersion);
      } catch {
        throw new ServiceUnavailableException();
      }
      if (
        !head ||
        head.version !== f.objectVersion ||
        head.bytes !== Number(f.observedBytes) ||
        head.bytes > Number(f.reservedBytes) ||
        head.bytes > MAX_FILE_BYTES
      )
        throw new ConflictException();
      const next = await tx.storedFile.update({
        where: { id },
        data: { state: 'SCANNING', chargedBytes: f.observedBytes },
      });
      await tx.fileScanJob.create({ data: { fileId: id, availableAt: s.now } });
      await fileEvent(tx, next, 'FILE_SCAN_QUEUED', c.userId);
      return fileView(next);
    });
  }
  bind(c: CustomerContext, id: string, input: FileBindInput) {
    // Parent first, then file rows: consistent with message creation and the SQL content lock.
    return this.db.storedFile
      .findUnique({ where: { id } })
      .then(async (initial) => {
        if (!initial || initial.context === 'TASK')
          throw new NotFoundException();
        return this.context(c, initial, true, async (tx, s) => {
          const m = await this.chat.message(tx, s.where!, input.messageId);
          if (m.senderId !== c.userId) throw new ForbiddenException();
          if (
            m.status !== 'ACTIVE' ||
            m.version !== input.version ||
            s.now.getTime() >= m.createdAt.getTime() + 900000
          )
            throw new ConflictException();
          const existing = await tx.chatAttachment.findUnique({
            where: { fileId: id },
          });
          if (existing?.messageId === m.id && existing.status === 'READY')
            return fileView(await lockFile(tx, id));
          await bindMessageFiles(tx, c.userId, m, [id]);
          await tx.chatMessage.update({
            where: { id: m.id, version: m.version },
            data: { version: { increment: 1 }, editedAt: s.now },
          });
          await fileEvent(tx, await lockFile(tx, id), 'FILE_BOUND', c.userId);
          await this.invalidate(tx, c, initial, m.id);
          return fileView(await lockFile(tx, id));
        });
      });
  }
  bindTask(c: CustomerContext, w: string, p: string, t: string, id: string) {
    return this.context(
      c,
      {
        context: 'TASK',
        workspaceId: w,
        planId: p,
        taskId: t,
        roomId: null,
        conversationId: null,
      },
      true,
      async (tx) => {
        const f = await lockFile(tx, id);
        if (
          f.context !== 'TASK' ||
          f.workspaceId !== w ||
          f.planId !== p ||
          f.taskId !== t ||
          f.ownerUserId !== c.userId ||
          f.state !== 'READY'
        )
          throw new NotFoundException();
        const old = await tx.taskAttachment.findUnique({
          where: { fileId: id },
        });
        if (old) {
          if (
            old.commentId &&
            !(await tx.taskComment.findFirst({
              where: { id: old.commentId, deletedAt: null, moderatedAt: null },
            }))
          )
            throw new NotFoundException();
          if (old.deletedAt) throw new ConflictException();
          return fileView(f);
        }
        const limit = this.taskLimit();
        if (
          (await tx.taskAttachment.count({
            where: { taskId: t, deletedAt: null },
          })) >= limit
        )
          throw new ConflictException();
        await tx.taskAttachment.create({
          data: {
            fileId: id,
            taskId: t,
            workspaceId: w,
            uploadedByUserId: c.userId,
            objectKey: f.storageKey,
            originalFilename: f.originalName,
            mimeType: f.verifiedMime!,
            sizeBytes: f.observedBytes!,
            scanStatus: 'CLEAN',
          },
        });
        await fileEvent(tx, f, 'FILE_BOUND', c.userId);
        return fileView(f);
      },
    );
  }
  taskFiles(c: CustomerContext, w: string, p: string, t: string) {
    return this.context(
      c,
      {
        context: 'TASK',
        workspaceId: w,
        planId: p,
        taskId: t,
        roomId: null,
        conversationId: null,
      },
      false,
      async (tx) => ({
        items: (
          await tx.storedFile.findMany({
            where: {
              taskId: t,
              workspaceId: w,
              planId: p,
              state: 'READY',
              taskAttachment: {
                deletedAt: null,
                OR: [
                  { commentId: null },
                  { comment: { deletedAt: null, moderatedAt: null } },
                ],
              },
            },
            orderBy: { createdAt: 'asc' },
          })
        ).map(fileView),
      }),
    );
  }
  async invalidate(
    tx: Prisma.TransactionClient,
    c: CustomerContext,
    f: Context,
    messageId: string,
  ) {
    if (f.context === 'WORKSPACE_CHAT')
      await this.chat.record(
        tx,
        c,
        f.workspaceId!,
        'CHAT_MESSAGE_UPDATED',
        messageId,
      );
    else
      await this.dm.event(
        tx,
        c,
        'DM_MESSAGE_UPDATED',
        messageId,
        f.conversationId!,
      );
  }
  changeDeletion(c: CustomerContext, id: string, restore = false) {
    return this.scoped(c, id, true, async (tx, f, s, { a, t }) => {
      if (f.ownerUserId !== c.userId) throw new NotFoundException();
      if (restore) {
        if (f.state !== 'DELETED' || f.previousState !== 'READY')
          throw new ConflictException();
        const head = await this.store.head(f.storageKey, f.objectVersion!);
        if (
          !head ||
          head.version !== f.objectVersion ||
          head.bytes !== Number(f.observedBytes)
        )
          throw new ConflictException();
        if (
          t &&
          (await tx.taskAttachment.count({
            where: { taskId: t.taskId, deletedAt: null },
          })) >= this.taskLimit()
        )
          throw new ConflictException();
        if (
          a?.messageId &&
          (await tx.chatAttachment.count({
            where: { messageId: a.messageId, status: { not: 'DELETED' } },
          })) >= 5
        )
          throw new ConflictException();
      } else {
        if (f.state === 'DELETED') return;
        if (f.state === 'EXPIRED') throw new ConflictException();
        if (a?.messageId) {
          const m = await this.chat.message(tx, s.where!, a.messageId);
          if (
            !m.text?.trim() &&
            (await tx.chatAttachment.count({
              where: { messageId: m.id, status: 'READY' },
            })) <= 1
          )
            throw new ConflictException(
              'Delete the attachment-only parent message',
            );
        }
      }
      const next = await tx.storedFile.update({
        where: { id },
        data: restore
          ? { state: 'READY', deletedAt: null }
          : { state: 'DELETED', deletedAt: s.now, previousState: f.state },
      });
      if (a)
        await tx.chatAttachment.update({
          where: { id: a.id },
          data: {
            status: restore ? 'READY' : 'DELETED',
            deletedAt: restore ? null : s.now,
          },
        });
      if (t)
        await tx.taskAttachment.update({
          where: { id: t.id },
          data: { deletedAt: restore ? null : s.now },
        });
      await fileEvent(
        tx,
        next,
        restore ? 'FILE_RESTORED' : 'FILE_SOFT_DELETED',
        c.userId,
      );
      if (t?.commentId)
        await commentFileEvent(tx, t.workspaceId, c.userId, t.commentId);
      if (a?.messageId) await this.invalidate(tx, c, f, a.messageId);
    });
  }
  async stream(c: CustomerContext, id: string, res: Response, bearer: string) {
    let source: Readable | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await this.customerAuth.authenticate(bearer);
      const f = await this.scoped(c, id, false, async (tx, f, _s, { a, t }) => {
        if (f.state !== 'READY' || (!a?.messageId && !t))
          throw new NotFoundException();
        const rate = Number(this.config.get('FILE_DOWNLOADS_PER_MINUTE'));
        if (!Number.isInteger(rate) || rate < 1)
          throw new ServiceUnavailableException();
        await this.chat.limit(
          tx,
          c.userId,
          'FILE_DOWNLOAD',
          60,
          rate,
          await dbTime(tx),
        );
        await fileEvent(tx, f, 'FILE_DOWNLOAD_ALLOWED', c.userId);
        return f;
      });
      if (!this.store.enabled()) throw new ServiceUnavailableException();
      const head = await this.store.head(f.storageKey, f.objectVersion!);
      if (
        !head ||
        head.version !== f.objectVersion ||
        head.bytes !== Number(f.observedBytes)
      )
        throw new ConflictException();
      const timeout = Number(this.config.get('FILE_DOWNLOAD_TIMEOUT_MS'));
      if (!Number.isInteger(timeout) || timeout < 1)
        throw new ServiceUnavailableException();
      const abort = new AbortController();
      timer = setTimeout(() => {
        abort.abort();
        source?.destroy();
        res.destroy();
      }, timeout);
      timer.unref();
      res.once('close', () => abort.abort());
      source = await this.store.read(
        f.storageKey,
        f.objectVersion!,
        abort.signal,
      );
      res.set({
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="download.${f.extension}"`,
        'Content-Length': String(f.observedBytes),
        'Cache-Control': 'private, no-store',
        Pragma: 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Referrer-Policy': 'no-referrer',
        'Accept-Ranges': 'none',
      });
      let count = 0;
      for await (const chunk of source) {
        const bytes = chunk as Buffer;
        for (let offset = 0; offset < bytes.length; offset += 65536) {
          const part = bytes.subarray(offset, offset + 65536);
          count += part.length;
          if (count > Number(f.observedBytes)) throw new ConflictException();
          await this.customerAuth.authenticate(bearer);
          let drained: Promise<unknown> | undefined;
          await this.scoped(c, id, false, async (_tx, current) => {
            if (
              current.state !== 'READY' ||
              current.objectVersion !== f.objectVersion
            )
              throw new NotFoundException();
            if (!res.write(part)) {
              drained = once(res, 'drain', { signal: abort.signal });
              void drained.catch(() => undefined);
            }
          });
          if (drained) await drained;
        }
      }
      if (count !== Number(f.observedBytes)) throw new ConflictException();
      res.end();
    } catch (e) {
      source?.destroy();
      await this.db.$transaction(async (tx) => {
        const a = await tx.auditEvent.create({
          data: {
            actorUserId: c.userId,
            action: 'FILE_DOWNLOAD_DENIED',
            entityType: 'StoredFile',
            entityId: id,
            metadata: { outcome: 'DENIED' },
          },
        });
        await tx.outboxEvent.create({
          data: {
            kind: 'FILE_DOWNLOAD_DENIED',
            safePayload: { entityId: id, eventId: a.id },
          },
        });
      });
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (e instanceof HttpException) throw e;
      throw new ServiceUnavailableException();
    } finally {
      if (timer) clearTimeout(timer);
      source?.destroy();
    }
  }
}
