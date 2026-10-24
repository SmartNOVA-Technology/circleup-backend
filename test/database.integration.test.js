import { it, expect } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../dist/database/database.module.js';
it.skipIf(!process.env.TEST_DATABASE_URL)(
  'connects through Prisma to real PostgreSQL (requires TEST_DATABASE_URL)',
  async () => {
    const database = new DatabaseService(
      new ConfigService({ DATABASE_URL: process.env.TEST_DATABASE_URL }),
    );
    try {
      await database.onModuleInit();
      expect(await database.$queryRaw`SELECT 1 AS result`).toEqual([
        { result: 1 },
      ]);
    } finally {
      await database.onApplicationShutdown();
    }
  },
);
