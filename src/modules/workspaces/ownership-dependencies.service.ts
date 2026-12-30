import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import { DatabaseService } from '../../database/database.module.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import { WorkspaceAccess } from './access.js';
import { OwnershipService } from './ownership.service.js';
import {
  R01_CONTRACT,
  type OwnershipDependencyAssessment,
  type OwnershipProposal,
} from './ownership-preparation.js';
@Injectable()
export class OwnershipDependenciesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
    private readonly ownership: OwnershipService,
  ) {}
  private context(c: CustomerContext): CustomerContext {
    if (
      !c ||
      ![c.userId, c.sessionId, c.familyId].every(
        (v) => typeof v === 'string' && isUUID(v),
      )
    )
      throw new UnauthorizedException();
    return {
      userId: c.userId.toLowerCase(),
      sessionId: c.sessionId.toLowerCase(),
      familyId: c.familyId.toLowerCase(),
    };
  }
  private uuid(value: string) {
    if (typeof value !== 'string' || !isUUID(value))
      throw new BadRequestException();
    return value.toLowerCase();
  }
  private async run<T>(
    context: CustomerContext,
    fn: (
      tx: Prisma.TransactionClient,
      c: CustomerContext,
      asOf: Date,
    ) => Promise<T>,
  ): Promise<T> {
    const c = this.context(context);
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(
          async (tx) => {
            await this.access.actor(tx, c);
            const session = await tx.session.findUnique({
              where: { id: c.sessionId },
              select: { tokenFamilyId: true },
            });
            if (session?.tokenFamilyId !== c.familyId)
              throw new UnauthorizedException();
            const [{ asOf }] = await tx.$queryRaw<
              Array<{ asOf: Date }>
            >`SELECT date_trunc('milliseconds',clock_timestamp()) AS "asOf"`;
            return fn(tx, c, asOf);
          },
          { isolationLevel: 'RepeatableRead', maxWait: 5000, timeout: 15000 },
        );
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
        if (
          e.code !== 'P2034' &&
          !(e.code === 'P2010' && ['40P01', '40001'].includes(sql ?? ''))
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
  assess(
    context: CustomerContext,
    options: { proposals?: readonly OwnershipProposal[] } = {},
  ): Promise<OwnershipDependencyAssessment> {
    if (
      !options ||
      typeof options !== 'object' ||
      Array.isArray(options) ||
      Object.keys(options).some((k) => k !== 'proposals') ||
      (options.proposals !== undefined && !Array.isArray(options.proposals))
    )
      throw new BadRequestException();
    const proposals = new Map<string, string>();
    for (const p of options.proposals ?? []) {
      if (
        !p ||
        typeof p !== 'object' ||
        Object.keys(p).sort().join(',') !== 'recipientUserId,workspaceId'
      )
        throw new BadRequestException();
      const id = this.uuid(p.workspaceId);
      if (proposals.has(id)) throw new BadRequestException();
      proposals.set(id, this.uuid(p.recipientUserId));
    }
    return this.run(context, async (tx, c, asOf) => {
      const owned = await tx.workspace.findMany({
        where: { ownerUserId: c.userId, kind: { in: ['GROUP', 'BUSINESS'] } },
        orderBy: { id: 'asc' },
        select: { id: true },
      });
      if ([...proposals.keys()].some((id) => !owned.some((w) => w.id === id)))
        throw new NotFoundException();
      const workspaces = [];
      // Actor first; workspace advisory/row locks in canonical UUID order.
      for (const w of owned)
        workspaces.push(
          await this.ownership.preparation(
            tx,
            c,
            w.id,
            proposals.get(w.id),
            asOf,
          ),
        );
      return {
        contractVersion: R01_CONTRACT,
        assessedAt: asOf.toISOString(),
        assessment: 'INFORMATION_ONLY',
        executionEnabled: false,
        deactivationAuthorized: false,
        requiresFinalTransactionRecheck: true,
        workspaces,
      };
    });
  }
  transfer(context: CustomerContext, workspaceId: string, transferId: string) {
    const w = this.uuid(workspaceId),
      t = this.uuid(transferId);
    return this.run(context, (tx, c, asOf) =>
      this.ownership.ownTransferPreparation(tx, c, w, t, asOf),
    );
  }
}
