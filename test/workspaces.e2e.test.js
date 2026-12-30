import 'reflect-metadata';
import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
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
import request from 'supertest';
const url = process.env.TEST_DATABASE_URL;
const suite =
  url && new URL(url).pathname.startsWith('/circleup_test_be002_')
    ? describe
    : describe.skip;
suite('workspace HTTP + actual PostgreSQL', () => {
  let app, db, http, tokens, managementTokens;
  const mail = [];
  const email = () => `${randomUUID()}@example.invalid`;
  function call(method, path, actor, body) {
    const r = request(http)[method]('/api/v1/' + path);
    if (actor) r.set('authorization', 'Bearer ' + actor.accessToken);
    return body === undefined ? r : r.send(body);
  }
  async function actor() {
    const user = await db.user.create({
      data: {
        emailNormalized: email(),
        passwordHash: 'synthetic-fixture-only',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        profile: {
          create: {
            displayName: 'Synthetic display',
            givenName: 'Private legal',
            avatarObjectKey: 'private-storage-key',
          },
        },
      },
    });
    const session = await db.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: tokenHash(opaqueToken()),
        tokenFamilyId: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    return {
      id: user.id,
      email: user.emailNormalized,
      accessToken: await tokens.sign(user.id, session.id),
    };
  }
  async function workspace(owner, kind = 'GROUP') {
    return (
      await call('post', 'workspaces', owner, {
        kind,
        name: 'Synthetic shared',
        description: 'Synthetic private description',
      }).expect(201)
    ).body;
  }
  async function member(ws, user, role = 'MEMBER') {
    return db.workspaceMember.create({
      data: { workspaceId: ws.id, userId: user.id, role },
    });
  }
  async function sent(to) {
    for (let i = 0; i < 40; i++) {
      const m = mail.findLast(
        (m) => m.to === to && m.kind === 'WORKSPACE_INVITATION',
      );
      if (m) return m;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error('Expected injected workspace email');
  }
  async function invite(ws, owner, recipient) {
    const result = await call(
      'post',
      `workspaces/${ws.id}/invitations`,
      owner,
      {
        email: recipient.email,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      },
    ).expect(201);
    return { id: result.body.id, token: (await sent(recipient.email)).token };
  }
  async function plan(ws, owner, values = {}) {
    return db.plan.create({
      data: {
        workspaceId: ws.id,
        createdById: owner.id,
        title: 'Synthetic plan',
        ...values,
      },
    });
  }
  async function task(ws, p, owner, values = {}) {
    return db.task.create({
      data: {
        workspaceId: ws.id,
        planId: p.id,
        createdById: owner.id,
        title: 'Synthetic task',
        ...values,
      },
    });
  }
  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: url,
      NODE_ENV: 'test',
      CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
    });
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailDelivery)
      .useValue({
        async send(message) {
          mail.push(message);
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
    managementTokens = app.get(ManagementAccessTokens);
  });
  beforeEach(async () => {
    await db.authRateLimit.deleteMany();
  });
  afterAll(async () => {
    await app?.close();
  });
  it('creates GROUP/BUSINESS atomically with one OWNER and lists only own active memberships', async () => {
    const owner = await actor(),
      other = await actor(),
      first = await workspace(owner),
      second = await workspace(owner, 'BUSINESS');
    await workspace(other);
    const rows = await db.workspaceMember.findMany({
      where: { workspaceId: first.id },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ role: 'OWNER', userId: owner.id });
    const page1 = (await call('get', 'workspaces?limit=1', owner).expect(200))
      .body;
    expect(page1.items).toHaveLength(1);
    expect(page1.nextCursor).toBeTruthy();
    const page2 = (
      await call(
        'get',
        'workspaces?limit=1&cursor=' + page1.nextCursor,
        owner,
      ).expect(200)
    ).body;
    expect(new Set([...page1.items, ...page2.items].map((w) => w.id))).toEqual(
      new Set([first.id, second.id]),
    );
    expect(page2.nextCursor).toBeNull();
    await call('post', 'workspaces', owner, {
      kind: 'GROUP',
      name: 'Synthetic',
      ownerUserId: other.id,
    }).expect(400);
    await call('get', 'workspaces?limit=101', owner).expect(400);
  });
  it('provisions exactly one private PERSONAL at activation and rejects added members, invitations and lifecycle/transfer APIs', async () => {
    const pending = await db.user.create({
        data: {
          emailNormalized: email(),
          passwordHash: 'synthetic',
          profile: { create: { displayName: 'Synthetic' } },
        },
      }),
      raw = opaqueToken();
    await db.authToken.create({
      data: {
        userId: pending.id,
        purpose: 'VERIFY_EMAIL',
        tokenHash: tokenHash(raw),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    await request(http)
      .post('/api/v1/auth/verify-email')
      .send({ token: raw })
      .expect(204);
    await request(http)
      .post('/api/v1/auth/verify-email')
      .send({ token: raw })
      .expect(204);
    const personal = await db.workspace.findMany({
      where: { ownerUserId: pending.id, kind: 'PERSONAL' },
    });
    expect(personal).toHaveLength(1);
    const s = await db.session.create({
      data: {
        userId: pending.id,
        refreshTokenHash: tokenHash(opaqueToken()),
        tokenFamilyId: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const owner = {
        id: pending.id,
        accessToken: await tokens.sign(pending.id, s.id),
      },
      other = await actor(),
      ws = personal[0];
    await expect(member(ws, other)).rejects.toThrow();
    await call('post', 'workspaces', owner, {
      kind: 'PERSONAL',
      name: 'Extra',
    }).expect(400);
    await call('post', `workspaces/${ws.id}/invitations`, owner, {
      email: other.email,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    }).expect(403);
    await call('post', `workspaces/${ws.id}/archive`, owner, {}).expect(403);
    await call('post', `workspaces/${ws.id}/ownership-transfers`, owner, {
      toUserId: other.id,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    }).expect(403);
    await call('get', `workspaces/${ws.id}`, other).expect(404);
  });
  it('enforces scoped OWNER/ADMIN/MEMBER roles and prevents direct OWNER assignment', async () => {
    const owner = await actor(),
      admin = await actor(),
      ordinary = await actor(),
      otherAdmin = await actor(),
      ws = await workspace(owner);
    const adminMember = await member(ws, admin, 'ADMIN'),
      ordinaryMember = await member(ws, ordinary),
      peer = await member(ws, otherAdmin, 'ADMIN');
    await call('patch', `workspaces/${ws.id}`, admin, {
      name: 'Admin allowed',
    }).expect(200);
    await call('patch', `workspaces/${ws.id}`, ordinary, {
      name: 'Forbidden',
    }).expect(403);
    await call(
      'patch',
      `workspaces/${ws.id}/members/${ordinaryMember.id}`,
      admin,
      { role: 'ADMIN' },
    ).expect(403);
    await call(
      'patch',
      `workspaces/${ws.id}/members/${ordinaryMember.id}`,
      owner,
      { role: 'OWNER' },
    ).expect(400);
    await call(
      'patch',
      `workspaces/${ws.id}/members/${ordinaryMember.id}`,
      owner,
      { role: 'ADMIN' },
    ).expect(200);
    await call(
      'patch',
      `workspaces/${ws.id}/members/${ordinaryMember.id}`,
      owner,
      { role: 'MEMBER' },
    ).expect(200);
    await call(
      'delete',
      `workspaces/${ws.id}/members/${peer.id}`,
      admin,
      {},
    ).expect(403);
    await call(
      'delete',
      `workspaces/${ws.id}/members/${adminMember.id}`,
      ordinary,
      {},
    ).expect(403);
    await call(
      'delete',
      `workspaces/${ws.id}/members/${ordinaryMember.id}`,
      admin,
      {},
    ).expect(204);
    await call('get', `workspaces/${ws.id}`, ordinary).expect(404);
  });
  it('rejects cross-workspace IDs and returns only permitted member/profile metadata', async () => {
    const a = await actor(),
      b = await actor(),
      ws = await workspace(a),
      other = await workspace(b),
      m = await member(other, a);
    await call('get', `workspaces/${ws.id}`, b).expect(404);
    await call('patch', `workspaces/${ws.id}/members/${m.id}`, a, {
      role: 'ADMIN',
    }).expect(404);
    const response = await call('get', `workspaces/${ws.id}/members`, a).expect(
      200,
    );
    expect(Object.keys(response.body.items[0]).sort()).toEqual(
      ['id', 'userId', 'role', 'displayName', 'joinedAt'].sort(),
    );
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.text).not.toContain(a.email);
    expect(response.text).not.toContain('Private legal');
    expect(response.text).not.toContain('private-storage-key');
    await call('post', `workspaces/${ws.id}/leave`, a, {}).expect(409);
    await call('patch', `workspaces/${ws.id}`, a, {
      kind: 'BUSINESS',
      role: 'OWNER',
    }).expect(400);
  });
  it('binds invitations to verified matching email and scope, stores only hashes, and consumes once', async () => {
    const owner = await actor(),
      recipient = await actor(),
      wrong = await actor(),
      ws = await workspace(owner),
      invitation = await invite(ws, owner, recipient);
    const stored = await db.workspaceInvitation.findUnique({
      where: { id: invitation.id },
    });
    expect(stored.tokenHash).toBe(tokenHash(invitation.token));
    await call('post', 'workspaces/invitations/inspect', wrong, {
      token: invitation.token,
    }).expect(404);
    const preview = await call(
      'post',
      'workspaces/invitations/inspect',
      recipient,
      { token: invitation.token },
    ).expect(200);
    expect(Object.keys(preview.body).sort()).toEqual(
      [
        'id',
        'workspaceId',
        'workspaceName',
        'kind',
        'expiresAt',
        'historyPolicy',
        'historyPolicyVersion',
        'historyScope',
      ].sort(),
    );
    await call('post', 'workspaces/invitations/accept', recipient, {
      token: invitation.token,
      userId: wrong.id,
      role: 'OWNER',
    }).expect(400);
    const accepted = await call(
      'post',
      'workspaces/invitations/accept',
      recipient,
      { token: invitation.token },
    ).expect(200);
    expect(accepted.body.myRole).toBe('MEMBER');
    await call('get', `workspaces/${ws.id}`, recipient).expect(200);
    await call('post', 'workspaces/invitations/accept', recipient, {
      token: invitation.token,
    }).expect(404);
    const other = await workspace(wrong);
    await call('get', `workspaces/${other.id}`, recipient).expect(404);
  });
  it('limits invitation administration to OWNER/ADMIN and denies expired/revoked links', async () => {
    const owner = await actor(),
      admin = await actor(),
      ordinary = await actor(),
      recipient = await actor(),
      ws = await workspace(owner);
    await member(ws, admin, 'ADMIN');
    await member(ws, ordinary);
    await call('post', `workspaces/${ws.id}/invitations`, ordinary, {
      email: recipient.email,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    }).expect(403);
    const invitation = await invite(ws, admin, recipient);
    await call('get', `workspaces/${ws.id}/invitations`, ordinary).expect(403);
    await call(
      'delete',
      `workspaces/${ws.id}/invitations/${invitation.id}`,
      owner,
      {},
    ).expect(204);
    await call('post', 'workspaces/invitations/accept', recipient, {
      token: invitation.token,
    }).expect(404);
    const raw = opaqueToken();
    await db.workspaceInvitation.create({
      data: {
        workspaceId: ws.id,
        inviteeEmailNormalized: recipient.email,
        issuedByUserId: owner.id,
        tokenHash: tokenHash(raw),
        createdAt: new Date(Date.now() - 7200000),
        expiresAt: new Date(Date.now() - 3600000),
      },
    });
    await call('post', 'workspaces/invitations/inspect', recipient, {
      token: raw,
    }).expect(404);
    await call('post', 'workspaces/invitations/accept', recipient, {
      token: raw,
    }).expect(404);
    await invite(ws, owner, recipient);
  });
  it('serializes concurrent acceptance and reactivates one historical member without restoring ADMIN privileges', async () => {
    const owner = await actor(),
      recipient = await actor(),
      ws = await workspace(owner);
    const old = await member(ws, recipient, 'ADMIN');
    await call('post', `workspaces/${ws.id}/leave`, recipient, {}).expect(204);
    const invitation = await invite(ws, owner, recipient);
    await call('post', 'workspaces/invitations/inspect', recipient, {
      token: invitation.token,
    }).expect(200);
    const responses = await Promise.all([
      call('post', 'workspaces/invitations/accept', recipient, {
        token: invitation.token,
      }),
      call('post', 'workspaces/invitations/accept', recipient, {
        token: invitation.token,
      }),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 404]);
    const m = await db.workspaceMember.findUnique({ where: { id: old.id } });
    expect(m).toMatchObject({
      status: 'ACTIVE',
      role: 'MEMBER',
      removedAt: null,
    });
    expect(
      await db.workspaceMember.count({
        where: { workspaceId: ws.id, userId: recipient.id },
      }),
    ).toBe(1);
  });
  it('cleans active assignments/collaborations/helper requests transactionally while retaining created and archived history', async () => {
    const owner = await actor(),
      leaver = await actor(),
      ws = await workspace(owner);
    const m = await member(ws, leaver),
      p = await plan(ws, leaver),
      t = await task(ws, p, leaver, {
        assigneeUserId: leaver.id,
        assignmentSource: 'DIRECT',
        status: 'IN_PROGRESS',
      }),
      completed = await task(ws, p, leaver, {
        assigneeUserId: leaver.id,
        assignmentSource: 'DIRECT',
        status: 'COMPLETED',
      }),
      historicalPlan = await plan(ws, leaver),
      historical = await task(ws, historicalPlan, leaver, {
        assigneeUserId: leaver.id,
        assignmentSource: 'DIRECT',
      });
    await db.taskCollaborator.create({
      data: {
        workspaceId: ws.id,
        taskId: t.id,
        userId: leaver.id,
        addedByUserId: owner.id,
      },
    });
    await db.taskCollaborator.create({
      data: {
        workspaceId: ws.id,
        taskId: historical.id,
        userId: leaver.id,
        addedByUserId: owner.id,
      },
    });
    await db.plan.update({
      where: { id: historicalPlan.id },
      data: { archivedAt: new Date(), archivedById: owner.id },
    });
    const assistance = await db.taskAssistanceRequest.create({
      data: {
        workspaceId: ws.id,
        taskId: t.id,
        requestedByUserId: owner.id,
        helperUserId: leaver.id,
      },
    });
    await call(
      'delete',
      `workspaces/${ws.id}/members/${m.id}`,
      owner,
      {},
    ).expect(204);
    expect(await db.task.findUnique({ where: { id: t.id } })).toMatchObject({
      assigneeUserId: null,
      assignmentSource: null,
      status: 'TODO',
      createdById: leaver.id,
    });
    expect(
      (await db.task.findUnique({ where: { id: completed.id } }))
        .assigneeUserId,
    ).toBe(leaver.id);
    expect(
      (await db.task.findUnique({ where: { id: historical.id } }))
        .assigneeUserId,
    ).toBe(leaver.id);
    expect(
      (
        await db.taskCollaborator.findUnique({
          where: { taskId_userId: { taskId: t.id, userId: leaver.id } },
        })
      ).removedAt,
    ).toBeTruthy();
    expect(
      (
        await db.taskCollaborator.findUnique({
          where: {
            taskId_userId: { taskId: historical.id, userId: leaver.id },
          },
        })
      ).removedAt,
    ).toBeNull();
    expect(
      (
        await db.taskAssistanceRequest.findUnique({
          where: { id: assistance.id },
        })
      ).status,
    ).toBe('CANCELLED');
    expect(await db.user.count({ where: { id: leaver.id } })).toBe(1);
    expect(await db.profile.count({ where: { userId: leaver.id } })).toBe(1);
    await call('get', `workspaces/${ws.id}/members`, leaver).expect(404);
    expect(
      (await call('get', 'workspaces', leaver).expect(200)).body.items.some(
        (w) => w.id === ws.id,
      ),
    ).toBe(false);
  });
  it('requires recipient consent for atomic ownership transfer and makes former OWNER ADMIN', async () => {
    const owner = await actor(),
      recipient = await actor(),
      other = await actor(),
      ws = await workspace(owner);
    await member(ws, recipient);
    await member(ws, other);
    const transfer = (
      await call('post', `workspaces/${ws.id}/ownership-transfers`, owner, {
        toUserId: recipient.id,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      }).expect(201)
    ).body;
    expect(
      (await db.workspace.findUnique({ where: { id: ws.id } })).ownerUserId,
    ).toBe(owner.id);
    await call(
      'post',
      `workspaces/${ws.id}/ownership-transfers/${transfer.id}/accept`,
      other,
      {},
    ).expect(403);
    await call(
      'post',
      `workspaces/${ws.id}/ownership-transfers/${transfer.id}/accept`,
      recipient,
      {},
    ).expect(200);
    await call(
      'post',
      `workspaces/${ws.id}/ownership-transfers/${transfer.id}/accept`,
      recipient,
      {},
    ).expect(409);
    const members = await db.workspaceMember.findMany({
      where: { workspaceId: ws.id, status: 'ACTIVE' },
    });
    expect(members.filter((m) => m.role === 'OWNER')).toHaveLength(1);
    expect(members.find((m) => m.userId === owner.id).role).toBe('ADMIN');
    expect(
      (await db.workspace.findUnique({ where: { id: ws.id } })).ownerUserId,
    ).toBe(recipient.id);
    expect(
      await db.notification.count({
        where: { workspaceId: ws.id, kind: 'OWNERSHIP_TRANSFER_ACCEPTED' },
      }),
    ).toBe(2);
  });
  it('serializes competing transfer initiations/acceptance and cancellation with exactly one owner', async () => {
    const owner = await actor(),
      a = await actor(),
      b = await actor(),
      ws = await workspace(owner);
    await member(ws, a);
    await member(ws, b);
    const results = await Promise.all([
      call('post', `workspaces/${ws.id}/ownership-transfers`, owner, {
        toUserId: a.id,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      }),
      call('post', `workspaces/${ws.id}/ownership-transfers`, owner, {
        toUserId: b.id,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const transfer = results.find((r) => r.status === 201).body,
      target = transfer.toUserId === a.id ? a : b;
    const accepted = await Promise.all([
      call(
        'post',
        `workspaces/${ws.id}/ownership-transfers/${transfer.id}/accept`,
        target,
        {},
      ),
      call(
        'post',
        `workspaces/${ws.id}/ownership-transfers/${transfer.id}/accept`,
        target,
        {},
      ),
    ]);
    expect(accepted.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await db.workspaceMember.count({
        where: { workspaceId: ws.id, status: 'ACTIVE', role: 'OWNER' },
      }),
    ).toBe(1);
  });
  it('cancels a pending transfer when its recipient leaves, and persists expiry without transferring', async () => {
    const owner = await actor(),
      recipient = await actor(),
      ws = await workspace(owner);
    await member(ws, recipient);
    const transfer = (
      await call('post', `workspaces/${ws.id}/ownership-transfers`, owner, {
        toUserId: recipient.id,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      }).expect(201)
    ).body;
    await call('post', `workspaces/${ws.id}/leave`, recipient, {}).expect(204);
    expect(
      (await db.ownershipTransfer.findUnique({ where: { id: transfer.id } }))
        .status,
    ).toBe('CANCELLED');
    await call(
      'post',
      `workspaces/${ws.id}/ownership-transfers/${transfer.id}/accept`,
      recipient,
      {},
    ).expect(404);
    await member(ws, await actor());
    const other = await actor();
    await member(ws, other);
    const expired = await db.ownershipTransfer.create({
      data: {
        workspaceId: ws.id,
        fromUserId: owner.id,
        toUserId: other.id,
        initiatedAt: new Date(Date.now() - 7200000),
        expiresAt: new Date(Date.now() - 3600000),
      },
    });
    await call(
      'post',
      `workspaces/${ws.id}/ownership-transfers/${expired.id}/accept`,
      other,
      {},
    ).expect(409);
    expect(
      (await db.ownershipTransfer.findUnique({ where: { id: expired.id } }))
        .status,
    ).toBe('EXPIRED');
  });
  it('enforces archived read-only and deleted hiding, with OWNER-only explicit restoration and retained descendants', async () => {
    const owner = await actor(),
      admin = await actor(),
      ws = await workspace(owner);
    await member(ws, admin, 'ADMIN');
    const p = await plan(ws, owner),
      t = await task(ws, p, owner);
    await call('post', `workspaces/${ws.id}/archive`, admin, {}).expect(403);
    await call('post', `workspaces/${ws.id}/archive`, owner, {}).expect(200);
    await call('get', `workspaces/${ws.id}`, admin).expect(200);
    await call('patch', `workspaces/${ws.id}`, owner, {
      name: 'Forbidden archived edit',
    }).expect(409);
    await call('post', `workspaces/${ws.id}/leave`, admin, {}).expect(409);
    await call('delete', `workspaces/${ws.id}`, owner, {}).expect(204);
    await call('get', `workspaces/${ws.id}`, owner).expect(404);
    expect(
      (await call('get', 'workspaces', owner).expect(200)).body.items.some(
        (w) => w.id === ws.id,
      ),
    ).toBe(false);
    await call('post', `workspaces/${ws.id}/restore`, admin, {}).expect(403);
    await call('post', `workspaces/${ws.id}/restore`, owner, {}).expect(200);
    expect(
      (await db.workspace.findUnique({ where: { id: ws.id } })).status,
    ).toBe('ACTIVE');
    expect(await db.plan.count({ where: { id: p.id } })).toBe(1);
    expect(await db.task.count({ where: { id: t.id } })).toBe(1);
  });
  it('rejects management credentials even for a customer who owns a workspace, and denies workspace-role management access', async () => {
    const owner = await actor(),
      ws = await workspace(owner);
    const staffJwt = await managementTokens.sign(owner.id, randomUUID());
    await request(http)
      .get('/api/v1/workspaces/' + ws.id)
      .set('authorization', 'Bearer ' + staffJwt)
      .expect(401);
    await call('get', 'management/auth/me', owner).expect(401);
    await call('get', 'workspaces', null).expect(401);
  });
  it('rolls back membership removal and task cleanup when audit writing fails; emits only safe committed events', async () => {
    const owner = await actor(),
      leaver = await actor(),
      ws = await workspace(owner),
      m = await member(ws, leaver),
      p = await plan(ws, owner),
      t = await task(ws, p, owner, {
        assigneeUserId: leaver.id,
        assignmentSource: 'DIRECT',
      });
    await db.$executeRawUnsafe(
      `CREATE FUNCTION workspace_test_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='WORKSPACE_MEMBER_REMOVED' THEN RAISE EXCEPTION 'synthetic'; END IF; RETURN NEW; END $$`,
    );
    await db.$executeRawUnsafe(
      'CREATE TRIGGER workspace_test_audit_failure BEFORE INSERT ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION workspace_test_audit_failure()',
    );
    try {
      await call(
        'delete',
        `workspaces/${ws.id}/members/${m.id}`,
        owner,
        {},
      ).expect(500);
      expect(
        (await db.task.findUnique({ where: { id: t.id } })).assigneeUserId,
      ).toBe(leaver.id);
      expect(
        (await db.workspaceMember.findUnique({ where: { id: m.id } })).status,
      ).toBe('ACTIVE');
    } finally {
      await db.$executeRawUnsafe(
        'DROP TRIGGER workspace_test_audit_failure ON "AuditEvent"',
      );
      await db.$executeRawUnsafe(
        'DROP FUNCTION workspace_test_audit_failure()',
      );
    }
    await call(
      'delete',
      `workspaces/${ws.id}/members/${m.id}`,
      owner,
      {},
    ).expect(204);
    const events = await db.auditEvent.findMany({
      where: { workspaceId: ws.id },
    });
    const outbox = await db.outboxEvent.findMany({
      where: { safePayload: { path: ['workspaceId'], equals: ws.id } },
    });
    expect(events.some((e) => e.action === 'WORKSPACE_MEMBER_REMOVED')).toBe(
      true,
    );
    expect(outbox.some((e) => e.kind === 'WORKSPACE_MEMBER_REMOVED')).toBe(
      true,
    );
    const serialized = JSON.stringify(events) + JSON.stringify(outbox);
    expect(serialized).not.toContain(owner.email);
    expect(serialized).not.toContain('Synthetic private description');
    expect(serialized).not.toContain('private-storage-key');
  });
  it('serializes transfer acceptance against recipient removal without orphaning ownership or notifications', async () => {
    const owner = await actor(),
      recipient = await actor(),
      ws = await workspace(owner),
      m = await member(ws, recipient);
    const transfer = (
      await call('post', `workspaces/${ws.id}/ownership-transfers`, owner, {
        toUserId: recipient.id,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      }).expect(201)
    ).body;
    const results = await Promise.all([
      call(
        'post',
        `workspaces/${ws.id}/ownership-transfers/${transfer.id}/accept`,
        recipient,
        {},
      ),
      call('delete', `workspaces/${ws.id}/members/${m.id}`, owner, {}),
    ]);
    expect([
      [200, 409],
      [404, 204],
    ]).toContainEqual(results.map((r) => r.status));
    const actual = await db.workspace.findUnique({ where: { id: ws.id } }),
      owners = await db.workspaceMember.findMany({
        where: { workspaceId: ws.id, role: 'OWNER', status: 'ACTIVE' },
      });
    expect(owners).toHaveLength(1);
    expect(actual.ownerUserId).toBe(owners[0].userId);
  });
  it('serializes transfer acceptance against cancellation and refuses ineligible recipients', async () => {
    const owner = await actor(),
      recipient = await actor(),
      outsider = await actor(),
      ws = await workspace(owner);
    await member(ws, recipient);
    await call('post', `workspaces/${ws.id}/ownership-transfers`, owner, {
      toUserId: outsider.id,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    }).expect(409);
    const transfer = (
      await call('post', `workspaces/${ws.id}/ownership-transfers`, owner, {
        toUserId: recipient.id,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      }).expect(201)
    ).body;
    const results = await Promise.all([
      call(
        'post',
        `workspaces/${ws.id}/ownership-transfers/${transfer.id}/accept`,
        recipient,
        {},
      ),
      call(
        'delete',
        `workspaces/${ws.id}/ownership-transfers/${transfer.id}`,
        owner,
        {},
      ),
    ]);
    expect([
      [200, 403],
      [409, 204],
    ]).toContainEqual(results.map((r) => r.status));
    expect(
      await db.workspaceMember.count({
        where: { workspaceId: ws.id, status: 'ACTIVE', role: 'OWNER' },
      }),
    ).toBe(1);
  });
  it('rolls back new workspace and owner membership when the same transaction cannot append its audit', async () => {
    const owner = await actor();
    const before = await db.workspace.count({
      where: { ownerUserId: owner.id },
    });
    await db.$executeRawUnsafe(
      `CREATE FUNCTION workspace_test_create_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='WORKSPACE_CREATED' THEN RAISE EXCEPTION 'synthetic'; END IF; RETURN NEW; END $$`,
    );
    await db.$executeRawUnsafe(
      'CREATE TRIGGER workspace_test_create_failure BEFORE INSERT ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION workspace_test_create_failure()',
    );
    try {
      await call('post', 'workspaces', owner, {
        kind: 'GROUP',
        name: 'Must roll back',
      }).expect(500);
      expect(
        await db.workspace.count({ where: { ownerUserId: owner.id } }),
      ).toBe(before);
      expect(
        await db.workspaceMember.count({ where: { userId: owner.id } }),
      ).toBe(0);
    } finally {
      await db.$executeRawUnsafe(
        'DROP TRIGGER workspace_test_create_failure ON "AuditEvent"',
      );
      await db.$executeRawUnsafe(
        'DROP FUNCTION workspace_test_create_failure()',
      );
    }
  });
  it('does not expose tombstoned profile names and rejects unverified invitation recipients', async () => {
    const owner = await actor(),
      recipient = await actor(),
      ws = await workspace(owner),
      invitation = await invite(ws, owner, recipient);
    await db.user.update({
      where: { id: recipient.id },
      data: { status: 'PENDING_VERIFICATION', emailVerifiedAt: null },
    });
    await call('post', 'workspaces/invitations/accept', recipient, {
      token: invitation.token,
    }).expect(401);
    await db.user.update({
      where: { id: recipient.id },
      data: { status: 'ACTIVE', emailVerifiedAt: new Date() },
    });
    await call('post', 'workspaces/invitations/inspect', recipient, {
      token: invitation.token,
    }).expect(200);
    await call('post', 'workspaces/invitations/accept', recipient, {
      token: invitation.token,
    }).expect(200);
    await db.profile.update({
      where: { userId: recipient.id },
      data: { deletedAt: new Date() },
    });
    const response = (
      await call('get', `workspaces/${ws.id}/members`, owner).expect(200)
    ).body;
    expect(
      response.items.find((m) => m.userId === recipient.id).displayName,
    ).toBeNull();
  });
  it('implements every BR-MEMBER-001 task status and preserves soft-deleted/history timestamps and creator/comments', async () => {
    const owner = await actor(),
      leaver = await actor(),
      ws = await workspace(owner),
      m = await member(ws, leaver),
      p = await plan(ws, leaver);
    const todo = await task(ws, p, leaver, {
        assigneeUserId: leaver.id,
        assignmentSource: 'DIRECT',
      }),
      progress = await task(ws, p, leaver, {
        assigneeUserId: leaver.id,
        assignmentSource: 'DIRECT',
        status: 'IN_PROGRESS',
      }),
      completed = await task(ws, p, leaver, {
        assigneeUserId: leaver.id,
        assignmentSource: 'DIRECT',
        status: 'COMPLETED',
      }),
      deleted = await task(ws, p, leaver, {
        assigneeUserId: leaver.id,
        assignmentSource: 'DIRECT',
        deletedAt: new Date(),
        deletedById: owner.id,
      });
    // Use the same database-time source as the discussion API. Native DEFAULT
    // rounding is investigated separately; this fixture must not use host time.
    const [commentClock] =
      await db.$queryRaw`SELECT date_trunc('milliseconds', clock_timestamp()) AS now`;
    const comment = await db.taskComment.create({
      data: {
        createdAt: commentClock.now,
        workspaceId: ws.id,
        taskId: completed.id,
        authorUserId: leaver.id,
        body: 'Synthetic historical comment',
      },
    });
    await call(
      'delete',
      `workspaces/${ws.id}/members/${m.id}`,
      owner,
      {},
    ).expect(204);
    for (const t of [todo, progress])
      expect(await db.task.findUnique({ where: { id: t.id } })).toMatchObject({
        assigneeUserId: null,
        assignmentSource: null,
        status: 'TODO',
        createdById: leaver.id,
      });
    expect(
      await db.auditEvent.count({
        where: {
          entityId: progress.id,
          action: 'TASK_UNASSIGNED_ON_DEPARTURE',
          fromStatus: 'IN_PROGRESS',
          toStatus: 'TODO',
        },
      }),
    ).toBe(1);
    // Task has no completedAt column yet; untouched whole-row equality proves no available history is rewritten.
    expect(await db.task.findUnique({ where: { id: completed.id } })).toEqual(
      completed,
    );
    expect(await db.task.findUnique({ where: { id: deleted.id } })).toEqual(
      deleted,
    );
    expect(
      await db.taskComment.findUnique({ where: { id: comment.id } }),
    ).toEqual(comment);
    expect(
      await db.auditEvent.count({
        where: {
          workspaceId: ws.id,
          action: 'TASK_UNASSIGNED_ON_DEPARTURE',
          entityId: { in: [todo.id, progress.id] },
        },
      }),
    ).toBe(2);
  });
  it('confines departure cleanup to its workspace even when the customer has assignments and collaborators elsewhere', async () => {
    const owner = await actor(),
      leaver = await actor(),
      first = await workspace(owner),
      second = await workspace(owner);
    await member(first, leaver);
    await member(second, leaver);
    const p1 = await plan(first, owner),
      p2 = await plan(second, owner),
      a = await task(first, p1, owner, {
        assigneeUserId: leaver.id,
        assignmentSource: 'DIRECT',
      }),
      b = await task(second, p2, owner, {
        assigneeUserId: leaver.id,
        assignmentSource: 'DIRECT',
        status: 'IN_PROGRESS',
      });
    const collaboration = await db.taskCollaborator.create({
      data: {
        workspaceId: second.id,
        taskId: b.id,
        userId: leaver.id,
        addedByUserId: owner.id,
      },
    });
    await call('post', `workspaces/${first.id}/leave`, leaver, {}).expect(204);
    expect(
      (await db.task.findUnique({ where: { id: a.id } })).assigneeUserId,
    ).toBeNull();
    expect(await db.task.findUnique({ where: { id: b.id } })).toEqual(b);
    expect(
      await db.taskCollaborator.findUnique({
        where: { taskId_userId: { taskId: b.id, userId: leaver.id } },
      }),
    ).toEqual(collaboration);
    await call('get', `workspaces/${second.id}`, leaver).expect(200);
  });
  it('serializes departure with reassignment and rejects a later active assignment to the removed member', async () => {
    const owner = await actor(),
      leaver = await actor(),
      ws = await workspace(owner);
    await member(ws, leaver);
    const p = await plan(ws, owner),
      t = await task(ws, p, owner);
    const assignment = db
      .$transaction(async (tx) => {
        // Future task writers must acquire the same workspace lock before membership/task locks.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('workspace:' || ${ws.id}::uuid::text,0))::text`;
        await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id=${ws.id}::uuid FOR UPDATE`;
        await tx.$executeRaw`UPDATE "Task" SET "assigneeUserId"=${leaver.id}::uuid,"assignmentSource"='DIRECT' WHERE id=${t.id}::uuid`;
      })
      .then(
        () => ({ ok: true }),
        (error) => ({ ok: false, error }),
      );
    const [removal, result] = await Promise.all([
      call('post', `workspaces/${ws.id}/leave`, leaver, {}),
      assignment,
    ]);
    expect(removal.status).toBe(204);
    if (!result.ok)
      expect(result.error.message).toContain(
        'active task assignee must be an active member',
      );
    expect(
      (await db.task.findUnique({ where: { id: t.id } })).assigneeUserId,
    ).toBeNull();
    await expect(
      db.$executeRaw`UPDATE "Task" SET "assigneeUserId"=${leaver.id}::uuid,"assignmentSource"='DIRECT' WHERE id=${t.id}::uuid`,
    ).rejects.toThrow('active task assignee must be an active member');
  });
  it('keeps listing eligibility/role consistent when removal races a list request, then hides the departed workspace', async () => {
    const owner = await actor(),
      recipient = await actor(),
      ws = await workspace(owner),
      m = await member(ws, recipient);
    const [listing, removal] = await Promise.all([
      call('get', 'workspaces', recipient),
      call('delete', `workspaces/${ws.id}/members/${m.id}`, owner, {}),
    ]);
    expect(listing.status).toBe(200);
    expect(removal.status).toBe(204);
    expect(
      listing.body.items.every(
        (w) =>
          ['OWNER', 'ADMIN', 'MEMBER'].includes(w.myRole) &&
          w.status !== 'DELETED',
      ),
    ).toBe(true);
    expect(
      (await call('get', 'workspaces', recipient).expect(200)).body.items.some(
        (w) => w.id === ws.id,
      ),
    ).toBe(false);
  });
});
