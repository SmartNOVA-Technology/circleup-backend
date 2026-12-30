import 'reflect-metadata';
import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { Test } from '@nestjs/testing';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';
import { DatabaseService } from '../dist/database/database.module.js';
import { ManagementClock, totp } from '../dist/modules/management-auth/mfa.js';
import { ManagementEmailDelivery } from '../dist/modules/management-auth/email.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import {
  hashPassword,
  opaqueToken,
  tokenHash,
} from '../dist/modules/customer-auth/crypto.js';
import { configureHttp } from '../dist/common/http.js';
const url = process.env.TEST_DATABASE_URL;
const suite =
  url && new URL(url).pathname.startsWith('/circleup_test_be002_')
    ? describe
    : describe.skip;
const initialPassword = 'Synthetic initial password 123!';
const newPassword = 'Synthetic rotated password 456!';
suite('management HTTP + actual PostgreSQL', () => {
  let app,
    db,
    http,
    customerAccess,
    now = Date.now();
  const messages = [];
  const email = () => `${randomUUID()}@example.invalid`;
  const post = (path, body) =>
    request(http)
      .post('/api/v1/management/auth/' + path)
      .send(body);
  const me = (token) =>
    request(http)
      .get('/api/v1/management/auth/me')
      .set('authorization', 'Bearer ' + token);
  const invitation = (token, body) =>
    request(http)
      .post('/api/v1/management/staff/invitations')
      .set('authorization', 'Bearer ' + token)
      .send(body);
  const code = (secret) => totp(secret, Math.floor(now / 30000));
  async function sent(to, kind) {
    for (let n = 0; n < 40; n++) {
      const found = messages.findLast((m) => m.to === to && m.kind === kind);
      if (found) return found;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error('Expected injected staff email');
  }
  async function pending(role = 'SUPER_ADMIN') {
    const staff = await db.managementStaff.create({
      data: {
        emailNormalized: email(),
        role,
        credential: {
          create: { passwordHash: await hashPassword(initialPassword) },
        },
      },
    });
    const challenge = (
      await post('login', {
        email: staff.emailNormalized,
        password: initialPassword,
      }).expect(200)
    ).body;
    return { staff, challenge: challenge.challengeToken };
  }
  async function setup(input) {
    let challenge = input.challenge;
    const rotated = await post('first-login/password', {
      challengeToken: challenge,
      password: newPassword,
    }).expect(200);
    challenge = rotated.body.challengeToken;
    await post('first-login/email/request', {
      challengeToken: challenge,
    }).expect(202);
    await post('first-login/email/verify', {
      token: (await sent(input.staff.emailNormalized, 'VERIFY_EMAIL')).token,
    }).expect(204);
    const enrollment = (
      await post('first-login/mfa/enroll', {
        challengeToken: challenge,
      }).expect(200)
    ).body;
    const confirmation = (
      await post('first-login/mfa/confirm', {
        challengeToken: challenge,
        code: code(enrollment.secret),
      }).expect(200)
    ).body;
    now += 31000;
    const login = (
      await post('login', {
        email: input.staff.emailNormalized,
        password: newPassword,
      }).expect(200)
    ).body;
    const tokens = (
      await post('mfa/verify', {
        challengeToken: login.challengeToken,
        code: code(enrollment.secret),
      }).expect(200)
    ).body;
    return {
      ...input,
      secret: enrollment.secret,
      factorId: enrollment.factorId,
      codes: confirmation.recoveryCodes,
      tokens,
    };
  }
  function seed(env) {
    return new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ['--import', 'tsx', 'scripts/bootstrap-super-admin.ts'],
        { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] },
      );
      let output = '';
      child.stdout.on('data', (d) => (output += d));
      child.stderr.on('data', (d) => (output += d));
      child.on('error', reject);
      child.on('close', (status) => resolve({ status, output }));
    });
  }
  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: url,
      NODE_ENV: 'test',
      CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
    });
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ManagementClock)
      .useValue({ now: () => new Date(now) })
      .overrideProvider(ManagementEmailDelivery)
      .useValue({
        async send(message) {
          messages.push(message);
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
    customerAccess = app.get(CustomerAccessTokens);
  });
  beforeEach(async () => {
    now = Date.now();
    await db.authRateLimit.deleteMany();
  });
  afterAll(async () => {
    await app?.close();
  });
  it('provisions one environment-backed SUPER_ADMIN under concurrent CLI executions and never overwrites on rerun', async () => {
    const to = email(),
      password = 'Synthetic bootstrap credential 789!';
    const env = {
      BOOTSTRAP_SUPER_ADMIN_ENABLED: 'true',
      BOOTSTRAP_SUPER_ADMIN_EMAIL: ` ${to.toUpperCase()} `,
      BOOTSTRAP_SUPER_ADMIN_PASSWORD: password,
    };
    const outputs = await Promise.all([seed(env), seed(env)]);
    expect(outputs.map((r) => r.status)).toEqual([0, 0]);
    const staff = await db.managementStaff.findUnique({
      where: { emailNormalized: to },
      include: { credential: true },
    });
    expect(staff).toMatchObject({
      role: 'SUPER_ADMIN',
      status: 'PENDING_SETUP',
      bootstrapAccount: true,
      mustChangePassword: true,
      mfaEnrolledAt: null,
      emailVerifiedAt: null,
    });
    expect(staff.credential.passwordHash).toMatch(/^\$argon2id\$/);
    const rerun = await seed({
      ...env,
      BOOTSTRAP_SUPER_ADMIN_EMAIL: email(),
      BOOTSTRAP_SUPER_ADMIN_PASSWORD: 'Different bootstrap credential 123!',
    });
    expect(rerun.status).toBe(0);
    expect(rerun.output).toContain('unnecessary');
    expect(
      await db.managementStaff.count({ where: { bootstrapAccount: true } }),
    ).toBe(1);
    expect(
      (
        await db.managementCredential.findUnique({
          where: { staffId: staff.id },
        })
      ).passwordHash,
    ).toBe(staff.credential.passwordHash);
    const audit = await db.managementAuditEvent.findMany({
      where: { action: 'STAFF_BOOTSTRAP_CREATED' },
    });
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(outputs) + JSON.stringify(audit)).not.toContain(
      password,
    );
    expect(JSON.stringify(outputs)).not.toContain(
      staff.credential.passwordHash,
    );
    const missing = await seed({
      BOOTSTRAP_SUPER_ADMIN_ENABLED: 'true',
      BOOTSTRAP_SUPER_ADMIN_EMAIL: '',
      BOOTSTRAP_SUPER_ADMIN_PASSWORD: '',
    });
    expect(missing.status).toBe(1);
    expect(missing.output).not.toContain(password);
  }, 15000);
  it('restricts setup challenges, requires changed password and verified email before MFA, then verifies enrollment', async () => {
    const p = await pending();
    await me(p.challenge).expect(401);
    await post('first-login/mfa/enroll', {
      challengeToken: p.challenge,
    }).expect(403);
    await post('first-login/password', {
      challengeToken: p.challenge,
      password: initialPassword,
    }).expect(400);
    const completed = await setup(p);
    expect(completed.codes).toHaveLength(10);
    const identity = await me(completed.tokens.accessToken).expect(200);
    expect(identity.body).toMatchObject({
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      mustChangePassword: false,
    });
    expect(identity.text).not.toMatch(
      /secret|passwordHash|refreshToken|recovery|encrypted/i,
    );
    const factor = await db.managementMfaFactor.findUnique({
      where: { id: completed.factorId },
    });
    expect(factor.encryptedSecret).not.toContain(completed.secret);
    expect(factor.enabledAt).toBeTruthy();
    expect(
      await db.managementRecoveryCode.count({ where: { staffId: p.staff.id } }),
    ).toBe(10);
  });
  it('rejects wrong credentials and locks after five failed password attempts without granting a session', async () => {
    const p = await pending();
    for (let i = 0; i < 5; i++)
      await post('login', {
        email: p.staff.emailNormalized,
        password: 'Synthetic wrong password',
      }).expect(401);
    await post('login', {
      email: p.staff.emailNormalized,
      password: initialPassword,
    }).expect(401);
    const credential = await db.managementCredential.findUnique({
      where: { staffId: p.staff.id },
    });
    expect(credential.failedLoginCount).toBe(5);
    expect(credential.lockedUntil).toBeTruthy();
    expect(
      await db.managementSession.count({ where: { staffId: p.staff.id } }),
    ).toBe(0);
  });
  it('rejects reused MFA time steps and consumed login challenges', async () => {
    const p = await setup(await pending());
    const login = (
      await post('login', {
        email: p.staff.emailNormalized,
        password: newPassword,
      }).expect(200)
    ).body;
    await post('mfa/verify', {
      challengeToken: login.challengeToken,
      code: code(p.secret),
    }).expect(401);
    now += 31000;
    const success = await post('mfa/verify', {
      challengeToken: login.challengeToken,
      code: code(p.secret),
    }).expect(200);
    await post('mfa/verify', {
      challengeToken: login.challengeToken,
      code: code(p.secret),
    }).expect(401);
    await me(success.body.accessToken).expect(200);
  });
  it('serializes concurrent TOTP verification so only one identical challenge can succeed', async () => {
    const p = await setup(await pending());
    now += 31000;
    const login = (
      await post('login', {
        email: p.staff.emailNormalized,
        password: newPassword,
      }).expect(200)
    ).body;
    const results = await Promise.all([
      post('mfa/verify', {
        challengeToken: login.challengeToken,
        code: code(p.secret),
      }),
      post('mfa/verify', {
        challengeToken: login.challengeToken,
        code: code(p.secret),
      }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
  });
  it('issues and consumes email-bound single-use invitations with server-side role assignment', async () => {
    const p = await setup(await pending()),
      to = email();
    const issued = await invitation(p.tokens.accessToken, {
      email: to.toUpperCase(),
      role: 'OPS',
      expiresAt: new Date(now + 3600000).toISOString(),
    }).expect(201);
    expect(issued.text).not.toMatch(/tokenHash|passwordHash/);
    const token = (await sent(to, 'INVITATION')).token;
    await post('onboarding/accept', {
      token,
      email: email(),
      password: initialPassword,
    }).expect(400);
    const accepted = await post('onboarding/accept', {
      token,
      email: to,
      password: initialPassword,
    }).expect(200);
    expect(accepted.body.stage).toBe('SETUP');
    await me(accepted.body.challengeToken).expect(401);
    await post('onboarding/accept', {
      token,
      email: to,
      password: initialPassword,
    }).expect(400);
    const staff = await db.managementStaff.findUnique({
      where: { emailNormalized: to },
    });
    expect(staff).toMatchObject({
      role: 'OPS',
      status: 'PENDING_SETUP',
      mustChangePassword: true,
    });
    expect(staff.emailVerifiedAt).toBeTruthy();
  });
  it('limits invitation management to SUPER_ADMIN for every other platform role', async () => {
    for (const role of ['ADMIN', 'OPS', 'CUSTOMER_SERVICE']) {
      const p = await setup(await pending(role));
      await invitation(p.tokens.accessToken, {
        email: email(),
        role: 'SUPER_ADMIN',
        expiresAt: new Date(now + 3600000).toISOString(),
      }).expect(403);
      await request(http)
        .get('/api/v1/management/staff/invitations')
        .set('authorization', 'Bearer ' + p.tokens.accessToken)
        .expect(403);
    }
  }, 15000); // Three complete Argon2/MFA onboarding flows; retain every role assertion.
  it('revokes invitations and refuses expired links', async () => {
    const p = await setup(await pending()),
      to = email();
    const issued = (
      await invitation(p.tokens.accessToken, {
        email: to,
        role: 'ADMIN',
        expiresAt: new Date(now + 3600000).toISOString(),
      }).expect(201)
    ).body;
    const token = (await sent(to, 'INVITATION')).token;
    await request(http)
      .delete('/api/v1/management/staff/invitations/' + issued.id)
      .set('authorization', 'Bearer ' + p.tokens.accessToken)
      .expect(204);
    await post('onboarding/accept', {
      token,
      email: to,
      password: initialPassword,
    }).expect(400);
    const expired = opaqueToken();
    await db.managementInvitation.create({
      data: {
        invitedEmail: email(),
        assignedRole: 'OPS',
        tokenHash: tokenHash(expired),
        createdByStaffId: p.staff.id,
        createdAt: new Date(now - 7200000),
        expiresAt: new Date(now - 3600000),
      },
    });
    await post('onboarding/accept', {
      token: expired,
      email: to,
      password: initialPassword,
    }).expect(400);
  });
  it('rotates staff refresh credentials and commits family revocation after replay', async () => {
    const p = await setup(await pending());
    const next = (
      await post('refresh', { refreshToken: p.tokens.refreshToken }).expect(200)
    ).body;
    await me(p.tokens.accessToken).expect(401);
    await me(next.accessToken).expect(200);
    await post('refresh', { refreshToken: p.tokens.refreshToken }).expect(401);
    await me(next.accessToken).expect(401);
    await post('refresh', { refreshToken: next.refreshToken }).expect(401);
    expect(
      await db.managementAuditEvent.count({
        where: {
          actorStaffId: p.staff.id,
          action: 'STAFF_REFRESH_REPLAY',
          outcome: 'DENIED',
        },
      }),
    ).toBeGreaterThan(0);
  });
  it('revokes sessions on suspension and password reset, including after reactivation', async () => {
    const p = await setup(await pending());
    await db.managementStaff.update({
      where: { id: p.staff.id },
      data: { status: 'SUSPENDED' },
    });
    await me(p.tokens.accessToken).expect(401);
    await post('login', {
      email: p.staff.emailNormalized,
      password: newPassword,
    }).expect(401);
    await db.managementStaff.update({
      where: { id: p.staff.id },
      data: { status: 'ACTIVE' },
    });
    await me(p.tokens.accessToken).expect(401);
    now += 31000;
    const challenge = (
      await post('login', {
        email: p.staff.emailNormalized,
        password: newPassword,
      }).expect(200)
    ).body;
    const session = (
      await post('mfa/verify', {
        challengeToken: challenge.challengeToken,
        code: code(p.secret),
      }).expect(200)
    ).body;
    await db.managementCredential.update({
      where: { staffId: p.staff.id },
      data: {
        passwordHash: await hashPassword('Synthetic reset credential 789!'),
      },
    });
    await me(session.accessToken).expect(401);
    await post('refresh', { refreshToken: session.refreshToken }).expect(401);
  });
  it('recovers only with password proof and one unused offline code, revoking sessions and factors before setup', async () => {
    const p = await setup(await pending());
    const challenge = (
      await post('login', {
        email: p.staff.emailNormalized,
        password: newPassword,
      }).expect(200)
    ).body;
    const result = await post('mfa/recover', {
      challengeToken: challenge.challengeToken,
      recoveryCode: p.codes[0],
    }).expect(200);
    expect(result.body.stage).toBe('SETUP');
    await me(result.body.challengeToken).expect(401);
    await me(p.tokens.accessToken).expect(401);
    await post('mfa/recover', {
      challengeToken: challenge.challengeToken,
      recoveryCode: p.codes[0],
    }).expect(401);
    const staff = await db.managementStaff.findUnique({
      where: { id: p.staff.id },
    });
    expect(staff).toMatchObject({
      status: 'PENDING_SETUP',
      mfaEnrolledAt: null,
      mustChangePassword: true,
    });
    expect(
      (
        await db.managementRecoveryCode.findUnique({
          where: { codeHash: tokenHash(p.codes[0]) },
        })
      ).usedAt,
    ).toBeTruthy();
    expect(
      await db.managementMfaFactor.count({
        where: { staffId: p.staff.id, revokedAt: null },
      }),
    ).toBe(0);
  });
  it('rejects customer JWTs and refresh tokens on management routes and management tokens on customer routes', async () => {
    const customer = await db.user.create({
      data: {
        emailNormalized: email(),
        passwordHash: await hashPassword(initialPassword),
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
    });
    const raw = opaqueToken(),
      session = await db.session.create({
        data: {
          userId: customer.id,
          refreshTokenHash: tokenHash(raw),
          tokenFamilyId: randomUUID(),
          expiresAt: new Date(now + 3600000),
        },
      });
    const token = await customerAccess.sign(customer.id, session.id);
    await me(token).expect(401);
    await post('refresh', { refreshToken: raw }).expect(401);
    await post('login', {
      email: customer.emailNormalized,
      password: initialPassword,
    }).expect(401);
    const p = await setup(await pending());
    await request(http)
      .get('/api/v1/me')
      .set('authorization', 'Bearer ' + p.tokens.accessToken)
      .expect(401);
    await request(http)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: p.tokens.refreshToken })
      .expect(401);
  });
  it('supports logout and logout-all independently of customer sessions', async () => {
    const p = await setup(await pending());
    await post('logout', {})
      .set('authorization', 'Bearer ' + p.tokens.accessToken)
      .expect(204);
    await me(p.tokens.accessToken).expect(401);
    now += 31000;
    const challenge = (
      await post('login', {
        email: p.staff.emailNormalized,
        password: newPassword,
      }).expect(200)
    ).body;
    const second = (
      await post('mfa/verify', {
        challengeToken: challenge.challengeToken,
        code: code(p.secret),
      }).expect(200)
    ).body;
    await post('logout-all', {})
      .set('authorization', 'Bearer ' + second.accessToken)
      .expect(204);
    await me(second.accessToken).expect(401);
  });
  it('keeps errors and audits free from secrets and enforces strict DTOs', async () => {
    const p = await setup(await pending());
    const response = await post('mfa/verify', {
      challengeToken: opaqueToken(),
      code: '123456',
      role: 'SUPER_ADMIN',
    }).expect(400);
    expect(response.body).toMatchObject({
      code: 'HTTP_400',
      message: 'Invalid request',
    });
    expect(response.body.correlationId).toBeTruthy();
    const audits = await db.managementAuditEvent.findMany({
      where: { actorStaffId: p.staff.id },
    });
    const serialized = JSON.stringify(audits);
    for (const secret of [
      initialPassword,
      newPassword,
      p.secret,
      p.codes[0],
      p.tokens.refreshToken,
    ])
      expect(serialized).not.toContain(secret);
    await request(http)
      .post('/api/v1/management/auth/register')
      .send({ email: email(), password: initialPassword })
      .expect(404);
  });
  it('completes recovery with a fresh password and fresh confirmed TOTP without reusing old factors or codes', async () => {
    const p = await setup(await pending());
    const challenge = (
      await post('login', {
        email: p.staff.emailNormalized,
        password: newPassword,
      }).expect(200)
    ).body;
    let setupToken = (
      await post('mfa/recover', {
        challengeToken: challenge.challengeToken,
        recoveryCode: p.codes[0],
      }).expect(200)
    ).body.challengeToken;
    setupToken = (
      await post('first-login/password', {
        challengeToken: setupToken,
        password: 'Synthetic recovery password 789!',
      }).expect(200)
    ).body.challengeToken;
    const enrollment = (
      await post('first-login/mfa/enroll', {
        challengeToken: setupToken,
      }).expect(200)
    ).body;
    expect(enrollment.secret).not.toBe(p.secret);
    const confirmation = await post('first-login/mfa/confirm', {
      challengeToken: setupToken,
      code: code(enrollment.secret),
    }).expect(200);
    expect(confirmation.body.recoveryCodes).toHaveLength(10);
    now += 31000;
    const next = (
      await post('login', {
        email: p.staff.emailNormalized,
        password: 'Synthetic recovery password 789!',
      }).expect(200)
    ).body;
    const tokens = (
      await post('mfa/verify', {
        challengeToken: next.challengeToken,
        code: code(enrollment.secret),
      }).expect(200)
    ).body;
    await me(tokens.accessToken).expect(200);
    await sent(p.staff.emailNormalized, 'SECURITY_CHANGED');
    expect(
      await db.managementRecoveryCode.count({
        where: { staffId: p.staff.id, usedAt: null, revokedAt: null },
      }),
    ).toBe(10);
  });
  it('rejects expired and wrong-purpose management challenges and locks failed MFA attempts', async () => {
    const p = await setup(await pending()),
      expired = opaqueToken();
    await db.managementAuthToken.create({
      data: {
        staffId: p.staff.id,
        purpose: 'LOGIN',
        tokenHash: tokenHash(expired),
        expiresAt: new Date(now - 1000),
      },
    });
    await post('mfa/verify', {
      challengeToken: expired,
      code: code(p.secret),
    }).expect(401);
    now += 31000;
    const login = (
      await post('login', {
        email: p.staff.emailNormalized,
        password: newPassword,
      }).expect(200)
    ).body;
    await post('first-login/mfa/enroll', {
      challengeToken: login.challengeToken,
    }).expect(401);
    let wrong = '000000';
    const validCodes = [-1, 0, 1].map((delta) =>
      totp(p.secret, Math.floor(now / 30000) + delta),
    );
    while (validCodes.includes(wrong))
      wrong = String(Number(wrong) + 1).padStart(6, '0');
    for (let i = 0; i < 5; i++)
      await post('mfa/verify', {
        challengeToken: login.challengeToken,
        code: wrong,
      }).expect(401);
    await post('mfa/verify', {
      challengeToken: login.challengeToken,
      code: code(p.secret),
    }).expect(401);
    expect(
      (
        await db.managementCredential.findUnique({
          where: { staffId: p.staff.id },
        })
      ).lockedUntil,
    ).toBeTruthy();
  });
  it('replaces recovery codes only with an active session and a fresh TOTP, and preserves the management identity contract alias', async () => {
    const p = await setup(await pending());
    await request(http)
      .get('/api/v1/management/me')
      .set('authorization', 'Bearer ' + p.tokens.accessToken)
      .expect(200);
    await post('mfa/recovery-codes', { code: code(p.secret) })
      .set('authorization', 'Bearer ' + p.tokens.accessToken)
      .expect(401);
    now += 31000;
    const replacement = await post('mfa/recovery-codes', {
      code: code(p.secret),
    })
      .set('authorization', 'Bearer ' + p.tokens.accessToken)
      .expect(200);
    expect(replacement.body.recoveryCodes).toHaveLength(10);
    expect(replacement.body.recoveryCodes[0]).not.toBe(p.codes[0]);
    expect(
      (
        await db.managementRecoveryCode.findUnique({
          where: { codeHash: tokenHash(p.codes[0]) },
        })
      ).revokedAt,
    ).toBeTruthy();
    await post('mfa/recovery-codes', { code: code(p.secret) })
      .set('authorization', 'Bearer ' + p.tokens.accessToken)
      .expect(401);
  });
  it('consumes one invitation under concurrent acceptance without creating duplicate staff identities', async () => {
    const p = await setup(await pending()),
      to = email();
    await invitation(p.tokens.accessToken, {
      email: to,
      role: 'ADMIN',
      expiresAt: new Date(now + 3600000).toISOString(),
    }).expect(201);
    const token = (await sent(to, 'INVITATION')).token;
    const results = await Promise.all([
      post('onboarding/accept', {
        token,
        email: to,
        password: initialPassword,
      }),
      post('onboarding/accept', {
        token,
        email: to,
        password: initialPassword,
      }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(
      await db.managementStaff.count({ where: { emailNormalized: to } }),
    ).toBe(1);
  });
});
