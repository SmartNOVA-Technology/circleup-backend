import {
  Injectable,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../database/database.module.js';
import { WorkspaceAccess } from '../workspaces/access.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import type {
  Prisma,
  PrivacyReviewRequest,
} from '../../generated/prisma/client.js';
import type {
  CreatePrivacyReviewInput,
  PrivacyReviewPageInput,
} from './dto.js';
import { CONTRACT_VERSION, intentDigest, REVIEW_NOTICE } from './policy.js';
@Injectable()
export class PrivacyReviewService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
    private readonly config: ConfigService,
  ) {}
  async run<T>(
    c: CustomerContext,
    read: boolean,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (!this.config.get<boolean>('PRIVACY_REVIEW_SYNTHETIC_ENABLED'))
      throw new ServiceUnavailableException();
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(
          async (tx) => {
            await this.access.actor(tx, c);
            return fn(tx);
          },
          {
            maxWait: 5000,
            timeout: 15000,
            ...(read ? { isolationLevel: 'RepeatableRead' as const } : {}),
          },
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
          !(e.code === 'P2010' && (sql === '40P01' || sql === '40001'))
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
  audit(
    tx: Prisma.TransactionClient,
    c: CustomerContext,
    action: string,
    id: string,
    creation = false,
  ) {
    return tx.auditEvent.create({
      data: {
        actorUserId: c.userId,
        entityType:
          creation ||
          ['PRIVACY_REVIEW_READ', 'PRIVACY_REVIEW_REPLAYED'].includes(action)
            ? 'PrivacyReviewRequest'
            : 'PrivacyReviewSelf',
        entityId: id,
        action,
        ...(creation ? { toStatus: 'RECEIVED' } : {}),
        metadata: {
          contractVersion: CONTRACT_VERSION,
          ...(creation ? { version: 1 } : {}),
        },
      },
    });
  }
  view(r: PrivacyReviewRequest) {
    return {
      id: r.id,
      kind: r.kind,
      status: r.status,
      version: r.version,
      createdAt: r.createdAt.toISOString(),
      accountUnchanged: true,
      executionEnabled: false,
      noticeCode: 'REVIEW_INTAKE_ONLY',
      notice: REVIEW_NOTICE,
    };
  }
  create(c: CustomerContext, input: CreatePrivacyReviewInput) {
    return this.run(c, false, async (tx) => {
      const key = input.clientRequestId.toLowerCase(),
        digest = intentDigest(c.userId, input.kind);
      const old = await tx.privacyReviewRequest.findFirst({
        where: { subjectUserId: c.userId, clientRequestId: key },
      });
      if (old) {
        if (
          old.subjectUserId !== c.userId ||
          old.kind !== input.kind ||
          old.intentDigest !== digest ||
          old.contractVersion !== CONTRACT_VERSION ||
          old.status !== 'RECEIVED' ||
          old.version !== 1
        )
          throw new ConflictException();
        await this.audit(tx, c, 'PRIVACY_REVIEW_REPLAYED', old.id);
        return { created: false, receipt: this.view(old) };
      }
      const id = randomUUID();
      const audit = await this.audit(
        tx,
        c,
        'PRIVACY_REVIEW_RECEIVED',
        id,
        true,
      );
      const row = await tx.privacyReviewRequest.create({
        data: {
          id,
          subjectUserId: c.userId,
          clientRequestId: key,
          kind: input.kind,
          intentDigest: digest,
          creationAuditId: audit.id,
        },
      });
      return { created: true, receipt: this.view(row) };
    });
  }
  list(c: CustomerContext, p: PrivacyReviewPageInput) {
    return this.run(c, true, async (tx) => {
      if (
        p.cursor &&
        !(await tx.privacyReviewRequest.findFirst({
          where: { id: p.cursor.toLowerCase(), subjectUserId: c.userId },
          select: { id: true },
        }))
      )
        throw new NotFoundException();
      const rows = await tx.privacyReviewRequest.findMany({
        where: {
          subjectUserId: c.userId,
          ...(p.cursor ? { id: { gt: p.cursor.toLowerCase() } } : {}),
        },
        orderBy: { id: 'asc' },
        take: p.limit + 1,
      });
      const items = rows.slice(0, p.limit).map((r) => this.view(r));
      await this.audit(tx, c, 'PRIVACY_REVIEW_LISTED', c.userId);
      return {
        items,
        nextCursor: rows.length > p.limit ? items.at(-1)!.id : null,
      };
    });
  }
  get(c: CustomerContext, id: string) {
    return this.run(c, true, async (tx) => {
      const row = await tx.privacyReviewRequest.findFirst({
        where: { subjectUserId: c.userId, id: id.toLowerCase() },
      });
      if (!row) throw new NotFoundException();
      await this.audit(tx, c, 'PRIVACY_REVIEW_READ', row.id);
      return this.view(row);
    });
  }
  dependencies(c: CustomerContext) {
    return this.run(c, true, async (tx) => {
      const [summary] = await tx.$queryRaw<
        Array<{
          asOf: Date;
          personalWorkspacePresent: boolean;
          sharedWorkspaceOwner: boolean;
          activeWorkspaceMembership: boolean;
          pendingOwnershipAction: boolean;
          pendingAssistanceParticipation: boolean;
        }>
      >`
        SELECT date_trunc('milliseconds',CURRENT_TIMESTAMP) AS "asOf",
          EXISTS(SELECT 1 FROM "Workspace" WHERE "ownerUserId"=${c.userId}::uuid AND kind='PERSONAL') AS "personalWorkspacePresent",
          EXISTS(SELECT 1 FROM "Workspace" WHERE "ownerUserId"=${c.userId}::uuid AND kind IN ('GROUP','BUSINESS')) AS "sharedWorkspaceOwner",
          EXISTS(SELECT 1 FROM "WorkspaceMember" m JOIN "Workspace" w ON w.id=m."workspaceId" WHERE m."userId"=${c.userId}::uuid AND m.status='ACTIVE' AND w.status='ACTIVE' AND w."deletedAt" IS NULL) AS "activeWorkspaceMembership",
          EXISTS(SELECT 1 FROM "OwnershipTransfer" t JOIN "Workspace" w ON w.id=t."workspaceId" JOIN "WorkspaceMember" m ON m."workspaceId"=w.id AND m."userId"=${c.userId}::uuid WHERE (t."fromUserId"=${c.userId}::uuid OR t."toUserId"=${c.userId}::uuid) AND t.status='PENDING' AND t."expiresAt">CURRENT_TIMESTAMP AND m.status='ACTIVE' AND w.status='ACTIVE' AND w."deletedAt" IS NULL) AS "pendingOwnershipAction",
          EXISTS(SELECT 1 FROM "TaskAssistanceRequest" a JOIN "Task" t ON t.id=a."taskId" AND t."workspaceId"=a."workspaceId" JOIN "Plan" p ON p.id=t."planId" AND p."workspaceId"=t."workspaceId" JOIN "Workspace" w ON w.id=a."workspaceId" JOIN "WorkspaceMember" m ON m."workspaceId"=w.id AND m."userId"=${c.userId}::uuid WHERE (a."requestedByUserId"=${c.userId}::uuid OR a."helperUserId"=${c.userId}::uuid) AND a.status IN ('PENDING_HELPER','PENDING_APPROVAL') AND m.status='ACTIVE' AND w.status='ACTIVE' AND w."deletedAt" IS NULL AND p."archivedAt" IS NULL AND p."deletedAt" IS NULL AND t."deletedAt" IS NULL) AS "pendingAssistanceParticipation"`;
      await this.audit(tx, c, 'PRIVACY_DEPENDENCIES_READ', c.userId);
      return {
        ...summary,
        asOf: summary.asOf.toISOString(),
        accountStatus: 'ACTIVE',
        accountUnchanged: true,
        executionEnabled: false,
        assessment: 'INFORMATION_ONLY',
        coverage: 'SELF_RELATIONSHIPS_ONLY',
        reviewRequired: true,
      };
    });
  }
}
