import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(bytes: Buffer) {
  let bits = 0,
    value = 0,
    result = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      result += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits) result += alphabet[(value << (5 - bits)) & 31];
  return result;
}
export function decode32(secret: string) {
  let bits = 0,
    value = 0;
  const out: number[] = [];
  for (const c of secret) {
    const n = alphabet.indexOf(c);
    if (n < 0) throw new Error('Invalid authenticator material');
    value = (value << 5) | n;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
export function totp(secret: string, step: number, digits = 6) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', decode32(secret)).update(counter).digest();
  const offset = digest[19] & 15;
  return String(
    (digest.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits,
  ).padStart(digits, '0');
}
@Injectable()
export class ManagementClock {
  now() {
    return new Date();
  }
}
@Injectable()
export class ManagementMfa {
  private readonly key: Buffer;
  constructor(
    config: ConfigService,
    private readonly clock: ManagementClock,
  ) {
    this.key = Buffer.from(
      config.getOrThrow<string>('MANAGEMENT_MFA_ENCRYPTION_KEY'),
      'hex',
    );
  }
  secret() {
    return base32(randomBytes(20));
  }
  encrypt(secret: string, staffId: string, factorId: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(`circleup:staff-totp:${staffId}:${factorId}`));
    const encrypted = Buffer.concat([
      cipher.update(secret, 'utf8'),
      cipher.final(),
    ]);
    return [
      'v1',
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      encrypted.toString('base64url'),
    ].join('.');
  }
  decrypt(value: string, staffId: string, factorId: string) {
    const [version, iv, tag, data, ...extra] = value.split('.');
    if (version !== 'v1' || extra.length || !iv || !tag || !data)
      throw new Error('Invalid authenticator material');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(iv, 'base64url'),
    );
    decipher.setAAD(Buffer.from(`circleup:staff-totp:${staffId}:${factorId}`));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }
  verify(
    value: string,
    staffId: string,
    factorId: string,
    code: string,
    lastStep: number,
  ) {
    if (!/^\d{6}$/.test(code)) return null;
    const secret = this.decrypt(value, staffId, factorId);
    const step = Math.floor(this.clock.now().getTime() / 30000);
    for (const candidate of [step, step - 1, step + 1])
      if (
        candidate > lastStep &&
        timingSafeEqual(Buffer.from(totp(secret, candidate)), Buffer.from(code))
      )
        return candidate;
    return null;
  }
}
