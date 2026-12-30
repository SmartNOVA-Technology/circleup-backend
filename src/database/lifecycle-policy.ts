// Compatibility decisions supplement, never replace, domain authorization.
export const ACCOUNT_STATES = [
  'ACTIVE',
  'PENDING_VERIFICATION',
  'SUSPENDED',
  'DEACTIVATED',
  'DELETION_PENDING',
] as const;
export const WORKSPACE_STATES = ['ACTIVE', 'ARCHIVED', 'DELETED'] as const;
export const readableWorkspace = (state: unknown) =>
  state === 'ACTIVE' || state === 'ARCHIVED';
export const supportedWorkspace = (state: unknown) =>
  WORKSPACE_STATES.includes(state as (typeof WORKSPACE_STATES)[number]);
export const supportedAccount = (state: unknown) =>
  ACCOUNT_STATES.includes(state as (typeof ACCOUNT_STATES)[number]);
export type OperationClass =
  'READ' | 'WRITE' | 'ARCHIVE' | 'DELETE' | 'RESTORE';
export interface AccountCompatibility {
  namespace: 'ACCOUNT';
  subjectUserId: string;
  userStatus: string;
  deletedAt: Date | null;
  emailVerifiedAt: Date | null;
  lifecycleVersion: 0;
  accountAuthorizationGeneration: '0';
  schemaCapability: 'FOUNDATION_V1';
  receiptCapability: 'NOT_INSTALLED';
  terminalIndication: 'NONE';
}
export interface WorkspaceCompatibility {
  namespace: 'WORKSPACE';
  workspaceId: string;
  workspaceStatus: string;
  workspaceVersion: number;
  workspaceAuthorizationGeneration: '0';
  schemaCapability: 'FOUNDATION_V1';
  receiptCapability: 'NOT_INSTALLED';
  terminalIndication: 'NONE';
}
export interface SessionCompatibility {
  id: string;
  expectedSessionId: string;
  userId: string;
  revokedAt: Date | null;
  rotatedAt: Date | null;
  expiresAt: Date;
}
export interface ScopedWorkspace extends WorkspaceCompatibility {
  expectedWorkspaceId: string;
  membership: { workspaceId: string; userId: string; status: string };
}
const uuid = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
const admitted = (v: {
  schemaCapability?: unknown;
  receiptCapability?: unknown;
  terminalIndication?: unknown;
}) =>
  v.schemaCapability === 'FOUNDATION_V1' &&
  v.receiptCapability === 'NOT_INSTALLED' &&
  v.terminalIndication === 'NONE';
export function validAccount(a: AccountCompatibility): boolean {
  return (
    !!a &&
    a.namespace === 'ACCOUNT' &&
    uuid(a.subjectUserId) &&
    admitted(a) &&
    supportedAccount(a.userStatus) &&
    a.lifecycleVersion === 0 &&
    a.accountAuthorizationGeneration === '0' &&
    (a.deletedAt === null ||
      (a.deletedAt instanceof Date && Number.isFinite(+a.deletedAt))) &&
    (a.emailVerifiedAt === null ||
      (a.emailVerifiedAt instanceof Date &&
        Number.isFinite(+a.emailVerifiedAt)))
  );
}
export function validWorkspace(w: WorkspaceCompatibility): boolean {
  return (
    !!w &&
    w.namespace === 'WORKSPACE' &&
    uuid(w.workspaceId) &&
    admitted(w) &&
    supportedWorkspace(w.workspaceStatus) &&
    w.workspaceAuthorizationGeneration === '0' &&
    Number.isSafeInteger(w.workspaceVersion) &&
    w.workspaceVersion > 0
  );
}
export function workspaceAllows(
  status: unknown,
  operation: OperationClass,
): boolean {
  if (!supportedWorkspace(status)) return false;
  switch (operation) {
    case 'READ':
      return readableWorkspace(status);
    case 'WRITE':
      return status === 'ACTIVE';
    case 'ARCHIVE':
      return readableWorkspace(status);
    case 'DELETE':
    case 'RESTORE':
      return true;
    default:
      return false;
  }
}
export function authorizeExistingContext(
  account: AccountCompatibility,
  session: SessionCompatibility,
  workspace?: ScopedWorkspace,
  operationClass: OperationClass = 'READ',
): boolean {
  if (
    !validAccount(account) ||
    account.userStatus !== 'ACTIVE' ||
    account.deletedAt !== null ||
    !account.emailVerifiedAt ||
    !session ||
    !uuid(session.id) ||
    session.id !== session.expectedSessionId ||
    session.userId !== account.subjectUserId ||
    session.revokedAt !== null ||
    session.rotatedAt !== null ||
    !(session.expiresAt instanceof Date) ||
    !(+session.expiresAt > Date.now())
  )
    return false;
  if (!workspace) return ['READ', 'WRITE'].includes(operationClass);
  return (
    validWorkspace(workspace) &&
    workspace.workspaceId === workspace.expectedWorkspaceId &&
    workspace.membership?.workspaceId === workspace.workspaceId &&
    workspace.membership.userId === account.subjectUserId &&
    workspace.membership.status === 'ACTIVE' &&
    workspaceAllows(workspace.workspaceStatus, operationClass)
  );
}
export function projectCompatibilityDecision(
  allowed: boolean,
  account: AccountCompatibility,
  workspace?: WorkspaceCompatibility,
) {
  return {
    allowed:
      allowed &&
      validAccount(account) &&
      account.userStatus === 'ACTIVE' &&
      account.deletedAt === null &&
      account.emailVerifiedAt !== null &&
      (!workspace || validWorkspace(workspace)),
    compatibility: 'FOUNDATION_V1' as const,
    accountAuthorizationGeneration: validAccount(account)
      ? account.accountAuthorizationGeneration
      : null,
    workspaceAuthorizationGeneration:
      workspace && validWorkspace(workspace)
        ? workspace.workspaceAuthorizationGeneration
        : null,
    lifecycleExecutionAvailable: false as const,
  };
}
export function sameAccountCapture(
  a: AccountCompatibility,
  b: AccountCompatibility,
) {
  return (
    validAccount(a) &&
    validAccount(b) &&
    a.subjectUserId === b.subjectUserId &&
    a.accountAuthorizationGeneration === b.accountAuthorizationGeneration
  );
}
export function sameWorkspaceCapture(
  a: WorkspaceCompatibility,
  b: WorkspaceCompatibility,
) {
  return (
    validWorkspace(a) &&
    validWorkspace(b) &&
    a.workspaceId === b.workspaceId &&
    a.workspaceAuthorizationGeneration === b.workspaceAuthorizationGeneration
  );
}
