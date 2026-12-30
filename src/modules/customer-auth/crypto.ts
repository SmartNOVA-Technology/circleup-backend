import { createHash, randomBytes } from 'node:crypto';
import { hash, verify, argon2id } from 'argon2';
export const opaqueToken = () => randomBytes(32).toString('base64url');
export const tokenHash = (value: string) =>
  createHash('sha256').update(value).digest('hex');
export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export const hashPassword = (value: string) =>
  hash(value, {
    type: argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
export async function verifyPassword(digest: string, value: string) {
  try {
    return await verify(digest, value);
  } catch {
    return false;
  }
}
