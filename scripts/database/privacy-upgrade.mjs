import {
  mkdtempSync,
  cpSync,
  writeFileSync,
  rmSync,
  readdirSync,
  readFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
export async function deployThrough(env, count) {
  const u = new URL(env.TEST_DATABASE_URL);
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) ||
    !/^\/circleup_test_be002_[a-f0-9]{32}$/.test(u.pathname)
  )
    throw new Error('Owned disposable database required');
  const temp = mkdtempSync(join(tmpdir(), 'circleup-privacy-upgrade-'));
  try {
    for (const name of readdirSync('prisma/migrations')
      .filter((x) => /^\d/.test(x))
      .sort()
      .slice(0, count))
      cpSync(
        resolve('prisma/migrations', name),
        join(temp, 'migrations', name),
        { recursive: true },
      );
    cpSync(
      'prisma/migrations/migration_lock.toml',
      join(temp, 'migrations/migration_lock.toml'),
    );
    writeFileSync(
      join(temp, 'prisma.config.ts'),
      `import {defineConfig} from ${JSON.stringify(resolve('node_modules/prisma/config.js'))};\nexport default defineConfig({schema:${JSON.stringify(resolve('prisma/schema.prisma'))},migrations:{path:${JSON.stringify(join(temp, 'migrations'))}},datasource:{url:process.env.DATABASE_URL}});\n`,
    );
    if (
      spawnSync(
        'npx',
        [
          'prisma',
          'migrate',
          'deploy',
          '--config',
          join(temp, 'prisma.config.ts'),
        ],
        { env, stdio: 'inherit' },
      ).status !== 0
    )
      throw new Error('Intermediate disposable deployment failed');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
export function verifyPrivacyUpgrade(before, after) {
  function check(ok, what) {
    if (!ok) throw new Error('Privacy upgrade preservation failed: ' + what);
  }
  check(
    before.history.length === 12 && after.history.length === 13,
    'migration counts',
  );
  check(
    isDeepStrictEqual(before.history, after.history.slice(0, 12)),
    'original history',
  );
  for (const r of after.history)
    check(
      r.finished_at &&
        !r.rolled_back_at &&
        r.checksum ===
          createHash('sha256')
            .update(
              readFileSync(
                `prisma/migrations/${r.migration_name}/migration.sql`,
              ),
            )
            .digest('hex'),
      'checksum ' + r.migration_name,
    );
  check(
    isDeepStrictEqual(
      before.data,
      after.data.filter((r) => r.table !== 'PrivacyReviewRequest'),
    ),
    'original data',
  );
  check(
    after.data.find((r) => r.table === 'PrivacyReviewRequest')?.rows.length ===
      0,
    'new table empty',
  );
  check(
    isDeepStrictEqual(
      before.functions,
      after.functions.filter(
        (r) =>
          ![
            'privacy_review_insert_guard',
            'privacy_review_immutable_guard',
            'privacy_review_creation_audit_guard',
          ].includes(r.proname),
      ),
    ),
    'existing functions',
  );
  check(
    isDeepStrictEqual(
      before.columns,
      after.columns.filter((r) => r.relname !== 'PrivacyReviewRequest'),
    ),
    'existing column types/defaults/nullability/collation',
  );
  for (const [section, key] of [
    ['triggers', 'relname'],
    ['constraints', 'relname'],
    ['indexes', 'tablename'],
  ]) {
    // FK internal triggers on User/AuditEvent are the only additions to existing tables.
    const filtered = after[section].filter(
      (r) => r[key] !== 'PrivacyReviewRequest',
    );
    if (section === 'triggers') {
      for (const old of before.triggers)
        check(
          filtered.some((r) => isDeepStrictEqual(r, old)),
          'existing trigger ' + old.tgname,
        );
      const extra = filtered.filter(
        (r) => !before.triggers.some((old) => isDeepStrictEqual(r, old)),
      );
      check(
        extra.length === 4 &&
          extra.every(
            (r) =>
              ['User', 'AuditEvent'].includes(r.relname) &&
              r.tgname.startsWith('RI_ConstraintTrigger_a_') &&
              r.tgenabled === 'O',
          ),
        'only new reverse FK triggers',
      );
    } else
      check(
        isDeepStrictEqual(before[section], filtered),
        'existing ' + section,
      );
  }
  console.log(
    'Twelve-to-thirteen upgrade verified: original data, history/checksums, functions, guards, constraints and indexes preserved; only reviewed new model/FK guards added.',
  );
}
