import { LifecycleCompatibility } from '../../database/lifecycle-compatibility.js';
import {
  authorizeExistingContext,
  supportedWorkspace,
} from '../../database/lifecycle-policy.js';
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
export const WORKSPACE_POLICY = {
  details: ['OWNER', 'ADMIN'],
  invitations: ['OWNER', 'ADMIN'],
  roles: ['OWNER'],
  lifecycle: ['OWNER'],
  transfer: ['OWNER'],
} as const;
export const workspaceSelect = {
  id: true,
  kind: true,
  status: true,
  name: true,
  description: true,
  ownerUserId: true,
  version: true,
  archivedAt: true,
  deletedAt: true,
  createdAt: true,
} as const;
export const memberSelect = {
  id: true,
  userId: true,
  role: true,
  joinedAt: true,
  user: {
    select: {
      deletedAt: true,
      profile: { select: { displayName: true, deletedAt: true } },
    },
  },
} as const;
export function memberView(m: {
  id: string;
  userId: string;
  role: string;
  joinedAt: Date;
  user: {
    deletedAt: Date | null;
    profile: { displayName: string; deletedAt: Date | null } | null;
  };
}) {
  return {
    id: m.id,
    userId: m.userId,
    role: m.role,
    joinedAt: m.joinedAt,
    displayName:
      !m.user.deletedAt && !m.user.profile?.deletedAt
        ? (m.user.profile?.displayName ?? null)
        : null,
  };
}
@Injectable()
export class WorkspaceAccess {
  constructor(readonly compatibility: LifecycleCompatibility) {}
  async actor(tx: Prisma.TransactionClient, context: CustomerContext) {
    // NO KEY UPDATE serializes credential/status changes while permitting other users' FK checks.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${context.userId}::uuid FOR NO KEY UPDATE`;
    const session = await tx.session.findUnique({
      where: { id: context.sessionId },
      include: {
        user: {
          select: {
            id: true,
            emailNormalized: true,
            status: true,
            emailVerifiedAt: true,
            deletedAt: true,
          },
        },
      },
    });
    if (
      !session ||
      session.userId !== context.userId ||
      session.revokedAt ||
      session.rotatedAt ||
      session.expiresAt <= new Date() ||
      session.user.status !== 'ACTIVE' ||
      !session.user.emailVerifiedAt ||
      session.user.deletedAt
    )
      throw new UnauthorizedException();
    const compatibility = await this.compatibility.account(tx, context.userId);
    if (
      compatibility &&
      !authorizeExistingContext(compatibility, {
        ...session,
        expectedSessionId: context.sessionId,
      })
    )
      throw new UnauthorizedException();
    return session.user;
  }
  async lock(tx: Prisma.TransactionClient, id: string) {
    // Same advisory namespace and ordering as the established PostgreSQL ownership triggers.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('workspace:' || ${id}::uuid::text,0))::text`;
    await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id=${id}::uuid FOR UPDATE`;
  }
  async scope(
    tx: Prisma.TransactionClient,
    context: CustomerContext,
    id: string,
    mode: 'read' | 'active' | 'lifecycle' = 'active',
  ) {
    await this.lock(tx, id);
    const workspace = await tx.workspace.findUnique({
      where: { id },
      select: workspaceSelect,
    });
    const member = await tx.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId: id, userId: context.userId },
      },
    });
    if (
      !workspace ||
      !supportedWorkspace(workspace.status) ||
      !member ||
      member.status !== 'ACTIVE' ||
      (workspace.status === 'DELETED' && mode !== 'lifecycle')
    )
      throw new NotFoundException();
    const workspaceCompatibility = await this.compatibility.workspace(tx, id);
    if (mode === 'active' && workspace.status !== 'ACTIVE')
      throw new ConflictException();
    if (workspaceCompatibility) {
      const account = await this.compatibility.readAccountCompatibility(
        tx,
        context.userId,
      );
      const session = await tx.session.findUnique({
        where: { id: context.sessionId },
      });
      if (
        !session ||
        !authorizeExistingContext(
          account,
          { ...session, expectedSessionId: context.sessionId },
          {
            ...workspaceCompatibility,
            expectedWorkspaceId: id.toLowerCase(),
            membership: member,
          },
          mode === 'active' ? 'WRITE' : mode === 'read' ? 'READ' : 'RESTORE',
        )
      )
        throw new UnauthorizedException();
    }
    return { workspace, member };
  }
  role(role: string, permission: keyof typeof WORKSPACE_POLICY) {
    const allowed: readonly string[] = WORKSPACE_POLICY[permission];
    if (!allowed.includes(role)) throw new ForbiddenException();
  }
  shared(kind: string) {
    if (kind !== 'GROUP' && kind !== 'BUSINESS') throw new ForbiddenException();
  }
  async eligibleMember(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    userId: string,
  ) {
    const member = await tx.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      include: {
        user: {
          select: {
            id: true,
            emailNormalized: true,
            status: true,
            emailVerifiedAt: true,
            deletedAt: true,
          },
        },
      },
    });
    if (
      !member ||
      member.status !== 'ACTIVE' ||
      member.user.status !== 'ACTIVE' ||
      !member.user.emailVerifiedAt ||
      member.user.deletedAt
    )
      throw new ConflictException();
    return member;
  }
}
