import { AssistanceInvalidation } from '../workspaces/assistance-invalidation.js';
import {
  Injectable,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import type { Prisma, WorkspaceRole } from '../../generated/prisma/client.js';
import { DatabaseService } from '../../database/database.module.js';
import { WorkspaceAccess, workspaceSelect } from './access.js';
import { WorkspaceEvents } from './events.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import type {
  CreateWorkspaceInput,
  UpdateWorkspaceInput,
  PageInput,
} from './dto.js';
@Injectable()
export class WorkspacesService {
  constructor(
    private readonly invalidation: AssistanceInvalidation,
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
    private readonly events: WorkspaceEvents,
  ) {}
  async list(context: CustomerContext, page: PageInput) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      // One SQL snapshot keeps membership eligibility, role and deleted-state filtering consistent.
      const rows = await tx.$queryRaw<
        Array<
          Prisma.WorkspaceGetPayload<{ select: typeof workspaceSelect }> & {
            myRole: WorkspaceRole;
          }
        >
      >`
        SELECT w.id,w.kind,w.status,w.name,w.description,w."ownerUserId",w.version,w."archivedAt",w."deletedAt",w."createdAt",m.role AS "myRole"
        FROM "Workspace" w JOIN "WorkspaceMember" m ON m."workspaceId"=w.id
        WHERE m."userId"=${context.userId}::uuid AND m.status='ACTIVE' AND w.status IN ('ACTIVE','ARCHIVED')
          AND (${page.cursor ?? null}::uuid IS NULL OR w.id>${page.cursor ?? null}::uuid)
        ORDER BY w.id ASC LIMIT ${page.limit + 1}`;
      for (const row of rows)
        await this.access.compatibility.workspace(tx, row.id);
      const more = rows.length > page.limit;
      const items = rows.slice(0, page.limit);
      return { items, nextCursor: more ? items.at(-1)!.id : null };
    });
  }
  async create(context: CustomerContext, input: CreateWorkspaceInput) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const ws = await tx.workspace.create({
        data: {
          kind: input.kind,
          name: input.name,
          description: input.description,
          createdById: context.userId,
          ownerUserId: context.userId,
        },
        select: workspaceSelect,
      });
      await tx.workspaceMember.create({
        data: { workspaceId: ws.id, userId: context.userId, role: 'OWNER' },
      });
      await this.events.record(tx, ws.id, context.userId, 'WORKSPACE_CREATED');
      return { ...ws, myRole: 'OWNER' };
    });
  }
  async get(context: CustomerContext, id: string) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const { workspace, member } = await this.access.scope(
        tx,
        context,
        id,
        'read',
      );
      return { ...workspace, myRole: member.role };
    });
  }
  async update(
    context: CustomerContext,
    id: string,
    input: UpdateWorkspaceInput,
  ) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const { member } = await this.access.scope(tx, context, id);
      this.access.role(member.role, 'details');
      const fields = Object.entries(input)
        .filter(([, v]) => v !== undefined)
        .map(([key]) => key);
      if (!fields.length) throw new BadRequestException();
      const ws = await tx.workspace.update({
        where: { id },
        data: {
          name: input.name,
          description: input.description,
          version: { increment: 1 },
        },
        select: workspaceSelect,
      });
      await this.events.record(
        tx,
        id,
        context.userId,
        'WORKSPACE_DETAILS_UPDATED',
        'Workspace',
        id,
        [],
        { fields },
      );
      return { ...ws, myRole: member.role };
    });
  }
  async lifecycle(
    context: CustomerContext,
    id: string,
    action: 'archive' | 'restore' | 'delete',
  ) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const { workspace, member } = await this.access.scope(
        tx,
        context,
        id,
        'lifecycle',
      );
      this.access.shared(workspace.kind);
      this.access.role(member.role, 'lifecycle');
      const status =
        action === 'archive'
          ? 'ARCHIVED'
          : action === 'restore'
            ? 'ACTIVE'
            : 'DELETED';
      if (workspace.status === status)
        return { ...workspace, myRole: member.role };
      if (action === 'archive' && workspace.status !== 'ACTIVE')
        throw new ConflictException();
      if (action !== 'restore') {
        const transfers = await tx.ownershipTransfer.findMany({
          where: { workspaceId: id, status: 'PENDING' },
          select: { id: true },
        });
        await tx.ownershipTransfer.updateMany({
          where: { workspaceId: id, status: 'PENDING' },
          data: { status: 'CANCELLED' },
        });
        for (const transfer of transfers)
          await this.events.record(
            tx,
            id,
            context.userId,
            'OWNERSHIP_TRANSFER_CANCELLED',
            'OwnershipTransfer',
            transfer.id,
          );
      }
      if (action !== 'restore')
        await this.invalidation.pending(tx, id, context.userId, {
          task: {
            deletedAt: null,
            plan: { archivedAt: null, deletedAt: null },
          },
        });
      const ws = await tx.workspace.update({
        where: { id },
        data: {
          status,
          archivedAt:
            action === 'archive'
              ? new Date()
              : action === 'restore'
                ? null
                : workspace.archivedAt,
          deletedAt: action === 'delete' ? new Date() : null,
          version: { increment: 1 },
        },
        select: workspaceSelect,
      });
      if (action === 'restore')
        await this.invalidation.pending(tx, id, context.userId, {
          task: {
            deletedAt: null,
            plan: { archivedAt: null, deletedAt: null },
          },
        });
      await this.events.record(
        tx,
        id,
        context.userId,
        `WORKSPACE_${action === 'archive' ? 'ARCHIVED' : action === 'restore' ? 'RESTORED' : 'DELETED'}`,
      );
      return { ...ws, myRole: member.role };
    });
  }
}
