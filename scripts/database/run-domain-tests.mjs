import {
  seedDeclineUpgrade,
  verifyDeclineUpgrade,
  verifyDeclineReference,
} from './ownership-decline-upgrade.mjs';
import {
  foundationSnapshot,
  verifyFoundationUpgrade,
} from './foundation-upgrade.mjs';
import {
  timestampSnapshot,
  verifyTimestampUpgrade,
} from './timestamp-upgrade.mjs';
import 'dotenv/config';
import { deployThrough, verifyPrivacyUpgrade } from './privacy-upgrade.mjs';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { Client } from 'pg';
import { prepareLegacy } from './prepare-legacy.mjs';

// Creates and drops only its own uniquely named local database; never resets DATABASE_URL.
let source;
try {
  source = new URL(process.env.DATABASE_URL ?? '');
} catch {
  throw new Error('Domain test runner requires a valid local DATABASE_URL');
}
if (!['localhost', '127.0.0.1', '[::1]'].includes(source.hostname)) {
  throw new Error('Domain test runner requires a local PostgreSQL host');
}
const database = `circleup_test_be002_${randomUUID().replaceAll('-', '')}`;
const maintenance = new URL(source);
maintenance.pathname = '/postgres'; // Never connect to the configured application database.
const admin = new Client({ connectionString: maintenance.toString() });
let created = false;
try {
  await admin.connect();
  await admin.query(`CREATE DATABASE "${database}"`);
  created = true;
  source.pathname = `/${database}`;
  const env = {
    ...process.env,
    DATABASE_URL: source.toString(),
    TEST_DATABASE_URL: source.toString(),
  };
  const projection = process.argv.includes('--fingerprint-projection');
  if (projection) {
    await deployThrough(env, 14);
    if (
      spawnSync(
        'npx',
        ['vitest', 'run', 'test/fingerprint-projection.e2e.test.js'],
        { env, stdio: 'inherit' },
      ).status !== 0
    )
      throw new Error('Projection adapter PostgreSQL checks failed');
  }
  if (process.argv.includes('--timestamps')) await prepareLegacy(env, 11);
  if (process.argv.includes('--foundation')) {
    env.LIFECYCLE_COMPATIBILITY_READS_ENABLED = 'true';
    await prepareLegacy(env, 12);
    await deployThrough(env, 13);
  }
  if (process.argv.includes('--privacy')) {
    env.PRIVACY_REVIEW_SYNTHETIC_ENABLED = 'true';
    await prepareLegacy(env, 12);
  }
  if (process.argv.includes('--moderation')) await prepareLegacy(env, 10);
  if (process.argv.includes('--files')) await prepareLegacy(env, 9);
  if (process.argv.includes('--dm')) await prepareLegacy(env, 8);
  if (process.argv.includes('--chat')) await prepareLegacy(env, 7);
  if (process.argv.includes('--plans')) await prepareLegacy(env);
  if (process.argv.includes('--assistance')) await prepareLegacy(env, 5);
  if (process.argv.includes('--notifications')) await prepareLegacy(env, 6);
  const timestampBefore = process.argv.includes('--timestamps')
    ? await timestampSnapshot(env)
    : null;
  const privacyBefore = process.argv.includes('--privacy')
    ? await timestampSnapshot(env)
    : null;
  if (timestampBefore) {
    await deployThrough(env, 12);
    verifyTimestampUpgrade(timestampBefore, await timestampSnapshot(env));
  }
  let privacyVerified = false;
  if (privacyBefore) {
    await deployThrough(env, 13);
    verifyPrivacyUpgrade(privacyBefore, await timestampSnapshot(env));
    privacyVerified = true;
  }
  let foundationVerified = false;
  const foundationBefore = process.argv.includes('--foundation')
    ? await foundationSnapshot(env)
    : null;
  if (foundationBefore) {
    await deployThrough(env, 14);
    verifyFoundationUpgrade(
      foundationBefore,
      await foundationSnapshot(env, foundationBefore),
    );
    foundationVerified = true;
  }
  let declineBefore = null;
  if (process.argv.includes('--ownership-decline')) {
    await deployThrough(env, 14);
    await seedDeclineUpgrade(env);
    declineBefore = await foundationSnapshot(env);
  }
  for (const args of [
    ['prisma', 'migrate', 'deploy'],
    ['prisma', 'migrate', 'status'],
    [
      'prisma',
      'migrate',
      'diff',
      '--from-config-datasource',
      '--to-schema',
      'prisma/schema.prisma',
      '--exit-code',
    ],
    ...(!projection
      ? [
          [
            'vitest',
            'run',
            process.argv.includes('--ownership-decline')
              ? 'test/ownership-decline.e2e.test.js'
              : process.argv.includes('--ownership-preparation')
                ? 'test/ownership-preparation.e2e.test.js'
                : process.argv.includes('--foundation')
                  ? 'test/lifecycle.e2e.test.js'
                  : process.argv.includes('--privacy')
                    ? 'test/privacy-review.e2e.test.js'
                    : process.argv.includes('--timestamps')
                      ? 'test/timestamps.e2e.test.js'
                      : process.argv.includes('--moderation')
                        ? 'test/moderation.e2e.test.js'
                        : process.argv.includes('--files')
                          ? 'test/files.e2e.test.js'
                          : process.argv.includes('--dm')
                            ? 'test/dm.e2e.test.js'
                            : process.argv.includes('--all')
                              ? 'test'
                              : process.argv.includes('--chat')
                                ? 'test/chat.e2e.test.js'
                                : process.argv.includes('--notifications')
                                  ? 'test/notifications.e2e.test.js'
                                  : process.argv.includes('--assistance')
                                    ? 'test/assistance.e2e.test.js'
                                    : process.argv.includes('--connection')
                                      ? 'test/database.integration.test.js'
                                      : process.argv.includes('--plans')
                                        ? 'test/plans-tasks.e2e.test.js'
                                        : process.argv.includes('--workspace')
                                          ? 'test/workspaces.e2e.test.js'
                                          : process.argv.includes(
                                                '--management',
                                              )
                                            ? 'test/management-auth.e2e.test.js'
                                            : process.argv.includes('--auth')
                                              ? 'test/customer-auth.e2e.test.js'
                                              : 'test/domain.integration.test.js',
          ],
        ]
      : []),
    ['prisma', 'migrate', 'deploy'],
  ]) {
    const result = spawnSync('npx', args, { env, stdio: 'inherit' });
    if (result.status !== 0)
      throw new Error('Domain migration or test check failed');
    if (
      declineBefore &&
      args[0] === 'prisma' &&
      args[1] === 'migrate' &&
      args[2] === 'deploy'
    ) {
      verifyDeclineUpgrade(declineBefore, await foundationSnapshot(env));
      await verifyDeclineReference(env, admin);
      declineBefore = null;
    }
    if (
      foundationBefore &&
      !foundationVerified &&
      args[0] === 'prisma' &&
      args[1] === 'migrate' &&
      args[2] === 'deploy'
    ) {
      verifyFoundationUpgrade(
        foundationBefore,
        await foundationSnapshot(env, foundationBefore),
      );
      foundationVerified = true;
    }
    if (
      privacyBefore &&
      !privacyVerified &&
      args[0] === 'prisma' &&
      args[1] === 'migrate' &&
      args[2] === 'deploy'
    ) {
      verifyPrivacyUpgrade(privacyBefore, await timestampSnapshot(env));
      privacyVerified = true;
    }
  }
} finally {
  if (created) await admin.query(`DROP DATABASE "${database}" WITH (FORCE)`);
  await admin.end();
}
