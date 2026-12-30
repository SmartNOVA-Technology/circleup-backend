import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';
import { bootstrapSuperAdmin } from '../src/modules/management-auth/bootstrap.js';
let db: PrismaClient | undefined;
try {
  if (
    process.env.BOOTSTRAP_SUPER_ADMIN_ENABLED === undefined ||
    process.env.BOOTSTRAP_SUPER_ADMIN_ENABLED === 'false'
  )
    console.log('SUPER_ADMIN bootstrap disabled');
  else {
    const url = process.env.DATABASE_URL;
    if (!url || !['postgresql:', 'postgres:'].includes(new URL(url).protocol))
      throw new Error();
    db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: url }),
      log: [],
      errorFormat: 'minimal',
    });
    const result = await bootstrapSuperAdmin(db, process.env);
    console.log(
      result === 'created'
        ? 'SUPER_ADMIN provisioned; email verification, password rotation and MFA required'
        : 'SUPER_ADMIN already exists; bootstrap unnecessary',
    );
  }
} catch {
  console.error(
    'SUPER_ADMIN bootstrap failed; check configuration and database readiness',
  );
  process.exitCode = 1;
} finally {
  await db?.$disconnect();
}
