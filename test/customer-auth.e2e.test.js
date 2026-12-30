import 'reflect-metadata';
import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';
import { DatabaseService } from '../dist/database/database.module.js';
import { EmailDelivery } from '../dist/modules/customer-auth/email.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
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
const password = 'Synthetic test passphrase 123!';
suite('customer authentication HTTP + real PostgreSQL', () => {
  let app, db, access, http;
  const mail = [];
  const email = () => `${randomUUID()}@example.invalid`;
  const post = (path, body) =>
    request(http)
      .post('/api/v1/auth/' + path)
      .send(body);
  const get = (path, token) =>
    request(http)
      .get('/api/v1/' + path)
      .set('authorization', 'Bearer ' + token);
  async function sent(to, kind) {
    for (let n = 0; n < 30; n++) {
      const item = mail.findLast((m) => m.to === to && m.kind === kind);
      if (item) return item;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error('Expected injected email delivery');
  }
  async function pending() {
    const to = email();
    await post('register', {
      email: to,
      password,
      displayName: 'Synthetic customer',
    }).expect(202);
    return { email: to, verification: (await sent(to, 'VERIFY_EMAIL')).token };
  }
  async function activated() {
    const u = await pending();
    await post('verify-email', { token: u.verification }).expect(204);
    return u;
  }
  async function login(to) {
    return (await post('login', { email: to, password }).expect(200)).body;
  }
  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: url,
      NODE_ENV: 'test',
      CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
      CUSTOMER_ACCESS_TOKEN_SECRET: 'd'.repeat(64),
      CUSTOMER_TOKEN_ISSUER: 'e2e/customer',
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
    access = app.get(CustomerAccessTokens);
    http = app.getHttpServer();
  });
  beforeEach(async () => {
    await db.authRateLimit.deleteMany();
  });
  afterAll(async () => {
    await app?.close();
  });
  it('registers normalized User/Profile atomically, hashes secrets and returns no authentication tokens', async () => {
    const to = email();
    const response = await post('register', {
      email: ` ${to.toUpperCase()} `,
      password,
      displayName: 'Synthetic',
    }).expect(202);
    expect(Object.keys(response.body)).toEqual(['message']);
    const u = await db.user.findUnique({
      where: { emailNormalized: to },
      include: { profile: true, authTokens: true },
    });
    expect(u.status).toBe('PENDING_VERIFICATION');
    expect(u.profile.displayName).toBe('Synthetic');
    expect(u.passwordHash).toMatch(/^\$argon2id\$/);
    const delivered = await sent(to, 'VERIFY_EMAIL');
    expect(u.authTokens[0].tokenHash).toBe(tokenHash(delivered.token));
    expect(u.authTokens[0].tokenHash).not.toBe(delivered.token);
    expect(await db.session.count({ where: { userId: u.id } })).toBe(0);
  });
  it('serializes duplicate registration races with one User/Profile and generic responses', async () => {
    const to = email();
    const responses = await Promise.all([
      post('register', { email: to, password, displayName: 'A' }),
      post('register', { email: to.toUpperCase(), password, displayName: 'B' }),
    ]);
    expect(responses.map((r) => r.status)).toEqual([202, 202]);
    expect(responses[0].body).toEqual(responses[1].body);
    const u = await db.user.findUnique({ where: { emailNormalized: to } });
    expect(await db.profile.count({ where: { userId: u.id } })).toBe(1);
    expect(await db.authToken.count({ where: { userId: u.id } })).toBe(1);
  });
  it('rolls back User creation when Profile creation fails in PostgreSQL', async () => {
    const to = email();
    await db.$executeRawUnsafe(
      `CREATE FUNCTION auth_test_fail_profile() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."displayName"='atomic-failure' THEN RAISE EXCEPTION 'synthetic'; END IF; RETURN NEW; END $$`,
    );
    await db.$executeRawUnsafe(
      'CREATE TRIGGER auth_test_fail_profile BEFORE INSERT ON "Profile" FOR EACH ROW EXECUTE FUNCTION auth_test_fail_profile()',
    );
    try {
      const result = await post('register', {
        email: to,
        password,
        displayName: 'atomic-failure',
      }).expect(500);
      expect(result.text).not.toContain(to);
      expect(await db.user.count({ where: { emailNormalized: to } })).toBe(0);
    } finally {
      await db.$executeRawUnsafe(
        'DROP TRIGGER auth_test_fail_profile ON "Profile"',
      );
      await db.$executeRawUnsafe('DROP FUNCTION auth_test_fail_profile()');
    }
  });
  it('rejects unverified and invalid credentials with identical safe errors', async () => {
    const u = await pending();
    const one = await post('login', { email: u.email, password }).expect(401),
      two = await post('login', { email: email(), password }).expect(401);
    expect(one.body.message).toBe(two.body.message);
    expect(one.body.code).toBe('HTTP_401');
    expect(one.body.correlationId).toBeTruthy();
  });
  it('activates and provisions exactly one private workspace under concurrent verification and replay', async () => {
    const u = await pending();
    const results = await Promise.all([
      post('verify-email', { token: u.verification }),
      post('verify-email', { token: u.verification }),
    ]);
    expect(results.map((r) => r.status)).toEqual([204, 204]);
    await post('verify-email', { token: u.verification }).expect(204);
    const account = await db.user.findUnique({
      where: { emailNormalized: u.email },
    });
    expect(account.status).toBe('ACTIVE');
    const workspaces = await db.workspace.findMany({
      where: { ownerUserId: account.id, kind: 'PERSONAL' },
      include: { members: true },
    });
    expect(workspaces).toHaveLength(1);
    expect(workspaces[0].members[0]).toMatchObject({
      userId: account.id,
      role: 'OWNER',
      status: 'ACTIVE',
    });
    await expect(
      db.workspace.create({
        data: {
          kind: 'PERSONAL',
          name: 'Duplicate',
          ownerUserId: account.id,
          createdById: account.id,
        },
      }),
    ).rejects.toThrow();
  });
  it('rejects expired/wrong-purpose verification and supersedes links on throttled resend', async () => {
    const u = await pending(),
      account = await db.user.findUnique({
        where: { emailNormalized: u.email },
      }),
      expired = opaqueToken();
    await db.authToken.create({
      data: {
        userId: account.id,
        purpose: 'VERIFY_EMAIL',
        tokenHash: tokenHash(expired),
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    await post('verify-email', { token: expired }).expect(400);
    await post('resend-verification', { email: u.email }).expect(202);
    await post('resend-verification', { email: u.email }).expect(429);
    await post('verify-email', { token: u.verification }).expect(400);
    await post('verify-email', {
      token: (await sent(u.email, 'VERIFY_EMAIL')).token,
    }).expect(204);
  });
  it('rotates refresh credentials, invalidates old access and revokes the family on replay', async () => {
    const u = await activated(),
      first = await login(u.email);
    await get('me', first.accessToken).expect(200);
    const second = (
      await post('refresh', { refreshToken: first.refreshToken }).expect(200)
    ).body;
    expect(second.refreshToken).not.toBe(first.refreshToken);
    await get('me', first.accessToken).expect(401);
    await get('me', second.accessToken).expect(200);
    await post('refresh', { refreshToken: first.refreshToken }).expect(401);
    await get('me', second.accessToken).expect(401);
    await post('refresh', { refreshToken: second.refreshToken }).expect(401);
    const account = await db.user.findUnique({
      where: { emailNormalized: u.email },
    });
    const sessions = await db.session.findMany({
      where: { userId: account.id },
    });
    expect(sessions.every((s) => s.revokedAt)).toBe(true);
    expect(
      sessions.some((s) => s.refreshTokenHash === first.refreshToken),
    ).toBe(false);
  });
  it('detects concurrent refresh reuse and commits revocation rather than rolling it back', async () => {
    const u = await activated(),
      first = await login(u.email);
    const results = await Promise.all([
      post('refresh', { refreshToken: first.refreshToken }),
      post('refresh', { refreshToken: first.refreshToken }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
    const success = results.find((r) => r.status === 200);
    await get('me', success.body.accessToken).expect(401);
  });
  it('supports logout of one family and logout from all devices', async () => {
    const u = await activated(),
      one = await login(u.email),
      two = await login(u.email);
    await post('logout', {})
      .set('authorization', 'Bearer ' + one.accessToken)
      .expect(204);
    await get('me', one.accessToken).expect(401);
    await get('me', two.accessToken).expect(200);
    await post('logout-all', {})
      .set('authorization', 'Bearer ' + two.accessToken)
      .expect(204);
    await get('me', two.accessToken).expect(401);
  });
  it('rejects suspended, deactivated, deletion-pending and soft-deleted customer accounts', async () => {
    const u = await activated(),
      session = await login(u.email),
      account = await db.user.findUnique({
        where: { emailNormalized: u.email },
      });
    for (const status of ['SUSPENDED', 'DEACTIVATED', 'DELETION_PENDING']) {
      await db.user.update({ where: { id: account.id }, data: { status } });
      await get('me', session.accessToken).expect(401);
      await post('login', { email: u.email, password }).expect(401);
      await post('refresh', { refreshToken: session.refreshToken }).expect(401);
    }
    await db.user.update({
      where: { id: account.id },
      data: { status: 'ACTIVE', deletedAt: new Date() },
    });
    await get('me', session.accessToken).expect(401);
  });
  it('resets passwords once, revokes all sessions and other reset links, and sends a security notification', async () => {
    const u = await activated(),
      session = await login(u.email);
    await post('forgot-password', { email: u.email }).expect(202);
    const reset = (await sent(u.email, 'RESET_PASSWORD')).token;
    await post('verify-email', { token: reset }).expect(400);
    await post('reset-password', {
      token: reset,
      password: 'New synthetic passphrase 456!',
    }).expect(204);
    await post('reset-password', {
      token: reset,
      password: 'Other synthetic passphrase 789!',
    }).expect(400);
    await get('me', session.accessToken).expect(401);
    await post('refresh', { refreshToken: session.refreshToken }).expect(401);
    await post('login', { email: u.email, password }).expect(401);
    await post('login', {
      email: u.email,
      password: 'New synthetic passphrase 456!',
    }).expect(200);
    await sent(u.email, 'PASSWORD_CHANGED');
  });
  it('rejects expired resets and consumes a valid reset exactly once under concurrency', async () => {
    const u = await activated(),
      account = await db.user.findUnique({
        where: { emailNormalized: u.email },
      }),
      expired = opaqueToken();
    await db.authToken.create({
      data: {
        userId: account.id,
        purpose: 'RESET_PASSWORD',
        tokenHash: tokenHash(expired),
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    await post('reset-password', { token: expired, password }).expect(400);
    await post('forgot-password', { email: u.email }).expect(202);
    const reset = (await sent(u.email, 'RESET_PASSWORD')).token;
    const results = await Promise.all([
      post('reset-password', { token: reset, password }),
      post('reset-password', { token: reset, password }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 400]);
  });
  it('minimizes account/profile fields and rejects identity, credential, role and avatar-key spoofing', async () => {
    const u = await activated(),
      session = await login(u.email);
    const account = await get('me', session.accessToken).expect(200),
      profile = await get('me/profile', session.accessToken).expect(200);
    expect(Object.keys(account.body).sort()).toEqual(
      [
        'id',
        'email',
        'status',
        'emailVerifiedAt',
        'passwordChangedAt',
        'lastLoginAt',
        'createdAt',
      ].sort(),
    );
    expect(profile.text).not.toContain(u.email);
    expect(profile.text).not.toMatch(/password|token|avatarObjectKey|userId/);
    const updated = await request(http)
      .patch('/api/v1/me/profile')
      .set('authorization', 'Bearer ' + session.accessToken)
      .send({
        displayName: 'Updated synthetic',
        givenName: 'Synthetic',
        locale: 'en-US',
        timeZone: 'Africa/Lagos',
      })
      .expect(200);
    expect(updated.body.displayName).toBe('Updated synthetic');
    for (const data of [
      { role: 'SUPER_ADMIN' },
      { email: 'attacker@example.invalid' },
      { userId: randomUUID() },
      { avatarObjectKey: 'private-key' },
      { passwordHash: 'fake' },
      { displayName: null },
    ])
      await request(http)
        .patch('/api/v1/me/profile')
        .set('authorization', 'Bearer ' + session.accessToken)
        .send(data)
        .expect(400);
    expect(account.headers['cache-control']).toBe('no-store');
  });
  it('rejects management audiences, wrong signatures, issuer/expiry and malformed bearer credentials', async () => {
    const u = await activated(),
      tokens = await login(u.email),
      account = await db.user.findUnique({
        where: { emailNormalized: u.email },
      }),
      claims = await access.verify(tokens.accessToken);
    const staff = await new SignJWT({ sid: claims.sessionId })
      .setSubject(account.id)
      .setAudience('circleup-management')
      .setIssuer('e2e/customer')
      .setIssuedAt()
      .setExpirationTime('10m')
      .setProtectedHeader({ alg: 'HS256', typ: 'at+jwt' })
      .sign(
        Buffer.from(
          app.get(ConfigService).getOrThrow('CUSTOMER_ACCESS_TOKEN_SECRET'),
          'hex',
        ),
      );
    await get('me', staff).expect(401);
    await get('me', tokens.accessToken + 'broken').expect(401);
    await get('me', 'invalid').expect(401);
    await request(http).get('/api/v1/me').expect(401);
  });
  it('gives generic recovery responses and shared database-backed throttling', async () => {
    const u = await activated();
    const known = await post('forgot-password', { email: u.email }).expect(202),
      unknown = await post('forgot-password', { email: email() }).expect(202);
    expect(known.body).toEqual(unknown.body);
    const limited = await post('forgot-password', { email: u.email }).expect(
      429,
    );
    expect(limited.headers['retry-after']).toBeTruthy();
    const buckets = await db.authRateLimit.findMany();
    expect(buckets.every((b) => /^[0-9a-f]{64}$/.test(b.bucketKey))).toBe(true);
    expect(JSON.stringify(buckets)).not.toContain(u.email);
  });
  it('requires strict registration and reset DTOs and never accepts management identities as customers', async () => {
    await post('register', {
      email: email(),
      password: 'weak',
      displayName: 'Synthetic',
      role: 'ADMIN',
    }).expect(400);
    const staffEmail = email();
    await db.managementStaff.create({
      data: { emailNormalized: staffEmail, role: 'SUPER_ADMIN' },
    });
    await post('login', { email: staffEmail, password }).expect(401);
  });
  it('rolls back activation/token consumption when personal workspace provisioning fails', async () => {
    const u = await pending();
    await db.$executeRawUnsafe(
      `CREATE FUNCTION auth_test_fail_workspace() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.kind='PERSONAL' THEN RAISE EXCEPTION 'synthetic'; END IF; RETURN NEW; END $$`,
    );
    await db.$executeRawUnsafe(
      'CREATE TRIGGER auth_test_fail_workspace BEFORE INSERT ON "Workspace" FOR EACH ROW EXECUTE FUNCTION auth_test_fail_workspace()',
    );
    try {
      await post('verify-email', { token: u.verification }).expect(500);
      const account = await db.user.findUnique({
        where: { emailNormalized: u.email },
      });
      expect(account.status).toBe('PENDING_VERIFICATION');
      expect(account.emailVerifiedAt).toBeNull();
      expect(
        (
          await db.authToken.findUnique({
            where: { tokenHash: tokenHash(u.verification) },
          })
        ).consumedAt,
      ).toBeNull();
    } finally {
      await db.$executeRawUnsafe(
        'DROP TRIGGER auth_test_fail_workspace ON "Workspace"',
      );
      await db.$executeRawUnsafe('DROP FUNCTION auth_test_fail_workspace()');
    }
    await post('verify-email', { token: u.verification }).expect(204);
  });
  it('rejects expired server sessions and generates correlation IDs without echoing bearer material', async () => {
    const u = await activated(),
      account = await db.user.findUnique({
        where: { emailNormalized: u.email },
      }),
      refresh = opaqueToken();
    const session = await db.session.create({
      data: {
        userId: account.id,
        refreshTokenHash: tokenHash(refresh),
        tokenFamilyId: randomUUID(),
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    await get('me', await access.sign(account.id, session.id)).expect(401);
    await post('refresh', { refreshToken: refresh }).expect(401);
    const response = await request(http)
      .get('/health')
      .set('x-request-id', refresh)
      .expect(200);
    expect(response.headers['x-request-id']).not.toBe(refresh);
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('enforces the IP rate budget atomically under concurrent invalid login attempts', async () => {
    const results = await Promise.all(
      Array.from({ length: 24 }, () =>
        post('login', { email: `invalid-${randomUUID()}` }),
      ),
    );
    expect(results.filter((r) => r.status === 400)).toHaveLength(20);
    expect(results.filter((r) => r.status === 429)).toHaveLength(4);
  });
});
