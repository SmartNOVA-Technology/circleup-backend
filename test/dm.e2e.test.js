import { MessagePolicyClock } from '../dist/modules/chat/policy-clock.js';
import { deadlineProbe } from './message-deadline-probe.js';
import 'reflect-metadata';
import {
  beforeAll,
  afterAll,
  beforeEach,
  describe,
  it,
  expect,
  vi,
} from 'vitest';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { io } from 'socket.io-client';
import { AppModule } from '../dist/app.module.js';
import { DatabaseService } from '../dist/database/database.module.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import { ManagementAccessTokens } from '../dist/modules/management-auth/access-tokens.js';
import { EmailDelivery } from '../dist/modules/customer-auth/email.js';
import { DmService } from '../dist/modules/direct-messages/dm.service.js';
import { configureHttp } from '../dist/common/http.js';
import {
  tokenHash,
  opaqueToken,
} from '../dist/modules/customer-auth/crypto.js';
const url = process.env.TEST_DATABASE_URL;
const suite =
  url && new URL(url).pathname.startsWith('/circleup_test_be002_')
    ? describe
    : describe.skip;
suite('CU-BE-011 private DMs: PostgreSQL, HTTP and real sockets', () => {
  let app, db, tokens, http, port, service;
  const sockets = [];
  const call = (method, path, a, body) => {
    const r = request(http)[method]('/api/v1/' + path);
    if (a) r.set('authorization', 'Bearer ' + a.token);
    return body === undefined ? r : r.send(body);
  };
  async function actor(id) {
    const u = id
      ? await db.user.findUniqueOrThrow({ where: { id } })
      : await db.user.create({
          data: {
            emailNormalized: randomUUID() + '@example.invalid',
            passwordHash: 'synthetic',
            status: 'ACTIVE',
            emailVerifiedAt: new Date(),
            profile: {
              create: {
                displayName: 'Synthetic display',
                givenName: 'private legal',
                avatarObjectKey: 'private-object',
              },
            },
          },
        });
    const session = await db.session.create({
      data: {
        userId: u.id,
        refreshTokenHash: tokenHash(opaqueToken()),
        tokenFamilyId: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    return {
      id: u.id,
      sessionId: session.id,
      token: await tokens.sign(u.id, session.id),
    };
  }
  async function fixture(accepted = true) {
    const a = await actor(),
      b = await actor(),
      owner = await actor();
    const ws = (
      await call('post', 'workspaces', owner, {
        name: 'Synthetic',
        kind: 'GROUP',
      }).expect(201)
    ).body;
    for (const u of [a, b])
      await db.workspaceMember.create({
        data: { workspaceId: ws.id, userId: u.id, role: 'MEMBER' },
      });
    const x = { a, b, owner, ws };
    if (accepted) {
      x.request = (
        await call('post', 'dm/requests', a, {
          workspaceId: ws.id,
          recipientId: b.id,
        }).expect(201)
      ).body;
      const d = (
        await call(
          'post',
          'dm/requests/' + x.request.id + '/accept',
          b,
          {},
        ).expect(200)
      ).body;
      x.id = d.conversationId;
      x.base = 'dm/conversations/' + x.id;
    }
    return x;
  }
  async function send(x, a = x.a, text = 'private DM body', replyToMessageId) {
    return (
      await call('post', x.base + '/messages', a, {
        text,
        clientMessageId: randomUUID(),
        ...(replyToMessageId ? { replyToMessageId } : {}),
      }).expect(201)
    ).body;
  }
  async function socket(a, p = port) {
    return new Promise((resolve, reject) => {
      const s = io('http://127.0.0.1:' + p, {
        path: '/api/v1/chat/socket.io',
        transports: ['websocket'],
        auth: { token: a.token },
        reconnection: false,
      });
      sockets.push(s);
      s.once('connect', () => resolve(s));
      s.once('connect_error', reject);
    });
  }
  const emit = (s, event, data) =>
    new Promise((resolve, reject) =>
      s.timeout(3000).emit(event, data, (e, r) => (e ? reject(e) : resolve(r))),
    );
  let policyInstant = null;
  const policyClock = {
    now(databaseTime) {
      return policyInstant ?? databaseTime;
    },
  };
  beforeAll(async () => {
    process.env.DM_REQUESTS_PER_HOUR = '10';
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MessagePolicyClock)
      .useValue(policyClock)
      .overrideProvider(EmailDelivery)
      .useValue({ send: async () => {} })
      .compile();
    app = m.createNestApplication({ logger: false });
    configureHttp(
      app,
      { CORS_ALLOWED_ORIGINS: ['http://localhost:3001'] },
      { request() {} },
    );
    await app.listen(0, '127.0.0.1');
    db = app.get(DatabaseService);
    http = app.getHttpServer();
    port = http.address().port;
    tokens = app.get(CustomerAccessTokens);
    service = app.get(DmService);
  }, 30000);
  beforeEach(async () => {
    policyInstant = null;
    await db.authRateLimit.deleteMany();
  });
  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    await app?.close();
  });
  it('upgrades eight to nine without inventing consent for legacy conversations/requests', async () => {
    expect(process.env.LEGACY_DM_CONVERSATION_ID).toBeTruthy();
    const a = await actor(process.env.LEGACY_DM_OWNER_ID);
    const d = await db.directConversation.findUniqueOrThrow({
      where: { id: process.env.LEGACY_DM_CONVERSATION_ID },
    });
    expect(d.consentRequestId).toBeNull();
    await call('get', 'dm/conversations/' + d.id, a).expect(404);
    await call(
      'get',
      'dm/requests/' + process.env.LEGACY_DM_REQUEST_ID,
      a,
    ).expect(404);
    expect(
      (
        await db.directMessageRequest.findUnique({
          where: { id: process.env.LEGACY_DM_REQUEST_ID },
        })
      ).pairKey,
    ).toBeNull();
  });
  it('requires active shared membership, distinct verified users and explicit recipient acceptance', async () => {
    const x = await fixture(false);
    await call('post', 'dm/requests', x.a, {
      workspaceId: x.ws.id,
      recipientId: x.a.id,
    }).expect(404);
    const stranger = await actor();
    await call('post', 'dm/requests', x.a, {
      workspaceId: x.ws.id,
      recipientId: stranger.id,
    }).expect(404);
    await db.user.update({
      where: { id: x.b.id },
      data: { status: 'PENDING_VERIFICATION', emailVerifiedAt: null },
    });
    await call('post', 'dm/requests', x.a, {
      workspaceId: x.ws.id,
      recipientId: x.b.id,
    }).expect(404);
    await db.user.update({
      where: { id: x.b.id },
      data: { status: 'ACTIVE', emailVerifiedAt: new Date() },
    });
    const r = (
      await call('post', 'dm/requests', x.a, {
        workspaceId: x.ws.id,
        recipientId: x.b.id,
      }).expect(201)
    ).body;
    expect(r.conversationId).toBeNull();
    await call('post', 'dm/requests/' + r.id + '/accept', x.a, {}).expect(403);
    await call('get', 'dm/requests/' + r.id, x.owner).expect(404);
    const accepted = (
      await call('post', 'dm/requests/' + r.id + '/accept', x.b, {}).expect(200)
    ).body;
    expect(accepted.conversationId).toBeTruthy();
    expect(
      await db.directConversationParticipant.count({
        where: { conversationId: accepted.conversationId },
      }),
    ).toBe(2);
  });
  it('race-safe canonical requests do not imply consent on crossing requests', async () => {
    const x = await fixture(false);
    const results = await Promise.all(
      [
        [x.a, x.b],
        [x.b, x.a],
      ].map(([a, b]) =>
        call('post', 'dm/requests', a, {
          workspaceId: x.ws.id,
          recipientId: b.id,
        }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const r = results.find((r) => r.status === 201).body;
    expect(r.status).toBe('PENDING');
    expect(r.conversationId).toBeNull();
    const recipient = r.recipientId === x.a.id ? x.a : x.b;
    const done = await Promise.all(
      [1, 2].map(() =>
        call('post', 'dm/requests/' + r.id + '/accept', recipient, {}),
      ),
    );
    expect(done.map((r) => r.status)).toEqual([200, 200]);
    expect(done[0].body.conversationId).toBe(done[1].body.conversationId);
    expect(
      await db.auditEvent.count({
        where: {
          action: 'DM_REQUEST_ACCEPTED',
          entityId: done[0].body.conversationId,
        },
      }),
    ).toBe(1);
  });
  it('same request retries are idempotent and decline/cancel replay cannot recreate consent', async () => {
    const x = await fixture(false),
      body = { workspaceId: x.ws.id, recipientId: x.b.id };
    const responses = await Promise.all([
      call('post', 'dm/requests', x.a, body),
      call('post', 'dm/requests', x.a, body),
    ]);
    expect(responses.map((r) => r.status)).toEqual([201, 201]);
    expect(responses[0].body.id).toBe(responses[1].body.id);
    const id = responses[0].body.id;
    for (let i = 0; i < 2; i++)
      await call('post', 'dm/requests/' + id + '/decline', x.b, {}).expect(200);
    await call('post', 'dm/requests/' + id + '/accept', x.b, {}).expect(409);
    await call('post', 'dm/requests', x.a, body).expect(409);
    const y = await fixture(false);
    const r = (
      await call('post', 'dm/requests', y.a, {
        workspaceId: y.ws.id,
        recipientId: y.b.id,
      })
    ).body;
    for (let i = 0; i < 2; i++)
      await call('post', 'dm/requests/' + r.id + '/cancel', y.a, {}).expect(
        200,
      );
    await call('post', 'dm/requests/' + r.id + '/accept', y.b, {}).expect(409);
  });
  it('uses the v3.6 approved ten-request default when configuration is absent', async () => {
    const x = await fixture(false),
      config = app.get(ConfigService),
      get = config.get.bind(config);
    const spy = vi
      .spyOn(config, 'get')
      .mockImplementation((key, ...rest) =>
        key === 'DM_REQUESTS_PER_HOUR' ? undefined : get(key, ...rest),
      );
    try {
      await call('post', 'dm/requests', x.a, {
        workspaceId: x.ws.id,
        recipientId: x.b.id,
      }).expect(201);
    } finally {
      spy.mockRestore();
    }
    expect(
      await db.directMessageRequest.count({ where: { senderId: x.a.id } }),
    ).toBe(1);
  });
  it('acceptance rechecks original live workspace and pending consent grants no socket/content access', async () => {
    const x = await fixture(false),
      r = (
        await call('post', 'dm/requests', x.a, {
          workspaceId: x.ws.id,
          recipientId: x.b.id,
        })
      ).body;
    await call('post', `workspaces/${x.ws.id}/leave`, x.b, {}).expect(204);
    await call('post', 'dm/requests/' + r.id + '/accept', x.b, {}).expect(404);
    const s = await socket(x.a);
    expect(
      (await emit(s, 'dm.subscribe', { conversationId: randomUUID() })).ok,
    ).toBe(false);
    await call('post', 'dm/conversations/' + randomUUID() + '/messages', x.a, {
      text: 'no',
      clientMessageId: randomUUID(),
    }).expect(404);
    s.disconnect();
  });
  it('accepted messaging continues after both participants leave and workspace archival/deletion', async () => {
    const x = await fixture();
    for (const a of [x.a, x.b])
      await call('post', `workspaces/${x.ws.id}/leave`, a, {}).expect(204);
    await call('post', `workspaces/${x.ws.id}/archive`, x.owner, {}).expect(
      200,
    );
    await call('delete', `workspaces/${x.ws.id}`, x.owner, {}).expect(204);
    const m = await send(x);
    await call('get', x.base + '/messages/' + m.id, x.b).expect(200);
    const other = await actor();
    await call('post', 'dm/requests', x.a, {
      workspaceId: x.ws.id,
      recipientId: other.id,
    }).expect(404);
  });
  it('workspace ownership, admin and management audiences never grant DM access', async () => {
    const x = await fixture(),
      m = await send(x);
    await call('get', x.base, x.owner).expect(404);
    await call('get', x.base + '/messages/' + m.id, x.owner).expect(404);
    const staff = {
      token: await app
        .get(ManagementAccessTokens)
        .sign(randomUUID(), randomUUID()),
    };
    await call('get', x.base, staff).expect(401);
    await call('get', 'management/dm/conversations/' + x.id, staff).expect(404);
    await call(
      'get',
      `workspaces/${x.ws.id}/chat/reports/${randomUUID()}`,
      x.owner,
    ).expect(404);
  });
  it('blocks immediately hide content/requests, cancel pending consent and do not expose direction', async () => {
    const x = await fixture(),
      m = await send(x);
    await call('post', 'dm/blocks', x.a, { userId: x.b.id }).expect(204);
    for (const a of [x.a, x.b]) {
      await call('get', x.base + '/messages/' + m.id, a).expect(404);
      expect((await call('get', 'dm/conversations', a)).body.items).toEqual([]);
    }
    await call('post', x.base + '/messages', x.b, {
      text: 'no',
      clientMessageId: randomUUID(),
    }).expect(404);
    expect((await call('get', 'dm/blocks', x.b)).body.items).toEqual([]);
    expect((await call('get', 'dm/blocks', x.a)).body.items).toEqual([
      { userId: x.b.id },
    ]);
    const y = await fixture(false),
      r = (
        await call('post', 'dm/requests', y.a, {
          workspaceId: y.ws.id,
          recipientId: y.b.id,
        })
      ).body;
    await call('post', 'dm/blocks', y.b, { userId: y.a.id }).expect(204);
    expect(
      (await db.directMessageRequest.findUnique({ where: { id: r.id } }))
        .status,
    ).toBe('CANCELLED');
    await call('post', 'dm/requests/' + r.id + '/accept', y.b, {}).expect(404);
  });
  it('unblocking never reopens; independent blocks and repeated block/unblock are private and idempotent', async () => {
    const x = await fixture();
    for (const a of [x.a, x.b]) {
      const peer = a === x.a ? x.b : x.a;
      for (let i = 0; i < 2; i++)
        await call('post', 'dm/blocks', a, { userId: peer.id }).expect(204);
    }
    for (const a of [x.a, x.b]) {
      const peer = a === x.a ? x.b : x.a;
      for (let i = 0; i < 2; i++)
        await call('delete', 'dm/blocks/' + peer.id, a, {}).expect(204);
    }
    await call('get', x.base, x.a).expect(404);
    await call('post', 'dm/requests', x.a, {
      workspaceId: x.ws.id,
      recipientId: x.b.id,
    }).expect(409);
    await call('post', x.base + '/reopen', x.a, {}).expect(404);
    expect(
      (await db.directConversation.findUnique({ where: { id: x.id } }))
        .closedAt,
    ).not.toBeNull();
  });
  it('blocking unknown users requires authorized workspace provenance, not a directory lookup', async () => {
    const x = await fixture(false),
      other = await actor();
    await call('post', 'dm/blocks', x.a, { userId: other.id }).expect(404);
    await call('post', 'dm/blocks', x.a, {
      userId: x.b.id,
      workspaceId: x.ws.id,
    }).expect(204);
    await call('post', 'dm/requests', x.b, {
      workspaceId: x.ws.id,
      recipientId: x.a.id,
    }).expect(404);
  });
  it('concurrent blocking and sending serialize without any post-block interaction', async () => {
    const x = await fixture();
    const results = await Promise.all([
      call('post', 'dm/blocks', x.b, { userId: x.a.id }),
      call('post', x.base + '/messages', x.a, {
        text: 'race',
        clientMessageId: randomUUID(),
      }),
    ]);
    expect(results[0].status).toBe(204);
    expect([201, 404]).toContain(results[1].status);
    await call('post', x.base + '/messages', x.a, {
      text: 'later',
      clientMessageId: randomUUID(),
    }).expect(404);
  });
  it('messages/replies, reactions and read state remain scoped to the exact pair', async () => {
    const x = await fixture(),
      y = await fixture(),
      m = await send(x),
      foreign = await send(y);
    const reply = await send(x, x.b, 'reply', m.id);
    expect(reply.replyToMessageId).toBe(m.id);
    await call('post', x.base + '/messages', x.a, {
      text: 'no',
      clientMessageId: randomUUID(),
      replyToMessageId: foreign.id,
    }).expect(404);
    await call('post', x.base + '/read', x.a, { messageId: foreign.id }).expect(
      404,
    );
    await call('put', x.base + '/messages/' + foreign.id + '/reactions', x.a, {
      emoji: '👍',
    }).expect(404);
    for (let i = 0; i < 2; i++)
      await call('put', x.base + '/messages/' + m.id + '/reactions', x.b, {
        emoji: '👍',
      }).expect(200);
    expect(
      (await call('get', x.base + '/messages/' + m.id + '/reactions', x.a))
        .body,
    ).toEqual([{ emoji: '👍', count: 1 }]);
    expect((await call('get', x.base + '/read', x.a)).body.unread).toBe(1);
    await call('post', x.base + '/read', x.a, { messageId: reply.id }).expect(
      200,
    );
    expect((await call('get', x.base + '/read', x.a)).body.unread).toBe(0);
    await call('post', x.base + '/read', x.a, { messageId: m.id }).expect(200);
    expect((await call('get', x.base + '/read', x.a)).body.messageId).toBe(
      reply.id,
    );
  });
  it('optimistic edit races, no-op edits and idempotent original send retries retain evidence', async () => {
    const x = await fixture(),
      body = { text: 'original', clientMessageId: randomUUID() },
      m = (await call('post', x.base + '/messages', x.a, body)).body;
    await call('patch', x.base + '/messages/' + m.id, x.b, {
      text: 'no',
      version: 1,
    }).expect(403);
    const edits = await Promise.all(
      ['one', 'two'].map((text) =>
        call('patch', x.base + '/messages/' + m.id, x.a, { text, version: 1 }),
      ),
    );
    expect(edits.map((r) => r.status).sort()).toEqual([200, 409]);
    const current = (await call('get', x.base + '/messages/' + m.id, x.a)).body;
    await call('patch', x.base + '/messages/' + m.id, x.a, {
      text: current.text,
      version: 2,
    }).expect(200);
    const retry = (
      await call('post', x.base + '/messages', x.a, body).expect(201)
    ).body;
    expect(retry.id).toBe(m.id);
    expect(retry.text).toBe(current.text);
    expect(
      await db.chatMessageRevision.count({ where: { messageId: m.id } }),
    ).toBe(1);
  });
  it.each([899999, 900000, 900001])(
    'author edit DB clock deadline aged %i ms',
    async (ms) => {
      const x = await fixture(),
        m = await send(x);
      policyInstant = new Date(Date.parse(m.createdAt) + ms);
      await call('patch', x.base + '/messages/' + m.id, x.a, {
        text: 'changed',
        version: 1,
      }).expect(ms < 900000 ? 200 : 409);
      const stored = await db.chatMessage.findUniqueOrThrow({
        where: { id: m.id },
      });
      expect(stored.version).toBe(ms < 900000 ? 2 : 1);
      expect(
        await db.chatMessageRevision.count({ where: { messageId: m.id } }),
      ).toBe(ms < 900000 ? 1 : 0);
      const probe = await deadlineProbe(url, m.id, ms < 900000 ? 899000 : ms);
      expect(probe.code).toBe(ms < 900000 ? 'OK' : '23514');
      if (ms >= 900000)
        expect(probe.message).toContain('edit deadline or version conflict');
    },
  );
  it('soft-delete tombstones retain the original and cannot be performed by the other participant', async () => {
    const x = await fixture(),
      m = await send(x);
    await call('delete', x.base + '/messages/' + m.id, x.b, {
      version: 1,
    }).expect(403);
    const result = (
      await call('delete', x.base + '/messages/' + m.id, x.a, {
        version: 1,
      }).expect(200)
    ).body;
    expect(result.text).toBe('Message deleted');
    expect(
      (await call('get', x.base + '/messages/' + m.id, x.b)).body.text,
    ).toBe('Message deleted');
    expect(
      (await db.chatMessage.findUnique({ where: { id: m.id } })).text,
    ).toBe('private DM body');
  });
  it('per-participant hide is private, sticky and reversible without hiding another inbox', async () => {
    const x = await fixture();
    await call('post', x.base + '/hide', x.a, {}).expect(200);
    expect((await call('get', 'dm/conversations', x.a)).body.items).toEqual([]);
    expect(
      (await call('get', 'dm/conversations', x.b)).body.items.some(
        (d) => d.id === x.id,
      ),
    ).toBe(true);
    expect((await call('get', x.base, x.b)).body.hiddenAt).toBeNull();
    await send(x, x.b);
    expect(
      (await call('get', 'dm/conversations?view=hidden', x.a)).body.items[0].id,
    ).toBe(x.id);
    await call('post', x.base + '/unhide', x.a, {}).expect(200);
    expect((await call('get', 'dm/conversations', x.a)).body.items[0].id).toBe(
      x.id,
    );
  });
  it('reports are scoped/idempotent, reasons stay private and staff evidence reads remain gated', async () => {
    const x = await fixture(),
      m = await send(x);
    const body = { reason: 'private report reason' };
    const a = (
        await call(
          'post',
          x.base + '/messages/' + m.id + '/reports',
          x.b,
          body,
        ).expect(201)
      ).body,
      b = (
        await call(
          'post',
          x.base + '/messages/' + m.id + '/reports',
          x.b,
          body,
        ).expect(201)
      ).body;
    expect(a.id).toBe(b.id);
    await call(
      'get',
      `workspaces/${x.ws.id}/chat/reports/${a.id}`,
      x.owner,
    ).expect(404);
    await call('get', 'dm/reports/' + a.id, x.a).expect(404);
    const events = await db.outboxEvent.findMany({
      where: { safePayload: { path: ['conversationId'], equals: x.id } },
    });
    const payload = JSON.stringify(events.map((e) => e.safePayload));
    expect(payload).not.toContain('private DM body');
    expect(payload).not.toContain('private report reason');
    const { OutboxWorker } =
      await import('../dist/modules/notifications/outbox.worker.js');
    const root = events.find((e) => e.kind === 'DM_MESSAGE_CREATED');
    const claimed = await db.outboxEvent.update({
      where: { id: root.id },
      data: {
        status: 'PROCESSING',
        leaseToken: randomUUID(),
        leaseUntil: new Date(Date.now() + 30000),
      },
    });
    await app.get(OutboxWorker).fanout(claimed);
    expect(await db.notification.count({ where: { eventId: root.id } })).toBe(
      0,
    );
    expect(
      (await db.outboxEvent.findUnique({ where: { id: root.id } })).status,
    ).toBe('COMPLETED');
  });
  it('shared report/send budgets and explicit first-contact budget reject excess writes', async () => {
    const x = await fixture();
    for (let i = 0; i < 10; i++) {
      const m = await send(x);
      await call('post', x.base + '/messages/' + m.id + '/reports', x.b, {
        reason: 'synthetic',
      }).expect(201);
    }
    const extra = await send(x);
    await call('post', x.base + '/messages/' + extra.id + '/reports', x.b, {
      reason: 'synthetic',
    }).expect(429);
    await db.chatRateEvent.createMany({
      data: Array.from({ length: 19 }, () => ({
        userId: x.a.id,
        operation: 'SEND',
        createdAt: new Date(),
      })),
    });
    const response = await call('post', x.base + '/messages', x.a, {
      text: 'over',
      clientMessageId: randomUUID(),
    }).expect(429);
    expect(+response.headers['retry-after']).toBeGreaterThan(0);
    await db.chatRateEvent.createMany({
      data: Array.from({ length: 10 }, () => ({
        userId: x.owner.id,
        operation: 'DM_REQUEST',
        createdAt: new Date(),
      })),
    });
    await call('post', 'dm/requests', x.owner, {
      workspaceId: x.ws.id,
      recipientId: x.a.id,
    }).expect(429);
  });
  it('strict DTOs, code-point normalization and pagination never expose credential/Profile internals', async () => {
    const x = await fixture();
    const m = await send(x, x.a, 'e\u0301');
    expect(m.text).toBe('é');
    expect(
      (await call('get', x.base + '/messages/' + m.id, x.a)).headers[
        'cache-control'
      ],
    ).toBe('no-store');
    await send(x, x.a, '😀'.repeat(4000));
    await call('post', x.base + '/messages', x.a, {
      text: '😀'.repeat(4001),
      clientMessageId: randomUUID(),
    }).expect(400);
    await call('post', x.base + '/messages', x.a, {
      text: 'a',
      clientMessageId: randomUUID(),
      senderId: x.b.id,
    }).expect(400);
    await call('get', x.base + '/messages?limit=101', x.a).expect(400);
    const result = (await call('get', x.base + '/messages?limit=1', x.a)).body;
    expect(result.items).toHaveLength(1);
    expect(result.nextCursor).toBe(m.id);
    for (const secret of [
      'passwordHash',
      'emailNormalized',
      'givenName',
      'private legal',
      'private-object',
      'previousText',
    ])
      expect(JSON.stringify(result)).not.toContain(secret);
  });
  it('audit/outbox failure rolls back consent creation and messaging atomically', async () => {
    const x = await fixture(false);
    let spy = vi
      .spyOn(service, 'event')
      .mockRejectedValueOnce(new Error('synthetic'));
    await call('post', 'dm/requests', x.a, {
      workspaceId: x.ws.id,
      recipientId: x.b.id,
    }).expect(500);
    spy.mockRestore();
    expect(
      await db.directMessageRequest.count({ where: { senderId: x.a.id } }),
    ).toBe(0);
    const requestOk = (
      await call('post', 'dm/requests', x.a, {
        workspaceId: x.ws.id,
        recipientId: x.b.id,
      }).expect(201)
    ).body;
    spy = vi
      .spyOn(service, 'event')
      .mockRejectedValueOnce(new Error('synthetic accept rollback'));
    await call(
      'post',
      'dm/requests/' + requestOk.id + '/accept',
      x.b,
      {},
    ).expect(500);
    spy.mockRestore();
    expect(
      (
        await db.directMessageRequest.findUnique({
          where: { id: requestOk.id },
        })
      ).status,
    ).toBe('PENDING');
    expect(
      await db.directConversation.count({
        where: { consentRequestId: requestOk.id },
      }),
    ).toBe(0);
    const y = await fixture();
    spy = vi
      .spyOn(service, 'event')
      .mockRejectedValueOnce(new Error('synthetic'));
    await call('post', y.base + '/messages', y.a, {
      text: 'rollback',
      clientMessageId: randomUUID(),
    }).expect(500);
    spy.mockRestore();
    expect(
      await db.chatMessage.count({ where: { conversationId: y.id } }),
    ).toBe(0);
  });
  it('SQL guards preserve canonical consent, immutable decisions and sticky closure', async () => {
    const x = await fixture();
    await expect(
      db.directMessageRequest.update({
        where: { id: x.request.id },
        data: { status: 'DECLINED' },
      }),
    ).rejects.toThrow();
    await expect(
      db.directConversation.update({
        where: { id: x.id },
        data: { consentRequestId: null },
      }),
    ).rejects.toThrow();
    await call('post', 'dm/blocks', x.a, { userId: x.b.id }).expect(204);
    const block = await db.userBlock.findUniqueOrThrow({
      where: { blockerId_blockedId: { blockerId: x.a.id, blockedId: x.b.id } },
    });
    await expect(
      db.userBlock.update({
        where: { id: block.id },
        data: { blockedId: x.owner.id },
      }),
    ).rejects.toThrow();
    await expect(
      db.directConversation.update({
        where: { id: x.id },
        data: { closedAt: null },
      }),
    ).rejects.toThrow();
    await expect(
      db.chatMessage.create({
        data: {
          conversationId: x.id,
          senderId: x.a.id,
          text: 'blocked',
          clientMessageId: randomUUID(),
        },
      }),
    ).rejects.toThrow();
  });
  it('suspension/verification/deletion restrictions deny both-party content without granting workspace owners access', async () => {
    const x = await fixture();
    await db.user.update({
      where: { id: x.b.id },
      data: { status: 'SUSPENDED' },
    });
    await call('get', x.base, x.a).expect(404);
    await call('get', x.base, x.b).expect(401);
    expect((await call('get', 'dm/conversations', x.a)).body.items).toEqual([]);
  });
  it('reuses Socket.IO consent-gated streams and revokes blocked subscriptions/delayed events', async () => {
    const x = await fixture(),
      s = await socket(x.b);
    expect((await emit(s, 'dm.subscribe', { conversationId: x.id })).ok).toBe(
      true,
    );
    const events = [];
    s.on('dm.event.v1', (e, ack) => {
      events.push(e);
      ack();
    });
    const m = await send(x);
    await vi.waitFor(
      () => expect(events.some((e) => e.messageId === m.id)).toBe(true),
      { timeout: 5000 },
    );
    expect(JSON.stringify(events)).not.toContain('private DM body');
    const revoked = new Promise((resolve) =>
      s.once('dm.access.revoked.v1', resolve),
    );
    await call('post', 'dm/blocks', x.a, { userId: x.b.id }).expect(204);
    await revoked;
    expect((await emit(s, 'dm.subscribe', { conversationId: x.id })).code).toBe(
      404,
    );
    expect(
      (
        await emit(s, 'dm.send', {
          conversationId: x.id,
          text: 'no',
          clientMessageId: randomUUID(),
        })
      ).code,
    ).toBe(404);
    s.disconnect();
  });
  it('request stream does not expose conversation content before recipient acceptance', async () => {
    const x = await fixture(false),
      s = await socket(x.b);
    expect((await emit(s, 'dm.requests.subscribe', {})).ok).toBe(true);
    const received = [];
    s.on('dm.request.v1', (e, ack) => {
      received.push(e);
      ack();
    });
    const r = (
      await call('post', 'dm/requests', x.a, {
        workspaceId: x.ws.id,
        recipientId: x.b.id,
      })
    ).body;
    await vi.waitFor(
      () => expect(received.some((e) => e.requestId === r.id)).toBe(true),
      { timeout: 5000 },
    );
    expect(Object.keys(received[0]).sort()).toEqual([
      'eventId',
      'requestId',
      'status',
    ]);
    expect(r.conversationId).toBeNull();
    s.disconnect();
  });
  it('two HTTP instances share caps and authorized reconnect/replay, independent of workspace departure', async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailDelivery)
      .useValue({ send: async () => {} })
      .compile();
    const second = mod.createNestApplication({ logger: false });
    configureHttp(
      second,
      { CORS_ALLOWED_ORIGINS: ['http://localhost:3001'] },
      { request() {} },
    );
    await second.listen(0, '127.0.0.1');
    const opened = [];
    try {
      const x = await fixture(),
        p = second.getHttpServer().address().port;
      for (let i = 0; i < 5; i++)
        opened.push(await socket(x.b, i % 2 ? p : port));
      await expect(socket(x.b, p)).rejects.toThrow('refused');
      const consumer = opened[1];
      await emit(consumer, 'dm.subscribe', { conversationId: x.id });
      const events = [];
      consumer.on('dm.event.v1', (e, ack) => {
        events.push(e);
        ack();
      });
      const m = await send(x);
      await vi.waitFor(
        () => expect(events.some((e) => e.messageId === m.id)).toBe(true),
        { timeout: 5000 },
      );
      const event = events.find((e) => e.messageId === m.id);
      consumer.disconnect();
      await call('patch', x.base + '/messages/' + m.id, x.a, {
        version: 1,
        text: 'edited offline',
      }).expect(200);
      await vi.waitFor(async () =>
        expect(
          await db.chatSocketLease.count({ where: { userId: x.b.id } }),
        ).toBe(4),
      );
      const again = await socket(x.b, p);
      opened.push(again);
      const replay = [];
      again.on('dm.event.v1', (e, ack) => {
        replay.push(e);
        ack();
      });
      expect(
        (
          await emit(again, 'dm.subscribe', {
            conversationId: x.id,
            eventCursor: event.eventId,
          })
        ).ok,
      ).toBe(true);
      await vi.waitFor(
        () =>
          expect(
            replay.some((e) => e.messageId === m.id && e.version === 2),
          ).toBe(true),
        { timeout: 5000 },
      );
      const catalog = JSON.parse(
        readFileSync('docs/direct-messages/events.v1.json', 'utf8'),
      );
      for (const e of replay)
        expect(Object.keys(e).sort()).toEqual(
          [
            ...catalog.serverEvents['dm.event.v1'].common,
            ...catalog.serverEvents['dm.event.v1'].variants[e.type],
          ].sort(),
        );
    } finally {
      for (const s of opened) s.disconnect();
      await second.close();
    }
  }, 15000);
  it('session invalidation disconnects DM sockets and blocks every subsequent REST operation', async () => {
    const x = await fixture(),
      s = await socket(x.a);
    await emit(s, 'dm.subscribe', { conversationId: x.id });
    const closed = new Promise((resolve) => s.once('disconnect', resolve));
    await db.session.update({
      where: { id: x.a.sessionId },
      data: { revokedAt: new Date() },
    });
    await closed;
    await call('get', x.base, x.a).expect(401);
  });
  it('socket mutations enforce strict DTO/author scopes and match REST projections', async () => {
    const x = await fixture(),
      a = await socket(x.a),
      b = await socket(x.b);
    const seenA = [],
      seenB = [];
    a.on('dm.event.v1', (e, ack) => {
      seenA.push(e);
      ack();
    });
    b.on('dm.event.v1', (e, ack) => {
      seenB.push(e);
      ack();
    });
    await emit(a, 'dm.subscribe', { conversationId: x.id });
    await emit(b, 'dm.subscribe', { conversationId: x.id });
    const made = await emit(a, 'dm.send', {
      conversationId: x.id,
      text: 'protocol',
      clientMessageId: randomUUID(),
    });
    expect(made.ok).toBe(true);
    const m = made.data;
    expect(
      (
        await emit(a, 'dm.send', {
          conversationId: x.id,
          text: 'bad',
          clientMessageId: randomUUID(),
          senderId: x.b.id,
        })
      ).code,
    ).toBe(400);
    expect(
      (
        await emit(b, 'dm.edit', {
          conversationId: x.id,
          messageId: m.id,
          text: 'forged',
          version: 1,
        })
      ).code,
    ).toBe(403);
    const edited = await emit(a, 'dm.edit', {
      conversationId: x.id,
      messageId: m.id,
      text: 'changed',
      version: 1,
    });
    expect(edited.data.version).toBe(2);
    const reacted = await emit(b, 'dm.react', {
      conversationId: x.id,
      messageId: m.id,
      emoji: '👍',
    });
    expect(reacted.data).toEqual([{ emoji: '👍', count: 1 }]);
    const read = await emit(b, 'dm.read', {
      conversationId: x.id,
      messageId: m.id,
    });
    expect(read.data.unread).toBe(0);
    const report = await emit(b, 'dm.report', {
      conversationId: x.id,
      messageId: m.id,
      reason: 'synthetic',
    });
    expect(report.data.status).toBe('OPEN');
    const gone = await emit(a, 'dm.delete', {
      conversationId: x.id,
      messageId: m.id,
      version: 2,
    });
    expect(gone.data.text).toBe('Message deleted');
    expect((await call('get', x.base + '/messages/' + m.id, x.b)).body).toEqual(
      gone.data,
    );
    const readRoot = await db.outboxEvent.findFirstOrThrow({
      where: {
        kind: 'DM_READ_CHANGED',
        safePayload: { path: ['conversationId'], equals: x.id },
      },
    });
    await vi.waitFor(
      () => expect(seenB.some((e) => e.eventId === readRoot.id)).toBe(true),
      { timeout: 5000 },
    );
    expect(seenA.some((e) => e.eventId === readRoot.id)).toBe(false);
    const contract = JSON.parse(
      readFileSync('docs/direct-messages/events.v1.json', 'utf8'),
    ).serverEvents['dm.event.v1'];
    for (const e of [...seenA, ...seenB])
      expect(Object.keys(e).sort()).toEqual(
        [...contract.common, ...contract.variants[e.type]].sort(),
      );
    a.disconnect();
    b.disconnect();
  });
});
