import 'reflect-metadata';
import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { randomUUID, createHash } from 'node:crypto';
import request from 'supertest';
import { io } from 'socket.io-client';
import { readFileSync } from 'node:fs';
import { AppModule } from '../dist/app.module.js';
import { DatabaseService } from '../dist/database/database.module.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import { ManagementAccessTokens } from '../dist/modules/management-auth/access-tokens.js';
import { EmailDelivery } from '../dist/modules/customer-auth/email.js';
import {
  PrivateObjectStore,
  MalwareScanner,
} from '../dist/modules/attachments/adapters.js';
import { FileScanWorker } from '../dist/modules/attachments/scan.worker.js';
import { configureHttp } from '../dist/common/http.js';
import {
  tokenHash,
  opaqueToken,
} from '../dist/modules/customer-auth/crypto.js';
import { ControlledPrivateStore, ControlledScanner } from './file-adapters.js';
const url = process.env.TEST_DATABASE_URL;
const suite =
  url && new URL(url).pathname.startsWith('/circleup_test_be002_')
    ? describe
    : describe.skip;
suite(
  'CU-BE-013 actual PostgreSQL + HTTP and private case scope / BR-MOD-008',
  () => {
    let app, db, http, tokens, staffTokens, store, scanner, worker;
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
              profile: { create: { displayName: 'Synthetic unrelated PII' } },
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
      return {
        id: u.id,
        sessionId: s.id,
        token: await tokens.sign(u.id, s.id),
      };
    }
    async function staff(role = 'ADMIN', factor = true) {
      // Valid MFA fixtures use the same time authority as ModerationService.staff.
      // Keep explicit future-MFA rejection tests separate; do not add a tolerance.
      const [{ now }] =
        await db.$queryRaw`SELECT date_trunc('milliseconds', clock_timestamp()) AS now`;
      const s = await db.managementStaff.create({
        data: {
          emailNormalized: randomUUID() + '@example.invalid',
          role,
          status: 'ACTIVE',
          emailVerifiedAt: now,
          mfaEnrolledAt: now,
          mustChangePassword: false,
          credential: { create: { passwordHash: 'synthetic' } },
        },
      });
      if (factor)
        await db.managementMfaFactor.create({
          data: {
            staffId: s.id,
            type: 'TOTP',
            encryptedSecret: 'synthetic',
            enabledAt: now,
          },
        });
      const session = await db.managementSession.create({
        data: {
          staffId: s.id,
          refreshTokenHash: tokenHash(opaqueToken()),
          tokenFamilyId: randomUUID(),
          mfaVerifiedAt: now,
          expiresAt: new Date(now.getTime() + 3600000),
        },
      });
      return {
        id: s.id,
        role,
        sessionId: session.id,
        token: await staffTokens.sign(s.id, session.id),
      };
    }
    async function fixture() {
      const [a, b, c, d, e, admin, outsider] = await Promise.all(
        Array.from({ length: 7 }, () => actor()),
      );
      const w = (
        await call('post', 'workspaces', a, {
          name: 'Synthetic discussion',
          kind: 'GROUP',
        }).expect(201)
      ).body;
      for (const m of [b, c, d, e, admin])
        await db.workspaceMember.create({
          data: {
            workspaceId: w.id,
            userId: m.id,
            role: m === admin ? 'ADMIN' : 'MEMBER',
          },
        });
      const p = (
        await call('post', `workspaces/${w.id}/plans`, a, {
          title: 'Discussion context',
        }).expect(201)
      ).body;
      const t = await db.task.create({
        data: {
          workspaceId: w.id,
          planId: p.id,
          createdById: c.id,
          assigneeUserId: b.id,
          assignmentSource: 'DIRECT',
          title: 'Synthetic task',
        },
      });
      await db.taskCollaborator.create({
        data: {
          workspaceId: w.id,
          taskId: t.id,
          userId: d.id,
          addedByUserId: c.id,
        },
      });
      const root = `workspaces/${w.id}/plans/${p.id}/tasks/${t.id}`;
      return {
        a,
        b,
        c,
        d,
        e,
        admin,
        outsider,
        w,
        p,
        t,
        root,
        base: root + '/comments',
        ctx: { context: 'TASK', workspaceId: w.id, planId: p.id, taskId: t.id },
      };
    }
    async function comment(
      x,
      a = x.c,
      body = 'Private task discussion',
      files = [],
    ) {
      return (
        await call('post', x.base, a, {
          body,
          clientCommentId: randomUUID(),
          attachmentIds: files,
        }).expect(201)
      ).body;
    }
    async function commentCase(x) {
      const item = await comment(x);
      const report = (
        await call('post', `${x.base}/${item.id}/reports`, x.e, {
          reason: 'Private report details',
          version: item.version,
        }).expect(201)
      ).body;
      return { ...x, item, report, caseId: report.caseId };
    }
    async function dmCase() {
      const x = await fixture();
      const request = (
        await call('post', 'dm/requests', x.a, {
          workspaceId: x.w.id,
          recipientId: x.b.id,
        }).expect(201)
      ).body;
      const conversation = (
        await call('post', `dm/requests/${request.id}/accept`, x.b, {}).expect(
          200,
        )
      ).body;
      const base = `dm/conversations/${conversation.conversationId}`;
      const item = (
        await call('post', base + '/messages', x.a, {
          text: 'Reported private DM',
          clientMessageId: randomUUID(),
        }).expect(201)
      ).body;
      await call('post', base + '/messages', x.b, {
        text: 'Unrelated secret neighbor',
        clientMessageId: randomUUID(),
      }).expect(201);
      const report = (
        await call('post', base + `/messages/${item.id}/reports`, x.b, {
          reason: 'Private DM report reason',
        }).expect(201)
      ).body;
      const row = await db.moderationCase.findUniqueOrThrow({
        where: { messageReportId: report.id },
      });
      return {
        ...x,
        item,
        report,
        caseId: row.id,
        conversationId: conversation.conversationId,
        dmBase: base,
      };
    }
    async function decision(x, s, action = 'HIDE', extra = {}) {
      const row = await db.moderationCase.findUniqueOrThrow({
        where: { id: x.caseId },
      });
      const item = x.dmBase
        ? await db.chatMessage.findUniqueOrThrow({ where: { id: x.item.id } })
        : await db.taskComment.findUniqueOrThrow({ where: { id: x.item.id } });
      return (
        await call(
          'post',
          `management/moderation/cases/${x.caseId}/decisions`,
          s,
          {
            purposeCode: 'MODERATION_DECISION',
            version: row.version,
            targetVersion: item.version,
            action,
            rationale: 'Restricted reviewer rationale',
            clientDecisionId: randomUUID(),
            ...extra,
          },
        ).expect(201)
      ).body;
    }
    async function appeal(
      x,
      a,
      d,
      party = 'AUTHOR',
      reason = 'Private appellant reason',
    ) {
      return (
        await call('post', `moderation/cases/${x.caseId}/appeals`, a, {
          decisionId: d.id,
          party,
          reason,
        }).expect(201)
      ).body;
    }
    async function assign(x, manager, reviewer, a) {
      const old = await db.moderationAppeal.findUniqueOrThrow({
        where: { id: a.id },
      });
      return (
        await call(
          'post',
          `management/moderation/cases/${x.caseId}/appeals/${a.id}/assignment`,
          manager,
          {
            purposeCode: 'APPEAL_REVIEW',
            version: old.version,
            reviewerStaffId: reviewer.id,
          },
        ).expect(201)
      ).body;
    }
    async function resolve(x, s, a, outcome = 'REVERSE', extra = {}) {
      const old = await db.moderationAppeal.findUniqueOrThrow({
        where: { id: a.id },
      });
      const row = await db.moderationCase.findUniqueOrThrow({
        where: { id: x.caseId },
      });
      return call(
        'post',
        `management/moderation/cases/${x.caseId}/appeals/${a.id}/decisions`,
        s,
        {
          purposeCode: 'APPEAL_REVIEW',
          version: old.version,
          caseVersion: row.version,
          outcome,
          rationale: 'Restricted appeal review',
          clientDecisionId: randomUUID(),
          conflictFree: true,
          ...extra,
        },
      );
    }
    async function upload(x, a = x.c, clean = true) {
      const bytes = Buffer.from('Synthetic supporting text\n');
      const f = (
        await call('post', 'files/upload-intents', a, {
          ...x.ctx,
          clientUploadId: randomUUID(),
          filename: 'private-supporting.txt',
          mimeType: 'text/plain',
          sizeBytes: bytes.length,
          sha256: createHash('sha256').update(bytes).digest('hex'),
        }).expect(201)
      ).body;
      await call('put', `files/${f.id}/content`, a)
        .set('content-type', 'application/octet-stream')
        .send(bytes)
        .expect(204);
      await call('post', `files/${f.id}/complete`, a, {}).expect(202);
      if (clean) {
        await worker.runOne();
        expect(
          (await db.storedFile.findUniqueOrThrow({ where: { id: f.id } }))
            .state,
        ).toBe('READY');
      }
      return f;
    }
    beforeAll(async () => {
      Object.assign(process.env, {
        TASK_FILE_LIMIT: '2',
        FILE_UPLOAD_TIMEOUT_MS: '5000',
        FILE_DOWNLOAD_TIMEOUT_MS: '5000',
        FILE_INTENTS_PER_MINUTE: '100',
        FILE_DOWNLOADS_PER_MINUTE: '100',
        FILE_SCAN_MAX_ATTEMPTS: '3',
        FILE_SCAN_RETRY_SECONDS: '1',
        FILE_SCAN_TIMEOUT_MS: '5000',
        FILE_SCAN_LEASE_MS: '10000',
        DM_REQUESTS_PER_HOUR: '10',
      });
      store = new ControlledPrivateStore();
      await store.init();
      scanner = new ControlledScanner();
      const m = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(EmailDelivery)
        .useValue({ send: async () => {} })
        .overrideProvider(PrivateObjectStore)
        .useValue(store)
        .overrideProvider(MalwareScanner)
        .useValue(scanner)
        .compile();
      app = m.createNestApplication({ logger: false });
      configureHttp(
        app,
        { CORS_ALLOWED_ORIGINS: ['http://localhost:3001'] },
        { request() {} },
      );
      await app.listen(0, '127.0.0.1');
      db = app.get(DatabaseService);
      tokens = app.get(CustomerAccessTokens);
      staffTokens = app.get(ManagementAccessTokens);
      http = app.getHttpServer();
      worker = app.get(FileScanWorker);
    }, 30000);
    beforeEach(async () => {
      await db.authRateLimit.deleteMany();
      scanner.verdict = 'CLEAN';
      scanner.active = true;
      for (let n = 0; n < 30 && (await worker.runOne()); n++);
    });
    afterAll(async () => {
      for (const s of sockets) s.disconnect();
      await app?.close();
      await store?.close();
    });
    it('upgrades ten to eleven without fabricating legacy versions, comment edits or scan proof', async () => {
      const row = await db.taskComment.findUniqueOrThrow({
        where: { id: process.env.LEGACY_TASK_COMMENT_ID },
      });
      expect(row.body).toBe('Legacy private comment');
      expect(row.createdAt.toISOString()).toBe('2026-09-01T00:00:00.000Z');
      expect(row.version).toBe(1);
      expect(row.editedAt).toBeNull();
      expect(await db.taskCommentRevision.count()).toBe(0);
      expect(
        (
          await db.chatMessageReport.findUniqueOrThrow({
            where: { id: process.env.LEGACY_UNVERSIONED_REPORT_ID },
          })
        ).reportedVersion,
      ).toBeNull();
      expect(
        await db.$queryRaw`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
      ).toHaveLength(15);
    });
    it('lets every active workspace member read but rejects outsiders and the management audience', async () => {
      const x = await fixture(),
        i = await comment(x),
        s = await staff();
      await call('get', x.base, x.e).expect(200);
      await call('get', x.base + '/' + i.id, x.outsider).expect(404);
      await call('get', x.base, s).expect(401);
      await call('get', x.base).expect(401);
    });
    it('permits creator, assignee, explicit collaborator and workspace owner/admin writes only', async () => {
      const x = await fixture();
      for (const a of [x.c, x.b, x.d, x.a, x.admin]) await comment(x, a);
      await call('post', x.base, x.e, {
        body: 'No write right',
        clientCommentId: randomUUID(),
      }).expect(403);
      expect(await db.taskComment.count({ where: { taskId: x.t.id } })).toBe(5);
    });
    it('does not confer task requirement, assignment or status powers on a commenter', async () => {
      const x = await fixture();
      const before = await db.task.findUniqueOrThrow({ where: { id: x.t.id } });
      await comment(x, x.d);
      await call('patch', x.root, x.d, {
        version: before.version,
        title: 'Unauthorized requirement',
      }).expect(403);
      const after = await db.task.findUniqueOrThrow({ where: { id: x.t.id } });
      expect(after).toEqual(before);
    });
    it('allows only own edits, records immutable revisions and rejects stale versions', async () => {
      const x = await fixture(),
        i = await comment(x);
      await call('patch', x.base + '/' + i.id, x.a, {
        version: 1,
        body: 'Other author',
      }).expect(403);
      const r = (
        await call('patch', x.base + '/' + i.id, x.c, {
          version: 1,
          body: 'Edited own comment',
        }).expect(200)
      ).body;
      expect(r.version).toBe(2);
      await call('patch', x.base + '/' + i.id, x.c, {
        version: 1,
        body: 'Stale',
      }).expect(409);
      const revision = await db.taskCommentRevision.findFirstOrThrow({
        where: { commentId: i.id },
      });
      expect(revision.previousBody).toBe(i.body);
      await expect(
        db.taskCommentRevision.update({
          where: { id: revision.id },
          data: { previousBody: 'Rewrite' },
        }),
      ).rejects.toThrow();
    });
    it('serializes concurrent edits with one success and one conflict', async () => {
      const x = await fixture(),
        i = await comment(x);
      const r = await Promise.all(
        ['A', 'B'].map((body) =>
          call('patch', x.base + '/' + i.id, x.c, { version: 1, body }),
        ),
      );
      expect(r.map((a) => a.status).sort()).toEqual([200, 409]);
      expect(
        await db.taskCommentRevision.count({ where: { commentId: i.id } }),
      ).toBe(1);
    });
    it('enforces the DB-time 15-minute boundary without disabling any database guard', async () => {
      const x = await fixture();
      for (const [age, status] of [
        [898000, 200],
        [900000, 409],
        [901000, 409],
      ]) {
        const times =
          await db.$queryRaw`SELECT clock_timestamp()-${age}*interval '1 millisecond' AS d`;
        const row = await db.taskComment.create({
          data: {
            taskId: x.t.id,
            workspaceId: x.w.id,
            authorUserId: x.c.id,
            body: 'Clock fixture',
            createdAt: times[0].d,
          },
        });
        await call('patch', x.base + '/' + row.id, x.c, {
          version: 1,
          body: 'Clock edit',
        }).expect(status);
        await expect(
          db.taskComment.update({
            where: { id: row.id },
            data: { createdAt: new Date(), version: { increment: 1 } },
          }),
        ).rejects.toThrow();
      }
    });
    it('soft deletes with tombstones, preserves history and exposes no restore endpoint', async () => {
      const x = await fixture(),
        i = await comment(x);
      await call('delete', x.base + '/' + i.id, x.a, { version: 1 }).expect(
        403,
      );
      const r = (
        await call('delete', x.base + '/' + i.id, x.c, { version: 1 }).expect(
          200,
        )
      ).body;
      expect(r.body).toBe('Comment deleted');
      expect(r.status).toBe('DELETED');
      expect(
        (await db.taskComment.findUniqueOrThrow({ where: { id: i.id } })).body,
      ).toBe(i.body);
      await call('patch', x.base + '/' + i.id, x.c, {
        version: r.version,
        body: 'Resurrect',
      }).expect(409);
      await call('post', x.base + '/' + i.id + '/restore', x.c, {}).expect(404);
      await expect(
        db.taskComment.delete({ where: { id: i.id } }),
      ).rejects.toThrow();
    });
    it('makes archived plans read-only and deleted tasks unavailable', async () => {
      const x = await fixture(),
        i = await comment(x);
      await db.plan.update({
        where: { id: x.p.id },
        data: {
          archivedAt: new Date(),
          archivedById: x.a.id,
          version: { increment: 1 },
        },
      });
      await call('get', x.base, x.e).expect(200);
      await call('post', x.base, x.c, {
        body: 'Archived',
        clientCommentId: randomUUID(),
      }).expect(409);
      await call('patch', x.base + '/' + i.id, x.c, {
        body: 'Archived',
        version: 1,
      }).expect(409);
      await db.plan.update({
        where: { id: x.p.id },
        data: {
          archivedAt: null,
          archivedById: null,
          version: { increment: 1 },
        },
      });
      await db.task.update({
        where: { id: x.t.id },
        data: {
          deletedAt: new Date(),
          deletedById: x.c.id,
          version: { increment: 1 },
        },
      });
      await call('get', x.base, x.c).expect(404);
    });
    it('keeps deleted plans and workspaces inaccessible through discussions', async () => {
      const x = await fixture();
      await comment(x);
      await db.plan.update({
        where: { id: x.p.id },
        data: {
          deletedAt: new Date(),
          deletedById: x.a.id,
          version: { increment: 1 },
        },
      });
      await call('get', x.base, x.a).expect(404);
      const y = await fixture();
      await comment(y);
      await call('delete', 'workspaces/' + y.w.id, y.a, {}).expect(204);
      await call('get', y.base, y.a).expect(404);
    });
    it('rejects cross-workspace task/comment identifiers and foreign pagination cursors', async () => {
      const x = await fixture(),
        y = await fixture(),
        i = await comment(x),
        j = await comment(y);
      await call('get', x.base + '/' + j.id, x.c).expect(404);
      await call('get', x.base + '?cursor=' + j.id, x.c).expect(404);
      await call(
        'get',
        `workspaces/${x.w.id}/plans/${x.p.id}/tasks/${y.t.id}/comments`,
        x.c,
      ).expect(404);
      await call('get', x.base + '?limit=1', x.e).expect(200);
      expect(i.id).not.toBe(j.id);
    });
    it('normalizes plain text and rejects blank, oversized, null or injected actor fields', async () => {
      const x = await fixture();
      const i = await comment(x, x.c, 'Cafe\u0301\r\ntext');
      expect(i.body).toBe('Café\ntext');
      for (const input of [
        { body: ' ' },
        { body: 'x'.repeat(4001) },
        { body: null },
        { body: 'Valid', authorUserId: x.e.id },
      ])
        await call('post', x.base, x.c, {
          clientCommentId: randomUUID(),
          ...input,
        }).expect(400);
    });
    it('keeps create idempotency stable across later edits and rejects receipt collisions', async () => {
      const x = await fixture(),
        body = { body: 'Original', clientCommentId: randomUUID() };
      const r = await Promise.all([
        call('post', x.base, x.c, body),
        call('post', x.base, x.c, body),
      ]);
      expect(r.map((r) => r.status)).toEqual([201, 201]);
      expect(r[0].body.id).toBe(r[1].body.id);
      await call('patch', x.base + '/' + r[0].body.id, x.c, {
        version: 1,
        body: 'Later edit',
      }).expect(200);
      await call('post', x.base, x.c, body).expect(201);
      await call('post', x.base, x.c, { ...body, body: 'Collision' }).expect(
        409,
      );
    });
    it('revokes collaborator write rights and workspace departure access immediately', async () => {
      const x = await fixture(),
        i = await comment(x, x.d);
      await db.taskCollaborator.updateMany({
        where: { taskId: x.t.id, userId: x.d.id },
        data: { removedAt: new Date() },
      });
      await call('patch', x.base + '/' + i.id, x.d, {
        body: 'Lost writer role',
        version: 1,
      }).expect(403);
      await call('get', x.base, x.d).expect(200);
      await call('post', 'workspaces/' + x.w.id + '/leave', x.d, {}).expect(
        204,
      );
      await call('get', x.base, x.d).expect(404);
    });
    it('lets a reader report concrete current versions and creates one open case', async () => {
      const x = await fixture(),
        i = await comment(x);
      const b = { reason: 'Private report', version: i.version };
      const r = (
        await call('post', `${x.base}/${i.id}/reports`, x.e, b).expect(201)
      ).body;
      const repeat = (
        await call('post', `${x.base}/${i.id}/reports`, x.e, b).expect(201)
      ).body;
      expect(repeat).toEqual(r);
      expect(
        (await db.taskCommentReport.findUniqueOrThrow({ where: { id: r.id } }))
          .reportedVersion,
      ).toBe(1);
      await call('post', `${x.base}/${i.id}/reports`, x.e, {
        ...b,
        version: 2,
      }).expect(409);
    });
    it('rejects unscanned files transactionally without leaving a comment or event', async () => {
      const x = await fixture(),
        f = await upload(x, x.c, false);
      const before = await db.taskComment.count({ where: { taskId: x.t.id } });
      await call('post', x.base, x.c, {
        body: 'Quarantine bypass',
        clientCommentId: randomUUID(),
        attachmentIds: [f.id],
      }).expect(404);
      expect(await db.taskComment.count({ where: { taskId: x.t.id } })).toBe(
        before,
      );
      expect(
        await db.auditEvent.count({
          where: { workspaceId: x.w.id, action: 'TASK_COMMENT_CREATED' },
        }),
      ).toBe(0);
    });
    it('binds CLEAN task resources with narrower file permissions than discussion text', async () => {
      const x = await fixture(),
        f = await upload(x),
        i = await comment(x, x.c, 'Supporting comment', [f.id]);
      expect(i.attachments[0].fileId).toBe(f.id);
      expect(i.attachments[0].displayName).toBe('download.txt');
      const read = (await call('get', x.base + '/' + i.id, x.e).expect(200))
        .body;
      expect(read.body).toBe('Supporting comment');
      expect(read.attachments).toEqual([]);
      await call('get', 'files/' + f.id + '/content', x.e).expect(404);
      await call('get', 'files/' + f.id + '/content', x.b).expect(200);
      expect(await db.storedFile.count({ where: { id: f.id } })).toBe(1);
    });
    it('rejects wrong owner, wrong task and non-READY supporting file references', async () => {
      const x = await fixture(),
        y = await fixture(),
        foreign = await upload(y),
        ownedByOther = await upload(x, x.a);
      for (const id of [foreign.id, ownedByOther.id, randomUUID()])
        await call('post', x.base, x.c, {
          body: 'Bad file reference',
          clientCommentId: randomUUID(),
          attachmentIds: [id],
        }).expect(404);
      expect(await db.taskComment.count({ where: { taskId: x.t.id } })).toBe(0);
    });
    it('enforces the independent configured task resource count and keeps all failed bindings rolled back', async () => {
      const x = await fixture();
      const files = [];
      for (let n = 0; n < 3; n++) files.push(await upload(x));
      await call('post', x.base, x.c, {
        body: 'Too many task resources',
        clientCommentId: randomUUID(),
        attachmentIds: files.map((f) => f.id),
      }).expect(409);
      expect(await db.taskAttachment.count({ where: { taskId: x.t.id } })).toBe(
        0,
      );
      expect(await db.taskComment.count({ where: { taskId: x.t.id } })).toBe(0);
    });
    it('audits attachment deletion/restoration, increments comment versions and prevents detachment', async () => {
      const x = await fixture(),
        f = await upload(x),
        i = await comment(x, x.c, 'File changes', [f.id]);
      await call('delete', 'files/' + f.id, x.c, {}).expect(204);
      expect(
        (await db.taskComment.findUniqueOrThrow({ where: { id: i.id } }))
          .version,
      ).toBe(2);
      await call('post', 'files/' + f.id + '/restore', x.c, {}).expect(204);
      expect(
        (await db.taskComment.findUniqueOrThrow({ where: { id: i.id } }))
          .version,
      ).toBe(3);
      expect(
        await db.auditEvent.count({
          where: { entityId: i.id, action: 'TASK_COMMENT_FILES_CHANGED' },
        }),
      ).toBe(2);
      await expect(
        db.taskAttachment.update({
          where: { fileId: f.id },
          data: { commentId: null },
        }),
      ).rejects.toThrow();
    });
    it('hides/unhides reported comments with immutable decisions and blocks alternate file access', async () => {
      const x = await fixture(),
        f = await upload(x),
        i = await comment(x, x.c, 'Reported support', [f.id]);
      const r = (
        await call('post', `${x.base}/${i.id}/reports`, x.e, {
          reason: 'Private file-linked report',
        }).expect(201)
      ).body;
      const z = { ...x, item: i, caseId: r.caseId };
      const s = await staff();
      const d = await decision(z, s);
      expect(
        (await call('get', x.base + '/' + i.id, x.a).expect(200)).body.status,
      ).toBe('MODERATED');
      await call('get', 'files/' + f.id + '/content', x.c).expect(404);
      expect(
        (await call('get', x.root + '/resources', x.c).expect(200)).body.items,
      ).toEqual([]);
      await call('post', x.root + '/resources/' + f.id, x.c, {}).expect(404);
      await expect(
        db.moderationDecision.update({
          where: { id: d.id },
          data: { rationale: 'Rewrite' },
        }),
      ).rejects.toThrow();
      await decision(z, s, 'UNHIDE');
      await call('get', 'files/' + f.id + '/content', x.c).expect(200);
    });
    it('gives OPS only minimal metadata and metrics with denied evidence/action audit', async () => {
      const x = await commentCase(await fixture()),
        s = await staff('OPS');
      const m = (
        await call(
          'get',
          `management/moderation/cases/${x.caseId}?purposeCode=CASE_METADATA`,
          s,
        ).expect(200)
      ).body;
      expect(Object.keys(m).sort()).toEqual(
        ['id', 'kind', 'status', 'version', 'createdAt', 'updatedAt'].sort(),
      );
      await call(
        'get',
        'management/moderation/metrics?purposeCode=CASE_METRICS',
        s,
      ).expect(200);
      await call(
        'get',
        'management/moderation/cases?purposeCode=CASE_METADATA',
        s,
      ).expect(200);
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/evidence`,
        s,
        { purposeCode: 'REPORT_REVIEW' },
      ).expect(403);
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/decisions`,
        s,
        {},
      ).expect(403);
      expect(
        await db.managementAuditEvent.count({
          where: { actorStaffId: s.id, outcome: 'DENIED' },
        }),
      ).toBeGreaterThanOrEqual(2);
    });
    it('allows support intake/escalation without granting evidence or decisions', async () => {
      const x = await commentCase(await fixture()),
        s = await staff('CUSTOMER_SERVICE');
      const m = (
        await call('post', 'management/moderation/cases/intake', s, {
          source: 'TASK_COMMENT',
          reportId: x.report.id,
          purposeCode: 'SUPPORT_INTAKE',
        }).expect(201)
      ).body;
      expect(m.id).toBe(x.caseId);
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/escalations`,
        s,
        {
          purposeCode: 'SUPPORT_ESCALATION',
          version: m.version,
          rationale: 'Private support escalation',
          clientDecisionId: randomUUID(),
        },
      ).expect(201);
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/evidence`,
        s,
        { purposeCode: 'REPORT_REVIEW' },
      ).expect(403);
      await call('post', 'management/moderation/cases/intake', s, {
        source: 'MESSAGE',
        reportId: randomUUID(),
        purposeCode: 'SUPPORT_INTAKE',
      }).expect(404);
    });
    it('enforces explicit purpose and exact case scope even for SUPER_ADMIN', async () => {
      const x = await dmCase(),
        s = await staff('SUPER_ADMIN');
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/evidence`,
        s,
        {},
      ).expect(400);
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/evidence`,
        s,
        { purposeCode: 'GENERAL_BROWSE' },
      ).expect(400);
      await call(
        'get',
        'management/dm/conversations/' + x.conversationId,
        s,
      ).expect(404);
      await call('get', x.dmBase + '/messages', s).expect(401);
      await call(
        'post',
        `management/moderation/cases/${randomUUID()}/evidence`,
        s,
        { purposeCode: 'REPORT_REVIEW' },
      ).expect(404);
    });
    it('returns only reported-version DM text, not neighbors, files or unrelated profile PII', async () => {
      const x = await dmCase(),
        s = await staff();
      await call('patch', x.dmBase + '/messages/' + x.item.id, x.a, {
        version: 1,
        text: 'Later private edit',
      }).expect(200);
      const r = (
        await call(
          'post',
          `management/moderation/cases/${x.caseId}/evidence`,
          s,
          { purposeCode: 'REPORT_REVIEW' },
        ).expect(201)
      ).body;
      expect(r.reportedText).toBe('Reported private DM');
      expect(r.currentVersion).toBe(2);
      const encoded = JSON.stringify(r);
      for (const hidden of [
        'Unrelated secret neighbor',
        'Later private edit',
        'Synthetic unrelated PII',
        x.b.id,
        '@example.invalid',
        'attachments',
      ])
        expect(encoded).not.toContain(hidden);
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/decisions`,
        s,
        {
          purposeCode: 'MODERATION_DECISION',
          version: 1,
          targetVersion: 2,
          action: 'HIDE',
          rationale: 'Cannot hide unreported edits',
          clientDecisionId: randomUUID(),
        },
      ).expect(409);
    });
    it('requires a currently enabled MFA factor and a valid MFA-verified staff session', async () => {
      const x = await commentCase(await fixture()),
        noFactor = await staff('ADMIN', false),
        s = await staff();
      await call(
        'get',
        'management/moderation/cases?purposeCode=CASE_METADATA',
        noFactor,
      ).expect(401);
      await expect(
        db.managementSession.update({
          where: { id: s.sessionId },
          data: { mfaVerifiedAt: new Date(Date.now() + 600000) },
        }),
      ).rejects.toThrow();
      await db.managementSession.update({
        where: { id: s.sessionId },
        data: { revokedAt: new Date() },
      });
      await call(
        'get',
        'management/moderation/cases?purposeCode=CASE_METADATA',
        s,
      ).expect(401);
      await call(
        'get',
        'management/moderation/cases?purposeCode=CASE_METADATA',
        x.a,
      ).expect(401);
    });
    it('fails closed for blocked/closed DMs without changing existing DM integrity guards', async () => {
      const x = await dmCase(),
        s = await staff();
      await call('post', 'dm/blocks', x.a, {
        userId: x.b.id,
        workspaceId: x.w.id,
      }).expect(204);
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/evidence`,
        s,
        { purposeCode: 'REPORT_REVIEW' },
      ).expect(409);
      expect(
        (await db.chatMessage.findUniqueOrThrow({ where: { id: x.item.id } }))
          .status,
      ).toBe('ACTIVE');
    });
    it('keeps legacy report versions unknown and refuses unverified historical decisions', async () => {
      const s = await staff('CUSTOMER_SERVICE');
      const row = (
        await call('post', 'management/moderation/cases/intake', s, {
          source: 'MESSAGE',
          reportId: process.env.LEGACY_UNVERSIONED_REPORT_ID,
          purposeCode: 'SUPPORT_INTAKE',
        }).expect(201)
      ).body;
      const admin = await staff();
      const r = (
        await call(
          'post',
          `management/moderation/cases/${row.id}/evidence`,
          admin,
          { purposeCode: 'REPORT_REVIEW' },
        ).expect(201)
      ).body;
      expect(r.reportedVersion).toBeNull();
      expect(r.reportedText).toBeNull();
      await call(
        'post',
        `management/moderation/cases/${row.id}/decisions`,
        admin,
        {
          purposeCode: 'MODERATION_DECISION',
          version: row.version,
          action: 'DISMISS',
          rationale: 'Unknown snapshot',
          clientDecisionId: randomUUID(),
        },
      ).expect(409);
    });
    it('does not let workspace owners or other customers inspect private platform cases', async () => {
      const x = await dmCase();
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/evidence`,
        x.admin,
        { purposeCode: 'REPORT_REVIEW' },
      ).expect(401);
      await call('get', 'moderation/cases/' + x.caseId, x.e).expect(404);
      await call('get', x.dmBase + '/messages', x.a).expect(200);
      await call('get', x.dmBase + '/messages', x.e).expect(404);
    });
    it('binds decisions to current case/target versions and safely replays one receipt', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        receipt = randomUUID();
      const first = await decision(x, s, 'HIDE', { clientDecisionId: receipt });
      const repeat = await decision(x, s, 'HIDE', {
        clientDecisionId: receipt,
        version: 1,
        targetVersion: 1,
      });
      expect(repeat.id).toBe(first.id);
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/decisions`,
        s,
        {
          purposeCode: 'MODERATION_DECISION',
          version: 1,
          targetVersion: 2,
          action: 'UNHIDE',
          rationale: 'Stale case',
          clientDecisionId: randomUUID(),
        },
      ).expect(409);
      expect(
        await db.moderationDecision.count({ where: { caseId: x.caseId } }),
      ).toBe(1);
    });
    it('enforces both BR-MOD-008 parties and their own interests independently of supplied IDs', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        d = await decision(x, s);
      await appeal(x, x.c, d, 'AUTHOR');
      await appeal(x, x.e, d, 'REPORTER', 'Inadequate enforcement');
      await call('post', `moderation/cases/${x.caseId}/appeals`, x.a, {
        decisionId: d.id,
        party: 'AUTHOR',
        reason: 'Not affected',
      }).expect(404);
      await call('post', `moderation/cases/${x.caseId}/appeals`, x.c, {
        decisionId: d.id,
        party: 'REPORTER',
        reason: 'Wrong party',
      }).expect(403);
      await call('post', `moderation/cases/${x.caseId}/appeals`, x.e, {
        decisionId: d.id,
        party: 'REPORTER',
        reason: 'Spoof',
        appellantUserId: x.c.id,
      }).expect(400);
    });
    it('never automatically reverses a decision when an author appeals', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        d = await decision(x, s);
      const a = await appeal(x, x.c, d);
      expect(a.status).toBe('PENDING');
      expect(
        (await db.taskComment.findUniqueOrThrow({ where: { id: x.item.id } }))
          .moderatedAt,
      ).not.toBeNull();
      const row = await db.moderationAppeal.findUniqueOrThrow({
        where: { id: a.id },
      });
      expect(row.assignedReviewerStaffId).not.toBe(s.id);
    });
    it('keeps party identities, other appeals, staff reasons and unrelated PII out of customer responses', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        d = await decision(x, s);
      await appeal(x, x.c, d, 'AUTHOR', 'Private author appeal');
      await appeal(x, x.e, d, 'REPORTER', 'Private reporter appeal');
      const a = (
        await call('get', 'moderation/cases/' + x.caseId, x.c).expect(200)
      ).body;
      const b = (
        await call('get', 'moderation/cases/' + x.caseId, x.e).expect(200)
      ).body;
      for (const [id, r, otherReason] of [
        [x.e.id, a, 'Private reporter appeal'],
        [x.c.id, b, 'Private author appeal'],
      ]) {
        const v = JSON.stringify(r);
        for (const hidden of [
          id,
          otherReason,
          'Private report details',
          'Restricted reviewer rationale',
          '@example.invalid',
        ])
          expect(v).not.toContain(hidden);
        expect(r.appeals).toHaveLength(1);
      }
      await call('get', 'moderation/cases', x.c).expect(200);
    });
    it('uses an assigned different reviewer, audits evidence and reverses without erasing history', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        b = await staff(),
        d = await decision(x, s),
        a = await appeal(x, x.c, d);
      await assign(x, s, b, a);
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/appeals/${a.id}/evidence`,
        s,
        { purposeCode: 'APPEAL_REVIEW' },
      ).expect(403);
      await resolve(x, s, a).then((r) => expect(r.status).toBe(403));
      const evidence = (
        await call(
          'post',
          `management/moderation/cases/${x.caseId}/appeals/${a.id}/evidence`,
          b,
          { purposeCode: 'APPEAL_REVIEW' },
        ).expect(201)
      ).body;
      expect(evidence.appeal.reason).toBe('Private appellant reason');
      const resolved = await resolve(x, b, a);
      expect(resolved.status).toBe(201);
      const r = resolved.body;
      expect(r.appeal.status).toBe('REVERSED');
      expect(r.decision.action).toBe('UNHIDE');
      expect(r.decision.originalDecisionId).toBe(d.id);
      expect(
        (await db.taskComment.findUniqueOrThrow({ where: { id: x.item.id } }))
          .moderatedAt,
      ).toBeNull();
      expect(
        await db.moderationDecision.count({ where: { caseId: x.caseId } }),
      ).toBe(2);
      expect(
        await db.managementAuditEvent.count({
          where: {
            actorStaffId: b.id,
            action: 'MODERATION_APPEAL_EVIDENCE_ACCESSED',
          },
        }),
      ).toBe(1);
    });
    it('allows reporters to appeal dismissed reports while refusing unaffected authors', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        d = await decision(x, s, 'DISMISS');
      const a = await appeal(x, x.e, d, 'REPORTER', 'Dismissal appeal');
      expect(a.party).toBe('REPORTER');
      await call('post', `moderation/cases/${x.caseId}/appeals`, x.c, {
        decisionId: d.id,
        party: 'AUTHOR',
        reason: 'Not an author enforcement action',
      }).expect(403);
    });
    it('reopens inadequate-enforcement appeals without exposing hidden reported content', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        b = await staff(),
        d = await decision(x, s),
        a = await appeal(x, x.e, d, 'REPORTER', 'Inadequate enforcement');
      await assign(x, s, b, a);
      const r = await resolve(x, b, a);
      expect(r.status).toBe(201);
      expect(r.body.decision.action).toBe('REOPEN');
      expect(
        (await db.taskComment.findUniqueOrThrow({ where: { id: x.item.id } }))
          .moderatedAt,
      ).not.toBeNull();
      expect(
        (await db.moderationCase.findUniqueOrThrow({ where: { id: x.caseId } }))
          .status,
      ).toBe('OPEN');
    });
    it('allows a reporter to challenge restoration and an independent reviewer to hide it again', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        b = await staff();
      await decision(x, s);
      const restored = await decision(x, s, 'UNHIDE'),
        a = await appeal(
          x,
          x.e,
          restored,
          'REPORTER',
          'Restored reported content',
        );
      await assign(x, s, b, a);
      const r = await resolve(x, b, a);
      expect(r.status).toBe(201);
      expect(r.body.decision.action).toBe('HIDE');
      expect(
        (await db.taskComment.findUniqueOrThrow({ where: { id: x.item.id } }))
          .moderatedAt,
      ).not.toBeNull();
    });
    it('keeps appeals pending/escalated when no eligible independent reviewer exists', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        d = await decision(x, s);
      const others = await db.managementStaff.findMany({
        where: { id: { not: s.id }, status: 'ACTIVE' },
        select: { id: true },
      });
      await db.managementStaff.updateMany({
        where: { id: { in: others.map((s) => s.id) } },
        data: { status: 'DISABLED', disabledAt: new Date() },
      });
      try {
        const a = await appeal(x, x.c, d);
        const pending = await db.moderationAppeal.findUniqueOrThrow({
          where: { id: a.id },
        });
        expect(pending.assignedReviewerStaffId).toBeNull();
        expect(pending.status).toBe('PENDING');
        expect(
          (
            await db.moderationCase.findUniqueOrThrow({
              where: { id: x.caseId },
            })
          ).status,
        ).toBe('ESCALATED');
        const r = await resolve(x, s, a, 'UPHOLD');
        expect(r.status).toBe(403);
        const b = await staff();
        await assign(x, s, b, a);
        expect((await resolve(x, b, a, 'UPHOLD')).status).toBe(201);
      } finally {
        await db.managementStaff.updateMany({
          where: { id: { in: others.map((s) => s.id) } },
          data: { status: 'ACTIVE', disabledAt: null },
        });
      }
    });
    it('refuses stale reversals after author deletion and preserves pending appeal history', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        b = await staff(),
        d = await decision(x, s),
        a = await appeal(x, x.c, d);
      await assign(x, s, b, a);
      await call('delete', x.base + '/' + x.item.id, x.c, {
        version: 2,
      }).expect(200);
      expect((await resolve(x, b, a)).status).toBe(409);
      expect(
        (await db.moderationAppeal.findUniqueOrThrow({ where: { id: a.id } }))
          .status,
      ).toBe('PENDING');
      expect(
        (await db.taskComment.findUniqueOrThrow({ where: { id: x.item.id } }))
          .deletedAt,
      ).not.toBeNull();
    });
    it('preserves own minimal appeal access after workspace departure without restoring discussion access', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        d = await decision(x, s);
      await call('post', 'workspaces/' + x.w.id + '/leave', x.c, {}).expect(
        204,
      );
      await call('get', x.base, x.c).expect(404);
      await call('get', 'moderation/cases/' + x.caseId, x.c).expect(200);
      await appeal(x, x.c, d);
    });
    it('deduplicates party appeals and prevents original-decision/case reassociation in SQL', async () => {
      const x = await commentCase(await fixture()),
        y = await commentCase(await fixture()),
        s = await staff(),
        d = await decision(x, s),
        a = await appeal(x, x.c, d);
      expect((await appeal(x, x.c, d)).id).toBe(a.id);
      await call('post', `moderation/cases/${x.caseId}/appeals`, x.c, {
        decisionId: d.id,
        party: 'AUTHOR',
        reason: 'Different retry',
      }).expect(409);
      await expect(
        db.moderationAppeal.update({
          where: { id: a.id },
          data: { caseId: y.caseId, version: { increment: 1 } },
        }),
      ).rejects.toThrow();
      await expect(
        db.moderationAppeal.create({
          data: {
            caseId: y.caseId,
            originalDecisionId: d.id,
            appellantUserId: x.c.id,
            party: 'AUTHOR',
            reason: 'Cross-case',
          },
        }),
      ).rejects.toThrow();
    });
    it('enforces report, case, actor realm, immutable history and foreign-key restrictions in PostgreSQL', async () => {
      const x = await commentCase(await fixture()),
        s = await staff('OPS');
      await expect(
        db.taskCommentReport.create({
          data: {
            commentId: x.item.id,
            workspaceId: x.w.id,
            reporterUserId: x.b.id,
            reportedVersion: 999,
            reason: 'Wrong version',
          },
        }),
      ).rejects.toThrow();
      await expect(
        db.moderationCase.update({
          where: { id: x.caseId },
          data: { subjectUserId: x.e.id, version: { increment: 1 } },
        }),
      ).rejects.toThrow();
      await expect(
        db.moderationDecision.create({
          data: {
            caseId: x.caseId,
            caseVersionBefore: 1,
            actorStaffId: s.id,
            action: 'DISMISS',
            purposeCode: 'MODERATION_DECISION',
            rationale: 'OPS escalation privilege spoof',
          },
        }),
      ).rejects.toThrow();
      await expect(
        db.moderationDecision.create({
          data: {
            caseId: x.caseId,
            caseVersionBefore: 1,
            actorUserId: x.a.id,
            actorStaffId: s.id,
            action: 'RESOLVE',
            purposeCode: 'MODERATION_DECISION',
            rationale: 'Mixed realm',
          },
        }),
      ).rejects.toThrow();
      await expect(
        db.taskCommentReport.delete({ where: { id: x.report.id } }),
      ).rejects.toThrow();
      await expect(
        db.moderationCase.delete({ where: { id: x.caseId } }),
      ).rejects.toThrow();
    });
    it('rolls back content, case, audit and decisions when transactional publication fails', async () => {
      const x = await commentCase(await fixture()),
        s = await staff();
      await db.$executeRawUnsafe(
        `CREATE FUNCTION cu013_test_publication_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.kind='MODERATION_DECISION_NOTICE' THEN RAISE EXCEPTION 'synthetic publication failure';END IF;RETURN NEW;END $$`,
      );
      await db.$executeRawUnsafe(
        `CREATE TRIGGER cu013_test_publication_failure BEFORE INSERT ON "OutboxEvent" FOR EACH ROW EXECUTE FUNCTION cu013_test_publication_failure()`,
      );
      try {
        const r = await call(
          'post',
          `management/moderation/cases/${x.caseId}/decisions`,
          s,
          {
            purposeCode: 'MODERATION_DECISION',
            version: 1,
            targetVersion: 1,
            action: 'HIDE',
            rationale: 'Atomic failure',
            clientDecisionId: randomUUID(),
          },
        );
        expect(r.status).toBe(500);
        expect(
          (await db.taskComment.findUniqueOrThrow({ where: { id: x.item.id } }))
            .moderatedAt,
        ).toBeNull();
        expect(
          (
            await db.moderationCase.findUniqueOrThrow({
              where: { id: x.caseId },
            })
          ).version,
        ).toBe(1);
        expect(
          await db.moderationDecision.count({ where: { caseId: x.caseId } }),
        ).toBe(0);
        expect(
          await db.managementAuditEvent.count({
            where: { targetId: x.caseId, action: 'MODERATION_CONTENT_CHANGED' },
          }),
        ).toBe(0);
      } finally {
        await db.$executeRawUnsafe(
          'DROP TRIGGER cu013_test_publication_failure ON "OutboxEvent"',
        );
        await db.$executeRawUnsafe(
          'DROP FUNCTION cu013_test_publication_failure()',
        );
      }
    });
    it('keeps private reasons and bodies out of generic audit metadata, notifications and outbox payloads', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        d = await decision(x, s);
      await appeal(x, x.c, d);
      const notices = await db.notification.findMany({
        where: {
          userId: { in: [x.c.id, x.e.id] },
          kind: { startsWith: 'MODERATION_' },
        },
      });
      expect(notices.length).toBeGreaterThan(0);
      for (const n of notices) {
        const payload = JSON.stringify(n.safePayload);
        for (const text of [
          x.item.body,
          'Private report details',
          'Restricted reviewer rationale',
          'Private appellant reason',
          x.c.id,
          x.e.id,
        ])
          expect(payload).not.toContain(text);
        expect(n.workspaceId).toBeNull();
      }
      const events = await db.outboxEvent.findMany({
        where: { kind: { startsWith: 'MODERATION_' } },
      });
      for (const e of events) {
        const text = JSON.stringify(e.safePayload);
        expect(text).not.toContain('Private report details');
        expect(text).not.toContain('Restricted reviewer rationale');
      }
      const response = (await call('get', 'notifications', x.c).expect(200))
        .body;
      expect(JSON.stringify(response)).not.toContain(
        'Private appellant reason',
      );
    });
    it('keeps task supporting-resource counts independent of the chat five-file limit', async () => {
      const x = await fixture(),
        cfg = app.get(ConfigService);
      cfg.set('TASK_FILE_LIMIT', '6');
      try {
        const ids = [];
        for (let n = 0; n < 6; n++) ids.push((await upload(x)).id);
        const i = await comment(x, x.c, 'Six configured task resources', ids);
        expect(i.attachments).toHaveLength(6);
        expect(
          await db.taskAttachment.count({ where: { commentId: i.id } }),
        ).toBe(6);
      } finally {
        cfg.set('TASK_FILE_LIMIT', '2');
      }
    });
    it('audits source-file reuse once and keeps initial create receipts stable after later bindings', async () => {
      const x = await fixture(),
        f = await upload(x);
      await call('post', x.root + '/resources/' + f.id, x.c, {}).expect(200);
      const receipt = {
        body: 'Stable initial receipt',
        clientCommentId: randomUUID(),
        attachmentIds: [f.id.toUpperCase()],
      };
      const i = (await call('post', x.base, x.c, receipt).expect(201)).body;
      const used = (
        await db.fileQuota.findUniqueOrThrow({ where: { userId: x.c.id } })
      ).usedBytes;
      const g = await upload(x);
      await call('patch', x.base + '/' + i.id, x.c, {
        version: 1,
        attachmentIds: [g.id],
      }).expect(200);
      expect(
        (await call('post', x.base, x.c, receipt).expect(201)).body.id,
      ).toBe(i.id);
      expect(await db.taskAttachment.count({ where: { fileId: f.id } })).toBe(
        1,
      );
      expect(
        (await db.fileQuota.findUniqueOrThrow({ where: { userId: x.c.id } }))
          .usedBytes,
      ).toBe(used + BigInt(Buffer.byteLength('Synthetic supporting text\n')));
    });
    it('preserves checksum-matched migrations and enabled SQL-only constraints after upgrade', async () => {
      const rows =
        await db.$queryRaw`SELECT migration_name,checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`;
      for (const r of rows)
        expect(
          createHash('sha256')
            .update(
              readFileSync(
                'prisma/migrations/' + r.migration_name + '/migration.sql',
              ),
            )
            .digest('hex'),
        ).toBe(r.checksum);
      const guards =
        await db.$queryRaw`SELECT tgname,tgenabled::text AS tgenabled FROM pg_trigger WHERE NOT tgisinternal AND tgname LIKE 'cu013_%'`;
      expect(guards.length).toBeGreaterThanOrEqual(17);
      expect(guards.every((g) => g.tgenabled === 'O')).toBe(true);
      const x = await commentCase(await fixture());
      await expect(
        db.taskComment.update({
          where: { id: x.item.id },
          data: { moderatedAt: new Date(), version: { increment: 1 } },
        }),
      ).rejects.toThrow();
      expect(
        (await db.taskComment.findUniqueOrThrow({ where: { id: x.item.id } }))
          .moderatedAt,
      ).toBeNull();
    });
    it('makes workspace report closure appealable by its original reporter without widening workspace scope', async () => {
      const x = await fixture(),
        base = 'workspaces/' + x.w.id + '/chat';
      const m = (
        await call('post', base + '/messages', x.a, {
          text: 'Reported workspace content',
          clientMessageId: randomUUID(),
        }).expect(201)
      ).body;
      const r = (
        await call('post', base + '/messages/' + m.id + '/reports', x.e, {
          reason: 'Private workspace reason',
        }).expect(201)
      ).body;
      await call('post', base + '/reports/' + r.id + '/decisions', x.a, {
        version: 1,
        action: 'CLOSE',
        reason: 'Scoped workspace close',
      }).expect(200);
      const row = await db.moderationCase.findUniqueOrThrow({
          where: { messageReportId: r.id },
        }),
        d = await db.moderationDecision.findFirstOrThrow({
          where: { caseId: row.id },
        });
      expect(d.actorUserId).toBe(x.a.id);
      expect(d.action).toBe('RESOLVE');
      await appeal(
        { ...x, caseId: row.id },
        x.e,
        d,
        'REPORTER',
        'Dismissed original report',
      );
      await call('get', base + '/reports/' + r.id, x.e).expect(403);
    });
    it('retains DM continuation and narrow platform case review after workspace departure', async () => {
      const x = await dmCase(),
        s = await staff();
      await call('post', 'workspaces/' + x.w.id + '/leave', x.b, {}).expect(
        204,
      );
      await call('get', x.dmBase + '/messages', x.b).expect(200);
      const evidence = (
        await call(
          'post',
          'management/moderation/cases/' + x.caseId + '/evidence',
          s,
          { purposeCode: 'REPORT_REVIEW' },
        ).expect(201)
      ).body;
      expect(evidence.reportedText).toBe('Reported private DM');
      expect(JSON.stringify(evidence)).not.toContain(
        'Unrelated secret neighbor',
      );
    });
    it('preserves the other party pending appeal and limits appeal evidence to the selected party', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        b = await staff(),
        d = await decision(x, s),
        author = await appeal(x, x.c, d),
        reporter = await appeal(
          x,
          x.e,
          d,
          'REPORTER',
          'Other party private appeal',
        );
      await assign(x, s, b, author);
      const evidence = (
        await call(
          'post',
          `management/moderation/cases/${x.caseId}/appeals/${author.id}/evidence`,
          b,
          { purposeCode: 'APPEAL_REVIEW' },
        ).expect(201)
      ).body;
      expect(JSON.stringify(evidence)).not.toContain(
        'Other party private appeal',
      );
      expect((await resolve(x, b, author)).status).toBe(201);
      expect(
        (
          await db.moderationAppeal.findUniqueOrThrow({
            where: { id: reporter.id },
          })
        ).status,
      ).toBe('PENDING');
      expect(
        (await db.moderationCase.findUniqueOrThrow({ where: { id: x.caseId } }))
          .status,
      ).toBe('APPEALED');
    });
    it('rechecks live staff demotion, revoked factors and deleted source context', async () => {
      const x = await commentCase(await fixture()),
        s = await staff();
      await db.managementStaff.update({
        where: { id: s.id },
        data: { role: 'OPS' },
      });
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/evidence`,
        s,
        { purposeCode: 'REPORT_REVIEW' },
      ).expect(401);
      const b = await staff();
      await db.managementMfaFactor.updateMany({
        where: { staffId: b.id },
        data: { revokedAt: new Date() },
      });
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/evidence`,
        b,
        { purposeCode: 'REPORT_REVIEW' },
      ).expect(401);
      const c = await staff();
      await db.task.update({
        where: { id: x.t.id },
        data: {
          deletedAt: new Date(),
          deletedById: x.c.id,
          version: { increment: 1 },
        },
      });
      await call(
        'post',
        `management/moderation/cases/${x.caseId}/evidence`,
        c,
        { purposeCode: 'REPORT_REVIEW' },
      ).expect(409);
    });
    it('delivers staff DM moderation through authorized minimal realtime invalidations only', async () => {
      const x = await dmCase(),
        s = await staff();
      const connect = (a) =>
        new Promise((resolve, reject) => {
          const socket = io('http://127.0.0.1:' + http.address().port, {
            path: '/api/v1/chat/socket.io',
            transports: ['websocket'],
            auth: { token: a.token },
            reconnection: false,
            timeout: 3000,
          });
          sockets.push(socket);
          socket.once('connect', () => resolve(socket));
          socket.once('connect_error', reject);
        });
      await expect(connect(s)).rejects.toThrow();
      const socket = await connect(x.b);
      const ack = await new Promise((resolve, reject) =>
        socket
          .timeout(3000)
          .emit('dm.subscribe', { conversationId: x.conversationId }, (e, r) =>
            e ? reject(e) : resolve(r),
          ),
      );
      expect(ack.ok).toBe(true);
      const events = [];
      socket.on('dm.event.v1', (e) => events.push(e));
      await decision(x, s);
      const published = await db.outboxEvent.findFirstOrThrow({
        where: {
          kind: 'DM_MESSAGE_UPDATED',
          safePayload: { path: ['entityId'], equals: x.item.id },
        },
        orderBy: { createdAt: 'desc' },
      });
      const until = Date.now() + 5000;
      while (
        Date.now() < until &&
        !events.some((e) => e.eventId === published.id)
      )
        await new Promise((r) => setTimeout(r, 50));
      const event = events.find((e) => e.eventId === published.id);
      expect(event).toBeDefined();
      expect(event.messageId).toBe(x.item.id);
      expect(event.version).toBe(2);
      expect(Object.keys(event).sort()).toEqual(
        ['eventId', 'conversationId', 'type', 'messageId', 'version'].sort(),
      );
      const view = (
        await call('get', x.dmBase + '/messages/' + x.item.id, x.b).expect(200)
      ).body;
      expect(view.status).toBe('MODERATED');
      expect(view.text).not.toBe('Reported private DM');
      socket.disconnect();
    }, 15000);
    it('rejects a SQL reversal whose action does not reverse that party original decision', async () => {
      const x = await commentCase(await fixture()),
        s = await staff(),
        b = await staff(),
        d = await decision(x, s),
        a = await appeal(x, x.c, d);
      await assign(x, s, b, a);
      const row = await db.moderationCase.findUniqueOrThrow({
          where: { id: x.caseId },
        }),
        pending = await db.moderationAppeal.findUniqueOrThrow({
          where: { id: a.id },
        });
      const wrong = await db.moderationDecision.create({
        data: {
          caseId: x.caseId,
          caseVersionBefore: row.version,
          actorStaffId: b.id,
          action: 'REOPEN',
          originalDecisionId: d.id,
          purposeCode: 'APPEAL_REVIEW',
          rationale: 'Synthetic invalid resolution linkage probe',
        },
      });
      await expect(
        db.moderationAppeal.update({
          where: { id: a.id },
          data: {
            status: 'REVERSED',
            reviewerStaffId: b.id,
            resolutionDecisionId: wrong.id,
            resolvedAt: new Date(),
            version: pending.version + 1,
          },
        }),
      ).rejects.toThrow();
      expect(
        (await db.moderationAppeal.findUniqueOrThrow({ where: { id: a.id } }))
          .status,
      ).toBe('PENDING');
      expect(
        (await db.taskComment.findUniqueOrThrow({ where: { id: x.item.id } }))
          .moderatedAt,
      ).not.toBeNull();
    });
    it('allows text-only comments with an empty attachment list while file services are unconfigured', async () => {
      const x = await fixture(),
        cfg = app.get(ConfigService);
      cfg.set('TASK_FILE_LIMIT', '');
      store.active = false;
      scanner.active = false;
      try {
        const i = await comment(
          x,
          x.c,
          'Text does not activate file providers',
          [],
        );
        expect(i.attachments).toEqual([]);
        expect(i.body).toBe('Text does not activate file providers');
        await call('patch', x.base + '/' + i.id, x.c, {
          version: 1,
          body: 'Text-only edit',
          attachmentIds: [],
        }).expect(200);
      } finally {
        cfg.set('TASK_FILE_LIMIT', '2');
        store.active = true;
        scanner.active = true;
      }
    });
  },
);
