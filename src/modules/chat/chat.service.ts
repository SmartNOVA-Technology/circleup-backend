import { MessagePolicyClock } from './policy-clock.js';
import { messageCase, workspaceDecision } from '../moderation/writer.js';
import { bindMessageFiles, attachmentIds } from '../attachments/binding.js';
import { messageText } from '../chat/policy.js';
import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  HttpException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.module.js';
import type { Prisma, ChatMessage } from '../../generated/prisma/client.js';
import { WorkspaceAccess } from '../workspaces/access.js';
import { WorkspaceEvents } from '../workspaces/events.js';
import { PlanTaskAccess } from '../plans/access.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import {
  disclosure,
  emojiValue,
  historyWhere,
  normalizeText,
} from './policy.js';
import type {
  ChatSendInput,
  ChatEditInput,
  ChatPageInput,
  ChatPolicyInput,
  ChatModerateInput,
} from './dto.js';
export async function dbTime(tx: Prisma.TransactionClient) {
  return (
    await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() as now`
  )[0]!.now;
}
export async function ensureChatRoom(
  tx: Prisma.TransactionClient,
  workspaceId: string,
) {
  return tx.workspaceChatRoom.upsert({
    where: { workspaceId },
    create: { workspaceId },
    update: {},
  });
}
@Injectable()
export class ChatService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
    private readonly transactions: PlanTaskAccess,
    private readonly events: WorkspaceEvents,
    private readonly policyClock: MessagePolicyClock,
  ) {}
  async run<T>(
    c: CustomerContext,
    w: string,
    write: boolean,
    fn: (
      tx: Prisma.TransactionClient,
      room: Awaited<ReturnType<typeof ensureChatRoom>>,
      where: Prisma.ChatMessageWhereInput,
      role: string,
      now: Date,
      admitted: Date,
    ) => Promise<T>,
  ) {
    return this.transactions
      .run(c, w, write, async (tx, role) => {
        const ws = await tx.workspace.findUniqueOrThrow({ where: { id: w } });
        this.access.shared(ws.kind);
        const room = await ensureChatRoom(tx, w);
        const member = await tx.workspaceMember.findUniqueOrThrow({
          where: { workspaceId_userId: { workspaceId: w, userId: c.userId } },
        });
        const period = await tx.chatMembershipPeriod.findFirst({
          where: { membershipId: member.id, endedAt: null },
        });
        if (!period) throw new ForbiddenException();
        const now = await dbTime(tx);
        return fn(
          tx,
          room,
          historyWhere(room.id, period.admittedAt, this.policyClock.now(now)),
          role,
          now,
          period.admittedAt,
        );
      })
      .catch((error: unknown) => {
        if (
          error instanceof Error &&
          error.message.includes('edit deadline or version conflict')
        )
          throw new ConflictException();
        throw error;
      });
  }
  async message(
    tx: Prisma.TransactionClient,
    where: Prisma.ChatMessageWhereInput,
    id: string,
  ) {
    const row = await tx.chatMessage.findFirst({
      where: { AND: [where, { id }] },
    });
    if (!row) throw new NotFoundException();
    return row;
  }
  async view(
    tx: Prisma.TransactionClient,
    where: Prisma.ChatMessageWhereInput,
    row: ChatMessage,
  ) {
    const reply =
      row.replyToMessageId &&
      (await tx.chatMessage.findFirst({
        where: { AND: [where, { id: row.replyToMessageId }] },
        select: { id: true },
      }));
    return {
      attachments:
        row.status === 'ACTIVE'
          ? (
              await tx.chatAttachment.findMany({
                where: {
                  messageId: row.id,
                  message: { AND: [where, { status: 'ACTIVE' }] },
                  status: 'READY',
                  file: { state: 'READY' },
                },
                include: { file: true },
                orderBy: { createdAt: 'asc' },
              })
            ).map((a) => ({
              fileId: a.fileId!,
              displayName: 'download.' + a.file!.extension,
              mimeType: a.file!.verifiedMime!,
              sizeBytes: Number(a.file!.observedBytes!),
            }))
          : [],
      id: row.id,
      senderId: row.senderId,
      text:
        row.status === 'ACTIVE'
          ? (row.text ?? '')
          : row.status === 'DELETED'
            ? 'Message deleted'
            : 'Message hidden',
      status: row.status,
      version: row.version,
      createdAt: row.createdAt,
      editedAt: row.editedAt,
      replyToMessageId: reply ? reply.id : null,
    };
  }
  async limit(
    tx: Prisma.TransactionClient,
    userId: string,
    operation: string,
    seconds: number,
    max: number,
    now: Date,
  ) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('chat-rate:'||${userId}::text,0))::text`;
    const rows = await tx.chatRateEvent.findMany({
      where: {
        userId,
        operation,
        createdAt: { gt: new Date(now.getTime() - seconds * 1000) },
      },
      orderBy: { createdAt: 'asc' },
      take: max,
    });
    if (rows.length >= max)
      throw new HttpException(
        {
          retryAfter: Math.max(
            1,
            Math.ceil(
              (rows[0]!.createdAt.getTime() + seconds * 1000 - now.getTime()) /
                1000,
            ),
          ),
        },
        429,
      );
    await tx.chatRateEvent.create({
      data: { userId, operation, createdAt: now },
    });
  }
  async record(
    tx: Prisma.TransactionClient,
    c: CustomerContext,
    w: string,
    action: string,
    id: string,
    metadata: Prisma.InputJsonObject = {},
  ) {
    await this.events.record(
      tx,
      w,
      c.userId,
      action,
      'ChatMessage',
      id,
      [],
      metadata,
    );
  }
  context(c: CustomerContext, w: string) {
    return this.run(c, w, false, async (_tx, r) => ({
      id: r.id,
      policy: r.historyPolicy,
      version: r.policyVersion,
      disclosure: disclosure(r.historyPolicy),
    }));
  }
  changePolicy(c: CustomerContext, w: string, input: ChatPolicyInput) {
    return this.run(c, w, true, async (tx, r, _where, role, now) => {
      if (role !== 'OWNER') throw new ForbiddenException();
      if (input.version !== r.policyVersion) throw new ConflictException();
      if (input.policy === r.historyPolicy)
        return {
          id: r.id,
          policy: r.historyPolicy,
          version: r.policyVersion,
          disclosure: disclosure(r.historyPolicy),
        };
      const next = await tx.workspaceChatRoom.update({
        where: { id: r.id },
        data: { historyPolicy: input.policy, policyVersion: { increment: 1 } },
      });
      const epoch = await tx.chatPolicyEpoch.create({
        data: {
          roomId: r.id,
          version: next.policyVersion,
          policy: input.policy,
          effectiveAt: now,
        },
      });
      const members = await tx.workspaceMember.findMany({
        where: { workspaceId: w, status: 'ACTIVE' },
        select: { userId: true },
      });
      await this.events.record(
        tx,
        w,
        c.userId,
        'CHAT_POLICY_CHANGED',
        'ChatPolicyEpoch',
        epoch.id,
        members.map((m) => m.userId),
        { policy: input.policy, version: next.policyVersion },
      );
      return {
        id: r.id,
        policy: next.historyPolicy,
        version: next.policyVersion,
        disclosure: disclosure(next.historyPolicy),
      };
    });
  }
  list(c: CustomerContext, w: string, input: ChatPageInput) {
    return this.run(c, w, false, async (tx, _r, where) => {
      let after: Prisma.ChatMessageWhereInput = {};
      if (input.cursor) {
        const m = await this.message(tx, where, input.cursor);
        after = {
          OR: [
            { createdAt: { gt: m.createdAt } },
            { createdAt: m.createdAt, id: { gt: m.id } },
          ],
        };
      }
      const rows = await tx.chatMessage.findMany({
        where: { AND: [where, after] },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: input.limit + 1,
      });
      const items = await Promise.all(
        rows.slice(0, input.limit).map((m) => this.view(tx, where, m)),
      );
      return {
        items,
        nextCursor: rows.length > input.limit ? items.at(-1)!.id : null,
      };
    });
  }
  get(c: CustomerContext, w: string, id: string) {
    return this.run(c, w, false, async (tx, _r, where) =>
      this.view(tx, where, await this.message(tx, where, id)),
    );
  }
  send(c: CustomerContext, w: string, input: ChatSendInput) {
    return this.run(c, w, true, async (tx, r, where, _role, now) => {
      const ids = attachmentIds(input);
      const text = messageText(input.text, ids.length);
      normalizeText(input.clientMessageId);
      if (!input.clientMessageId.trim()) throw new BadRequestException();
      const previous = await tx.chatMessage.findUnique({
        where: {
          senderId_clientMessageId: {
            senderId: c.userId,
            clientMessageId: input.clientMessageId,
          },
        },
      });
      if (previous) {
        const original = await tx.chatMessageRevision.findFirst({
          where: { messageId: previous.id },
          orderBy: { version: 'asc' },
          select: { previousText: true },
        });
        if (
          previous.roomId !== r.id ||
          (original?.previousText ?? previous.text) !== text ||
          previous.replyToMessageId !== (input.replyToMessageId ?? null) ||
          previous.initialFileIds.slice().sort().join() !== ids.join()
        )
          throw new ConflictException();
        return this.view(tx, where, await this.message(tx, where, previous.id));
      }
      if (input.replyToMessageId)
        await this.message(tx, where, input.replyToMessageId);
      await this.limit(tx, c.userId, 'SEND', 60, 30, now);
      const row = await tx.chatMessage.create({
        data: {
          roomId: r.id,
          workspaceId: w,
          senderId: c.userId,
          text,
          initialFileIds: ids,
          replyToMessageId: input.replyToMessageId,
          clientMessageId: input.clientMessageId,
        },
      });
      await bindMessageFiles(tx, c.userId, row, ids);
      await this.record(tx, c, w, 'CHAT_MESSAGE_CREATED', row.id);
      return this.view(tx, where, row);
    });
  }
  edit(c: CustomerContext, w: string, id: string, input: ChatEditInput) {
    return this.run(c, w, true, async (tx, _r, where, _role, now) => {
      const row = await this.message(tx, where, id);
      if (row.senderId !== c.userId) throw new ForbiddenException();
      if (
        row.status !== 'ACTIVE' ||
        row.text === null ||
        this.policyClock.now(now).getTime() >=
          row.createdAt.getTime() + 900000 ||
        row.version !== input.version
      )
        throw new ConflictException();
      const ids = attachmentIds(input);
      const currentFiles = await tx.chatAttachment.findMany({
        where: { messageId: row.id, status: 'READY' },
        select: { fileId: true },
      });
      const added = ids.filter(
        (id) => !currentFiles.some((f) => f.fileId === id),
      );
      const text =
        input.text === undefined
          ? row.text!
          : messageText(input.text, currentFiles.length + added.length);
      await bindMessageFiles(tx, c.userId, row, ids);
      if (text === row.text && !added.length) return this.view(tx, where, row);
      if (text !== row.text)
        await tx.chatMessageRevision.create({
          data: {
            messageId: id,
            version: row.version,
            previousText: row.text!,
            newText: text,
          },
        });
      const next = await tx.chatMessage.update({
        where: { id, version: input.version },
        data: { text, editedAt: now, version: { increment: 1 } },
      });
      await this.record(tx, c, w, 'CHAT_MESSAGE_UPDATED', id);
      return this.view(tx, where, next);
    });
  }
  remove(c: CustomerContext, w: string, id: string, version: number) {
    return this.run(c, w, true, async (tx, _r, where, _role, now) => {
      const row = await this.message(tx, where, id);
      if (row.senderId !== c.userId) throw new ForbiddenException();
      if (row.version !== version) throw new ConflictException();
      if (row.status === 'DELETED') return this.view(tx, where, row);
      const next = await tx.chatMessage.update({
        where: { id, version },
        data: { status: 'DELETED', deletedAt: now, version: { increment: 1 } },
      });
      await this.record(tx, c, w, 'CHAT_MESSAGE_DELETED', id);
      return this.view(tx, where, next);
    });
  }
  reactions(
    c: CustomerContext,
    w: string,
    id: string,
    emoji?: string,
    remove = false,
  ) {
    return this.run(
      c,
      w,
      emoji !== undefined,
      async (tx, _r, where, _role, now) => {
        const m = await this.message(tx, where, id);
        if (m.status !== 'ACTIVE') throw new NotFoundException();
        if (emoji !== undefined) {
          emoji = emojiValue(emoji);
          await this.limit(tx, c.userId, 'REACTION', 60, 120, now);
          if (remove)
            await tx.chatReaction.deleteMany({
              where: { messageId: id, userId: c.userId, emoji },
            });
          else
            await tx.chatReaction.upsert({
              where: {
                messageId_userId_emoji: {
                  messageId: id,
                  userId: c.userId,
                  emoji,
                },
              },
              create: { messageId: id, userId: c.userId, emoji },
              update: {},
            });
          await this.record(tx, c, w, 'CHAT_REACTION_CHANGED', id);
        }
        const rows = await tx.chatReaction.groupBy({
          by: ['emoji'],
          where: { messageId: id },
          _count: { _all: true },
          orderBy: { emoji: 'asc' },
        });
        return rows.map((r) => ({ emoji: r.emoji, count: r._count._all }));
      },
    );
  }
  read(c: CustomerContext, w: string, id?: string) {
    return this.run(c, w, false, async (tx, r, where, _role, now, admitted) => {
      let cursor = await tx.chatReadCursor.findFirst({
        where: { roomId: r.id, userId: c.userId },
      });
      let old =
        cursor?.lastReadAt &&
        cursor.lastReadAt >= admitted &&
        cursor.lastReadMessageId
          ? await tx.chatMessage.findFirst({
              where: { AND: [where, { id: cursor.lastReadMessageId }] },
            })
          : null;
      if (id) {
        const m = await this.message(tx, where, id);
        if (
          !old ||
          m.createdAt > old.createdAt ||
          (m.createdAt.getTime() === old.createdAt.getTime() && m.id > old.id)
        ) {
          const data = { lastReadMessageId: id, lastReadAt: now };
          cursor = await tx.chatReadCursor.upsert({
            where: { id: cursor?.id ?? '00000000-0000-4000-8000-000000000000' },
            create: { roomId: r.id, workspaceId: w, userId: c.userId, ...data },
            update: data,
          });
          old = m;
        }
      }
      const after = old
        ? {
            OR: [
              { createdAt: { gt: old.createdAt } },
              { createdAt: old.createdAt, id: { gt: old.id } },
            ],
          }
        : {};
      return {
        messageId: old?.id ?? null,
        unread: await tx.chatMessage.count({
          where: { AND: [where, after, { status: 'ACTIVE' }] },
        }),
      };
    });
  }
  report(c: CustomerContext, w: string, id: string, reason: string) {
    return this.run(c, w, true, async (tx, _r, where, _role, now) => {
      const reported = await this.message(tx, where, id);
      reason = normalizeText(reason);
      if ([...reason].length > 500) throw new BadRequestException();
      const prior = await tx.chatMessageReport.findFirst({
        where: { messageId: id, reporterId: c.userId, status: 'OPEN' },
      });
      if (prior) return { id: prior.id, messageId: id, status: prior.status };
      await this.limit(tx, c.userId, 'REPORT', 3600, 10, now);
      const report = await tx.chatMessageReport.create({
        data: {
          messageId: id,
          reporterId: c.userId,
          reason,
          reportedVersion: reported.version,
        },
      });
      await messageCase(tx, report.id);
      await this.record(tx, c, w, 'CHAT_MESSAGE_REPORTED', id, {
        reportId: report.id,
      });
      return { id: report.id, messageId: id, status: report.status };
    });
  }
  async denied(c: CustomerContext, w: string) {
    // No supplied message/report identifiers or content in unsuccessful-access audit.
    await this.db.auditEvent.create({
      data: {
        actorUserId: c.userId,
        action: 'CHAT_MODERATION_DENIED',
        entityType: 'User',
        entityId: c.userId,
        metadata: { requestedWorkspaceId: w },
      },
    });
  }
  async moderate(
    c: CustomerContext,
    w: string,
    reportId: string,
    input?: ChatModerateInput,
  ) {
    try {
      return await this.run(c, w, !!input, async (tx, _r, where, role) => {
        if (!['OWNER', 'ADMIN'].includes(role)) throw new ForbiddenException();
        const report = await tx.chatMessageReport.findFirst({
          where: {
            id: reportId,
            message: { workspaceId: w, roomId: { not: null } },
          },
          include: { message: true },
        });
        if (!report) throw new NotFoundException();
        if (input) {
          input.reason = normalizeText(input.reason);
          if ([...input.reason].length > 500) throw new BadRequestException();
          const m = report.message;
          let privateDecisionId: string | undefined;
          if (input.version !== m.version) throw new ConflictException();
          if (input.action !== 'CLOSE') {
            if (m.status === 'DELETED') throw new ConflictException();
            const status = input.action === 'HIDE' ? 'MODERATED' : 'ACTIVE';
            if (m.status !== status) {
              await tx.chatMessage.update({
                where: { id: m.id, version: input.version },
                data: { status, version: { increment: 1 } },
              });
              privateDecisionId = (
                await workspaceDecision(
                  tx,
                  reportId,
                  c.userId,
                  input.reason,
                  input.action,
                  m.status,
                  m.version,
                )
              ).id;
            }
          } else {
            await tx.chatMessageReport.update({
              where: { id: reportId },
              data: { status: 'CLOSED' },
            });
            if (report.status !== 'CLOSED')
              privateDecisionId = (
                await workspaceDecision(
                  tx,
                  reportId,
                  c.userId,
                  input.reason,
                  'RESOLVE',
                )
              ).id;
          }
          if (!privateDecisionId)
            privateDecisionId = (
              await workspaceDecision(
                tx,
                reportId,
                c.userId,
                input.reason,
                'NO_CHANGE',
              )
            ).id;
          await this.record(tx, c, w, 'CHAT_MODERATION_DECIDED', m.id, {
            reportId,
            decision: input.action,
            decisionId: privateDecisionId,
            previousStatus: m.status,
            outcome:
              input.action === 'CLOSE'
                ? 'REPORT_CLOSED'
                : input.action === 'HIDE'
                  ? 'MODERATED'
                  : 'ACTIVE',
          });
        } else
          await this.record(
            tx,
            c,
            w,
            'CHAT_EVIDENCE_VIEWED',
            report.messageId,
            { reportId },
          );
        const m = await tx.chatMessage.findUniqueOrThrow({
          where: { id: report.messageId },
        });
        // Evidence context is deliberately zero surrounding messages. Author deletion wins.
        const evidence = m;
        return {
          id: report.id,
          messageId: report.messageId,
          status: input?.action === 'CLOSE' ? 'CLOSED' : report.status,
          reason: report.reason,
          message: {
            ...(await this.view(tx, where, evidence)),
            ...(m.status === 'MODERATED' ? { text: m.text ?? '' } : {}),
          },
        };
      });
    } catch (error) {
      if (
        error instanceof ForbiddenException ||
        error instanceof NotFoundException
      )
        await this.denied(c, w);
      throw error;
    }
  }
}
