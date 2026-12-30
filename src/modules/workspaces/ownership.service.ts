import {
  Injectable,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  sharedPreparationState,
  transferPreparationState,
  type OwnershipPreparation,
  type OwnTransferAssessment,
  R01_CONTRACT,
} from './ownership-preparation.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { DatabaseService } from '../../database/database.module.js';
import { WorkspaceAccess } from './access.js';
import { WorkspaceEvents } from './events.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
const transferSelect = {
  id: true,
  workspaceId: true,
  fromUserId: true,
  toUserId: true,
  status: true,
  initiatedAt: true,
  acceptedAt: true,
  expiresAt: true,
} as const;
@Injectable()
export class OwnershipService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
    private readonly events: WorkspaceEvents,
  ) {}
  async initiate(
    context: CustomerContext,
    workspaceId: string,
    toUserId: string,
    expiresAt: Date,
  ) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const { workspace, member } = await this.access.scope(
        tx,
        context,
        workspaceId,
      );
      this.access.shared(workspace.kind);
      this.access.role(member.role, 'transfer');
      if (toUserId === context.userId || expiresAt <= new Date())
        throw new ConflictException();
      await this.access.eligibleMember(tx, workspaceId, toUserId);
      const expired = await tx.ownershipTransfer.findMany({
        where: {
          workspaceId,
          status: 'PENDING',
          expiresAt: { lte: new Date() },
        },
        select: { id: true },
      });
      for (const t of expired) {
        await tx.ownershipTransfer.update({
          where: { id: t.id },
          data: { status: 'EXPIRED' },
        });
        await this.events.record(
          tx,
          workspaceId,
          context.userId,
          'OWNERSHIP_TRANSFER_EXPIRED',
          'OwnershipTransfer',
          t.id,
        );
      }
      if (
        await tx.ownershipTransfer.findFirst({
          where: { workspaceId, status: 'PENDING' },
          select: { id: true },
        })
      )
        throw new ConflictException();
      const transfer = await tx.ownershipTransfer.create({
        data: { workspaceId, fromUserId: context.userId, toUserId, expiresAt },
        select: transferSelect,
      });
      await this.events.record(
        tx,
        workspaceId,
        context.userId,
        'OWNERSHIP_TRANSFER_INITIATED',
        'OwnershipTransfer',
        transfer.id,
        [toUserId],
      );
      return transfer;
    });
  }
  async accept(context: CustomerContext, workspaceId: string, id: string) {
    const result = await this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const { workspace } = await this.access.scope(tx, context, workspaceId);
      this.access.shared(workspace.kind);
      const transfer = await tx.ownershipTransfer.findFirst({
        where: { id, workspaceId },
      });
      if (!transfer) throw new NotFoundException();
      if (transfer.toUserId !== context.userId) throw new ForbiddenException();
      if (transfer.status !== 'PENDING') throw new ConflictException();
      if (transfer.expiresAt <= new Date()) {
        await tx.ownershipTransfer.update({
          where: { id },
          data: { status: 'EXPIRED' },
        });
        await this.events.record(
          tx,
          workspaceId,
          context.userId,
          'OWNERSHIP_TRANSFER_EXPIRED',
          'OwnershipTransfer',
          id,
        );
        return null;
      }
      if (workspace.ownerUserId !== transfer.fromUserId)
        throw new ConflictException();
      const from = await this.access.eligibleMember(
          tx,
          workspaceId,
          transfer.fromUserId,
        ),
        to = await this.access.eligibleMember(tx, workspaceId, context.userId);
      if (from.role !== 'OWNER' || to.role === 'OWNER')
        throw new ConflictException();
      await tx.workspaceMember.update({
        where: { id: from.id },
        data: { role: 'ADMIN' },
      });
      await tx.workspaceMember.update({
        where: { id: to.id },
        data: { role: 'OWNER' },
      });
      await tx.workspace.update({
        where: { id: workspaceId },
        data: { ownerUserId: to.userId, version: { increment: 1 } },
      });
      const updated = await tx.ownershipTransfer.update({
        where: { id },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
        select: transferSelect,
      });
      await this.events.record(
        tx,
        workspaceId,
        context.userId,
        'OWNERSHIP_TRANSFER_ACCEPTED',
        'OwnershipTransfer',
        id,
        [from.userId, to.userId],
      );
      return updated;
    });
    if (!result) throw new ConflictException();
    return result;
  }
  async cancel(context: CustomerContext, workspaceId: string, id: string) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const { workspace, member } = await this.access.scope(
        tx,
        context,
        workspaceId,
      );
      this.access.shared(workspace.kind);
      this.access.role(member.role, 'transfer');
      const transfer = await tx.ownershipTransfer.findFirst({
        where: { id, workspaceId },
      });
      if (!transfer) throw new NotFoundException();
      if (transfer.status === 'CANCELLED') return;
      if (transfer.status !== 'PENDING') throw new ConflictException();
      const expired = transfer.expiresAt <= new Date();
      await tx.ownershipTransfer.update({
        where: { id },
        data: { status: expired ? 'EXPIRED' : 'CANCELLED' },
      });
      await this.events.record(
        tx,
        workspaceId,
        context.userId,
        expired ? 'OWNERSHIP_TRANSFER_EXPIRED' : 'OWNERSHIP_TRANSFER_CANCELLED',
        'OwnershipTransfer',
        id,
        [transfer.toUserId],
      );
    });
  }
  async decline(context: CustomerContext, workspaceId: string, id: string) {
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await this.db.$transaction(
          async (tx) => {
            await this.access.actor(tx, context);
            const session = await tx.session.findUnique({
              where: { id: context.sessionId },
              select: { tokenFamilyId: true },
            });
            if (session?.tokenFamilyId !== context.familyId)
              throw new UnauthorizedException();
            const [{ ready }] = await tx.$queryRaw<Array<{ ready: boolean }>>`
              SELECT EXISTS (
                SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid
                JOIN pg_namespace n ON n.oid=t.typnamespace
                WHERE n.nspname='public' AND t.typname='TransferStatus' AND e.enumlabel='DECLINED'
              ) AND (SELECT count(*)=2 FROM pg_trigger
                WHERE tgrelid='"OwnershipTransfer"'::regclass
                  AND tgname IN ('ownership_transfer_history_guard','ownership_declined_delete_guard')
                  AND tgenabled IN ('O','A')) AS ready`;
            if (!ready) throw new ServiceUnavailableException();
            const { workspace } = await this.access.scope(
              tx,
              context,
              workspaceId,
            );
            this.access.shared(workspace.kind);
            const transfer = await tx.ownershipTransfer.findFirst({
              where: { id, workspaceId, toUserId: context.userId },
              select: transferSelect,
            });
            if (!transfer) throw new NotFoundException();
            const recipient = await this.access.eligibleMember(
              tx,
              workspaceId,
              context.userId,
            );
            // Replays still require live customer, ACTIVE workspace and recipient membership.
            if (transfer.status === 'DECLINED') return transfer;
            if (
              transfer.status !== 'PENDING' ||
              recipient.role === 'OWNER' ||
              workspace.ownerUserId !== transfer.fromUserId
            )
              throw new ConflictException();
            const [{ now }] = await tx.$queryRaw<
              Array<{ now: Date }>
            >`SELECT clock_timestamp() AS now`;
            if (transfer.expiresAt <= now) {
              await tx.ownershipTransfer.update({
                where: { id },
                data: { status: 'EXPIRED' },
              });
              await this.events.record(
                tx,
                workspaceId,
                context.userId,
                'OWNERSHIP_TRANSFER_EXPIRED',
                'OwnershipTransfer',
                id,
              );
              return null;
            }
            const updated = await tx.ownershipTransfer.update({
              where: { id },
              data: { status: 'DECLINED' },
              select: transferSelect,
            });
            await this.events.record(
              tx,
              workspaceId,
              context.userId,
              'OWNERSHIP_TRANSFER_DECLINED',
              'OwnershipTransfer',
              id,
              [workspace.ownerUserId],
              {},
              { fromStatus: 'PENDING', toStatus: 'DECLINED' },
            );
            return updated;
          },
          { maxWait: 5000, timeout: 15000 },
        );
        if (!result) throw new ConflictException();
        return result;
      } catch (error) {
        const e = error as {
          code?: string;
          meta?: {
            code?: string;
            driverAdapterError?: { cause?: { originalCode?: string } };
          };
        };
        const sql =
          e.meta?.code ?? e.meta?.driverAdapterError?.cause?.originalCode;
        if (sql === '23514') throw new ConflictException();
        if (
          e.code !== 'P2034' &&
          !(
            ['P2010', 'P2004'].includes(e.code ?? '') &&
            ['40P01', '40001'].includes(sql ?? '')
          )
        )
          throw error;
        if (attempt === 2) throw new ConflictException();
        await new Promise((resolve) =>
          setTimeout(
            resolve,
            10 * (attempt + 1) + Math.floor(Math.random() * 10),
          ),
        );
      }
    }
  }
  // Internal read-only assessment. Existing mutation/consent endpoints remain unchanged.
  async preparation(
    tx: Prisma.TransactionClient,
    context: CustomerContext,
    workspaceId: string,
    recipientUserId: string | undefined,
    asOf: Date,
  ): Promise<OwnershipPreparation> {
    await this.access.actor(tx, context);
    const { workspace, member } = await this.access.scope(
      tx,
      context,
      workspaceId,
      'lifecycle',
    );
    const state = sharedPreparationState(workspace.kind, workspace.status);
    this.access.shared(workspace.kind);
    this.access.role(member.role, 'transfer');
    if (workspace.ownerUserId !== context.userId) throw new NotFoundException();
    const pending = await tx.ownershipTransfer.findMany({
      where: { workspaceId, status: 'PENDING' },
      select: {
        id: true,
        fromUserId: true,
        status: true,
        acceptedAt: true,
        expiresAt: true,
      },
    });
    if (
      pending.length > 1 ||
      pending.some((r) => r.fromUserId !== context.userId)
    )
      throw new ConflictException();
    const row = pending[0],
      pendingState = row ? transferPreparationState(row, asOf) : null;
    const contextAllowsInitiation = state.status === 'ACTIVE';
    let recipientEligible: boolean | null = null;
    if (recipientUserId) {
      recipientEligible = false;
      if (contextAllowsInitiation && recipientUserId !== context.userId) {
        try {
          const recipient = await this.access.eligibleMember(
            tx,
            workspaceId,
            recipientUserId,
          );
          recipientEligible = recipient.role !== 'OWNER';
        } catch (error) {
          if (!(error instanceof ConflictException)) throw error;
        }
      }
    }
    const requestAvailable =
      contextAllowsInitiation && pendingState?.effectiveStatus !== 'PENDING';
    return {
      workspaceId: workspace.id,
      name: workspace.name,
      ...state,
      workspaceVersion: workspace.version,
      currentlyOwned: true,
      pendingTransfer:
        row && pendingState
          ? {
              id: row.id,
              ...pendingState,
              expiresAt: row.expiresAt.toISOString(),
            }
          : null,
      transfer: {
        contextAllowsInitiation,
        requestAvailable,
        recipientProposed: recipientUserId !== undefined,
        recipientEligible,
        readyToRequest: requestAvailable && recipientEligible === true,
        requiresRecipientAcceptance: true,
      },
      retainOwnership: {
        approvedForFutureTemporaryDeactivation: true,
        ownerOnlyFunctionsUnavailableWhileInactive: true,
        automaticPromotion: false,
      },
    };
  }
  async ownTransferPreparation(
    tx: Prisma.TransactionClient,
    context: CustomerContext,
    workspaceId: string,
    transferId: string,
    asOf: Date,
  ): Promise<OwnTransferAssessment> {
    await this.access.actor(tx, context);
    // A former owner does not gain deleted-workspace access from this receipt read.
    const { workspace, member } = await this.access.scope(
      tx,
      context,
      workspaceId,
      'read',
    );
    const state = sharedPreparationState(workspace.kind, workspace.status);
    const transfer = await tx.ownershipTransfer.findFirst({
      where: { id: transferId, workspaceId, fromUserId: context.userId },
      select: { id: true, status: true, acceptedAt: true, expiresAt: true },
    });
    if (!transfer) throw new NotFoundException();
    const current = workspace.ownerUserId === context.userId;
    if (current !== (member.role === 'OWNER')) throw new ConflictException();
    return {
      contractVersion: R01_CONTRACT,
      assessedAt: asOf.toISOString(),
      executionEnabled: false,
      requiresFinalTransactionRecheck: true,
      workspaceId: workspace.id,
      transferId: transfer.id,
      workspaceStatus: state.status,
      workspaceVersion: workspace.version,
      ...transferPreparationState(transfer, asOf),
      currentlyOwned: current,
      ownershipDependencyStillExists: current,
    };
  }
}
