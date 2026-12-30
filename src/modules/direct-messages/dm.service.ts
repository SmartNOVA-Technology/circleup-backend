import { MessagePolicyClock } from '../chat/policy-clock.js';
import { messageCase } from '../moderation/writer.js';
import { bindMessageFiles, attachmentIds } from '../attachments/binding.js';
import { messageText } from '../chat/policy.js';
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  ServiceUnavailableException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../../database/database.module.js';
import type {
  Prisma,
  DirectConversation,
  DirectConversationParticipant,
  DirectMessageRequest,
} from '../../generated/prisma/client.js';
import { WorkspaceAccess } from '../workspaces/access.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import { ChatService, dbTime } from '../chat/chat.service.js';
import { normalizeText, emojiValue } from '../chat/policy.js';
import type {
  ChatSendInput,
  ChatEditInput,
  ChatPageInput,
} from '../chat/dto.js';
import type { DmConversationPageInput } from './dto.js';
const active = {
  status: 'ACTIVE' as const,
  emailVerifiedAt: { not: null },
  deletedAt: null,
};
export const pairKey = (a: string, b: string) =>
  [a.toLowerCase(), b.toLowerCase()].sort().join(':');
type Conversation = DirectConversation & {
  participants: DirectConversationParticipant[];
};
const requestView = (
  r: DirectMessageRequest,
  conversationId: string | null = null,
) => ({
  id: r.id,
  senderId: r.senderId,
  recipientId: r.recipientId,
  status: r.status,
  createdAt: r.createdAt,
  resolvedAt: r.resolvedAt,
  conversationId,
});
@Injectable()
export class DmService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
    private readonly chat: ChatService,
    private readonly config: ConfigService,
    private readonly policyClock: MessagePolicyClock,
  ) {}
  async pair<T>(
    c: CustomerContext,
    peer: string,
    fn: (tx: Prisma.TransactionClient, now: Date, key: string) => Promise<T>,
    eligible = true,
    allowBlock = false,
  ): Promise<T> {
    peer = peer.toLowerCase();
    if (peer === c.userId) throw new NotFoundException();
    for (let attempt = 0; ; attempt++)
      try {
        return await this.db.$transaction(
          async (tx) => {
            const lockedUsers = await tx.$queryRaw<
              Array<{ id: string }>
            >`SELECT id FROM "User" WHERE id IN (${c.userId}::uuid,${peer}::uuid) ORDER BY id FOR NO KEY UPDATE`;
            await this.access.actor(tx, c);
            if (
              eligible &&
              (await tx.user.count({
                where: { id: { in: [c.userId, peer] }, ...active },
              })) !== 2
            )
              throw new NotFoundException();
            // Missing peers retain the original non-enumerating error/no-op behavior.
            // A control-only unblock needs no metadata grant for a nonexistent peer.
            if (lockedUsers.some((u) => u.id === peer))
              await this.access.compatibility.account(tx, peer);
            const key = pairKey(c.userId, peer);
            await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('dm-pair:'||${key},0))::text`;
            if (!allowBlock && (await this.blocked(tx, c.userId, peer)))
              throw new NotFoundException();
            return fn(tx, await dbTime(tx), key);
          },
          { maxWait: 5000, timeout: 15000 },
        );
      } catch (error) {
        const e = error as {
          code?: string;
          message?: string;
          meta?: { driverAdapterError?: { cause?: { originalCode?: string } } };
        };
        if (e.message?.includes('edit deadline or version conflict'))
          throw new ConflictException();
        const sql = e.meta?.driverAdapterError?.cause?.originalCode;
        if (
          e.code !== 'P2034' &&
          !(e.code === 'P2010' && ['40P01', '40001'].includes(sql ?? ''))
        )
          throw error;
        if (attempt === 2) throw new ConflictException();
      }
  }
  async blocked(tx: Prisma.TransactionClient, a: string, b: string) {
    return (
      (await tx.userBlock.count({
        where: {
          OR: [
            { blockerId: a, blockedId: b },
            { blockerId: b, blockedId: a },
          ],
        },
      })) > 0
    );
  }
  async only<T>(
    c: CustomerContext,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, c);
      return fn(tx);
    });
  }
  async blockedPeers(tx: Prisma.TransactionClient, id: string) {
    const rows = await tx.userBlock.findMany({
      where: { OR: [{ blockerId: id }, { blockedId: id }] },
      select: { blockerId: true, blockedId: true },
    });
    return rows.map((r) => (r.blockerId === id ? r.blockedId : r.blockerId));
  }
  async context(
    tx: Prisma.TransactionClient,
    c: CustomerContext,
    w: string,
    peer: string,
  ) {
    try {
      const { workspace } = await this.access.scope(tx, c, w);
      this.access.shared(workspace.kind);
      await this.access.eligibleMember(tx, w, peer);
    } catch (error) {
      if (
        error instanceof ConflictException ||
        error instanceof NotFoundException ||
        error instanceof ForbiddenException
      )
        throw new NotFoundException();
      throw error;
    }
  }
  async event(
    tx: Prisma.TransactionClient,
    c: CustomerContext,
    kind: string,
    id: string,
    conversationId?: string,
    requestId?: string,
    metadata: Prisma.InputJsonObject = {},
  ) {
    const request = requestId
      ? await tx.directMessageRequest.findUniqueOrThrow({
          where: { id: requestId },
          select: { senderId: true, recipientId: true },
        })
      : null;
    const audit = await tx.auditEvent.create({
      data: {
        actorUserId: c.userId,
        action: kind,
        entityType: conversationId
          ? 'DirectConversation'
          : requestId
            ? 'DirectMessageRequest'
            : 'User',
        entityId: conversationId ?? requestId ?? id,
        metadata,
      },
    });
    await tx.outboxEvent.create({
      data: {
        kind,
        safePayload: {
          entityId: id,
          eventId: audit.id,
          ...(conversationId ? { conversationId } : {}),
          ...(requestId ? { requestId } : {}),
          actorId: c.userId,
          ...(request
            ? { recipientIds: [request.senderId, request.recipientId] }
            : {}),
        },
      },
    });
  }
  async request(c: CustomerContext, w: string, peer: string) {
    peer = peer.toLowerCase();
    if (peer === c.userId) throw new NotFoundException();
    // Fence recipient selection through the caller's authorized member projection
    // before any pair-wide identity lookup; recheck atomically below after locking.
    await this.only(c, (tx) => this.context(tx, c, w, peer));
    return this.pair(c, peer, async (tx, now, key) => {
      await this.context(tx, c, w, peer);
      const previous = await tx.directMessageRequest.findFirst({
        where: {
          OR: [
            { senderId: c.userId, recipientId: peer },
            { senderId: peer, recipientId: c.userId },
          ],
        },
        include: { conversation: true },
      });
      if (previous) {
        if (
          previous.pairKey === key &&
          previous.senderId === c.userId &&
          ['PENDING', 'ACCEPTED'].includes(previous.status) &&
          !previous.conversation?.closedAt
        )
          return requestView(previous, previous.conversation?.id ?? null);
        throw new ConflictException();
      }
      if (await tx.directConversation.findUnique({ where: { pairKey: key } }))
        throw new ConflictException();
      const budget = Number(
        this.config.get<number | string>('DM_REQUESTS_PER_HOUR') ?? 10,
      );
      if (budget !== 10) throw new ServiceUnavailableException();
      await this.chat.limit(tx, c.userId, 'DM_REQUEST', 3600, budget, now);
      const r = await tx.directMessageRequest.create({
        data: {
          senderId: c.userId,
          recipientId: peer,
          pairKey: key,
          contextWorkspaceId: w,
        },
      });
      await this.event(tx, c, 'DM_REQUEST_CREATED', r.id, undefined, r.id);
      return requestView(r);
    });
  }
  async requestScope<T>(
    c: CustomerContext,
    id: string,
    fn: (
      tx: Prisma.TransactionClient,
      r: DirectMessageRequest,
      now: Date,
    ) => Promise<T>,
  ) {
    const initial = await this.db.directMessageRequest.findFirst({
      where: {
        id,
        pairKey: { not: null },
        OR: [{ senderId: c.userId }, { recipientId: c.userId }],
      },
    });
    if (!initial) throw new NotFoundException();
    return this.pair(
      c,
      initial.senderId === c.userId ? initial.recipientId : initial.senderId,
      async (tx, now) =>
        fn(
          tx,
          await tx.directMessageRequest.findUniqueOrThrow({ where: { id } }),
          now,
        ),
    );
  }
  requestGet(c: CustomerContext, id: string) {
    return this.requestScope(c, id, async (tx, r) => {
      const conversation = await tx.directConversation.findFirst({
        where: { consentRequestId: r.id, closedAt: null },
      });
      return requestView(r, conversation?.id ?? null);
    });
  }

  requests(c: CustomerContext, page: ChatPageInput) {
    return this.only(c, async (tx) => {
      const blocked = await this.blockedPeers(tx, c.userId);
      const where: Prisma.DirectMessageRequestWhereInput = {
        pairKey: { not: null },
        OR: [{ senderId: c.userId }, { recipientId: c.userId }],
        sender: { ...active },
        recipient: { ...active },
        senderId: { notIn: blocked },
        recipientId: { notIn: blocked },
      };
      if (
        page.cursor &&
        !(await tx.directMessageRequest.findFirst({
          where: { AND: [where, { id: page.cursor }] },
        }))
      )
        throw new NotFoundException();
      const rows = await tx.directMessageRequest.findMany({
        where: { AND: [where, page.cursor ? { id: { gt: page.cursor } } : {}] },
        orderBy: { id: 'asc' },
        take: page.limit + 1,
        include: { conversation: true },
      });
      return {
        items: rows
          .slice(0, page.limit)
          .map((r) =>
            requestView(
              r,
              r.conversation?.closedAt === null ? r.conversation.id : null,
            ),
          ),
        nextCursor: rows.length > page.limit ? rows[page.limit - 1]!.id : null,
      };
    });
  }
  async decide(
    c: CustomerContext,
    id: string,
    decision: 'ACCEPTED' | 'DECLINED' | 'CANCELLED',
  ) {
    const initial = await this.db.directMessageRequest.findFirst({
      where: {
        id,
        pairKey: { not: null },
        OR: [{ senderId: c.userId }, { recipientId: c.userId }],
      },
    });
    if (!initial) throw new NotFoundException();
    const peer =
      initial.senderId === c.userId ? initial.recipientId : initial.senderId;
    return this.pair(
      c,
      peer,
      async (tx, now, key) => {
        const r = await tx.directMessageRequest.findUniqueOrThrow({
          where: { id },
          include: { conversation: true },
        });
        if (
          (decision === 'CANCELLED' ? r.senderId : r.recipientId) !== c.userId
        )
          throw new ForbiddenException();
        if (r.status === decision) {
          if (r.conversation?.closedAt) throw new NotFoundException();
          return requestView(r, r.conversation?.id ?? null);
        }
        if (r.status !== 'PENDING') throw new ConflictException();
        if (decision === 'ACCEPTED')
          await this.context(tx, c, r.contextWorkspaceId!, peer);
        const resolved = await tx.directMessageRequest.update({
          where: { id },
          data: { status: decision, resolvedAt: now },
        });
        let conversation: DirectConversation | null = null;
        if (decision === 'ACCEPTED') {
          if (
            await tx.directConversation.findUnique({ where: { pairKey: key } })
          )
            throw new ConflictException();
          conversation = await tx.directConversation.create({
            data: {
              pairKey: key,
              consentRequestId: r.id,
              participants: {
                create: [{ userId: r.senderId }, { userId: r.recipientId }],
              },
            },
          });
        }
        await this.event(
          tx,
          c,
          'DM_REQUEST_' + decision,
          r.id,
          conversation?.id,
          r.id,
        );
        return requestView(resolved, conversation?.id ?? null);
      },
      decision === 'ACCEPTED',
    );
  }
  async scope<T>(
    c: CustomerContext,
    id: string,
    fn: (
      tx: Prisma.TransactionClient,
      d: Conversation,
      where: Prisma.ChatMessageWhereInput,
      now: Date,
    ) => Promise<T>,
    control = false,
  ) {
    const initial = await this.db.directConversation.findFirst({
      where: {
        id,
        consentRequestId: { not: null },
        participants: { some: { userId: c.userId } },
      },
      select: { participants: { select: { userId: true } } },
    });
    if (!initial || initial.participants.length !== 2)
      throw new NotFoundException();
    const peer = initial.participants.find(
      (p) => p.userId !== c.userId,
    )?.userId;
    if (!peer) throw new NotFoundException();
    return this.pair(
      c,
      peer,
      async (tx, now) => {
        const d = await tx.directConversation.findFirst({
          where: {
            id,
            consentRequest: { status: 'ACCEPTED', pairKey: { not: null } },
            ...(control ? {} : { closedAt: null }),
          },
          include: { participants: true },
        });
        if (
          !d ||
          d.participants.length !== 2 ||
          !d.participants.some((p) => p.userId === c.userId)
        )
          throw new NotFoundException();
        return fn(
          tx,
          d,
          { conversationId: id, roomId: null, epochId: null },
          now,
        );
      },
      !control,
      control,
    );
  }
  view(c: CustomerContext, d: Conversation) {
    return {
      id: d.id,
      peerId: d.participants.find((p) => p.userId !== c.userId)!.userId,
      createdAt: d.createdAt,
      hiddenAt: d.participants.find((p) => p.userId === c.userId)!.hiddenAt,
    };
  }
  get(c: CustomerContext, id: string) {
    return this.scope(c, id, async (_tx, d) => this.view(c, d));
  }
  conversations(c: CustomerContext, page: DmConversationPageInput) {
    return this.only(c, async (tx) => {
      const blocked = await this.blockedPeers(tx, c.userId);
      const where: Prisma.DirectConversationWhereInput = {
        closedAt: null,
        consentRequest: { status: 'ACCEPTED', pairKey: { not: null } },
        participants: {
          some: {
            userId: c.userId,
            hiddenAt: page.view === 'hidden' ? { not: null } : null,
          },
        },
        AND: [
          { participants: { every: { user: { ...active } } } },
          { participants: { none: { userId: { in: blocked } } } },
        ],
      };
      if (
        page.cursor &&
        !(await tx.directConversation.findFirst({
          where: { AND: [where, { id: page.cursor }] },
        }))
      )
        throw new NotFoundException();
      const rows = await tx.directConversation.findMany({
        where: { AND: [where, page.cursor ? { id: { gt: page.cursor } } : {}] },
        orderBy: { id: 'asc' },
        take: page.limit + 1,
        include: { participants: true },
      });
      return {
        items: rows.slice(0, page.limit).map((d) => this.view(c, d)),
        nextCursor: rows.length > page.limit ? rows[page.limit - 1]!.id : null,
      };
    });
  }
  hide(c: CustomerContext, id: string, hidden: boolean) {
    return this.scope(
      c,
      id,
      async (tx, d, _where, now) => {
        const p = d.participants.find((x) => x.userId === c.userId)!;
        if (!!p.hiddenAt !== hidden) {
          await tx.directConversationParticipant.update({
            where: { id: p.id },
            data: { hiddenAt: hidden ? now : null },
          });
          await this.event(tx, c, 'DM_INBOX_CHANGED', id, id, undefined, {
            hidden,
          });
          p.hiddenAt = hidden ? now : null;
        }
        return this.view(c, d);
      },
      true,
    );
  }
  async block(c: CustomerContext, peer: string, remove: boolean, w?: string) {
    peer = peer.toLowerCase();
    return this.pair(
      c,
      peer,
      async (tx, now, key) => {
        const known =
          (await tx.directMessageRequest.findFirst({
            where: {
              OR: [
                { senderId: c.userId, recipientId: peer },
                { senderId: peer, recipientId: c.userId },
              ],
            },
          })) ||
          (await tx.directConversation.findUnique({ where: { pairKey: key } }));
        const old = await tx.userBlock.findUnique({
          where: {
            blockerId_blockedId: { blockerId: c.userId, blockedId: peer },
          },
        });
        if (remove) {
          if (old) {
            await tx.userBlock.delete({ where: { id: old.id } });
            await this.event(
              tx,
              c,
              'DM_BLOCK_REMOVED',
              peer,
              undefined,
              undefined,
              { peerId: peer },
            );
          }
          return;
        }
        if (!known) {
          if (!w) throw new NotFoundException();
          await this.context(tx, c, w, peer);
        }
        if (!old) {
          const conversation = await tx.directConversation.findUnique({
            where: { pairKey: key },
          });
          const pending = await tx.directMessageRequest.findFirst({
            where: { pairKey: key, status: 'PENDING' },
          });
          await tx.userBlock.create({
            data: { blockerId: c.userId, blockedId: peer, createdAt: now },
          });
          await this.event(
            tx,
            c,
            'DM_BLOCK_ADDED',
            peer,
            undefined,
            undefined,
            {
              peerId: peer,
              outcome: 'BLOCKED',
              closedConversationId: conversation?.consentRequestId
                ? conversation.id
                : null,
              cancelledRequestId: pending?.id ?? null,
            },
          );
        }
      },
      false,
      true,
    );
  }
  blocks(c: CustomerContext, page: ChatPageInput) {
    return this.only(c, async (tx) => {
      if (
        page.cursor &&
        !(await tx.userBlock.findFirst({
          where: { id: page.cursor, blockerId: c.userId },
        }))
      )
        throw new NotFoundException();
      const rows = await tx.userBlock.findMany({
        where: {
          blockerId: c.userId,
          ...(page.cursor ? { id: { gt: page.cursor } } : {}),
        },
        orderBy: { id: 'asc' },
        take: page.limit + 1,
      });
      return {
        items: rows.slice(0, page.limit).map((r) => ({ userId: r.blockedId })),
        nextCursor: rows.length > page.limit ? rows[page.limit - 1]!.id : null,
      };
    });
  }
  list(c: CustomerContext, id: string, page: ChatPageInput) {
    return this.scope(c, id, async (tx, _d, where) => {
      let after: Prisma.ChatMessageWhereInput = {};
      if (page.cursor) {
        const p = await this.chat.message(tx, where, page.cursor);
        after = {
          OR: [
            { createdAt: { gt: p.createdAt } },
            { createdAt: p.createdAt, id: { gt: p.id } },
          ],
        };
      }
      const rows = await tx.chatMessage.findMany({
        where: { AND: [where, after] },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: page.limit + 1,
      });
      return {
        items: await Promise.all(
          rows.slice(0, page.limit).map((m) => this.chat.view(tx, where, m)),
        ),
        nextCursor: rows.length > page.limit ? rows[page.limit - 1]!.id : null,
      };
    });
  }
  message(c: CustomerContext, id: string, m: string) {
    return this.scope(c, id, async (tx, _d, where) =>
      this.chat.view(tx, where, await this.chat.message(tx, where, m)),
    );
  }
  send(c: CustomerContext, id: string, input: ChatSendInput) {
    return this.scope(c, id, async (tx, _d, where, now) => {
      const ids = attachmentIds(input);
      const text = messageText(input.text, ids.length);
      normalizeText(input.clientMessageId);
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
        });
        if (
          previous.conversationId !== id ||
          (original?.previousText ?? previous.text) !== text ||
          previous.replyToMessageId !== (input.replyToMessageId ?? null) ||
          previous.initialFileIds.slice().sort().join() !== ids.join()
        )
          throw new ConflictException();
        return this.chat.view(tx, where, previous);
      }
      if (input.replyToMessageId)
        await this.chat.message(tx, where, input.replyToMessageId);
      await this.chat.limit(tx, c.userId, 'SEND', 60, 30, now);
      const m = await tx.chatMessage.create({
        data: {
          conversationId: id,
          senderId: c.userId,
          text,
          initialFileIds: ids,
          clientMessageId: input.clientMessageId,
          replyToMessageId: input.replyToMessageId,
        },
      });
      await bindMessageFiles(tx, c.userId, m, ids);
      await this.event(tx, c, 'DM_MESSAGE_CREATED', m.id, id);
      return this.chat.view(tx, where, m);
    });
  }
  edit(c: CustomerContext, id: string, m: string, input: ChatEditInput) {
    return this.scope(c, id, async (tx, _d, where, now) => {
      const old = await this.chat.message(tx, where, m);
      if (old.senderId !== c.userId) throw new ForbiddenException();
      if (
        old.status !== 'ACTIVE' ||
        old.text === null ||
        old.version !== input.version ||
        this.policyClock.now(now).getTime() >= old.createdAt.getTime() + 900000
      )
        throw new ConflictException();
      const ids = attachmentIds(input);
      const currentFiles = await tx.chatAttachment.findMany({
        where: { messageId: old.id, status: 'READY' },
        select: { fileId: true },
      });
      const added = ids.filter(
        (id) => !currentFiles.some((f) => f.fileId === id),
      );
      const text =
        input.text === undefined
          ? old.text!
          : messageText(input.text, currentFiles.length + added.length);
      await bindMessageFiles(tx, c.userId, old, ids);
      if (text === old.text && !added.length)
        return this.chat.view(tx, where, old);
      if (text !== old.text)
        await tx.chatMessageRevision.create({
          data: {
            messageId: m,
            version: old.version,
            previousText: old.text,
            newText: text,
          },
        });
      const row = await tx.chatMessage.update({
        where: { id: m, version: input.version },
        data: { text, editedAt: now, version: { increment: 1 } },
      });
      await this.event(tx, c, 'DM_MESSAGE_UPDATED', m, id);
      return this.chat.view(tx, where, row);
    });
  }
  remove(c: CustomerContext, id: string, m: string, version: number) {
    return this.scope(c, id, async (tx, _d, where, now) => {
      const old = await this.chat.message(tx, where, m);
      if (old.senderId !== c.userId) throw new ForbiddenException();
      if (old.version !== version) throw new ConflictException();
      if (old.status === 'DELETED') return this.chat.view(tx, where, old);
      const row = await tx.chatMessage.update({
        where: { id: m, version },
        data: { status: 'DELETED', deletedAt: now, version: { increment: 1 } },
      });
      await this.event(tx, c, 'DM_MESSAGE_DELETED', m, id);
      return this.chat.view(tx, where, row);
    });
  }
  reactions(
    c: CustomerContext,
    id: string,
    m: string,
    emoji?: string,
    remove = false,
  ) {
    return this.scope(c, id, async (tx, _d, where, now) => {
      const row = await this.chat.message(tx, where, m);
      if (row.status !== 'ACTIVE') throw new NotFoundException();
      if (emoji !== undefined) {
        emoji = emojiValue(emoji);
        await this.chat.limit(tx, c.userId, 'REACTION', 60, 120, now);
        if (remove)
          await tx.chatReaction.deleteMany({
            where: { messageId: m, userId: c.userId, emoji },
          });
        else
          await tx.chatReaction.upsert({
            where: {
              messageId_userId_emoji: { messageId: m, userId: c.userId, emoji },
            },
            create: { messageId: m, userId: c.userId, emoji },
            update: {},
          });
        await this.event(tx, c, 'DM_REACTION_CHANGED', m, id);
      }
      const rows = await tx.chatReaction.groupBy({
        by: ['emoji'],
        where: { messageId: m },
        _count: { _all: true },
        orderBy: { emoji: 'asc' },
      });
      return rows.map((x) => ({ emoji: x.emoji, count: x._count._all }));
    });
  }
  read(c: CustomerContext, id: string, m?: string) {
    return this.scope(c, id, async (tx, _d, where, now) => {
      const cursor = await tx.chatReadCursor.findFirst({
        where: { conversationId: id, userId: c.userId },
      });
      let old = cursor?.lastReadMessageId
        ? await this.chat.message(tx, where, cursor.lastReadMessageId)
        : null;
      if (m) {
        const row = await this.chat.message(tx, where, m);
        if (
          !old ||
          row.createdAt > old.createdAt ||
          (row.createdAt.getTime() === old.createdAt.getTime() &&
            row.id > old.id)
        ) {
          const data = { lastReadMessageId: m, lastReadAt: now };
          if (cursor)
            await tx.chatReadCursor.update({ where: { id: cursor.id }, data });
          else
            await tx.chatReadCursor.create({
              data: { conversationId: id, userId: c.userId, ...data },
            });
          old = row;
          await this.event(tx, c, 'DM_READ_CHANGED', id, id);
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
          where: {
            AND: [
              where,
              after,
              { status: 'ACTIVE', senderId: { not: c.userId } },
            ],
          },
        }),
      };
    });
  }
  report(c: CustomerContext, id: string, m: string, reason: string) {
    return this.scope(c, id, async (tx, _d, where, now) => {
      const reported = await this.chat.message(tx, where, m);
      reason = normalizeText(reason);
      if ([...reason].length > 500) throw new BadRequestException();
      const old = await tx.chatMessageReport.findFirst({
        where: { messageId: m, reporterId: c.userId, status: 'OPEN' },
      });
      if (old) return { id: old.id, messageId: m, status: old.status };
      await this.chat.limit(tx, c.userId, 'REPORT', 3600, 10, now);
      const r = await tx.chatMessageReport.create({
        data: {
          messageId: m,
          reporterId: c.userId,
          reason,
          reportedVersion: reported.version,
        },
      });
      await messageCase(tx, r.id);
      await this.event(tx, c, 'DM_MESSAGE_REPORTED', m, id, undefined, {
        reportId: r.id,
        messageId: m,
        messageVersion: reported.version,
        messageStatus: reported.status,
      });
      return { id: r.id, messageId: m, status: r.status };
    });
  }
}
