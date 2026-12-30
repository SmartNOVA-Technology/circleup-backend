import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const PROJECTION_VERSION = 'CU-M15-PROJECTION/1';
const foundation = [
  ['User', 'lifecycleVersion', 'integer'],
  ['User', 'authorizationGeneration', 'bigint'],
  ['Workspace', 'authorizationGeneration', 'bigint'],
];
const checks = {
  a201_user_foundation_zero: [
    'User',
    'CHECK ("lifecycleVersion" = 0 AND "authorizationGeneration" = 0)',
  ],
  a201_workspace_foundation_zero: [
    'Workspace',
    'CHECK ("authorizationGeneration" = 0)',
  ],
};
export const evidenceDigest = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');
const clone = (value) => structuredClone(value);
const isFoundation = (t, c) =>
  foundation.some(([table, column]) => t === table && c === column);
function payload(value, columns) {
  assert.deepEqual(Object.keys(value).sort(), [
    'columns',
    'count',
    'fingerprint',
  ]);
  assert.deepEqual(
    value.columns,
    columns,
    'Contradictory/reordered projection',
  );
  assert(
    Number.isSafeInteger(value.count) && value.count >= 0,
    'Invalid row count',
  );
  assert(/^[a-f0-9]{32}$/.test(value.fingerprint), 'Invalid fingerprint');
  if (value.count === 0)
    assert.equal(
      value.fingerprint,
      'd41d8cd98f00b204e9800998ecf8427e',
      'Contradictory empty fingerprint',
    );
}
function mirror(snapshot) {
  assert(
    snapshot.coverage?.allApplicationRowsFingerprinted &&
      snapshot.coverage?.readOnlyTransactions,
    'Incomplete snapshot coverage',
  );
  for (const [key, rows] of Object.entries(snapshot.legacy ?? {})) {
    if (key === 'indexes') {
      assert.equal(
        rows.length,
        snapshot.catalog.indexState.length,
        'Index-state coverage differs',
      );
      const enriched = rows.map((row) => {
        assert(
          !Object.hasOwn(row, 'indislive'),
          'Unexpected legacy index format',
        );
        const matches = snapshot.catalog.indexState.filter(
          (x) => x.table_name === row.table_name && x.name === row.name,
        );
        assert.equal(
          matches.length,
          1,
          'Missing/duplicate index-state metadata',
        );
        const state = matches[0];
        assert.equal(typeof state.indislive, 'boolean');
        assert.equal(state.indisvalid, row.indisvalid);
        assert.equal(state.indisready, row.indisready);
        return { ...row, indislive: state.indislive };
      });
      assert.deepEqual(
        enriched,
        snapshot.catalog.indexes,
        'Contradictory index enrichment',
      );
    } else
      assert.deepEqual(
        rows,
        snapshot.catalog[key],
        'Contradictory catalog mirror ' + key,
      );
  }
}
export function createProjectionManifest(baseline) {
  mirror(baseline);
  assert.equal(
    baseline.history.length,
    14,
    'Expected accepted fourteen-history baseline',
  );
  assert.equal(
    baseline.history.at(-1).migration_name,
    '20261107000100_lifecycle_compatibility_foundation',
  );
  assert(
    baseline.history.every(
      (x) =>
        x.finished_at && !x.rolled_back_at && /^[a-f0-9]{64}$/.test(x.checksum),
    ),
    'Incomplete baseline history',
  );
  const tables = baseline.catalog.tables
    .filter((x) => x.name !== '_prisma_migrations')
    .map((x) => x.name)
    .sort();
  assert.deepEqual(
    Object.keys(baseline.data).sort(),
    tables,
    'Baseline table coverage mismatch',
  );
  for (const [table, column, type] of foundation) {
    const rows = baseline.catalog.columns.filter(
      (x) => x.table_name === table && x.column_name === column,
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].type, type);
    assert.equal(rows[0].default_value, '0');
    assert.equal(rows[0].not_null, true);
  }
  for (const [name, [table, definition]] of Object.entries(checks)) {
    const rows = baseline.catalog.constraints.filter(
      (x) => x.name === name && x.table_name === table,
    );
    assert.equal(rows.length, 1, 'Foundation CHECK missing');
    assert.deepEqual(
      rows[0],
      {
        table_name: table,
        name,
        contype: 'c',
        convalidated: true,
        condeferrable: false,
        condeferred: false,
        definition,
      },
      'Foundation CHECK differs',
    );
  }
  const projections = tables.map((table) => {
    const full = baseline.catalog.columns.filter((x) => x.table_name === table);
    assert(full.length > 0);
    assert.equal(
      new Set(full.map((x) => x.column_name)).size,
      full.length,
      'Duplicate column descriptor',
    );
    const historical = full.filter((x) => !isFoundation(table, x.column_name));
    payload(
      baseline.data[table],
      historical.map((x) => x.column_name),
    );
    return {
      table,
      historicalColumns: clone(historical),
      fullColumns: clone(full),
      expectedHistoricalRows: clone(baseline.data[table]),
    };
  });
  return {
    version: PROJECTION_VERSION,
    baselineDigest: evidenceDigest(baseline),
    identity: clone(baseline.identity),
    catalogDigest: evidenceDigest(baseline.catalog),
    historyDigest: evidenceDigest(baseline.history),
    projections,
    foundation: foundation.map(([table, column, type]) => ({
      table,
      column,
      type,
      expectedValue: '0',
    })),
  };
}
export function verifyProjectionEvidence(
  baseline,
  manifest,
  current,
  evidence,
  trustedManifestDigest,
) {
  assert.equal(
    evidenceDigest(manifest),
    trustedManifestDigest,
    'Foreign/mutated manifest',
  );
  assert.deepEqual(
    manifest,
    createProjectionManifest(baseline),
    'Manifest is not bound to this baseline',
  );
  mirror(current);
  assert.deepEqual(
    current.identity,
    baseline.identity,
    'Foreign current snapshot identity',
  );
  assert.deepEqual(
    current.catalog,
    baseline.catalog,
    'Complete current catalog differs',
  );
  assert.deepEqual(
    current.history,
    baseline.history,
    'Historical migration records differ',
  );
  assert.equal(evidence.version, PROJECTION_VERSION);
  assert.equal(evidence.manifestDigest, trustedManifestDigest);
  const tables = manifest.projections.map((x) => x.table).sort();
  for (const map of [current.data, evidence.historicalData, evidence.fullData])
    assert.deepEqual(
      Object.keys(map).sort(),
      tables,
      'Current evidence table coverage differs',
    );
  for (const p of manifest.projections) {
    payload(
      evidence.historicalData[p.table],
      p.historicalColumns.map((x) => x.column_name),
    );
    payload(
      evidence.fullData[p.table],
      p.fullColumns.map((x) => x.column_name),
    );
    assert.deepEqual(
      evidence.historicalData[p.table],
      p.expectedHistoricalRows,
      'Historical rows changed: ' + p.table,
    );
    assert.deepEqual(
      evidence.fullData[p.table],
      current.data[p.table],
      'Contradictory full-field capture: ' + p.table,
    );
    assert.equal(
      evidence.fullData[p.table].count,
      evidence.historicalData[p.table].count,
      'Projection row counts differ',
    );
    if (p.fullColumns.length === p.historicalColumns.length)
      assert.deepEqual(
        evidence.fullData[p.table],
        evidence.historicalData[p.table],
      );
  }
  assert.equal(evidence.foundationValues.length, foundation.length);
  evidence.foundationValues.forEach((value, i) => {
    const [table, column] = foundation[i];
    assert.deepEqual(
      value,
      {
        table,
        column,
        rowCount: evidence.fullData[table].count,
        invalidCount: 0,
      },
      'Foundation values or coverage invalid',
    );
  });
  return {
    version: PROJECTION_VERSION,
    tableCount: tables.length,
    historicalRowsMatched: true,
    allCurrentFieldsCaptured: true,
    fullCatalogMatched: true,
    foundationValuesChecked: true,
    historyMatched: true,
  };
}
const q = (s) => '"' + s.replaceAll('"', '""') + '"';
const lit = (s) => "'" + s.replaceAll("'", "''") + "'";
export function projectionEvidenceSql(manifest) {
  assert.equal(manifest.version, PROJECTION_VERSION);
  const fingerprint = (p, fields) => {
    const columns = fields.map((x) => x.column_name);
    return `SELECT ${lit(p.table)} AS table_name,(SELECT json_build_object('columns',ARRAY[${columns.map(lit).join(',')}],'count',count(*)::int,'fingerprint',md5(coalesce(string_agg(to_jsonb(t)::text,E'\\n' ORDER BY to_jsonb(t)::text),''))) FROM (SELECT ${columns.map(q).join(',')} FROM ${q(p.table)}) t) AS payload`;
  };
  const map = (kind) =>
    `(SELECT json_object_agg(table_name,payload ORDER BY table_name COLLATE "C") FROM (${manifest.projections.map((p) => fingerprint(p, p[kind])).join(' UNION ALL ')}) d)`;
  const zero = manifest.foundation.map(
    (f) =>
      `SELECT ${lit(f.table)} AS "table",${lit(f.column)} AS "column",count(*)::int AS "rowCount",count(*) FILTER(WHERE ${q(f.column)} IS DISTINCT FROM 0)::int AS "invalidCount" FROM ${q(f.table)}`,
  );
  return `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT json_build_object('version',${lit(PROJECTION_VERSION)},'manifestDigest',${lit(evidenceDigest(manifest))},'historicalData',${map('historicalColumns')},'fullData',${map('fullColumns')},'foundationValues',(SELECT json_agg(x) FROM (${zero.join(' UNION ALL ')}) x)); COMMIT;`;
}
