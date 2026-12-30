import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../generated/prisma/client.js';
import {
  FOUNDATION_COLUMNS,
  FOUNDATION_TABLES,
} from './lifecycle-signature.js';
import {
  ACCOUNT_STATES,
  WORKSPACE_STATES,
  validAccount,
  validWorkspace,
  sameAccountCapture,
  sameWorkspaceCapture,
  type AccountCompatibility,
  type WorkspaceCompatibility,
} from './lifecycle-policy.js';
type Reader = Pick<Prisma.TransactionClient, '$queryRawUnsafe'>;
interface Signature {
  tables: string[];
  accountStates: string[];
  workspaceStates: string[];
  workspaceKinds: string[];
  columns: Array<{
    table: string;
    name: string;
    type: string;
    notnull: boolean;
    default: string | null;
  }>;
  checks: Array<{
    table: string;
    name: string;
    definition: string;
    validated: boolean;
    deferrable: boolean;
  }>;
}
const unavailable = () => new ServiceUnavailableException();
const same = (a: readonly string[], b: readonly string[]) =>
  JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
export async function inspectCompatibilitySchema(
  tx: Reader,
  requireFoundation: boolean,
): Promise<'LEGACY_V13' | 'FOUNDATION_V1'> {
  const [s] = await tx.$queryRawUnsafe<Signature[]>(`SELECT
    (SELECT array_agg(tablename::text ORDER BY tablename) FROM pg_tables WHERE schemaname='public') AS tables,
    (SELECT array_agg(e.enumlabel::text ORDER BY e.enumsortorder) FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typname='UserStatus') AS "accountStates",
    (SELECT array_agg(e.enumlabel::text ORDER BY e.enumsortorder) FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typname='WorkspaceStatus') AS "workspaceStates",
    (SELECT array_agg(e.enumlabel::text ORDER BY e.enumsortorder) FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typname='WorkspaceKind') AS "workspaceKinds",
    (SELECT coalesce(json_agg(x),'[]'::json) FROM (SELECT c.relname AS "table",a.attname AS name,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull AS notnull,pg_get_expr(d.adbin,d.adrelid) AS "default" FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relname IN ('User','Workspace') AND a.attnum>0 AND NOT a.attisdropped) x) AS columns,
    (SELECT coalesce(json_agg(x),'[]'::json) FROM (SELECT c.relname AS "table",co.conname AS name,pg_get_constraintdef(co.oid,true) AS definition,co.convalidated AS validated,co.condeferrable AS deferrable FROM pg_constraint co JOIN pg_class c ON c.oid=co.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND co.conname IN ('a201_user_foundation_zero','a201_workspace_foundation_zero')) x) AS checks`);
  if (
    !s ||
    !Array.isArray(s.columns) ||
    !Array.isArray(s.checks) ||
    !Array.isArray(s.tables) ||
    !same(s.tables, FOUNDATION_TABLES) ||
    !same(s.accountStates ?? [], ACCOUNT_STATES) ||
    !same(s.workspaceStates ?? [], WORKSPACE_STATES) ||
    !same(s.workspaceKinds ?? [], ['PERSONAL', 'GROUP', 'BUSINESS'])
  )
    throw unavailable();
  for (const [table, name, type] of [
    ['User', 'id', 'uuid'],
    ['User', 'status', '"UserStatus"'],
    ['Workspace', 'id', 'uuid'],
    ['Workspace', 'kind', '"WorkspaceKind"'],
    ['Workspace', 'status', '"WorkspaceStatus"'],
  ]) {
    if (
      !s.columns.some(
        (c) =>
          c.table === table && c.name === name && c.type === type && c.notnull,
      )
    )
      throw unavailable();
  }
  const fields = s.columns.filter(
    (c) =>
      c.name === 'authorizationGeneration' ||
      (c.table === 'User' && c.name === 'lifecycleVersion'),
  );
  const foundation = fields.length === 3;
  if (
    (requireFoundation && !foundation) ||
    (!foundation && (fields.length !== 0 || s.checks.length !== 0))
  )
    throw unavailable();
  for (const table of ['User', 'Workspace'] as const) {
    const expected = FOUNDATION_COLUMNS[table].filter(
      (n) =>
        foundation ||
        !['authorizationGeneration', 'lifecycleVersion'].includes(n),
    );
    if (
      !same(
        s.columns.filter((c) => c.table === table).map((c) => c.name),
        expected,
      )
    )
      throw unavailable();
  }
  if (foundation) {
    const checks = [
      [
        'User',
        'a201_user_foundation_zero',
        'CHECK ("lifecycleVersion" = 0 AND "authorizationGeneration" = 0)',
      ],
      [
        'Workspace',
        'a201_workspace_foundation_zero',
        'CHECK ("authorizationGeneration" = 0)',
      ],
    ];
    if (s.checks.length !== 2) throw unavailable();
    for (const [table, name, definition] of checks)
      if (
        !s.checks.some(
          (c) =>
            c.table === table &&
            c.name === name &&
            c.definition === definition &&
            c.validated &&
            !c.deferrable,
        )
      )
        throw unavailable();
    for (const c of fields)
      if (
        c.type !== (c.name === 'lifecycleVersion' ? 'integer' : 'bigint') ||
        !c.notnull ||
        c.default !== '0'
      )
        throw unavailable();
  }
  return foundation ? 'FOUNDATION_V1' : 'LEGACY_V13';
}
@Injectable()
export class LifecycleCompatibility {
  constructor(private readonly config: ConfigService) {}
  get enabled() {
    return (
      this.config.get<boolean>('LIFECYCLE_COMPATIBILITY_READS_ENABLED') === true
    );
  }
  async readAccountCompatibility(
    tx: Reader,
    userId: string,
  ): Promise<AccountCompatibility> {
    try {
      await inspectCompatibilitySchema(tx, true);
      const [r] = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          status: string;
          deletedAt: Date | null;
          emailVerifiedAt: Date | null;
          lifecycleVersion: number;
          authorizationGeneration: bigint;
        }>
      >(
        'SELECT id,status,"deletedAt","emailVerifiedAt","lifecycleVersion","authorizationGeneration" FROM public."User" WHERE id=$1::uuid',
        userId,
      );
      if (
        !r ||
        r.id !== userId.toLowerCase() ||
        r.lifecycleVersion !== 0 ||
        r.authorizationGeneration !== 0n
      )
        throw unavailable();
      const a: AccountCompatibility = {
        namespace: 'ACCOUNT',
        subjectUserId: r.id,
        userStatus: r.status,
        deletedAt: r.deletedAt,
        emailVerifiedAt: r.emailVerifiedAt,
        lifecycleVersion: 0,
        accountAuthorizationGeneration: '0',
        schemaCapability: 'FOUNDATION_V1',
        receiptCapability: 'NOT_INSTALLED',
        terminalIndication: 'NONE',
      };
      if (!validAccount(a)) throw unavailable();
      return a;
    } catch {
      throw unavailable();
    }
  }
  async readWorkspaceCompatibility(
    tx: Reader,
    workspaceId: string,
  ): Promise<WorkspaceCompatibility> {
    try {
      await inspectCompatibilitySchema(tx, true);
      const [r] = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          status: string;
          version: number;
          authorizationGeneration: bigint;
        }>
      >(
        'SELECT id,status,version,"authorizationGeneration" FROM public."Workspace" WHERE id=$1::uuid',
        workspaceId,
      );
      if (
        !r ||
        r.id !== workspaceId.toLowerCase() ||
        r.authorizationGeneration !== 0n
      )
        throw unavailable();
      const w: WorkspaceCompatibility = {
        namespace: 'WORKSPACE',
        workspaceId: r.id,
        workspaceStatus: r.status,
        workspaceVersion: r.version,
        workspaceAuthorizationGeneration: '0',
        schemaCapability: 'FOUNDATION_V1',
        receiptCapability: 'NOT_INSTALLED',
        terminalIndication: 'NONE',
      };
      if (!validWorkspace(w)) throw unavailable();
      return w;
    } catch {
      throw unavailable();
    }
  }
  async capture(tx: Reader, accountIds: string[], workspaceId?: string | null) {
    if (!this.enabled) {
      await inspectCompatibilitySchema(tx, true);
      return undefined;
    }
    const accounts = [];
    for (const id of [...new Set(accountIds)].sort())
      accounts.push(await this.readAccountCompatibility(tx, id));
    return {
      accounts,
      workspace: workspaceId
        ? await this.readWorkspaceCompatibility(tx, workspaceId)
        : undefined,
    };
  }
  async recheck(
    tx: Reader,
    capture: Awaited<ReturnType<LifecycleCompatibility['capture']>>,
  ) {
    if (!capture) {
      await inspectCompatibilitySchema(tx, true);
      return;
    } // Legacy job: existing state/lease rules still apply, never epoch-verified.
    if (!this.enabled) throw unavailable();
    const accounts = [];
    for (const a of capture.accounts) {
      const current = await this.readAccountCompatibility(tx, a.subjectUserId);
      if (!sameAccountCapture(a, current)) throw unavailable();
      accounts.push(current);
    }
    const workspace = capture.workspace
      ? await this.readWorkspaceCompatibility(tx, capture.workspace.workspaceId)
      : undefined;
    if (
      capture.workspace &&
      (!workspace || !sameWorkspaceCapture(capture.workspace, workspace))
    )
      throw unavailable();
    return { accounts, workspace };
  }
  async account(tx: Reader, id: string) {
    if (this.enabled) return this.readAccountCompatibility(tx, id);
    await inspectCompatibilitySchema(tx, true);
    return undefined;
  }
  async workspaceIfPresent(tx: Reader, id: string | null) {
    return id ? this.workspace(tx, id) : undefined;
  }
  async workspace(tx: Reader, id: string) {
    if (this.enabled) return this.readWorkspaceCompatibility(tx, id);
    await inspectCompatibilitySchema(tx, true);
    return undefined;
  }
}
