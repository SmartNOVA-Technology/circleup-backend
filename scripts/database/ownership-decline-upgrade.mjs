import { foundationSnapshot } from './foundation-upgrade.mjs';
import { deployThrough } from './privacy-upgrade.mjs';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client } from 'pg';
export async function seedDeclineUpgrade(env) {
  const u = new URL(env.TEST_DATABASE_URL);
  assert(
    ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) &&
      /^\/circleup_test_be002_[a-f0-9]{32}$/.test(u.pathname),
  );
  const c = new Client({ connectionString: u.toString() });
  await c.connect();
  try {
    await c.query('BEGIN');
    for (const status of ['PENDING', 'ACCEPTED', 'CANCELLED', 'EXPIRED']) {
      const a = randomUUID(),
        b = randomUUID(),
        w = randomUUID();
      for (const id of [a, b])
        await c.query(
          `INSERT INTO "User"(id,"emailNormalized","passwordHash",status,"emailVerifiedAt","updatedAt") VALUES($1,$2,'synthetic-upgrade','ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
          [id, id + '@example.invalid'],
        );
      await c.query(
        `INSERT INTO "Workspace"(id,kind,name,"ownerUserId","createdById","updatedAt") VALUES($1,'GROUP','Synthetic migration-14 transfer',$2,$2,CURRENT_TIMESTAMP)`,
        [w, a],
      );
      for (const [id, role] of [
        [a, 'OWNER'],
        [b, 'MEMBER'],
      ])
        await c.query(
          `INSERT INTO "WorkspaceMember"(id,"workspaceId","userId",role,"updatedAt") VALUES($1,$2,$3,$4,CURRENT_TIMESTAMP)`,
          [randomUUID(), w, id, role],
        );
      // Explicit synthetic pre-fifteen records, never represented as real historical business evidence.
      await c.query(
        `INSERT INTO "OwnershipTransfer"(id,"workspaceId","fromUserId","toUserId",status,"initiatedAt","expiresAt","acceptedAt") VALUES($1,$2,$3,$4,$5::text::"TransferStatus",date_trunc('milliseconds',CURRENT_TIMESTAMP)-interval '2 hours',date_trunc('milliseconds',CURRENT_TIMESTAMP)+interval '1 hour',CASE WHEN $5::text='ACCEPTED' THEN date_trunc('milliseconds',CURRENT_TIMESTAMP)-interval '1 hour' ELSE NULL END)`,
        [randomUUID(), w, a, b, status],
      );
      if (status === 'ACCEPTED') {
        await c.query(
          `UPDATE "WorkspaceMember" SET role='ADMIN' WHERE "workspaceId"=$1 AND "userId"=$2`,
          [w, a],
        );
        await c.query(
          `UPDATE "WorkspaceMember" SET role='OWNER' WHERE "workspaceId"=$1 AND "userId"=$2`,
          [w, b],
        );
        await c.query(`UPDATE "Workspace" SET "ownerUserId"=$2 WHERE id=$1`, [
          w,
          b,
        ]);
      }
    }
    await c.query('COMMIT');
  } finally {
    await c.end();
  }
}
export function verifyDeclineUpgrade(before, after) {
  assert.equal(before.history.length, 14);
  assert.equal(after.history.length, 15);
  assert.deepEqual(before.history, after.history.slice(0, 14));
  const last = after.history[14];
  assert.equal(
    last.migration_name,
    '20261108000100_ownership_transfer_decline',
  );
  assert(last.finished_at && !last.rolled_back_at);
  assert.equal(
    last.checksum,
    createHash('sha256')
      .update(
        readFileSync(
          'prisma/migrations/' + last.migration_name + '/migration.sql',
        ),
      )
      .digest('hex'),
  );
  for (const key of [
    'data',
    'columns',
    'constraints',
    'indexes',
    'security',
    'schemas',
    'extensions',
  ])
    assert.deepEqual(after[key], before[key], key + ' changed');
  assert.deepEqual(
    after.functions.filter(
      (x) => x.proname !== 'guard_ownership_transfer_history',
    ),
    before.functions.filter(
      (x) => x.proname !== 'guard_ownership_transfer_history',
    ),
  );
  const fn = after.functions.find(
    (x) => x.proname === 'guard_ownership_transfer_history',
  );
  const reviewed = readFileSync(
    'prisma/migrations/20261108000100_ownership_transfer_decline/migration.sql',
    'utf8',
  )
    .split('AS $$')[1]
    .split('$$;')[0];
  assert(
    fn.definition.includes(reviewed),
    'deployed function differs from reviewed migration body',
  );
  const added = after.triggers.filter(
    (x) => x.tgname === 'ownership_declined_delete_guard',
  );
  assert.equal(added.length, 1);
  assert.equal(added[0].tgenabled, 'O');
  assert.deepEqual(
    after.triggers.filter(
      (x) => x.tgname !== 'ownership_declined_delete_guard',
    ),
    before.triggers,
  );
  assert.deepEqual(
    after.enums.filter(
      (x) => x.enumlabel !== 'DECLINED' || x.typname !== 'TransferStatus',
    ),
    before.enums,
  );
  const labels = after.enums
    .filter((x) => x.typname === 'TransferStatus')
    .map((x) => x.enumlabel);
  assert.deepEqual(labels, [
    'PENDING',
    'ACCEPTED',
    'CANCELLED',
    'EXPIRED',
    'DECLINED',
  ]);
  console.log({
    applicationTables: after.data.length,
    constraints: after.constraints.length,
    triggers: after.triggers.length,
    indexes: after.indexes.length,
    functions: after.functions.length,
  });
  console.log(
    'Fourteen-to-fifteen upgrade verified: all rows, historical checksums, columns, FK/CHECK/index/privilege metadata and existing triggers preserved; exact enum append, strengthened history function and one declined-delete trigger.',
  );
}

export async function verifyDeclineReference(env, admin) {
  const name = 'circleup_test_be002_' + randomUUID().replaceAll('-', ''),
    url = new URL(env.TEST_DATABASE_URL);
  url.pathname = '/' + name;
  const refEnv = {
    ...env,
    DATABASE_URL: url.toString(),
    TEST_DATABASE_URL: url.toString(),
  };
  await admin.query(`CREATE DATABASE "${name}"`);
  try {
    await deployThrough(refEnv, 15);
    const actual = await foundationSnapshot(env),
      reference = await foundationSnapshot(refEnv);
    for (const k of [
      'columns',
      'constraints',
      'indexes',
      'functions',
      'security',
      'enums',
      'schemas',
      'extensions',
    ])
      assert.deepEqual(
        actual[k],
        reference[k],
        'fresh/upgrade ' + k + ' differs',
      );
    assert.deepEqual(
      await referenceTriggers(env),
      await referenceTriggers(refEnv),
      'fresh/upgrade trigger structure differs',
    );
    assert.deepEqual(
      actual.history.map((x) => [x.migration_name, x.checksum]),
      reference.history.map((x) => [x.migration_name, x.checksum]),
    );
    for (const args of [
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
      ['prisma', 'migrate', 'deploy'],
    ])
      assert.equal(
        spawnSync('npx', args, { env: refEnv, stdio: 'inherit' }).status,
        0,
      );
    console.log(
      'Independent fresh fifteen-migration reference matches upgraded catalog; reference status/drift/redeploy verified.',
    );
  } finally {
    await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
  }
}

async function referenceTriggers(env) {
  const c = new Client({ connectionString: env.TEST_DATABASE_URL });
  await c.connect();
  try {
    return (
      await c.query(`
 SELECT rel.relname,
  CASE WHEN t.tgisinternal THEN co.conname ELSE t.tgname END AS logical_name,
  t.tgisinternal,t.tgenabled,t.tgtype,t.tgdeferrable,t.tginitdeferred,t.tgnargs,
  encode(t.tgargs,'hex') AS args,pg_get_expr(t.tgqual,t.tgrelid) AS qualifier,
  proc.proname AS function,pg_get_function_identity_arguments(proc.oid) AS function_args,
  pn.nspname AS function_schema,related.relname AS referenced_table,
  co.conname,co.contype,co.convalidated,co.condeferrable,co.condeferred,
  pg_get_constraintdef(co.oid) AS constraint_definition,
  CASE WHEN NOT t.tgisinternal THEN pg_get_triggerdef(t.oid) END AS user_definition
 FROM pg_trigger t JOIN pg_class rel ON rel.oid=t.tgrelid
 JOIN pg_namespace ns ON ns.oid=rel.relnamespace
 JOIN pg_proc proc ON proc.oid=t.tgfoid JOIN pg_namespace pn ON pn.oid=proc.pronamespace
 LEFT JOIN pg_class related ON related.oid=t.tgconstrrelid
 LEFT JOIN pg_constraint co ON co.oid=t.tgconstraint
 WHERE ns.nspname='public' ORDER BY rel.relname,logical_name,proc.proname,t.tgtype`)
    ).rows;
  } finally {
    await c.end();
  }
}
