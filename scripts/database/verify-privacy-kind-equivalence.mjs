import assert from 'node:assert/strict';

export const KIND_SOURCE =
  "CHECK (kind::text = ANY (ARRAY['CLOSURE_REVIEW'::character varying, 'DEACTIVATION_REVIEW'::character varying, 'EXPORT_REVIEW'::character varying]::text[]))";
export const KIND_RESTORED =
  "CHECK (kind::text = ANY (ARRAY['CLOSURE_REVIEW'::character varying::text, 'DEACTIVATION_REVIEW'::character varying::text, 'EXPORT_REVIEW'::character varying::text]))";
const labels = ['CLOSURE_REVIEW', 'DEACTIVATION_REVIEW', 'EXPORT_REVIEW'];
export async function privacyKindEvidence(db) {
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    const r = (
      await db.query(
        `SELECT co.conrelid::regclass::text AS relation,co.conname,co.contype,pg_get_constraintdef(co.oid,true) AS definition,pg_get_expr(co.conbin,co.conrelid,true) AS expression,co.conbin::text AS tree,format_type(a.atttypid,a.atttypmod) AS column_type,a.atttypmod,a.attnotnull AS not_null,a.attcollation::int,co.convalidated,co.condeferrable,co.condeferred FROM pg_constraint co JOIN pg_attribute a ON a.attrelid=co.conrelid AND a.attname='kind' WHERE co.conrelid='public."PrivacyReviewRequest"'::regclass AND co.conname='privacy_review_kind'`,
      )
    ).rows[0];
    assert(r);
    r.inputcollid = Number(r.tree.match(/:inputcollid (\d+)/)[1]);
    const operator = Number(r.tree.match(/:opno (\d+)/)[1]);
    r.operator = (
      await db.query(
        `SELECT o.oid::int,oprname,oprleft::regtype::text AS left_type,oprright::regtype::text AS right_type,p.oid::int AS function_oid,p.proname AS function,p.proisstrict,p.provolatile FROM pg_operator o JOIN pg_proc p ON p.oid=o.oprcode WHERE o.oid=$1`,
        [operator],
      )
    ).rows[0];
    r.cast = (
      await db.query(
        `SELECT castsource::regtype::text,casttarget::regtype::text,castcontext,castmethod,castfunc::int AS castfunc FROM pg_cast WHERE castsource='varchar'::regtype AND casttarget='text'::regtype`,
      )
    ).rows[0];
    r.types = (
      await db.query(
        `SELECT oid::int,typname,typelem::int FROM pg_type WHERE oid IN (25,1043,1009,1015) ORDER BY oid`,
      )
    ).rows;
    r.collation = (
      await db.query(
        `SELECT oid::int,collname,collprovider,collisdeterministic FROM pg_collation WHERE oid=$1`,
        [r.attcollation],
      )
    ).rows[0];
    await db.query('COMMIT');
    return r;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}
