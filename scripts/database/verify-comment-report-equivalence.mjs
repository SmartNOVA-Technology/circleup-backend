import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Write probes are restricted to operation-owned disposable PostgreSQL databases.
export async function verifyCommentReportEquivalence(db, evidence) {
  await db.connect();
  const identity = (await db.query('SELECT current_database() AS name'))
    .rows[0];
  assert(/^circleup_(preflight_equiv12_|test_be002_)/.test(identity.name));
  assert(
    ['localhost', '127.0.0.1', '::1'].includes(db.connectionParameters.host),
  );
  const { original: a, restored: b } = evidence;
  const node = (tree, name) => {
    const start = tree.indexOf('{' + name + ' ');
    assert(start >= 0);
    let depth = 0;
    for (let i = start; i < tree.length; i++) {
      if (tree[i] === '{') depth++;
      if (tree[i] === '}' && --depth === 0) return tree.slice(start, i + 1);
    }
    throw Error('Invalid tree');
  };
  for (const r of [a, b]) {
    assert.equal(r.column_type, 'character varying(32)');
    assert.equal(r.not_null, true);
    assert.equal(r.convalidated, true);
    assert.equal(r.condeferrable, false);
    assert.equal(r.condeferred, false);
    assert.equal(r.attcollation, r.inputcollid);
  }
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
  assert.equal(constants(outer).length, 2);
  assert.deepEqual(constants(outer), constants(inner));
  const display = (t) =>
    t.replaceAll(/:relabelformat [12]/g, ':relabelformat DISPLAY_ONLY');
  assert.equal(display(a.tree.replace(outer, inner)), display(b.tree));
  assert.deepEqual(a.operator, b.operator);
  assert.equal(a.operator.oprname, '=');
  assert.equal(a.operator.left_type, 'text');
  assert.equal(a.operator.right_type, 'text');
  assert.equal(a.operator.function, 'texteq');
  assert(a.operator.proisstrict);
  assert.equal(a.operator.provolatile, 'i');
  assert.deepEqual(a.cast, b.cast);
  assert.equal(a.cast.castmethod, 'b');
  assert.equal(a.cast.castcontext, 'i');
  assert.deepEqual(a.collation, b.collation);
  const cases = new Set([
    null,
    '',
    'OPEN',
    'CLOSED',
    'PENDING',
    'UNKNOWN',
    'NULL',
    'ＯＰＥＮ',
    'CLOSЕD',
    'OPЕN',
    'O\u200bPEN',
    'OPEN\u00a0',
    'OPE\u0301N',
    '🔓',
    'é'.repeat(32),
    'é'.repeat(33),
    '😀'.repeat(32),
    '😀'.repeat(33),
    'x'.repeat(31),
    'x'.repeat(32),
    'x'.repeat(33),
    'OPEN' + ' '.repeat(28),
    'OPEN' + ' '.repeat(29),
  ]);
  for (const label of ['OPEN', 'CLOSED']) {
    for (let mask = 0; mask < 2 ** label.length; mask++)
      cases.add(
        [...label]
          .map((c, i) => (mask & (1 << i) ? c.toLowerCase() : c))
          .join(''),
      );
    for (const pad of [' ', '\t', '\n', '\r', '\u00a0', '\u200b', '\u3000']) {
      cases.add(pad + label);
      cases.add(label + pad);
    }
    for (let i = 1; i < 128; i++) cases.add(label + String.fromCharCode(i));
  }
  const values = [...cases],
    report = {
      structuralTreeMatchExceptBinaryArrayRelabel: true,
      statusCases: values.length,
      truth: { TRUE: 0, FALSE: 0, NULL: 0 },
      writes: { accepted: 0, checkRejected: 0, lengthRejected: 0 },
      actual: {
        validAccepted: 0,
        checkRejected: 0,
        notNullRejected: 0,
        lengthRejected: 0,
      },
      arrayEdges: 0,
      encodingRejected: 0,
      mismatches: 0,
    };
  try {
    await db.query('BEGIN');
    const q = await db.query(
      `SELECT status,(${a.expression}) AS original,(${b.expression}) AS restored FROM unnest($1::text[]) AS t(status)`,
      [values],
    );
    for (const r of q.rows) {
      assert.equal(r.original, r.restored);
      report.truth[
        r.original === null ? 'NULL' : r.original ? 'TRUE' : 'FALSE'
      ]++;
      if (r.original === true) assert(['OPEN', 'CLOSED'].includes(r.status));
    }
    assert.equal(report.truth.TRUE, 2);
    assert.equal(report.truth.NULL, 1);
    await db.query(
      `CREATE TEMP TABLE equivalence_original(status varchar(32),CONSTRAINT original_check ${a.definition})`,
    );
    await db.query(
      `CREATE TEMP TABLE equivalence_restored(status varchar(32),CONSTRAINT restored_check ${b.definition})`,
    );
    const attempt = async (sql, params) => {
      await db.query('SAVEPOINT probe');
      let outcome;
      try {
        await db.query(sql, params);
        outcome = { code: 'OK' };
      } catch (e) {
        outcome = { code: e.code, constraint: e.constraint };
      } finally {
        await db.query('ROLLBACK TO SAVEPOINT probe');
        await db.query('RELEASE SAVEPOINT probe');
      }
      return outcome;
    };
    for (const r of q.rows) {
      const x = await attempt('INSERT INTO equivalence_original VALUES($1)', [
          r.status,
        ]),
        y = await attempt('INSERT INTO equivalence_restored VALUES($1)', [
          r.status,
        ]);
      assert.equal(x.code, y.code);
      assert(['OK', '23514', '22001'].includes(x.code));
      report.writes[
        x.code === 'OK'
          ? 'accepted'
          : x.code === '23514'
            ? 'checkRejected'
            : 'lengthRejected'
      ]++;
      if (r.original !== true) {
        const z = await attempt(
          'INSERT INTO public."TaskCommentReport" (id,"commentId","workspaceId","reporterUserId","reportedVersion",reason,status) VALUES($1,$2,$3,$4,1,\'equivalence probe\',$5)',
          [randomUUID(), randomUUID(), randomUUID(), randomUUID(), r.status],
        );
        assert(['23514', '23502', '22001'].includes(z.code));
        if (z.code === '23514')
          assert.equal(z.constraint, 'cu013_comment_report_status');
        report.actual[
          z.code === '23514'
            ? 'checkRejected'
            : z.code === '23502'
              ? 'notNullRejected'
              : 'lengthRejected'
        ]++;
      }
    }
    // Real valid rows and all FKs/guards, rolled back with the entire probe transaction.
    const u = randomUUID(),
      w = randomUUID(),
      p = randomUUID(),
      t = randomUUID(),
      comment = randomUUID(),
      reporter = randomUUID();
    for (const id of [u, reporter])
      await db.query(
        'INSERT INTO "User" (id,"emailNormalized","passwordHash",status,"emailVerifiedAt","updatedAt") VALUES($1,$2,\'synthetic\',\'ACTIVE\',clock_timestamp(),clock_timestamp())',
        [id, id + '@example.invalid'],
      );
    await db.query(
      'INSERT INTO "Workspace" (id,kind,name,"createdById","ownerUserId","updatedAt") VALUES($1,\'GROUP\',\'equivalence probe\',$2,$2,clock_timestamp())',
      [w, u],
    );
    for (const [id, role] of [
      [u, 'OWNER'],
      [reporter, 'MEMBER'],
    ])
      await db.query(
        'INSERT INTO "WorkspaceMember" (id,"workspaceId","userId",role,"updatedAt") VALUES($1,$2,$3,$4,clock_timestamp())',
        [randomUUID(), w, id, role],
      );
    await db.query(
      'INSERT INTO "Plan" (id,"workspaceId","createdById",title,"updatedAt") VALUES($1,$2,$3,\'probe\',clock_timestamp())',
      [p, w, u],
    );
    await db.query(
      'INSERT INTO "Task" (id,"workspaceId","planId","createdById",title,"updatedAt") VALUES($1,$2,$3,$4,\'probe\',clock_timestamp())',
      [t, w, p, u],
    );
    await db.query(
      'INSERT INTO "TaskComment" (id,"taskId","workspaceId","authorUserId",body,"createdAt","updatedAt") VALUES($1,$2,$3,$4,\'probe\',date_trunc(\'milliseconds\',clock_timestamp()),clock_timestamp())',
      [comment, t, w, u],
    );
    for (const status of ['OPEN', 'CLOSED']) {
      await db.query(
        'INSERT INTO "TaskCommentReport" (id,"commentId","workspaceId","reporterUserId","reportedVersion",reason,status) VALUES($1,$2,$3,$4,1,\'probe\',$5)',
        [randomUUID(), comment, w, reporter, status],
      );
      report.actual.validAccepted++;
    }
    await db.query('SET CONSTRAINTS ALL IMMEDIATE');
    const arrays = [
      ['NULL::varchar[]', 'NULL::text[]'],
      ["'{}'::varchar[]", "'{}'::text[]"],
      ['ARRAY[NULL::varchar]', 'ARRAY[NULL::text]'],
      [
        "ARRAY['OPEN'::varchar,NULL::varchar,'bad'::varchar]",
        "ARRAY['OPEN'::varchar::text,NULL::varchar::text,'bad'::varchar::text]",
      ],
      ["'[0:1]={OPEN,CLOSED}'::varchar[]", "'[0:1]={OPEN,CLOSED}'::text[]"],
      [
        "ARRAY[ARRAY['OPEN'::varchar,NULL::varchar],ARRAY['bad'::varchar,'CLOSED'::varchar]]",
        "ARRAY[ARRAY['OPEN'::varchar::text,NULL::varchar::text],ARRAY['bad'::varchar::text,'CLOSED'::varchar::text]]",
      ],
    ];
    for (const [left, right] of arrays) {
      const r = await db.query(
        `SELECT status,status::text=ANY((${left})::text[]) AS a,status::text=ANY(${right}) AS b,array_dims((${left})::text[]) AS da,array_dims(${right}) AS db FROM unnest($1::text[]) AS t(status)`,
        [['OPEN', 'CLOSED', 'bad', '', null]],
      );
      for (const v of r.rows) {
        assert.equal(v.a, v.b);
        assert.equal(v.da, v.db);
        report.arrayEdges++;
      }
    }
    for (const sql of [
      'INSERT INTO equivalence_original VALUES($1)',
      'INSERT INTO equivalence_restored VALUES($1)',
    ]) {
      assert.equal((await attempt(sql, ['OPEN\0'])).code, '22021');
      report.encodingRejected++;
    }
    await db.query('ROLLBACK');
    return report;
  } catch (e) {
    await db.query('ROLLBACK');
    throw e;
  } finally {
    await db.end();
  }
}
