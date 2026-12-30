import 'reflect-metadata';
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { randomUUID, createHash } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';
import { DatabaseService } from '../dist/database/database.module.js';
import { OwnershipDependenciesService } from '../dist/modules/workspaces/ownership-dependencies.service.js';
import { OwnershipService } from '../dist/modules/workspaces/ownership.service.js';
import { WorkspaceAccess } from '../dist/modules/workspaces/access.js';
import { WorkspacesService } from '../dist/modules/workspaces/workspaces.service.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import { CustomerAuthService } from '../dist/modules/customer-auth/customer-auth.service.js';
import { ManagementAccessTokens } from '../dist/modules/management-auth/access-tokens.js';
import { configureHttp } from '../dist/common/http.js';
const url = process.env.TEST_DATABASE_URL;
const suite =
  url && /^\/circleup_test_be002_[a-f0-9]{32}$/.test(new URL(url).pathname)
    ? describe
    : describe.skip;
suite('R-01 internal ownership preparation on actual PostgreSQL', () => {
  let app, db, service, ownership, access, workspaces, tokens, http;
  const get = async (c) => service.assess(c.context);
  async function actor(status = 'ACTIVE') {
    const u = await db.user.create({
      data: {
        emailNormalized: randomUUID() + '@example.invalid',
        passwordHash: 'synthetic-only',
        status,
        emailVerifiedAt: status === 'ACTIVE' ? new Date() : null,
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
    return {
      id: u.id,
      email: u.emailNormalized,
      context: { userId: u.id, sessionId: s.id, familyId: s.tokenFamilyId },
      token: await tokens.sign(u.id, s.id),
    };
  }
  async function workspace(owner, kind = 'GROUP', name = 'Owned shared') {
    return db.$transaction(async (tx) => {
      const w = await tx.workspace.create({
        data: { kind, name, ownerUserId: owner.id, createdById: owner.id },
      });
      await tx.workspaceMember.create({
        data: { workspaceId: w.id, userId: owner.id, role: 'OWNER' },
      });
      return w;
    });
  }
  async function member(w, u, role = 'MEMBER', status = 'ACTIVE') {
    return db.workspaceMember.create({
      data: { workspaceId: w.id, userId: u.id, role, status },
    });
  }
  async function fixture(kind = 'GROUP') {
    const a = await actor(),
      b = await actor(),
      w = await workspace(a, kind);
    await member(w, b);
    return { a, b, w };
  }
  async function initiate(f) {
    return ownership.initiate(
      f.a.context,
      f.w.id,
      f.b.id,
      new Date(Date.now() + 3600000),
    );
  }
  async function allRows() {
    const rows = await db.$queryRawUnsafe(
        `SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`,
      ),
      snapshot = {};
    for (const { tablename: t } of rows) {
      const r = await db.$queryRawUnsafe(
        'SELECT to_jsonb(t)::text AS row FROM "' + t + '" t ORDER BY 1',
      );
      snapshot[t] = createHash('sha256')
        .update(JSON.stringify(r))
        .digest('hex');
    }
    return snapshot;
  }
  beforeAll(async () => {
    const m = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = m.createNestApplication({ logger: false });
    configureHttp(
      app,
      { CORS_ALLOWED_ORIGINS: ['http://localhost:3001'] },
      { request() {} },
    );
    await app.init();
    db = app.get(DatabaseService);
    service = app.get(OwnershipDependenciesService);
    ownership = app.get(OwnershipService);
    access = app.get(WorkspaceAccess);
    workspaces = app.get(WorkspacesService);
    tokens = app.get(CustomerAccessTokens);
    http = app.getHttpServer();
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    await app?.close();
  });
  it('no shared ownership returns no dependency even with PERSONAL workspace', async () => {
    const a = await actor();
    await workspace(a, 'PERSONAL');
    const x = await get(a);
    expect(x.workspaces).toEqual([]);
    expect(x.executionEnabled).toBe(false);
    expect(x.deactivationAuthorized).toBe(false);
  });
  it('one GROUP dependency includes both nonexecuting choices and minimized eligibility', async () => {
    const f = await fixture(),
      x = await service.assess(f.a.context, {
        proposals: [{ workspaceId: f.w.id, recipientUserId: f.b.id }],
      });
    expect(x.workspaces).toHaveLength(1);
    const w = x.workspaces[0];
    expect(w.kind).toBe('GROUP');
    expect(w.status).toBe('ACTIVE');
    expect(w.transfer.readyToRequest).toBe(true);
    expect(w.retainOwnership).toEqual({
      approvedForFutureTemporaryDeactivation: true,
      ownerOnlyFunctionsUnavailableWhileInactive: true,
      automaticPromotion: false,
    });
    const serialized = JSON.stringify(x);
    expect(serialized).not.toContain(f.b.email);
    expect(serialized).not.toContain(f.b.id);
    expect(serialized).not.toContain('passwordHash');
  });
  it('multiple GROUP/BUSINESS choices are independent and PERSONAL excluded', async () => {
    const a = await actor(),
      b = await actor(),
      g = await workspace(a),
      w = await workspace(a, 'BUSINESS');
    await workspace(a, 'PERSONAL');
    await member(g, b);
    await member(w, b);
    const x = await service.assess(a.context, {
      proposals: [{ workspaceId: g.id, recipientUserId: b.id }],
    });
    expect(x.workspaces).toHaveLength(2);
    expect(
      x.workspaces.find((r) => r.workspaceId === g.id).transfer.readyToRequest,
    ).toBe(true);
    expect(
      x.workspaces.find((r) => r.workspaceId === w.id).transfer
        .recipientProposed,
    ).toBe(false);
    expect(
      x.workspaces.every(
        (r) => r.retainOwnership.approvedForFutureTemporaryDeactivation,
      ),
    ).toBe(true);
    expect(
      await db.ownershipTransfer.count({
        where: { workspaceId: { in: [g.id, w.id] } },
      }),
    ).toBe(0);
  });
  it('a pending request is not consent or completed transfer', async () => {
    const f = await fixture(),
      t = await initiate(f),
      x = await get(f.a);
    expect(x.workspaces[0].pendingTransfer).toMatchObject({
      id: t.id,
      storedStatus: 'PENDING',
      effectiveStatus: 'PENDING',
      completed: false,
    });
    expect(x.workspaces[0].transfer.requestAvailable).toBe(false);
    expect((await service.transfer(f.a.context, f.w.id, t.id)).completed).toBe(
      false,
    );
  });
  it('expired pending request is classified using database time without lazy writes', async () => {
    const f = await fixture(),
      [{ past }] =
        await db.$queryRaw`SELECT clock_timestamp()-interval '1 hour' AS past`,
      t = await db.ownershipTransfer.create({
        data: {
          workspaceId: f.w.id,
          fromUserId: f.a.id,
          toUserId: f.b.id,
          expiresAt: past,
          initiatedAt: new Date(past.getTime() - 3600000),
        },
      });
    const x = await get(f.a);
    expect(x.workspaces[0].pendingTransfer).toMatchObject({
      storedStatus: 'PENDING',
      effectiveStatus: 'EXPIRED',
      completed: false,
    });
    expect(x.workspaces[0].transfer.requestAvailable).toBe(true);
    expect(
      (await db.ownershipTransfer.findUnique({ where: { id: t.id } })).status,
    ).toBe('PENDING');
  });
  it('accepted completion removes current dependency but preserves self transfer history', async () => {
    const f = await fixture(),
      t = await initiate(f);
    await ownership.accept(f.b.context, f.w.id, t.id);
    expect((await get(f.a)).workspaces).toEqual([]);
    const result = await service.transfer(f.a.context, f.w.id, t.id);
    expect(result).toMatchObject({
      storedStatus: 'ACCEPTED',
      completed: true,
      currentlyOwned: false,
      ownershipDependencyStillExists: false,
    });
    expect((await get(f.b)).workspaces[0].currentlyOwned).toBe(true);
    expect(
      await db.workspaceMember.count({
        where: { workspaceId: f.w.id, role: 'OWNER', status: 'ACTIVE' },
      }),
    ).toBe(1);
  });
  it('cancellation stays non-completed and ownership remains', async () => {
    const f = await fixture(),
      t = await initiate(f);
    await ownership.cancel(f.a.context, f.w.id, t.id);
    expect(await service.transfer(f.a.context, f.w.id, t.id)).toMatchObject({
      storedStatus: 'CANCELLED',
      completed: false,
      ownershipDependencyStillExists: true,
    });
    expect((await get(f.a)).workspaces).toHaveLength(1);
  });
  it('approved decline remains non-completed and cannot finalize ownership', async () => {
    const f = await fixture(),
      t = await initiate(f);
    await request(http)
      .post(`/api/v1/workspaces/${f.w.id}/ownership-transfers/${t.id}/decline`)
      .set('Authorization', 'Bearer ' + f.b.token)
      .send({})
      .expect(200);
    expect(
      (await db.ownershipTransfer.findUnique({ where: { id: t.id } })).status,
    ).toBe('DECLINED');
    expect((await service.transfer(f.a.context, f.w.id, t.id)).completed).toBe(
      false,
    );
  });
  it.each(['DEACTIVATED', 'SUSPENDED', 'PENDING_VERIFICATION'])(
    'ineligible %s recipient remains minimized false',
    async (status) => {
      const f = await fixture(),
        u = await actor(status);
      await member(f.w, u);
      const x = await service.assess(f.a.context, {
        proposals: [{ workspaceId: f.w.id, recipientUserId: u.id }],
      });
      expect(x.workspaces[0].transfer.recipientEligible).toBe(false);
      expect(x.workspaces[0].transfer.readyToRequest).toBe(false);
      expect(JSON.stringify(x)).not.toContain(status);
    },
  );
  it('self/nonmember/removed recipients are ineligible using existing helper', async () => {
    const f = await fixture(),
      other = await actor();
    for (const id of [f.a.id, other.id, randomUUID()])
      expect(
        (
          await service.assess(f.a.context, {
            proposals: [{ workspaceId: f.w.id, recipientUserId: id }],
          })
        ).workspaces[0].transfer.recipientEligible,
      ).toBe(false);
    await db.workspaceMember.updateMany({
      where: { workspaceId: f.w.id, userId: f.b.id },
      data: { status: 'REMOVED', removedAt: new Date() },
    });
    expect(
      (
        await service.assess(f.a.context, {
          proposals: [{ workspaceId: f.w.id, recipientUserId: f.b.id }],
        })
      ).workspaces[0].transfer.recipientEligible,
    ).toBe(false);
  });
  it.each(['archive', 'delete'])(
    '%s state is accurately listed without enabling transfers or restoration',
    async (action) => {
      const f = await fixture();
      await workspaces.lifecycle(f.a.context, f.w.id, action);
      const eligibility = vi.spyOn(access, 'eligibleMember');
      let x;
      try {
        x = await service.assess(f.a.context, {
          proposals: [{ workspaceId: f.w.id, recipientUserId: f.b.id }],
        });
        expect(eligibility).not.toHaveBeenCalled();
      } finally {
        eligibility.mockRestore();
      }
      expect(x.workspaces[0].status).toBe(
        action === 'archive' ? 'ARCHIVED' : 'DELETED',
      );
      expect(x.workspaces[0].transfer.contextAllowsInitiation).toBe(false);
      expect(x.workspaces[0].transfer.recipientProposed).toBe(true);
      expect(x.workspaces[0].transfer.recipientEligible).toBe(false);
      expect(x.workspaces[0].transfer.readyToRequest).toBe(false);
      expect(
        (await db.workspace.findUnique({ where: { id: f.w.id } })).status,
      ).toBe(x.workspaces[0].status);
    },
  );
  it('cannot query another account dependencies through proposals or forged session identity', async () => {
    const f = await fixture(),
      other = await actor();
    await expect(
      service.assess(other.context, {
        proposals: [{ workspaceId: f.w.id, recipientUserId: f.b.id }],
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.assess({ ...other.context, userId: f.a.id }),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      service.assess({ ...f.a.context, familyId: randomUUID() }),
    ).rejects.toMatchObject({ status: 401 });
  });
  it('foreign workspace/transfer pairs and recipient history reads are denied', async () => {
    const f = await fixture(),
      g = await fixture(),
      t = await initiate(f);
    await expect(
      service.transfer(g.a.context, g.w.id, t.id),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.transfer(f.b.context, f.w.id, t.id),
    ).rejects.toMatchObject({ status: 404 });
  });
  it('staff same-email identities and management tokens never authorize self preparation', async () => {
    const f = await fixture(),
      [{ now }] =
        await db.$queryRaw`SELECT date_trunc('milliseconds',clock_timestamp()) AS now`,
      staff = await db.managementStaff.create({
        data: {
          emailNormalized: f.a.email,
          role: 'ADMIN',
          status: 'ACTIVE',
          emailVerifiedAt: now,
          mfaEnrolledAt: now,
          mustChangePassword: false,
          credential: { create: { passwordHash: 'synthetic-staff' } },
        },
      }),
      s = await db.managementSession.create({
        data: {
          staffId: staff.id,
          refreshTokenHash: randomUUID(),
          tokenFamilyId: randomUUID(),
          mfaVerifiedAt: now,
          expiresAt: new Date(Date.now() + 3600000),
        },
      });
    await expect(
      service.assess({
        userId: staff.id,
        sessionId: s.id,
        familyId: s.tokenFamilyId,
      }),
    ).rejects.toMatchObject({ status: 401 });
    const token = await app.get(ManagementAccessTokens).sign(staff.id, s.id);
    await expect(
      app.get(CustomerAuthService).authenticate(token),
    ).rejects.toThrow();
    expect((await get(f.a)).workspaces[0].workspaceId).toBe(f.w.id);
  });
  it('unauthorized/inactive/revoked customer contexts are denied', async () => {
    const f = await fixture();
    await db.session.update({
      where: { id: f.a.context.sessionId },
      data: { revokedAt: new Date() },
    });
    await expect(get(f.a)).rejects.toMatchObject({ status: 401 });
    const u = await actor('DEACTIVATED');
    await expect(get(u)).rejects.toMatchObject({ status: 401 });
  });
  it('assessments cause zero table mutations: no audit, promotion, status/session/counter change', async () => {
    const f = await fixture(),
      t = await initiate(f),
      before = await allRows();
    await get(f.a);
    await service.assess(f.a.context, {
      proposals: [{ workspaceId: f.w.id, recipientUserId: f.b.id }],
    });
    await service.transfer(f.a.context, f.w.id, t.id);
    expect(await allRows()).toEqual(before);
  });
  it('a stale assessment never completes a transfer; fresh assessment reflects concurrent acceptance', async () => {
    const f = await fixture(),
      t = await initiate(f),
      old = await get(f.a);
    const [snapshot] = await Promise.all([
      get(f.a),
      ownership.accept(f.b.context, f.w.id, t.id),
    ]);
    expect([0, 1]).toContain(snapshot.workspaces.length);
    expect(old.deactivationAuthorized).toBe(false);
    expect(old.workspaces[0].pendingTransfer.completed).toBe(false);
    expect((await get(f.a)).workspaces).toEqual([]);
    expect((await service.transfer(f.a.context, f.w.id, t.id)).completed).toBe(
      true,
    );
    expect(
      await db.workspaceMember.count({
        where: { workspaceId: f.w.id, role: 'OWNER', status: 'ACTIVE' },
      }),
    ).toBe(1);
  });
  it('current pointer, rather than historical OWNER role or invitations, selects dependencies', async () => {
    const f = await fixture(),
      other = await actor();
    await member(f.w, other, 'ADMIN');
    expect((await get(other)).workspaces).toEqual([]);
    expect((await get(f.b)).workspaces).toEqual([]);
  });
  it('a completed historical transfer does not erase ownership transferred back later', async () => {
    const f = await fixture(),
      first = await initiate(f);
    await ownership.accept(f.b.context, f.w.id, first.id);
    const back = await ownership.initiate(
      f.b.context,
      f.w.id,
      f.a.id,
      new Date(Date.now() + 3600000),
    );
    await ownership.accept(f.a.context, f.w.id, back.id);
    expect(await service.transfer(f.a.context, f.w.id, first.id)).toMatchObject(
      {
        completed: true,
        currentlyOwned: true,
        ownershipDependencyStillExists: true,
      },
    );
    expect((await get(f.a)).workspaces).toHaveLength(1);
  });
  it('retries an actual concurrent owner change and returns a fresh complete dependency set', async () => {
    const f = await fixture(),
      t = await initiate(f),
      original = access.scope.bind(access);
    let release,
      entered,
      paused = false;
    const barrier = new Promise((resolve) => {
        entered = resolve;
      }),
      resume = new Promise((resolve) => {
        release = resolve;
      });
    const spy = vi
      .spyOn(access, 'scope')
      .mockImplementation(async (tx, c, id, ...rest) => {
        if (c.userId === f.a.id && !paused) {
          paused = true;
          entered();
          await resume;
        }
        return original(tx, c, id, ...rest);
      });
    const transactions = vi.spyOn(db, '$transaction');
    try {
      const pending = get(f.a);
      await barrier;
      await ownership.accept(f.b.context, f.w.id, t.id);
      release();
      const result = await pending;
      expect(result.workspaces).toEqual([]);
      expect(
        transactions.mock.calls.filter(
          (args) => args[1]?.isolationLevel === 'RepeatableRead',
        ),
      ).toHaveLength(2);
      expect(
        await db.workspaceMember.count({
          where: { workspaceId: f.w.id, status: 'ACTIVE', role: 'OWNER' },
        }),
      ).toBe(1);
    } finally {
      release();
      spy.mockRestore();
      transactions.mockRestore();
    }
  });
});
