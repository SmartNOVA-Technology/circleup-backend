import 'reflect-metadata';
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';
import { DatabaseService } from '../dist/database/database.module.js';
import { OwnershipService } from '../dist/modules/workspaces/ownership.service.js';
import { OwnershipDependenciesService } from '../dist/modules/workspaces/ownership-dependencies.service.js';
import { WorkspaceAccess } from '../dist/modules/workspaces/access.js';
import { WorkspaceEvents } from '../dist/modules/workspaces/events.js';
import { WorkspacesService } from '../dist/modules/workspaces/workspaces.service.js';
import { MembershipService } from '../dist/modules/workspaces/membership.service.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import { ManagementAccessTokens } from '../dist/modules/management-auth/access-tokens.js';
import { OutboxWorker } from '../dist/modules/notifications/outbox.worker.js';
import { configureHttp } from '../dist/common/http.js';
const url = process.env.TEST_DATABASE_URL;
const suite =
  url && /^\/circleup_test_be002_[a-f0-9]{32}$/.test(new URL(url).pathname)
    ? describe
    : describe.skip;
suite(
  'CU-BE-OWNERSHIP-DECLINE-001 actual PostgreSQL / HTTP / concurrency',
  () => {
    let app,
      db,
      ownership,
      dependencies,
      access,
      events,
      workspaces,
      membership,
      tokens,
      http;
    async function now() {
      return (
        await db.$queryRaw`SELECT date_trunc('milliseconds',clock_timestamp()) AS now`
      )[0].now;
    }
    async function actor() {
      const u = await db.user.create({
          data: {
            emailNormalized: randomUUID() + '@example.invalid',
            passwordHash: 'synthetic-only',
            status: 'ACTIVE',
            emailVerifiedAt: await now(),
          },
        }),
        s = await db.session.create({
          data: {
            userId: u.id,
            refreshTokenHash: randomUUID(),
            tokenFamilyId: randomUUID(),
            expiresAt: new Date(+(await now()) + 3600000),
          },
        });
      return {
        ...u,
        context: { userId: u.id, sessionId: s.id, familyId: s.tokenFamilyId },
        token: await tokens.sign(u.id, s.id),
      };
    }
    async function fixture(kind = 'GROUP') {
      const a = await actor(),
        b = await actor(),
        admin = await actor(),
        other = await actor(),
        w = await db.$transaction(async (tx) => {
          const x = await tx.workspace.create({
            data: {
              kind,
              name: 'Synthetic decline workspace',
              ownerUserId: a.id,
              createdById: a.id,
            },
          });
          for (const [u, role] of [
            [a, 'OWNER'],
            [b, 'MEMBER'],
            [admin, 'ADMIN'],
            [other, 'MEMBER'],
          ]) {
            if (kind === 'PERSONAL' && u !== a) continue;
            await tx.workspaceMember.create({
              data: { workspaceId: x.id, userId: u.id, role },
            });
          }
          return x;
        });
      return { a, b, admin, other, w };
    }
    const base = (f) => `/api/v1/workspaces/${f.w.id}/ownership-transfers`;
    const decline = (f, t, u = f.b, body = {}) =>
      request(http)
        .post(base(f) + '/' + t.id + '/decline')
        .set('Authorization', 'Bearer ' + u.token)
        .send(body);
    async function initiate(f, to = f.b) {
      return ownership.initiate(
        f.a.context,
        f.w.id,
        to.id,
        new Date(+(await now()) + 3600000),
      );
    }
    async function expired(f, offset = -1000) {
      const at = await now();
      return db.ownershipTransfer.create({
        data: {
          workspaceId: f.w.id,
          fromUserId: f.a.id,
          toUserId: f.b.id,
          initiatedAt: new Date(+at - 3600000),
          expiresAt: new Date(+at + offset),
        },
      });
    }
    async function state(t) {
      return db.ownershipTransfer.findUniqueOrThrow({ where: { id: t.id } });
    }
    async function assertOwner(f, owner = f.a) {
      const w = await db.workspace.findUniqueOrThrow({ where: { id: f.w.id } });
      expect(w.ownerUserId).toBe(owner.id);
      const owners = await db.workspaceMember.findMany({
        where: { workspaceId: f.w.id, role: 'OWNER', status: 'ACTIVE' },
      });
      expect(owners).toHaveLength(1);
      expect(owners[0].userId).toBe(owner.id);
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
      ownership = app.get(OwnershipService);
      dependencies = app.get(OwnershipDependenciesService);
      access = app.get(WorkspaceAccess);
      events = app.get(WorkspaceEvents);
      workspaces = app.get(WorkspacesService);
      membership = app.get(MembershipService);
      tokens = app.get(CustomerAccessTokens);
      http = app.getHttpServer();
    });
    afterAll(async () => {
      await app?.close();
    });
    it('upgrades all four historical statuses without field backfill and applies exactly fifteen checksummed migrations', async () => {
      const fixtures = await db.workspace.findMany({
        where: { name: 'Synthetic migration-14 transfer' },
        include: { transfers: true },
      });
      expect(fixtures.map((x) => x.transfers[0].status).sort()).toEqual([
        'ACCEPTED',
        'CANCELLED',
        'EXPIRED',
        'PENDING',
      ]);
      const history =
        await db.$queryRaw`SELECT migration_name,checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`;
      expect(history).toHaveLength(15);
      const { createHash } = await import('node:crypto');
      for (const m of history)
        expect(
          createHash('sha256')
            .update(
              readFileSync(
                'prisma/migrations/' + m.migration_name + '/migration.sql',
              ),
            )
            .digest('hex'),
        ).toBe(m.checksum);
    });
    it.each(['GROUP', 'BUSINESS'])(
      'eligible recipient declines %s with immutable owner/recipient roles and audit',
      async (kind) => {
        const f = await fixture(kind),
          t = await initiate(f),
          before = await db.workspace.findUnique({ where: { id: f.w.id } });
        const r = await decline(f, t).expect(200);
        expect(r.body).toMatchObject({
          id: t.id,
          status: 'DECLINED',
          acceptedAt: null,
        });
        expect(Object.keys(r.body).sort()).toEqual(
          [
            'id',
            'workspaceId',
            'fromUserId',
            'toUserId',
            'status',
            'initiatedAt',
            'acceptedAt',
            'expiresAt',
          ].sort(),
        );
        await assertOwner(f);
        expect(
          await db.workspace.findUnique({ where: { id: f.w.id } }),
        ).toEqual(before);
        expect(
          (
            await db.workspaceMember.findUnique({
              where: {
                workspaceId_userId: { workspaceId: f.w.id, userId: f.b.id },
              },
            })
          ).role,
        ).toBe('MEMBER');
        const audit = await db.auditEvent.findMany({
          where: { entityId: t.id, action: 'OWNERSHIP_TRANSFER_DECLINED' },
        });
        expect(audit).toHaveLength(1);
        expect(audit[0]).toMatchObject({
          actorUserId: f.b.id,
          workspaceId: f.w.id,
          fromStatus: 'PENDING',
          toStatus: 'DECLINED',
          metadata: {},
        });
      },
    );
    it.each(['a', 'admin', 'other'])(
      '%s cannot substitute for designated recipient consent',
      async (key) => {
        const f = await fixture(),
          t = await initiate(f);
        await decline(f, t, f[key]).expect(404);
        expect((await state(t)).status).toBe('PENDING');
        await assertOwner(f);
      },
    );
    it('designated ADMIN can decline without changing their existing role', async () => {
      const f = await fixture();
      await db.workspaceMember.update({
        where: { workspaceId_userId: { workspaceId: f.w.id, userId: f.b.id } },
        data: { role: 'ADMIN' },
      });
      const t = await initiate(f);
      await decline(f, t).expect(200);
      expect(
        (
          await db.workspaceMember.findUnique({
            where: {
              workspaceId_userId: { workspaceId: f.w.id, userId: f.b.id },
            },
          })
        ).role,
      ).toBe('ADMIN');
      await assertOwner(f);
    });
    it('a permitted replay after a newer accepted transfer preserves the new owner', async () => {
      const f = await fixture(),
        t = await initiate(f);
      await decline(f, t).expect(200);
      const next = await initiate(f);
      await ownership.accept(f.b.context, f.w.id, next.id);
      await decline(f, t).expect(200);
      await assertOwner(f, f.b);
      expect((await state(t)).status).toBe('DECLINED');
      expect(
        await db.auditEvent.count({
          where: { entityId: t.id, action: 'OWNERSHIP_TRANSFER_DECLINED' },
        }),
      ).toBe(1);
    });
    it('an authorized DECLINED replay remains terminal after its original expiry', async () => {
      const f = await fixture(),
        t = await expired(f, 1000);
      await decline(f, t).expect(200);
      await db.$queryRaw`SELECT pg_sleep(GREATEST(0,extract(epoch FROM (${t.expiresAt}::timestamptz-clock_timestamp())))::double precision)::text`;
      await decline(f, t).expect(200);
      expect((await state(t)).status).toBe('DECLINED');
      await assertOwner(f);
    });
    it('foreign customer cannot discover or decline a transfer', async () => {
      const f = await fixture(),
        t = await initiate(f),
        foreign = await actor();
      await decline(f, t, foreign).expect(404);
      expect((await state(t)).status).toBe('PENDING');
    });
    it('independent same-email management identity/JWT cannot decline', async () => {
      const f = await fixture(),
        t = await initiate(f),
        at = await now(),
        staff = await db.managementStaff.create({
          data: {
            emailNormalized: f.b.emailNormalized,
            role: 'ADMIN',
            status: 'ACTIVE',
            emailVerifiedAt: at,
            mfaEnrolledAt: at,
            mustChangePassword: false,
            credential: { create: { passwordHash: 'synthetic' } },
          },
        }),
        s = await db.managementSession.create({
          data: {
            staffId: staff.id,
            refreshTokenHash: randomUUID(),
            tokenFamilyId: randomUUID(),
            mfaVerifiedAt: at,
            expiresAt: new Date(+at + 3600000),
          },
        }),
        token = await app.get(ManagementAccessTokens).sign(staff.id, s.id);
      await decline(f, t, { token }).expect(401);
      await expect(
        ownership.decline(
          { userId: staff.id, sessionId: s.id, familyId: s.tokenFamilyId },
          f.w.id,
          t.id,
        ),
      ).rejects.toMatchObject({ status: 401 });
      expect((await state(t)).status).toBe('PENDING');
    });
    it('requires verified current session and rejects revoked or forged family contexts', async () => {
      const f = await fixture(),
        t = await initiate(f);
      await expect(
        ownership.decline(
          { ...f.b.context, familyId: randomUUID() },
          f.w.id,
          t.id,
        ),
      ).rejects.toMatchObject({ status: 401 });
      await db.session.update({
        where: { id: f.b.context.sessionId },
        data: { revokedAt: await now() },
      });
      await decline(f, t).expect(401);
    });
    it.each(['DEACTIVATED', 'SUSPENDED', 'PENDING_VERIFICATION'])(
      'ineligible %s customer is refused',
      async (status) => {
        const f = await fixture(),
          t = await initiate(f);
        await db.user.update({ where: { id: f.b.id }, data: { status } });
        await decline(f, t).expect(401);
        expect((await state(t)).status).toBe('PENDING');
      },
    );
    it('unverified and removed recipients are refused transactionally', async () => {
      const f = await fixture(),
        t = await initiate(f);
      await db.user.update({
        where: { id: f.b.id },
        data: { emailVerifiedAt: null, status: 'PENDING_VERIFICATION' },
      });
      await decline(f, t).expect(401);
      await db.user.update({
        where: { id: f.b.id },
        data: { emailVerifiedAt: await now(), status: 'ACTIVE' },
      });
      await membership.remove(
        f.a.context,
        f.w.id,
        (
          await db.workspaceMember.findUnique({
            where: {
              workspaceId_userId: { workspaceId: f.w.id, userId: f.b.id },
            },
          })
        ).id,
      );
      await decline(f, t).expect(404);
    });
    it('rejects invalid, foreign and mismatched workspace/transfer IDs safely', async () => {
      const f = await fixture(),
        g = await fixture(),
        t = await initiate(f);
      await request(http)
        .post('/api/v1/workspaces/bad/ownership-transfers/' + t.id + '/decline')
        .set('Authorization', 'Bearer ' + f.b.token)
        .send({})
        .expect(400);
      await decline({ ...f, w: g.w }, t).expect(404);
      await decline(f, { id: randomUUID() }).expect(404);
      await decline({ ...f, w: { id: randomUUID() } }, t).expect(404);
      await request(http)
        .post(base(f) + '/bad/decline')
        .set('Authorization', 'Bearer ' + f.b.token)
        .send({})
        .expect(400);
    });
    it('PERSONAL cannot enter the shared transfer workflow', async () => {
      const f = await fixture('PERSONAL');
      await decline(f, { id: randomUUID() }, f.a).expect(403);
    });
    it('rejects decline reasons, force fields and missing bearer authentication', async () => {
      const f = await fixture(),
        t = await initiate(f);
      await decline(f, t, f.b, { reason: 'private reason' }).expect(400);
      await decline(f, t, f.b, { force: true }).expect(400);
      await request(http)
        .post(base(f) + '/' + t.id + '/decline')
        .send({})
        .expect(401);
      expect((await state(t)).status).toBe('PENDING');
    });
    it('expired stored PENDING resolves EXPIRED but never DECLINED, then refuses repeats', async () => {
      const f = await fixture(),
        t = await expired(f);
      await decline(f, t).expect(409);
      expect((await state(t)).status).toBe('EXPIRED');
      await decline(f, t).expect(409);
      expect(
        await db.auditEvent.count({
          where: { entityId: t.id, action: 'OWNERSHIP_TRANSFER_DECLINED' },
        }),
      ).toBe(0);
    });
    it.each(['ACCEPTED', 'CANCELLED'])(
      'cannot decline terminal %s',
      async (status) => {
        const f = await fixture(),
          t = await initiate(f);
        if (status === 'ACCEPTED')
          await ownership.accept(f.b.context, f.w.id, t.id);
        else await ownership.cancel(f.a.context, f.w.id, t.id);
        await decline(f, t).expect(409);
        expect((await state(t)).status).toBe(status);
      },
    );
    it('exact concurrent repeats produce only one decline audit/outbox/owner notification', async () => {
      const f = await fixture(),
        t = await initiate(f);
      const results = await Promise.all(
        Array.from({ length: 6 }, () => decline(f, t)),
      );
      expect(results.map((x) => x.status)).toEqual([
        200, 200, 200, 200, 200, 200,
      ]);
      for (const r of results) expect(r.body.status).toBe('DECLINED');
      expect(
        await db.auditEvent.count({
          where: { entityId: t.id, action: 'OWNERSHIP_TRANSFER_DECLINED' },
        }),
      ).toBe(1);
      const notices = await db.notification.findMany({
        where: { workspaceId: f.w.id, kind: 'OWNERSHIP_TRANSFER_DECLINED' },
      });
      expect(notices).toHaveLength(1);
      expect(notices[0].userId).toBe(f.a.id);
      expect(notices[0].safePayload).toEqual({
        workspaceId: f.w.id,
        entityId: t.id,
        eventId: notices[0].eventId,
      });
      expect(
        await db.outboxEvent.count({
          where: {
            kind: 'OWNERSHIP_TRANSFER_DECLINED',
            id: notices[0].eventId,
          },
        }),
      ).toBe(1);
      await assertOwner(f);
    });
    it('idempotency rechecks membership and account after the first decline', async () => {
      const f = await fixture(),
        t = await initiate(f);
      await decline(f, t).expect(200);
      await db.user.update({
        where: { id: f.b.id },
        data: { status: 'SUSPENDED' },
      });
      await decline(f, t).expect(401);
      await db.user.update({
        where: { id: f.b.id },
        data: { status: 'ACTIVE' },
      });
      await membership.remove(
        f.a.context,
        f.w.id,
        (
          await db.workspaceMember.findUnique({
            where: {
              workspaceId_userId: { workspaceId: f.w.id, userId: f.b.id },
            },
          })
        ).id,
      );
      await decline(f, t).expect(404);
      expect((await state(t)).status).toBe('DECLINED');
    });
    it('declined transfer cannot be accepted, cancelled, reopened or deleted', async () => {
      const f = await fixture(),
        t = await initiate(f);
      await decline(f, t).expect(200);
      await expect(
        ownership.accept(f.b.context, f.w.id, t.id),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        ownership.cancel(f.a.context, f.w.id, t.id),
      ).rejects.toMatchObject({ status: 409 });
      for (const status of ['PENDING', 'ACCEPTED', 'CANCELLED', 'EXPIRED'])
        await expect(
          db.ownershipTransfer.update({
            where: { id: t.id },
            data: { status },
          }),
        ).rejects.toThrow();
      await expect(
        db.ownershipTransfer.delete({ where: { id: t.id } }),
      ).rejects.toThrow();
      await assertOwner(f);
    });
    it('preserves pending uniqueness and allows a fresh independently valid same-recipient request', async () => {
      const f = await fixture(),
        t = await initiate(f);
      await expect(initiate(f)).rejects.toMatchObject({ status: 409 });
      await decline(f, t).expect(200);
      const next = await initiate(f);
      expect(next.id).not.toBe(t.id);
      expect(next.status).toBe('PENDING');
      await decline(f, t).expect(200);
      expect((await state(next)).status).toBe('PENDING');
      expect((await state(t)).status).toBe('DECLINED');
      await expect(
        db.ownershipTransfer.create({
          data: {
            workspaceId: f.w.id,
            fromUserId: f.a.id,
            toUserId: f.b.id,
            expiresAt: new Date(+(await now()) + 3600000),
          },
        }),
      ).rejects.toThrow();
    });
    it('owner dependency/history accurately reflects decline without a deactivation grant', async () => {
      const f = await fixture(),
        t = await initiate(f);
      await decline(f, t).expect(200);
      const x = await dependencies.transfer(f.a.context, f.w.id, t.id);
      expect(x).toMatchObject({
        storedStatus: 'DECLINED',
        effectiveStatus: 'DECLINED',
        completed: false,
        currentlyOwned: true,
        ownershipDependencyStillExists: true,
        executionEnabled: false,
      });
      const a = await dependencies.assess(f.a.context);
      expect(a.deactivationAuthorized).toBe(false);
      expect(a.workspaces[0].pendingTransfer).toBeNull();
      expect(a.workspaces[0].transfer.requestAvailable).toBe(true);
      await expect(
        dependencies.transfer(f.b.context, f.w.id, t.id),
      ).rejects.toMatchObject({ status: 404 });
    });
    it('new closed event kind fanout is durable and idempotent without external delivery', async () => {
      const f = await fixture(),
        t = await initiate(f);
      await decline(f, t).expect(200);
      const n = await db.notification.findFirstOrThrow({
          where: { workspaceId: f.w.id, kind: 'OWNERSHIP_TRANSFER_DECLINED' },
        }),
        job = await db.outboxEvent.update({
          where: { id: n.eventId },
          data: {
            status: 'PROCESSING',
            leaseToken: randomUUID(),
            leaseUntil: new Date(+(await now()) + 30000),
          },
        }),
        worker = app.get(OutboxWorker);
      await worker.fanout(job);
      await worker.fanout(job);
      expect(
        await db.outboxEvent.count({
          where: { dedupeKey: 'notification:' + n.id + ':EMAIL' },
        }),
      ).toBe(1);
      expect(
        (await db.outboxEvent.findUnique({ where: { id: job.id } })).status,
      ).toBe('COMPLETED');
      const r = await request(http)
        .get('/api/v1/notifications')
        .set('Authorization', 'Bearer ' + f.a.token)
        .expect(200);
      expect(JSON.stringify(r.body)).toContain('OWNERSHIP_TRANSFER_DECLINED');
    });
    it('audit/outbox/notification failure rolls the whole transition back', async () => {
      const f = await fixture(),
        t = await initiate(f),
        original = events.record.bind(events);
      const spy = vi
        .spyOn(events, 'record')
        .mockImplementation(async (...args) => {
          await original(...args);
          throw new Error('synthetic post-notification failure');
        });
      try {
        await expect(
          ownership.decline(f.b.context, f.w.id, t.id),
        ).rejects.toThrow('synthetic');
      } finally {
        spy.mockRestore();
      }
      expect((await state(t)).status).toBe('PENDING');
      expect(
        await db.auditEvent.count({
          where: { entityId: t.id, action: 'OWNERSHIP_TRANSFER_DECLINED' },
        }),
      ).toBe(0);
      expect(
        await db.notification.count({
          where: { workspaceId: f.w.id, kind: 'OWNERSHIP_TRANSFER_DECLINED' },
        }),
      ).toBe(0);
      await assertOwner(f);
    });
    it.each([
      'accept',
      'cancel',
      'archive',
      'delete',
      'remove',
      'suspend',
      'new-request',
    ])('decline racing %s admits one permissible outcome', async (action) => {
      const f = await fixture(),
        t = await initiate(f);
      let other;
      const member = await db.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId: f.w.id, userId: f.b.id } },
      });
      if (action === 'accept')
        other = () => ownership.accept(f.b.context, f.w.id, t.id);
      if (action === 'cancel')
        other = () => ownership.cancel(f.a.context, f.w.id, t.id);
      if (['archive', 'delete'].includes(action))
        other = () => workspaces.lifecycle(f.a.context, f.w.id, action);
      if (action === 'remove')
        other = () => membership.remove(f.a.context, f.w.id, member.id);
      if (action === 'suspend')
        other = () =>
          db.user.update({
            where: { id: f.b.id },
            data: { status: 'SUSPENDED' },
          });
      if (action === 'new-request') other = () => initiate(f);
      const [decision, competing] = await Promise.allSettled([
        ownership.decline(f.b.context, f.w.id, t.id),
        other(),
      ]);
      const outcome = (await state(t)).status;
      if (decision.status === 'fulfilled') expect(outcome).toBe('DECLINED');
      if (action === 'accept') {
        expect(['ACCEPTED', 'DECLINED']).toContain(outcome);
        expect(
          [decision, competing].filter((x) => x.status === 'fulfilled'),
        ).toHaveLength(1);
        await assertOwner(f, outcome === 'ACCEPTED' ? f.b : f.a);
      } else {
        expect(['DECLINED', 'CANCELLED', 'PENDING']).toContain(outcome);
        await assertOwner(f);
      }
      if (action === 'new-request' && competing.status === 'fulfilled') {
        expect(outcome).toBe('DECLINED');
        expect((await state(competing.value)).status).toBe('PENDING');
      }
      expect(
        await db.auditEvent.count({
          where: { entityId: t.id, action: 'OWNERSHIP_TRANSFER_DECLINED' },
        }),
      ).toBe(outcome === 'DECLINED' ? 1 : 0);
    });
    it('expiry wins while a decline waits at the workspace decision boundary', async () => {
      const f = await fixture(),
        t = await expired(f, 750),
        original = access.scope.bind(access);
      let entered, release;
      const atBoundary = new Promise((r) => {
          entered = r;
        }),
        resume = new Promise((r) => {
          release = r;
        });
      const spy = vi
        .spyOn(access, 'scope')
        .mockImplementation(async (tx, c, id, ...rest) => {
          if (c.userId === f.b.id && id === f.w.id) {
            entered();
            await resume;
          }
          return original(tx, c, id, ...rest);
        });
      const decision = ownership.decline(f.b.context, f.w.id, t.id);
      try {
        await atBoundary;
        await db.$queryRaw`SELECT pg_sleep(GREATEST(0,extract(epoch FROM (${t.expiresAt}::timestamptz-clock_timestamp())))::double precision)::text`;
        release();
        await expect(decision).rejects.toMatchObject({ status: 409 });
      } finally {
        release();
        spy.mockRestore();
      }
      expect((await state(t)).status).toBe('EXPIRED');
      await assertOwner(f);
    });
    it.each(['archive', 'delete'])(
      'committed %s prevents decline and replay without restoration',
      async (action) => {
        const f = await fixture(),
          t = await initiate(f);
        await decline(f, t).expect(200);
        await workspaces.lifecycle(f.a.context, f.w.id, action);
        await decline(f, t).expect(action === 'archive' ? 409 : 404);
        expect((await state(t)).status).toBe('DECLINED');
      },
    );
    it('SQL refuses synthetic DECLINED insertion and expired, ineligible and archived transitions', async () => {
      const f = await fixture();
      await expect(
        db.ownershipTransfer.create({
          data: {
            workspaceId: f.w.id,
            fromUserId: f.a.id,
            toUserId: f.b.id,
            status: 'DECLINED',
            expiresAt: new Date(+(await now()) + 3600000),
          },
        }),
      ).rejects.toThrow();
      const t = await expired(f);
      await expect(
        db.ownershipTransfer.update({
          where: { id: t.id },
          data: { status: 'DECLINED' },
        }),
      ).rejects.toThrow();
      const g = await fixture(),
        p = await initiate(g);
      await db.user.update({
        where: { id: g.b.id },
        data: { status: 'SUSPENDED' },
      });
      await expect(
        db.ownershipTransfer.update({
          where: { id: p.id },
          data: { status: 'DECLINED' },
        }),
      ).rejects.toThrow();
      await db.user.update({
        where: { id: g.b.id },
        data: { status: 'ACTIVE' },
      });
      await db.workspace.update({
        where: { id: g.w.id },
        data: { status: 'ARCHIVED', archivedAt: await now() },
      });
      await expect(
        db.ownershipTransfer.update({
          where: { id: p.id },
          data: { status: 'DECLINED' },
        }),
      ).rejects.toThrow();
    });
    it('SQL preserves declined identity/time/acceptance evidence, owner uniqueness and zero generations', async () => {
      const f = await fixture(),
        t = await initiate(f);
      await decline(f, t).expect(200);
      for (const data of [
        { expiresAt: new Date(+(await now()) + 7200000) },
        { fromUserId: f.admin.id },
        { acceptedAt: await now() },
      ])
        await expect(
          db.ownershipTransfer.update({ where: { id: t.id }, data }),
        ).rejects.toThrow();
      const members = await db.workspaceMember.findMany({
        where: { workspaceId: f.w.id },
      });
      await expect(
        db.workspaceMember.update({
          where: { id: members.find((x) => x.userId === f.b.id).id },
          data: { role: 'OWNER' },
        }),
      ).rejects.toThrow();
      await assertOwner(f);
      expect(
        (
          await db.workspace.findUnique({
            where: { id: f.w.id },
            select: { authorizationGeneration: true },
          })
        ).authorizationGeneration,
      ).toBe(0n);
      for (const u of [f.a, f.b]) {
        expect(
          await db.user.findUnique({
            where: { id: u.id },
            select: {
              status: true,
              lifecycleVersion: true,
              authorizationGeneration: true,
            },
          }),
        ).toEqual({
          status: 'ACTIVE',
          lifecycleVersion: 0,
          authorizationGeneration: 0n,
        });
        expect(
          (await db.session.findUnique({ where: { id: u.context.sessionId } }))
            .revokedAt,
        ).toBeNull();
      }
    });
  },
);
