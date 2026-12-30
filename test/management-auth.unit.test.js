import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import {
  ManagementMfa,
  base32,
  totp,
} from '../dist/modules/management-auth/mfa.js';
import { ManagementAccessTokens } from '../dist/modules/management-auth/access-tokens.js';
import { CustomerAccessTokens } from '../dist/modules/customer-auth/access-tokens.js';
import { bootstrapSuperAdmin } from '../dist/modules/management-auth/bootstrap.js';
import { validateEnvironment } from '../dist/config/environment.js';
const key = 'a'.repeat(64);
describe('management security units (no database)', () => {
  it('matches RFC 6238 SHA-1 published vectors', () => {
    const secret = base32(Buffer.from('12345678901234567890'));
    for (const [time, expected] of [
      [59, '94287082'],
      [1111111109, '07081804'],
      [1111111111, '14050471'],
      [1234567890, '89005924'],
      [2000000000, '69279037'],
      [20000000000, '65353130'],
    ])
      expect(totp(secret, Math.floor(time / 30), 8)).toBe(expected);
  });
  it('encrypts randomized TOTP material with authenticated staff/factor binding and detects replay/tampering', () => {
    const clock = { now: () => new Date(1700000000000) },
      mfa = new ManagementMfa(
        new ConfigService({ MANAGEMENT_MFA_ENCRYPTION_KEY: key }),
        clock,
      ),
      staff = randomUUID(),
      factor = randomUUID(),
      secret = mfa.secret();
    const encrypted = mfa.encrypt(secret, staff, factor);
    expect(encrypted).not.toContain(secret);
    expect(mfa.decrypt(encrypted, staff, factor)).toBe(secret);
    expect(mfa.encrypt(secret, staff, factor)).not.toBe(encrypted);
    expect(() => mfa.decrypt(encrypted, randomUUID(), factor)).toThrow();
    expect(() => mfa.decrypt(encrypted, staff, randomUUID())).toThrow();
    const pieces = encrypted.split('.');
    pieces[2] = Buffer.alloc(16).toString('base64url');
    expect(() => mfa.decrypt(pieces.join('.'), staff, factor)).toThrow();
    const step = Math.floor(clock.now().getTime() / 30000),
      code = totp(secret, step);
    expect(mfa.verify(encrypted, staff, factor, code, -1)).toBe(step);
    expect(mfa.verify(encrypted, staff, factor, code, step)).toBeNull();
    expect(mfa.verify(encrypted, staff, factor, '999999999', -1)).toBeNull();
  });
  it('rejects reuse of customer signing/encryption keys or issuer', () => {
    expect(() =>
      validateEnvironment({
        DATABASE_URL: 'postgresql://localhost/test',
        CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
        CUSTOMER_ACCESS_TOKEN_SECRET: key,
        MANAGEMENT_ACCESS_TOKEN_SECRET: key,
        MANAGEMENT_MFA_ENCRYPTION_KEY: 'b'.repeat(64),
      }),
    ).toThrow('Invalid environment configuration');
  });
  it('keeps both token audiences cryptographically separate', async () => {
    const management = new ManagementAccessTokens(
      new ConfigService({
        MANAGEMENT_ACCESS_TOKEN_SECRET: key,
        MANAGEMENT_TOKEN_ISSUER: 'management',
      }),
    );
    const customer = new CustomerAccessTokens(
      new ConfigService({
        CUSTOMER_ACCESS_TOKEN_SECRET: 'b'.repeat(64),
        CUSTOMER_TOKEN_ISSUER: 'customer',
      }),
    );
    const id = randomUUID(),
      sid = randomUUID(),
      staff = await management.sign(id, sid),
      user = await customer.sign(id, sid);
    expect(await management.verify(staff)).toEqual({
      staffId: id,
      sessionId: sid,
    });
    await expect(management.verify(user)).rejects.toThrow();
    await expect(customer.verify(staff)).rejects.toThrow();
  });
  it('fails closed on missing bootstrap secrets and performs no database operations when disabled', async () => {
    expect(await bootstrapSuperAdmin({}, {})).toBe('disabled');
    expect(
      await bootstrapSuperAdmin({}, { BOOTSTRAP_SUPER_ADMIN_ENABLED: 'false' }),
    ).toBe('disabled');
    for (const input of [
      { BOOTSTRAP_SUPER_ADMIN_ENABLED: 'true' },
      { BOOTSTRAP_SUPER_ADMIN_ENABLED: 'yes' },
      {
        BOOTSTRAP_SUPER_ADMIN_ENABLED: 'true',
        BOOTSTRAP_SUPER_ADMIN_EMAIL: 'invalid',
        BOOTSTRAP_SUPER_ADMIN_PASSWORD: 'short',
      },
    ])
      await expect(bootstrapSuperAdmin({}, input)).rejects.toThrow(
        'Invalid bootstrap configuration',
      );
  });
});
