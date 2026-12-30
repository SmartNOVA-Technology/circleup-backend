import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ensureChatRoom } from '../chat/chat.service.js';
import { disclosure } from '../chat/policy.js';
import { DatabaseService } from '../../database/database.module.js';
import { WorkspaceAccess, workspaceSelect } from '../workspaces/access.js';
import { WorkspaceEvents } from '../workspaces/events.js';
import { EmailDelivery } from '../customer-auth/email.js';
import {
  normalizeEmail,
  opaqueToken,
  tokenHash,
} from '../customer-auth/crypto.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import type { PageInput } from '../workspaces/dto.js';
import { createLogger } from '../../common/logger.js';
const inviteSelect = {
  id: true,
  workspaceId: true,
  inviteeEmailNormalized: true,
  expiresAt: true,
  consumedAt: true,
  revokedAt: true,
} as const;
const view = (r: {
  id: string;
  workspaceId: string;
  inviteeEmailNormalized: string;
  expiresAt: Date;
  consumedAt: Date | null;
  revokedAt: Date | null;
}) => ({
  id: r.id,
  workspaceId: r.workspaceId,
  email: r.inviteeEmailNormalized,
  expiresAt: r.expiresAt,
  consumedAt: r.consumedAt,
  revokedAt: r.revokedAt,
});
@Injectable()
export class WorkspaceInvitationsService {
  private readonly logger = createLogger();
  constructor(
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
    private readonly events: WorkspaceEvents,
    private readonly email: EmailDelivery,
  ) {}
  async create(
    context: CustomerContext,
    workspaceId: string,
    emailInput: string,
    expiresAt: Date,
  ) {
    if (expiresAt <= new Date()) throw new ConflictException();
    const email = normalizeEmail(emailInput),
      raw = opaqueToken();
    const invitation = await this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const { workspace, member } = await this.access.scope(
        tx,
        context,
        workspaceId,
      );
      this.access.shared(workspace.kind);
      this.access.role(member.role, 'invitations');
      const target = await tx.user.findUnique({
        where: { emailNormalized: email },
        select: { id: true },
      });
      if (
        target &&
        (await tx.workspaceMember.findFirst({
          where: { workspaceId, userId: target.id, status: 'ACTIVE' },
          select: { id: true },
        }))
      )
        throw new ConflictException();
      const previous = await tx.workspaceInvitation.findFirst({
        where: {
          workspaceId,
          inviteeEmailNormalized: email,
          consumedAt: null,
          revokedAt: null,
        },
      });
      if (previous) {
        if (previous.expiresAt > new Date()) throw new ConflictException();
        await tx.workspaceInvitation.update({
          where: { id: previous.id },
          data: { revokedAt: new Date() },
        });
        await this.events.record(
          tx,
          workspaceId,
          context.userId,
          'WORKSPACE_INVITATION_EXPIRED',
          'WorkspaceInvitation',
          previous.id,
        );
      }
      const invite = await tx.workspaceInvitation.create({
        data: {
          workspaceId,
          inviteeEmailNormalized: email,
          issuedByUserId: context.userId,
          tokenHash: tokenHash(raw),
          expiresAt,
        },
        select: inviteSelect,
      });
      await this.events.record(
        tx,
        workspaceId,
        context.userId,
        'WORKSPACE_INVITATION_CREATED',
        'WorkspaceInvitation',
        invite.id,
      );
      return view(invite);
    });
    setImmediate(() => {
      void Promise.resolve()
        .then(() =>
          this.email.send({
            to: email,
            kind: 'WORKSPACE_INVITATION',
            token: raw,
          }),
        )
        .catch(() => this.logger.event('customer_email_delivery_failed'));
    });
    return invitation;
  }
  async list(context: CustomerContext, workspaceId: string, page: PageInput) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const { workspace, member } = await this.access.scope(
        tx,
        context,
        workspaceId,
        'read',
      );
      this.access.shared(workspace.kind);
      this.access.role(member.role, 'invitations');
      const rows = await tx.workspaceInvitation.findMany({
        where: {
          workspaceId,
          ...(page.cursor ? { id: { gt: page.cursor } } : {}),
        },
        orderBy: { id: 'asc' },
        take: page.limit + 1,
        select: inviteSelect,
      });
      const items = rows.slice(0, page.limit).map(view);
      return {
        items,
        nextCursor: rows.length > page.limit ? items.at(-1)!.id : null,
      };
    });
  }
  async revoke(context: CustomerContext, workspaceId: string, id: string) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const { workspace, member } = await this.access.scope(
        tx,
        context,
        workspaceId,
      );
      this.access.shared(workspace.kind);
      this.access.role(member.role, 'invitations');
      const invite = await tx.workspaceInvitation.findFirst({
        where: { id, workspaceId },
      });
      if (!invite) throw new NotFoundException();
      if (invite.consumedAt) throw new ConflictException();
      if (invite.revokedAt) return;
      await tx.workspaceInvitation.update({
        where: { id },
        data: { revokedAt: new Date() },
      });
      await this.events.record(
        tx,
        workspaceId,
        context.userId,
        'WORKSPACE_INVITATION_REVOKED',
        'WorkspaceInvitation',
        id,
      );
    });
  }
  private async resolve(
    context: CustomerContext,
    raw: string,
    accept: boolean,
    policyVersion?: number,
  ) {
    const initial = await this.db.workspaceInvitation.findUnique({
      where: { tokenHash: tokenHash(raw) },
      select: { workspaceId: true },
    });
    if (!initial) throw new NotFoundException();
    return this.db.$transaction(async (tx) => {
      const actor = await this.access.actor(tx, context);
      await this.access.lock(tx, initial.workspaceId);
      const invite = await tx.workspaceInvitation.findUnique({
        where: { tokenHash: tokenHash(raw) },
      });
      const workspace = await tx.workspace.findUnique({
        where: { id: initial.workspaceId },
        select: workspaceSelect,
      });
      if (
        !invite ||
        !workspace ||
        workspace.status !== 'ACTIVE' ||
        workspace.kind === 'PERSONAL' ||
        invite.consumedAt ||
        invite.revokedAt ||
        invite.expiresAt <= new Date() ||
        invite.inviteeEmailNormalized !== actor.emailNormalized
      )
        throw new NotFoundException();
      const chatRoom = await ensureChatRoom(tx, workspace.id);
      const acknowledgment = await tx.chatInvitationDisclosure.findUnique({
        where: {
          invitationId_userId: { invitationId: invite.id, userId: actor.id },
        },
      });
      if (!accept) {
        await tx.chatInvitationDisclosure.upsert({
          where: {
            invitationId_userId: { invitationId: invite.id, userId: actor.id },
          },
          create: {
            invitationId: invite.id,
            userId: actor.id,
            policyVersion: chatRoom.policyVersion,
          },
          update: {
            policyVersion: chatRoom.policyVersion,
            reviewedAt: new Date(),
          },
        });
        return {
          id: invite.id,
          workspaceId: workspace.id,
          workspaceName: workspace.name,
          historyPolicy: chatRoom.historyPolicy,
          historyPolicyVersion: chatRoom.policyVersion,
          historyScope: disclosure(chatRoom.historyPolicy),
          kind: workspace.kind,
          expiresAt: invite.expiresAt,
        };
      }
      if (
        acknowledgment?.policyVersion !== chatRoom.policyVersion ||
        (policyVersion !== undefined &&
          policyVersion !== chatRoom.policyVersion) ||
        (chatRoom.policyVersion > 1 && policyVersion !== chatRoom.policyVersion)
      )
        throw new ConflictException();
      const existing = await tx.workspaceMember.findUnique({
        where: {
          workspaceId_userId: { workspaceId: workspace.id, userId: actor.id },
        },
      });
      if (existing?.status === 'ACTIVE') throw new ConflictException();
      if (existing)
        await tx.workspaceMember.update({
          where: { id: existing.id },
          data: {
            status: 'ACTIVE',
            role: 'MEMBER',
            removedAt: null,
            joinedAt: new Date(),
          },
        });
      else
        await tx.workspaceMember.create({
          data: { workspaceId: workspace.id, userId: actor.id, role: 'MEMBER' },
        });
      await tx.workspaceInvitation.update({
        where: { id: invite.id },
        data: { acceptedByUserId: actor.id, consumedAt: new Date() },
      });
      await this.events.record(
        tx,
        workspace.id,
        actor.id,
        'WORKSPACE_INVITATION_ACCEPTED',
        'WorkspaceInvitation',
        invite.id,
        [workspace.ownerUserId],
      );
      return { ...workspace, myRole: 'MEMBER' };
    });
  }
  inspect(context: CustomerContext, raw: string) {
    return this.resolve(context, raw, false);
  }
  accept(context: CustomerContext, raw: string, policyVersion?: number) {
    return this.resolve(context, raw, true, policyVersion);
  }
}
