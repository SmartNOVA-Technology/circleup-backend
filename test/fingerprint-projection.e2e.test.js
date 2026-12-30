import { beforeAll, afterAll, it, expect, describe } from 'vitest';
import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import {
  createProjectionManifest,
  verifyProjectionEvidence,
  evidenceDigest,
  projectionEvidenceSql,
  PROJECTION_VERSION,
} from '../scripts/database/fingerprint-projection.mjs';
const url = process.env.TEST_DATABASE_URL,
  suite =
    url && /^\/circleup_test_be002_[a-f0-9]{32}$/.test(new URL(url).pathname)
      ? describe
      : describe.skip;
suite('projection adapter actual PostgreSQL fourteen-schema capture', () => {
  let c;
  beforeAll(async () => {
    c = new Client({ connectionString: url });
    await c.connect();
  });
  afterAll(async () => {
    await c?.end();
  });
  const json = async (sql) => {
    const r = await c.query(sql);
    return (
      Array.isArray(r) ? r.find((x) => x.rows?.[0]?.json_build_object) : r
    ).rows[0].json_build_object;
  };
  async function metadata() {
    return json(`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT json_build_object(
 'identity',(SELECT row_to_json(i) FROM (SELECT current_database() AS database,current_user AS role,(SELECT system_identifier::text FROM pg_control_system()) AS cluster)i),
 'catalog',json_build_object(
 'tables',(SELECT json_agg(x) FROM(SELECT relname AS name,relkind FROM pg_class WHERE relname IN ('User','Workspace','AuthRateLimit') AND relnamespace='public'::regnamespace ORDER BY 1)x),
 'columns',(SELECT json_agg(x) FROM(SELECT cl.relname AS table_name,a.attname AS column_name,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull AS not_null,pg_get_expr(d.adbin,d.adrelid) AS default_value,a.attidentity,a.attgenerated FROM pg_attribute a JOIN pg_class cl ON cl.oid=a.attrelid LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE cl.relname IN ('User','Workspace','AuthRateLimit') AND cl.relnamespace='public'::regnamespace AND a.attnum>0 AND NOT a.attisdropped ORDER BY cl.relname,a.attnum)x),
 'constraints',(SELECT json_agg(x) FROM(SELECT cl.relname AS table_name,co.conname AS name,co.contype,co.convalidated,co.condeferrable,co.condeferred,pg_get_constraintdef(co.oid,true) AS definition FROM pg_constraint co JOIN pg_class cl ON cl.oid=co.conrelid WHERE co.conname IN ('a201_user_foundation_zero','a201_workspace_foundation_zero') ORDER BY 1,2)x)),
 'history',(SELECT json_agg(x) FROM(SELECT * FROM "_prisma_migrations" ORDER BY migration_name)x),
 'legacy','{}'::json,'coverage',json_build_object('allApplicationRowsFingerprinted',true,'readOnlyTransactions',true)); COMMIT;`);
  }
  async function seeded() {
    const id = randomUUID(),
      w = randomUUID();
    await c.query('BEGIN');
    await c.query(
      `INSERT INTO "User"(id,"emailNormalized","passwordHash",status,"emailVerifiedAt","updatedAt") VALUES($1,$2,'synthetic','ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
      [id, id + '@example.invalid'],
    );
    await c.query(
      `INSERT INTO "Workspace"(id,kind,name,"ownerUserId","createdById","updatedAt") VALUES($1,'GROUP','Synthetic projection test',$2,$2,CURRENT_TIMESTAMP)`,
      [w, id],
    );
    await c.query(
      `INSERT INTO "WorkspaceMember"(id,"workspaceId","userId",role,"updatedAt") VALUES($1,$2,$3,'OWNER',CURRENT_TIMESTAMP)`,
      [randomUUID(), w, id],
    );
    await c.query('COMMIT');
    return { id, w };
  }
  async function baseline() {
    const b = await metadata();
    const foundation = [
      {
        table: 'User',
        column: 'lifecycleVersion',
        type: 'integer',
        expectedValue: '0',
      },
      {
        table: 'User',
        column: 'authorizationGeneration',
        type: 'bigint',
        expectedValue: '0',
      },
      {
        table: 'Workspace',
        column: 'authorizationGeneration',
        type: 'bigint',
        expectedValue: '0',
      },
    ];
    const draft = {
      version: PROJECTION_VERSION,
      foundation,
      projections: b.catalog.tables.map((t) => ({
        table: t.name,
        fullColumns: b.catalog.columns.filter((x) => x.table_name === t.name),
        historicalColumns: b.catalog.columns.filter(
          (x) =>
            x.table_name === t.name &&
            !foundation.some(
              (f) => f.table === t.name && f.column === x.column_name,
            ),
        ),
      })),
    };
    b.data = (await json(projectionEvidenceSql(draft))).historicalData;
    const manifest = createProjectionManifest(b);
    return { b, manifest };
  }
  async function capture(f) {
    const current = await metadata(),
      e = await json(projectionEvidenceSql(f.manifest));
    current.data = e.fullData;
    return { current, e };
  }
  it('compares historical and full named projections with populated foundation fields and actual zero values', async () => {
    await seeded();
    const f = await baseline(),
      { current, e } = await capture(f);
    expect(
      verifyProjectionEvidence(
        f.b,
        f.manifest,
        current,
        e,
        evidenceDigest(f.manifest),
      ),
    ).toMatchObject({
      historicalRowsMatched: true,
      foundationValuesChecked: true,
    });
    expect(e.fullData.User.count).toBeGreaterThan(0);
    expect(e.foundationValues.every((x) => x.invalidCount === 0)).toBe(true);
    expect(e.fullData.User.columns).toContain('authorizationGeneration');
    expect(e.historicalData.User.columns).not.toContain(
      'authorizationGeneration',
    );
  });
  it('detects a genuinely changed PostgreSQL application value', async () => {
    const u = await seeded(),
      f = await baseline();
    await c.query(
      `UPDATE "User" SET "passwordHash"='changed synthetic hash' WHERE id=$1`,
      [u.id],
    );
    const { current, e } = await capture(f);
    expect(() =>
      verifyProjectionEvidence(
        f.b,
        f.manifest,
        current,
        e,
        evidenceDigest(f.manifest),
      ),
    ).toThrow('Historical rows changed');
  });
  it('native zero guards independently reject nonzero/null values without disabling protection', async () => {
    const u = await seeded();
    for (const [field, value] of [
      ['lifecycleVersion', '1'],
      ['authorizationGeneration', '-1'],
      ['authorizationGeneration', 'NULL'],
    ])
      await expect(
        c.query(`UPDATE "User" SET "${field}"=${value} WHERE id=$1`, [u.id]),
      ).rejects.toMatchObject({ code: expect.stringMatching(/^235(14|02)$/) });
    const f = await baseline(),
      { current, e } = await capture(f);
    expect(
      verifyProjectionEvidence(
        f.b,
        f.manifest,
        current,
        e,
        evidenceDigest(f.manifest),
      ).foundationValuesChecked,
    ).toBe(true);
  });
  it('rejects reordered real projection descriptors and mismatched baseline manifests', async () => {
    await seeded();
    const f = await baseline(),
      { current, e } = await capture(f),
      bad = structuredClone(f.manifest);
    bad.projections.find((x) => x.table === 'User').historicalColumns.reverse();
    expect(() =>
      verifyProjectionEvidence(f.b, bad, current, e, evidenceDigest(bad)),
    ).toThrow();
    const foreign = structuredClone(f.b);
    foreign.identity.cluster = 'foreign';
    expect(() =>
      verifyProjectionEvidence(
        foreign,
        f.manifest,
        current,
        e,
        evidenceDigest(f.manifest),
      ),
    ).toThrow();
  });
});
