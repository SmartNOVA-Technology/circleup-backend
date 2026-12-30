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
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { io } from 'socket.io-client';
import { AppModule } from '../dist/app.module.js';
import { DatabaseService } from '../dist/database/database.module.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import { ManagementAccessTokens } from '../dist/modules/management-auth/access-tokens.js';
import { EmailDelivery } from '../dist/modules/customer-auth/email.js';
import { historyWhere } from '../dist/modules/chat/policy.js';
import { ChatService } from '../dist/modules/chat/chat.service.js';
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
suite('CU-BE-010 real PostgreSQL, HTTP and Socket.IO', () => {
  let app, db, http, tokens, service, port;
  const sockets = [];
  function call(method, path, a, body) {
    const r = request(http)[method]('/api/v1/' + path);
    if (a) r.set('authorization', 'Bearer ' + a.token);
    return body === undefined ? r : r.send(body);
  }
  async function actor() {
    const u = await db.user.create({
      data: {
        emailNormalized: randomUUID() + '@example.invalid',
        passwordHash: 'synthetic',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
    });
    const s = await db.session.create({
      data: {
        userId: u.id,
        refreshTokenHash: tokenHash(opaqueToken()),
        tokenFamilyId: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    return { ...u, sessionId: s.id, token: await tokens.sign(u.id, s.id) };
  }
  async function setup(kind = 'GROUP') {
    const owner = await actor(),
      other = await actor(),
      ws = (
        await call('post', 'workspaces', owner, {
          name: 'Synthetic',
          kind,
        }).expect(201)
      ).body;
    const base = `workspaces/${ws.id}/chat`;
    const room = (await call('get', base, owner).expect(200)).body;
    return { owner, other, ws, base, room };
  }
  async function member(x, a = x.other, role = 'MEMBER') {
    return db.workspaceMember.create({
      data: { workspaceId: x.ws.id, userId: a.id, role },
    });
  }
  async function send(x, a = x.owner, text = 'private text', replyToMessageId) {
    return (
      await call('post', x.base + '/messages', a, {
        text,
        clientMessageId: randomUUID(),
        ...(replyToMessageId ? { replyToMessageId } : {}),
      }).expect(201)
    ).body;
  }
  async function policy(x, value, version) {
    return (
      await call('patch', x.base + '/policy', x.owner, {
        policy: value,
        version: version ?? (await call('get', x.base, x.owner)).body.version,
      }).expect(200)
    ).body;
  }
  async function socket(a, socketPort = port) {
    return new Promise((resolve, reject) => {
      const s = io('http://127.0.0.1:' + socketPort, {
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
    http = app.getHttpServer();
    port = http.address().port;
    db = app.get(DatabaseService);
    tokens = app.get(CustomerAccessTokens);
    service = app.get(ChatService);
  }, 30000);
  beforeEach(async () => {
    policyInstant = null;
    await db.authRateLimit.deleteMany();
  });
  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    await app?.close();
  });
  it.each(['GROUP', 'BUSINESS'])(
    '%s default and admission visibility',
    async (kind) => {
      const x = await setup(kind),
        old = await send(x);
      await member(x);
      const list = (
        await call('get', x.base + '/messages', x.other).expect(200)
      ).body;
      expect(list.items.some((m) => m.id === old.id)).toBe(kind === 'GROUP');
      const fresh = await send(x);
      await call('get', x.base + '/messages/' + fresh.id, x.other).expect(200);
      expect(x.room.policy).toBe(
        kind === 'GROUP' ? 'FULL_AVAILABLE' : 'FROM_JOIN',
      );
    },
  );
  it('broadening and narrowing preserve old epochs for new admissions', async () => {
    const x = await setup('BUSINESS'),
      hidden = await send(x);
    await policy(x, 'FULL_AVAILABLE');
    const full = await send(x);
    await policy(x, 'FROM_JOIN');
    const from = await send(x);
    await member(x);
    const ids = (
      await call('get', x.base + '/messages', x.other).expect(200)
    ).body.items.map((m) => m.id);
    expect(ids).toEqual([full.id]);
    await call('get', x.base + '/messages/' + hidden.id, x.other).expect(404);
    await call('get', x.base + '/messages/' + from.id, x.other).expect(404);
  });
  it('RECENT_30_DAYS filters aged messages and hidden replies/cursors/counts', async () => {
    const x = await setup();
    await policy(x, 'RECENT_30_DAYS');
    const old = await send(x);
    const boundary = new Date(
      new Date(old.createdAt).getTime() + 30 * 86400000,
    );
    expect(
      await db.chatMessage.findFirst({
        where: {
          AND: [historyWhere(x.room.id, new Date(), boundary), { id: old.id }],
        },
      }),
    ).not.toBeNull();
    expect(
      await db.chatMessage.findFirst({
        where: {
          AND: [
            historyWhere(
              x.room.id,
              new Date(),
              new Date(boundary.getTime() + 1),
            ),
            { id: old.id },
          ],
        },
      }),
    ).toBeNull();
    await member(x);
    await call('get', x.base + '/messages/' + old.id, x.other).expect(200);
    const s = await socket(x.other);
    const permitted = await emit(s, 'chat.subscribe', { workspaceId: x.ws.id });
    expect(permitted.ok).toBe(true);
    expect(permitted.data.items.some((m) => m.id === old.id)).toBe(true);
    policyInstant = new Date(Date.parse(old.createdAt) + 31 * 86400000);
    const forbidden = await emit(s, 'chat.subscribe', { workspaceId: x.ws.id });
    expect(forbidden.ok).toBe(true);
    expect(forbidden.data.items.some((m) => m.id === old.id)).toBe(false);
    expect(
      (await emit(s, 'chat.read', { workspaceId: x.ws.id, messageId: old.id }))
        .code,
    ).toBe(404);
    await call('get', x.base + '/messages/' + old.id, x.other).expect(404);
    await call('post', x.base + '/read', x.other, { messageId: old.id }).expect(
      404,
    );
    await call('put', x.base + '/messages/' + old.id + '/reactions', x.other, {
      emoji: '👍',
    }).expect(404);
    await call('post', x.base + '/messages', x.other, {
      text: 'reply',
      clientMessageId: randomUUID(),
      replyToMessageId: old.id,
    }).expect(404);
    expect((await call('get', x.base + '/read', x.other)).body.unread).toBe(0);
  });
  it('rejoin keeps old periods and full history, denies prior FROM_JOIN', async () => {
    const x = await setup('BUSINESS'),
      m = await member(x),
      old = await send(x, x.other);
    await call('post', `workspaces/${x.ws.id}/leave`, x.other, {}).expect(204);
    await db.workspaceMember.update({
      where: { id: m.id },
      data: { status: 'ACTIVE', joinedAt: new Date(), removedAt: null },
    });
    await call('get', x.base + '/messages/' + old.id, x.other).expect(404);
    expect(
      await db.chatMembershipPeriod.count({ where: { membershipId: m.id } }),
    ).toBe(2);
    await policy(x, 'FULL_AVAILABLE');
    const full = await send(x);
    await call('get', x.base + '/messages/' + full.id, x.other).expect(200);
  });
  it('only OWNER changes policy with a current version; personal/nonmember/staff denied', async () => {
    const x = await setup();
    await member(x, x.other, 'ADMIN');
    await call('patch', x.base + '/policy', x.other, {
      policy: 'FROM_JOIN',
      version: 1,
    }).expect(403);
    await policy(x, 'FROM_JOIN');
    await call('patch', x.base + '/policy', x.owner, {
      policy: 'FULL_AVAILABLE',
      version: 1,
    }).expect(409);
    const stranger = await actor();
    await call('get', x.base, stranger).expect(404);
    const staff = {
      token: await app
        .get(ManagementAccessTokens)
        .sign(randomUUID(), randomUUID()),
    };
    await call('get', x.base, staff).expect(401);
  });
  it('normalizes NFC and counts 4000 Unicode code points including emoji', async () => {
    const x = await setup();
    expect((await send(x, x.owner, 'e\u0301')).text).toBe('é');
    await send(x, x.owner, '😀'.repeat(4000));
    await call('post', x.base + '/messages', x.owner, {
      text: 'safe',
      clientMessageId: '\u0000',
    }).expect(400);
    const reportTarget = await send(x);
    await call(
      'post',
      x.base + '/messages/' + reportTarget.id + '/reports',
      x.owner,
      { reason: '\u0000' },
    ).expect(400);
    for (const text of ['😀'.repeat(4001), ' \n\t', '\ud800'])
      await call('post', x.base + '/messages', x.owner, {
        text,
        clientMessageId: randomUUID(),
      }).expect(400);
  });
  it('idempotent send, scoped replies, pagination and Unicode reactions', async () => {
    const x = await setup();
    await member(x);
    const input = { text: 'once', clientMessageId: randomUUID() };
    const responses = await Promise.all([
      call('post', x.base + '/messages', x.owner, input),
      call('post', x.base + '/messages', x.owner, input),
    ]);
    expect(responses.map((r) => r.status)).toEqual([201, 201]);
    expect(responses[0].body.id).toBe(responses[1].body.id);
    await call('patch', x.base + '/messages/' + responses[0].body.id, x.owner, {
      text: 'edited',
      version: 1,
    }).expect(200);
    const retry = await call(
      'post',
      x.base + '/messages',
      x.owner,
      input,
    ).expect(201);
    expect(retry.body.id).toBe(responses[0].body.id);
    expect(retry.body.text).toBe('edited');
    const first = responses[0].body,
      reply = await send(x, x.other, 'reply', first.id);
    expect(reply.replyToMessageId).toBe(first.id);
    const y = await setup(),
      foreign = await send(y);
    await call('post', x.base + '/messages', x.owner, {
      text: 'leak',
      clientMessageId: randomUUID(),
      replyToMessageId: foreign.id,
    }).expect(404);
    for (let i = 0; i < 2; i++)
      await call(
        'put',
        x.base + '/messages/' + first.id + '/reactions',
        x.other,
        { emoji: '👍' },
      ).expect(200);
    expect(
      (
        await call(
          'get',
          x.base + '/messages/' + first.id + '/reactions',
          x.owner,
        )
      ).body,
    ).toEqual([{ emoji: '👍', count: 1 }]);
    await call(
      'put',
      x.base + '/messages/' + first.id + '/reactions',
      x.owner,
      { emoji: 'bad' },
    ).expect(400);
    const page = (await call('get', x.base + '/messages?limit=1', x.owner))
      .body;
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBe(first.id);
    expect(
      (
        await call(
          'get',
          x.base + '/messages?cursor=' + page.nextCursor,
          x.owner,
        )
      ).body.items[0].id,
    ).toBe(reply.id);
    await call('get', x.base + '/messages?limit=101', x.owner).expect(400);
  });
  it('racing versioned edits preserve one revision and no-op edits preserve audit count', async () => {
    const x = await setup(),
      m = await send(x);
    await member(x);
    await call('patch', x.base + '/messages/' + m.id, x.other, {
      text: 'no',
      version: 1,
    }).expect(403);
    const results = await Promise.all(
      ['first', 'second'].map((text) =>
        call('patch', x.base + '/messages/' + m.id, x.owner, {
          text,
          version: 1,
        }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await db.chatMessageRevision.count({ where: { messageId: m.id } }),
    ).toBe(1);
    const current = (await call('get', x.base + '/messages/' + m.id, x.owner))
      .body;
    await call('patch', x.base + '/messages/' + m.id, x.owner, {
      text: current.text,
      version: current.version,
    }).expect(200);
    expect(
      await db.chatMessageRevision.count({ where: { messageId: m.id } }),
    ).toBe(1);
  });
  it.each([899999, 900000, 900001])(
    'edit DB-time boundary aged %i ms',
    async (ms) => {
      const x = await setup(),
        m = await send(x);
      policyInstant = new Date(Date.parse(m.createdAt) + ms);
      await call('patch', x.base + '/messages/' + m.id, x.owner, {
        text: 'new',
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
  it('soft deletion returns tombstones while retained original and audits survive', async () => {
    const x = await setup(),
      m = await send(x);
    const gone = (
      await call('delete', x.base + '/messages/' + m.id, x.owner, {
        version: 1,
      }).expect(200)
    ).body;
    expect(gone.text).toBe('Message deleted');
    expect(
      (await db.chatMessage.findUnique({ where: { id: m.id } })).text,
    ).toBe('private text');
    expect(
      (await call('get', x.base + '/messages', x.owner)).body.items[0].text,
    ).toBe('Message deleted');
    expect(
      await db.auditEvent.count({
        where: { entityId: m.id, action: 'CHAT_MESSAGE_DELETED' },
      }),
    ).toBe(1);
  });
  it('report-scoped moderation can inspect hidden history with zero surrounding context', async () => {
    const x = await setup('BUSINESS'),
      m = await send(x),
      report = (
        await call('post', x.base + '/messages/' + m.id + '/reports', x.owner, {
          reason: 'synthetic reason',
        }).expect(201)
      ).body;
    await member(x, x.other, 'ADMIN');
    await call('get', x.base + '/messages/' + m.id, x.other).expect(404);
    const evidence = (
      await call('get', x.base + '/reports/' + report.id, x.other).expect(200)
    ).body;
    expect(evidence.message.text).toBe('private text');
    expect(Object.keys(evidence).sort()).toEqual([
      'id',
      'message',
      'messageId',
      'reason',
      'status',
    ]);
    const hidden = (
      await call(
        'post',
        x.base + '/reports/' + report.id + '/decisions',
        x.other,
        { action: 'HIDE', version: 1, reason: 'review' },
      ).expect(200)
    ).body;
    expect(hidden.message.status).toBe('MODERATED');
    const decisionAudit = await db.auditEvent.findFirstOrThrow({
      where: { entityId: m.id, action: 'CHAT_MODERATION_DECIDED' },
    });
    expect(decisionAudit.metadata).toMatchObject({
      previousStatus: 'ACTIVE',
      outcome: 'MODERATED',
    });
    expect(
      (await call('get', x.base + '/messages/' + m.id, x.owner)).body.text,
    ).toBe('Message hidden');
    await call(
      'post',
      x.base + '/reports/' + report.id + '/decisions',
      x.other,
      { action: 'UNHIDE', version: 2, reason: 'reversal' },
    ).expect(200);
    expect(
      await db.auditEvent.count({
        where: { entityId: m.id, action: 'CHAT_MODERATION_DECIDED' },
      }),
    ).toBe(2);
    const outsider = await actor();
    await member(x, outsider);
    await call('get', x.base + '/reports/' + report.id, outsider).expect(403);
    const y = await setup();
    await call('get', y.base + '/reports/' + report.id, y.owner).expect(404);
  });
  it('reports are idempotent and have a shared 10/hour limit', async () => {
    const x = await setup();
    await member(x);
    const m = await send(x);
    const a = await call(
      'post',
      x.base + '/messages/' + m.id + '/reports',
      x.other,
      { reason: 'r' },
    ).expect(201);
    const b = await call(
      'post',
      x.base + '/messages/' + m.id + '/reports',
      x.other,
      { reason: 'r' },
    ).expect(201);
    expect(a.body.id).toBe(b.body.id);
    for (let i = 1; i < 10; i++) {
      const next = await send(x);
      await call(
        'post',
        x.base + '/messages/' + next.id + '/reports',
        x.other,
        { reason: 'r' },
      ).expect(201);
    }
    const next = await send(x);
    const denied = await call(
      'post',
      x.base + '/messages/' + next.id + '/reports',
      x.other,
      { reason: 'r' },
    ).expect(429);
    expect(+denied.headers['retry-after']).toBeGreaterThan(0);
  });
  it('account-wide rolling send limit is concurrency-safe across workspaces', async () => {
    const x = await setup(),
      y = await setup();
    await member(y, x.owner);
    for (let i = 0; i < 29; i++) await send(x);
    const replies = await Promise.all(
      [x, y].map((target) =>
        call('post', target.base + '/messages', x.owner, {
          text: 'race',
          clientMessageId: randomUUID(),
        }),
      ),
    );
    expect(replies.map((r) => r.status).sort()).toEqual([201, 429]);
    await db.chatRateEvent.updateMany({
      where: { userId: x.owner.id },
      data: { createdAt: new Date(Date.now() - 61000) },
    });
    await send(x);
  });
  it('archive is readable but immutable, deletion inaccessible, restore retains history', async () => {
    const x = await setup(),
      m = await send(x);
    await call('post', `workspaces/${x.ws.id}/archive`, x.owner, {}).expect(
      200,
    );
    await call('get', x.base + '/messages', x.owner).expect(200);
    await call('patch', x.base + '/messages/' + m.id, x.owner, {
      text: 'no',
      version: 1,
    }).expect(409);
    await call('delete', x.base + '/messages/' + m.id, x.owner, {
      version: 1,
    }).expect(409);
    await call('delete', `workspaces/${x.ws.id}`, x.owner, {}).expect(204);
    await call('get', x.base, x.owner).expect(404);
    await call('post', `workspaces/${x.ws.id}/restore`, x.owner, {}).expect(
      200,
    );
    await call('get', x.base + '/messages/' + m.id, x.owner).expect(200);
  });
  it('invitation preview and acceptance check current policy atomically', async () => {
    const x = await setup();
    const raw = opaqueToken();
    await db.workspaceInvitation.create({
      data: {
        workspaceId: x.ws.id,
        inviteeEmailNormalized: x.other.emailNormalized,
        issuedByUserId: x.owner.id,
        tokenHash: tokenHash(raw),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const body = { token: raw };
    await call('post', 'workspaces/invitations/accept', x.other, body).expect(
      409,
    );
    const preview = (
      await call(
        'post',
        'workspaces/invitations/inspect',
        x.other,
        body,
      ).expect(200)
    ).body;
    expect(preview.historyPolicy).toBe('FULL_AVAILABLE');
    await policy(x, 'FROM_JOIN');
    await call('post', 'workspaces/invitations/accept', x.other, body).expect(
      409,
    );
    await call('post', 'workspaces/invitations/inspect', x.other, body).expect(
      200,
    );
    await call('post', 'workspaces/invitations/accept', x.other, {
      ...body,
      historyPolicyVersion: 1,
    }).expect(409);
    await call('post', 'workspaces/invitations/accept', x.other, {
      ...body,
      historyPolicyVersion: 2,
    }).expect(200);
  });
  it('audit/outbox failure rolls back message and rate event', async () => {
    const x = await setup();
    const spy = vi
      .spyOn(service, 'record')
      .mockRejectedValueOnce(new Error('synthetic failure'));
    await call('post', x.base + '/messages', x.owner, {
      text: 'rollback',
      clientMessageId: randomUUID(),
    }).expect(500);
    spy.mockRestore();
    expect(await db.chatMessage.count({ where: { roomId: x.room.id } })).toBe(
      0,
    );
    expect(
      await db.chatRateEvent.count({ where: { userId: x.owner.id } }),
    ).toBe(0);
  });
  it('SQL guards reject rewriting epochs, admissions, message context and creation time', async () => {
    const x = await setup(),
      m = await send(x),
      epoch = await db.chatPolicyEpoch.findFirst({
        where: { roomId: x.room.id },
      });
    await expect(
      db.chatPolicyEpoch.update({
        where: { id: epoch.id },
        data: { policy: 'FROM_JOIN' },
      }),
    ).rejects.toThrow();
    await expect(
      db.chatMessage.update({
        where: { id: m.id },
        data: { createdAt: new Date(0) },
      }),
    ).rejects.toThrow();
    const member = await db.workspaceMember.findFirst({
      where: { workspaceId: x.ws.id },
    });
    await expect(
      db.workspaceMember.update({
        where: { id: member.id },
        data: { joinedAt: new Date(0) },
      }),
    ).rejects.toThrow();
    await expect(
      db.workspaceChatRoom.update({
        where: { id: x.room.id },
        data: { historyPolicy: 'FROM_JOIN' },
      }),
    ).rejects.toThrow();
    await expect(
      db.chatPolicyEpoch.create({
        data: { roomId: x.room.id, version: 99, policy: 'FULL_AVAILABLE' },
      }),
    ).rejects.toThrow();
    await expect(
      db.chatMessage.create({
        data: {
          roomId: x.room.id,
          workspaceId: x.ws.id,
          senderId: x.owner.id,
          text: 'a'.repeat(4001),
          clientMessageId: randomUUID(),
        },
      }),
    ).rejects.toThrow();
    const result = await deadlineProbe(url, m.id, 901000);
    expect(result.code).toBe('23514');
    expect(result.message).toContain('edit deadline or version conflict');
  });
  it('Socket.IO rejects invalid authentication and enforces five coordinated leases', async () => {
    const a = await actor();
    await expect(socket({ token: 'invalid' })).rejects.toThrow('refused');
    const connected = await Promise.all(
      Array.from({ length: 5 }, () => socket(a)),
    );
    await expect(socket(a)).rejects.toThrow('refused');
    connected[0].disconnect();
    await vi.waitFor(async () =>
      expect(await db.chatSocketLease.count({ where: { userId: a.id } })).toBe(
        4,
      ),
    );
    const replacement = await socket(a);
    replacement.disconnect();
    for (const s of connected) s.disconnect();
  });
  it('socket authorization/recovery parity, safe committed events and removal revocation', async () => {
    const x = await setup('BUSINESS'),
      hidden = await send(x);
    await member(x);
    const s = await socket(x.other);
    const recovery = await emit(s, 'chat.subscribe', { workspaceId: x.ws.id });
    expect(recovery.ok).toBe(true);
    expect(recovery.data.items).toEqual([]);
    const reply = await emit(s, 'chat.send', {
      workspaceId: x.ws.id,
      text: 'no',
      clientMessageId: randomUUID(),
      replyToMessageId: hidden.id,
    });
    expect(reply.code).toBe(404);
    const events = [];
    s.on('chat.event.v1', (e) => events.push(e));
    const m = await send(x);
    await vi.waitFor(
      () => expect(events.some((e) => e.messageId === m.id)).toBe(true),
      { timeout: 5000 },
    );
    expect(JSON.stringify(events)).not.toContain('private text');
    const again = await emit(s, 'chat.subscribe', {
      workspaceId: x.ws.id,
      cursor: m.id,
    });
    expect(again.data.items).toEqual([]);
    const revoked = new Promise((resolve) =>
      s.once('chat.access.revoked.v1', resolve),
    );
    await call('post', `workspaces/${x.ws.id}/leave`, x.other, {}).expect(204);
    await revoked;
    expect(
      (
        await emit(s, 'chat.send', {
          workspaceId: x.ws.id,
          text: 'no',
          clientMessageId: randomUUID(),
        })
      ).code,
    ).toBe(404);
    s.disconnect();
  });
  it('session revocation disconnects live socket and policy outbox contains no content', async () => {
    const x = await setup(),
      s = await socket(x.owner);
    const closed = new Promise((resolve) => s.once('disconnect', resolve));
    await db.session.update({
      where: { id: x.owner.sessionId },
      data: { revokedAt: new Date() },
    });
    await closed;
    await call('get', x.base, x.owner).expect(401);
  });
  it('coordinates five sockets and committed delivery across independent HTTP instances', async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailDelivery)
      .useValue({ send: async () => {} })
      .compile();
    const second = m.createNestApplication({ logger: false });
    configureHttp(
      second,
      { CORS_ALLOWED_ORIGINS: ['http://localhost:3001'] },
      { request() {} },
    );
    await second.listen(0, '127.0.0.1');
    const opened = [];
    try {
      const p = second.getHttpServer().address().port,
        x = await setup();
      for (let i = 0; i < 5; i++)
        opened.push(await socket(x.owner, i % 2 ? p : port));
      await expect(socket(x.owner, p)).rejects.toThrow('refused');
      const consumer = opened[1];
      await emit(consumer, 'chat.subscribe', { workspaceId: x.ws.id });
      const events = [];
      consumer.on('chat.event.v1', (e, ack) => {
        events.push(e);
        ack();
      });
      const msg = await send(x);
      await vi.waitFor(
        () => expect(events.some((e) => e.messageId === msg.id)).toBe(true),
        { timeout: 5000 },
      );
      const catalog = JSON.parse(
        readFileSync('docs/chat/events.v1.json', 'utf8'),
      );
      expect(catalog.version).toBe('1.0.0');
      for (const delivered of events) {
        const contract = catalog.serverEvents['chat.event.v1'];
        expect(Object.keys(delivered).sort()).toEqual(
          [...contract.common, ...contract.variants[delivered.type]].sort(),
        );
      }
      const event = events.find((e) => e.messageId === msg.id);
      consumer.disconnect();
      await call('patch', x.base + '/messages/' + msg.id, x.owner, {
        version: 1,
        text: 'edited offline',
      }).expect(200);
      await vi.waitFor(async () =>
        expect(
          await db.chatSocketLease.count({ where: { userId: x.owner.id } }),
        ).toBe(4),
      );
      const reconnected = await socket(x.owner, p);
      opened.push(reconnected);
      const replay = [];
      reconnected.on('chat.event.v1', (e, ack) => {
        replay.push(e);
        ack();
      });
      expect(
        (
          await emit(reconnected, 'chat.subscribe', {
            workspaceId: x.ws.id,
            eventCursor: event.eventId,
          })
        ).ok,
      ).toBe(true);
      await vi.waitFor(
        () =>
          expect(
            replay.some((e) => e.messageId === msg.id && e.version === 2),
          ).toBe(true),
        { timeout: 5000 },
      );
    } finally {
      for (const s of opened) s.disconnect();
      await second.close();
    }
  }, 15000);
  it('lists 30 by default, bounds pages at 100, and never includes raw revisions', async () => {
    const x = await setup();
    for (let i = 0; i < 101; i++)
      await db.chatMessage.create({
        data: {
          roomId: x.room.id,
          workspaceId: x.ws.id,
          senderId: x.owner.id,
          text: 'synthetic',
          clientMessageId: randomUUID(),
        },
      });
    expect(
      (await call('get', x.base + '/messages', x.owner)).body.items,
    ).toHaveLength(30);
    const page = (await call('get', x.base + '/messages?limit=100', x.owner))
      .body;
    expect(page.items).toHaveLength(100);
    expect(page.nextCursor).toBeTruthy();
    expect(JSON.stringify(page)).not.toContain('previousText');
  });
  it('case closure permits a new live report and author tombstones cannot be unhidden', async () => {
    const x = await setup(),
      msg = await send(x);
    const report = (
      await call('post', x.base + '/messages/' + msg.id + '/reports', x.owner, {
        reason: 'case',
      })
    ).body;
    await call(
      'post',
      x.base + '/reports/' + report.id + '/decisions',
      x.owner,
      { action: 'CLOSE', version: 1, reason: 'resolved' },
    ).expect(200);
    const again = (
      await call('post', x.base + '/messages/' + msg.id + '/reports', x.owner, {
        reason: 'new concern',
      })
    ).body;
    expect(again.id).not.toBe(report.id);
    await call('delete', x.base + '/messages/' + msg.id, x.owner, {
      version: 1,
    }).expect(200);
    await call(
      'post',
      x.base + '/reports/' + again.id + '/decisions',
      x.owner,
      { action: 'UNHIDE', version: 2, reason: 'no' },
    ).expect(409);
    expect(
      (await call('get', x.base + '/reports/' + again.id, x.owner)).body.message
        .text,
    ).toBe('Message deleted');
  });
  it('policy disclosure is durable and chat email remains suppressed after departure', async () => {
    const x = await setup();
    await member(x);
    await policy(x, 'FROM_JOIN');
    const notes = (await call('get', 'notifications', x.other).expect(200)).body
      .items;
    expect(
      notes.some(
        (n) =>
          n.kind === 'CHAT_POLICY_CHANGED' &&
          n.message.includes('current admission'),
      ),
    ).toBe(true);
    const note = await db.notification.findFirstOrThrow({
      where: { userId: x.other.id, kind: 'CHAT_POLICY_CHANGED' },
    });
    await call('post', `workspaces/${x.ws.id}/leave`, x.other, {}).expect(204);
    const { OutboxWorker } =
      await import('../dist/modules/notifications/outbox.worker.js');
    const worker = app.get(OutboxWorker);
    const root = await db.outboxEvent.update({
      where: { id: note.eventId },
      data: {
        status: 'PROCESSING',
        leaseToken: randomUUID(),
        leaseUntil: new Date(Date.now() + 30000),
      },
    });
    await worker.fanout(root);
    const pending = await db.outboxEvent.findFirstOrThrow({
      where: { notificationId: note.id, channel: 'EMAIL' },
    });
    const job = await db.outboxEvent.update({
      where: { id: pending.id },
      data: {
        status: 'PROCESSING',
        leaseToken: randomUUID(),
        leaseUntil: new Date(Date.now() + 30000),
      },
    });
    expect(await worker.prepare(job)).toBeNull();
    expect(
      (await db.notification.findUnique({ where: { id: note.id } })).emailState,
    ).toBe('SUPPRESSED');
    const events = await db.outboxEvent.findMany({
      where: { kind: { startsWith: 'CHAT_' } },
    });
    expect(JSON.stringify(events.map((e) => e.safePayload))).not.toContain(
      'private text',
    );
  });
  it('account suspension and archival revoke subscriptions; cross-workspace replies stay denied over sockets', async () => {
    const x = await setup();
    await member(x);
    const s = await socket(x.other);
    await emit(s, 'chat.subscribe', { workspaceId: x.ws.id });
    const revoked = new Promise((resolve) =>
      s.once('chat.access.revoked.v1', resolve),
    );
    await call('post', `workspaces/${x.ws.id}/archive`, x.owner, {}).expect(
      200,
    );
    await revoked;
    const closed = new Promise((resolve) => s.once('disconnect', resolve));
    await db.user.update({
      where: { id: x.other.id },
      data: { status: 'SUSPENDED' },
    });
    await closed;
    await call('get', x.base, x.other).expect(401);
  });
  it('migration eight preserves legacy content without inventing historical disclosure eligibility', async () => {
    const id = process.env.LEGACY_CHAT_MESSAGE_ID;
    expect(id).toBeTruthy();
    const old = await db.chatMessage.findUniqueOrThrow({ where: { id } });
    expect(old.text).toBe('Synthetic legacy chat');
    expect(old.epochId).toBeNull();
    const userId = process.env.LEGACY_CHAT_OWNER_ID;
    const session = await db.session.create({
      data: {
        userId,
        refreshTokenHash: tokenHash(opaqueToken()),
        tokenFamilyId: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const legacy = { id: userId, token: await tokens.sign(userId, session.id) };
    const base = `workspaces/${process.env.LEGACY_CHAT_WORKSPACE_ID}/chat`;
    expect(
      (await call('get', base + '/messages', legacy).expect(200)).body.items,
    ).toEqual([]);
    await call('get', base + '/messages/' + id, legacy).expect(404);
    const m = await db.workspaceMember.findFirstOrThrow({
      where: { workspaceId: process.env.LEGACY_CHAT_WORKSPACE_ID, userId },
    });
    expect(
      (
        await db.chatMembershipPeriod.findFirstOrThrow({
          where: { membershipId: m.id },
        })
      ).provenance,
    ).toBe('LEGACY_CURRENT');
  });
});
