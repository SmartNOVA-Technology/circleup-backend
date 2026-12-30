import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
export async function verifyFileAllowlistEquivalence(db, evidence) {
  await db.connect();
  const identity = (
    await db.query(
      'SELECT current_database() AS db,inet_server_addr()::text AS host',
    )
  ).rows[0];
  assert(
    /^circleup_(preflight_equiv11_|test_be002_)/.test(identity.db),
    'Verification writes require an owned disposable database name',
  );
  assert(
    ['localhost', '127.0.0.1', '::1'].includes(db.connectionParameters.host),
    'Verification requires loopback PostgreSQL',
  );
  const a = evidence.original.constraints[0],
    b = evidence.restored.constraints[0];
  function node(tree, name) {
    const start = tree.indexOf('{' + name + ' ');
    assert(start >= 0);
    let depth = 0;
    for (let end = start; end < tree.length; end++) {
      if (tree[end] === '{') depth++;
      if (tree[end] === '}' && --depth === 0) return tree.slice(start, end + 1);
    }
    throw Error('Unbalanced expression tree');
  }
  const outer = node(a.tree, 'ARRAYCOERCEEXPR'),
    inner = node(b.tree, 'ARRAYEXPR');
  assert(
    outer.includes(':array_typeid 1015') &&
      outer.includes(':element_typeid 1043') &&
      outer.includes(':resulttype 1009') &&
      outer.includes(':elemexpr {RELABELTYPE') &&
      outer.includes(':multidims false'),
  );
  assert(
    inner.includes(':array_typeid 1009') &&
      inner.includes(':element_typeid 25') &&
      inner.includes(':multidims false'),
  );
  const constants = (t) =>
    [
      ...t.matchAll(
        /\{CONST :consttype 1043 [^}]*:constvalue (\d+ \[[^\]]*\])/g,
      ),
    ].map((m) => m[1]);
  assert.deepEqual(constants(outer), constants(inner));
  assert.equal(constants(outer).length, 2);
  const norm = (t) =>
    t.replaceAll(/:relabelformat [12]/g, ':relabelformat DISPLAY_ONLY');
  assert.equal(norm(a.tree.replace(outer, inner)), norm(b.tree));
  assert.deepEqual(evidence.original.casts, [
    {
      source: 'character varying',
      target: 'text',
      castcontext: 'i',
      castmethod: 'b',
    },
  ]);
  assert(
    evidence.original.operator[0].proisstrict &&
      evidence.original.operator[0].function === 'texteq',
  );
  const pairs = [
    ['jpg', 'image/jpeg'],
    ['jpeg', 'image/jpeg'],
    ['png', 'image/png'],
    ['webp', 'image/webp'],
    ['pdf', 'application/pdf'],
    [
      'docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    [
      'xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    ['txt', 'text/plain'],
  ];
  const extensions = [
    ...new Set([
      ...pairs.map((p) => p[0]),
      ...pairs.map((p) => p[0].toUpperCase()),
      ...pairs.map((p) => p[0][0].toUpperCase() + p[0].slice(1)),
      '',
      'exe',
      'gif',
      'svg',
      'jpg ',
      ' jpg',
      'jpg\t',
      'jpeg\n',
      'abcdefgh',
      'abcdefghi',
      'é'.repeat(8),
      'é'.repeat(9),
      '💾'.repeat(8),
      '💾'.repeat(9),
      'ｊｐｇ',
      'jрg',
      'j\u200bpg',
      'jpg\u00a0',
      'jpe\u0301g',
      '{jpg}',
      'jpg,jpeg',
      'NULL',
      null,
    ]),
  ];
  const mimes = [
    ...new Set([
      ...pairs.map((p) => p[1]),
      ...pairs.map((p) => p[1].toUpperCase()),
      ...pairs.map((p) => p[1][0].toUpperCase() + p[1].slice(1)),
      '',
      'application/octet-stream',
      'image/jpg',
      'image/jpeg; charset=utf-8',
      'image/jpeg ',
      ' image/jpeg',
      'image/jpeg\t',
      'image/ｊｐｅｇ',
      'image/jpеg',
      'image/\u200bjpeg',
      'text/plain\u00a0',
      'x'.repeat(119),
      'x'.repeat(120),
      'x'.repeat(121),
      'é'.repeat(120),
      'é'.repeat(121),
      '💾'.repeat(120),
      '💾'.repeat(121),
      'NULL',
      null,
    ]),
  ];
  const cases = extensions.flatMap((extension) =>
    mimes.map((claimedMime) => ({ extension, claimedMime })),
  );
  let result;
  const report = {
    structuralTreeMatchesOutsideProvenBinaryArrayRelabel: true,
    approvedPairs: pairs,
    extensionValues: extensions.length,
    mimeValues: mimes.length,
    matrix: cases.length,
  };
  try {
    await db.query('BEGIN');
    const q = await db.query(
      `SELECT extension,"claimedMime",(${a.expression}) AS original,(${b.expression}) AS restored,(${a.expression}) IS NOT FALSE AS check_accepts FROM jsonb_to_recordset($1::jsonb) AS input(extension text,"claimedMime" text)`,
      [JSON.stringify(cases)],
    );
    assert.equal(q.rows.length, cases.length);
    for (const r of q.rows)
      assert.equal(
        r.original,
        r.restored,
        'Three-valued expression discrepancy',
      );
    report.truthCounts = {
      TRUE: q.rows.filter((r) => r.original === true).length,
      FALSE: q.rows.filter((r) => r.original === false).length,
      NULL: q.rows.filter((r) => r.original === null).length,
    };
    assert.equal(report.truthCounts.TRUE, 8);
    report.expressionMismatches = 0;
    for (const [e, m, v] of [
      [null, 'application/octet-stream', false],
      ['exe', null, false],
      [null, 'image/jpeg', null],
      ['jpg', null, null],
      [null, null, null],
    ])
      assert.equal(
        q.rows.find((r) => r.extension === e && r.claimedMime === m).original,
        v,
      );
    await db.query(
      `CREATE TEMP TABLE equivalence_original(extension varchar(8),"claimedMime" varchar(120),CONSTRAINT original_check ${a.definition})`,
    );
    await db.query(
      `CREATE TEMP TABLE equivalence_restored(extension varchar(8),"claimedMime" varchar(120),CONSTRAINT restored_check ${b.definition})`,
    );
    const outcomes = { accepted: 0, checkRejected: 0, lengthRejected: 0 };
    let actualRejects = 0,
      actualNullRejects = 0;
    for (const r of q.rows) {
      const codes = [];
      for (const table of ['equivalence_original', 'equivalence_restored']) {
        await db.query('SAVEPOINT probe');
        try {
          await db.query(
            `INSERT INTO ${table}(extension,"claimedMime") VALUES($1,$2)`,
            [r.extension, r.claimedMime],
          );
          codes.push('OK');
        } catch (e) {
          assert(['23514', '22001'].includes(e.code));
          codes.push(e.code);
        } finally {
          await db.query('ROLLBACK TO SAVEPOINT probe');
          await db.query('RELEASE SAVEPOINT probe');
        }
      }
      assert.equal(codes[0], codes[1], 'Write discrepancy');
      if (codes[0] === 'OK') {
        outcomes.accepted++;
        assert(r.original !== false);
      } else if (codes[0] === '23514') outcomes.checkRejected++;
      else outcomes.lengthRejected++;
      // Exercise the unchanged restored StoredFile CHECK itself. BEFORE triggers remain active;
      // each invalid INSERT rolls back to its savepoint before any FK or quota state persists.
      if (
        (r.original === false && codes[0] === '23514') ||
        (codes[0] !== '22001' &&
          (r.extension === null || r.claimedMime === null))
      ) {
        await db.query('SAVEPOINT actual_probe');
        try {
          await db.query(
            `INSERT INTO "StoredFile" (id,"ownerUserId",context,"workspaceId","roomId","clientUploadId","originalName","claimedMime",extension,"reservedBytes","chargedBytes","expectedSha256","storageKey") VALUES($1,$2,'WORKSPACE_CHAT',$3,$4,$5,'equivalence-probe',$6,$7,1,1,$8,$9)`,
            [
              randomUUID(),
              randomUUID(),
              randomUUID(),
              randomUUID(),
              randomUUID(),
              r.claimedMime,
              r.extension,
              'a'.repeat(64),
              'equivalence/' + randomUUID(),
            ],
          );
          throw Error('Invalid StoredFile insert accepted');
        } catch (e) {
          if (r.extension === null || r.claimedMime === null) {
            assert.equal(e.code, '23502');
            actualNullRejects++;
          } else {
            assert.equal(e.code, '23514');
            assert.equal(e.constraint, 'file_type_allowlist');
            actualRejects++;
          }
        } finally {
          await db.query('ROLLBACK TO SAVEPOINT actual_probe');
          await db.query('RELEASE SAVEPOINT actual_probe');
        }
      }
    }
    report.mirrorWriteOutcomes = outcomes;
    report.actualRestoredCheckRejections = actualRejects;
    report.actualRestoredNotNullRejections = actualNullRejects;
    const arrayPairs = [
      ['ARRAY[]::varchar[]::text[]', 'ARRAY[]::text[]'],
      ['NULL::varchar[]::text[]', 'NULL::text[]'],
      ['ARRAY[NULL::varchar]::text[]', 'ARRAY[NULL::varchar::text]'],
      [
        "ARRAY['jpg'::varchar,NULL::varchar]::text[]",
        "ARRAY['jpg'::varchar::text,NULL::varchar::text]",
      ],
      [
        "ARRAY['jpg'::varchar,'jpeg'::varchar]::text[]",
        "ARRAY['jpg'::varchar::text,'jpeg'::varchar::text]",
      ],
      [
        "ARRAY[ARRAY['jpg'::varchar,NULL::varchar],ARRAY['jpeg'::varchar,'x'::varchar]]::text[]",
        "ARRAY[ARRAY['jpg'::varchar::text,NULL::varchar::text],ARRAY['jpeg'::varchar::text,'x'::varchar::text]]",
      ],
      ["'[0:1]={jpg,NULL}'::varchar[]::text[]", "'[0:1]={jpg,NULL}'::text[]"],
      ["'[3:4]={jpg,jpeg}'::varchar[]::text[]", "'[3:4]={jpg,jpeg}'::text[]"],
      [
        "ARRAY['jpg '::varchar,'ｊｐｇ'::varchar,'NULL'::varchar]::text[]",
        "ARRAY['jpg '::varchar::text,'ｊｐｇ'::varchar::text,'NULL'::varchar::text]",
      ],
    ];
    let arrays = 0;
    for (const [x, y] of arrayPairs) {
      const r = await db.query(
        `SELECT v, v=ANY(${x}) AS a,v=ANY(${y}) AS b,(${x}) IS NOT DISTINCT FROM (${y}) AS same_array,array_dims(${x}) IS NOT DISTINCT FROM array_dims(${y}) AS same_dimensions FROM unnest($1::text[]) AS t(v)`,
        [[null, '', 'jpg', 'jpeg', 'x', 'JPG', 'jpg ', 'NULL', 'ｊｐｇ']],
      );
      for (const row of r.rows) {
        assert.equal(row.a, row.b);
        assert(row.same_array && row.same_dimensions);
        arrays++;
      }
    }
    report.arrayEdgeComparisons = arrays;
    for (const table of ['equivalence_original', 'equivalence_restored']) {
      await db.query('SAVEPOINT nul_probe');
      try {
        await db.query(`INSERT INTO ${table} VALUES($1,$2)`, [
          'jpg\u0000',
          'image/jpeg',
        ]);
        throw Error('NUL accepted');
      } catch (e) {
        assert.equal(e.code, '22021');
      } finally {
        await db.query('ROLLBACK TO SAVEPOINT nul_probe');
        await db.query('RELEASE SAVEPOINT nul_probe');
      }
    }
    report.nulEncodingRejections = 2;
    const plan = await db.query(
      `EXPLAIN (VERBOSE,FORMAT JSON) SELECT (${a.expression}) AS a,(${b.expression}) AS b FROM (VALUES('jpg'::varchar(8),'image/jpeg'::varchar(120))) AS input(extension,"claimedMime")`,
    );
    report.optimizerEvidence = plan.rows;
    await db.query('ROLLBACK');
    const after = (
      await db.query(
        `SELECT pg_get_constraintdef(oid,true) AS definition FROM pg_constraint WHERE conrelid='"StoredFile"'::regclass AND conname='file_type_allowlist'`,
      )
    ).rows[0];
    assert.equal(after.definition, b.definition);
    assert.equal(
      (await db.query('SELECT count(*)::int AS n FROM "StoredFile"')).rows[0].n,
      0,
    );
    report.allProbeWritesRolledBack = true;
    report.actualConstraintUnchanged = true;
    result = report;
  } catch (e) {
    try {
      await db.query('ROLLBACK');
    } catch {}
    throw e;
  } finally {
    await db.end();
  }
  return result;
}
