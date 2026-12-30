import { writeRecipient } from '../notifications/writer.js';
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import type {
  Prisma,
  ModerationCase,
  ModerationDecision,
  ModerationAppeal,
  ModerationAction,
} from '../../generated/prisma/client.js';
import { DatabaseService } from '../../database/database.module.js';
import { WorkspaceAccess } from '../workspaces/access.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import type { ManagementContext } from '../management-auth/management-auth.service.js';
import {
  MANAGEMENT_POLICY,
  type ManagementPermission,
} from '../management-auth/guards.js';
import { normalizeText } from '../chat/policy.js';
import { dbTime } from '../chat/chat.service.js';
import {
  lockCaseContext,
  availableContext,
  reportedText,
  source,
  type CaseData,
} from './source.js';
import {
  messageCase,
  commentCase,
  moderationNotice,
  appealRoles,
} from './writer.js';
import type {
  MetadataQuery,
  CaseIntakeInput,
  DecisionInput,
  EscalateInput,
  AppealCreateInput,
  AppealAssignmentInput,
  AppealDecisionInput,
  OwnCasePageInput,
} from './dto.js';
const metadataSelect = {
  id: true,
  kind: true,
  status: true,
  version: true,
  createdAt: true,
  updatedAt: true,
} as const;
const meta = (r: ModerationCase) => ({
  id: r.id,
  kind: r.kind,
  status: r.status,
  version: r.version,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});
