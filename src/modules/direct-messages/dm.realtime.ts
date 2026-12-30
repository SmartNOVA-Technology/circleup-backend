import { Injectable, ValidationPipe } from '@nestjs/common';
import type { Socket } from 'socket.io';
import { isUUID } from 'class-validator';
import { DatabaseService } from '../../database/database.module.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import { ChatService, dbTime } from '../chat/chat.service.js';
import {
  ChatPageInput,
  ChatSendInput,
  ChatEditInput,
  ChatVersionInput,
  ChatReactionInput,
  ChatReadInput,
  ChatReportInput,
} from '../chat/dto.js';
import { DmService } from './dm.service.js';
export interface DmConnection {
  socket: Socket;
  id: string;
  context: CustomerContext;
  dms: Map<string, Date>;
  requestSince?: Date;
}
const messageKinds = [
  'DM_MESSAGE_CREATED',
  'DM_MESSAGE_UPDATED',
  'DM_MESSAGE_DELETED',
  'DM_REACTION_CHANGED',
  'DM_READ_CHANGED',
  'DM_INBOX_CHANGED',
];
@Injectable()
export class DmRealtime {
  private pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    validationError: { target: false, value: false },
  });
  constructor(
    private readonly db: DatabaseService,
    private readonly dm: DmService,
    private readonly chat: ChatService,
  ) {}
  async handle(c: DmConnection, event: string, data: unknown) {
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw new Error();
    const { conversationId, messageId, ...input } = data as Record<
      string,
      unknown
    >;
    await this.dm.only(c.context, async (tx) =>
      this.chat.limit(
        tx,
        c.context.userId,
        'SOCKET',
        60,
        120,
        await dbTime(tx),
      ),
    );
    if (event === 'dm.requests.subscribe') {
      if (conversationId !== undefined || messageId !== undefined)
        throw new Error();
      const { eventCursor, ...pageInput } = input;
      const page = await this.pipe.transform(pageInput, {
        type: 'body',
        metatype: ChatPageInput,
      });
      const rows = await this.dm.requests(c.context, page);
      const lease = await this.db.chatSocketLease.findUniqueOrThrow({
        where: { id: c.id },
      });
      let since = new Date(lease.createdAt.getTime() - 30000);
      if (eventCursor !== undefined) {
        if (typeof eventCursor !== 'string' || !isUUID(eventCursor))
          throw new Error();
        const e = await this.db.outboxEvent.findFirst({
          where: {
            id: eventCursor,
            kind: { startsWith: 'DM_REQUEST_' },
            safePayload: {
              path: ['recipientIds'],
              array_contains: [c.context.userId],
            },
          },
        });
        if (!e) throw new Error();
        const p = e.safePayload as Record<string, unknown>;
        if (typeof p.requestId !== 'string') throw new Error();
        await this.dm.requestGet(c.context, p.requestId);
        since = new Date(e.createdAt.getTime() - 30000);
      }
      c.requestSince = since;
      return rows;
    }
    if (typeof conversationId !== 'string' || !isUUID(conversationId))
      throw new Error();
    if (event === 'dm.subscribe') {
      if (messageId !== undefined) throw new Error();
      const { eventCursor, ...pageInput } = input;
      const page = await this.pipe.transform(pageInput, {
        type: 'body',
        metatype: ChatPageInput,
      });
      const conversation = await this.dm.get(c.context, conversationId),
        recovery = await this.dm.list(c.context, conversationId, page);
      const lease = await this.db.chatSocketLease.findUniqueOrThrow({
        where: { id: c.id },
      });
      let since = new Date(lease.createdAt.getTime() - 30000);
      if (eventCursor !== undefined) {
        if (typeof eventCursor !== 'string' || !isUUID(eventCursor))
          throw new Error();
        since = await this.dm.scope(
          c.context,
          conversationId,
          async (tx, _d, where) => {
            const e = await tx.outboxEvent.findFirst({
              where: {
                id: eventCursor,
                kind: { in: messageKinds },
                safePayload: {
                  path: ['conversationId'],
                  equals: conversationId,
                },
              },
            });
            if (!e) throw new Error();
            const p = e.safePayload as Record<string, unknown>;
            if (['DM_INBOX_CHANGED', 'DM_READ_CHANGED'].includes(e.kind)) {
              if (p.actorId !== c.context.userId) throw new Error();
            } else {
              if (typeof p.entityId !== 'string') throw new Error();
              await this.chat.message(tx, where, p.entityId);
            }
            return new Date(e.createdAt.getTime() - 30000);
          },
        );
      }
      c.dms.set(conversationId, since);
      return { conversation, ...recovery };
    }
    if (event === 'dm.unsubscribe') {
      if (messageId !== undefined || Object.keys(input).length)
        throw new Error();
      c.dms.delete(conversationId);
      return {};
    }
    if (event === 'dm.send') {
      if (messageId !== undefined) throw new Error();
      return this.dm.send(
        c.context,
        conversationId,
        await this.pipe.transform(input, {
          type: 'body',
          metatype: ChatSendInput,
        }),
      );
    }
    if (typeof messageId !== 'string' || !isUUID(messageId)) throw new Error();
    if (event === 'dm.edit')
      return this.dm.edit(
        c.context,
        conversationId,
        messageId,
        await this.pipe.transform(input, {
          type: 'body',
          metatype: ChatEditInput,
        }),
      );
    if (event === 'dm.delete') {
      const dto = await this.pipe.transform(input, {
        type: 'body',
        metatype: ChatVersionInput,
      });
      return this.dm.remove(c.context, conversationId, messageId, dto.version);
    }
    if (event === 'dm.react' || event === 'dm.unreact') {
      const dto = await this.pipe.transform(input, {
        type: 'body',
        metatype: ChatReactionInput,
      });
      return this.dm.reactions(
        c.context,
        conversationId,
        messageId,
        dto.emoji,
        event === 'dm.unreact',
      );
    }
    if (event === 'dm.read') {
      if (Object.keys(input).length) throw new Error();
      await this.pipe.transform(
        { messageId },
        { type: 'body', metatype: ChatReadInput },
      );
      return this.dm.read(c.context, conversationId, messageId);
    }
    if (event === 'dm.report') {
      const dto = await this.pipe.transform(input, {
        type: 'body',
        metatype: ChatReportInput,
      });
      return this.dm.report(c.context, conversationId, messageId, dto.reason);
    }
    throw new Error();
  }
  private async fence(tx: Prisma.TransactionClient, c: DmConnection) {
    await tx.$queryRaw`SELECT id FROM "ChatSocketLease" WHERE id=${c.id}::uuid FOR SHARE`;
    const lease = await tx.chatSocketLease.findUniqueOrThrow({
      where: { id: c.id },
    });
    if (lease.expiresAt <= (await dbTime(tx))) throw new Error();
    return lease.expiresAt;
  }
  private receipt(c: DmConnection, eventId: string) {
    return this.db.chatSocketReceipt.upsert({
      where: { leaseId_eventId: { leaseId: c.id, eventId } },
      create: { leaseId: c.id, eventId },
      update: {},
    });
  }
  private emit(
    c: DmConnection,
    name: string,
    data: Record<string, unknown>,
    eventId: string,
  ) {
    c.socket.timeout(1500).emit(name, data, (e: Error | null) => {
      if (!e) void this.receipt(c, eventId).catch(() => undefined);
    });
  }
  async poll(c: DmConnection) {
    if (c.requestSince) {
      const events = await this.db.outboxEvent.findMany({
        where: {
          kind: { startsWith: 'DM_REQUEST_' },
          createdAt: { gte: c.requestSince },
          safePayload: {
            path: ['recipientIds'],
            array_contains: [c.context.userId],
          },
          chatSocketReceipts: { none: { leaseId: c.id } },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: 100,
      });
      for (const e of events) {
        const p = e.safePayload as Record<string, unknown>;
        try {
          if (typeof p.requestId !== 'string') throw new Error();
          await this.dm.requestScope(c.context, p.requestId, async (tx, r) => {
            await this.fence(tx, c);
            this.emit(
              c,
              'dm.request.v1',
              { eventId: e.id, requestId: r.id, status: r.status },
              e.id,
            );
          });
        } catch {
          await this.receipt(c, e.id);
        }
      }
    }
    for (const [id, since] of c.dms)
      try {
        await this.dm.scope(c.context, id, async (tx, _d, where) => {
          const expires = await this.fence(tx, c);
          const events = await tx.outboxEvent.findMany({
            where: {
              kind: { in: messageKinds },
              createdAt: { gte: since },
              safePayload: { path: ['conversationId'], equals: id },
              chatSocketReceipts: { none: { leaseId: c.id } },
            },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            take: 100,
          });
          for (const e of events) {
            const p = e.safePayload as Record<string, unknown>;
            let delivery: Record<string, unknown> | null = null;
            if (['DM_INBOX_CHANGED', 'DM_READ_CHANGED'].includes(e.kind)) {
              if (p.actorId === c.context.userId)
                delivery = {
                  eventId: e.id,
                  conversationId: id,
                  type: 'conversation.changed',
                };
            } else if (typeof p.entityId === 'string') {
              const m = await this.chat.message(tx, where, p.entityId);
              delivery = {
                eventId: e.id,
                conversationId: id,
                type: 'message.invalidated',
                messageId: m.id,
                version: m.version,
              };
            }
            if (delivery) {
              if (expires <= (await dbTime(tx))) throw new Error();
              this.emit(c, 'dm.event.v1', delivery, e.id);
            } else
              await tx.chatSocketReceipt.upsert({
                where: { leaseId_eventId: { leaseId: c.id, eventId: e.id } },
                create: { leaseId: c.id, eventId: e.id },
                update: {},
              });
          }
        });
      } catch {
        c.dms.delete(id);
        c.socket.emit('dm.access.revoked.v1', { conversationId: id });
      }
  }
}
