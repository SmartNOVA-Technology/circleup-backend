import { performance } from 'node:perf_hooks';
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
import { PlanTaskAccess } from '../dist/modules/plans/access.js';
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
suite('plans/tasks HTTP and PostgreSQL', () => {
  let app, db, http, tokens;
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
  async function status(f, t, s, who = f.assignee) {
    return (
      await call('patch', `${f.path}/tasks/${t.id}/status`, who, {
        version: t.version,
        status: s,
      }).expect(200)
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
    await db.authRateLimit.deleteMany();
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    await app?.close();
  });
  it('all members create/edit plans; projections, progress and pagination are scoped', async () => {
    const f = await setup();
    expect(f.plan.progress).toEqual({ total: 0, completed: 0, percent: 0 });
    const edited = await call('patch', f.path, f.other, {
      version: 1,
      title: 'Collaborative',
    }).expect(200);
    expect(edited.body.createdById).toBe(f.creator.id);
    const list = await call('get', f.base + '?limit=1', f.assignee).expect(200);
    expect(list.body.items[0].title).toBe('Collaborative');
    expect(list.headers['cache-control']).toBe('no-store');
    expect(JSON.stringify(list.body)).not.toMatch(
      /emailNormalized|passwordHash|givenName|private-key/,
    );
    await call('patch', f.path, f.other, {
      version: 2,
      title: 'X',
      createdById: f.other.id,
    }).expect(400);
    await call('patch', f.path, f.other, { version: 1, title: 'stale' }).expect(
      409,
    );
  });
  it('creator/OWNER/ADMIN alone archive/delete/restore; archived workspace is read-only', async () => {
    const f = await setup();
    await call('post', f.path + '/archive', f.other, { version: 1 }).expect(
      403,
    );
    await call('delete', f.path, f.other, { version: 1 }).expect(403);
    let p = (
      await call('post', f.path + '/archive', f.creator, { version: 1 }).expect(
        200,
      )
    ).body;
    await call('patch', f.path, f.owner, {
      version: p.version,
      title: 'No',
    }).expect(409);
    await call('get', f.path, f.other).expect(200);
    p = (
      await call('post', f.path + '/restore', f.admin, {
        version: p.version,
      }).expect(200)
    ).body;
    p = (
      await call('delete', f.path, f.owner, { version: p.version }).expect(200)
    ).body;
    await call('get', f.path, f.owner).expect(404);
    expect((await call('get', f.base, f.owner).expect(200)).body.items).toEqual(
      [],
    );
    await call('post', f.path + '/restore', f.creator, {
      version: p.version,
    }).expect(200);
    await call('post', `workspaces/${f.ws.id}/archive`, f.owner, {}).expect(
      200,
    );
    await call('post', f.base, f.creator, { title: 'No' }).expect(409);
    await call('get', f.path, f.other).expect(200);
  });
  it('cross-workspace/plan IDs cannot expose or mutate resources', async () => {
    const f = await setup(),
      g = await setup(),
      t = await task(f);
    await call('get', f.path, g.owner).expect(404);
    await call('get', `${g.path}/tasks/${t.id}`, g.owner).expect(404);
    await call('patch', `${g.path}/tasks/${t.id}/status`, g.owner, {
      version: 1,
      status: 'COMPLETED',
    }).expect(404);
    const p = (
      await call('post', f.base, f.owner, { title: 'Other' }).expect(201)
    ).body;
    await call('get', `${f.base}/${p.id}/tasks/${t.id}`, f.owner).expect(404);
    await call('post', f.path + '/tasks', f.creator, {
      title: 'No',
      assigneeUserId: g.owner.id,
    }).expect(409);
  });
  it('creator controls requirements; assignee/collaborators cannot edit them or each others status', async () => {
    const f = await setup();
    let t = await task(f, {
      assigneeUserId: f.assignee.id,
      collaboratorUserIds: [f.other.id],
    });
    await call('patch', `${f.path}/tasks/${t.id}`, f.assignee, {
      version: t.version,
      title: 'No',
    }).expect(403);
    await call('patch', `${f.path}/tasks/${t.id}/status`, f.creator, {
      version: t.version,
      status: 'IN_PROGRESS',
    }).expect(403);
    await call('patch', `${f.path}/tasks/${t.id}/status`, f.other, {
      version: t.version,
      status: 'COMPLETED',
    }).expect(403);
    t = (
      await call('patch', `${f.path}/tasks/${t.id}`, f.creator, {
        version: t.version,
        title: 'Yes',
      }).expect(200)
    ).body;
    await call('patch', `${f.path}/tasks/${t.id}`, f.admin, {
      version: t.version,
      description: 'Admin',
    }).expect(200);
  });
  it('initial creator self-assignment is allowed; reassignment and unassignment require admin', async () => {
    const f = await setup();
    let t = await task(f);
    expect(t.status).toBe('TODO');
    expect(t.completedAt).toBeNull();
    await call('patch', `${f.path}/tasks/${t.id}/assignment`, f.other, {
      version: 1,
      assigneeUserId: f.other.id,
    }).expect(403);
    t = (
      await call('patch', `${f.path}/tasks/${t.id}/assignment`, f.creator, {
        version: 1,
        assigneeUserId: f.creator.id,
      }).expect(200)
    ).body;
    expect(t.assignmentSource).toBe('SELF_ASSIGNED');
    await call('patch', `${f.path}/tasks/${t.id}/assignment`, f.creator, {
      version: t.version,
      assigneeUserId: f.assignee.id,
    }).expect(403);
    t = await status(f, t, 'COMPLETED', f.creator);
    t = (
      await call('patch', `${f.path}/tasks/${t.id}/assignment`, f.admin, {
        version: t.version,
        assigneeUserId: null,
      }).expect(200)
    ).body;
    expect(t.status).toBe('TODO');
    expect(t.completedAt).toBeNull();
    await call('patch', `${f.path}/tasks/${t.id}/assignment`, f.creator, {
      version: t.version,
      assigneeUserId: f.creator.id,
    }).expect(403);
    await call('patch', `${f.path}/tasks/${t.id}/assignment`, f.owner, {
      version: t.version,
      assigneeUserId: f.assignee.id,
    }).expect(200);
  });
  it('unassigned tasks remain TODO and client completion/status fields are rejected', async () => {
    const f = await setup(),
      t = await task(f);
    await call('patch', `${f.path}/tasks/${t.id}/status`, f.owner, {
      version: 1,
      status: 'IN_PROGRESS',
    }).expect(409);
    await call('patch', `${f.path}/tasks/${t.id}/status`, f.owner, {
      version: 1,
      status: 'COMPLETED',
    }).expect(409);
    await call('post', f.path + '/tasks', f.creator, {
      title: 'No',
      completedAt: new Date().toISOString(),
    }).expect(400);
    await call('post', f.path + '/tasks', f.creator, {
      title: 'No',
      status: 'COMPLETED',
    }).expect(400);
    await call('patch', `${f.path}/tasks/${t.id}/status`, f.owner, {
      status: 'TODO',
    }).expect(400);
  });
  for (const [from, to] of [
    ['TODO', 'IN_PROGRESS'],
    ['TODO', 'COMPLETED'],
    ['IN_PROGRESS', 'TODO'],
    ['IN_PROGRESS', 'COMPLETED'],
    ['COMPLETED', 'TODO'],
    ['COMPLETED', 'IN_PROGRESS'],
  ])
    it(`supports ${from} -> ${to} with real timestamp and audit`, async () => {
      const f = await setup();
      let t = await task(f, { assigneeUserId: f.assignee.id });
      if (from !== 'TODO') t = await status(f, t, from);
      const prior = t.completedAt;
      // Same authoritative clock and storage precision as guard_task_completion.
      // Quantize both bounds in PostgreSQL; no host-clock tolerance is involved.
      const [before] =
        await db.$queryRaw`SELECT clock_timestamp()::timestamptz(3) AS now`;
      t = await status(f, t, to);
      const [after] =
        await db.$queryRaw`SELECT clock_timestamp()::timestamptz(3) AS now`;
      expect(t.status).toBe(to);
      if (to === 'COMPLETED') {
        expect(Date.parse(t.completedAt)).toBeGreaterThanOrEqual(
          before.now.getTime(),
        );
        expect(Date.parse(t.completedAt)).toBeLessThanOrEqual(
          after.now.getTime(),
        );
      } else expect(t.completedAt).toBeNull();
      const event = await db.auditEvent.findFirst({
        where: {
          entityId: t.id,
          action: 'TASK_STATUS_CHANGED',
          fromStatus: from,
          toStatus: to,
        },
        orderBy: { occurredAt: 'desc' },
      });
      expect(event.actorUserId).toBe(f.assignee.id);
      expect(event.metadata.previousCompletedAt).toBe(prior);
      expect(event.occurredAt).toBeInstanceOf(Date);
    });
  it('no-change requests preserve version, timestamps and audit count; recompletion records a new time', async () => {
    const f = await setup();
    let t = await task(f, { assigneeUserId: f.assignee.id });
    t = await status(f, t, 'COMPLETED');
    const count = await db.auditEvent.count({ where: { entityId: t.id } }),
      original = t;
    t = await status(f, t, 'COMPLETED');
    expect(t).toEqual(original);
    expect(await db.auditEvent.count({ where: { entityId: t.id } })).toBe(
      count,
    );
    t = (
      await call('patch', `${f.path}/tasks/${t.id}`, f.creator, {
        version: t.version,
        title: t.title,
      }).expect(200)
    ).body;
    expect(t).toEqual(original);
    t = await status(f, t, 'TODO');
    t = await status(f, t, 'COMPLETED');
    expect(Date.parse(t.completedAt)).toBeGreaterThan(
      Date.parse(original.completedAt),
    );
    await expect(
      db.task.update({
        where: { id: t.id },
        data: { completedAt: new Date(0) },
      }),
    ).rejects.toThrow();
  });
  it('progress excludes deleted tasks, includes completed history, and updates on reopening', async () => {
    const f = await setup();
    let a = await task(f, { assigneeUserId: f.assignee.id });
    const b = await task(f),
      c = await task(f);
    a = await status(f, a, 'COMPLETED');
    let result = (await call('get', f.path + '/progress', f.other).expect(200))
      .body;
    expect(result).toEqual({ total: 3, completed: 1, percent: (1 / 3) * 100 });
    await call('delete', `${f.path}/tasks/${b.id}`, f.creator, {
      version: 1,
    }).expect(200);
    result = (await call('get', f.path + '/progress', f.other).expect(200))
      .body;
    expect(result).toEqual({ total: 2, completed: 1, percent: 50 });
    await remove(f, f.assignee);
    expect(
      (await call('get', f.path + '/progress', f.other)).body.completed,
    ).toBe(1);
    a = (await call('get', `${f.path}/tasks/${a.id}`, f.owner)).body;
    expect(a.status).toBe('COMPLETED');
    expect(a.assigneeUserId).toBe(f.assignee.id);
    expect(a.completedAt).not.toBeNull();
    await call('patch', `${f.path}/tasks/${a.id}/status`, f.owner, {
      version: a.version,
      status: 'TODO',
    }).expect(409);
    a = (
      await call('patch', `${f.path}/tasks/${a.id}/assignment`, f.owner, {
        version: a.version,
        assigneeUserId: f.owner.id,
      })
    ).body;
    await status(f, a, 'TODO', f.owner);
    expect(
      (await call('get', f.path + '/progress', f.other)).body.completed,
    ).toBe(0);
    expect(c.status).toBe('TODO');
  });
  it('soft delete/restore hides tasks and preserves completion timestamp and creator', async () => {
    const f = await setup();
    let t = await task(f, { assigneeUserId: f.assignee.id });
    t = await status(f, t, 'COMPLETED');
    const time = t.completedAt;
    await call('delete', `${f.path}/tasks/${t.id}`, f.other, {
      version: t.version,
    }).expect(403);
    t = (
      await call('delete', `${f.path}/tasks/${t.id}`, f.creator, {
        version: t.version,
      }).expect(200)
    ).body;
    await call('get', `${f.path}/tasks/${t.id}`, f.owner).expect(404);
    expect((await call('get', f.path + '/tasks', f.owner)).body.items).toEqual(
      [],
    );
    await call('patch', `${f.path}/tasks/${t.id}/status`, f.assignee, {
      version: t.version,
      status: 'TODO',
    }).expect(404);
    await remove(f, f.assignee);
    t = (
      await call('post', `${f.path}/tasks/${t.id}/restore`, f.creator, {
        version: t.version,
      }).expect(200)
    ).body;
    expect(t.completedAt).toBe(time);
    expect(t.assigneeUserId).toBe(f.assignee.id);
    expect(t.createdById).toBe(f.creator.id);
  });
  it('restoring a plan reconciles unfinished assignees/collaborators but preserves completed and deleted history', async () => {
    const f = await setup();
    let a = await task(f, {
        assigneeUserId: f.assignee.id,
        collaboratorUserIds: [f.assignee.id],
      }),
      b = await task(f, { assigneeUserId: f.assignee.id }),
      d = await task(f, { assigneeUserId: f.assignee.id });
    a = await status(f, a, 'IN_PROGRESS');
    b = await status(f, b, 'COMPLETED');
    d = (
      await call('delete', `${f.path}/tasks/${d.id}`, f.creator, {
        version: d.version,
      })
    ).body;
    const frozen = await db.task.findUnique({ where: { id: d.id } });
    let p = (
      await call('post', f.path + '/archive', f.creator, { version: 1 }).expect(
        200,
      )
    ).body;
    await remove(f, f.assignee);
    await call('post', `${f.path}/tasks/${d.id}/restore`, f.owner, {
      version: d.version,
    }).expect(409);
    p = (
      await call('post', f.path + '/restore', f.creator, {
        version: p.version,
      }).expect(200)
    ).body;
    a = (await call('get', `${f.path}/tasks/${a.id}`, f.other)).body;
    expect(a.assigneeUserId).toBeNull();
    expect(a.status).toBe('TODO');
    expect(a.collaboratorUserIds).toEqual([]);
    const historical = (await call('get', `${f.path}/tasks/${b.id}`, f.other))
      .body;
    expect(historical.completedAt).toBe(b.completedAt);
    expect(historical.assigneeUserId).toBe(f.assignee.id);
    expect(await db.task.findUnique({ where: { id: d.id } })).toEqual(frozen);
    expect(p.archivedAt).toBeNull();
  });
  it('restoring deleted unfinished tasks reconciles departed assignments and collaborators atomically', async () => {
    const f = await setup();
    let t = await task(f, {
      assigneeUserId: f.assignee.id,
      collaboratorUserIds: [f.assignee.id],
    });
    t = await status(f, t, 'IN_PROGRESS');
    t = (
      await call('delete', `${f.path}/tasks/${t.id}`, f.creator, {
        version: t.version,
      })
    ).body;
    await remove(f, f.assignee);
    t = (
      await call('post', `${f.path}/tasks/${t.id}/restore`, f.creator, {
        version: t.version,
      }).expect(200)
    ).body;
    expect(t.status).toBe('TODO');
    expect(t.assigneeUserId).toBeNull();
    expect(t.collaboratorUserIds).toEqual([]);
    const audit = await db.auditEvent.findFirst({
      where: { entityId: t.id, action: 'TASK_UNASSIGNED_ON_RESTORE' },
    });
    expect(audit.fromStatus).toBe('IN_PROGRESS');
    expect(audit.toStatus).toBe('TODO');
  });
  it('archived plans block all task mutations and retain read/progress access', async () => {
    const f = await setup(),
      t = await task(f);
    await call('post', f.path + '/archive', f.creator, { version: 1 }).expect(
      200,
    );
    await call('post', f.path + '/tasks', f.owner, { title: 'No' }).expect(409);
    for (const [method, path, body] of [
      ['patch', '', { version: 1, title: 'No' }],
      ['patch', '/assignment', { version: 1, assigneeUserId: f.owner.id }],
      ['patch', '/status', { version: 1, status: 'TODO' }],
      ['patch', '/collaborators', { version: 1, userIds: [] }],
      ['delete', '', { version: 1 }],
      ['post', '/restore', { version: 1 }],
    ])
      await call(
        method,
        `${f.path}/tasks/${t.id}${path}`,
        f.owner,
        body,
      ).expect(409);
    await call('get', f.path + '/progress', f.other).expect(200);
    await call('get', `${f.path}/tasks/${t.id}`, f.other).expect(200);
    await expect(
      db.task.update({ where: { id: t.id }, data: { title: 'blocked' } }),
    ).rejects.toThrow();
  });
  it('creator/admin directly manage optional collaborators without granting assignee rights', async () => {
    const f = await setup();
    let t = await task(f);
    await call('patch', `${f.path}/tasks/${t.id}/collaborators`, f.other, {
      version: 1,
      userIds: [f.other.id],
    }).expect(403);
    t = (
      await call('patch', `${f.path}/tasks/${t.id}/collaborators`, f.creator, {
        version: 1,
        userIds: [f.other.id],
      }).expect(200)
    ).body;
    expect(t.collaboratorUserIds).toEqual([f.other.id]);
    const count = await db.auditEvent.count({ where: { entityId: t.id } });
    const same = (
      await call('patch', `${f.path}/tasks/${t.id}/collaborators`, f.admin, {
        version: t.version,
        userIds: [f.other.id],
      }).expect(200)
    ).body;
    expect(same.version).toBe(t.version);
    expect(await db.auditEvent.count({ where: { entityId: t.id } })).toBe(
      count,
    );
    t = (
      await call('patch', `${f.path}/tasks/${t.id}/collaborators`, f.admin, {
        version: t.version,
        userIds: [],
      }).expect(200)
    ).body;
    expect(
      (
        await db.taskCollaborator.findUnique({
          where: { taskId_userId: { taskId: t.id, userId: f.other.id } },
        })
      ).removedAt,
    ).not.toBeNull();
  });
  it('concurrent task and plan edits have one winner and return a stale-version conflict', async () => {
    const f = await setup(),
      t = await task(f);
    let results = await Promise.all(
      ['A', 'B'].map((title) =>
        call('patch', `${f.path}/tasks/${t.id}`, f.creator, {
          version: 1,
          title,
        }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    results = await Promise.all(
      [f.creator, f.other].map((actor, i) =>
        call('patch', f.path, actor, { version: 1, title: 'Plan ' + i }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await db.auditEvent.count({
        where: { entityId: t.id, action: 'TASK_UPDATED' },
      }),
    ).toBe(1);
  });
  it('audit failure rolls back status, timestamp, outbox and plan restoration reconciliation', async () => {
    const f = await setup();
    let t = await task(f, { assigneeUserId: f.assignee.id });
    const count = await db.outboxEvent.count();
    const spy = vi
      .spyOn(app.get(WorkspaceEvents), 'record')
      .mockRejectedValue(new Error('synthetic failure'));
    try {
      await call('patch', `${f.path}/tasks/${t.id}/status`, f.assignee, {
        version: 1,
        status: 'COMPLETED',
      }).expect(500);
    } finally {
      spy.mockRestore();
    }
    expect(
      (await db.task.findUnique({ where: { id: t.id } })).completedAt,
    ).toBeNull();
    expect(await db.outboxEvent.count()).toBe(count);
    t = await status(f, t, 'IN_PROGRESS');
    const p = (
      await call('post', f.path + '/archive', f.creator, { version: 1 })
    ).body;
    await remove(f, f.assignee);
    const fail = vi
      .spyOn(app.get(WorkspaceEvents), 'record')
      .mockRejectedValue(new Error('synthetic failure'));
    try {
      await call('post', f.path + '/restore', f.creator, {
        version: p.version,
      }).expect(500);
    } finally {
      fail.mockRestore();
    }
    expect(
      (await db.plan.findUnique({ where: { id: p.id } })).archivedAt,
    ).not.toBeNull();
    expect(
      (await db.task.findUnique({ where: { id: t.id } })).assigneeUserId,
    ).toBe(f.assignee.id);
  });
  it('departure racing task update/status preserves completed evidence or cleans unfinished work', async () => {
    const f = await setup(),
      t = await task(f, { assigneeUserId: f.assignee.id });
    const m = await db.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId: f.ws.id, userId: f.assignee.id },
      },
    });
    const result = await Promise.all([
      call('patch', `${f.path}/tasks/${t.id}/status`, f.assignee, {
        version: 1,
        status: 'COMPLETED',
      }),
      call('delete', `workspaces/${f.ws.id}/members/${m.id}`, f.owner, {}),
    ]);
    expect(result[1].status).toBe(204);
    expect([200, 404]).toContain(result[0].status);
    const actual = await db.task.findUnique({ where: { id: t.id } });
    if (actual.status === 'COMPLETED') {
      expect(actual.assigneeUserId).toBe(f.assignee.id);
      expect(actual.completedAt).not.toBeNull();
    } else {
      expect(actual.status).toBe('TODO');
      expect(actual.assigneeUserId).toBeNull();
    }
    await call('get', f.path, f.assignee).expect(404);
  });
  it('management credentials and revoked/unverified customer contexts cannot authorize plans', async () => {
    const f = await setup(),
      staff = {
        token: await app
          .get(ManagementAccessTokens)
          .sign(randomUUID(), randomUUID()),
      };
    await call('get', f.path, staff).expect(401);
    await call('get', f.path, null).expect(401);
    await db.session.updateMany({
      where: { userId: f.owner.id },
      data: { revokedAt: new Date() },
    });
    await call('get', f.path, f.owner).expect(401);
    await db.user.update({
      where: { id: f.other.id },
      data: { emailVerifiedAt: null, status: 'PENDING_VERIFICATION' },
    });
    await call('get', f.path, f.other).expect(401);
  });
  it('retry boundary retries only eligible aborted transactions with bounded attempts', async () => {
    const started = performance.now();
    let fixtureReady, recovered;
    const f = await setup(),
      access = app.get(PlanTaskAccess),
      original = db.$transaction.bind(db),
      spy = vi.spyOn(db, '$transaction');
    fixtureReady = performance.now();
    // Target PlanTaskAccess's bounded transaction, not the preceding authentication read.
    // Compatibility reads may add their own transaction without changing retry ownership.
    let retryAttempts = 0;
    spy.mockImplementation((fn, options) => {
      if (options?.maxWait === 5000 && options?.timeout === 15000) {
        retryAttempts++;
        if (retryAttempts === 1)
          return Promise.reject(
            Object.assign(new Error('synthetic aborted transaction'), {
              code: 'P2034',
            }),
          );
      }
      return original(fn, options);
    });
    try {
      await call('post', f.base, f.creator, { title: 'Retried' }).expect(201);
      expect(retryAttempts).toBe(2);
      recovered = performance.now();
    } finally {
      spy.mockRestore();
    }
    const exhausted = vi.spyOn(db, '$transaction').mockRejectedValue(
      Object.assign(new Error('synthetic aborted transaction'), {
        code: 'P2034',
      }),
    );
    try {
      await expect(
        access.run(
          {
            userId: f.creator.id,
            sessionId: randomUUID(),
            familyId: randomUUID(),
          },
          f.ws.id,
          true,
          async () => null,
        ),
      ).rejects.toMatchObject({ status: 409 });
      expect(exhausted).toHaveBeenCalledTimes(3);
    } finally {
      exhausted.mockRestore();
      const done = performance.now();
      process.stdout.write(
        JSON.stringify({
          diagnostic: 'retry-boundary-monotonic-ms',
          fixture: fixtureReady - started,
          recoveredRequest: recovered - fixtureReady,
          exhaustion: done - recovered,
          total: done - started,
        }) + '\n',
      );
    }
  });
  it('fifth migration preserves legacy completed rows without fabricating timestamps', async () => {
    const id = process.env.LEGACY_COMPLETED_TASK_ID;
    expect(id).toBeTruthy();
    const old = await db.task.findUniqueOrThrow({ where: { id } });
    expect(old.status).toBe('COMPLETED');
    expect(old.completedAt).toBeNull();
    await db.task.update({
      where: { id },
      data: { title: 'Legacy metadata edit' },
    });
    expect(
      (await db.task.findUniqueOrThrow({ where: { id } })).completedAt,
    ).toBeNull();
    await db.task.update({ where: { id }, data: { status: 'TODO' } });
    const t = await db.task.update({
      where: { id },
      data: { status: 'COMPLETED' },
    });
    expect(t.completedAt).toBeInstanceOf(Date);
  });
  it('real PostgreSQL serialization errors abort and retry without leaking outbox writes', async () => {
    const f = await setup(),
      access = app.get(PlanTaskAccess);
    const session = await db.session.findFirst({
      where: { userId: f.creator.id },
    });
    const count = await db.outboxEvent.count();
    let attempts = 0;
    await expect(
      access.run(
        {
          userId: f.creator.id,
          sessionId: session.id,
          familyId: session.tokenFamilyId,
        },
        f.ws.id,
        true,
        async (tx) => {
          attempts++;
          await tx.outboxEvent.create({
            data: { kind: 'SYNTHETIC_RETRY', safePayload: {} },
          });
          await tx.$executeRawUnsafe(
            "DO $$ BEGIN RAISE EXCEPTION 'synthetic serialization failure' USING ERRCODE='40001'; END $$",
          );
        },
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(attempts).toBe(3);
    expect(await db.outboxEvent.count()).toBe(count);
  });
  it('deleted plan restoration reconciles TODO history and leaves other workspaces untouched', async () => {
    const f = await setup(),
      g = await setup();
    const t = await task(f, {
        assigneeUserId: f.assignee.id,
        collaboratorUserIds: [f.assignee.id],
      }),
      other = await task(g, { assigneeUserId: g.assignee.id });
    const p = (
      await call('delete', f.path, f.creator, { version: 1 }).expect(200)
    ).body;
    await remove(f, f.assignee);
    await call('post', f.path + '/restore', f.creator, {
      version: p.version,
    }).expect(200);
    const restored = (
      await call('get', `${f.path}/tasks/${t.id}`, f.owner).expect(200)
    ).body;
    expect(restored.assigneeUserId).toBeNull();
    expect(restored.status).toBe('TODO');
    expect(restored.collaboratorUserIds).toEqual([]);
    expect(
      (await call('get', `${g.path}/tasks/${other.id}`, g.owner)).body,
    ).toEqual(other);
  });
  it('task listing pages, empty plans and invalid DTOs use the established contract', async () => {
    const f = await setup();
    await task(f);
    await task(f);
    const first = (
      await call('get', f.path + '/tasks?limit=1', f.other).expect(200)
    ).body;
    expect(first.items).toHaveLength(1);
    expect(first.nextCursor).toBeTruthy();
    const second = (
      await call(
        'get',
        f.path + '/tasks?limit=1&cursor=' + first.nextCursor,
        f.other,
      ).expect(200)
    ).body;
    expect(second.items).toHaveLength(1);
    expect(second.items[0].id).not.toBe(first.items[0].id);
    expect(second.nextCursor).toBeNull();
    await call('post', f.base, f.other, {
      title: 'bad',
      dueAt: '2030-01-01',
    }).expect(400);
    await call('patch', f.path, f.other, { version: 1 }).expect(400);
    await call('post', f.path + '/tasks', f.other, {
      title: 'bad',
      collaboratorUserIds: [f.other.id, f.other.id],
    }).expect(400);
    const p = (
      await call('post', f.base, f.other, { title: 'Empty' }).expect(201)
    ).body;
    expect(
      (await call('get', `${f.base}/${p.id}/progress`, f.other)).body,
    ).toEqual({ total: 0, completed: 0, percent: 0 });
  });
});
