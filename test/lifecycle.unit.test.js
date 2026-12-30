import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import {
  ACCOUNT_STATES,
  WORKSPACE_STATES,
  authorizeExistingContext,
  validAccount,
  validWorkspace,
  workspaceAllows,
  projectCompatibilityDecision,
  sameAccountCapture,
  sameWorkspaceCapture,
} from '../dist/database/lifecycle-policy.js';
import {
  LifecycleCompatibility,
  inspectCompatibilitySchema,
} from '../dist/database/lifecycle-compatibility.js';
import {
  FOUNDATION_TABLES,
  FOUNDATION_COLUMNS,
} from '../dist/database/lifecycle-signature.js';
import { validateEnvironment } from '../dist/config/environment.js';
import { FileScanWorker } from '../dist/modules/attachments/scan.worker.js';
import { OutboxWorker } from '../dist/modules/notifications/outbox.worker.js';
const id = randomUUID(),
  w = randomUUID(),
  sessionId = randomUUID();
const account = () => ({
  namespace: 'ACCOUNT',
  subjectUserId: id,
  userStatus: 'ACTIVE',
  deletedAt: null,
  emailVerifiedAt: new Date(),
  lifecycleVersion: 0,
  accountAuthorizationGeneration: '0',
  schemaCapability: 'FOUNDATION_V1',
  receiptCapability: 'NOT_INSTALLED',
  terminalIndication: 'NONE',
});
const workspace = () => ({
  namespace: 'WORKSPACE',
  workspaceId: w,
  workspaceStatus: 'ACTIVE',
  workspaceVersion: 1,
  workspaceAuthorizationGeneration: '0',
  schemaCapability: 'FOUNDATION_V1',
  receiptCapability: 'NOT_INSTALLED',
  terminalIndication: 'NONE',
  expectedWorkspaceId: w,
  membership: { workspaceId: w, userId: id, status: 'ACTIVE' },
});
const session = () => ({
  id: sessionId,
  expectedSessionId: sessionId,
  userId: id,
  revokedAt: null,
  rotatedAt: null,
  expiresAt: new Date(Date.now() + 3600000),
});
const signature = () => ({
  tables: [...FOUNDATION_TABLES],
  accountStates: [...ACCOUNT_STATES],
  workspaceStates: [...WORKSPACE_STATES],
  workspaceKinds: ['PERSONAL', 'GROUP', 'BUSINESS'],
  columns: Object.entries(FOUNDATION_COLUMNS).flatMap(([table, names]) =>
    names.map((name) => ({
      table,
      name,
      type:
        name === 'id'
          ? 'uuid'
          : name === 'status'
            ? table === 'User'
              ? '"UserStatus"'
              : '"WorkspaceStatus"'
            : name === 'kind'
              ? '"WorkspaceKind"'
              : name === 'lifecycleVersion'
                ? 'integer'
                : 'bigint',
      notnull: true,
      default: '0',
    })),
  ),
  checks: [
    {
      table: 'User',
      name: 'a201_user_foundation_zero',
      definition:
        'CHECK ("lifecycleVersion" = 0 AND "authorizationGeneration" = 0)',
      validated: true,
      deferrable: false,
    },
    {
      table: 'Workspace',
      name: 'a201_workspace_foundation_zero',
      definition: 'CHECK ("authorizationGeneration" = 0)',
      validated: true,
      deferrable: false,
    },
  ],
});
const reader = (s) => ({ $queryRawUnsafe: async () => [s] });
describe('A.2-01 pure authorization and capability boundaries', () => {
  it('allows only base eligible context; projection is internal and never an execution grant', () => {
    expect(
      authorizeExistingContext(account(), session(), workspace(), 'READ'),
    ).toBe(true);
    expect(projectCompatibilityDecision(true, account(), workspace())).toEqual({
      allowed: true,
      compatibility: 'FOUNDATION_V1',
      accountAuthorizationGeneration: '0',
      workspaceAuthorizationGeneration: '0',
      lifecycleExecutionAvailable: false,
    });
  });
  it.each([
    'DEACTIVATED',
    'SUSPENDED',
    'PENDING_VERIFICATION',
    'DELETION_PENDING',
    'CLOSED',
    'UNKNOWN',
    null,
  ])('denies ordinary account state %s', (state) =>
    expect(
      authorizeExistingContext({ ...account(), userStatus: state }, session()),
    ).toBe(false),
  );
  it.each(['CLOSED', 'DISSOLVED', 'PERSONAL_RETIRED', 'UNKNOWN', null])(
    'denies unsupported workspace in every mode %s',
    (state) => {
      for (const op of ['READ', 'WRITE', 'ARCHIVE', 'DELETE', 'RESTORE'])
        expect(
          authorizeExistingContext(
            account(),
            session(),
            { ...workspace(), workspaceStatus: state },
            op,
          ),
        ).toBe(false);
    },
  );
  it.each(['ACTIVE', 'ARCHIVED', 'DELETED'])(
    'preserves explicit state operations %s',
    (state) => {
      for (const op of ['READ', 'WRITE', 'ARCHIVE', 'DELETE', 'RESTORE'])
        expect(workspaceAllows(state, op)).toBe(
          op === 'READ' || op === 'ARCHIVE'
            ? state !== 'DELETED'
            : op === 'WRITE'
              ? state === 'ACTIVE'
              : true,
        );
    },
  );
  it.each([
    { accountAuthorizationGeneration: 0 },
    { accountAuthorizationGeneration: 0n },
    { accountAuthorizationGeneration: '00' },
    { accountAuthorizationGeneration: '1' },
    { accountAuthorizationGeneration: '-1' },
    { accountAuthorizationGeneration: null },
    { accountAuthorizationGeneration: undefined },
    { lifecycleVersion: 1 },
    { lifecycleVersion: null },
    { lifecycleVersion: undefined },
    { terminalIndication: 'PRESENT' },
    { terminalIndication: 'MISMATCHED' },
    { receiptCapability: 'MATCHED' },
    { schemaCapability: 'UNKNOWN' },
    { namespace: 'WORKSPACE' },
    { subjectUserId: 'wrong' },
    { deletedAt: undefined },
    { emailVerifiedAt: undefined },
  ])('rejects malformed account metadata %s', (change) =>
    expect(validAccount({ ...account(), ...change })).toBe(false),
  );
  it.each([
    { workspaceAuthorizationGeneration: 0 },
    { workspaceAuthorizationGeneration: 0n },
    { workspaceAuthorizationGeneration: '1' },
    { workspaceAuthorizationGeneration: null },
    { workspaceAuthorizationGeneration: undefined },
    { workspaceVersion: 0 },
    { workspaceVersion: NaN },
    { workspaceVersion: 1.5 },
    { terminalIndication: 'MISSING' },
    { receiptCapability: 'MATCHED' },
    { namespace: 'ACCOUNT' },
    { schemaCapability: 'UNKNOWN' },
  ])('rejects malformed workspace metadata %s', (change) =>
    expect(validWorkspace({ ...workspace(), ...change })).toBe(false),
  );
  it.each([
    { userId: randomUUID() },
    { expectedSessionId: randomUUID() },
    { revokedAt: new Date() },
    { rotatedAt: new Date() },
    { expiresAt: new Date(0) },
    { expiresAt: undefined },
  ])('rechecks session scope %s', (change) =>
    expect(
      authorizeExistingContext(account(), { ...session(), ...change }),
    ).toBe(false),
  );
  it.each([
    { expectedWorkspaceId: randomUUID() },
    { membership: { workspaceId: randomUUID(), userId: id, status: 'ACTIVE' } },
    { membership: { workspaceId: w, userId: randomUUID(), status: 'ACTIVE' } },
    { membership: { workspaceId: w, userId: id, status: 'REMOVED' } },
  ])('denies foreign/removal scope %s', (change) =>
    expect(
      authorizeExistingContext(account(), session(), {
        ...workspace(),
        ...change,
      }),
    ).toBe(false),
  );
  it('equal zeros do not match unrelated namespace/entity IDs', () => {
    expect(
      sameAccountCapture(account(), {
        ...account(),
        subjectUserId: randomUUID(),
      }),
    ).toBe(false);
    expect(
      sameWorkspaceCapture(workspace(), {
        ...workspace(),
        workspaceId: randomUUID(),
      }),
    ).toBe(false);
    expect(sameAccountCapture(account(), workspace())).toBe(false);
    expect(sameWorkspaceCapture(workspace(), account())).toBe(false);
  });
  it('supports exact foundation signature and explicit legacy feature-off admission', async () => {
    expect(await inspectCompatibilitySchema(reader(signature()), true)).toBe(
      'FOUNDATION_V1',
    );
    const old = signature();
    old.columns = old.columns.filter(
      (c) => !['authorizationGeneration', 'lifecycleVersion'].includes(c.name),
    );
    old.checks = [];
    expect(await inspectCompatibilitySchema(reader(old), false)).toBe(
      'LEGACY_V13',
    );
    await expect(
      inspectCompatibilitySchema(reader(old), true),
    ).rejects.toThrow();
  });
  it.each([
    'missing-check',
    'wrong-check',
    'unvalidated',
    'deferrable',
    'missing-column',
    'nullable',
    'wrong-default',
    'future-table',
    'future-column',
    'future-enum',
  ])(
    'rejects unsupported signature %s even when gate disabled',
    async (mode) => {
      const s = signature();
      if (mode === 'missing-check') s.checks.pop();
      if (mode === 'wrong-check')
        s.checks[0].definition = 'CHECK ("lifecycleVersion" >= 0)';
      if (mode === 'unvalidated') s.checks[0].validated = false;
      if (mode === 'deferrable') s.checks[0].deferrable = true;
      if (mode === 'missing-column')
        s.columns = s.columns.filter((c) => c.name !== 'lifecycleVersion');
      if (mode === 'nullable')
        s.columns.find((c) => c.name === 'lifecycleVersion').notnull = false;
      if (mode === 'wrong-default')
        s.columns.find((c) => c.name === 'lifecycleVersion').default = '1';
      if (mode === 'future-table') s.tables.push('WorkspaceDispositionReceipt');
      if (mode === 'future-column')
        s.columns.push({ table: 'Workspace', name: 'terminalAt' });
      if (mode === 'future-enum') s.workspaceStates.push('DISSOLVED');
      await expect(
        inspectCompatibilitySchema(reader(s), false),
      ).rejects.toThrow();
    },
  );
  it('feature defaults false; only literal strings are accepted in environment', () => {
    const env = {
      DATABASE_URL: 'postgresql://synthetic:synthetic@localhost:1/synthetic',
      NODE_ENV: 'test',
      CUSTOMER_ACCESS_TOKEN_SECRET: 'a'.repeat(64),
      MANAGEMENT_ACCESS_TOKEN_SECRET: 'b'.repeat(64),
      MANAGEMENT_MFA_ENCRYPTION_KEY: 'c'.repeat(64),
      CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
    };
    expect(validateEnvironment(env).LIFECYCLE_COMPATIBILITY_READS_ENABLED).toBe(
      false,
    );
    expect(
      validateEnvironment({
        ...env,
        LIFECYCLE_COMPATIBILITY_READS_ENABLED: 'true',
      }).LIFECYCLE_COMPATIBILITY_READS_ENABLED,
    ).toBe(true);
    expect(() =>
      validateEnvironment({
        ...env,
        LIFECYCLE_COMPATIBILITY_READS_ENABLED: true,
      }),
    ).toThrow();
  });
  it('disabled captures are not falsely generation-verified', async () => {
    const service = new LifecycleCompatibility(
      new ConfigService({ LIFECYCLE_COMPATIBILITY_READS_ENABLED: false }),
    );
    expect(await service.capture(reader(signature()), [id], w)).toBeUndefined();
    await service.recheck(reader(signature()), undefined);
  });
  it.each([undefined, null, 0, 1n, '0'])(
    'reader rejects missing/malformed raw BigInt value %s',
    async (value) => {
      let n = 0;
      const tx = {
        $queryRawUnsafe: async () =>
          ++n === 1
            ? [signature()]
            : [
                {
                  id,
                  status: 'ACTIVE',
                  deletedAt: null,
                  emailVerifiedAt: new Date(),
                  lifecycleVersion: 0,
                  authorizationGeneration: value,
                },
              ],
      };
      await expect(
        new LifecycleCompatibility(
          new ConfigService(),
        ).readAccountCompatibility(tx, id),
      ).rejects.toThrow();
    },
  );
  it('rejects changed identity column type even with all zero fields', async () => {
    const s = signature();
    s.columns.find((c) => c.table === 'User' && c.name === 'id').type = 'text';
    await expect(inspectCompatibilitySchema(reader(s), true)).rejects.toThrow();
  });
  it('safe projection cannot turn an inactive account into allowed access', () => {
    expect(
      projectCompatibilityDecision(true, {
        ...account(),
        userStatus: 'DEACTIVATED',
      }).allowed,
    ).toBe(false);
  });
});

