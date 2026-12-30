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
import { ConfigService } from '@nestjs/config';
import { Client } from 'pg';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';
import { DatabaseService } from '../dist/database/database.module.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import { ManagementAccessTokens } from '../dist/modules/management-auth/access-tokens.js';
import { WorkspaceAccess } from '../dist/modules/workspaces/access.js';
import { PrivacyReviewService } from '../dist/modules/audit-privacy/privacy-review.service.js';
import {
  intentDigest,
  REVIEW_NOTICE,
} from '../dist/modules/audit-privacy/policy.js';
import { configureHttp } from '../dist/common/http.js';
import { validateEnvironment } from '../dist/config/environment.js';
import { assertSchema } from '../scripts/contracts/schema.mjs';
const url = process.env.TEST_DATABASE_URL;
const suite =
  url && /^\/circleup_test_be002_[a-f0-9]{32}$/.test(new URL(url).pathname)
    ? describe
    : describe.skip;
const base = '/api/v1/me/privacy';
const input = (kind = 'CLOSURE_REVIEW', key = randomUUID()) => ({
  kind,
  clientRequestId: key,
  expectedVersion: 0,
});
suite('CU-BE-014A.1 synthetic privacy review intake', () => {
  let app, db, http, tokens, config, access, service;
  function call(method, path, a, body) {
    const r = request(http)[method](base + path);
    if (a) r.set('authorization', 'Bearer ' + a.token);
    return body === undefined ? r : r.send(body);
  }
  async function actor(expired = false) {
    const u = await db.user.create({
      data: {
        emailNormalized: randomUUID() + '@example.invalid',
        passwordHash: 'synthetic-only',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
    });
    const s = await db.session.create({
      data: {
        userId: u.id,
        refreshTokenHash: randomUUID(),
        tokenFamilyId: randomUUID(),
        expiresAt: expired ? new Date(0) : new Date(Date.now() + 3600000),
      },
    });
    return {
      id: u.id,
      sessionId: s.id,
      token: await tokens.sign(u.id, s.id),
      context: { userId: u.id, sessionId: s.id, familyId: s.tokenFamilyId },
    };
  }
  async function workspace(a, kind = 'GROUP') {
    return db.$transaction(async (tx) => {
      const w = await tx.workspace.create({
        data: {
          kind,
          name: 'Synthetic private workspace',
          createdById: a.id,
          ownerUserId: a.id,
        },
      });
      await tx.workspaceMember.create({
        data: { workspaceId: w.id, userId: a.id, role: 'OWNER' },
      });
      return w;
    });
  }
  async function member(w, a, role = 'MEMBER') {
    return db.workspaceMember.create({
      data: { workspaceId: w.id, userId: a.id, role },
    });
  }
  const summary = (a) =>
    call('get', '/dependencies', a)
      .expect(200)
      .then((r) => r.body);
  async function state() {
    const tables =
      await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('AuditEvent','AuthRateLimit','PrivacyReviewRequest','_prisma_migrations') ORDER BY tablename`;
    const result = {};
    for (const { tablename } of tables) {
      result[tablename] = await db.$queryRawUnsafe(
        `SELECT md5(to_jsonb(t)::text) AS hash FROM "${tablename}" t ORDER BY 1`,
      );
    }
    return result;
  }
  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: url,
      NODE_ENV: 'test',
      PRIVACY_REVIEW_SYNTHETIC_ENABLED: 'true',
      CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
    });
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    configureHttp(
      app,
      { CORS_ALLOWED_ORIGINS: ['http://localhost:3001'] },
      { request() {} },
    );
    await app.init();
    db = app.get(DatabaseService);
    http = app.getHttpServer();
    tokens = app.get(CustomerAccessTokens);
    config = app.get(ConfigService);
    access = app.get(WorkspaceAccess);
    service = app.get(PrivacyReviewService);
  });
  beforeEach(async () => {
    vi.restoreAllMocks();
    config.set('PRIVACY_REVIEW_SYNTHETIC_ENABLED', true);
    await db.authRateLimit.deleteMany();
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    await app?.close();
  });
  it('defaults off and refuses activation outside test-owned local databases', () => {
    const common = {
      DATABASE_URL: url,
      CUSTOMER_ACCESS_TOKEN_SECRET: 'a'.repeat(64),
      MANAGEMENT_ACCESS_TOKEN_SECRET: 'b'.repeat(64),
      MANAGEMENT_MFA_ENCRYPTION_KEY: 'c'.repeat(64),
      CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
      NODE_ENV: 'test',
    };
    expect(validateEnvironment(common).PRIVACY_REVIEW_SYNTHETIC_ENABLED).toBe(
      false,
    );
    expect(
      validateEnvironment({
        ...common,
        PRIVACY_REVIEW_SYNTHETIC_ENABLED: 'true',
      }).PRIVACY_REVIEW_SYNTHETIC_ENABLED,
    ).toBe(true);
    for (const override of [
      { NODE_ENV: 'development' },
      { DATABASE_URL: 'private-invalid' },
      { DATABASE_URL: 'postgresql://localhost/circleup' },
      {
        DATABASE_URL:
          'postgresql://remote.invalid/' + new URL(url).pathname.slice(1),
      },
    ])
      expect(() =>
        validateEnvironment({
          ...common,
          ...override,
          PRIVACY_REVIEW_SYNTHETIC_ENABLED: 'true',
        }),
      ).toThrow('Invalid environment configuration');
  });
  it('disabled routes return safe no-store 503 without persisting requests', async () => {
    const a = await actor(),
      before = await db.privacyReviewRequest.count();
    config.set('PRIVACY_REVIEW_SYNTHETIC_ENABLED', false);
    for (const [method, path, body] of [
      ['post', '/requests', input()],
      ['get', '/requests'],
      ['get', '/requests/' + randomUUID()],
      ['get', '/dependencies'],
    ]) {
      const r = await call(method, path, a, body).expect(503);
      expect(r.headers['cache-control']).toBe('no-store');
      expect(r.body.code).toBe('HTTP_503');
    }
    expect(await db.privacyReviewRequest.count()).toBe(before);
  });
  it.each(['CLOSURE_REVIEW', 'DEACTIVATION_REVIEW', 'EXPORT_REVIEW'])(
    'records only a %s receipt',
    async (kind) => {
      const a = await actor(),
        r = await call('post', '/requests', a, input(kind)).expect(201);
      expect(r.body).toMatchObject({
        kind,
        status: 'RECEIVED',
        version: 1,
        accountUnchanged: true,
        executionEnabled: false,
        noticeCode: 'REVIEW_INTAKE_ONLY',
        notice: REVIEW_NOTICE,
      });
      expect(Object.keys(r.body).sort()).toEqual(
        [
          'id',
          'kind',
          'status',
          'version',
          'createdAt',
          'accountUnchanged',
          'executionEnabled',
          'noticeCode',
          'notice',
        ].sort(),
      );
      expect(r.headers['cache-control']).toBe('no-store');
      const d = await db.privacyReviewRequest.findUnique({
        where: { id: r.body.id },
      });
      expect(d.subjectUserId).toBe(a.id);
      expect(d.intentDigest).toBe(
        createHash('sha256')
          .update(JSON.stringify(['CU-BE-014A.1', '1', a.id, kind]))
          .digest('hex'),
      );
    },
  );
  it('canonical digest has stable independent vectors and UUID normalization', () => {
    const subject = 'ABCDEFAB-1234-4234-8234-ABCDEFABCDEF';
    const bytes =
      '["CU-BE-014A.1","1","abcdefab-1234-4234-8234-abcdefabcdef","EXPORT_REVIEW"]';
    expect(intentDigest(subject, 'EXPORT_REVIEW')).toBe(
      createHash('sha256').update(bytes).digest('hex'),
    );
  });
  it('concurrent identical retries converge and differing intents conflict', async () => {
    const a = await actor(),
      key = randomUUID(),
      body = input('CLOSURE_REVIEW', key);
    const rows = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        call(
          'post',
          '/requests',
          a,
          i % 2
            ? {
                expectedVersion: 0,
                clientRequestId: key.toUpperCase(),
                kind: 'CLOSURE_REVIEW',
              }
            : body,
        ),
      ),
    );
    expect(rows.filter((r) => r.status === 201)).toHaveLength(1);
    expect(rows.filter((r) => r.status === 200)).toHaveLength(5);
    rows.forEach((r) => expect(r.body).toEqual(rows[0].body));
    expect(
      await db.auditEvent.count({
        where: { entityId: rows[0].body.id, action: 'PRIVACY_REVIEW_RECEIVED' },
      }),
    ).toBe(1);
    expect(
      await db.auditEvent.count({
        where: { entityId: rows[0].body.id, action: 'PRIVACY_REVIEW_REPLAYED' },
      }),
    ).toBe(5);
    await call('post', '/requests', a, input('EXPORT_REVIEW', key)).expect(409);
    await call('post', '/requests', await actor(), body).expect(201);
    await call('post', '/requests', a, input()).expect(201);
  });
  it('concurrent conflicting intents produce one creator and one conflict', async () => {
    const a = await actor(),
      key = randomUUID(),
      r = await Promise.all(
        ['CLOSURE_REVIEW', 'EXPORT_REVIEW'].map((k) =>
          call('post', '/requests', a, input(k, key)),
        ),
      );
    expect(r.map((x) => x.status).sort()).toEqual([201, 409]);
  });
  it('lists only subject rows with UUID pagination and scoped cursors', async () => {
    const a = await actor(),
      b = await actor(),
      ids = [];
    for (let i = 0; i < 3; i++)
      ids.push(
        (await call('post', '/requests', a, input()).expect(201)).body.id,
      );
    const foreign = (await call('post', '/requests', b, input()).expect(201))
      .body.id;
    const one = (await call('get', '/requests?limit=2', a).expect(200)).body;
    expect(one.items.map((r) => r.id)).toEqual(ids.sort().slice(0, 2));
    expect(one.nextCursor).toBe(ids[1]);
    const two = (
      await call('get', '/requests?cursor=' + one.nextCursor, a).expect(200)
    ).body;
    expect(two.items.map((r) => r.id)).toEqual([ids[2]]);
    expect(two.nextCursor).toBeNull();
    for (const id of [foreign, randomUUID()]) {
      await call('get', '/requests?cursor=' + id, a).expect(404);
      await call('get', '/requests/' + id, a).expect(404);
    }
    expect(
      (await call('get', '/requests/' + ids[0].toUpperCase(), a).expect(200))
        .body.id,
    ).toBe(ids[0]);
    expect(
      (await call('get', '/requests', await actor()).expect(200)).body,
    ).toEqual({ items: [], nextCursor: null });
  });
  it.each([
    { kind: 'ERASE' },
    { expectedVersion: 1 },
    { expectedVersion: '0' },
    { clientRequestId: 'not-uuid' },
    { clientRequestId: null },
    { subjectUserId: randomUUID() },
    { status: 'COMPLETED' },
    { version: 2 },
    { createdAt: new Date().toISOString() },
    { proof: 'secret' },
    { metadata: {} },
    { kind: null },
    { expectedVersion: null },
  ])('rejects forbidden/invalid body %j', async (change) => {
    await call('post', '/requests', await actor(), {
      ...input(),
      ...change,
    }).expect(400);
  });
  it.each([
    '?limit=0',
    '?limit=101',
    '?limit=1e1',
    '?limit=1&limit=2',
    '?limit[]=1',
    '?cursor=bad',
    '?cursor=' + randomUUID() + '&cursor=' + randomUUID(),
    '?subjectUserId=' + randomUUID(),
    '?status=RECEIVED',
  ])('rejects invalid list query %s', async (query) => {
    await call('get', '/requests' + query, await actor()).expect(400);
  });
  it('rejects unknown queries on non-list operations and lacks forbidden endpoints', async () => {
    const a = await actor();
    await call('post', '/requests?subjectUserId=x', a, input()).expect(400);
    await call('get', '/dependencies?hold=true', a).expect(400);
    await call('get', '/requests/' + randomUUID() + '?proof=x', a).expect(400);
    const paths = Object.keys(
      JSON.parse(readFileSync('docs/contracts/privacy-review.openapi.json'))
        .paths,
    );
    expect(paths).toHaveLength(3);
    for (const x of ['/cancel', '/execute', '/export'])
      await call('post', '/requests/' + randomUUID() + x, a, {}).expect(404);
  });
  it('rejects anonymous and independent management bearer, even matching customer email', async () => {
    const a = await actor(),
      u = await db.user.findUnique({ where: { id: a.id } });
    const st = await db.managementStaff.create({
      data: {
        emailNormalized: u.emailNormalized,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        mustChangePassword: false,
        emailVerifiedAt: new Date(),
        mfaEnrolledAt: new Date(),
      },
    });
    const token = await app
      .get(ManagementAccessTokens)
      .sign(st.id, randomUUID(), true);
    for (const p of ['/requests', '/dependencies']) {
      await call('get', p, null).expect(401);
      await call('get', p, { token }).expect(401);
    }
  });
  it.each([
    'PENDING_VERIFICATION',
    'SUSPENDED',
    'DEACTIVATED',
    'DELETION_PENDING',
  ])('denies %s accounts', async (status) => {
    const a = await actor();
    await db.user.update({ where: { id: a.id }, data: { status } });
    await call('post', '/requests', a, input()).expect(401);
  });
  it.each(['deleted', 'unverified', 'expired', 'revoked', 'rotated'])(
    'denies %s customer eligibility',
    async (mode) => {
      const a = await actor(mode === 'expired');
      if (mode === 'deleted' || mode === 'unverified')
        await db.user.update({
          where: { id: a.id },
          data:
            mode === 'deleted'
              ? { deletedAt: new Date() }
              : { status: 'PENDING_VERIFICATION', emailVerifiedAt: null },
        });
      else if (mode !== 'expired')
        await db.session.update({
          where: { id: a.sessionId },
          data:
            mode === 'expired'
              ? { expiresAt: new Date(0) }
              : mode === 'revoked'
                ? { revokedAt: new Date() }
                : { rotatedAt: new Date() },
        });
      await call('get', '/dependencies', a).expect(401);
    },
  );
  it.each(['create', 'read'])(
    'rechecks a suspension committed while %s waits for actor lock',
    async (mode) => {
      const a = await actor(),
        c = new Client({ connectionString: url });
      await c.connect();
      let entered;
      const signal = new Promise((r) => (entered = r));
      const original = access.actor.bind(access);
      vi.spyOn(access, 'actor').mockImplementation(async (...args) => {
        entered();
        return original(...args);
      });
      try {
        await c.query('BEGIN');
        await c.query('SELECT id FROM "User" WHERE id=$1 FOR NO KEY UPDATE', [
          a.id,
        ]);
        await c.query('UPDATE "User" SET status=\'SUSPENDED\' WHERE id=$1', [
          a.id,
        ]);
        const pending = (
          mode === 'create'
            ? call('post', '/requests', a, input())
            : call('get', '/dependencies', a)
        ).then((r) => r);
        await signal;
        await c.query('COMMIT');
        expect((await pending).status).toBe(401);
        expect(
          await db.privacyReviewRequest.count({
            where: { subjectUserId: a.id },
          }),
        ).toBe(0);
      } finally {
        await c.query('ROLLBACK');
        await c.end();
        vi.restoreAllMocks();
      }
    },
  );
  it('rechecks session revocation after bearer validation', async () => {
    const a = await actor(),
      original = access.actor.bind(access);
    vi.spyOn(access, 'actor').mockImplementationOnce(async (...args) => {
      await db.session.update({
        where: { id: a.sessionId },
        data: { revokedAt: new Date() },
      });
      return original(...args);
    });
    await call('post', '/requests', a, input()).expect(401);
  });
  it('returns only exact self flags and no sensitive hold/private evidence projection', async () => {
    const a = await actor();
    const empty = await summary(a);
    expect(empty).toMatchObject({
      personalWorkspacePresent: false,
      sharedWorkspaceOwner: false,
      activeWorkspaceMembership: false,
      pendingOwnershipAction: false,
      pendingAssistanceParticipation: false,
      reviewRequired: true,
      assessment: 'INFORMATION_ONLY',
      coverage: 'SELF_RELATIONSHIPS_ONLY',
      executionEnabled: false,
    });
    await workspace(a, 'PERSONAL');
    expect((await summary(a)).personalWorkspacePresent).toBe(true);
    const w = await workspace(a),
      b = await actor();
    await member(w, b);
    await db.ownershipTransfer.create({
      data: {
        workspaceId: w.id,
        fromUserId: a.id,
        toUserId: b.id,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    expect(await summary(a)).toMatchObject({
      sharedWorkspaceOwner: true,
      activeWorkspaceMembership: true,
      pendingOwnershipAction: true,
    });
    expect((await summary(b)).pendingOwnershipAction).toBe(true);
    const before = await summary(b);
    await db.legalHold.create({
      data: {
        subjectUserId: b.id,
        createdByUserId: a.id,
        authorityRef: 'synthetic confidential',
        scope: 'private',
        reviewAt: new Date(Date.now() + 3600000),
      },
    });
    await db.user.update({
      where: { id: a.id },
      data: { emailNormalized: randomUUID() + '@example.invalid' },
    });
    const after = await summary(b);
    delete before.asOf;
    delete after.asOf;
    expect(after).toEqual(before);
    expect(Object.keys(after).sort()).toEqual(
      [
        'accountStatus',
        'accountUnchanged',
        'executionEnabled',
        'assessment',
        'coverage',
        'reviewRequired',
        'personalWorkspacePresent',
        'sharedWorkspaceOwner',
        'activeWorkspaceMembership',
        'pendingOwnershipAction',
        'pendingAssistanceParticipation',
      ].sort(),
    );
  });
  it.each(['ARCHIVED', 'DELETED'])(
    'retains self ownership without restoring %s workspace access',
    async (status) => {
      const a = await actor(),
        b = await actor(),
        w = await workspace(a);
      await member(w, b);
      await db.workspace.update({
        where: { id: w.id },
        data:
          status === 'ARCHIVED'
            ? { status, archivedAt: new Date() }
            : { status, deletedAt: new Date() },
      });
      expect(await summary(a)).toMatchObject({
        sharedWorkspaceOwner: true,
        activeWorkspaceMembership: false,
        pendingOwnershipAction: false,
        pendingAssistanceParticipation: false,
      });
      expect((await summary(b)).sharedWorkspaceOwner).toBe(false);
    },
  );
  it.each(['leave', 'remove'])(
    'excludes %s memberships and their pending actions',
    async (status) => {
      const a = await actor(),
        b = await actor(),
        w = await workspace(a);
      const m = await member(w, b);
      await db.ownershipTransfer.create({
        data: {
          workspaceId: w.id,
          fromUserId: a.id,
          toUserId: b.id,
          expiresAt: new Date(Date.now() + 3600000),
        },
      });
      if (status === 'leave')
        await request(http)
          .post(`/api/v1/workspaces/${w.id}/leave`)
          .set('authorization', 'Bearer ' + b.token)
          .send({})
          .expect(204);
      else
        await request(http)
          .delete(`/api/v1/workspaces/${w.id}/members/${m.id}`)
          .set('authorization', 'Bearer ' + a.token)
          .send({})
          .expect(204);
      expect(await summary(b)).toMatchObject({
        activeWorkspaceMembership: false,
        pendingOwnershipAction: false,
      });
    },
  );
  it('excludes terminal ownership actions and pending actions after their explicit expiry', async () => {
    const a = await actor(),
      b = await actor(),
      w = await workspace(a);
    await member(w, b);
    const t = await db.ownershipTransfer.create({
      data: {
        workspaceId: w.id,
        fromUserId: a.id,
        toUserId: b.id,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    await db.ownershipTransfer.update({
      where: { id: t.id },
      data: { status: 'CANCELLED' },
    });
    expect((await summary(a)).pendingOwnershipAction).toBe(false);
    await db.ownershipTransfer.create({
      data: {
        workspaceId: w.id,
        fromUserId: a.id,
        toUserId: b.id,
        initiatedAt: new Date(0),
        expiresAt: new Date(1),
      },
    });
    expect((await summary(b)).pendingOwnershipAction).toBe(false);
  });
  it('tracks requester/helper assistance only in current writable contexts', async () => {
    const a = await actor(),
      b = await actor(),
      c = await actor(),
      w = await workspace(a);
    await member(w, b);
    await member(w, c);
    const p = await db.plan.create({
      data: { workspaceId: w.id, createdById: a.id, title: 'Synthetic' },
    });
    const t = await db.task.create({
      data: {
        workspaceId: w.id,
        planId: p.id,
        createdById: a.id,
        assigneeUserId: a.id,
        assignmentSource: 'DIRECT',
        title: 'Synthetic',
      },
    });
    const ar = await db.taskAssistanceRequest.create({
      data: {
        workspaceId: w.id,
        taskId: t.id,
        requestedByUserId: a.id,
        helperUserId: b.id,
      },
    });
    expect((await summary(a)).pendingAssistanceParticipation).toBe(true);
    expect((await summary(b)).pendingAssistanceParticipation).toBe(true);
    expect((await summary(c)).pendingAssistanceParticipation).toBe(false);
    await db.plan.update({
      where: { id: p.id },
      data: { archivedAt: new Date(), archivedById: a.id },
    });
    expect((await summary(a)).pendingAssistanceParticipation).toBe(false);
    expect(
      (await db.taskAssistanceRequest.findUnique({ where: { id: ar.id } }))
        .status,
    ).toBe('PENDING_HELPER');
  });
  it.each([
    'PENDING_APPROVAL',
    'TASK_DELETED',
    'PLAN_DELETED',
    'WORKSPACE_ARCHIVED',
    'WORKSPACE_DELETED',
    'CANCELLED',
  ])('evaluates assistance context %s without rewriting it', async (mode) => {
    const a = await actor(),
      b = await actor(),
      w = await workspace(a);
    await member(w, b);
    const p = await db.plan.create({
      data: { workspaceId: w.id, createdById: a.id, title: 'Synthetic' },
    });
    const t = await db.task.create({
      data: {
        workspaceId: w.id,
        planId: p.id,
        createdById: a.id,
        assigneeUserId: a.id,
        assignmentSource: 'DIRECT',
        title: 'Synthetic',
      },
    });
    const ar = await db.taskAssistanceRequest.create({
      data: {
        workspaceId: w.id,
        taskId: t.id,
        requestedByUserId: a.id,
        helperUserId: b.id,
      },
    });
    if (mode === 'PENDING_APPROVAL') {
      await request(http)
        .post(
          `/api/v1/workspaces/${w.id}/plans/${p.id}/tasks/${t.id}/assistance/${ar.id}/accept`,
        )
        .set('authorization', 'Bearer ' + b.token)
        .send({ version: ar.version })
        .expect(200);
    } else if (mode === 'TASK_DELETED')
      await db.task.update({
        where: { id: t.id },
        data: { deletedAt: new Date(), deletedById: a.id },
      });
    else if (mode === 'PLAN_DELETED')
      await db.plan.update({
        where: { id: p.id },
        data: { deletedAt: new Date(), deletedById: a.id },
      });
    else if (mode === 'WORKSPACE_ARCHIVED')
      await db.workspace.update({
        where: { id: w.id },
        data: { status: 'ARCHIVED', archivedAt: new Date() },
      });
    else if (mode === 'WORKSPACE_DELETED')
      await db.workspace.update({
        where: { id: w.id },
        data: { status: 'DELETED', deletedAt: new Date() },
      });
    else
      await request(http)
        .post(
          `/api/v1/workspaces/${w.id}/plans/${p.id}/tasks/${t.id}/assistance/${ar.id}/cancel`,
        )
        .set('authorization', 'Bearer ' + a.token)
        .send({ version: ar.version })
        .expect(200);
    const before = await db.taskAssistanceRequest.findUnique({
      where: { id: ar.id },
    });
    expect((await summary(b)).pendingAssistanceParticipation).toBe(
      mode === 'PENDING_APPROVAL',
    );
    expect(
      await db.taskAssistanceRequest.findUnique({ where: { id: ar.id } }),
    ).toEqual(before);
  });
  it('uses consistent repeatable-read snapshot and fails query errors without partial summary', async () => {
    const a = await actor(),
      original = access.actor.bind(access);
    let isolation;
    vi.spyOn(access, 'actor').mockImplementationOnce(async (tx, c) => {
      const row = await original(tx, c);
      isolation = (await tx.$queryRawUnsafe('SHOW transaction_isolation'))[0]
        .transaction_isolation;
      await workspace(a);
      return row;
    });
    expect((await summary(a)).sharedWorkspaceOwner).toBe(false);
    expect(isolation).toBe('repeatable read');
    vi.restoreAllMocks();
    expect((await summary(a)).sharedWorkspaceOwner).toBe(true);
    vi.spyOn(service, 'audit').mockRejectedValueOnce(
      new Error('private database secret'),
    );
    const r = await call('get', '/dependencies', a).expect(500);
    expect(r.body).toMatchObject({
      code: 'HTTP_500',
      message: 'Internal server error',
    });
    expect(JSON.stringify(r.body)).not.toContain('secret');
  });
  it('rolls back request/audit together and refuses read output when audit fails', async () => {
    const a = await actor(),
      original = service.audit.bind(service),
      before = await db.auditEvent.count({ where: { actorUserId: a.id } });
    vi.spyOn(service, 'audit').mockImplementationOnce(async (...args) => {
      await original(...args);
      throw new Error('synthetic failure');
    });
    await call('post', '/requests', a, input()).expect(500);
    expect(
      await db.privacyReviewRequest.count({ where: { subjectUserId: a.id } }),
    ).toBe(0);
    expect(await db.auditEvent.count({ where: { actorUserId: a.id } })).toBe(
      before,
    );
    vi.restoreAllMocks();
    const r = (await call('post', '/requests', a, input()).expect(201)).body;
    vi.spyOn(service, 'audit').mockRejectedValueOnce(
      new Error('synthetic failure'),
    );
    await call('get', '/requests/' + r.id, a).expect(500);
  });
  it('changes no business/lifecycle data and keeps audit metadata minimal', async () => {
    const a = await actor();
    await workspace(a);
    const before = await state(),
      body = input();
    const r = (await call('post', '/requests', a, body).expect(201)).body;
    await call('post', '/requests', a, body).expect(200);
    await call('get', '/requests', a).expect(200);
    await call('get', '/requests/' + r.id, a).expect(200);
    await summary(a);
    await call('post', '/requests', a, {
      ...body,
      kind: 'EXPORT_REVIEW',
    }).expect(409);
    expect(await state()).toEqual(before);
    const events = await db.auditEvent.findMany({
      where: { actorUserId: a.id, action: { startsWith: 'PRIVACY_' } },
    });
    expect(events).toHaveLength(5);
    for (const e of events) {
      expect(e.workspaceId).toBeNull();
      expect(e.metadata).toEqual(
        e.action === 'PRIVACY_REVIEW_RECEIVED'
          ? { contractVersion: 'CU-BE-014A.1/1', version: 1 }
          : { contractVersion: 'CU-BE-014A.1/1' },
      );
    }
  });
  async function rawCandidate(change = {}, auditChange = {}, force = false) {
    const a = await actor(),
      c = new Client({ connectionString: url });
    await c.connect();
    const id = randomUUID(),
      auditId = randomUUID();
    try {
      await c.query('BEGIN');
      const au = {
        actor: a.id,
        entity: id,
        action: 'PRIVACY_REVIEW_RECEIVED',
        type: 'PrivacyReviewRequest',
        to: 'RECEIVED',
        from: null,
        metadata: JSON.stringify({
          contractVersion: 'CU-BE-014A.1/1',
          version: 1,
        }),
        ...auditChange,
      };
      await c.query(
        'INSERT INTO "AuditEvent" (id,"actorUserId","entityType","entityId",action,"fromStatus","toStatus",metadata) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)',
        [
          auditId,
          au.actor,
          au.type,
          au.entity,
          au.action,
          au.from,
          au.to,
          au.metadata,
        ],
      );
      if (auditChange.shadow) {
        await c.query(
          'CREATE TEMP TABLE "AuditEvent" AS SELECT * FROM public."AuditEvent" WHERE id=$1',
          [auditId],
        );
        await c.query(
          'UPDATE pg_temp."AuditEvent" SET action=\'PRIVACY_REVIEW_RECEIVED\'',
        );
        await c.query('SET LOCAL search_path = pg_temp, public');
      }
      const v = {
        id,
        subjectUserId: a.id,
        clientRequestId: randomUUID(),
        kind: 'CLOSURE_REVIEW',
        intentDigest: intentDigest(a.id, 'CLOSURE_REVIEW'),
        creationAuditId: auditId,
        ...change,
      };
      const keys = Object.keys(v),
        values = Object.values(v);
      const r = await c.query(
        `INSERT INTO "PrivacyReviewRequest" (${keys.map((k) => '"' + k + '"').join(',')}) VALUES (${values.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING *`,
        values,
      );
      if (force)
        await c.query(
          'SET CONSTRAINTS privacy_review_creation_audit IMMEDIATE',
        );
      await c.query('COMMIT');
      return r.rows[0];
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      await c.end();
    }
  }
  it('accepts valid native defaults and enforces the deferred audit at commit', async () => {
    const row = await rawCandidate();
    expect(row.createdAt.getUTCMilliseconds()).toBeGreaterThanOrEqual(0);
    await expect(
      rawCandidate({}, { action: 'WRONG' }, true),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      rawCandidate({}, { entity: randomUUID() }),
    ).rejects.toMatchObject({ code: '23514' });
    const triggers =
      await db.$queryRaw`SELECT tgdeferrable,tginitdeferred,tgenabled::text AS tgenabled FROM pg_trigger WHERE tgname='privacy_review_creation_audit'`;
    expect(triggers).toEqual([
      { tgdeferrable: true, tginitdeferred: true, tgenabled: 'O' },
    ]);
  });
  it.each([
    { kind: 'ERASE' },
    { status: 'COMPLETED' },
    { version: 2 },
    { intentDigest: 'A'.repeat(64) },
    { intentDigest: 'a'.repeat(63) },
    { contractVersion: 'next' },
    { subjectUserId: randomUUID() },
    { creationAuditId: randomUUID() },
    { createdAt: new Date(0) },
    { createdAt: new Date(Date.now() + 3600000) },
    { status: null },
  ])('rejects raw invalid writes %j', async (change) => {
    await expect(rawCandidate(change)).rejects.toMatchObject({
      code: expect.stringMatching(/^235(02|03|14)$/),
    });
  });
  it.each([
    { actor: randomUUID() },
    { type: 'User' },
    { action: 'PRIVACY_REVIEW_READ' },
    { from: 'X' },
    { to: null },
    { metadata: '{}' },
    {
      metadata: '{"contractVersion":"CU-BE-014A.1/1","version":1,"extra":true}',
    },
  ])('rejects mismatched creation audit %j', async (change) => {
    await expect(rawCandidate({}, change)).rejects.toMatchObject({
      code: expect.stringMatching(/^235(03|14)$/),
    });
  });
  it('cannot substitute a temp-table audit through a caller-controlled search path', async () => {
    await expect(
      rawCandidate({}, { action: 'WRONG', shadow: true }),
    ).rejects.toMatchObject({ code: '23514' });
  });
  it('rejects a valid foreign audit actor and duplicate key/audit references in PostgreSQL', async () => {
    const foreign = await actor();
    await expect(rawCandidate({}, { actor: foreign.id })).rejects.toMatchObject(
      { code: '23514' },
    );
    const original = await rawCandidate();
    await expect(
      rawCandidate(
        {
          subjectUserId: original.subjectUserId,
          clientRequestId: original.clientRequestId,
        },
        { actor: original.subjectUserId },
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      rawCandidate({ creationAuditId: original.creationAuditId }),
    ).rejects.toMatchObject({ code: '23505' });
  });
  it('rejects stored well-shaped incorrect intent on replay instead of accepting a digest as authority', async () => {
    const r = await rawCandidate({ intentDigest: 'a'.repeat(64) });
    const session = await db.session.create({
      data: {
        userId: r.subjectUserId,
        refreshTokenHash: randomUUID(),
        tokenFamilyId: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const token = await tokens.sign(r.subjectUserId, session.id);
    await call(
      'post',
      '/requests',
      { token },
      input(r.kind, r.clientRequestId),
    ).expect(409);
  });
  it('preserves the exact floored native default and validates every migration checksum', async () => {
    const [defaultRow] =
      await db.$queryRaw`SELECT pg_get_expr(d.adbin,d.adrelid) AS expression FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid=d.adrelid AND a.attnum=d.adnum WHERE a.attrelid='"PrivacyReviewRequest"'::regclass AND a.attname='createdAt'`;
    expect(defaultRow.expression).toBe(
      "date_trunc('milliseconds'::text, CURRENT_TIMESTAMP)",
    );
    const rows =
      await db.$queryRaw`SELECT migration_name,checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`;
    expect(rows).toHaveLength(15);
    for (const r of rows)
      expect(r.checksum).toBe(
        createHash('sha256')
          .update(
            readFileSync(
              'prisma/migrations/' + r.migration_name + '/migration.sql',
            ),
          )
          .digest('hex'),
      );
  });
  it('rejects raw receipt mutation, deletion and audit/subject deletion', async () => {
    const a = await actor(),
      r = (await call('post', '/requests', a, input()).expect(201)).body;
    for (const sql of [
      'UPDATE "PrivacyReviewRequest" SET version=1 WHERE id=$1::uuid',
      'DELETE FROM "PrivacyReviewRequest" WHERE id=$1::uuid',
    ])
      await expect(db.$executeRawUnsafe(sql, r.id)).rejects.toThrow();
    const row = await db.privacyReviewRequest.findUnique({
      where: { id: r.id },
    });
    await expect(
      db.auditEvent.delete({ where: { id: row.creationAuditId } }),
    ).rejects.toThrow();
    await expect(db.user.delete({ where: { id: a.id } })).rejects.toThrow();
  });
  it('matches the reviewed response and input schema fields without enabling excluded operations', async () => {
    const design = JSON.parse(
      readFileSync(
        'docs/contracts/CU-BE-014A.1-privacy-review.design.openapi.json',
      ),
    );
    const implemented = JSON.parse(
      readFileSync('docs/contracts/privacy-review.openapi.json'),
    );
    for (const name of [
      'CreatePrivacyReviewInput',
      'PrivacyReviewResponse',
      'PrivacyReviewPage',
      'PrivacyDependencySummary',
    ]) {
      const expected = design.components.schemas[name],
        actual = implemented.components.schemas[name];
      expect(actual.additionalProperties).toBe(false);
      expect([...actual.required].sort()).toEqual(
        [...expected.required].sort(),
      );
      expect(Object.keys(actual.properties).sort()).toEqual(
        Object.keys(expected.properties).sort(),
      );
      for (const [field, property] of Object.entries(expected.properties))
        for (const key of ['type', 'format', 'enum', 'pattern', 'nullable'])
          if (property[key] !== undefined)
            expect(actual.properties[field][key]).toEqual(property[key]);
    }
    const ids = Object.values(implemented.paths)
      .flatMap((methods) => Object.values(methods).map((op) => op.operationId))
      .sort();
    expect(ids).toEqual(
      [
        'createPrivacyReviewRequest',
        'listPrivacyReviewRequests',
        'getPrivacyReviewRequest',
        'getPrivacyReviewDependencies',
      ].sort(),
    );
    const a = await actor(),
      body = input(),
      r = (await call('post', '/requests', a, body).expect(201)).body;
    assertSchema(
      design,
      design.components.schemas.CreatePrivacyReviewInput,
      body,
    );
    assertSchema(design, design.components.schemas.PrivacyReviewResponse, r);
    assertSchema(
      design,
      design.components.schemas.PrivacyDependencySummary,
      await summary(a),
    );
    assertSchema(
      design,
      design.components.schemas.PrivacyReviewPage,
      (await call('get', '/requests', a).expect(200)).body,
    );
  });
});
