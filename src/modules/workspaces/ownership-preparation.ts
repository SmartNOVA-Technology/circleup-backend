import { ServiceUnavailableException } from '@nestjs/common';
export const R01_CONTRACT = 'CU-BE-014A.2-R01-PREP/2' as const;
export type SharedWorkspaceState = 'ACTIVE' | 'ARCHIVED' | 'DELETED';
export type StoredTransferState =
  'PENDING' | 'ACCEPTED' | 'CANCELLED' | 'EXPIRED' | 'DECLINED';
export function sharedPreparationState(kind: string, status: string) {
  if (
    !['GROUP', 'BUSINESS'].includes(kind) ||
    !['ACTIVE', 'ARCHIVED', 'DELETED'].includes(status)
  )
    throw new ServiceUnavailableException();
  return {
    kind: kind as 'GROUP' | 'BUSINESS',
    status: status as SharedWorkspaceState,
  };
}
export function transferPreparationState(
  transfer: { status: string; acceptedAt: Date | null; expiresAt: Date },
  asOf: Date,
) {
  const validDate = (v: unknown): v is Date =>
    v instanceof Date && Number.isFinite(+v);
  if (
    !['PENDING', 'ACCEPTED', 'CANCELLED', 'EXPIRED', 'DECLINED'].includes(
      transfer.status,
    ) ||
    !validDate(asOf) ||
    !validDate(transfer.expiresAt) ||
    (transfer.status === 'ACCEPTED'
      ? !validDate(transfer.acceptedAt)
      : transfer.acceptedAt !== null)
  )
    throw new ServiceUnavailableException();
  const storedStatus = transfer.status as StoredTransferState;
  return {
    storedStatus,
    effectiveStatus:
      storedStatus === 'PENDING' && transfer.expiresAt <= asOf
        ? ('EXPIRED' as const)
        : storedStatus,
    completed: storedStatus === 'ACCEPTED',
  };
}
export interface OwnershipProposal {
  workspaceId: string;
  recipientUserId: string;
}
export interface OwnershipPreparation {
  workspaceId: string;
  name: string;
  kind: 'GROUP' | 'BUSINESS';
  status: SharedWorkspaceState;
  workspaceVersion: number;
  currentlyOwned: true;
  pendingTransfer: null | {
    id: string;
    storedStatus: StoredTransferState;
    effectiveStatus: StoredTransferState;
    completed: boolean;
    expiresAt: string;
  };
  transfer: {
    contextAllowsInitiation: boolean;
    requestAvailable: boolean;
    recipientProposed: boolean;
    recipientEligible: boolean | null;
    readyToRequest: boolean;
    requiresRecipientAcceptance: true;
  };
  retainOwnership: {
    approvedForFutureTemporaryDeactivation: true;
    ownerOnlyFunctionsUnavailableWhileInactive: true;
    automaticPromotion: false;
  };
}
export interface OwnershipDependencyAssessment {
  contractVersion: typeof R01_CONTRACT;
  assessedAt: string;
  assessment: 'INFORMATION_ONLY';
  executionEnabled: false;
  deactivationAuthorized: false;
  requiresFinalTransactionRecheck: true;
  workspaces: OwnershipPreparation[];
}
export interface OwnTransferAssessment {
  contractVersion: typeof R01_CONTRACT;
  assessedAt: string;
  executionEnabled: false;
  requiresFinalTransactionRecheck: true;
  workspaceId: string;
  transferId: string;
  workspaceStatus: SharedWorkspaceState;
  workspaceVersion: number;
  storedStatus: StoredTransferState;
  effectiveStatus: StoredTransferState;
  completed: boolean;
  currentlyOwned: boolean;
  ownershipDependencyStillExists: boolean;
}