const decisionView = (
  r: Pick<
    ModerationDecision,
    'id' | 'action' | 'createdAt' | 'originalDecisionId'
  >,
) => ({
  id: r.id,
  action: r.action,
  createdAt: r.createdAt,
  originalDecisionId: r.originalDecisionId,
});
const appealView = (
  a: Pick<
    ModerationAppeal,
    | 'id'
    | 'originalDecisionId'
    | 'party'
    | 'status'
    | 'version'
    | 'createdAt'
    | 'resolvedAt'
  >,
) => ({
  id: a.id,
  decisionId: a.originalDecisionId,
  party: a.party,
  status: a.status,
  version: a.version,
  createdAt: a.createdAt,
  resolvedAt: a.resolvedAt,
});
const eligible = {
  status: 'ACTIVE' as const,
  role: { in: ['SUPER_ADMIN', 'ADMIN'] as ('SUPER_ADMIN' | 'ADMIN')[] },
  emailVerifiedAt: { not: null },
  mfaEnrolledAt: { not: null },
  mustChangePassword: false,
  disabledAt: null,
};
@Injectable()
export class ModerationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
  ) {}
  async audit(
    tx: Prisma.TransactionClient,
    c: ManagementContext,
    action: string,
    purposeCode: string,
    id?: string,
    outcome = 'SUCCESS',
    extra: Prisma.InputJsonObject = {},
  ) {
    return tx.managementAuditEvent.create({
      data: {
        actorStaffId: c.staffId,
        action,
        targetType: id ? 'ModerationCase' : 'ModerationQueue',
        targetId: id,
        purposeCode,
        outcome,
        safeMetadata: { sessionId: c.sessionId, ...extra },
      },
    });
  }
  async staff(
    tx: Prisma.TransactionClient,
    c: ManagementContext,
    p: ManagementPermission,
  ) {
    await tx.$queryRaw`SELECT id FROM "ManagementStaff" WHERE id=${c.staffId}::uuid FOR SHARE`;
    await tx.$queryRaw`SELECT id FROM "ManagementMfaFactor" WHERE "staffId"=${c.staffId}::uuid AND "enabledAt" IS NOT NULL AND "revokedAt" IS NULL FOR SHARE`;
    const now = await dbTime(tx);
    const s = await tx.managementSession.findUnique({
      where: { id: c.sessionId },
      include: {
        staff: {
          select: {
            role: true,
            status: true,
            emailVerifiedAt: true,
            mfaEnrolledAt: true,
            mustChangePassword: true,
            disabledAt: true,
          },
        },
      },
    });
    if (
      !s ||
      s.staffId !== c.staffId ||
      s.tokenFamilyId !== c.familyId ||
      s.revokedAt ||
      s.rotatedAt ||
      s.expiresAt <= now ||
      s.mfaVerifiedAt > now ||
      s.staff.status !== 'ACTIVE' ||
      !s.staff.emailVerifiedAt ||
      !s.staff.mfaEnrolledAt ||
      s.staff.mustChangePassword ||
      s.staff.disabledAt ||
      !(await tx.managementMfaFactor.findFirst({
        where: {
          staffId: c.staffId,
          enabledAt: { not: null, lte: now },
          revokedAt: null,
        },
      }))
    )
      throw new UnauthorizedException();
    const permissions: readonly string[] = MANAGEMENT_POLICY[s.staff.role];
    if (s.staff.role !== c.role || !permissions.includes(p))
      throw new ForbiddenException();
    return now;
  }
  async run<T>(
    c: ManagementContext,
    p: ManagementPermission,
    purpose: string,
    id: string | undefined,
    fn: (tx: Prisma.TransactionClient, now: Date) => Promise<T>,
  ): Promise<T> {
    for (let n = 0; ; n++)
      try {
        return await this.db.$transaction(
          async (tx) => fn(tx, await this.staff(tx, c, p)),
          { maxWait: 5000, timeout: 15000 },
        );
      } catch (error) {
        const e = error as {
          code?: string;
          meta?: { driverAdapterError?: { cause?: { originalCode?: string } } };
        };
        const sql = e.meta?.driverAdapterError?.cause?.originalCode;
        if (
          (e.code === 'P2034' ||
            (e.code === 'P2010' && ['40P01', '40001'].includes(sql ?? ''))) &&
          n < 2
        )
          continue;
        await this.db.managementAuditEvent.create({
          data: {
            actorStaffId: c.staffId,
            action: 'MODERATION_ACCESS_DENIED',
            targetType: id ? 'ModerationCase' : 'ModerationQueue',
            targetId: id,
            purposeCode: purpose,
            outcome: 'DENIED',
            safeMetadata: { permission: p },
          },
        });
        if (
          e.code === 'P2002' ||
          e.code === 'P2034' ||
          ['23514', '23505', '40001', '40P01'].includes(sql ?? '')
        )
          throw new ConflictException();
        throw error;
      }
  }
  async lock(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM "ModerationCase" WHERE id=${id}::uuid FOR UPDATE`;
    const row = await tx.moderationCase.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();
    return row;
  }
  queue(c: ManagementContext, q: MetadataQuery) {
    return this.run(
      c,
      'moderation:metadata',
      q.purposeCode,
      undefined,
      async (tx) => {
        const cursor = q.cursor
          ? await tx.moderationCase.findUnique({
              where: { id: q.cursor },
              select: { createdAt: true, id: true },
            })
          : null;
        if (q.cursor && !cursor) throw new NotFoundException();
        const rows = await tx.moderationCase.findMany({
          where: {
            ...(q.status ? { status: q.status } : {}),
            ...(cursor
              ? {
                  OR: [
                    { createdAt: { gt: cursor.createdAt } },
                    { createdAt: cursor.createdAt, id: { gt: cursor.id } },
                  ],
                }
              : {}),
          },
          select: metadataSelect,
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take: q.limit + 1,
        });
        await this.audit(tx, c, 'MODERATION_QUEUE_ACCESSED', q.purposeCode);
        return {
          items: rows.slice(0, q.limit),
          nextCursor: rows.length > q.limit ? rows[q.limit - 1]!.id : null,
        };
      },
    );
  }
  metadata(c: ManagementContext, id: string, purpose: string) {
    return this.run(c, 'moderation:metadata', purpose, id, async (tx) => {
      const row = await tx.moderationCase.findUnique({
        where: { id },
        select: metadataSelect,
      });
      if (!row) throw new NotFoundException();
      await this.audit(tx, c, 'MODERATION_METADATA_ACCESSED', purpose, id);
      return row;
    });
  }
  metrics(c: ManagementContext, purpose: string) {
    return this.run(
      c,
      'moderation:metadata',
      purpose,
      undefined,
      async (tx) => {
        const rows = await tx.moderationCase.groupBy({
          by: ['kind', 'status'],
          _count: { _all: true },
        });
        await this.audit(tx, c, 'MODERATION_METRICS_ACCESSED', purpose);
        return {
          items: rows.map((r) => ({
            kind: r.kind,
            status: r.status,
            count: r._count._all,
          })),
        };
      },
    );
  }
  intake(c: ManagementContext, b: CaseIntakeInput) {
    return this.run(
      c,
      'moderation:intake',
      b.purposeCode,
      undefined,
      async (tx) => {
        const row = await (b.source === 'MESSAGE'
          ? messageCase(tx, b.reportId)
          : commentCase(tx, b.reportId));
        await this.audit(
          tx,
          c,
          'MODERATION_CASE_INTAKE',
          b.purposeCode,
          row.id,
        );
        return meta(row);
      },
    );
  }
  async evidenceView(
    tx: Prisma.TransactionClient,
    row: CaseData,
    appeal?: ModerationAppeal,
  ) {
    await availableContext(tx, row, false, this.access.compatibility);
    const s = source(row);
    const decisions = await tx.moderationDecision.findMany({
      where: { caseId: row.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return {
      caseId: row.id,
      kind: row.kind,
      sourceId: s.id,
      reportedVersion: s.reportedVersion,
      currentVersion: s.version,
      currentStatus: s.status,
      reportedText: await reportedText(tx, row),
      reportReason: s.reportReason,
      decisions: decisions.map((d) => ({
        ...decisionView(d),
        rationale: d.rationale,
        actorStaffId: d.actorStaffId,
        actorUserId: d.actorUserId,
      })),
      appeal: appeal
        ? {
            ...appealView(appeal),
            reason: appeal.reason,
            assignedReviewerStaffId: appeal.assignedReviewerStaffId,
          }
        : null,
    };
  }
  evidence(c: ManagementContext, id: string, purpose: string) {
    return this.run(c, 'moderation:evidence', purpose, id, async (tx) => {
      const row = await lockCaseContext(tx, this.access, id);
      const view = await this.evidenceView(tx, row);
      await this.audit(
        tx,
        c,
        'MODERATION_EVIDENCE_ACCESSED',
        purpose,
        id,
        undefined,
        { sourceVersion: view.reportedVersion },
      );
      return view;
    });
  }
  async prior(
    tx: Prisma.TransactionClient,
    c: ManagementContext,
    row: ModerationCase,
    b: {
      clientDecisionId: string;
      rationale: string;
      purposeCode: string;
      version?: number;
      caseVersion?: number;
      targetVersion?: number;
    },
    action: ModerationAction,
    originalDecisionId: string | null = null,
  ) {
    const old = await tx.moderationDecision.findUnique({
      where: { clientDecisionId: b.clientDecisionId },
    });
    if (
      old &&
      (old.caseVersionBefore !== (b.caseVersion ?? b.version) ||
        (b.targetVersion !== undefined &&
          old.targetVersionBefore !== null &&
          old.targetVersionBefore !== b.targetVersion) ||
        old.caseId !== row.id ||
        old.actorStaffId !== c.staffId ||
        old.rationale !== normalizeText(b.rationale) ||
        old.action !== action ||
        old.purposeCode !== b.purposeCode ||
        old.originalDecisionId !== originalDecisionId)
    )
      throw new ConflictException();
    return old;
  }
  async append(
    tx: Prisma.TransactionClient,
    c: ManagementContext,
    row: ModerationCase,
    b: {
      clientDecisionId: string;
      rationale: string;
      purposeCode: string;
      version?: number;
      caseVersion?: number;
      targetVersion?: number;
    },
    action: ModerationAction,
    fields: Partial<
      Pick<
        ModerationDecision,
        | 'originalDecisionId'
        | 'beforeStatus'
        | 'afterStatus'
        | 'targetVersionBefore'
        | 'targetVersionAfter'
      >
    > = {},
  ) {
    return tx.moderationDecision.create({
      data: {
        caseId: row.id,
        caseVersionBefore: row.version,
        actorStaffId: c.staffId,
        action,
        rationale: normalizeText(b.rationale),
        purposeCode: b.purposeCode,
        clientDecisionId: b.clientDecisionId,
        ...fields,
      },
    });
  }
  escalate(c: ManagementContext, id: string, b: EscalateInput) {
    return this.run(c, 'moderation:escalate', b.purposeCode, id, async (tx) => {
      const row = await this.lock(tx, id);
      const old = await this.prior(tx, c, row, b, 'ESCALATE');
      if (old) return decisionView(old);
      if (row.version !== b.version) throw new ConflictException();
      const d = await this.append(tx, c, row, b, 'ESCALATE');
      await tx.moderationCase.update({
        where: { id },
        data: { status: 'ESCALATED', version: { increment: 1 } },
      });
      await this.audit(
        tx,
        c,
        'MODERATION_CASE_ESCALATED',
        b.purposeCode,
        id,
        undefined,
        { decisionId: d.id },
      );
      return decisionView(d);
    });
  }
  async changeContent(
    tx: Prisma.TransactionClient,
    c: ManagementContext,
    row: CaseData,
    action: 'HIDE' | 'UNHIDE',
    version: number | undefined,
    purpose = 'MODERATION_DECISION',
  ) {
    const s = source(row);
    const text = await reportedText(tx, row);
    if (
      !text ||
      text !== s.text ||
      version === undefined ||
      s.version !== version ||
      s.status === 'DELETED' ||
      s.status === (action === 'HIDE' ? 'MODERATED' : 'ACTIVE')
    )
      throw new ConflictException();
    const afterStatus =
      action === 'HIDE' ? ('MODERATED' as const) : ('ACTIVE' as const);
    if (row.kind === 'TASK_COMMENT')
      await tx.taskComment.update({
        where: { id: s.id, version },
        data: {
          moderatedAt: action === 'HIDE' ? await dbTime(tx) : null,
          version: { increment: 1 },
        },
      });
    else
      await tx.chatMessage.update({
        where: { id: s.id, version },
        data: { status: afterStatus, version: { increment: 1 } },
      });
    const audit = await this.audit(
      tx,
      c,
      'MODERATION_CONTENT_CHANGED',
      purpose,
      row.id,
      undefined,
      {
        sourceId: s.id,
        beforeVersion: version,
        afterVersion: version + 1,
        action,
      },
    );
    if (row.kind !== 'TASK_COMMENT')
      await tx.outboxEvent.create({
        data: {
          kind:
            row.kind === 'DIRECT_MESSAGE'
              ? 'DM_MESSAGE_UPDATED'
              : 'CHAT_MODERATION_DECIDED',
          safePayload: {
            entityId: s.id,
            eventId: audit.id,
            ...(s.conversationId
              ? { conversationId: s.conversationId }
              : { workspaceId: s.workspaceId! }),
          },
        },
      });
    return {
      beforeStatus: s.status,
      afterStatus,
      targetVersionBefore: version,
      targetVersionAfter: version + 1,
    };
  }
  decide(c: ManagementContext, id: string, b: DecisionInput) {
    return this.run(c, 'moderation:decide', b.purposeCode, id, async (tx) => {
      const row = await lockCaseContext(tx, this.access, id);
      const old = await this.prior(tx, c, row, b, b.action);
      if (old) return decisionView(old);
      if (row.version !== b.version) throw new ConflictException();
      await availableContext(tx, row, true, this.access.compatibility);
      if (!(await reportedText(tx, row)))
        throw new ConflictException('Reported text unavailable');
      const pending = await tx.moderationAppeal.count({
        where: { caseId: id, status: 'PENDING' },
      });
      if (pending && ['DISMISS', 'RESOLVE'].includes(b.action))
        throw new ConflictException();
      let fields = {};
      if (b.action === 'HIDE' || b.action === 'UNHIDE')
        fields = await this.changeContent(
          tx,
          c,
          row,
          b.action,
          b.targetVersion,
        );
      const d = await this.append(tx, c, row, b, b.action, fields);
      await tx.moderationCase.update({
        where: { id },
        data: {
          status: ['DISMISS', 'RESOLVE'].includes(b.action)
            ? 'RESOLVED'
            : pending
              ? 'APPEALED'
              : 'OPEN',
          version: { increment: 1 },
        },
      });
      if (['DISMISS', 'RESOLVE'].includes(b.action)) {
        if (row.messageReportId)
          await tx.chatMessageReport.update({
            where: { id: row.messageReportId },
            data: { status: 'CLOSED' },
          });
        else
          await tx.taskCommentReport.update({
            where: { id: row.commentReportId! },
            data: { status: 'CLOSED' },
          });
      }
      await this.audit(
        tx,
        c,
        'MODERATION_DECISION_CREATED',
        b.purposeCode,
        id,
        undefined,
        { decisionId: d.id, reportedVersion: source(row).reportedVersion },
      );
      await moderationNotice(tx, row, 'MODERATION_DECISION_NOTICE', d.id);
      return decisionView(d);
    });
  }
  async eligibleReviewers(
    tx: Prisma.TransactionClient,
    original: Pick<ModerationDecision, 'actorStaffId'>,
    id?: string,
  ) {
    return tx.managementStaff.findMany({
      where: {
        ...eligible,
        ...(id ? { id } : {}),
        NOT: original.actorStaffId ? { id: original.actorStaffId } : undefined,
        factors: {
          some: {
            enabledAt: { not: null, lte: await dbTime(tx) },
            revokedAt: null,
          },
        },
      },
      select: { id: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 1,
    });
  }
  async ownView(
    tx: Prisma.TransactionClient,
    row: ModerationCase,
    userId: string,
  ) {
    const decisions = await tx.moderationDecision.findMany({
      where: { caseId: row.id },
      select: {
        id: true,
        action: true,
        createdAt: true,
        originalDecisionId: true,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const appeals = await tx.moderationAppeal.findMany({
      where: { caseId: row.id, appellantUserId: userId },
      select: {
        id: true,
        originalDecisionId: true,
        party: true,
        status: true,
        version: true,
        createdAt: true,
        resolvedAt: true,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return {
      ...meta(row),
      decisions: decisions.map((d) => ({
        ...decisionView(d),
        appealableAs: appealRoles(row, d, userId).filter(
          (p) =>
            !appeals.some(
              (a) => a.originalDecisionId === d.id && a.party === p,
            ),
        ),
      })),
      appeals: appeals.map(appealView),
    };
  }
  ownCases(c: CustomerContext, q: OwnCasePageInput) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, c);
      const own = {
        OR: [{ subjectUserId: c.userId }, { reporterUserId: c.userId }],
      };
      const cursor = q.cursor
        ? await tx.moderationCase.findFirst({ where: { id: q.cursor, ...own } })
        : null;
      if (q.cursor && !cursor) throw new NotFoundException();
      const rows = await tx.moderationCase.findMany({
        where: {
          AND: [
            own,
            ...(cursor
              ? [
                  {
                    OR: [
                      { createdAt: { gt: cursor.createdAt } },
                      { createdAt: cursor.createdAt, id: { gt: cursor.id } },
                    ],
                  },
                ]
              : []),
          ],
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: q.limit + 1,
      });
      await this.userAudit(
        tx,
        c,
        'MODERATION_OWN_CASES_ACCESSED',
        c.userId,
        'User',
      );
      return {
        items: await Promise.all(
          rows.slice(0, q.limit).map((r) => this.ownView(tx, r, c.userId)),
        ),
        nextCursor: rows.length > q.limit ? rows[q.limit - 1]!.id : null,
      };
    });
  }
  ownCase(c: CustomerContext, id: string) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, c);
      const row = await tx.moderationCase.findFirst({
        where: {
          id,
          OR: [{ subjectUserId: c.userId }, { reporterUserId: c.userId }],
        },
      });
      if (!row) throw new NotFoundException();
      await this.userAudit(tx, c, 'MODERATION_OWN_CASE_ACCESSED', id);
      return this.ownView(tx, row, c.userId);
    });
  }
  userAudit(
    tx: Prisma.TransactionClient,
    c: CustomerContext,
    action: string,
    id: string,
    entityType = 'ModerationCase',
  ) {
    return tx.auditEvent.create({
      data: {
        actorUserId: c.userId,
        action,
        entityType,
        entityId: id,
      },
    });
  }
  appeal(c: CustomerContext, id: string, b: AppealCreateInput) {
    return this.db.$transaction(
      async (tx) => {
        await this.access.actor(tx, c);
        const row = await this.lock(tx, id);
        if (row.subjectUserId !== c.userId && row.reporterUserId !== c.userId)
          throw new NotFoundException();
        const d = await tx.moderationDecision.findFirst({
          where: { id: b.decisionId, caseId: id },
          select: { id: true, action: true, actorStaffId: true },
        });
        if (!d || !appealRoles(row, d, c.userId).includes(b.party))
          throw new ForbiddenException();
        const reason = normalizeText(b.reason);
        const old = await tx.moderationAppeal.findUnique({
          where: {
            originalDecisionId_appellantUserId_party: {
              originalDecisionId: d.id,
              appellantUserId: c.userId,
              party: b.party,
            },
          },
        });
        if (old) {
          if (old.reason !== reason) throw new ConflictException();
          return appealView(old);
        }
        const reviewer = (await this.eligibleReviewers(tx, d))[0];
        const appeal = await tx.moderationAppeal.create({
          data: {
            caseId: id,
            originalDecisionId: d.id,
            appellantUserId: c.userId,
            party: b.party,
            reason,
            assignedReviewerStaffId: reviewer?.id,
          },
        });
        await tx.moderationCase.update({
          where: { id },
          data: {
            status: reviewer ? 'APPEALED' : 'ESCALATED',
            version: { increment: 1 },
          },
        });
        await this.userAudit(
          tx,
          c,
          'MODERATION_APPEAL_CREATED',
          appeal.id,
          'ModerationAppeal',
        );
        const event = await tx.outboxEvent.create({
          data: {
            kind: 'MODERATION_APPEAL_CREATED',
            safePayload: { caseId: id, entityId: appeal.id },
          },
        });
        await writeRecipient(
          tx,
          event.id,
          c.userId,
          'MODERATION_APPEAL_CREATED',
          null,
          appeal.id,
        );
        return appealView(appeal);
      },
      { maxWait: 5000, timeout: 15000 },
    );
  }
  async reviewable(
    tx: Prisma.TransactionClient,
    c: ManagementContext,
    id: string,
    a: string,
  ) {
    const appeal = await tx.moderationAppeal.findFirst({
      where: { id: a, caseId: id },
      include: { originalDecision: true },
    });
    if (!appeal) throw new NotFoundException();
    if (
      appeal.originalDecision.actorStaffId === c.staffId ||
      appeal.assignedReviewerStaffId !== c.staffId
    )
      throw new ForbiddenException();
    return appeal;
  }
  appealEvidence(c: ManagementContext, id: string, a: string, purpose: string) {
    return this.run(c, 'moderation:appeals', purpose, id, async (tx) => {
      await this.reviewable(tx, c, id, a);
      const row = await lockCaseContext(tx, this.access, id);
      const appeal = await this.reviewable(tx, c, id, a);
      const view = await this.evidenceView(tx, row, appeal);
      await this.audit(
        tx,
        c,
        'MODERATION_APPEAL_EVIDENCE_ACCESSED',
        purpose,
        id,
        undefined,
        { appealId: a, decisionId: appeal.originalDecisionId },
      );
      return view;
    });
  }
  assign(
    c: ManagementContext,
    id: string,
    a: string,
    b: AppealAssignmentInput,
  ) {
    return this.run(c, 'moderation:appeals', b.purposeCode, id, async (tx) => {
      await this.lock(tx, id);
      const appeal = await tx.moderationAppeal.findFirst({
        where: { id: a, caseId: id },
        include: { originalDecision: true },
      });
      if (!appeal) throw new NotFoundException();
      if (appeal.status !== 'PENDING' || appeal.version !== b.version)
        throw new ConflictException();
      const selected = (
        await this.eligibleReviewers(
          tx,
          appeal.originalDecision,
          b.reviewerStaffId,
        )
      )[0];
      if (b.reviewerStaffId && !selected) throw new ForbiddenException();
      const next = await tx.moderationAppeal.update({
        where: { id: a },
        data: {
          assignedReviewerStaffId: selected?.id ?? null,
          version: { increment: 1 },
        },
      });
      await tx.moderationCase.update({
        where: { id },
        data: {
          status: selected ? 'APPEALED' : 'ESCALATED',
          version: { increment: 1 },
        },
      });
      await this.audit(
        tx,
        c,
        'MODERATION_APPEAL_ASSIGNED',
        b.purposeCode,
        id,
        undefined,
        { appealId: a, reviewerStaffId: selected?.id ?? null },
      );
      return {
        appealId: a,
        assignedReviewerStaffId: next.assignedReviewerStaffId,
        version: next.version,
        status: 'PENDING' as const,
      };
    });
  }
  resolveAppeal(
    c: ManagementContext,
    id: string,
    a: string,
    b: AppealDecisionInput,
  ) {
    return this.run(c, 'moderation:appeals', b.purposeCode, id, async (tx) => {
      if (!b.conflictFree) throw new ForbiddenException();
      await this.reviewable(tx, c, id, a);
      const row = await lockCaseContext(tx, this.access, id);
      const appeal = await this.reviewable(tx, c, id, a);
      const original = appeal.originalDecision;
      let action: ModerationAction = 'UPHOLD';
      if (b.outcome === 'REVERSE')
        action =
          appeal.party === 'AUTHOR'
            ? original.action === 'HIDE'
              ? 'UNHIDE'
              : 'HIDE'
            : original.action === 'UNHIDE'
              ? 'HIDE'
              : 'REOPEN';
      const old = await this.prior(tx, c, row, b, action, original.id);
      if (old) {
        if (appeal.resolutionDecisionId !== old.id)
          throw new ConflictException();
        return { appeal: appealView(appeal), decision: decisionView(old) };
      }
      if (
        appeal.status !== 'PENDING' ||
        appeal.version !== b.version ||
        row.version !== b.caseVersion
      )
        throw new ConflictException();
      await availableContext(
        tx,
        row,
        action === 'HIDE' || action === 'UNHIDE',
        this.access.compatibility,
      );
      if (!(await reportedText(tx, row)))
        throw new ConflictException('Reported text unavailable');
      let fields = {};
      if (action === 'HIDE' || action === 'UNHIDE') {
        const s = source(row);
        if (
          s.version !== original.targetVersionAfter ||
          s.status !== original.afterStatus
        )
          throw new ConflictException();
        fields = await this.changeContent(
          tx,
          c,
          row,
          action,
          s.version,
          b.purposeCode,
        );
      }
      const d = await this.append(tx, c, row, b, action, {
        ...fields,
        originalDecisionId: original.id,
      });
      const next = await tx.moderationAppeal.update({
        where: { id: a },
        data: {
          status: b.outcome === 'UPHOLD' ? 'UPHELD' : 'REVERSED',
          reviewerStaffId: c.staffId,
          resolutionDecisionId: d.id,
          resolvedAt: await dbTime(tx),
          version: { increment: 1 },
        },
      });
      const pending = await tx.moderationAppeal.count({
        where: { caseId: id, status: 'PENDING' },
      });
      await tx.moderationCase.update({
        where: { id },
        data: {
          status: pending
            ? 'APPEALED'
            : action === 'REOPEN'
              ? 'OPEN'
              : 'RESOLVED',
          version: { increment: 1 },
        },
      });
      await this.audit(
        tx,
        c,
        'MODERATION_APPEAL_DECIDED',
        b.purposeCode,
        id,
        undefined,
        {
          appealId: a,
          decisionId: d.id,
          originalDecisionId: original.id,
          conflictFree: true,
          outcome: b.outcome,
        },
      );
      await moderationNotice(tx, row, 'MODERATION_APPEAL_RESOLVED', d.id);
      return { appeal: appealView(next), decision: decisionView(d) };
    });
  }
}
