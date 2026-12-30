import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  createProjectionManifest,
  verifyProjectionEvidence,
  evidenceDigest,
  PROJECTION_VERSION,
  projectionEvidenceSql,
} from '../scripts/database/fingerprint-projection.mjs';
const empty = 'd41d8cd98f00b204e9800998ecf8427e',
  value = 'a'.repeat(32);
function fixture(populated = false) {
  const col = (table_name, column_name, type = 'text', extra = {}) => ({
    table_name,
    column_name,
    type,
    not_null: true,
    default_value: null,
    attidentity: '',
    attgenerated: '',
    ...extra,
  });
  const columns = [
    col('Other', 'id', 'uuid'),
    col('User', 'id', 'uuid'),
    col('User', 'lifecycleVersion', 'integer', { default_value: '0' }),
    col('User', 'authorizationGeneration', 'bigint', { default_value: '0' }),
    col('Workspace', 'id', 'uuid'),
    col('Workspace', 'authorizationGeneration', 'bigint', {
      default_value: '0',
    }),
  ];
  const constraints = [
    {
      table_name: 'User',
      name: 'a201_user_foundation_zero',
      contype: 'c',
      convalidated: true,
      condeferrable: false,
      condeferred: false,
      definition:
        'CHECK ("lifecycleVersion" = 0 AND "authorizationGeneration" = 0)',
    },
    {
      table_name: 'Workspace',
      name: 'a201_workspace_foundation_zero',
      contype: 'c',
      convalidated: true,
      condeferrable: false,
      condeferred: false,
      definition: 'CHECK ("authorizationGeneration" = 0)',
    },
  ];
  const data = Object.fromEntries(
    ['Other', 'User', 'Workspace'].map((t) => [
      t,
      {
        columns: ['id'],
        count: populated ? 1 : 0,
        fingerprint: populated ? value : empty,
      },
    ]),
  );
  const history = readdirSync('prisma/migrations')
    .filter((x) => /^\d/.test(x))
    .sort()
    .slice(0, 14)
    .map((migration_name) => ({
      migration_name,
      checksum: createHash('sha256')
        .update(
          readFileSync(
            'prisma/migrations/' + migration_name + '/migration.sql',
          ),
        )
        .digest('hex'),
      finished_at: '2026-11-07T00:00:00Z',
      rolled_back_at: null,
    }));
  const baseline = {
    identity: {
      database: 'synthetic',
      role: 'synthetic',
      cluster: 'synthetic',
    },
    catalog: {
      tables: ['Other', 'User', 'Workspace'].map((name) => ({
        name,
        relkind: 'r',
      })),
      columns,
      constraints,
      indexes: [{ name: 'synthetic_index' }],
      triggers: [{ name: 'synthetic_guard', tgenabled: 'O' }],
      functionSecurity: [{ acl: null }],
    },
    data,
    history,
    legacy: {},
    coverage: {
      allApplicationRowsFingerprinted: true,
      readOnlyTransactions: true,
    },
  };
  const manifest = createProjectionManifest(baseline),
    current = structuredClone(baseline),
    fullData = structuredClone(data);
  for (const p of manifest.projections)
    fullData[p.table].columns = p.fullColumns.map((x) => x.column_name);
  current.data = structuredClone(fullData);
  const evidence = {
    version: PROJECTION_VERSION,
    manifestDigest: evidenceDigest(manifest),
    historicalData: structuredClone(data),
    fullData,
    foundationValues: manifest.foundation.map((x) => ({
      table: x.table,
      column: x.column,
      rowCount: populated ? 1 : 0,
      invalidCount: 0,
    })),
  };
  return {
    baseline,
    manifest,
    current,
    evidence,
    trusted: evidenceDigest(manifest),
  };
}
function verify(f) {
  return verifyProjectionEvidence(
    f.baseline,
    f.manifest,
    f.current,
    f.evidence,
    f.trusted,
  );
}
describe('actual versioned fingerprint comparison adapter', () => {
  it.each([false, true])(
    'compares identical historical rows and every full field, populated=%s',
    (populated) =>
      expect(verify(fixture(populated))).toMatchObject({
        historicalRowsMatched: true,
        allCurrentFieldsCaptured: true,
        foundationValuesChecked: true,
      }),
  );
  it('generates explicit named ordered SQL projections and actual per-field value scans', () => {
    const f = fixture();
    const sql = projectionEvidenceSql(f.manifest);
    expect(sql).toContain('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    expect(sql).toContain('SELECT "id", "lifecycleVersion"'.replace(', ', ','));
    expect(sql).toContain('"authorizationGeneration" IS DISTINCT FROM 0');
    expect(sql).not.toContain('SELECT *');
  });
  const mutations = {
    'changed historical row': (f) => {
      f.evidence.historicalData.User.fingerprint = 'b'.repeat(32);
    },
    'new row in previously empty table': (f) => {
      f.evidence.historicalData.User.count = 1;
      f.evidence.historicalData.User.fingerprint = value;
    },
    'nonzero foundation value': (f) => {
      f.evidence.foundationValues[0].invalidCount = 1;
    },
    'null/invalid foundation count': (f) => {
      f.evidence.foundationValues[0].invalidCount = null;
    },
    'unscanned populated foundation field': (f) => {
      f.evidence.foundationValues[0].rowCount = 0;
    },
    'missing historical column': (f) => {
      f.current.catalog.columns = f.current.catalog.columns.filter(
        (c) => !(c.table_name === 'User' && c.column_name === 'id'),
      );
    },
    'changed historical type': (f) => {
      f.current.catalog.columns[1].type = 'text';
    },
    'changed historical default': (f) => {
      f.current.catalog.columns[1].default_value = "'changed'";
    },
    'unexpected empty-table column': (f) => {
      f.current.catalog.columns.push({
        ...f.current.catalog.columns[1],
        column_name: 'new_secret',
      });
    },
    'missing zero CHECK': (f) => {
      f.current.catalog.constraints.pop();
    },
    'altered zero CHECK': (f) => {
      f.current.catalog.constraints[0].definition = 'CHECK (true)';
    },
    'altered index despite matching rows': (f) => {
      f.current.catalog.indexes[0].name = 'different';
    },
    'disabled trigger': (f) => {
      f.current.catalog.triggers[0].tgenabled = 'D';
    },
    'changed privileges': (f) => {
      f.current.catalog.functionSecurity[0].acl = 'public=all';
    },
    'altered migration history': (f) => {
      f.current.history[0].checksum = 'b'.repeat(64);
    },
    'reordered full field projection': (f) => {
      f.evidence.fullData.User.columns.reverse();
    },
    'inconsistent historical descriptors': (f) => {
      f.evidence.historicalData.User.columns.push('authorizationGeneration');
    },
    'contradictory full fingerprint': (f) => {
      f.evidence.fullData.User.fingerprint = 'b'.repeat(32);
    },
    'foreign current identity': (f) => {
      f.current.identity.cluster = 'other';
    },
    'foreign manifest': (f) => {
      f.manifest.identity.cluster = 'other';
    },
    'rebound manifest': (f) => {
      f.manifest.projections[1].fullColumns[0].type = 'text';
      f.trusted = evidenceDigest(f.manifest);
      f.evidence.manifestDigest = f.trusted;
    },
    'foreign baseline': (f) => {
      f.baseline.identity.database = 'other';
    },
    'contradictory catalog mirror': (f) => {
      f.current.legacy.columns = [];
    },
    'missing table evidence': (f) => {
      delete f.evidence.fullData.Other;
    },
    'extra foundation evidence': (f) => {
      f.evidence.foundationValues.push({ ...f.evidence.foundationValues[0] });
    },
  };
  for (const [name, mutate] of Object.entries(mutations))
    it('rejects ' + name, () => {
      const f = fixture(
        name === 'new row in previously empty table' ? false : true,
      );
      mutate(f);
      expect(() => verify(f)).toThrow();
    });
  it('empty tables cannot bypass schema drift', () => {
    const f = fixture(false);
    f.current.catalog.columns[2].type = 'text';
    expect(() => verify(f)).toThrow();
  });
  it('rejects inconsistent baseline descriptors before producing SQL', () => {
    const f = fixture();
    f.baseline.data.User.columns.push('lifecycleVersion');
    expect(() => createProjectionManifest(f.baseline)).toThrow();
  });
});

describe('explicit legacy index-state relationship', () => {
  function enriched() {
    const f = fixture();
    const legacy = {
      table_name: 'User',
      name: 'synthetic_index',
      definition: 'CREATE INDEX synthetic_index ON "User" (id)',
      indisvalid: true,
      indisready: true,
    };
    for (const s of [f.baseline, f.current]) {
      s.legacy.indexes = [structuredClone(legacy)];
      s.catalog.indexes = [{ ...legacy, indislive: true }];
      s.catalog.indexState = [
        {
          table_name: 'User',
          name: 'synthetic_index',
          indisvalid: true,
          indisready: true,
          indislive: true,
        },
      ];
    }
    f.manifest = createProjectionManifest(f.baseline);
    f.trusted = evidenceDigest(f.manifest);
    f.evidence.manifestDigest = f.trusted;
    return f;
  }
  it('verifies legacy indexes and separately captured live-state metadata exactly', () =>
    expect(verify(enriched()).fullCatalogMatched).toBe(true));
  it('rejects contradictory live state', () => {
    const f = enriched();
    f.current.catalog.indexState[0].indislive = false;
    expect(() => verify(f)).toThrow();
  });
  it('rejects contradictory legacy ready state', () => {
    const f = enriched();
    f.current.legacy.indexes[0].indisready = false;
    expect(() => verify(f)).toThrow();
  });
});
