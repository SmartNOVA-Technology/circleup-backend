import { Client } from 'pg';
import assert from 'node:assert/strict';
import { timestampSnapshot } from './timestamp-upgrade.mjs';
export async function foundationSnapshot(env, projection) {
  const u = new URL(env.TEST_DATABASE_URL);
  assert(/^\/circleup_test_be002_[a-f0-9]{32}$/.test(u.pathname));
  assert(['localhost', '127.0.0.1', '[::1]'].includes(u.hostname));
  const snapshot = await timestampSnapshot(env);
  const c = new Client({ connectionString: u.toString() });
  await c.connect();
  try {
    await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    snapshot.data = [];
    for (const table of [
      ...new Set(snapshot.columns.map((c) => c.relname)),
    ].filter((t) => t !== '_prisma_migrations')) {
      const cols = (projection?.columns ?? snapshot.columns)
        .filter((c) => c.relname === table)
        .map((c) => '"' + c.attname.replaceAll('"', '""') + '"')
        .join(',');
      snapshot.data.push({
        table,
        rows: (
          await c.query(
            `SELECT md5(to_jsonb(t)::text) AS fingerprint FROM (SELECT ${cols} FROM "${table}") t ORDER BY 1`,
          )
        ).rows,
      });
    }
    snapshot.security = (
      await c.query(
        `SELECT c.relname,pg_get_userbyid(c.relowner) AS owner,c.relacl::text AS acl,c.relrowsecurity,c.relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' ORDER BY 1`,
      )
    ).rows;
    snapshot.enums = (
      await c.query(
        `SELECT t.typname,e.enumlabel,e.enumsortorder FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' ORDER BY 1,3`,
      )
    ).rows;
    snapshot.schemas = (
      await c.query(
        `SELECT nspname,pg_get_userbyid(nspowner) AS owner,nspacl::text FROM pg_namespace WHERE nspname='public'`,
      )
    ).rows;
    snapshot.extensions = (
      await c.query('SELECT extname,extversion FROM pg_extension ORDER BY 1')
    ).rows;
    await c.query('COMMIT');
    return snapshot;
  } finally {
    await c.end();
  }
}
export function verifyFoundationUpgrade(before, after) {
  assert.equal(before.history.length, 13);
  assert.equal(after.history.length, 14);
  assert.deepEqual(before.history, after.history.slice(0, 13));
  for (const k of [
    'data',
    'functions',
    'triggers',
    'indexes',
    'security',
    'enums',
    'schemas',
    'extensions',
  ])
    assert.deepEqual(before[k], after[k], k + ' changed');
  const added = (c) =>
    (c.attname === 'authorizationGeneration' &&
      ['User', 'Workspace'].includes(c.relname)) ||
    (c.attname === 'lifecycleVersion' && c.relname === 'User');
  assert.deepEqual(
    before.columns,
    after.columns.filter((c) => !added(c)),
  );
  const fields = after.columns.filter(added);
  assert.equal(fields.length, 3);
  for (const f of fields) {
    assert(f.attnotnull);
    assert.equal(f.default_expression, '0');
    assert.equal(
      f.type,
      f.attname === 'lifecycleVersion' ? 'integer' : 'bigint',
    );
  }
  const names = ['a201_user_foundation_zero', 'a201_workspace_foundation_zero'];
  assert.deepEqual(
    before.constraints,
    after.constraints.filter((c) => !names.includes(c.conname)),
  );
  const checks = after.constraints.filter((c) => names.includes(c.conname));
  assert.equal(checks.length, 2);
  assert(
    checks.every((c) => c.convalidated && !c.condeferrable && !c.condeferred),
  );
  console.log(
    'Foundation upgrade verified: original-column data/history, SQL guards, enums, privileges and indexes unchanged; exactly three default-zero columns/two CHECKs.',
  );
}