function node(tree, name) {
  const start = tree.indexOf('{' + name + ' ');
  assert(start >= 0, 'Missing ' + name);
  let depth = 0;
  for (let i = start; i < tree.length; i++) {
    if (tree[i] === '{') depth++;
    if (tree[i] === '}' && --depth === 0) return tree.slice(start, i + 1);
  }
  throw Error('Malformed PostgreSQL expression tree');
}
export async function verifyPrivacyKindEquivalence(
  db,
  { original: a, restored: b },
) {
  const identity = (
    await db.query(
      "SELECT current_database() AS name,inet_server_addr()::text AS host,current_setting('server_version') AS version",
    )
  ).rows[0];
  assert(/^circleup_test_be002_[a-f0-9]{32}$/.test(identity.name));
  assert(
    ['localhost', '127.0.0.1', '::1'].includes(db.connectionParameters.host),
  );
  assert(identity.version.startsWith('17.7'));
  assert.equal(a.definition, KIND_SOURCE);
  assert.equal(b.definition, KIND_RESTORED);
  for (const r of [a, b]) {
    assert.equal(r.column_type, 'character varying(32)');
    assert.equal(r.atttypmod, 36);
    assert.equal(r.not_null, true);
    assert.equal(r.contype, 'c');
    assert.equal(r.convalidated, true);
    assert.equal(r.condeferrable, false);
    assert.equal(r.condeferred, false);
    assert.equal(r.attcollation, r.inputcollid);
  }
  for (const key of ['operator', 'cast', 'types', 'collation'])
    assert.deepEqual(a[key], b[key]);
  assert.equal(a.operator.oprname, '=');
  assert.equal(a.operator.left_type, 'text');
  assert.equal(a.operator.right_type, 'text');
  assert.equal(a.operator.function, 'texteq');
  assert(a.operator.proisstrict);
  assert.equal(a.operator.provolatile, 'i');
  assert.equal(a.cast.castmethod, 'b');
  assert.equal(a.cast.castcontext, 'i');
  assert.equal(a.cast.castfunc, 0);
  const outer = node(a.tree, 'ARRAYCOERCEEXPR'),
    inner = node(b.tree, 'ARRAYEXPR');
  assert(
    outer.includes(':array_typeid 1015') &&
      outer.includes(':element_typeid 1043') &&
      outer.includes(':resulttype 1009') &&
      outer.includes(':elemexpr {RELABELTYPE'),
  );
  assert(
    inner.includes(':array_typeid 1009') &&
      inner.includes(':element_typeid 25'),
  );
  const constants = (t) =>
    [
      ...t.matchAll(
        /\{CONST :consttype 1043 [^}]*:constvalue (\d+ \[[^\]]*\])/g,
      ),
    ].map((m) => m[1]);
  assert.equal(constants(outer).length, 3);
  assert.deepEqual(constants(outer), constants(inner));
  const display = (t) =>
    t.replaceAll(/:relabelformat [12]/g, ':relabelformat DISPLAY_ONLY');
  assert.equal(display(a.tree.replace(outer, inner)), display(b.tree));
  const cases = new Set([
    null,
    '',
    'UNKNOWN',
    'REVIEW',
    'NULL',
    'CLOSURE',
    'DEACTIVATION',
    'EXPORT',
    'CLOSURE_REVIEW_EXTRA',
    'PRE_CLOSURE_REVIEW',
    'ＣＬＯＳＵＲＥ_REVIEW',
    'CLOSURЕ_REVIEW',
    'CLОSURE_REVIEW',
    'é'.repeat(32),
    'é'.repeat(33),
    '😀'.repeat(32),
    '😀'.repeat(33),
    'x'.repeat(31),
    'x'.repeat(32),
    'x'.repeat(33),
  ]);
  for (const value of labels) {
    cases.add(value);
    cases.add(value.toLowerCase());
    cases.add(value[0] + value.slice(1).toLowerCase());
    for (let i = 0; i < value.length; i++)
      cases.add(
        value.slice(0, i) + value[i].toLowerCase() + value.slice(i + 1),
      );
    for (const pad of [' ', '\t', '\n', '\r', '\u00a0', '\u200b', '\u3000']) {
      cases.add(pad + value);
      cases.add(value + pad);
    }
    for (let i = 1; i < 128; i++) cases.add(value + String.fromCharCode(i));
    for (const size of [32, 33])
      cases.add(value + ' '.repeat(size - value.length));
  }
  const values = [...cases],
    report = {
      structuralTreeMatchExceptBinaryArrayRelabel: true,
      cases: values.length,
      truth: { TRUE: 0, FALSE: 0, NULL: 0 },
      nullableWrites: { accepted: 0, checkRejected: 0, lengthRejected: 0 },
      notNullWrites: {
        accepted: 0,
        checkRejected: 0,
        lengthRejected: 0,
        notNullRejected: 0,
      },
      arrayEdges: 0,
      encodingRejected: 0,
      mismatches: 0,
    };
  await db.query('BEGIN');
  try {
    const rows = (
      await db.query(
        `SELECT kind,(${a.expression}) AS a,(${b.expression}) AS b FROM unnest($1::text[]) AS t(kind)`,
        [values],
      )
    ).rows;
    for (const r of rows) {
      assert.equal(r.a, r.b);
      report.truth[r.a === null ? 'NULL' : r.a ? 'TRUE' : 'FALSE']++;
      if (r.a === true) assert(labels.includes(r.kind));
    }
    assert.equal(report.truth.TRUE, 3);
    assert.equal(report.truth.NULL, 1);
    await db.query(
      `CREATE TEMP TABLE eq_kind_a(kind varchar(32),CONSTRAINT source_check ${a.definition});CREATE TEMP TABLE eq_kind_b(kind varchar(32),CONSTRAINT restored_check ${b.definition});CREATE TEMP TABLE eq_kind_nn_a(kind varchar(32) NOT NULL,CONSTRAINT source_check ${a.definition});CREATE TEMP TABLE eq_kind_nn_b(kind varchar(32) NOT NULL,CONSTRAINT restored_check ${b.definition})`,
    );
    const attempt = async (sql, params) => {
      await db.query('SAVEPOINT probe');
      let code = 'OK';
      try {
        await db.query(sql, params);
      } catch (e) {
        code = e.code;
      } finally {
        await db.query('ROLLBACK TO SAVEPOINT probe');
        await db.query('RELEASE SAVEPOINT probe');
      }
      return code;
    };
    for (const r of rows)
      for (const [left, right, key] of [
        ['eq_kind_a', 'eq_kind_b', 'nullableWrites'],
        ['eq_kind_nn_a', 'eq_kind_nn_b', 'notNullWrites'],
      ]) {
        const x = await attempt(`INSERT INTO ${left} VALUES($1)`, [r.kind]),
          y = await attempt(`INSERT INTO ${right} VALUES($1)`, [r.kind]);
        assert.equal(x, y);
        assert(['OK', '23514', '23502', '22001'].includes(x));
        report[key][
          x === 'OK'
            ? 'accepted'
            : x === '23514'
              ? 'checkRejected'
              : x === '23502'
                ? 'notNullRejected'
                : 'lengthRejected'
        ]++;
      }
    assert.equal(report.nullableWrites.accepted, 4);
    assert.equal(report.notNullWrites.accepted, 3);
    assert.equal(report.notNullWrites.notNullRejected, 1);
    const arrays = [
      ['NULL::varchar[]', 'NULL::text[]'],
      ["'{}'::varchar[]", "'{}'::text[]"],
      ['ARRAY[NULL::varchar]', 'ARRAY[NULL::text]'],
      [
        "ARRAY['CLOSURE_REVIEW'::varchar,NULL::varchar,'bad'::varchar]",
        "ARRAY['CLOSURE_REVIEW'::varchar::text,NULL::varchar::text,'bad'::varchar::text]",
      ],
      [
        "'[0:2]={CLOSURE_REVIEW,DEACTIVATION_REVIEW,EXPORT_REVIEW}'::varchar[]",
        "'[0:2]={CLOSURE_REVIEW,DEACTIVATION_REVIEW,EXPORT_REVIEW}'::text[]",
      ],
      [
        "ARRAY[ARRAY['CLOSURE_REVIEW'::varchar,NULL::varchar],ARRAY['bad'::varchar,'EXPORT_REVIEW'::varchar]]",
        "ARRAY[ARRAY['CLOSURE_REVIEW'::varchar::text,NULL::varchar::text],ARRAY['bad'::varchar::text,'EXPORT_REVIEW'::varchar::text]]",
      ],
    ];
    for (const [left, right] of arrays) {
      const rows = (
        await db.query(
          `SELECT kind,kind::text=ANY((${left})::text[]) AS a,kind::text=ANY(${right}) AS b,array_dims((${left})::text[]) AS da,array_dims(${right}) AS db FROM unnest($1::text[]) AS t(kind)`,
          [[...labels, 'bad', '', null]],
        )
      ).rows;
      for (const r of rows) {
        assert.equal(r.a, r.b);
        assert.equal(r.da, r.db);
        report.arrayEdges++;
      }
    }
    for (const table of [
      'eq_kind_a',
      'eq_kind_b',
      'eq_kind_nn_a',
      'eq_kind_nn_b',
    ]) {
      assert.equal(
        await attempt(`INSERT INTO ${table} VALUES($1)`, ['CLOSURE_REVIEW\0']),
        '22021',
      );
      report.encodingRejected++;
    }
    await db.query('ROLLBACK');
    return report;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}
