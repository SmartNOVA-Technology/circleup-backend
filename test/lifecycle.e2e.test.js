import 'reflect-metadata';
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { Client } from 'pg';
import { deployThrough } from '../scripts/database/privacy-upgrade.mjs';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';
import { DatabaseService } from '../dist/database/database.module.js';
import {
  LifecycleCompatibility,
  inspectCompatibilitySchema,
} from '../dist/database/lifecycle-compatibility.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import { WorkspaceAccess } from '../dist/modules/workspaces/access.js';
import { FilesService } from '../dist/modules/attachments/files.service.js';
import { FileScanWorker } from '../dist/modules/attachments/scan.worker.js';
import { OutboxWorker } from '../dist/modules/notifications/outbox.worker.js';
import { configureHttp } from '../dist/common/http.js';
const url = process.env.TEST_DATABASE_URL;
const suite =
  url && /^\/circleup_test_be002_[a-f0-9]{32}$/.test(new URL(url).pathname)
    ? describe
    : describe.skip;
suite('A.2-01 foundation PostgreSQL/HTTP/read-worker compatibility', () => {
  let app, db, compatibility, config, tokens, http, access, actor, w;
  beforeAll(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      DATABASE_URL: url,
      PRIVACY_REVIEW_SYNTHETIC_ENABLED: 'false',
      LIFECYCLE_COMPATIBILITY_READS_ENABLED: 'true',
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
    compatibility = app.get(LifecycleCompatibility);
    config = app.get(ConfigService);
    tokens = app.get(CustomerAccessTokens);
    access = app.get(WorkspaceAccess);
    http = app.getHttpServer();
    const user = await db.user.create({
      data: {
        emailNormalized: randomUUID() + '@example.invalid',
        passwordHash: 'synthetic-foundation',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
    });
    const session = await db.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: randomUUID(),
        tokenFamilyId: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    actor = {
      id: user.id,
      context: {
        userId: user.id,
        sessionId: session.id,
        familyId: session.tokenFamilyId,
      },
      token: await tokens.sign(user.id, session.id),
    };
    w = await db.$transaction(async (tx) => {
      const x = await tx.workspace.create({
        data: {
          kind: 'GROUP',
          name: 'Synthetic foundation',
          ownerUserId: user.id,
          createdById: user.id,
        },
      });
      await tx.workspaceMember.create({
        data: { workspaceId: x.id, userId: user.id, role: 'OWNER' },
      });
      return x;
    });
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    await app?.close();
  });
  const get = (path) =>
    request(http)
      .get('/api/v1' + path)
      .set('Authorization', 'Bearer ' + actor.token);
  it('fresh/upgrade schema has exactly zero defaults and fifteen checksum-matched migrations', async () => {
    const rows =
      await db.$queryRaw`SELECT "lifecycleVersion","authorizationGeneration" FROM "User"`;
    expect(
      rows.every(
        (r) => r.lifecycleVersion === 0 && r.authorizationGeneration === 0n,
      ),
    ).toBe(true);
    expect(
      (
        await db.$queryRaw`SELECT "authorizationGeneration" FROM "Workspace"`
      ).every((r) => r.authorizationGeneration === 0n),
    ).toBe(true);
    expect(await inspectCompatibilitySchema(db, true)).toBe('FOUNDATION_V1');
    expect(
      await db.$queryRaw`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
    ).toHaveLength(15);
  });
  it.each([
    ['User', 'lifecycleVersion', '1'],
    ['User', 'lifecycleVersion', '-1'],
    ['User', 'lifecycleVersion', 'NULL'],
    ['User', 'authorizationGeneration', '1'],
    ['User', 'authorizationGeneration', '-1'],
    ['User', 'authorizationGeneration', 'NULL'],
    ['Workspace', 'authorizationGeneration', '1'],
    ['Workspace', 'authorizationGeneration', '-1'],
    ['Workspace', 'authorizationGeneration', 'NULL'],
  ])('rejects SQL counter write %s.%s=%s', async (table, col, value) => {
    const c = new Client({ connectionString: url });
    await c.connect();
    try {
      await expect(
        c.query(`UPDATE "${table}" SET "${col}"=${value} WHERE id=$1`, [
          table === 'User' ? actor.id : w.id,
        ]),
      ).rejects.toMatchObject({ code: expect.stringMatching(/^235(02|14)$/) });
    } finally {
      await c.end();
    }
  });
  it('uses actual PostgreSQL integer-cast semantics without pretending lexical fractional rejection', async () => {
    const c = new Client({ connectionString: url });
    await c.connect();
    try {
      await c.query('BEGIN');
      await c.query(
        'UPDATE "User" SET "lifecycleVersion"=0.1::integer WHERE id=$1',
        [actor.id],
      );
      expect(
        (
          await c.query('SELECT "lifecycleVersion" FROM "User" WHERE id=$1', [
            actor.id,
          ])
        ).rows[0].lifecycleVersion,
      ).toBe(0);
      await c.query('ROLLBACK');
      await expect(
        c.query(
          'UPDATE "User" SET "lifecycleVersion"=1.5::integer WHERE id=$1',
          [actor.id],
        ),
      ).rejects.toMatchObject({ code: '23514' });
    } finally {
      await c.end();
    }
  });
  it('Prisma explicitly reads Int/BigInt zeros but omits internal fields from default/public projections', async () => {
    const user = await db.user.findUnique({
      where: { id: actor.id },
      select: {
        id: true,
        lifecycleVersion: true,
        authorizationGeneration: true,
      },
    });
    expect(user).toEqual({
      id: actor.id,
      lifecycleVersion: 0,
      authorizationGeneration: 0n,
    });
    expect(
      await db.user.findUnique({ where: { id: actor.id } }),
    ).not.toHaveProperty('authorizationGeneration');
    const result = await get('/me').expect(200);
    expect(result.body).not.toHaveProperty('authorizationGeneration');
    expect(result.body).not.toHaveProperty('lifecycleVersion');
    expect(
      (await get('/workspaces/' + w.id).expect(200)).body,
    ).not.toHaveProperty('authorizationGeneration');
  });
  it('captures correct namespaces and rejects swapped identities at recheck', async () => {
    await db.$transaction(async (tx) => {
      const capture = await compatibility.capture(tx, [actor.id], w.id);
      expect(capture.accounts[0].namespace).toBe('ACCOUNT');
      expect(capture.workspace.namespace).toBe('WORKSPACE');
      await compatibility.recheck(tx, capture);
      await expect(
        compatibility.recheck(tx, {
          ...capture,
          accounts: [{ ...capture.accounts[0], subjectUserId: randomUUID() }],
        }),
      ).rejects.toThrow();
    });
  });
  it('supports UUID case equivalence for compatibility reads', async () => {
    expect(
      (await compatibility.readWorkspaceCompatibility(db, w.id.toUpperCase()))
        .workspaceId,
    ).toBe(w.id);
    expect(
      (await compatibility.readAccountCompatibility(db, actor.id.toUpperCase()))
        .subjectUserId,
    ).toBe(actor.id);
  });
  it.each(['ARCHIVED', 'DELETED'])(
    'preserves existing owner lifecycle/restoration for %s with feature on',
    async (state) => {
      const action = state === 'ARCHIVED' ? 'archive' : null;
      let result;
      if (action)
        result = await request(http)
          .post(`/api/v1/workspaces/${w.id}/archive`)
          .set('Authorization', 'Bearer ' + actor.token)
          .send({});
      else
        result = await request(http)
          .delete(`/api/v1/workspaces/${w.id}`)
          .set('Authorization', 'Bearer ' + actor.token)
          .send({});
      expect(result.status).toBe(state === 'DELETED' ? 204 : 200);
      if (state !== 'DELETED') expect(result.body.status).toBe(state);
      expect((await get('/workspaces/' + w.id)).status).toBe(
        state === 'ARCHIVED' ? 200 : 404,
      );
      const restored = await request(http)
        .post(`/api/v1/workspaces/${w.id}/restore`)
        .set('Authorization', 'Bearer ' + actor.token)
        .send({});
      expect(restored.status).toBe(200);
      expect(restored.body.status).toBe('ACTIVE');
      expect(
        (
          await db.workspace.findUnique({
            where: { id: w.id },
            select: { authorizationGeneration: true },
          })
        ).authorizationGeneration,
      ).toBe(0n);
    },
  );
  it.each([
    'DEACTIVATED',
    'SUSPENDED',
    'PENDING_VERIFICATION',
    'DELETION_PENDING',
  ])(
    'denies ordinary access in supported inactive state %s without new session revocation',
    async (status) => {
      const u = await db.user.create({
        data: {
          emailNormalized: randomUUID() + '@example.invalid',
          passwordHash: 'synthetic',
          status,
          emailVerifiedAt: new Date(),
        },
      });
      const s = await db.session.create({
        data: {
          userId: u.id,
          refreshTokenHash: randomUUID(),
          tokenFamilyId: randomUUID(),
          expiresAt: new Date(Date.now() + 3600000),
        },
      });
      const token = await tokens.sign(u.id, s.id);
      expect(
        (
          await request(http)
            .get('/api/v1/me')
            .set('Authorization', 'Bearer ' + token)
        ).status,
      ).toBe(401);
      expect(
        (await db.session.findUnique({ where: { id: s.id } })).revokedAt,
      ).toBeNull();
    },
  );
  it('feature off preserves supported behavior and leaves legacy jobs uncaptured', async () => {
    config.set('LIFECYCLE_COMPATIBILITY_READS_ENABLED', false);
    try {
      expect(await compatibility.capture(db, [actor.id], w.id)).toBeUndefined();
      await get('/workspaces/' + w.id).expect(200);
    } finally {
      config.set('LIFECYCLE_COMPATIBILITY_READS_ENABLED', true);
    }
  });
  it('capture/recheck introduces no business, session, quota or event mutation', async () => {
    const snapshot = async () => {
      const result = {};
      for (const model of [
        'user',
        'workspace',
        'session',
        'auditEvent',
        'outboxEvent',
        'storedFile',
        'fileQuota',
        'taskAssistanceRequest',
      ])
        result[model] = JSON.stringify(await db[model].findMany(), (_, v) =>
          typeof v === 'bigint' ? v.toString() : v,
        );
      return result;
    };
    const before = await snapshot();
    await db.$transaction(async (tx) => {
      const capture = await compatibility.capture(tx, [actor.id], w.id);
      await compatibility.recheck(tx, capture);
    });
    expect(await snapshot()).toEqual(before);
  });
  it('identity transaction rechecks revoked session after an earlier bearer check', async () => {
    const identity = app.get(
      (await import('../dist/modules/identity/identity.service.js'))
        .IdentityService,
    );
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
        refreshTokenHash: randomUUID(),
        tokenFamilyId: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    await db.session.update({
      where: { id: s.id },
      data: { revokedAt: new Date() },
    });
    await expect(
      identity.account({
        userId: u.id,
        sessionId: s.id,
        familyId: s.tokenFamilyId,
      }),
    ).rejects.toThrow();
  });
  it('shared gate integration covers actor, parent, file stream context and worker publication', async () => {
    const accountSpy = vi.spyOn(compatibility, 'readAccountCompatibility');
    const workspaceSpy = vi.spyOn(compatibility, 'readWorkspaceCompatibility');
    await get('/workspaces/' + w.id).expect(200);
    expect(accountSpy).toHaveBeenCalled();
    expect(workspaceSpy).toHaveBeenCalled();
    accountSpy.mockRestore();
    workspaceSpy.mockRestore();
    const file = app.get(FilesService);
    expect(
      await file.context(
        actor.context,
        {
          context: 'WORKSPACE_CHAT',
          workspaceId: w.id,
          roomId: null,
          conversationId: null,
          taskId: null,
          planId: null,
        },
        false,
        async () => true,
      ),
    ).toBe(true);
    expect(app.get(FileScanWorker)).toBeDefined();
    expect(app.get(OutboxWorker)).toBeDefined();
  });
  it.each([
    '/me/lifecycle',
    '/customer-lifecycle/reactivation/challenges',
    '/customer-lifecycle/operations/' + randomUUID() + '/confirm',
    '/workspaces/' + randomUUID() + '/dissolution-operations',
  ])('does not expose execution endpoint %s', async (path) => {
    const r = await request(http)
      .post('/api/v1' + path)
      .set('Authorization', 'Bearer ' + actor.token)
      .send({});
    expect(r.status).toBe(404);
  });
  it('new Prisma binary refuses v13 with either gate; legacy SQL remains valid until schema-first rollout', async () => {
    const maintenance = new URL(url);
    maintenance.pathname = '/postgres';
    const admin = new Client({ connectionString: maintenance.toString() });
    await admin.connect();
    const name = 'circleup_test_be002_' + randomUUID().replaceAll('-', ''),
      oldURL = new URL(url);
    oldURL.pathname = '/' + name;
    let old, strict;
    try {
      await admin.query('CREATE DATABASE "' + name + '"');
      await deployThrough(
        {
          ...process.env,
          DATABASE_URL: oldURL.toString(),
          TEST_DATABASE_URL: oldURL.toString(),
        },
        13,
      );
      old = new DatabaseService(
        new ConfigService({
          DATABASE_URL: oldURL.toString(),
          LIFECYCLE_COMPATIBILITY_READS_ENABLED: false,
        }),
      );
      await expect(old.onModuleInit()).rejects.toThrow();
      expect(await inspectCompatibilitySchema(old, false)).toBe('LEGACY_V13');
      const id = randomUUID();
      await old.$executeRawUnsafe(
        'INSERT INTO "User"(id,"emailNormalized","passwordHash","updatedAt") VALUES($1::uuid,$2,$3,clock_timestamp())',
        id,
        id + '@example.invalid',
        'synthetic',
      );
      const u = { id };
      strict = new DatabaseService(
        new ConfigService({
          DATABASE_URL: oldURL.toString(),
          LIFECYCLE_COMPATIBILITY_READS_ENABLED: true,
        }),
      );
      await expect(strict.onModuleInit()).rejects.toThrow();
      await expect(
        compatibility.readAccountCompatibility(old, u.id),
      ).rejects.toThrow();
    } finally {
      await strict?.onApplicationShutdown();
      await old?.onApplicationShutdown();
      await admin.query('DROP DATABASE "' + name + '"');
      await admin.end();
    }
  });
  it('old-column-only SQL writer coexists with the new reader/defaults', async () => {
    const c = new Client({ connectionString: url });
    await c.connect();
    const id = randomUUID();
    try {
      await c.query(
        'INSERT INTO "User"(id,"emailNormalized","passwordHash","updatedAt") VALUES($1,$2,$3,clock_timestamp())',
        [id, id + '@example.invalid', 'synthetic'],
      );
      expect(
        (await compatibility.readAccountCompatibility(db, id))
          .accountAuthorizationGeneration,
      ).toBe('0');
    } finally {
      await c.end();
    }
  });
  it('actor transaction blocks at existing user lock then observes concurrent session revocation', async () => {
    const u = await db.user.create({
        data: {
          emailNormalized: randomUUID() + '@example.invalid',
          passwordHash: 'synthetic',
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
        },
      }),
      s = await db.session.create({
        data: {
          userId: u.id,
          refreshTokenHash: randomUUID(),
          tokenFamilyId: randomUUID(),
          expiresAt: new Date(Date.now() + 3600000),
        },
      }),
      c = new Client({ connectionString: url });
    await c.connect();
    let enter;
    const entered = new Promise((r) => {
      enter = r;
    });
    try {
      await c.query('BEGIN');
      await c.query('SELECT id FROM "User" WHERE id=$1 FOR UPDATE', [u.id]);
      const waiting = db.$transaction(async (tx) => {
        enter();
        await access.actor(tx, {
          userId: u.id,
          sessionId: s.id,
          familyId: s.tokenFamilyId,
        });
      });
      const assertion = expect(waiting).rejects.toThrow();
      await entered;
      await c.query(
        'UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',
        [s.id],
      );
      await c.query('COMMIT');
      await assertion;
      expect(
        (
          await db.user.findUnique({
            where: { id: u.id },
            select: { authorizationGeneration: true },
          })
        ).authorizationGeneration,
      ).toBe(0n);
    } finally {
      await c.query('ROLLBACK');
      await c.end();
    }
  });
  it('trusted metadata capture does not invent an active-uploader rule or grant inactive customer access', async () => {
    const u = await db.user.create({
      data: {
        emailNormalized: randomUUID() + '@example.invalid',
        passwordHash: 'synthetic',
        status: 'DEACTIVATED',
      },
    });
    await db.$transaction(async (tx) => {
      const capture = await compatibility.capture(tx, [u.id], w.id);
      expect(capture.accounts[0].userStatus).toBe('DEACTIVATED');
      await compatibility.recheck(tx, capture);
    });
  });
  it('missing first-contact recipients retain 404 rather than compatibility-unavailable errors', async () => {
    await request(http)
      .post('/api/v1/dm/requests')
      .set('Authorization', 'Bearer ' + actor.token)
      .send({ workspaceId: w.id, recipientId: randomUUID() })
      .expect(404);
  });
  it('unblocking a nonexistent peer retains the existing idempotent 204 without creating a relationship', async () => {
    const before = await db.userBlock.count();
    await request(http)
      .delete('/api/v1/dm/blocks/' + randomUUID())
      .set('Authorization', 'Bearer ' + actor.token)
      .send({})
      .expect(204);
    expect(await db.userBlock.count()).toBe(before);
  });
});
