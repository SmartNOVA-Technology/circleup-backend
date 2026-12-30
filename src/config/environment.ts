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
const optionalCredential = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (value) => (value === '' ? undefined : value),
    schema.optional(),
  );
const schema = z
  .object({
    LIFECYCLE_COMPATIBILITY_READS_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    PRIVACY_REVIEW_SYNTHETIC_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    DM_REQUESTS_PER_HOUR: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z.coerce
        .number()
        .refine((v) => v === 10, 'CU-DM-009 requires ten requests/hour')
        .default(10),
    ),
    FILE_STORAGE_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    FILE_STORAGE_APPROVED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    FILE_SCANNER_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    FILE_SCANNER_APPROVED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    FILE_S3_ENDPOINT: optionalCredential(
      z.url().refine((v) => {
        const u = new URL(v);
        return (
          u.protocol === 'https:' &&
          !u.username &&
          !u.password &&
          !u.search &&
          !u.hash
        );
      }),
    ),
    FILE_S3_REGION: optionalCredential(z.string().regex(/^[a-z0-9-]{1,80}$/)),
    FILE_S3_BUCKET: optionalCredential(
      z.string().regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/),
    ),
    FILE_S3_ACCESS_KEY_ID: optionalCredential(z.string().min(8)),
    FILE_S3_SECRET_ACCESS_KEY: optionalCredential(z.string().min(16)),
    FILE_SCANNER_HOST: optionalCredential(
      z.string().regex(/^[A-Za-z0-9.-]{1,253}$/),
    ),
    FILE_SCANNER_PORT: optionalCredential(
      z.coerce.number().int().min(1).max(65535),
    ),
    FILE_SCANNER_CA_PEM: optionalCredential(z.string().min(1)),
    FILE_INTENTS_PER_MINUTE: optionalCredential(
      z.coerce.number().int().min(1).max(1000),
    ),
    FILE_DOWNLOADS_PER_MINUTE: optionalCredential(
      z.coerce.number().int().min(1).max(1000),
    ),
    FILE_DOWNLOAD_TIMEOUT_MS: optionalCredential(
      z.coerce.number().int().min(100).max(600000),
    ),
    FILE_UPLOAD_TIMEOUT_MS: optionalCredential(
      z.coerce.number().int().min(100).max(600000),
    ),
    FILE_UPLOAD_INTENT_TTL_SECONDS: optionalCredential(
      z.coerce.number().int().min(1).max(604800),
    ),
    FILE_SCAN_MAX_ATTEMPTS: optionalCredential(
      z.coerce.number().int().min(1).max(100),
    ),
    FILE_SCAN_TIMEOUT_MS: optionalCredential(
      z.coerce.number().int().min(100).max(600000),
    ),
    FILE_SCAN_LEASE_MS: optionalCredential(
      z.coerce.number().int().min(100).max(900000),
    ),
    FILE_SCAN_RETRY_SECONDS: optionalCredential(
      z.coerce.number().int().min(1).max(86400),
    ),
    TASK_FILE_LIMIT: optionalCredential(
      z.coerce.number().int().min(1).max(1000),
    ),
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
    MANAGEMENT_ACCESS_TOKEN_SECRET: z.string().regex(/^[0-9a-f]{64}$/i),
    MANAGEMENT_TOKEN_ISSUER: z
      .string()
      .min(1)
      .max(200)
      .default('circleup-backend/management'),
    MANAGEMENT_MFA_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i),
    MANAGEMENT_EMAIL_WEBHOOK_URL: optionalCredential(
      z.url().refine((v) => {
        try {
          return new URL(v).protocol === 'https:';
        } catch {
          return false;
        }
      }),
    ),
    MANAGEMENT_EMAIL_WEBHOOK_SECRET: optionalCredential(z.string().min(32)),
    CUSTOMER_ACCESS_TOKEN_SECRET: z.string().regex(/^[0-9a-f]{64}$/i),
    CUSTOMER_TOKEN_ISSUER: z
      .string()
      .min(1)
      .max(200)
      .default('circleup-backend/customer'),
    CUSTOMER_EMAIL_WEBHOOK_URL: optionalCredential(
      z.url().refine((v) => {
        try {
          return new URL(v).protocol === 'https:';
        } catch {
          return false;
        }
      }),
    ),
    CUSTOMER_EMAIL_WEBHOOK_SECRET: optionalCredential(z.string().min(32)),
    NOTIFICATION_EMAIL_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    NOTIFICATION_EMAIL_IDEMPOTENCY_CONFIRMED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    NOTIFICATION_EMAIL_WEBHOOK_URL: optionalCredential(
      z.url().refine((v) => {
        const u = new URL(v);
        return (
          u.protocol === 'https:' &&
          !u.username &&
          !u.password &&
          !u.search &&
          !u.hash
        );
      }),
    ),
    NOTIFICATION_EMAIL_WEBHOOK_SECRET: optionalCredential(z.string().min(32)),
    BOOTSTRAP_SUPER_ADMIN_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    BOOTSTRAP_SUPER_ADMIN_EMAIL: optionalCredential(
      z.string().trim().toLowerCase().pipe(z.email()),
    ),
    BOOTSTRAP_SUPER_ADMIN_PASSWORD: optionalCredential(z.string().min(16)),
  })
  .superRefine((v, ctx) => {
    if (v.PRIVACY_REVIEW_SYNTHETIC_ENABLED) {
      const target = URL.canParse(v.DATABASE_URL)
        ? new URL(v.DATABASE_URL)
        : null;
      if (
        !target ||
        v.NODE_ENV !== 'test' ||
        !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) ||
        !/^\/circleup_test_be002_[a-f0-9]{32}$/.test(target.pathname)
      )
        ctx.addIssue({
          code: 'custom',
          path: ['PRIVACY_REVIEW_SYNTHETIC_ENABLED'],
          message: 'Disposable synthetic test environment required',
        });
    }

    if (
      v.FILE_STORAGE_ENABLED &&
      (!v.FILE_STORAGE_APPROVED ||
        !v.FILE_S3_ENDPOINT ||
        !v.FILE_S3_REGION ||
        !v.FILE_S3_BUCKET ||
        !v.FILE_S3_ACCESS_KEY_ID ||
        !v.FILE_S3_SECRET_ACCESS_KEY ||
        !v.FILE_UPLOAD_TIMEOUT_MS ||
        !v.FILE_INTENTS_PER_MINUTE ||
        !v.FILE_DOWNLOADS_PER_MINUTE ||
        !v.FILE_DOWNLOAD_TIMEOUT_MS)
    )
      ctx.addIssue({
        code: 'custom',
        path: ['FILE_STORAGE_ENABLED'],
        message: 'Reviewed private storage configuration required',
      });
    if (
      v.FILE_SCANNER_ENABLED &&
      (!v.FILE_SCANNER_APPROVED ||
        !v.FILE_SCANNER_HOST ||
        !v.FILE_SCANNER_PORT ||
        !v.FILE_SCAN_MAX_ATTEMPTS ||
        !v.FILE_SCAN_TIMEOUT_MS ||
        !v.FILE_SCAN_LEASE_MS ||
        v.FILE_SCAN_LEASE_MS <= v.FILE_SCAN_TIMEOUT_MS ||
        !v.FILE_SCAN_RETRY_SECONDS)
    )
      ctx.addIssue({
        code: 'custom',
        path: ['FILE_SCANNER_ENABLED'],
        message: 'Reviewed scanner and worker settings required',
      });
    if (
      new Set([
        v.CUSTOMER_ACCESS_TOKEN_SECRET.toLowerCase(),
        v.MANAGEMENT_ACCESS_TOKEN_SECRET.toLowerCase(),
        v.MANAGEMENT_MFA_ENCRYPTION_KEY.toLowerCase(),
      ]).size !== 3 ||
      v.CUSTOMER_TOKEN_ISSUER === v.MANAGEMENT_TOKEN_ISSUER
    )
      ctx.addIssue({
        code: 'custom',
        path: ['MANAGEMENT_ACCESS_TOKEN_SECRET'],
        message: 'Independent management key material and issuer required',
      });
    if (
      (v.NODE_ENV === 'production' && !v.MANAGEMENT_EMAIL_WEBHOOK_URL) ||
      !!v.MANAGEMENT_EMAIL_WEBHOOK_URL !== !!v.MANAGEMENT_EMAIL_WEBHOOK_SECRET
    )
      ctx.addIssue({
        code: 'custom',
        path: ['MANAGEMENT_EMAIL_WEBHOOK_URL'],
        message: 'Staff delivery configuration required',
      });
    if (
      (v.NODE_ENV === 'production' && !v.CUSTOMER_EMAIL_WEBHOOK_URL) ||
      !!v.CUSTOMER_EMAIL_WEBHOOK_URL !== !!v.CUSTOMER_EMAIL_WEBHOOK_SECRET
    )
      ctx.addIssue({
        code: 'custom',
        path: ['CUSTOMER_EMAIL_WEBHOOK_URL'],
        message: 'Email delivery configuration required',
      });
    if (
      !!v.NOTIFICATION_EMAIL_WEBHOOK_URL !==
        !!v.NOTIFICATION_EMAIL_WEBHOOK_SECRET ||
      (v.NOTIFICATION_EMAIL_ENABLED &&
        (!v.NOTIFICATION_EMAIL_WEBHOOK_URL ||
          !v.NOTIFICATION_EMAIL_IDEMPOTENCY_CONFIRMED))
    )
      ctx.addIssue({
        code: 'custom',
        path: ['NOTIFICATION_EMAIL_ENABLED'],
        message: 'Approved HTTPS gateway and idempotency contract required',
      });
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
