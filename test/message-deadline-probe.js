import { Client } from 'pg';

// Isolate the real deadline trigger functions on row clones in pg_temp.
// No production table, timestamp, trigger or database clock is modified.
export async function deadlineProbe(url, messageId, ageMs) {
  const u = new URL(url);
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) ||
    !u.pathname.startsWith('/circleup_test_be002_')
  )
    throw new Error('Disposable local database required');
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    await c.query('BEGIN');
    const original = (
      await c.query('SELECT "createdAt" FROM "ChatMessage" WHERE id=$1', [
        messageId,
      ])
    ).rows[0];
    await c.query(
      'CREATE TEMP TABLE deadline_probe (LIKE public."ChatMessage" INCLUDING DEFAULTS INCLUDING CONSTRAINTS) ON COMMIT DROP',
    );
    await c.query(
      `INSERT INTO deadline_probe SELECT (jsonb_populate_record(NULL::public."ChatMessage",to_jsonb(m)||jsonb_build_object('createdAt',date_trunc('milliseconds',clock_timestamp())-($2*interval '1 millisecond')))).* FROM public."ChatMessage" m WHERE id=$1`,
      [messageId, ageMs],
    );
    await c.query(
      'CREATE TRIGGER workspace_deadline BEFORE UPDATE ON deadline_probe FOR EACH ROW EXECUTE FUNCTION public.chat_edit_deadline()',
    );
    await c.query(
      'CREATE TRIGGER dm_deadline BEFORE UPDATE ON deadline_probe FOR EACH ROW EXECUTE FUNCTION public.dm_message_guard_v35()',
    );
    let outcome;
    await c.query('SAVEPOINT probe');
    try {
      await c.query(
        "UPDATE deadline_probe SET text='independent deadline probe',version=version+1",
      );
      outcome = { code: 'OK' };
    } catch (error) {
      outcome = { code: error.code, message: error.message };
      await c.query('ROLLBACK TO SAVEPOINT probe');
    }
    const after = (
      await c.query('SELECT "createdAt" FROM "ChatMessage" WHERE id=$1', [
        messageId,
      ])
    ).rows[0];
    if (original.createdAt.getTime() !== after.createdAt.getTime())
      throw new Error('Real message timestamp changed');
    const disabled = await c.query(
      `SELECT tgname FROM pg_trigger WHERE tgrelid='public."ChatMessage"'::regclass AND tgenabled<>'O'`,
    );
    if (disabled.rowCount)
      throw new Error('Unexpected disabled or altered trigger');
    await c.query('ROLLBACK');
    return outcome;
  } finally {
    await c.end();
  }
}
