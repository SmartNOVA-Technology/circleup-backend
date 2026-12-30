import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { hashPassword } from '../customer-auth/crypto.js';
export async function bootstrapSuperAdmin(
  db: PrismaClient,
  input: Record<string, unknown>,
) {
  if (
    input.BOOTSTRAP_SUPER_ADMIN_ENABLED === 'false' ||
    input.BOOTSTRAP_SUPER_ADMIN_ENABLED === undefined
  )
    return 'disabled' as const;
  const parsed = z
    .object({
      BOOTSTRAP_SUPER_ADMIN_ENABLED: z.literal('true'),
      BOOTSTRAP_SUPER_ADMIN_EMAIL: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email()),
      BOOTSTRAP_SUPER_ADMIN_PASSWORD: z.string().min(16).max(128),
    })
    .safeParse(input);
  if (!parsed.success) throw new Error('Invalid bootstrap configuration');
  const email = parsed.data.BOOTSTRAP_SUPER_ADMIN_EMAIL,
    password = parsed.data.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
  // Hash before acquiring the provisioning lock; never overwrite an existing account.
  const passwordHash = await hashPassword(password);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(793189, 1)::text`;
    if (
      await tx.managementStaff.findFirst({
        where: { role: 'SUPER_ADMIN' },
        select: { id: true },
      })
    )
      return 'unnecessary' as const;
    if (
      await tx.managementStaff.findUnique({
        where: { emailNormalized: email },
        select: { id: true },
      })
    )
      throw new Error('Bootstrap identity requires manual review');
    const staff = await tx.managementStaff.create({
      data: {
        emailNormalized: email,
        role: 'SUPER_ADMIN',
        status: 'PENDING_SETUP',
        bootstrapAccount: true,
        mustChangePassword: true,
        credential: { create: { passwordHash } },
      },
    });
    await tx.managementAuditEvent.create({
      data: {
        action: 'STAFF_BOOTSTRAP_CREATED',
        targetType: 'ManagementStaff',
        targetId: staff.id,
        outcome: 'SUCCESS',
        safeMetadata: { method: 'environment-seed' },
      },
    });
    return 'created' as const;
  });
}
