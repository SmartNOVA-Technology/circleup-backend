import { LifecycleCompatibility } from '../dist/database/lifecycle-compatibility.js';
import { DeliveryOperations } from '../dist/modules/notifications/operations.service.js';
import {
  OutboxWorker,
  DeliveryClock,
} from '../dist/modules/notifications/outbox.worker.js';
import {
  NotificationEmail,
  DeliveryFailure,
  GatewayNotificationEmail,
} from '../dist/modules/notifications/email.js';
import { writeRecipient } from '../dist/modules/notifications/writer.js';
import { validateEnvironment } from '../dist/config/environment.js';
import { spawn } from 'node:child_process';
import { AssistanceClock } from '../dist/modules/volunteering/assistance.service.js';
import { AssistanceWorker } from '../dist/modules/volunteering/assistance.worker.js';
import 'reflect-metadata';
import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  it,
  expect,
  vi,
} from 'vitest';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';
import { DatabaseService } from '../dist/database/database.module.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import { ManagementAccessTokens } from '../dist/modules/management-auth/access-tokens.js';
import { EmailDelivery } from '../dist/modules/customer-auth/email.js';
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
suite('notifications/outbox HTTP and PostgreSQL', () => {
  let app, db, http, tokens;
  let now;
  const credentialMail = [];
  const sent = new Map();
  let sends = 0,
    failCode = null;
  const gateway = {
    async send(mail, key) {
      sends++;
      if (failCode) throw new DeliveryFailure(failCode, true);
      if (!sent.has(key)) sent.set(key, mail);
    },
  };
  function call(method, path, actor, body) {
    const r = request(http)[method]('/api/v1/' + path);
    if (actor) r.set('authorization', 'Bearer ' + actor.token);
    return body === undefined ? r : r.send(body);
  }
  async function actor() {
    const u = await db.user.create({
      data: {
        emailNormalized: randomUUID() + '@example.invalid',
        passwordHash: 'synthetic-only',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        profile: {
          create: {
            displayName: 'Synthetic',
            givenName: 'private legal',
            avatarObjectKey: 'private-key',
          },
        },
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
    return { id: u.id, token: await tokens.sign(u.id, s.id) };
  }
  async function setup() {
    const owner = await actor(),
      creator = await actor(),
      assignee = await actor(),
      admin = await actor(),
      other = await actor();
    const ws = (
      await call('post', 'workspaces', owner, {
        name: 'Synthetic',
        kind: 'GROUP',
      }).expect(201)
    ).body;
    for (const [user, role] of [
      [creator, 'MEMBER'],
      [assignee, 'MEMBER'],
      [admin, 'ADMIN'],
      [other, 'MEMBER'],
    ])
      await db.workspaceMember.create({
        data: { workspaceId: ws.id, userId: user.id, role },
      });
    const base = `workspaces/${ws.id}/plans`;
    const plan = (
      await call('post', base, creator, {
        title: 'Plan',
        description: 'private plan',
      }).expect(201)
    ).body;
    return {
      owner,
      creator,
      assignee,
      admin,
      other,
      ws,
      plan,
      base,
      path: `${base}/${plan.id}`,
    };
  }
  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: url,
      NODE_ENV: 'test',
      CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
    });
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(NotificationEmail)
      .useValue(gateway)
      .overrideProvider(DeliveryClock)
      .useValue({ now: () => new Date(now ?? Date.now()), random: () => 0 })
      .overrideProvider(AssistanceClock)
      .useValue({ now: () => (now ? new Date(now) : new Date()) })
      .overrideProvider(EmailDelivery)
      .useValue({
        async send(message) {
          credentialMail.push(message);
        },
      })
      .compile();
    app = module.createNestApplication({ logger: false });
    configureHttp(
      app,
      { CORS_ALLOWED_ORIGINS: ['http://localhost:3001'] },
      { request() {} },
    );
    await app.listen(0, '127.0.0.1');
    db = app.get(DatabaseService);
    http = app.getHttpServer();
    tokens = app.get(CustomerAccessTokens);
  });
  beforeEach(async () => {
    now = null;
    sent.clear();
    sends = 0;
    failCode = null;
    await db.authRateLimit.deleteMany();
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    await app?.close();
  });

  async function notice(user, kind = 'TASK_ASSIGNED') {
    return db.$transaction(async (tx) => {
      const event = await tx.outboxEvent.create({
        data: { kind, safePayload: { entityId: user.id } },
      });
      const n = await writeRecipient(
        tx,
        event.id,
        user.id,
        kind,
        null,
        user.id,
      );
      return { event, n };
    });
  }
  async function staff(role = 'SUPER_ADMIN') {
    const u = await db.managementStaff.create({
      data: {
        emailNormalized: randomUUID() + '@example.invalid',
        role,
        status: 'ACTIVE',
        mustChangePassword: false,
        emailVerifiedAt: new Date(),
        mfaEnrolledAt: new Date(),
      },
    });
    const session = await db.managementSession.create({
      data: {
        staffId: u.id,
        mfaVerifiedAt: new Date(),
        refreshTokenHash: tokenHash(opaqueToken()),
        tokenFamilyId: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    return {
      id: u.id,
      token: await app.get(ManagementAccessTokens).sign(u.id, session.id),
      context: {
        staffId: u.id,
        mfaVerifiedAt: new Date(),
        sessionId: session.id,
        familyId: session.tokenFamilyId,
        role,
      },
    };
  }
  async function drain() {
    for (let i = 0; i < 8; i++) {
      const result = await app.get(OutboxWorker).runBatch(100);
      if (!result.processed) break;
    }
  }
  async function optin(u) {
    const result = await call('patch', 'notification-preferences', u, {
      emailActivity: true,
    }).expect(200);
    expect(result.body).toEqual({
      inAppActivity: true,
      emailActivity: true,
      emailReminders: true,
      securityRequired: true,
      authorizationRequired: true,
    });
  }
  it('inbox isolation, stable pagination, counts and read/unread transitions', async () => {
    const a = await actor(),
      b = await actor(),
      first = await notice(a);
    await notice(a);
    const alien = await notice(b);
    expect(
      (await call('get', 'notifications/unread-count', a).expect(200)).body
        .count,
    ).toBe(2);
    const page = (await call('get', 'notifications?limit=1', a).expect(200))
      .body;
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBeTruthy();
    const next = (
      await call('get', 'notifications?limit=1&cursor=' + page.nextCursor, a)
    ).body;
    expect(next.items[0].id).not.toBe(page.items[0].id);
    expect(next.nextCursor).toBeNull();
    await call('patch', `notifications/${alien.n.id}/read-state`, a, {
      read: true,
    }).expect(404);
    const read = (
      await call('patch', `notifications/${first.n.id}/read-state`, a, {
        read: true,
      }).expect(200)
    ).body;
    expect(
      (
        await call('patch', `notifications/${first.n.id}/read-state`, a, {
          read: true,
        })
      ).body.readAt,
    ).toBe(read.readAt);
    expect(
      (await call('get', 'notifications/unread-count', a)).body.count,
    ).toBe(1);
    await call('patch', `notifications/${first.n.id}/read-state`, a, {
      read: false,
    }).expect(200);
    expect(
      (await call('post', 'notifications/read-all', a, {}).expect(200)).body
        .count,
    ).toBe(2);
    expect(
      (await call('get', 'notifications/unread-count', a)).body.count,
    ).toBe(0);
  });
  it('preferences persist, optional activity is suppressed, mandatory security/authorization cannot be disabled', async () => {
    const a = await actor();
    expect((await call('get', 'notification-preferences', a)).body).toEqual({
      inAppActivity: true,
      emailActivity: false,
      emailReminders: true,
      securityRequired: true,
      authorizationRequired: true,
    });
    await call('patch', 'notification-preferences', a, {
      inAppActivity: false,
      emailActivity: false,
      emailReminders: false,
    }).expect(200);
    await call('patch', 'notification-preferences', a, {}).expect(400);
    await call('patch', 'notification-preferences', a, {
      securityRequired: false,
    }).expect(400);
    await call('patch', 'notification-preferences', a, {
      pushReminders: false,
    }).expect(400);
    const optional = await notice(a),
      security = await notice(a, 'CUSTOMER_REFRESH_REPLAY'),
      essential = await notice(a, 'OWNERSHIP_TRANSFER_ACCEPTED');
    await drain();
    const list = (await call('get', 'notifications', a)).body.items;
    expect(list.map((n) => n.id)).not.toContain(optional.n.id);
    expect(list.map((n) => n.id)).toEqual(
      expect.arrayContaining([security.n.id, essential.n.id]),
    );
    expect([...sent.values()].map((m) => m.notificationId)).toEqual(
      expect.arrayContaining([security.n.id, essential.n.id]),
    );
    expect(
      (await db.notification.findUnique({ where: { id: optional.n.id } }))
        .emailState,
    ).toBe('SUPPRESSED');
  });
  it('business event, in-app recipient and durable root roll back together on failure', async () => {
    const a = await actor();
    let id;
    await expect(
      db.$transaction(async (tx) => {
        const e = await tx.outboxEvent.create({
          data: { kind: 'TASK_ASSIGNED' },
        });
        id = e.id;
        await writeRecipient(tx, e.id, a.id, 'TASK_ASSIGNED', null, a.id);
        throw new Error('synthetic rollback');
      }),
    ).rejects.toThrow();
    expect(await db.outboxEvent.count({ where: { id } })).toBe(0);
    expect(await db.notification.count({ where: { eventId: id } })).toBe(0);
  });
  it('concurrent workers deduplicate fanout and provider acceptance', async () => {
    const a = await actor();
    await optin(a);
    const { event, n } = await notice(a);
    const one = app.get(OutboxWorker),
      two = new OutboxWorker(
        db,
        gateway,
        app.get(DeliveryClock),
        app.get(LifecycleCompatibility),
      );
    await Promise.all([one.runBatch(), two.runBatch()]);
    await drain();
    expect(
      await db.outboxEvent.count({ where: { notificationId: n.id } }),
    ).toBe(1);
    expect(sent.size).toBe(1);
    expect(
      await db.notification.count({
        where: { eventId: event.id, userId: a.id },
      }),
    ).toBe(1);
    expect(
      (await db.notification.findUnique({ where: { id: n.id } })).emailState,
    ).toBe('ACCEPTED');
  });
  it('crash after provider acceptance is recovered with the same idempotency key and fenced acknowledgment', async () => {
    const a = await actor();
    await optin(a);
    const { n } = await notice(a),
      worker = app.get(OutboxWorker);
    const root = await worker.claim();
    await worker.process(root);
    const abandoned = await worker.claim();
    const mail = await worker.prepare(abandoned);
    await gateway.send(mail, abandoned.dedupeKey);
    now = Date.now() + 31000;
    const recovered = await worker.claim();
    expect(recovered.id).toBe(abandoned.id);
    expect(recovered.leaseToken).not.toBe(abandoned.leaseToken);
    await worker.acknowledge(abandoned);
    expect(
      (await db.outboxEvent.findUnique({ where: { id: recovered.id } })).status,
    ).toBe('PROCESSING');
    await worker.process(recovered);
    expect(sent.size).toBe(1);
    expect(sends).toBe(2);
    expect(
      (await db.notification.findUnique({ where: { id: n.id } })).emailState,
    ).toBe('ACCEPTED');
  });
  it('transient failures schedule exponential retries then reach an explicit dead letter', async () => {
    const a = await actor();
    await optin(a);
    const { n } = await notice(a);
    failCode = 'PROVIDER_ACK_UNKNOWN';
    now = Date.now();
    await drain();
    let job = await db.outboxEvent.findFirst({
      where: { notificationId: n.id },
    });
    expect(job.status).toBe('RETRY');
    expect(job.availableAt.getTime() - now).toBe(1000);
    expect(job.attempts).toBe(1);
    for (let attempt = 2; attempt <= 5; attempt++) {
      now = job.availableAt.getTime();
      await drain();
      job = await db.outboxEvent.findUnique({ where: { id: job.id } });
      expect(job.attempts).toBe(attempt);
      if (attempt < 5)
        expect(job.availableAt.getTime() - now).toBe(1000 * 2 ** (attempt - 1));
    }
    expect(job.status).toBe('DEAD');
    expect(
      (await db.notification.findUnique({ where: { id: n.id } })).emailState,
    ).toBe('DEAD');
  });
  it('dead replay is privileged, audited, stable-keyed and atomic on audit failure', async () => {
    const a = await actor();
    await optin(a);
    const { n } = await notice(a);
    failCode = 'PROVIDER_ACK_UNKNOWN';
    now = Date.now();
    for (let i = 0; i < 5; i++) {
      await drain();
      const j = await db.outboxEvent.findFirst({
        where: { notificationId: n.id },
      });
      now = j.availableAt.getTime();
    }
    const job = await db.outboxEvent.findFirst({
        where: { notificationId: n.id },
      }),
      s = await staff(),
      admin = await staff('ADMIN');
    await call('post', `management/delivery/outbox/${job.id}/replay`, a, {
      purposeCode: 'TEST_RECOVERY',
    }).expect(401);
    await call('post', `management/delivery/outbox/${job.id}/replay`, admin, {
      purposeCode: 'TEST_RECOVERY',
    }).expect(403);
    const spy = vi
      .spyOn(app.get(DeliveryOperations), 'audit')
      .mockRejectedValue(new Error('synthetic audit failure'));
    try {
      await call('post', `management/delivery/outbox/${job.id}/replay`, s, {
        purposeCode: 'TEST_RECOVERY',
      }).expect(500);
    } finally {
      spy.mockRestore();
    }
    expect(
      (await db.outboxEvent.findUnique({ where: { id: job.id } })).status,
    ).toBe('DEAD');
    failCode = null;
    const replays = await Promise.all(
      [1, 2].map(() =>
        call('post', `management/delivery/outbox/${job.id}/replay`, s, {
          purposeCode: 'TEST_RECOVERY',
        }),
      ),
    );
    expect(replays.map((r) => r.status).sort()).toEqual([200, 409]);
    now = Date.now() + 1000;
    await drain();
    const done = await db.outboxEvent.findUnique({ where: { id: job.id } });
    expect(done.status).toBe('COMPLETED');
    expect(done.dedupeKey).toBe(job.dedupeKey);
    expect(done.replayCount).toBe(1);
    expect(
      await db.managementAuditEvent.count({
        where: { action: 'OUTBOX_REPLAYED', targetId: job.id },
      }),
    ).toBe(1);
    await call('post', `management/delivery/outbox/${job.id}/replay`, s, {
      purposeCode: 'TEST_RECOVERY',
    }).expect(409);
  });
  it('provider timeout/uncertain acceptance is sanitized and safe to retry', async () => {
    const calls = [];
    const original = globalThis.fetch;
    let first = true;
    globalThis.fetch = async (url, options) => {
      calls.push(options);
      if (first) {
        first = false;
        throw new Error('secret-provider-body bearer@example.invalid');
      }
      return new Response('', { status: 202 });
    };
    const config = {
      get: (k) => (k === 'NOTIFICATION_EMAIL_ENABLED' ? true : undefined),
      getOrThrow: (k) =>
        k === 'NOTIFICATION_EMAIL_WEBHOOK_URL'
          ? 'https://gateway.example.invalid/send'
          : 'synthetic-secret',
    };
    const adapter = new GatewayNotificationEmail(config);
    try {
      await expect(
        adapter.send(
          {
            to: 'synthetic@example.invalid',
            template: 'SECURITY_NOTICE',
            notificationId: randomUUID(),
            eventKind: 'CUSTOMER_LOGIN',
          },
          'stable-key',
        ),
      ).rejects.toMatchObject({ safeCode: 'PROVIDER_ACK_UNKNOWN' });
      await adapter.send(
        {
          to: 'synthetic@example.invalid',
          template: 'SECURITY_NOTICE',
          notificationId: randomUUID(),
          eventKind: 'CUSTOMER_LOGIN',
        },
        'stable-key',
      );
      expect(calls.map((c) => c.headers['idempotency-key'])).toEqual([
        'stable-key',
        'stable-key',
      ]);
      expect(calls[0].redirect).toBe('error');
    } finally {
      globalThis.fetch = original;
    }
  });
  it('email configuration is disabled by default and refuses unapproved/insecure settings', async () => {
    const config = validateEnvironment({
      ...process.env,
      NOTIFICATION_EMAIL_ENABLED: 'false',
    });
    expect(config.NOTIFICATION_EMAIL_ENABLED).toBe(false);
    expect(() =>
      validateEnvironment({
        ...process.env,
        NOTIFICATION_EMAIL_ENABLED: 'true',
        NOTIFICATION_EMAIL_WEBHOOK_URL: 'http://gateway.example.invalid',
        NOTIFICATION_EMAIL_WEBHOOK_SECRET: 'x'.repeat(32),
      }),
    ).toThrow();
    expect(() =>
      validateEnvironment({
        ...process.env,
        NOTIFICATION_EMAIL_ENABLED: 'true',
        NOTIFICATION_EMAIL_IDEMPOTENCY_CONFIRMED: 'false',
        NOTIFICATION_EMAIL_WEBHOOK_URL: 'https://gateway.example.invalid',
        NOTIFICATION_EMAIL_WEBHOOK_SECRET: 'x'.repeat(32),
      }),
    ).toThrow();
  });
  it('unknown templates and malicious legacy payloads never expose private text or secrets', async () => {
    const a = await actor(),
      legacy = await db.notification.create({
        data: {
          userId: a.id,
          kind: 'UNKNOWN_PRIVATE_KIND',
          safePayload: {
            token: 'reusable-secret',
            email: 'private@example.invalid',
            requestMessage: 'private text',
            entityId: 'not-a-uuid',
          },
        },
      });
    const result = await call('get', 'notifications', a).expect(200);
    expect(result.text).not.toMatch(
      /reusable-secret|private@example|private text|UNKNOWN_PRIVATE_KIND/,
    );
    expect(
      result.body.items.find((n) => n.id === legacy.id).resourceId,
    ).toBeNull();
    const event = await db.outboxEvent.create({
      data: {
        kind: 'UNAPPROVED_TEMPLATE',
        safePayload: { token: 'not-to-be-read' },
      },
    });
    await drain();
    expect(
      (await db.outboxEvent.findUnique({ where: { id: event.id } }))
        .lastErrorCode,
    ).toBe('UNSUPPORTED_EVENT');
  });
  it('legacy notifications remain visible without automatically emailing historical recipients', async () => {
    const a = await actor(),
      event = await db.outboxEvent.create({ data: { kind: 'TASK_ASSIGNED' } });
    const n = await db.notification.create({
      data: {
        userId: a.id,
        kind: 'TASK_ASSIGNED',
        safePayload: { eventId: event.id },
      },
    });
    await drain();
    expect(
      (await call('get', 'notifications', a)).body.items.map((i) => i.id),
    ).toContain(n.id);
    expect(sent.size).toBe(0);
    expect(
      (await db.notification.findUnique({ where: { id: n.id } })).emailState,
    ).toBe('LEGACY');
  });
  it('notification recipient/outbox payload bindings cannot be rewritten', async () => {
    const a = await actor(),
      b = await actor(),
      { n, event } = await notice(a);
    await expect(
      db.notification.update({ where: { id: n.id }, data: { userId: b.id } }),
    ).rejects.toThrow();
    await expect(
      db.outboxEvent.update({
        where: { id: event.id },
        data: { safePayload: { token: 'forbidden' } },
      }),
    ).rejects.toThrow();
  });
  it('retirement is explicit, audited, hides inbox state and blocks pending delivery', async () => {
    const a = await actor();
    await optin(a);
    const { n } = await notice(a),
      s = await staff();
    await call('post', `management/delivery/notifications/${n.id}/retire`, s, {
      purposeCode: 'APPROVED_POLICY_TEST',
    }).expect(200);
    await drain();
    expect((await call('get', 'notifications', a)).body.items).toEqual([]);
    expect(
      (await call('get', 'notifications/unread-count', a)).body.count,
    ).toBe(0);
    expect(sent.size).toBe(0);
    expect(
      await db.managementAuditEvent.count({
        where: { action: 'NOTIFICATION_RETIRED', targetId: n.id },
      }),
    ).toBe(1);
  });
  it('auth/customer/staff boundaries and operational monitoring retain separate identities', async () => {
    const a = await actor(),
      s = await staff();
    await notice(a);
    await call('get', 'notifications', s).expect(401);
    await call('get', 'management/delivery/health', a).expect(401);
    await call('get', 'notifications', null).expect(401);
    const health = await call('get', 'management/delivery/health', s).expect(
      200,
    );
    expect(health.body.pending).toBeGreaterThanOrEqual(1);
    expect(health.headers['cache-control']).toBe('no-store');
    await db.user.update({
      where: { id: a.id },
      data: { status: 'SUSPENDED' },
    });
    await call('get', 'notifications', a).expect(401);
  });
  it('compiled independent worker processes committed database jobs across restart', async () => {
    const a = await actor(),
      { event } = await notice(a);
    const child = spawn(process.execPath, ['dist/notification-worker.js'], {
      env: {
        ...process.env,
        DATABASE_URL: url,
        NOTIFICATION_EMAIL_ENABLED: 'false',
      },
      stdio: 'ignore',
    });
    let exited = false;
    const ended = new Promise((resolve) =>
      child.once('exit', () => {
        exited = true;
        resolve();
      }),
    );
    try {
      let status;
      for (let i = 0; i < 60; i++) {
        status = (await db.outboxEvent.findUnique({ where: { id: event.id } }))
          .status;
        if (status === 'COMPLETED') break;
        if (exited) throw new Error('Worker exited unexpectedly');
        await new Promise((r) => setTimeout(r, 100));
      }
      expect(status).toBe('COMPLETED');
    } finally {
      if (!exited) child.kill('SIGTERM');
      await ended;
    }
  }, 15000);
  it('rejected assistance suppresses delayed pending-review reminder delivery', async () => {
    const f = await setup();
    const t = (
      await call('post', f.path + '/tasks', f.creator, {
        title: 'Task',
        assigneeUserId: f.assignee.id,
      })
    ).body;
    const base = `${f.path}/tasks/${t.id}/assistance`,
      r = (
        await call('post', base, f.assignee, {
          version: t.version,
          helperUserId: f.other.id,
        })
      ).body;
    // The existing injectable assistance clock controls server acceptance only in tests.
    now = Date.now() - 21 * 3600000;
    const accepted = (
      await call('post', base + '/' + r.id + '/accept', f.other, {
        version: r.version,
      })
    ).body;
    now = null;
    await app.get(AssistanceWorker).runBatch();
    const pending = await db.taskAssistanceRequest.findUnique({
      where: { id: r.id },
    });
    await call('post', base + '/' + r.id + '/reject', f.creator, {
      version: pending.version,
      reason: 'private decision',
    }).expect(200);
    await drain();
    const reminders = await db.notification.findMany({
      where: { workspaceId: f.ws.id, kind: 'ASSISTANCE_REVIEW_REMINDER' },
    });
    expect(reminders.length).toBeGreaterThan(0);
    expect(reminders.every((n) => n.emailState === 'SUPPRESSED')).toBe(true);
    expect(accepted.status).toBe('PENDING_APPROVAL');
    const final = await db.notification.findMany({
      where: { workspaceId: f.ws.id, kind: 'ASSISTANCE_REJECTED' },
    });
    expect(final).toHaveLength(2);
    await drain();
    expect(
      await db.notification.count({
        where: { workspaceId: f.ws.id, kind: 'ASSISTANCE_REJECTED' },
      }),
    ).toBe(2);
  });
  it('disabled provider records a terminal configuration gate without network access', async () => {
    const a = await actor();
    await optin(a);
    const { n } = await notice(a);
    const worker = new OutboxWorker(
      db,
      new GatewayNotificationEmail({ get: () => false }),
      app.get(DeliveryClock),
      app.get(LifecycleCompatibility),
    );
    await worker.runBatch();
    const job = await db.outboxEvent.findFirst({
      where: { notificationId: n.id },
    });
    expect(job.status).toBe('DEAD');
    expect(job.lastErrorCode).toBe('EMAIL_DISABLED');
    expect(
      (await db.notification.findUnique({ where: { id: n.id } })).emailState,
    ).toBe('DISABLED');
  });
  it('accepted email followed by local acknowledgment failure retries without a second provider-side message', async () => {
    const a = await actor();
    await optin(a);
    const { n } = await notice(a);
    const worker = app.get(OutboxWorker),
      spy = vi
        .spyOn(worker, 'acknowledge')
        .mockRejectedValueOnce(new Error('synthetic local ack failure'));
    try {
      await drain();
    } finally {
      spy.mockRestore();
    }
    const job = await db.outboxEvent.findFirst({
      where: { notificationId: n.id },
    });
    expect(job.status).toBe('RETRY');
    expect(sent.size).toBe(1);
    now = job.availableAt.getTime();
    await drain();
    expect(sent.size).toBe(1);
    expect(sends).toBe(2);
    expect(
      (await db.notification.findUnique({ where: { id: n.id } })).emailState,
    ).toBe('ACCEPTED');
  });
  it('credential-bearing verification stays outside generic outbox while verified security events are durable', async () => {
    const email = randomUUID() + '@example.invalid',
      password = 'Synthetic password for notification test 123!';
    await call('post', 'auth/register', null, {
      email,
      password,
      displayName: 'Synthetic',
    }).expect(202);
    let message;
    for (let i = 0; i < 30; i++) {
      message = credentialMail.findLast(
        (m) => m.to === email && m.kind === 'VERIFY_EMAIL',
      );
      if (message) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(message?.token).toBeTruthy();
    await call('post', 'auth/verify-email', null, {
      token: message.token,
    }).expect(204);
    const user = await db.user.findUniqueOrThrow({
        where: { emailNormalized: email },
      }),
      notifications = await db.notification.findMany({
        where: { userId: user.id },
      });
    expect(
      notifications.some((n) => n.kind === 'CUSTOMER_EMAIL_VERIFIED'),
    ).toBe(true);
    const persisted = JSON.stringify(
      await db.outboxEvent.findMany({ select: { safePayload: true } }),
    );
    expect(persisted).not.toContain(message.token);
    expect(persisted).not.toContain(password);
    expect(JSON.stringify(notifications)).not.toContain(message.token);
  });
  it('seven-migration upgrade preserves prior read notification and processed event without email replay', async () => {
    const n = await db.notification.findUniqueOrThrow({
        where: { id: process.env.LEGACY_NOTIFICATION_ID },
      }),
      event = await db.outboxEvent.findUniqueOrThrow({
        where: { id: process.env.LEGACY_OUTBOX_ID },
      });
    expect(n.readAt).not.toBeNull();
    expect(n.eventId).toBeNull();
    expect(n.inAppState).toBe('AVAILABLE');
    expect(n.emailState).toBe('LEGACY');
    expect(event.status).toBe('COMPLETED');
    expect(event.processedAt).not.toBeNull();
    await drain();
    expect(
      await db.outboxEvent.count({ where: { notificationId: n.id } }),
    ).toBe(0);
  });
});
