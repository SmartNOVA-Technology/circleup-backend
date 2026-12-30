/** Reference implementation for circleup-backend/prisma/seed-super-admin.ts.
 * Requires @prisma/client, argon2, Prisma migrations and controlled secret injection.
 * Execute only as a deliberate one-off bootstrap operation, not on every application startup.
 */
import { PrismaClient, ManagementRole, ManagementStaffStatus } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  if (process.env.BOOTSTRAP_SUPER_ADMIN_ENABLED !== 'true') {
    throw new Error('Bootstrap disabled');
  }
  const email = process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid bootstrap email');
  if (!password || password.length < 16) throw new Error('Bootstrap password missing or too short');

  // Ensure the bootstrap operation is run exclusively (deployment lock/one-off job).
  // If already initialized, never reset credentials, role, or MFA using this script.
  const existingSuperAdmin = await prisma.managementStaff.findFirst({
    where: { role: ManagementRole.SUPER_ADMIN, bootstrapAccount: true },
    select: { id: true },
  });
  if (existingSuperAdmin) return;
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  try {
    await prisma.$transaction(async tx => {
      // pg advisory lock serializes concurrent bootstrap attempts on PostgreSQL.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(793189, 1)`;
      const found = await tx.managementStaff.findFirst({
        where: { role: ManagementRole.SUPER_ADMIN, bootstrapAccount: true },
        select: { id: true },
      });
      if (found) return;
      const emailTaken = await tx.managementStaff.findUnique({ where: { emailNormalized: email } });
      if (emailTaken) throw new Error('Bootstrap identity already exists; manual review required');
      const staff = await tx.managementStaff.create({
        data: {
          emailNormalized: email!, role: ManagementRole.SUPER_ADMIN,
          status: ManagementStaffStatus.PENDING_SETUP,
          bootstrapAccount: true, mustChangePassword: true,
          credential: { create: { passwordHash: hash } },
        },
      });
      await tx.managementAuditEvent.create({
        data: { action: 'STAFF_BOOTSTRAP_CREATED', targetType: 'ManagementStaff',
          targetId: staff.id, outcome: 'SUCCESS', safeMetadata: { method: 'environment-seed' } },
      });
    });
  } finally {
    // Caller/secret manager must remove the secret from its environment after the job.
  }
}

main().catch(error => {
  // Avoid logging environment values, password, or entire request objects.
  process.stderr.write(`Bootstrap failed: ${error instanceof Error ? error.message : 'unknown error'}\n`);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
