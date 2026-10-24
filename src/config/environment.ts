import { z } from 'zod';
const origin = z
  .string()
  .url()
  .refine((value) => {
    try {
      const u = new URL(value);
      return ['http:', 'https:'].includes(u.protocol) && u.origin === value;
    } catch {
      return false;
    }
  });
const schema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z
      .string()
      .url()
      .refine((v) => {
        try {
          return ['postgres:', 'postgresql:'].includes(new URL(v).protocol);
        } catch {
          return false;
        }
      }),
    CORS_ALLOWED_ORIGINS: z
      .string()
      .transform((v) => v.split(',').map((s) => s.trim()))
      .pipe(z.array(origin).min(1)),
    BOOTSTRAP_SUPER_ADMIN_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    BOOTSTRAP_SUPER_ADMIN_EMAIL: z.email().optional(),
    BOOTSTRAP_SUPER_ADMIN_PASSWORD: z.string().min(16).optional(),
  })
  .superRefine((v, ctx) => {
    if (
      v.BOOTSTRAP_SUPER_ADMIN_ENABLED &&
      (!v.BOOTSTRAP_SUPER_ADMIN_EMAIL || !v.BOOTSTRAP_SUPER_ADMIN_PASSWORD)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Bootstrap credentials required',
      });
  });
export function validateEnvironment(input: Record<string, unknown>) {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new Error(
      'Invalid environment configuration: ' +
        result.error.issues
          .map((i) => i.path.join('.') || 'bootstrap')
          .join(', '),
    );
  return result.data;
}
export type Environment = ReturnType<typeof validateEnvironment>;
