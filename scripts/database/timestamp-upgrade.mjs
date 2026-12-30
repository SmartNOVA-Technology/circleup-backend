import { Client } from 'pg';
import { isDeepStrictEqual } from 'node:util';

export async function timestampSnapshot(env) {
  const u = new URL(env.TEST_DATABASE_URL);
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) ||
    !u.pathname.startsWith('/circleup_test_be002_')
  )
    throw new Error('Disposable timestamp rehearsal database required');
  const c = new Client({ connectionString: u.toString() });
  await c.connect();
  try {
    await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const tables = (
      await c.query(
        `SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename<>'_prisma_migrations' ORDER BY tablename`,
      )
    ).rows;
    const data = [];
    for (const { tablename } of tables) {
      const table = '"' + tablename.replaceAll('"', '""') + '"';
      data.push({
        table: tablename,
        rows: (
          await c.query(
            `SELECT md5(to_jsonb(t)::text) AS fingerprint FROM public.${table} t ORDER BY 1`,
          )
        ).rows,
      });
    }
    const history = (
      await c.query(
        'SELECT * FROM "_prisma_migrations" ORDER BY migration_name',
      )
    ).rows;
    const functions = (
      await c.query(
        `SELECT p.proname,pg_get_function_identity_arguments(p.oid) AS args,pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' ORDER BY 1,2`,
      )
    ).rows;
    const triggers = (
      await c.query(
        `SELECT c.relname,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) AS definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' ORDER BY 1,2`,
      )
    ).rows;
    const constraints = (
      await c.query(
        `SELECT c.relname,co.conname,co.convalidated,co.condeferrable,co.condeferred,pg_get_constraintdef(co.oid) AS definition FROM pg_constraint co JOIN pg_class c ON c.oid=co.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' ORDER BY 1,2`,
      )
    ).rows;
    const indexes = (
      await c.query(
        `SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY 1,2`,
      )
    ).rows;
    const columns = (
      await c.query(
        `SELECT c.relname,a.attname,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull,a.attidentity,a.attgenerated,a.attcollation::regcollation::text AS collation,pg_get_expr(d.adbin,d.adrelid) AS default_expression FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum`,
      )
    ).rows;
    await c.query('COMMIT');
    return {
      data,
      history,
      functions,
      triggers,
      constraints,
      indexes,
      columns,
    };
  } finally {
    await c.end();
  }
}
export function verifyTimestampUpgrade(before, after) {
  const check = (condition, message) => {
    if (!condition) throw new Error('Timestamp upgrade: ' + message);
  };
  check(
    before.history.length === 11 && after.history.length === 12,
    'unexpected migration counts',
  );
  for (const section of [
    'data',
    'functions',
    'triggers',
    'constraints',
    'indexes',
  ])
    check(
      isDeepStrictEqual(before[section], after[section]),
      section + ' changed',
    );
  check(
    isDeepStrictEqual(before.history, after.history.slice(0, 11)),
    'historical migration records changed',
  );
  check(
    after.history[11].migration_name ===
      '20261026000100_comment_timestamp_default' &&
      after.history[11].finished_at &&
      !after.history[11].rolled_back_at,
    'twelfth migration incomplete',
  );
  console.log(
    'Timestamp upgrade verified: all existing rows, eleven migration records, functions, triggers, constraints and indexes preserved.',
  );
}
