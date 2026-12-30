import 'reflect-metadata';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { Client } from 'pg';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';
import { MessagePolicyClock } from '../dist/modules/chat/policy-clock.js';
const url = process.env.TEST_DATABASE_URL;
const suite =
  url && new URL(url).pathname.startsWith('/circleup_test_be002_')
    ? describe
    : describe.skip;
suite('CU-BE-013B timestamp default and eleven-to-twelve upgrade', () => {
  let c, db, legacy, taskId;
  const insertSql = `INSERT INTO "TaskComment" (id,"taskId","workspaceId","authorUserId",body,"updatedAt") VALUES ($1,$2,$3,$4,'native precision probe',CURRENT_TIMESTAMP) RETURNING "createdAt"`;
  const args = () => [
    randomUUID(),
    taskId,
    legacy.workspaceId,
    legacy.authorUserId,
  ];
  beforeAll(async () => {
    c = new Client({ connectionString: url });
    await c.connect();
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
    legacy = (
      await c.query('SELECT * FROM "TaskComment" WHERE id=$1', [
        process.env.LEGACY_TASK_COMMENT_ID,
      ])
    ).rows[0];
    expect(legacy).toBeTruthy();
    const plan = await db.plan.create({
      data: {
        workspaceId: legacy.workspaceId,
        createdById: legacy.authorUserId,
        title: 'Active timestamp fixture',
      },
    });
    taskId = (
      await db.task.create({
        data: {
          workspaceId: legacy.workspaceId,
          planId: plan.id,
          createdById: legacy.authorUserId,
          title: 'Active timestamp task',
        },
      })
    ).id;
  });
  afterAll(async () => {
    await db?.$disconnect();
    await c?.end();
  });
  it('keeps precision 3, the reviewed native default and enabled original guards', async () => {
    const r = (
      await c.query(
        `SELECT format_type(a.atttypid,a.atttypmod) AS type,pg_get_expr(d.adbin,d.adrelid) AS expression FROM pg_attribute a JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid='"TaskComment"'::regclass AND a.attname='createdAt'`,
      )
    ).rows[0];
    expect(r).toEqual({
      type: 'timestamp(3) with time zone',
      expression: "date_trunc('milliseconds'::text, CURRENT_TIMESTAMP)",
    });
    expect(
      (
        await c.query(
          `SELECT count(*)::int AS n FROM pg_trigger WHERE tgrelid IN ('"TaskComment"'::regclass,'"ChatMessage"'::regclass) AND tgenabled<>'O'`,
        )
      ).rows[0].n,
    ).toBe(0);
    const instant = new Date(123456789);
    expect(new MessagePolicyClock().now(instant)).toBe(instant);
  });
  it('accepts 300 actual native-default writes without a future timestamp', async () => {
    for (let i = 0; i < 300; i++) await c.query(insertSql, args());
    expect(
      (
        await c.query(
          'SELECT count(*)::int AS n FROM "TaskComment" WHERE "createdAt">clock_timestamp()',
        )
      ).rows[0].n,
    ).toBe(0);
  });
  it('retains transaction anchoring across repeated native and Prisma statements', async () => {
    await c.query('BEGIN');
    try {
      const reference = (
        await c.query(
          "SELECT date_trunc('milliseconds',CURRENT_TIMESTAMP) AS now",
        )
      ).rows[0].now;
      const a = (await c.query(insertSql, args())).rows[0].createdAt;
      await c.query('SELECT pg_sleep(0.025)');
      const b = (await c.query(insertSql, args())).rows[0].createdAt;
      expect(a.getTime()).toBe(reference.getTime());
      expect(b.getTime()).toBe(reference.getTime());
    } finally {
      await c.query('ROLLBACK');
    }
    await db.$transaction(async (tx) => {
      const [reference] =
        await tx.$queryRaw`SELECT date_trunc('milliseconds',CURRENT_TIMESTAMP) AS now`;
      const data = {
        taskId,
        workspaceId: legacy.workspaceId,
        authorUserId: legacy.authorUserId,
        body: 'Prisma native default',
      };
      const a = await tx.taskComment.create({ data });
      await tx.$queryRaw`SELECT pg_sleep(0.025)::text`;
      const b = await tx.taskComment.create({ data });
      expect(a.createdAt.getTime()).toBe(reference.now.getTime());
      expect(b.createdAt.getTime()).toBe(reference.now.getTime());
    });
  });
  it('still rejects genuinely future comments through the actual insert guard', async () => {
    await expect(
      c.query(
        `INSERT INTO "TaskComment" (id,"taskId","workspaceId","authorUserId",body,"updatedAt","createdAt") VALUES ($1,$2,$3,$4,'future rejected',CURRENT_TIMESTAMP,clock_timestamp()+interval '1 second')`,
        args(),
      ),
    ).rejects.toMatchObject({
      code: '23514',
      message: 'invalid initial discussion state',
    });
  });
  it('preserves historical comment time and checksum-matched migrations one through eleven', async () => {
    const current = (
      await c.query('SELECT * FROM "TaskComment" WHERE id=$1', [legacy.id])
    ).rows[0];
    expect(current).toEqual(legacy);
    expect(current.createdAt.toISOString()).toBe('2026-09-01T00:00:00.000Z');
    const rows = (
      await c.query(
        'SELECT migration_name,checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name',
      )
    ).rows;
    expect(rows).toHaveLength(15);
    for (const r of rows)
      expect(r.checksum).toBe(
        createHash('sha256')
          .update(
            readFileSync(
              'prisma/migrations/' + r.migration_name + '/migration.sql',
            ),
          )
          .digest('hex'),
      );
  });
  it('floors every microsecond position without nearest-millisecond future rounding', async () => {
    const r = (
      await c.query(
        `WITH v AS (SELECT timestamptz '2026-01-01 00:00:00+00'+i*interval '1 microsecond' AS t FROM generate_series(0,9999) i) SELECT count(*) FILTER (WHERE date_trunc('milliseconds',t)>t)::int AS floor_future,count(*) FILTER(WHERE t::timestamptz(3)>t)::int AS rounded_future FROM v`,
      )
    ).rows[0];
    expect(r.floor_future).toBe(0);
    expect(r.rounded_future).toBe(5000);
  });
});