describe('A.2-01 worker publication capability refusal', () => {
  it.each(['missing', 'nonzero'])(
    'scan publication rejects %s schema capability without any file/quota/job write',
    async (variant) => {
      const s = signature();
      if (variant === 'missing')
        s.columns = s.columns.filter(
          (c) => c.name !== 'authorizationGeneration',
        );
      else s.checks[0].definition = 'CHECK ("authorizationGeneration" >= 0)';
      const write = vi.fn();
      const now = new Date();
      const tx = {
        ...reader(s),
        $queryRaw: async () => [{ now }],
        fileScanJob: {
          findUniqueOrThrow: async () => ({
            state: 'LEASED',
            leaseToken: 'owned',
            leaseUntil: new Date(+now + 60000),
          }),
          update: write,
        },
        storedFile: { update: write, findUniqueOrThrow: write },
        fileQuota: { update: write },
      };
      const db = { $transaction: (fn) => fn(tx) };
      const service = new LifecycleCompatibility(
        new ConfigService({ LIFECYCLE_COMPATIBILITY_READS_ENABLED: true }),
      );
      const worker = new FileScanWorker(
        db,
        new ConfigService(),
        {},
        {},
        service,
      );
      await expect(
        worker.finish(
          id,
          'owned',
          'CLEAN',
          'text/plain',
          'digest',
          { max: 3, retry: 1 },
          { accounts: [account()] },
        ),
      ).rejects.toThrow();
      expect(write).not.toHaveBeenCalled();
    },
  );
  it.each(['missing', 'nonzero'])(
    'outbox preparation rejects %s capability before delivery state or external publication',
    async (variant) => {
      const s = signature();
      if (variant === 'missing')
        s.columns = s.columns.filter(
          (c) => c.name !== 'authorizationGeneration',
        );
      else
        s.columns.find(
          (c) => c.table === 'User' && c.name === 'authorizationGeneration',
        ).default = '1';
      const write = vi.fn();
      const tx = {
        ...reader(s),
        $queryRaw: async () => [],
        outboxEvent: { findFirst: async () => ({ id }), update: write },
        notification: {
          findUniqueOrThrow: async () => ({ id, userId: id }),
          update: write,
        },
      };
      const email = { send: vi.fn() };
      const service = new LifecycleCompatibility(
        new ConfigService({ LIFECYCLE_COMPATIBILITY_READS_ENABLED: true }),
      );
      const worker = new OutboxWorker(
        { $transaction: (fn) => fn(tx) },
        email,
        { now: () => new Date() },
        service,
      );
      await expect(
        worker.prepare({ id, notificationId: id, leaseToken: 'owned' }),
      ).rejects.toThrow();
      expect(write).not.toHaveBeenCalled();
      expect(email.send).not.toHaveBeenCalled();
    },
  );
});
