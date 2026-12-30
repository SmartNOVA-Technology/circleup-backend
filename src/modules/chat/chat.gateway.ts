import { DmRealtime } from '../direct-messages/dm.realtime.js';
import {
  Injectable,
  OnApplicationBootstrap,
  OnApplicationShutdown,
  HttpException,
  ValidationPipe,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Server, type Socket } from 'socket.io';
import { isUUID } from 'class-validator';
import { DatabaseService } from '../../database/database.module.js';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { ChatService, dbTime } from './chat.service.js';
import {
  ChatSendInput,
  ChatEditInput,
  ChatVersionInput,
  ChatReactionInput,
  ChatReadInput,
  ChatReportInput,
} from './dto.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
interface Connection {
  socket: Socket;
  id: string;
  token: string;
  context: CustomerContext;
  rooms: Map<string, Date>;
  dms: Map<string, Date>;
  requestSince?: Date;
  busy: boolean;
}
@Injectable()
export class ChatGateway
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private io?: Server;
  private timer?: NodeJS.Timeout;
  private connections = new Map<string, Connection>();
  private pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    validationError: { target: false, value: false },
  });
  constructor(
    private readonly host: HttpAdapterHost,
    private readonly config: ConfigService,
    private readonly db: DatabaseService,
    private readonly auth: CustomerAuthService,
    private readonly chat: ChatService,
    private readonly dmRealtime: DmRealtime,
  ) {}
  onApplicationBootstrap() {
    if (!this.host.httpAdapter) return; // Background workers have no HTTP adapter.
    const server = this.host.httpAdapter.getHttpServer();
    if (server.listening) this.start();
    else server.once('listening', () => this.start());
  }
  private start() {
    const origins = this.config.getOrThrow<string[]>('CORS_ALLOWED_ORIGINS');
    this.io = new Server(this.host.httpAdapter.getHttpServer(), {
      path: '/api/v1/chat/socket.io',
      transports: ['websocket'],
      maxHttpBufferSize: 131072,
      connectTimeout: 10000,
      cors: { origin: origins, credentials: true },
      allowRequest: (req, callback) =>
        callback(
          null,
          !req.headers.origin || origins.includes(req.headers.origin),
        ),
    });
    this.io.use((socket, next) => {
      void this.connect(socket).then(
        () => next(),
        () => next(new Error('Chat connection refused')),
      );
    });
    this.io.on('connection', (socket) => {
      const c = this.connections.get(socket.id)!;
      socket.on('disconnect', () => {
        this.connections.delete(socket.id);
        void this.db.chatSocketLease
          .deleteMany({ where: { id: c.id } })
          .catch(() => undefined);
      });
      socket.onAny((event: string, data: unknown, ack: unknown) => {
        if (typeof ack !== 'function') return;
        void this.handle(c, event, data).then(
          (result) => ack({ ok: true, data: result }),
          (error) =>
            ack({
              ok: false,
              code: error instanceof HttpException ? error.getStatus() : 400,
            }),
        );
      });
    });
    this.timer = setInterval(() => {
      for (const c of this.connections.values())
        if (!c.busy) {
          c.busy = true;
          void this.poll(c)
            .catch(() => c.socket.disconnect(true))
            .finally(() => {
              c.busy = false;
            });
        }
    }, 500);
    this.timer.unref();
  }
  private async connect(socket: Socket) {
    const token: unknown = socket.handshake.auth.token;
    if (typeof token !== 'string' || token.length > 8192) throw new Error();
    const context = await this.auth.authenticate(token),
      id = randomUUID();
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('chat-sockets:'||${context.userId}::text,0))::text`;
      const now = await dbTime(tx);
      await tx.chatSocketLease.deleteMany({
        where: { userId: context.userId, expiresAt: { lte: now } },
      });
      if (
        (await tx.chatSocketLease.count({
          where: { userId: context.userId },
        })) >= 5
      )
        throw new Error();
      await tx.chatSocketLease.create({
        data: {
          id,
          userId: context.userId,
          expiresAt: new Date(now.getTime() + 15000),
        },
      });
    });
    if (socket.conn.readyState === 'closed') {
      await this.db.chatSocketLease.deleteMany({ where: { id } });
      throw new Error();
    }
    socket.conn.once('close', () => {
      this.connections.delete(socket.id);
      void this.db.chatSocketLease
        .deleteMany({ where: { id } })
        .catch(() => undefined);
    });
    this.connections.set(socket.id, {
      socket,
      id,
      token,
      context,
      rooms: new Map(),
      dms: new Map(),
      busy: false,
    });
  }
  private async alive(c: Connection) {
    c.context = await this.auth.authenticate(c.token);
    const rows = await this.db
      .$executeRaw`UPDATE "ChatSocketLease" SET "expiresAt"=clock_timestamp()+interval '15 seconds' WHERE id=${c.id}::uuid AND "expiresAt">clock_timestamp()`;
    if (rows !== 1) throw new Error();
  }
  private async handle(c: Connection, event: string, data: unknown) {
    await this.alive(c);
    if (event.startsWith('dm.')) return this.dmRealtime.handle(c, event, data);
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw new Error();
    const { workspaceId, messageId, ...input } = data as Record<
      string,
      unknown
    >;
    if (typeof workspaceId !== 'string' || !isUUID(workspaceId))
      throw new Error();
    await this.chat.run(
      c.context,
      workspaceId,
      false,
      async (tx, _r, _where, _role, now) => {
        await this.chat.limit(tx, c.context.userId, 'SOCKET', 60, 120, now);
      },
    );
    if (event === 'chat.subscribe') {
      if (
        messageId !== undefined ||
        Object.keys(input).some(
          (k) => !['cursor', 'limit', 'eventCursor'].includes(k),
        )
      )
        throw new Error();
      const { ChatPageInput } = await import('./dto.js');
      const { eventCursor, ...pageInput } = input;
      const page = await this.pipe.transform(pageInput, {
        type: 'body',
        metatype: ChatPageInput,
      });
      const room = await this.chat.context(c.context, workspaceId);
      // Archive can be read over REST/recovery but must not retain live subscriptions.
      const ws = await this.db.workspace.findUniqueOrThrow({
        where: { id: workspaceId },
      });
      if (ws.status !== 'ACTIVE') throw new Error();
      const recovery = await this.chat.list(c.context, workspaceId, page);
      const started = await this.db.chatSocketLease.findUniqueOrThrow({
        where: { id: c.id },
      });
      let since = new Date(started.createdAt.getTime() - 30000);
      if (eventCursor !== undefined) {
        if (typeof eventCursor !== 'string' || !isUUID(eventCursor))
          throw new Error();
        since = await this.chat.run(
          c.context,
          workspaceId,
          false,
          async (tx, _room, where) => {
            const event = await tx.outboxEvent.findFirst({
              where: {
                id: eventCursor,
                kind: { startsWith: 'CHAT_' },
                safePayload: { path: ['workspaceId'], equals: workspaceId },
              },
            });
            if (!event) throw new Error();
            const payload = event.safePayload as Record<string, unknown>;
            if (event.kind !== 'CHAT_POLICY_CHANGED') {
              if (typeof payload.entityId !== 'string') throw new Error();
              await this.chat.message(tx, where, payload.entityId);
            }
            return new Date(event.createdAt.getTime() - 30000);
          },
        );
      }
      c.rooms.set(workspaceId, since);
      return { room, ...recovery };
    }
    if (event === 'chat.unsubscribe') {
      if (messageId !== undefined || Object.keys(input).length)
        throw new Error();
      c.rooms.delete(workspaceId);
      return {};
    }
    if (event === 'chat.send' && messageId !== undefined) throw new Error();
    if (event === 'chat.send')
      return this.chat.send(
        c.context,
        workspaceId,
        await this.pipe.transform(input, {
          type: 'body',
          metatype: ChatSendInput,
        }),
      );
    if (typeof messageId !== 'string' || !isUUID(messageId)) throw new Error();
    if (event === 'chat.edit')
      return this.chat.edit(
        c.context,
        workspaceId,
        messageId,
        await this.pipe.transform(input, {
          type: 'body',
          metatype: ChatEditInput,
        }),
      );
    if (event === 'chat.delete') {
      const dto = await this.pipe.transform(input, {
        type: 'body',
        metatype: ChatVersionInput,
      });
      return this.chat.remove(c.context, workspaceId, messageId, dto.version);
    }
    if (event === 'chat.react' || event === 'chat.unreact') {
      const dto = await this.pipe.transform(input, {
        type: 'body',
        metatype: ChatReactionInput,
      });
      return this.chat.reactions(
        c.context,
        workspaceId,
        messageId,
        dto.emoji,
        event === 'chat.unreact',
      );
    }
    if (event === 'chat.read') {
      if (Object.keys(input).length) throw new Error();
      await this.pipe.transform(
        { messageId },
        { type: 'body', metatype: ChatReadInput },
      );
      return this.chat.read(c.context, workspaceId, messageId);
    }
    if (event === 'chat.report') {
      const dto = await this.pipe.transform(input, {
        type: 'body',
        metatype: ChatReportInput,
      });
      return this.chat.report(c.context, workspaceId, messageId, dto.reason);
    }
    throw new Error();
  }
  private async poll(c: Connection) {
    await this.alive(c);
    await this.dmRealtime.poll(c);
    for (const [w, since] of c.rooms) {
      try {
        await this.chat.run(c.context, w, false, async (tx, r, where) => {
          const ws = await tx.workspace.findUniqueOrThrow({ where: { id: w } });
          if (ws.status !== 'ACTIVE') throw new Error();
          // Fence reclamation until authorized emissions finish; a new node cannot
          // reclaim this slot while an old transaction is still delivering.
          await tx.$queryRaw`SELECT id FROM "ChatSocketLease" WHERE id=${c.id}::uuid FOR SHARE`;
          const lease = await tx.chatSocketLease.findUniqueOrThrow({
            where: { id: c.id },
          });
          const now = await dbTime(tx);
          if (lease.expiresAt <= now) throw new Error();
          // Per-connection receipts avoid commit-order gaps from UUID/timestamp high-water cursors.
          const events = await tx.outboxEvent.findMany({
            where: {
              kind: { startsWith: 'CHAT_' },
              createdAt: { gte: since },
              chatSocketReceipts: { none: { leaseId: c.id } },
              safePayload: { path: ['workspaceId'], equals: w },
            },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            take: 100,
          });
          for (const event of events) {
            const payload = event.safePayload as Record<string, unknown>;
            let delivery: Record<string, unknown> | null = null;
            if (event.kind === 'CHAT_POLICY_CHANGED')
              delivery = {
                eventId: event.id,
                workspaceId: w,
                type: 'policy.changed',
                policy: r.historyPolicy,
                version: r.policyVersion,
              };
            else if (
              typeof payload.entityId === 'string' &&
              !['CHAT_EVIDENCE_VIEWED', 'CHAT_MESSAGE_REPORTED'].includes(
                event.kind,
              )
            ) {
              const message = await tx.chatMessage.findFirst({
                where: { AND: [where, { id: payload.entityId }] },
                select: { id: true, version: true },
              });
              if (message)
                delivery = {
                  eventId: event.id,
                  workspaceId: w,
                  type: 'message.invalidated',
                  messageId: message.id,
                  version: message.version,
                };
            }
            if (delivery) {
              if (lease.expiresAt <= (await dbTime(tx))) throw new Error();
              // No receipt until client ACK. Retries share eventId; reconnect uses eventCursor.
              c.socket
                .timeout(1500)
                .emit('chat.event.v1', delivery, (error: Error | null) => {
                  if (!error)
                    void this.db.chatSocketReceipt
                      .upsert({
                        where: {
                          leaseId_eventId: { leaseId: c.id, eventId: event.id },
                        },
                        create: { leaseId: c.id, eventId: event.id },
                        update: {},
                      })
                      .catch(() => undefined);
                });
            } else
              await tx.chatSocketReceipt.upsert({
                where: {
                  leaseId_eventId: { leaseId: c.id, eventId: event.id },
                },
                create: { leaseId: c.id, eventId: event.id },
                update: {},
              });
          }
        });
      } catch {
        c.rooms.delete(w);
        c.socket.emit('chat.access.revoked.v1', { workspaceId: w });
      }
    }
  }
  async onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
    for (const c of this.connections.values()) c.socket.disconnect(true);
    await new Promise<void>((resolve) =>
      this.io ? this.io.close(() => resolve()) : resolve(),
    );
  }
}
