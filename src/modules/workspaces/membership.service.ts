import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.module.js';
import { WorkspaceAccess, memberSelect, memberView } from './access.js';
import { WorkspaceEvents } from './events.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import type { PageInput } from './dto.js';
@Injectable()
export class MembershipService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
    private readonly events: WorkspaceEvents,
  ) {}
  async list(context: CustomerContext, workspaceId: string, page: PageInput) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      await this.access.scope(tx, context, workspaceId, 'read');
      const rows = await tx.workspaceMember.findMany({
        where: {
          workspaceId,
          status: 'ACTIVE',
          ...(page.cursor ? { id: { gt: page.cursor } } : {}),
        },
        orderBy: { id: 'asc' },
        take: page.limit + 1,
        select: memberSelect,
      });
      const items = rows.slice(0, page.limit).map(memberView);
      return {
        items,
        nextCursor: rows.length > page.limit ? items.at(-1)!.id : null,
      };
    });
  }
  async role(
    context: CustomerContext,
    workspaceId: string,
    id: string,
    role: 'ADMIN' | 'MEMBER',
  ) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const { workspace, member } = await this.access.scope(
        tx,
        context,
        workspaceId,
      );
      this.access.shared(workspace.kind);
      this.access.role(member.role, 'roles');
      const target = await tx.workspaceMember.findFirst({
        where: { id, workspaceId, status: 'ACTIVE' },
      });
      if (!target) throw new NotFoundException();
      if (target.role === 'OWNER') throw new ConflictException();
      if (target.role === role)
        return memberView(
          await tx.workspaceMember.findUniqueOrThrow({
            where: { id },
            select: memberSelect,
          }),
        );
      const updated = await tx.workspaceMember.update({
        where: { id },
        data: { role },
        select: memberSelect,
      });
      await this.events.record(
        tx,
        workspaceId,
        context.userId,
        'WORKSPACE_MEMBER_ROLE_CHANGED',
        'WorkspaceMember',
        id,
        [target.userId],
        { fromRole: target.role, toRole: role },
      );
      return memberView(updated);
    });
  }
  async remove(context: CustomerContext, workspaceId: string, id?: string) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const { workspace, member } = await this.access.scope(
        tx,
        context,
        workspaceId,
      );
      this.access.shared(workspace.kind);
      const target = id
        ? await tx.workspaceMember.findFirst({
            where: { id, workspaceId, status: 'ACTIVE' },
          })
        : member;
      if (!target) throw new NotFoundException();
      if (target.role === 'OWNER') throw new ConflictException();
      if (
        id &&
        (member.role === 'MEMBER' ||
          (member.role === 'ADMIN' && target.role !== 'MEMBER'))
      )
        throw new ForbiddenException();
      // Pair with the task-assignee membership SHARE lock before taking task locks.
      await tx.$queryRaw`SELECT id FROM "WorkspaceMember" WHERE id=${target.id}::uuid FOR UPDATE`;
      const activeTask = {
        deletedAt: null,
        plan: { archivedAt: null, deletedAt: null },
      };
      const tasks = await tx.task.findMany({
        where: {
          workspaceId,
          assigneeUserId: target.userId,
          status: { in: ['TODO', 'IN_PROGRESS'] },
          ...activeTask,
        },
        orderBy: { id: 'asc' },
        select: { id: true, status: true },
      });
      for (const task of tasks) {
        await tx.task.update({
          where: { id: task.id },
          data: {
            assigneeUserId: null,
            assignmentSource: null,
            status: 'TODO',
            version: { increment: 1 },
          },
        });
        await this.events.record(
          tx,
          workspaceId,
          context.userId,
          'TASK_UNASSIGNED_ON_DEPARTURE',
          'Task',
          task.id,
          [],
          { previousAssigneeUserId: target.userId },
          { fromStatus: task.status, toStatus: 'TODO' },
        );
      }
      const collaborators = await tx.taskCollaborator.findMany({
        where: {
          workspaceId,
          userId: target.userId,
          removedAt: null,
          task: activeTask,
        },
        orderBy: { taskId: 'asc' },
        select: { taskId: true },
      });
      for (const c of collaborators) {
        await tx.taskCollaborator.update({
          where: { taskId_userId: { taskId: c.taskId, userId: target.userId } },
          data: { removedAt: new Date() },
        });
        await this.events.record(
          tx,
          workspaceId,
          context.userId,
          'TASK_COLLABORATOR_DEACTIVATED',
          'Task',
          c.taskId,
        );
      }
      const requests = await tx.taskAssistanceRequest.findMany({
        where: {
          workspaceId,
          status: {
            in: [
              'PENDING_HELPER',
              'PENDING_APPROVAL',
              'APPROVED',
              'AUTO_APPROVED',
            ],
          },
          OR: [
            { helperUserId: target.userId },
            { requestedByUserId: target.userId },
          ],
          task: activeTask,
        },
        orderBy: { id: 'asc' },
        select: { id: true, requestedByUserId: true, helperUserId: true },
      });
      for (const r of requests) {
        await tx.taskAssistanceRequest.update({
          where: { id: r.id },
          data: {
            status: 'CANCELLED',
            resolvedAt: new Date(),
            version: { increment: 1 },
          },
        });
        await this.events.record(
          tx,
          workspaceId,
          context.userId,
          'ASSISTANCE_CANCELLED_ON_DEPARTURE',
          'TaskAssistanceRequest',
          r.id,
          [r.requestedByUserId, r.helperUserId],
        );
      }
      const transfers = await tx.ownershipTransfer.findMany({
        where: {
          workspaceId,
          status: 'PENDING',
          OR: [{ fromUserId: target.userId }, { toUserId: target.userId }],
        },
        orderBy: { id: 'asc' },
        select: { id: true },
      });
      for (const t of transfers) {
        await tx.ownershipTransfer.update({
          where: { id: t.id },
          data: { status: 'CANCELLED' },
        });
        await this.events.record(
          tx,
          workspaceId,
          context.userId,
          'OWNERSHIP_TRANSFER_CANCELLED',
          'OwnershipTransfer',
          t.id,
        );
      }
      await tx.workspaceMember.update({
        where: { id: target.id },
        data: { status: 'REMOVED', removedAt: new Date() },
      });
      await this.events.record(
        tx,
        workspaceId,
        context.userId,
        id ? 'WORKSPACE_MEMBER_REMOVED' : 'WORKSPACE_MEMBER_LEFT',
        'WorkspaceMember',
        target.id,
        [target.userId],
      );
    });
  }
}
