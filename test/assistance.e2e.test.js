import { spawn } from 'node:child_process';
import {
  AssistanceClock,
  AssistanceService,
} from '../dist/modules/volunteering/assistance.service.js';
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
import { WorkspaceEvents } from '../dist/modules/workspaces/events.js';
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
suite('volunteering/assistance HTTP and PostgreSQL', () => {
  let app, db, http, tokens;
  let now;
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
  async function task(f, values = {}) {
    return (
      await call('post', f.path + '/tasks', f.creator, {
        title: 'Task',
        ...values,
      }).expect(201)
    ).body;
  }
  async function remove(f, u) {
    const m = await db.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: f.ws.id, userId: u.id } },
    });
    await call(
      'delete',
      `workspaces/${f.ws.id}/members/${m.id}`,
      f.owner,
      {},
    ).expect(204);
  }
  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: url,
      NODE_ENV: 'test',
      CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
    });
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AssistanceClock)
      .useValue({ now: () => (now ? new Date(now) : new Date()) })
      .overrideProvider(EmailDelivery)
      .useValue({ async send() {} })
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
    await db.authRateLimit.deleteMany();
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    await app?.close();
  });

  async function help(f) {
    const t = await task(f, { assigneeUserId: f.assignee.id });
    const path = `${f.path}/tasks/${t.id}/assistance`;
    const r = (
      await call('post', path, f.assignee, {
        version: t.version,
        helperUserId: f.other.id,
        requestMessage: 'private fixture text',
      }).expect(201)
    ).body;
    return { t, path, r };
  }
  async function accept(f, h) {
    h.r = (
      await call('post', h.path + '/' + h.r.id + '/accept', f.other, {
        version: h.r.version,
      }).expect(200)
    ).body;
    return h;
  }
  async function decide(f, h, action, actor = f.creator) {
    return call('post', h.path + '/' + h.r.id + '/' + action, actor, {
      version: h.r.version,
    });
  }
  it('claims atomically with one concurrent winner and no loser artifacts', async () => {
    const f = await setup(),
      t = await task(f);
    const path = `${f.path}/tasks/${t.id}/claim`;
    const rows = await Promise.all(
      [f.assignee, f.other].map((a) => call('post', path, a, { version: 1 })),
    );
    expect(rows.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = rows.find((r) => r.status === 200).body;
    expect(winner.assignmentSource).toBe('VOLUNTEERED');
    expect(winner.status).toBe('TODO');
    expect(
      await db.auditEvent.count({
        where: { entityId: t.id, action: 'TASK_VOLUNTEERED' },
      }),
    ).toBe(1);
    await call('post', path, f.owner, { version: winner.version }).expect(409);
  });
  it('previous assignments cannot be claimed after administrative unassignment or departure', async () => {
    const f = await setup();
    let t = await task(f, { assigneeUserId: f.assignee.id });
    t = (
      await call('patch', `${f.path}/tasks/${t.id}/assignment`, f.owner, {
        version: t.version,
        assigneeUserId: null,
      })
    ).body;
    await call('post', `${f.path}/tasks/${t.id}/claim`, f.other, {
      version: t.version,
    }).expect(409);
    const a = await task(f, { assigneeUserId: f.assignee.id });
    await remove(f, f.assignee);
    const old = await db.task.findUnique({ where: { id: a.id } });
    await call('post', `${f.path}/tasks/${a.id}/claim`, f.other, {
      version: old.version,
    }).expect(409);
    await expect(
      db.task.update({ where: { id: a.id }, data: { everAssigned: false } }),
    ).rejects.toThrow();
  });
  it('unassigned/non-assignee cannot request; eligible helper may own other tasks', async () => {
    const f = await setup(),
      t = await task(f);
    await call('post', `${f.path}/tasks/${t.id}/assistance`, f.other, {
      version: 1,
      helperUserId: f.assignee.id,
    }).expect(403);
    const own = await task(f, { assigneeUserId: f.other.id }),
      h = await help(f);
    await accept(f, h);
    expect(h.r.status).toBe('PENDING_APPROVAL');
    expect(
      Date.parse(h.r.autoApproveAt) - Date.parse(h.r.helperRespondedAt),
    ).toBe(86400000);
    expect(
      (await db.task.findUnique({ where: { id: own.id } })).assigneeUserId,
    ).toBe(f.other.id);
  });
  it('helper decline is final, emits events and never creates a collaborator', async () => {
    const f = await setup(),
      h = await help(f);
    const r = await decide(f, h, 'decline', f.other);
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('DECLINED');
    await app.get(AssistanceWorker).runBatch();
    expect(await db.taskCollaborator.count({ where: { taskId: h.t.id } })).toBe(
      0,
    );
    await decide(f, h, 'accept', f.other).then((r) =>
      expect(r.status).toBe(409),
    );
  });
  it('only intended helper accepts; reviewer permissions and manual approval are enforced', async () => {
    const f = await setup(),
      h = await help(f);
    await decide(f, h, 'accept', f.assignee).then((r) =>
      expect(r.status).toBe(403),
    );
    await accept(f, h);
    await decide(f, h, 'approve', f.assignee).then((r) =>
      expect(r.status).toBe(403),
    );
    const r = await decide(f, h, 'approve', f.creator);
    expect(r.status).toBe(200);
    expect(r.body.reviewedByUserId).toBe(f.creator.id);
    expect(
      await db.taskCollaborator.count({
        where: { taskId: h.t.id, userId: f.other.id, removedAt: null },
      }),
    ).toBe(1);
    await app.get(AssistanceWorker).runBatch();
    expect(
      await db.auditEvent.count({
        where: { entityId: h.r.id, action: 'ASSISTANCE_APPROVED' },
      }),
    ).toBe(1);
  });
  it('rejection stores reason privately, friendly wording and permanently blocks auto-approval', async () => {
    const f = await setup();
    now = Date.now() - 25 * 3600000;
    const h = await help(f);
    await accept(f, h);
    const result = await call(
      'post',
      h.path + '/' + h.r.id + '/reject',
      f.admin,
      { version: h.r.version, reason: 'private reason' },
    ).expect(200);
    expect(result.body.status).toBe('REJECTED');
    expect(JSON.stringify(result.body)).not.toContain('private reason');
    expect(
      (await db.taskAssistanceRequest.findUnique({ where: { id: h.r.id } }))
        .reviewReason,
    ).toBe('private reason');
    now = null;
    await app.get(AssistanceWorker).runBatch();
    expect(
      (await db.taskAssistanceRequest.findUnique({ where: { id: h.r.id } }))
        .status,
    ).toBe('REJECTED');
    expect(await db.taskCollaborator.count({ where: { taskId: h.t.id } })).toBe(
      0,
    );
    const notices = await db.notification.findMany({
      where: { kind: 'ASSISTANCE_REJECTED', workspaceId: f.ws.id },
    });
    expect(notices).toHaveLength(2);
    expect(
      notices.every(
        (n) => n.safePayload.message === 'Assistance request declined.',
      ),
    ).toBe(true);
    await expect(
      db.taskAssistanceRequest.update({
        where: { id: h.r.id },
        data: {
          status: 'AUTO_APPROVED',
          reviewedByUserId: null,
          reviewedAt: null,
        },
      }),
    ).rejects.toThrow();
  });
  it('persisted deadline survives worker restart and duplicate workers approve exactly once', async () => {
    const f = await setup();
    now = Date.now() - 25 * 3600000;
    const h = await help(f);
    await accept(f, h);
    now = null;
    await Promise.all([
      new AssistanceWorker(app.get(AssistanceService)).runBatch(),
      new AssistanceWorker(app.get(AssistanceService)).runBatch(),
    ]);
    await new AssistanceWorker(app.get(AssistanceService)).runBatch();
    const r = await db.taskAssistanceRequest.findUnique({
      where: { id: h.r.id },
    });
    expect(r.status).toBe('AUTO_APPROVED');
    expect(r.reviewedByUserId).toBeNull();
    expect(r.reviewedAt).toBeNull();
    const audit = await db.auditEvent.findFirst({
      where: { entityId: r.id, action: 'ASSISTANCE_AUTO_APPROVED' },
    });
    expect(audit.actorUserId).toBeNull();
    expect(audit.metadata.actorType).toBe('SYSTEM');
    expect(
      await db.auditEvent.count({
        where: { entityId: r.id, action: 'ASSISTANCE_AUTO_APPROVED' },
      }),
    ).toBe(1);
  });
  it('never approves before deadline and reminder is persisted once near hour twenty', async () => {
    const f = await setup(),
      start = Date.now() - 21 * 3600000;
    now = start;
    const h = await help(f);
    await accept(f, h);
    now = null;
    await app.get(AssistanceWorker).runBatch();
    await app.get(AssistanceWorker).runBatch();
    const r = await db.taskAssistanceRequest.findUnique({
      where: { id: h.r.id },
    });
    expect(r.status).toBe('PENDING_APPROVAL');
    expect(r.remindedAt).not.toBeNull();
    expect(
      await db.auditEvent.count({
        where: { entityId: r.id, action: 'ASSISTANCE_REVIEW_REMINDER' },
      }),
    ).toBe(1);
    const users = await db.notification.findMany({
      where: { workspaceId: f.ws.id, kind: 'ASSISTANCE_REVIEW_REQUESTED' },
    });
    expect(new Set(users.map((r) => r.userId))).toEqual(
      new Set([f.owner.id, f.admin.id, f.creator.id]),
    );
  });
  it('concurrent duplicate requests have one winner', async () => {
    const f = await setup(),
      t = await task(f, { assigneeUserId: f.assignee.id });
    const path = `${f.path}/tasks/${t.id}/assistance`;
    const responses = await Promise.all(
      [1, 2].map(() =>
        call('post', path, f.assignee, {
          version: 1,
          helperUserId: f.other.id,
        }),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
  });
  it('approval/rejection race has one final decision; no duplicate collaborator', async () => {
    const f = await setup(),
      h = await help(f);
    await accept(f, h);
    const results = await Promise.all([
      decide(f, h, 'approve', f.owner),
      decide(f, h, 'reject', f.admin),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const r = await db.taskAssistanceRequest.findUnique({
      where: { id: h.r.id },
    });
    expect(await db.taskCollaborator.count({ where: { taskId: h.t.id } })).toBe(
      r.status === 'APPROVED' ? 1 : 0,
    );
  });
  it('manual rejection racing due worker cannot be overwritten', async () => {
    const f = await setup();
    now = Date.now() - 25 * 3600000;
    const h = await help(f);
    await accept(f, h);
    now = null;
    const [r] = await Promise.all([
      decide(f, h, 'reject', f.owner),
      app.get(AssistanceWorker).runBatch(),
    ]);
    expect([200, 409]).toContain(r.status);
    const current = await db.taskAssistanceRequest.findUnique({
      where: { id: h.r.id },
    });
    if (r.status === 200) expect(current.status).toBe('REJECTED');
    else expect(current.status).toBe('AUTO_APPROVED');
  });
  it('requester/helper departure cancels pending, preserves assignment and prevents restore revival', async () => {
    const f = await setup(),
      h = await help(f);
    await accept(f, h);
    await remove(f, f.other);
    expect(
      (await db.taskAssistanceRequest.findUnique({ where: { id: h.r.id } }))
        .status,
    ).toBe('CANCELLED');
    await app.get(AssistanceWorker).runBatch();
    expect(
      (await db.task.findUnique({ where: { id: h.t.id } })).assigneeUserId,
    ).toBe(f.assignee.id);
  });
  it('lifecycle cancellation happens before freeze and restoration does not revive it', async () => {
    for (const kind of ['task', 'plan', 'workspace']) {
      const f = await setup(),
        h = await help(f);
      await accept(f, h);
      if (kind === 'task')
        await call('delete', `${f.path}/tasks/${h.t.id}`, f.creator, {
          version: 1,
        }).expect(200);
      if (kind === 'plan')
        await call('post', f.path + '/archive', f.creator, {
          version: 1,
        }).expect(200);
      if (kind === 'workspace')
        await call('post', `workspaces/${f.ws.id}/archive`, f.owner, {}).expect(
          200,
        );
      expect(
        (await db.taskAssistanceRequest.findUnique({ where: { id: h.r.id } }))
          .status,
      ).toBe('CANCELLED');
      await app.get(AssistanceWorker).runBatch();
      expect(
        await db.taskCollaborator.count({ where: { taskId: h.t.id } }),
      ).toBe(0);
    }
  });
  it('cross-workspace IDs, inactive members and management credentials are refused', async () => {
    const f = await setup(),
      g = await setup(),
      h = await help(f),
      t = await task(f);
    await call('get', h.path, g.owner).expect(404);
    await call(
      'get',
      `${g.path}/tasks/${h.t.id}/assistance/${h.r.id}`,
      g.owner,
    ).expect(404);
    await remove(f, f.other);
    await call('post', `${f.path}/tasks/${t.id}/claim`, f.other, {
      version: 1,
    }).expect(404);
    const staff = {
      token: await app
        .get(ManagementAccessTokens)
        .sign(randomUUID(), randomUUID()),
    };
    await call('get', h.path, staff).expect(401);
  });
  it('collaborator approval grants no edit, status or administrative permission', async () => {
    const f = await setup(),
      h = await help(f);
    await accept(f, h);
    await decide(f, h, 'approve', f.owner).then((r) =>
      expect(r.status).toBe(200),
    );
    const t = await db.task.findUnique({ where: { id: h.t.id } });
    await call('patch', `${f.path}/tasks/${t.id}`, f.other, {
      version: t.version,
      title: 'No',
    }).expect(403);
    await call('patch', `${f.path}/tasks/${t.id}/status`, f.other, {
      version: t.version,
      status: 'COMPLETED',
    }).expect(403);
    await call('delete', `${f.path}/tasks/${t.id}`, f.other, {
      version: t.version,
    }).expect(403);
  });
  it('approval audit failure rolls back collaborator, resolution and outbox and retries safely', async () => {
    const f = await setup(),
      h = await help(f);
    await accept(f, h);
    const count = await db.outboxEvent.count(),
      spy = vi
        .spyOn(app.get(WorkspaceEvents), 'record')
        .mockRejectedValue(new Error('synthetic failure'));
    try {
      await decide(f, h, 'approve', f.owner).then((r) =>
        expect(r.status).toBe(500),
      );
    } finally {
      spy.mockRestore();
    }
    expect(await db.taskCollaborator.count({ where: { taskId: h.t.id } })).toBe(
      0,
    );
    expect(
      (await db.taskAssistanceRequest.findUnique({ where: { id: h.r.id } }))
        .status,
    ).toBe('PENDING_APPROVAL');
    expect(await db.outboxEvent.count()).toBe(count);
    await decide(f, h, 'approve', f.owner).then((r) =>
      expect(r.status).toBe(200),
    );
  });
  it('status/list projection omits private text, security fields and foreign membership data', async () => {
    const f = await setup(),
      h = await help(f),
      list = await call('get', h.path + '?limit=1', f.other).expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.headers['cache-control']).toBe('no-store');
    expect(JSON.stringify(list.body)).not.toMatch(
      /private fixture text|passwordHash|emailNormalized|requestMessage/,
    );
    await call('get', h.path + '/' + h.r.id, f.creator).expect(200);
  });
  it('assignee reassign invalidates requests and user suspension is rechecked by worker', async () => {
    const f = await setup(),
      h = await help(f);
    await accept(f, h);
    await call('patch', `${f.path}/tasks/${h.t.id}/assignment`, f.owner, {
      version: 1,
      assigneeUserId: f.owner.id,
    }).expect(200);
    expect(
      (await db.taskAssistanceRequest.findUnique({ where: { id: h.r.id } }))
        .status,
    ).toBe('CANCELLED');
    const g = await setup();
    now = Date.now() - 25 * 3600000;
    const j = await help(g);
    await accept(g, j);
    now = null;
    await db.user.update({
      where: { id: g.other.id },
      data: { status: 'SUSPENDED' },
    });
    await app.get(AssistanceWorker).runBatch();
    expect(
      (await db.taskAssistanceRequest.findUnique({ where: { id: j.r.id } }))
        .status,
    ).toBe('CANCELLED');
  });
  it('due work survives an independent worker process start and stop', async () => {
    const f = await setup();
    now = Date.now() - 25 * 3600000;
    const h = await help(f);
    await accept(f, h);
    now = null;
    const child = spawn(process.execPath, ['dist/assistance-worker.js'], {
      env: { ...process.env, DATABASE_URL: url },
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
        status = (
          await db.taskAssistanceRequest.findUnique({ where: { id: h.r.id } })
        ).status;
        if (status === 'AUTO_APPROVED') break;
        if (exited) throw new Error('Worker process exited unexpectedly');
        await new Promise((r) => setTimeout(r, 100));
      }
      expect(status).toBe('AUTO_APPROVED');
    } finally {
      if (!exited) child.kill('SIGTERM');
      await ended;
    }
  }, 15000);
  it('worker audit failure leaves durable pending work for a subsequent retry', async () => {
    const f = await setup();
    now = Date.now() - 25 * 3600000;
    const h = await help(f);
    await accept(f, h);
    now = null;
    const spy = vi
      .spyOn(app.get(WorkspaceEvents), 'record')
      .mockRejectedValue(new Error('synthetic failure'));
    try {
      const result = await new AssistanceWorker(
        app.get(AssistanceService),
      ).runBatch();
      expect(result.failed).toBeGreaterThan(0);
    } finally {
      spy.mockRestore();
    }
    expect(
      (await db.taskAssistanceRequest.findUnique({ where: { id: h.r.id } }))
        .status,
    ).toBe('PENDING_APPROVAL');
    expect(await db.taskCollaborator.count({ where: { taskId: h.t.id } })).toBe(
      0,
    );
    await new AssistanceWorker(app.get(AssistanceService)).runBatch();
    expect(
      (await db.taskAssistanceRequest.findUnique({ where: { id: h.r.id } }))
        .status,
    ).toBe('AUTO_APPROVED');
  });
  it('requester departure cancels requests; explicit cancellation is permission checked', async () => {
    const f = await setup(),
      h = await help(f);
    await accept(f, h);
    await remove(f, f.assignee);
    expect(
      (await db.taskAssistanceRequest.findUnique({ where: { id: h.r.id } }))
        .status,
    ).toBe('CANCELLED');
    const g = await setup(),
      j = await help(g);
    await decide(g, j, 'cancel', g.other).then((r) =>
      expect(r.status).toBe(200),
    );
    expect(
      (await db.taskAssistanceRequest.findUnique({ where: { id: j.r.id } }))
        .status,
    ).toBe('CANCELLED');
    await app.get(AssistanceWorker).runBatch();
    expect(await db.taskCollaborator.count({ where: { taskId: j.t.id } })).toBe(
      0,
    );
  });
  it('deleted plans and tasks cannot accept assistance or gain collaborators after restoration', async () => {
    for (const kind of ['plan', 'task']) {
      const f = await setup(),
        h = await help(f);
      await accept(f, h);
      if (kind === 'plan') {
        const p = (
          await call('delete', f.path, f.creator, { version: 1 }).expect(200)
        ).body;
        await call('post', f.path + '/restore', f.creator, {
          version: p.version,
        }).expect(200);
      } else {
        const t = (
          await call('delete', `${f.path}/tasks/${h.t.id}`, f.creator, {
            version: 1,
          }).expect(200)
        ).body;
        await call('post', `${f.path}/tasks/${h.t.id}/restore`, f.creator, {
          version: t.version,
        }).expect(200);
      }
      await decide(f, h, 'approve', f.owner).then((r) =>
        expect(r.status).toBe(409),
      );
      await app.get(AssistanceWorker).runBatch();
      expect(
        await db.taskCollaborator.count({ where: { taskId: h.t.id } }),
      ).toBe(0);
    }
  });
  it('sixth migration preserves already archived assigned legacy task history', async () => {
    const t = await db.task.findUniqueOrThrow({
      where: { id: process.env.LEGACY_COMPLETED_TASK_ID },
    });
    const p = await db.plan.findUniqueOrThrow({ where: { id: t.planId } });
    expect(p.archivedAt).not.toBeNull();
    expect(t.status).toBe('COMPLETED');
    expect(t.assigneeUserId).not.toBeNull();
    expect(t.completedAt).not.toBeNull();
    expect(t.everAssigned).toBeNull();
    await expect(
      db.task.update({ where: { id: t.id }, data: { title: 'Frozen' } }),
    ).rejects.toThrow();
  });
  it('unknown legacy assignment history cannot be volunteered or cleared by fabricating evidence', async () => {
    const t = await db.task.findUniqueOrThrow({
      where: { id: process.env.LEGACY_UNASSIGNED_TASK_ID },
    });
    expect(t.everAssigned).toBeNull();
    const session = await db.session.create({
      data: {
        userId: t.createdById,
        refreshTokenHash: tokenHash(opaqueToken()),
        tokenFamilyId: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const owner = {
      id: t.createdById,
      token: await tokens.sign(t.createdById, session.id),
    };
    await call(
      'post',
      `workspaces/${t.workspaceId}/plans/${t.planId}/restore`,
      owner,
      { version: 1 },
    ).expect(200);
    await call(
      'post',
      `workspaces/${t.workspaceId}/plans/${t.planId}/tasks/${t.id}/claim`,
      owner,
      { version: 1 },
    ).expect(409);
    await expect(
      db.task.update({ where: { id: t.id }, data: { everAssigned: false } }),
    ).rejects.toThrow();
  });
});
