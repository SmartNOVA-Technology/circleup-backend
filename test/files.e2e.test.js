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
import { ConfigService } from '@nestjs/config';
import { randomUUID, createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { writeFile, readFile } from 'node:fs/promises';
import request from 'supertest';
import { io } from 'socket.io-client';
import { AppModule } from '../dist/app.module.js';
import { DatabaseService } from '../dist/database/database.module.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import { ManagementAccessTokens } from '../dist/modules/management-auth/access-tokens.js';
import { EmailDelivery } from '../dist/modules/customer-auth/email.js';
import {
  PrivateObjectStore,
  MalwareScanner,
  S3PrivateObjectStore,
  TlsClamScanner,
} from '../dist/modules/attachments/adapters.js';
import { FilesService } from '../dist/modules/attachments/files.service.js';
import { FileScanWorker } from '../dist/modules/attachments/scan.worker.js';
import { ChatService, dbTime } from '../dist/modules/chat/chat.service.js';
import { configureHttp } from '../dist/common/http.js';
import {
  tokenHash,
  opaqueToken,
} from '../dist/modules/customer-auth/crypto.js';
import { validateEnvironment } from '../dist/config/environment.js';
import { MIME } from '../dist/modules/attachments/policy.js';
import { ControlledPrivateStore, ControlledScanner } from './file-adapters.js';
import { samples, office } from './file-fixtures.js';
const url = process.env.TEST_DATABASE_URL;
const suite =
  url && new URL(url).pathname.startsWith('/circleup_test_be002_')
    ? describe
    : describe.skip;
suite(
  'CU-BE-012 real PostgreSQL and HTTP, simulated private storage/scanning',
  () => {
    let app, other, db, http, tokens, worker, files, store, scanner, data;
    const sockets = [];
    const sha = (b) => createHash('sha256').update(b).digest('hex');
    const call = (method, path, a, body, server = http) => {
      const r = request(server)[method]('/api/v1/' + path);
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
              profile: { create: { displayName: 'Synthetic' } },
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
    async function fixture(kind = 'GROUP') {
      const a = await actor(),
        b = await actor(),
        outsider = await actor();
      const w = (
        await call('post', 'workspaces', a, {
          name: 'Synthetic file context',
          kind,
        }).expect(201)
      ).body;
      await db.workspaceMember.create({
        data: { workspaceId: w.id, userId: b.id, role: 'MEMBER' },
      });
      const x = {
        a,
        b,
        outsider,
        w,
        ctx: { context: 'WORKSPACE_CHAT', workspaceId: w.id },
        base: `workspaces/${w.id}/chat`,
      };
      return x;
    }
    async function dmFixture() {
      const x = await fixture();
      const r = (
        await call('post', 'dm/requests', x.a, {
          workspaceId: x.w.id,
          recipientId: x.b.id,
        }).expect(201)
      ).body;
      const a = (
        await call('post', `dm/requests/${r.id}/accept`, x.b, {}).expect(200)
      ).body;
      x.conversationId = a.conversationId;
      x.ctx = { context: 'DIRECT_MESSAGE', conversationId: a.conversationId };
      x.base = 'dm/conversations/' + a.conversationId;
      return x;
    }
    async function taskFixture() {
      const x = await fixture();
      const p = (
        await call('post', `workspaces/${x.w.id}/plans`, x.a, {
          title: 'File resources',
        }).expect(201)
      ).body;
      const t = (
        await call('post', `workspaces/${x.w.id}/plans/${p.id}/tasks`, x.a, {
          title: 'Synthetic task',
        }).expect(201)
      ).body;
      x.p = p;
      x.t = t;
      x.ctx = {
        context: 'TASK',
        workspaceId: x.w.id,
        planId: p.id,
        taskId: t.id,
      };
      x.resources = `workspaces/${x.w.id}/plans/${p.id}/tasks/${t.id}/resources`;
      return x;
    }
    function intentBody(x, ext = 'txt', body = data[ext], extra = {}) {
      return {
        ...x.ctx,
        clientUploadId: randomUUID(),
        filename: 'sensitive-name.' + ext,
        mimeType: MIME[ext],
        sizeBytes: body.length,
        sha256: sha(body),
        ...extra,
      };
    }
    async function intent(
      x,
      ext = 'txt',
      body = data[ext],
      extra = {},
      a = x.a,
    ) {
      return (
        await call(
          'post',
          'files/upload-intents',
          a,
          intentBody(x, ext, body, extra),
        ).expect(201)
      ).body;
    }
    async function upload(x, f, b = data.txt, a = x.a) {
      return call('put', `files/${f.id}/content`, a)
        .set('content-type', 'application/octet-stream')
        .send(b)
        .expect(204);
    }
    async function clean(x, ext = 'txt', b = data[ext], a = x.a) {
      const f = await intent(x, ext, b, {}, a);
      await upload(x, f, b, a);
      await call('post', `files/${f.id}/complete`, a, {}).expect(202);
      await worker.runOne();
      expect(
        (await db.storedFile.findUnique({ where: { id: f.id } })).state,
      ).toBe('READY');
      return f;
    }
    async function send(
      x,
      ids = [],
      text = 'Message with secure files',
      a = x.a,
    ) {
      return (
        await call('post', x.base + '/messages', a, {
          text,
          clientMessageId: randomUUID(),
          attachmentIds: ids,
        }).expect(201)
      ).body;
    }
    async function drain() {
      for (let i = 0; i < 50 && (await worker.runOne()); i++);
    }
    async function makeApp() {
      const m = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(EmailDelivery)
        .useValue({ send: async () => {} })
        .overrideProvider(PrivateObjectStore)
        .useValue(store)
        .overrideProvider(MalwareScanner)
        .useValue(scanner)
        .compile();
      const a = m.createNestApplication({ logger: false });
      configureHttp(
        a,
        { CORS_ALLOWED_ORIGINS: ['http://localhost:3001'] },
        { request() {} },
      );
      await a.listen(0, '127.0.0.1');
      return a;
    }
    beforeAll(async () => {
      Object.assign(process.env, {
        DM_REQUESTS_PER_HOUR: '10',
        FILE_UPLOAD_TIMEOUT_MS: '5000',
        FILE_DOWNLOAD_TIMEOUT_MS: '5000',
        FILE_INTENTS_PER_MINUTE: '100',
        FILE_DOWNLOADS_PER_MINUTE: '100',
        FILE_SCAN_MAX_ATTEMPTS: '3',
        FILE_SCAN_TIMEOUT_MS: '5000',
        FILE_SCAN_LEASE_MS: '10000',
        FILE_SCAN_RETRY_SECONDS: '1',
        TASK_FILE_LIMIT: '2',
      });
      store = new ControlledPrivateStore();
      await store.init();
      scanner = new ControlledScanner();
      data = await samples();
      app = await makeApp();
      db = app.get(DatabaseService);
      tokens = app.get(CustomerAccessTokens);
      http = app.getHttpServer();
      worker = app.get(FileScanWorker);
      files = app.get(FilesService);
      other = await makeApp();
    }, 30000);
    beforeEach(async () => {
      store.active = true;
      store.invalidHead = false;
      scanner.active = true;
      scanner.verdict = 'CLEAN';
      scanner.delay = 0;
      await db.fileScanJob.updateMany({
        where: { state: 'RETRY' },
        data: { availableAt: new Date(Date.now() - 1000) },
      });
      await drain();
      await db.authRateLimit.deleteMany();
    });
    afterAll(async () => {
      for (const s of sockets) s.disconnect();
      await other?.close();
      await app?.close();
      await store?.close();
    });
    it('upgrades nine to ten retaining legacy attachment metadata without inventing scan proof or charging twice', async () => {
      const a = await db.chatAttachment.findUniqueOrThrow({
          where: { id: process.env.LEGACY_FILE_ATTACHMENT_ID },
        }),
        t = await db.taskAttachment.findUniqueOrThrow({
          where: { id: process.env.LEGACY_FILE_TASK_ATTACHMENT_ID },
        });
      expect(a.fileId).toBeNull();
      expect(t.fileId).toBeNull();
      expect(a.originalName).toBe('private legacy.txt');
      expect(await db.storedFile.count()).toBe(0);
      expect(await db.fileQuota.count()).toBe(0);
      expect(
        await db.$queryRaw`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
      ).toHaveLength(15);
    });
    it('keeps external adapters disabled and rejects unapproved configuration', async () => {
      expect(new S3PrivateObjectStore(app.get(ConfigService)).enabled()).toBe(
        false,
      );
      expect(new TlsClamScanner(app.get(ConfigService)).enabled()).toBe(false);
      expect(() =>
        validateEnvironment({ ...process.env, FILE_STORAGE_ENABLED: 'true' }),
      ).toThrow();
      expect(() =>
        validateEnvironment({ ...process.env, DM_REQUESTS_PER_HOUR: '11' }),
      ).toThrow();
      const x = await fixture();
      store.active = false;
      await call('post', 'files/upload-intents', x.a, intentBody(x)).expect(
        503,
      );
      expect(
        await db.storedFile.count({ where: { ownerUserId: x.a.id } }),
      ).toBe(0);
      store.active = true;
      scanner.active = false;
      await call('post', 'files/upload-intents', x.a, intentBody(x)).expect(
        503,
      );
    });
    it.each(['jpg', 'png', 'webp', 'pdf', 'docx', 'xlsx', 'txt'])(
      'verifies actual %s format and returns only a private authorized stream after scanning and binding',
      async (ext) => {
        const x = await fixture(),
          f = await intent(x, ext);
        await call('get', `files/${f.id}/content`, x.a).expect(404);
        await upload(x, f, data[ext]);
        await call('post', `files/${f.id}/complete`, x.a, {}).expect(202);
        await call('get', `files/${f.id}/content`, x.a).expect(404);
        await worker.runOne();
        const m = await send(x, [f.id]);
        expect(m.attachments[0].fileId).toBe(f.id);
        const r = await call('get', `files/${f.id}/content`, x.b).expect(200);
        expect(r.body).toEqual(data[ext]);
        expect(JSON.stringify(m)).not.toContain('sensitive-name');
        expect(
          JSON.stringify(
            (await call('get', `files/${f.id}`, x.b).expect(200)).body,
          ),
        ).not.toMatch(/storageKey|objectVersion|https?:|sensitive-name/);
      },
    );
    it.each(['svg', 'html', 'js', 'exe', 'zip'])(
      'rejects unsupported %s metadata without creating a reservation',
      async (ext) => {
        const x = await fixture();
        await call(
          'post',
          'files/upload-intents',
          x.a,
          intentBody(x, 'txt', data.txt, {
            filename: 'file.' + ext,
            mimeType: 'application/octet-stream',
          }),
        ).expect(415);
        expect(await db.fileQuota.count({ where: { userId: x.a.id } })).toBe(0);
      },
    );
    it.each([
      'mismatch',
      'html',
      'zip',
      'polyglot',
      'bomb',
      'macro',
      'external',
      'malformed',
      'office-shape',
      'jpeg-polyglot',
    ])(
      'rejects %s actual content and never exposes the bytes',
      async (mode) => {
        const x = await fixture();
        let ext = 'txt',
          b = Buffer.from('<script>alert(1)</script>');
        if (mode === 'mismatch') {
          ext = 'png';
          b = data.jpg;
        }
        if (mode === 'zip') {
          ext = 'docx';
          b = Buffer.from('PK invalid archive');
        }
        if (mode === 'polyglot') {
          ext = 'png';
          b = Buffer.concat([data.png, Buffer.from('<script>evil</script>')]);
        }
        if (mode === 'bomb') {
          ext = 'docx';
          b = office('docx', { 'word/bomb.xml': 'A'.repeat(8_000_001) });
        }
        if (mode === 'macro') {
          ext = 'docx';
          b = office('docx', { 'word/vbaProject.bin': 'synthetic' });
        }
        if (mode === 'external') {
          ext = 'docx';
          b = office('docx', {
            'word/_rels/document.xml.rels':
              '<Relationships><Relationship TargetMode="External" Target="https://example.invalid"/></Relationships>',
          });
        }
        if (mode === 'malformed') {
          ext = 'pdf';
          b = Buffer.from('%PDF-1.7 malformed\n%%EOF');
        }
        if (mode === 'office-shape') {
          ext = 'docx';
          b = office('docx', { 'word/document.xml': '<html/>' });
        }
        if (mode === 'jpeg-polyglot') {
          ext = 'jpg';
          b = Buffer.concat([
            data.jpg,
            office('docx'),
            Buffer.from([255, 217]),
          ]);
        }
        const f = await intent(x, ext, b);
        await upload(x, f, b);
        await call('post', `files/${f.id}/complete`, x.a, {}).expect(202);
        await worker.runOne();
        expect(
          (await db.storedFile.findUnique({ where: { id: f.id } })).state,
        ).toBe('REJECTED');
        await call('get', `files/${f.id}/content`, x.a).expect(404);
        await call('post', x.base + '/messages', x.a, {
          clientMessageId: randomUUID(),
          attachmentIds: [f.id],
        }).expect(404);
      },
    );
    it('normalizes filenames, checks MIME, refuses paths/control characters and client verdict/key substitution', async () => {
      const x = await fixture();
      for (const filename of [
        '../file.txt',
        'C:\\file.txt',
        'bad\u202efile.txt',
        'x.exe.txt',
      ])
        await call(
          'post',
          'files/upload-intents',
          x.a,
          intentBody(x, 'txt', data.txt, { filename }),
        ).expect(filename === 'x.exe.txt' ? 415 : 400);
      await call(
        'post',
        'files/upload-intents',
        x.a,
        intentBody(x, 'png', data.png, { mimeType: 'text/plain' }),
      ).expect(415);
      for (const payload of [
        { text: null, clientMessageId: randomUUID() },
        { text: 'x', attachmentIds: null, clientMessageId: randomUUID() },
      ])
        await call('post', x.base + '/messages', x.a, payload).expect(400);
      for (const extra of [
        { state: 'READY' },
        { storageKey: 'attacker/key' },
        { verifiedMime: 'text/plain' },
      ])
        await call('post', 'files/upload-intents', x.a, {
          ...intentBody(x),
          ...extra,
        }).expect(400);
    });
    it('enforces bounded streaming, declared size and actual digest without an API memory buffer', async () => {
      const x = await fixture(),
        f = await intent(x);
      await call('put', `files/${f.id}/content`, x.a)
        .set('content-type', 'application/octet-stream')
        .set('Content-Length', '25000001')
        .send(Buffer.alloc(1))
        .expect(413);
      const c = { userId: x.a.id, sessionId: x.a.sessionId };
      await expect(
        files.upload(
          c,
          f.id,
          Readable.from([Buffer.alloc(data.txt.length + 1)]),
          'application/octet-stream',
          String(data.txt.length),
        ),
      ).rejects.toThrow();
      expect(
        (await db.storedFile.findUnique({ where: { id: f.id } })).state,
      ).toBe('REJECTED');
      const g = await intent(x);
      await call('put', `files/${g.id}/content`, x.a)
        .set('content-type', 'application/octet-stream')
        .send(Buffer.alloc(data.txt.length, 65))
        .expect(409);
      await call('get', `files/${g.id}/content`, x.a).expect(404);
    });
    it('accepts exactly 25,000,000 streamed bytes and accounts the verified object using decimal units', async () => {
      const x = await fixture(),
        body = Buffer.alloc(25_000_000, 65),
        f = await intent(x, 'txt', body);
      await upload(x, f, body);
      await call('post', `files/${f.id}/complete`, x.a, {}).expect(202);
      await worker.runOne();
      const actual = await db.storedFile.findUniqueOrThrow({
        where: { id: f.id },
      });
      expect(actual.state).toBe('READY');
      expect(actual.observedBytes).toBe(25_000_000n);
      expect(
        (await call('get', 'files/quota', x.a).expect(200)).body.usedBytes,
      ).toBe(25_000_000);
    }, 15000);
    it('makes intent/finalization idempotent, prevents overwrites and reconciles unused reserved bytes exactly once', async () => {
      const x = await fixture(),
        b = intentBody(x, 'txt', data.txt, { sizeBytes: 100 });
      const first = (
        await call('post', 'files/upload-intents', x.a, b).expect(201)
      ).body;
      expect(
        (await call('post', 'files/upload-intents', x.a, b).expect(201)).body
          .id,
      ).toBe(first.id);
      await call('post', 'files/upload-intents', x.a, {
        ...b,
        sizeBytes: 101,
      }).expect(409);
      await upload(x, first);
      await call('put', `files/${first.id}/content`, x.a)
        .set('content-type', 'application/octet-stream')
        .send(data.txt)
        .expect(409);
      const results = await Promise.all([
        call('post', `files/${first.id}/complete`, x.a, {}),
        call('post', `files/${first.id}/complete`, x.a, {}),
      ]);
      expect(results.map((r) => r.status)).toEqual([202, 202]);
      expect(await db.fileScanJob.count({ where: { fileId: first.id } })).toBe(
        1,
      );
      expect(
        (await files.quota({ userId: x.a.id, sessionId: x.a.sessionId }))
          .usedBytes,
      ).toBe(data.txt.length);
      await worker.runOne();
      await call('post', `files/${first.id}/complete`, x.a, {}).expect(202);
    });
    it('checks pinned private-object identity and integrity at finalize and again inside the scanner', async () => {
      const x = await fixture(),
        f = await intent(x);
      await upload(x, f);
      store.invalidHead = true;
      await call('post', `files/${f.id}/complete`, x.a, {}).expect(409);
      store.invalidHead = false;
      await call('post', `files/${f.id}/complete`, x.a, {}).expect(202);
      const row = await db.storedFile.findUnique({ where: { id: f.id } });
      await writeFile(
        store.objects.get(row.storageKey).path,
        Buffer.alloc(data.txt.length, 65),
      );
      await worker.runOne();
      expect(
        (await db.storedFile.findUnique({ where: { id: f.id } })).failureCode,
      ).toBe('INTEGRITY');
      await call('get', `files/${f.id}/content`, x.a).expect(404);
    });
    it.each(['REJECTED', 'INCONCLUSIVE', 'ERROR', 'TIMEOUT'])(
      'quarantines %s scanner outcomes, persisting retries without publishing READY',
      async (verdict) => {
        const x = await fixture(),
          f = await intent(x);
        await upload(x, f);
        await call('post', `files/${f.id}/complete`, x.a, {}).expect(202);
        scanner.verdict = verdict === 'TIMEOUT' ? 'CLEAN' : verdict;
        if (verdict === 'TIMEOUT') {
          scanner.delay = 100;
          const config = app.get(ConfigService),
            get = config.get.bind(config);
          const spy = vi
            .spyOn(config, 'get')
            .mockImplementation((k, ...rest) =>
              k === 'FILE_SCAN_TIMEOUT_MS' ? 20 : get(k, ...rest),
            );
          try {
            await worker.runOne();
          } finally {
            spy.mockRestore();
          }
        } else await worker.runOne();
        const row = await db.storedFile.findUnique({ where: { id: f.id } });
        expect(row.state).toBe(
          verdict === 'REJECTED' ? 'REJECTED' : 'SCANNING',
        );
        await call('get', `files/${f.id}/content`, x.a).expect(404);
        const job = await db.fileScanJob.findUnique({
          where: { fileId: f.id },
        });
        expect(job.state).toBe(verdict === 'REJECTED' ? 'DEAD' : 'RETRY');
      },
    );
    it('uses durable leases for parallel workers and resumes crashed/expired leases without double publishing', async () => {
      const x = await fixture(),
        f = await intent(x);
      await upload(x, f);
      await call('post', `files/${f.id}/complete`, x.a, {}).expect(202);
      await db.fileScanJob.update({
        where: { fileId: f.id },
        data: {
          state: 'LEASED',
          leaseToken: randomUUID(),
          leaseUntil: new Date(Date.now() - 1000),
          attempts: 1,
        },
      });
      const calls = scanner.calls;
      const results = await Promise.all([
        worker.runOne(),
        other.get(FileScanWorker).runOne(),
      ]);
      expect(results.filter(Boolean)).toHaveLength(1);
      expect(scanner.calls - calls).toBe(1);
      expect(
        await db.auditEvent.count({
          where: { entityId: f.id, action: 'FILE_READY' },
        }),
      ).toBe(1);
      expect(
        (await db.fileScanJob.findUnique({ where: { fileId: f.id } })).attempts,
      ).toBe(2);
    });
    it('enforces 500,000,000-byte global quota across nodes and contexts under concurrent reservation', async () => {
      const x = await fixture();
      for (let i = 0; i < 19; i++)
        await intent(x, 'txt', data.txt, { sizeBytes: 25000000 });
      const bodies = [
        intentBody(x, 'txt', data.txt, { sizeBytes: 25000000 }),
        intentBody(x, 'txt', data.txt, { sizeBytes: 25000000 }),
      ];
      const r = await Promise.all(
        bodies.map((b, i) =>
          call(
            'post',
            'files/upload-intents',
            x.a,
            b,
            i ? other.getHttpServer() : http,
          ),
        ),
      );
      expect(r.map((r) => r.status).sort()).toEqual([201, 409]);
      expect((await call('get', 'files/quota', x.a).expect(200)).body).toEqual({
        usedBytes: 500000000,
        limitBytes: 500000000,
      });
      await intent(x, 'txt', data.txt, {}, x.b);
      await expect(
        db.fileQuota.update({
          where: { userId: x.a.id },
          data: { usedBytes: 0 },
        }),
      ).rejects.toThrow();
    });
    it('expires only never-started absent objects with an explicit TTL and releases capacity once', async () => {
      const x = await fixture(),
        config = app.get(ConfigService),
        get = config.get.bind(config),
        spy = vi
          .spyOn(config, 'get')
          .mockImplementation((k, ...rest) =>
            k === 'FILE_UPLOAD_INTENT_TTL_SECONDS' ? 1 : get(k, ...rest),
          );
      let f;
      try {
        f = await intent(x);
      } finally {
        spy.mockRestore();
      }
      await new Promise((r) => setTimeout(r, 1050));
      expect(
        await Promise.all([
          worker.reconcileOne(),
          other.get(FileScanWorker).reconcileOne(),
        ]),
      ).toContain(true);
      expect(
        (await db.storedFile.findUnique({ where: { id: f.id } })).state,
      ).toBe('EXPIRED');
      expect(
        (await call('get', 'files/quota', x.a).expect(200)).body.usedBytes,
      ).toBe(0);
      expect(await worker.reconcileOne()).toBe(false);
      await call('post', `files/${f.id}/complete`, x.a, {}).expect(409);
    });
    it('enforces five distinct message files at create/edit and races the last slot atomically', async () => {
      const x = await fixture(),
        fs = [];
      for (let i = 0; i < 6; i++) fs.push(await clean(x));
      const m = await send(
        x,
        fs.slice(0, 4).map((f) => f.id),
      );
      await call('post', x.base + '/messages', x.a, {
        clientMessageId: randomUUID(),
        attachmentIds: fs.map((f) => f.id),
      }).expect(400);
      await call('post', x.base + '/messages', x.a, {
        clientMessageId: randomUUID(),
        attachmentIds: [fs[4].id, fs[4].id],
      }).expect(400);
      const r = await Promise.all(
        fs.slice(4).map((f) =>
          call('post', `files/${f.id}/bind`, x.a, {
            messageId: m.id,
            version: m.version,
          }),
        ),
      );
      expect(r.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(
        await db.chatAttachment.count({
          where: { messageId: m.id, status: 'READY' },
        }),
      ).toBe(5);
      const current = (
        await call('get', x.base + '/messages/' + m.id, x.a).expect(200)
      ).body;
      const unused = fs
        .slice(4)
        .find((f) => !current.attachments.some((a) => a.fileId === f.id));
      await call('patch', x.base + '/messages/' + m.id, x.a, {
        version: current.version,
        attachmentIds: [unused.id],
      }).expect(409);
    });
    it('supports attachment-only messages/replies and idempotency receipts while preserving last-file content constraints', async () => {
      const x = await fixture(),
        f = await clean(x),
        clientMessageId = randomUUID(),
        b = { clientMessageId, attachmentIds: [f.id] };
      const m = (await call('post', x.base + '/messages', x.a, b).expect(201))
        .body;
      expect(m.text).toBe('');
      expect(
        (await call('post', x.base + '/messages', x.a, b).expect(201)).body.id,
      ).toBe(m.id);
      await call('post', x.base + '/messages', x.a, {
        ...b,
        attachmentIds: [],
      }).expect(400);
      const g = await clean(x);
      await call('post', x.base + '/messages', x.a, {
        clientMessageId: randomUUID(),
        attachmentIds: [g.id],
        replyToMessageId: m.id,
      }).expect(201);
      await call('delete', `files/${f.id}`, x.a).expect(409);
      await call('delete', x.base + '/messages/' + m.id, x.a, {
        version: m.version,
      }).expect(200);
      await call('get', `files/${f.id}/content`, x.b).expect(404);
    });
    it('denies cross-workspace/unbound/owner-substituted file access and rebinds', async () => {
      const x = await fixture(),
        y = await fixture(),
        f = await clean(x);
      await call('get', `files/${f.id}`, x.b).expect(404);
      await call('put', `files/${f.id}/content`, x.b)
        .set('content-type', 'application/octet-stream')
        .send(data.txt)
        .expect(404);
      await call('post', y.base + '/messages', y.a, {
        text: 'x',
        clientMessageId: randomUUID(),
        attachmentIds: [f.id],
      }).expect(404);
      await call('post', x.base + '/messages', x.b, {
        text: 'x',
        clientMessageId: randomUUID(),
        attachmentIds: [f.id],
      }).expect(404);
      await send(x, [f.id]);
      await call('post', x.base + '/messages', x.a, {
        text: 'other',
        clientMessageId: randomUUID(),
        attachmentIds: [f.id],
      }).expect(409);
      await call('get', `files/${f.id}/content`, y.a).expect(404);
    });
    it('enforces BUSINESS from-join history and membership epochs, including invited/rejoined customers', async () => {
      const x = await fixture('BUSINESS'),
        f = await clean(x);
      await send(x, [f.id]);
      const own = await clean(x, 'txt', data.txt, x.b);
      const ownMessage = await send(x, [own.id], 'Earlier member file', x.b);
      const receipt = await db.storedFile.findUniqueOrThrow({
        where: { id: own.id },
      });
      const late = await actor();
      await db.workspaceMember.create({
        data: { workspaceId: x.w.id, userId: late.id, role: 'MEMBER' },
      });
      await call('get', `files/${f.id}/content`, late).expect(404);
      await db.workspaceMember.update({
        where: { workspaceId_userId: { workspaceId: x.w.id, userId: late.id } },
        data: { role: 'ADMIN' },
      });
      const report = (
        await call(
          'post',
          x.base + '/messages/' + ownMessage.id + '/reports',
          x.a,
          { reason: 'Synthetic case' },
        ).expect(201)
      ).body;
      const evidence = (
        await call('get', x.base + '/reports/' + report.id, late).expect(200)
      ).body;
      expect(evidence.message.text).toBe('Earlier member file');
      expect(evidence.message.attachments).toEqual([]);
      await call('get', `files/${own.id}/content`, late).expect(404);

      await db.workspaceMember.update({
        where: { workspaceId_userId: { workspaceId: x.w.id, userId: x.b.id } },
        data: { status: 'REMOVED', removedAt: new Date() },
      });
      await call('get', `files/${f.id}/content`, x.b).expect(404);
      await db.workspaceMember.update({
        where: { workspaceId_userId: { workspaceId: x.w.id, userId: x.b.id } },
        data: { status: 'ACTIVE', removedAt: null },
      });
      await call('get', `files/${f.id}/content`, x.b).expect(404);
      await call(
        'post',
        'files/upload-intents',
        x.b,
        intentBody(x, 'txt', data.txt, {
          clientUploadId: receipt.clientUploadId,
        }),
      ).expect(404);
    });
    it('retains narrow older epochs after a GROUP policy broadening and grants no invitation file access', async () => {
      const x = await fixture();
      let room = (await call('get', x.base, x.a).expect(200)).body;
      await call('patch', x.base + '/policy', x.a, {
        version: room.version,
        policy: 'FROM_JOIN',
      }).expect(200);
      const f = await clean(x);
      await send(x, [f.id]);
      const late = await actor();
      await db.workspaceMember.create({
        data: { workspaceId: x.w.id, userId: late.id, role: 'MEMBER' },
      });
      room = (await call('get', x.base, x.a).expect(200)).body;
      await call('patch', x.base + '/policy', x.a, {
        version: room.version,
        policy: 'FULL_AVAILABLE',
      }).expect(200);
      await call('get', `files/${f.id}/content`, late).expect(404);
      await call('get', `files/${f.id}/content`, x.outsider).expect(404);
    });
    it('honors archived/read-only and soft-deleted workspace parents plus session/account revocation', async () => {
      const x = await fixture(),
        f = await clean(x);
      await send(x, [f.id]);
      await db.workspace.update({
        where: { id: x.w.id },
        data: { status: 'ARCHIVED', archivedAt: new Date() },
      });
      await call('get', `files/${f.id}/content`, x.b).expect(200);
      await call('post', 'files/upload-intents', x.a, intentBody(x)).expect(
        409,
      );
      await db.session.update({
        where: { id: x.b.sessionId },
        data: { revokedAt: new Date() },
      });
      await call('get', `files/${f.id}/content`, x.b).expect(401);
      await db.user.update({
        where: { id: x.a.id },
        data: { status: 'SUSPENDED' },
      });
      await call('get', `files/${f.id}/content`, x.a).expect(401);
    });
    it('denies deleted/moderated message resources and restores only after authorized unhide', async () => {
      const x = await fixture(),
        f = await clean(x),
        m = await send(x, [f.id]);
      const report = (
        await call('post', x.base + '/messages/' + m.id + '/reports', x.b, {
          reason: 'Synthetic report',
        }).expect(201)
      ).body;
      await call('post', x.base + '/reports/' + report.id + '/decisions', x.a, {
        action: 'HIDE',
        reason: 'Synthetic',
        version: 1,
      }).expect(200);
      await call('get', `files/${f.id}/content`, x.a).expect(404);
      await call('post', x.base + '/reports/' + report.id + '/decisions', x.a, {
        action: 'UNHIDE',
        reason: 'Synthetic',
        version: 2,
      }).expect(200);
      await call('get', `files/${f.id}/content`, x.b).expect(200);
    });
    it('keeps accepted DM files private after workspace departure and immediately blocks either direction', async () => {
      const x = await dmFixture(),
        f = await clean(x);
      await send(x, [f.id]);
      await call('get', `files/${f.id}/content`, x.outsider).expect(404);
      await db.workspaceMember.update({
        where: { workspaceId_userId: { workspaceId: x.w.id, userId: x.b.id } },
        data: { status: 'REMOVED', removedAt: new Date() },
      });
      await call('get', `files/${f.id}/content`, x.b).expect(200);
      await call('post', 'dm/blocks', x.b, { userId: x.a.id }).expect(204);
      await call('get', `files/${f.id}/content`, x.a).expect(404);
      await call('get', `files/${f.id}/content`, x.b).expect(404);
      await call('delete', 'dm/blocks/' + x.a.id, x.b).expect(204);
      await call('get', `files/${f.id}/content`, x.b).expect(404);
    });
    it('prevents pending-consent file intents and enforces the DM five-file rule independently of workspace roles', async () => {
      const x = await fixture();
      await call('post', 'files/upload-intents', x.a, {
        ...intentBody(x),
        context: 'DIRECT_MESSAGE',
        workspaceId: undefined,
        conversationId: randomUUID(),
      }).expect(404);
      const d = await dmFixture(),
        fs = [];
      for (let i = 0; i < 6; i++) fs.push(await clean(d));
      const m = await send(
        d,
        fs.slice(0, 5).map((f) => f.id),
      );
      await call('post', `files/${fs[5].id}/bind`, d.a, {
        messageId: m.id,
        version: m.version,
      }).expect(409);
      await call('get', `files/${fs[0].id}/content`, d.b).expect(200);
      await expect(
        db.storedFile.create({
          data: {
            ownerUserId: d.outsider.id,
            context: 'DIRECT_MESSAGE',
            conversationId: d.conversationId,
            clientUploadId: randomUUID(),
            originalName: 'synthetic.txt',
            extension: 'txt',
            claimedMime: 'text/plain',
            reservedBytes: data.txt.length,
            chargedBytes: data.txt.length,
            expectedSha256: sha(data.txt),
            storageKey: 'quarantine/' + randomUUID(),
          },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
    });
    it('enforces task creator/admin/assignee/active collaborator resources and an explicit independent count gate', async () => {
      const x = await taskFixture();
      await call('post', 'files/upload-intents', x.b, intentBody(x)).expect(
        404,
      );
      await db.taskCollaborator.create({
        data: {
          taskId: x.t.id,
          workspaceId: x.w.id,
          userId: x.b.id,
          addedByUserId: x.a.id,
        },
      });
      const f = await clean(x, 'txt', data.txt, x.b);
      await call('post', x.resources + '/' + f.id, x.b, {}).expect(200);
      await call('get', `files/${f.id}/content`, x.a).expect(200);
      await call('get', x.resources, x.a).expect(200);
      await db.taskCollaborator.update({
        where: { taskId_userId: { taskId: x.t.id, userId: x.b.id } },
        data: { removedAt: new Date() },
      });
      await call('get', `files/${f.id}/content`, x.b).expect(404);
      for (let i = 0; i < 2; i++) {
        const g = await clean(x);
        await call('post', x.resources + '/' + g.id, x.a, {}).expect(
          i === 0 ? 200 : 409,
        );
      }
      const cfg = app.get(ConfigService),
        get = cfg.get.bind(cfg),
        spy = vi
          .spyOn(cfg, 'get')
          .mockImplementation((k, ...r) =>
            k === 'TASK_FILE_LIMIT' ? undefined : get(k, ...r),
          );
      try {
        await call('post', 'files/upload-intents', x.a, intentBody(x)).expect(
          503,
        );
      } finally {
        spy.mockRestore();
      }
    });
    it('hides deleted tasks/archived task writes, preserves read access and charges soft-deleted resources until physical purge', async () => {
      const x = await taskFixture(),
        f = await clean(x);
      await call('post', x.resources + '/' + f.id, x.a, {}).expect(200);
      const q = (await call('get', 'files/quota', x.a)).body.usedBytes;
      await call('delete', `files/${f.id}`, x.a).expect(204);
      await call('get', `files/${f.id}/content`, x.a).expect(404);
      expect((await call('get', 'files/quota', x.a)).body.usedBytes).toBe(q);
      await call('post', `files/${f.id}/restore`, x.a, {}).expect(204);
      await call('get', `files/${f.id}/content`, x.a).expect(200);
      await db.plan.update({
        where: { id: x.p.id },
        data: { archivedAt: new Date(), archivedById: x.a.id },
      });
      await call('get', `files/${f.id}/content`, x.a).expect(200);
      await call('delete', `files/${f.id}`, x.a).expect(409);
      await db.plan.update({
        where: { id: x.p.id },
        data: { archivedAt: null, archivedById: null },
      });
      await db.task.update({
        where: { id: x.t.id },
        data: { deletedAt: new Date(), deletedById: x.a.id },
      });
      await call('get', `files/${f.id}/content`, x.a).expect(404);
    });
    it('soft-deletes and restores message attachments under holds without physical deletion or quota release', async () => {
      const x = await fixture(),
        f = await clean(x),
        m = await send(x, [f.id]);
      await db.legalHold.create({
        data: {
          subjectUserId: x.a.id,
          createdByUserId: x.a.id,
          authorityRef: 'synthetic',
          scope: 'FILES',
          reviewAt: new Date(Date.now() + 86400000),
        },
      });
      const q = (await call('get', 'files/quota', x.a)).body.usedBytes;
      await call('delete', `files/${f.id}`, x.a).expect(204);
      expect(
        (await call('get', x.base + '/messages/' + m.id, x.b)).body.attachments,
      ).toEqual([]);
      await call('get', `files/${f.id}/content`, x.b).expect(404);
      await call('post', `files/${f.id}/restore`, x.a, {}).expect(204);
      await call('get', `files/${f.id}/content`, x.b).expect(200);
      expect((await call('get', 'files/quota', x.a)).body.usedBytes).toBe(q);
      expect(store.objects.size).toBeGreaterThan(0);
      await expect(
        db.storedFile.delete({ where: { id: f.id } }),
      ).rejects.toThrow();
    });
    it('rolls back quota, binding and READY transitions when transactional auditing/outbox fails', async () => {
      const x = await fixture();
      await db.$executeRawUnsafe(
        `CREATE FUNCTION file_test_audit_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action IN ('FILE_UPLOAD_INTENT_CREATED','FILE_BOUND','FILE_READY') THEN RAISE EXCEPTION 'synthetic audit failure'; END IF; RETURN NEW; END $$`,
      );
      await db.$executeRawUnsafe(
        'CREATE TRIGGER file_test_audit_fail BEFORE INSERT ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION file_test_audit_fail()',
      );
      try {
        await call('post', 'files/upload-intents', x.a, intentBody(x)).expect(
          500,
        );
        expect(await db.fileQuota.count({ where: { userId: x.a.id } })).toBe(0);
      } finally {
        await db.$executeRawUnsafe(
          'DROP TRIGGER file_test_audit_fail ON "AuditEvent"',
        );
        await db.$executeRawUnsafe('DROP FUNCTION file_test_audit_fail()');
      }
      const f = await clean(x);
      const row = await db.storedFile.findUnique({ where: { id: f.id } });
      const payloads = await db.outboxEvent.findMany({
        where: { safePayload: { path: ['entityId'], equals: f.id } },
      });
      expect(JSON.stringify(payloads)).not.toMatch(
        /sensitive-name|storageKey|objectVersion|https?:/,
      );
      expect(row.verifiedSha256).toBe(sha(data.txt));
    });
    it('restricts direct SQL context tampering, cross-identity references and foreign-key cascades', async () => {
      const x = await fixture(),
        f = await clean(x);
      await send(x, [f.id]);
      await expect(
        db.storedFile.update({
          where: { id: f.id },
          data: { ownerUserId: x.b.id },
        }),
      ).rejects.toThrow();
      await expect(
        db.storedFile.update({
          where: { id: f.id },
          data: { storageKey: 'replacement' },
        }),
      ).rejects.toThrow();
      await expect(db.user.delete({ where: { id: x.a.id } })).rejects.toThrow();
      const staffToken = await app
        .get(ManagementAccessTokens)
        .sign(randomUUID(), randomUUID(), false);
      await call('get', `files/${f.id}/content`, { token: staffToken }).expect(
        401,
      );
      await call('get', `files/${f.id}/content`).expect(401);
    });
    it('enforces ten first contacts/hour across two HTTP nodes and distinct senders, without debiting failed requests', async () => {
      const x = await fixture(),
        peers = [];
      for (let i = 0; i < 11; i++) {
        const p = await actor();
        peers.push(p);
        await db.workspaceMember.create({
          data: { workspaceId: x.w.id, userId: p.id, role: 'MEMBER' },
        });
      }
      await call('post', 'dm/requests', x.a, {
        workspaceId: x.w.id,
        recipientId: x.outsider.id,
      }).expect(404);
      const r = await Promise.all(
        peers.map((p, i) =>
          call(
            'post',
            'dm/requests',
            x.a,
            { workspaceId: x.w.id, recipientId: p.id },
            i % 2 ? other.getHttpServer() : http,
          ),
        ),
      );
      expect(r.filter((r) => r.status === 201)).toHaveLength(10);
      const denied = r.find((r) => r.status === 429);
      expect(Number(denied.headers['retry-after'])).toBeGreaterThan(0);
      await call('post', 'dm/requests', x.b, {
        workspaceId: x.w.id,
        recipientId: peers[0].id,
      }).expect(201);
      expect(
        await db.chatRateEvent.count({
          where: { userId: x.a.id, operation: 'DM_REQUEST' },
        }),
      ).toBe(10);
      const accepted = r.find((r) => r.status === 201),
        peer = peers.find((p) => p.id === accepted.body.recipientId);
      const d = (
        await call(
          'post',
          'dm/requests/' + accepted.body.id + '/accept',
          peer,
          {},
        ).expect(200)
      ).body;
      await call(
        'post',
        'dm/conversations/' + d.conversationId + '/messages',
        x.a,
        {
          clientMessageId: randomUUID(),
          text: 'Accepted traffic remains allowed',
        },
      ).expect(201);
      const failedPeer = peers.find(
        (p) => !r.some((r) => r.status === 201 && r.body.recipientId === p.id),
      );
      await db.chatRateEvent.updateMany({
        where: { userId: x.a.id, operation: 'DM_REQUEST' },
        data: { createdAt: new Date(Date.now() - 3600001) },
      });
      await call('post', 'dm/requests', x.a, {
        workspaceId: x.w.id,
        recipientId: failedPeer.id,
      }).expect(201);
    });
    it('uses an exact rolling-hour exclusion boundary derived from the database clock', async () => {
      const a = await actor(),
        chat = app.get(ChatService);
      await db.$transaction(async (tx) => {
        const now = await dbTime(tx);
        for (let i = 0; i < 10; i++)
          await tx.chatRateEvent.create({
            data: {
              userId: a.id,
              operation: 'DM_REQUEST',
              createdAt: new Date(now.getTime() - 3600000),
            },
          });
        await chat.limit(tx, a.id, 'DM_REQUEST', 3600, 10, now);
      });
      expect(
        await db.chatRateEvent.count({
          where: { userId: a.id, operation: 'DM_REQUEST' },
        }),
      ).toBe(11);
    });
    it('supports realtime file-ID binding and sends only authorized invalidations with no keys/URLs', async () => {
      const x = await dmFixture(),
        f = await clean(x),
        port = http.address().port;
      const s = io('http://127.0.0.1:' + port, {
        path: '/api/v1/chat/socket.io',
        transports: ['websocket'],
        auth: { token: x.a.token },
        reconnection: false,
      });
      sockets.push(s);
      await new Promise((resolve, reject) => {
        s.once('connect', resolve);
        s.once('connect_error', reject);
      });
      const result = await new Promise((resolve, reject) =>
        s.timeout(3000).emit(
          'dm.send',
          {
            conversationId: x.conversationId,
            clientMessageId: randomUUID(),
            attachmentIds: [f.id],
          },
          (e, r) => (e ? reject(e) : resolve(r)),
        ),
      );
      expect(result.ok).toBe(true);
      expect(JSON.stringify(result)).not.toMatch(
        /storageKey|objectVersion|sensitive-name|https?:/,
      );
      await call('get', `files/${f.id}/content`, x.b).expect(200);
    });
    it('requires email-bound invitation review/acceptance and keeps earlier BUSINESS files unavailable after admission', async () => {
      const x = await fixture('BUSINESS'),
        f = await clean(x);
      await send(x, [f.id]);
      const raw = opaqueToken(),
        email = (await db.user.findUnique({ where: { id: x.outsider.id } }))
          .emailNormalized;
      await db.workspaceInvitation.create({
        data: {
          workspaceId: x.w.id,
          inviteeEmailNormalized: email,
          issuedByUserId: x.a.id,
          tokenHash: tokenHash(raw),
          expiresAt: new Date(Date.now() + 3600000),
        },
      });
      await call('get', `files/${f.id}/content`, x.outsider).expect(404);
      const review = (
        await call('post', 'workspaces/invitations/inspect', x.outsider, {
          token: raw,
        }).expect(200)
      ).body;
      await call('post', 'workspaces/invitations/accept', x.outsider, {
        token: raw,
        historyPolicyVersion: review.historyPolicyVersion,
      }).expect(200);
      await call('get', `files/${f.id}/content`, x.outsider).expect(404);
      const next = await clean(x);
      await send(x, [next.id]);
      await call('get', `files/${next.id}/content`, x.outsider).expect(200);
    });
    it('rejects fabricated scanner callbacks and client-supplied completion verdicts', async () => {
      const x = await fixture(),
        f = await intent(x);
      await upload(x, f);
      await call('post', `files/${f.id}/complete`, x.a, {
        state: 'READY',
        objectKey: 'substitution',
      }).expect(400);
      await call('post', `files/${f.id}/scan-result`, x.a, {
        verdict: 'CLEAN',
      }).expect(404);
      expect(
        (await db.storedFile.findUnique({ where: { id: f.id } })).state,
      ).toBe('PENDING_UPLOAD');
    });
    it('persists exhausted scan retries as a quarantined dead job across independent workers', async () => {
      const x = await fixture(),
        f = await intent(x);
      await upload(x, f);
      await call('post', `files/${f.id}/complete`, x.a, {}).expect(202);
      scanner.verdict = 'ERROR';
      for (let i = 0; i < 3; i++) {
        await (i % 2 ? other.get(FileScanWorker) : worker).runOne();
        await db.fileScanJob.update({
          where: { fileId: f.id },
          data: { availableAt: new Date(Date.now() - 1000) },
        });
      }
      const job = await db.fileScanJob.findUnique({ where: { fileId: f.id } });
      expect(job.state).toBe('DEAD');
      expect(job.attempts).toBe(3);
      expect(
        (await db.storedFile.findUnique({ where: { id: f.id } })).state,
      ).toBe('REJECTED');
      await call('get', `files/${f.id}/content`, x.a).expect(404);
      await call('post', `files/${f.id}/complete`, x.a, {}).expect(409);
    });
    it('rolls back message binding and worker READY publication on audit failure then recovers using its persisted lease', async () => {
      const x = await fixture(),
        f = await clean(x);
      await db.$executeRawUnsafe(
        `CREATE FUNCTION file_test_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action=TG_ARGV[0] THEN RAISE EXCEPTION 'synthetic audit failure'; END IF; RETURN NEW; END $$`,
      );
      try {
        await db.$executeRawUnsafe(
          `CREATE TRIGGER file_test_fault BEFORE INSERT ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION file_test_fault('FILE_BOUND')`,
        );
        const id = randomUUID();
        await call('post', x.base + '/messages', x.a, {
          text: 'Rollback',
          clientMessageId: id,
          attachmentIds: [f.id],
        }).expect(500);
        expect(
          await db.chatMessage.count({
            where: { senderId: x.a.id, clientMessageId: id },
          }),
        ).toBe(0);
        expect(await db.chatAttachment.count({ where: { fileId: f.id } })).toBe(
          0,
        );
        await db.$executeRawUnsafe(
          'DROP TRIGGER file_test_fault ON "AuditEvent"',
        );
        const g = await intent(x);
        await upload(x, g);
        await call('post', `files/${g.id}/complete`, x.a, {}).expect(202);
        await db.$executeRawUnsafe(
          `CREATE TRIGGER file_test_fault BEFORE INSERT ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION file_test_fault('FILE_READY')`,
        );
        await expect(worker.runOne()).rejects.toThrow();
        expect(
          (await db.storedFile.findUnique({ where: { id: g.id } })).state,
        ).toBe('SCANNING');
        expect(
          (await db.fileScanJob.findUnique({ where: { fileId: g.id } })).state,
        ).toBe('LEASED');
        await db.$executeRawUnsafe(
          'DROP TRIGGER file_test_fault ON "AuditEvent"',
        );
        await db.fileScanJob.update({
          where: { fileId: g.id },
          data: { leaseUntil: new Date(Date.now() - 1000) },
        });
        await other.get(FileScanWorker).runOne();
        expect(
          (await db.storedFile.findUnique({ where: { id: g.id } })).state,
        ).toBe('READY');
        expect(
          await db.auditEvent.count({
            where: { entityId: g.id, action: 'FILE_READY' },
          }),
        ).toBe(1);
      } finally {
        await db.$executeRawUnsafe(
          'DROP TRIGGER IF EXISTS file_test_fault ON "AuditEvent"',
        );
        await db.$executeRawUnsafe('DROP FUNCTION file_test_fault()');
      }
    });
    it('stops a download after session revocation, checks each chunk and exposes no replayable signed capability', async () => {
      const x = await fixture(),
        body = Buffer.alloc(131072, 65),
        f = await clean(x, 'txt', body);
      await send(x, [f.id]);
      let release;
      const gate = new Promise((resolve) => (release = resolve)),
        original = store.read.bind(store);
      const spy = vi
        .spyOn(store, 'read')
        .mockImplementationOnce(async (key, version, signal) => {
          const all = await readFile(store.objects.get(key).path);
          return Readable.from(
            (async function* () {
              yield all.subarray(0, 65536);
              await gate;
              signal?.throwIfAborted();
              yield all.subarray(65536);
            })(),
          );
        });
      let reader;
      try {
        const r = await fetch(
          'http://127.0.0.1:' +
            http.address().port +
            `/api/v1/files/${f.id}/content`,
          { headers: { authorization: 'Bearer ' + x.b.token } },
        );
        expect(r.status).toBe(200);
        expect(r.headers.get('content-disposition')).toBe(
          'attachment; filename="download.txt"',
        );
        reader = r.body.getReader();
        const first = await reader.read();
        expect(first.value.length).toBeGreaterThan(0);
        const revokedAt = Date.now();
        await db.session.update({
          where: { id: x.b.sessionId },
          data: { revokedAt: new Date() },
        });
        release();
        let count = first.value.length,
          failed = false;
        try {
          for (;;) {
            const next = await reader.read();
            if (next.done) break;
            count += next.value.length;
          }
        } catch {
          failed = true;
        }
        expect(failed).toBe(true);
        expect(Date.now() - revokedAt).toBeLessThan(3000);
        expect(count).toBeLessThanOrEqual(65536);
      } finally {
        release();
        await reader?.cancel().catch(() => {});
        spy.mockRestore();
        store.read = original;
      }
      await call('get', `files/${f.id}/content`, undefined)
        .query({ token: x.b.token })
        .expect(401);
    });
    it('checks SQL-only five-file, initial receipt and clean metadata guards without disabling constraints', async () => {
      const x = await fixture(),
        fs = [];
      for (let i = 0; i < 6; i++) fs.push(await clean(x));
      const m = await send(
        x,
        fs.slice(0, 5).map((f) => f.id),
      );
      const f = await db.storedFile.findUnique({ where: { id: fs[5].id } });
      await expect(
        db.chatAttachment.create({
          data: {
            fileId: f.id,
            messageId: m.id,
            uploadedById: x.a.id,
            storageKey: f.storageKey,
            originalName: f.originalName,
            claimedMime: f.claimedMime,
            verifiedMime: f.verifiedMime,
            byteSize: f.observedBytes,
            status: 'READY',
            scannedAt: f.scannedAt,
            workspaceId: x.w.id,
            roomId: f.roomId,
          },
        }),
      ).rejects.toThrow();
      await expect(
        db.chatMessage.create({
          data: {
            roomId: f.roomId,
            workspaceId: x.w.id,
            senderId: x.a.id,
            text: 'bad receipt',
            clientMessageId: randomUUID(),
            initialFileIds: [randomUUID()],
          },
        }),
      ).rejects.toThrow();
      const p = await intent(x);
      await expect(
        db.storedFile.update({ where: { id: p.id }, data: { state: 'READY' } }),
      ).rejects.toThrow();
      await expect(
        db.chatAttachment.deleteMany({ where: { fileId: fs[0].id } }),
      ).rejects.toThrow();
    });
    it('allows a task primary assignee but refuses cross-task binding and deleted workspace access', async () => {
      const x = await taskFixture();
      await db.task.update({
        where: { id: x.t.id },
        data: { assigneeUserId: x.b.id, assignmentSource: 'DIRECT' },
      });
      const f = await clean(x, 'txt', data.txt, x.b);
      await call('post', x.resources + '/' + f.id, x.b, {}).expect(200);
      const y = await taskFixture();
      await call('post', y.resources + '/' + f.id, y.a, {}).expect(404);
      await db.workspace.update({
        where: { id: x.w.id },
        data: { status: 'DELETED', deletedAt: new Date() },
      });
      await call('get', `files/${f.id}/content`, x.a).expect(404);
    });
    it.each(['public', 'unversioned', 'wrong-version', 'unencrypted'])(
      'rejects %s S3 control responses through the real adapter without contacting a provider',
      async (mode) => {
        const config = new ConfigService({
          FILE_STORAGE_ENABLED: true,
          FILE_STORAGE_APPROVED: true,
          FILE_S3_ENDPOINT: 'https://s3.example.invalid',
          FILE_S3_REGION: 'test',
          FILE_S3_BUCKET: 'synthetic-private',
          FILE_S3_ACCESS_KEY_ID: 'synthetic-access-key',
          FILE_S3_SECRET_ACCESS_KEY: 'synthetic-secret-key-for-test',
        });
        const { S3Client } = await import('@aws-sdk/client-s3');
        const spy = vi
          .spyOn(S3Client.prototype, 'send')
          .mockImplementation(async (command) => {
            switch (command.constructor.name) {
              case 'GetBucketVersioningCommand':
                return {
                  Status: mode === 'unversioned' ? 'Suspended' : 'Enabled',
                };
              case 'GetPublicAccessBlockCommand':
                return {
                  PublicAccessBlockConfiguration: {
                    BlockPublicAcls: mode !== 'public',
                    IgnorePublicAcls: true,
                    BlockPublicPolicy: true,
                    RestrictPublicBuckets: true,
                  },
                };
              case 'GetBucketPolicyStatusCommand':
                return { PolicyStatus: { IsPublic: mode === 'public' } };
              case 'HeadObjectCommand':
                return {
                  VersionId:
                    mode === 'wrong-version' ? 'other-version' : 'test-version',
                  ContentLength: 20,
                  ServerSideEncryption:
                    mode === 'unencrypted' ? undefined : 'AES256',
                };
              case 'GetObjectCommand':
                return {
                  VersionId: 'other-version',
                  ServerSideEncryption: 'AES256',
                  Body: Readable.from(['synthetic']),
                };
              default:
                throw new Error('Unexpected synthetic command');
            }
          });
        try {
          const adapter = new S3PrivateObjectStore(config);
          if (mode === 'wrong-version')
            await expect(
              adapter.read('opaque', 'test-version'),
            ).rejects.toThrow();
          else
            await expect(
              adapter.head('opaque', 'test-version'),
            ).rejects.toThrow();
        } finally {
          spy.mockRestore();
        }
      },
    );
  },
);
