import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { SignJWT } from 'jose';
import { randomUUID } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import {
  normalizeEmail,
  tokenHash,
  opaqueToken,
  hashPassword,
  verifyPassword,
} from '../dist/modules/customer-auth/crypto.js';
import {
  RegisterInput,
  UpdateProfileInput,
} from '../dist/modules/customer-auth/dto.js';
const secret = 'b'.repeat(64),
  issuer = 'unit/customer';
const tokens = new CustomerAccessTokens(
  new ConfigService({
    CUSTOMER_ACCESS_TOKEN_SECRET: secret,
    CUSTOMER_TOKEN_ISSUER: issuer,
  }),
);
describe('customer auth security units (no database)', () => {
  it('normalizes email without changing password material and hashes random opaque secrets', () => {
    expect(normalizeEmail(' Test@Example.Invalid ')).toBe(
      'test@example.invalid',
    );
    const raw = opaqueToken();
    expect(raw).toHaveLength(43);
    expect(tokenHash(raw)).toHaveLength(64);
    expect(tokenHash(raw)).not.toContain(raw);
    expect(opaqueToken()).not.toBe(raw);
  });
  it('uses Argon2id and verifies Unicode/whitespace literally', async () => {
    const password = '  synthetic long passphrase 🔒  ',
      digest = await hashPassword(password);
    expect(digest).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(digest, password)).toBe(true);
    expect(await verifyPassword(digest, password.trim())).toBe(false);
  });
  it('rejects unknown profile fields and weak registration passwords', async () => {
    const errors = await validate(
      plainToInstance(RegisterInput, {
        email: 'x@example.invalid',
        password: 'short',
        displayName: 'X',
      }),
    );
    expect(errors.length).toBeGreaterThan(0);
    const profile = await validate(
      plainToInstance(UpdateProfileInput, {
        displayName: 'X',
        role: 'SUPER_ADMIN',
      }),
      { whitelist: true, forbidNonWhitelisted: true },
    );
    expect(profile.length).toBeGreaterThan(0);
  });
  it('accepts only correctly signed, current customer audience/issuer/access type claims', async () => {
    const userId = randomUUID(),
      sessionId = randomUUID();
    expect(await tokens.verify(await tokens.sign(userId, sessionId))).toEqual({
      userId,
      sessionId,
    });
    for (const change of [
      { aud: 'circleup-management' },
      { iss: 'wrong' },
      { typ: 'JWT' },
      { exp: 1 },
      { alg: 'HS384' },
      { secret: 'c'.repeat(64) },
    ]) {
      const jwt = await new SignJWT({ sid: sessionId })
        .setSubject(userId)
        .setAudience(change.aud ?? 'circleup-customer')
        .setIssuer(change.iss ?? issuer)
        .setIssuedAt()
        .setExpirationTime(change.exp ?? '10m')
        .setProtectedHeader({
          alg: change.alg ?? 'HS256',
          typ: change.typ ?? 'at+jwt',
        })
        .sign(Buffer.from(change.secret ?? secret, 'hex'));
      await expect(tokens.verify(jwt)).rejects.toThrow();
    }
  });
});

it('requires a real signing key and complete HTTPS email delivery configuration in production', async () => {
  const { validateEnvironment } = await import('../dist/config/environment.js');
  const base = {
    DATABASE_URL: 'postgresql://localhost/test',
    CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
    CUSTOMER_ACCESS_TOKEN_SECRET: 'e'.repeat(64),
    NODE_ENV: 'production',
    MANAGEMENT_ACCESS_TOKEN_SECRET: 'a'.repeat(64),
    MANAGEMENT_MFA_ENCRYPTION_KEY: 'b'.repeat(64),
    MANAGEMENT_EMAIL_WEBHOOK_URL: 'https://staff-mail.example.invalid',
    MANAGEMENT_EMAIL_WEBHOOK_SECRET: 'g'.repeat(32),
  };
  expect(() =>
    validateEnvironment({ ...base, CUSTOMER_ACCESS_TOKEN_SECRET: '' }),
  ).toThrow('Invalid environment configuration');
  expect(() => validateEnvironment(base)).toThrow(
    'Invalid environment configuration',
  );
  expect(() =>
    validateEnvironment({
      ...base,
      CUSTOMER_EMAIL_WEBHOOK_URL: 'http://unsafe.example.invalid',
      CUSTOMER_EMAIL_WEBHOOK_SECRET: 'f'.repeat(32),
    }),
  ).toThrow();
  expect(
    validateEnvironment({
      ...base,
      CUSTOMER_EMAIL_WEBHOOK_URL: 'https://mail.example.invalid',
      CUSTOMER_EMAIL_WEBHOOK_SECRET: 'f'.repeat(32),
    }).NODE_ENV,
  ).toBe('production');
});
