import { AssistanceInvalidation } from '../workspaces/assistance-invalidation.js';
import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import type { PageInput } from '../workspaces/dto.js';
import { WorkspaceEvents } from '../workspaces/events.js';
import { PlanTaskAccess, taskSelect } from '../plans/access.js';
import { TaskReconciliation } from '../plans/reconciliation.js';
import { requirements, changed } from '../plans/plans.service.js';
import type {
  CreateTaskInput,
  UpdatePlanInput,
  AssignmentInput,
  StatusInput,
  CollaboratorsInput,
} from '../plans/dto.js';
@Injectable()
export class TasksService {
  constructor(
    private readonly invalidation: AssistanceInvalidation,
    private readonly access: PlanTaskAccess,
    private readonly events: WorkspaceEvents,
    private readonly reconcile: TaskReconciliation,
  ) {}
  async view(
    tx: Prisma.TransactionClient,
    task: Prisma.TaskGetPayload<{ select: typeof taskSelect }>,
  ) {
    const collabs = await tx.taskCollaborator.findMany({
      where: {
        taskId: task.id,
        workspaceId: task.workspaceId,
        removedAt: null,
        membership_userId: { status: 'ACTIVE' },
      },
      select: { userId: true },
      orderBy: { userId: 'asc' },
    });
    return { ...task, collaboratorUserIds: collabs.map((c) => c.userId) };
  }
  create(c: CustomerContext, w: string, p: string, input: CreateTaskInput) {
    return this.access.run(c, w, true, async (tx) => {
      await this.access.plan(tx, w, p);
      const assignee = input.assigneeUserId ?? null;
      if (assignee) await this.access.eligible(tx, w, assignee);
      for (const u of [...(input.collaboratorUserIds ?? [])].sort())
        await this.access.eligible(tx, w, u);
      const task = await tx.task.create({
        data: {
          workspaceId: w,
          planId: p,
          createdById: c.userId,
          title: input.title,
          ...requirements(input),
          assigneeUserId: assignee,
          assignmentSource: assignee
            ? assignee === c.userId
              ? 'SELF_ASSIGNED'
              : 'DIRECT'
            : null,
        },
        select: taskSelect,
      });
      await this.events.record(
        tx,
        w,
        c.userId,
        'TASK_CREATED',
        'Task',
        task.id,
      );
      if (assignee)
        await this.events.record(
          tx,
          w,
          c.userId,
          'TASK_ASSIGNED',
          'Task',
          task.id,
          [assignee],
          { assigneeUserId: assignee },
        );
      for (const userId of [...(input.collaboratorUserIds ?? [])].sort()) {
        await tx.taskCollaborator.create({
          data: {
            taskId: task.id,
            workspaceId: w,
            userId,
            addedByUserId: c.userId,
          },
        });
        await this.events.record(
          tx,
          w,
          c.userId,
          'TASK_COLLABORATOR_ADDED',
          'Task',
          task.id,
          [userId],
          { userId },
        );
      }
      return this.view(tx, task);
    });
  }
  list(c: CustomerContext, w: string, p: string, page: PageInput) {
    return this.access.run(c, w, false, async (tx) => {
      await this.access.plan(tx, w, p, 'read');
      const rows = await tx.task.findMany({
        where: {
          workspaceId: w,
          planId: p,
          deletedAt: null,
          ...(page.cursor ? { id: { gt: page.cursor } } : {}),
        },
        select: taskSelect,
        orderBy: { id: 'asc' },
        take: page.limit + 1,
      });
      const items = await Promise.all(
        rows.slice(0, page.limit).map((t) => this.view(tx, t)),
      );
      return {
        items,
        nextCursor: rows.length > page.limit ? items.at(-1)!.id : null,
      };
    });
  }
  get(c: CustomerContext, w: string, p: string, t: string) {
    return this.access.run(c, w, false, async (tx) => {
      await this.access.plan(tx, w, p, 'read');
      return this.view(tx, await this.access.task(tx, w, p, t));
    });
  }
  update(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    input: UpdatePlanInput,
  ) {
    return this.access.run(c, w, true, async (tx, role) => {
      await this.access.plan(tx, w, p);
      const old = await this.access.task(tx, w, p, t);
      this.access.creator(role, old.createdById, c.userId);
      this.access.version(old.version, input.version);
      const data = requirements(input);
      if (!Object.keys(data).length) throw new BadRequestException();
      if (!changed(old, data)) return this.view(tx, old);
      const task = await tx.task.update({
        where: { id: t },
        data: { ...data, version: { increment: 1 } },
        select: taskSelect,
      });
      await this.events.record(tx, w, c.userId, 'TASK_UPDATED', 'Task', t, [], {
        fields: Object.keys(data),
      });
      return this.view(tx, task);
    });
  }
  assignment(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    input: AssignmentInput,
  ) {
    return this.access.run(c, w, true, async (tx, role) => {
      await this.access.plan(tx, w, p);
      const old = await this.access.task(tx, w, p, t);
      this.access.creator(role, old.createdById, c.userId);
      this.access.version(old.version, input.version);
      const prior = await tx.auditEvent.findFirst({
        where: {
          workspaceId: w,
          entityType: 'Task',
          entityId: t,
          action: {
            in: [
              'TASK_ASSIGNED',
              'TASK_REASSIGNED',
              'TASK_UNASSIGNED_ON_DEPARTURE',
              'TASK_UNASSIGNED_ON_RESTORE',
            ],
          },
        },
        select: { id: true },
      });
      const history = await tx.task.findUniqueOrThrow({
        where: { id: t },
        select: { everAssigned: true },
      });
      if (
        (old.assigneeUserId || prior || history.everAssigned !== false) &&
        !this.access.admin(role)
      )
        throw new ForbiddenException();
      if (old.assigneeUserId === input.assigneeUserId)
        return this.view(tx, old);
      if (input.assigneeUserId)
        await this.access.eligible(tx, w, input.assigneeUserId);
      await this.invalidation.pending(tx, w, c.userId, { taskId: t });
      const task = await tx.task.update({
        where: { id: t },
        data: {
          assigneeUserId: input.assigneeUserId,
          assignmentSource: input.assigneeUserId
            ? input.assigneeUserId === c.userId
              ? 'SELF_ASSIGNED'
              : 'DIRECT'
            : null,
          ...(!input.assigneeUserId ? { status: 'TODO' as const } : {}),
          version: { increment: 1 },
        },
        select: taskSelect,
      });
      await this.events.record(
        tx,
        w,
        c.userId,
        old.assigneeUserId || prior ? 'TASK_REASSIGNED' : 'TASK_ASSIGNED',
        'Task',
        t,
        input.assigneeUserId ? [input.assigneeUserId] : [],
        {
          previousAssigneeUserId: old.assigneeUserId,
          assigneeUserId: input.assigneeUserId,
        },
      );
      if (task.status !== old.status)
        await this.transitionAudit(tx, w, c.userId, old, task);
      return this.view(tx, task);
    });
  }
  async transitionAudit(
    tx: Prisma.TransactionClient,
    w: string,
    u: string,
    old: { id: string; status: string; completedAt: Date | null },
    task: { status: string; completedAt: Date | null },
  ) {
    await this.events.record(
      tx,
      w,
      u,
      'TASK_STATUS_CHANGED',
      'Task',
      old.id,
      [],
      {
        previousCompletedAt: old.completedAt?.toISOString() ?? null,
        completedAt: task.completedAt?.toISOString() ?? null,
      },
      { fromStatus: old.status, toStatus: task.status },
    );
  }
  status(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    input: StatusInput,
  ) {
    return this.access.run(c, w, true, async (tx, role) => {
      await this.access.plan(tx, w, p);
      const old = await this.access.task(tx, w, p, t);
      if (old.assigneeUserId !== c.userId && !this.access.admin(role))
        throw new ForbiddenException();
      this.access.version(old.version, input.version);
      if (!old.assigneeUserId && input.status !== 'TODO')
        throw new ConflictException();
      if (old.status === input.status) return this.view(tx, old);
      if (old.assigneeUserId && input.status !== 'COMPLETED')
        await this.access.eligible(tx, w, old.assigneeUserId);
      const task = await tx.task.update({
        where: { id: t },
        data: { status: input.status, version: { increment: 1 } },
        select: taskSelect,
      });
      await this.transitionAudit(tx, w, c.userId, old, task);
      return this.view(tx, task);
    });
  }
  collaborators(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    input: CollaboratorsInput,
  ) {
    return this.access.run(c, w, true, async (tx, role) => {
      await this.access.plan(tx, w, p);
      const old = await this.access.task(tx, w, p, t);
      this.access.creator(role, old.createdById, c.userId);
      this.access.version(old.version, input.version);
      for (const userId of [...input.userIds].sort())
        await this.access.eligible(tx, w, userId);
      const rows = await tx.taskCollaborator.findMany({
        where: { workspaceId: w, taskId: t },
        orderBy: { userId: 'asc' },
      });
      const existing = new Set(
          rows.filter((r) => !r.removedAt).map((r) => r.userId),
        ),
        wanted = new Set(input.userIds);
      const removed = [...existing].filter((u) => !wanted.has(u)),
        added = [...wanted].filter((u) => !existing.has(u)).sort();
      if (!removed.length && !added.length) return this.view(tx, old);
      for (const userId of removed) {
        await tx.taskCollaborator.update({
          where: { taskId_userId: { taskId: t, userId } },
          data: { removedAt: new Date() },
        });
        await this.events.record(
          tx,
          w,
          c.userId,
          'TASK_COLLABORATOR_REMOVED',
          'Task',
          t,
          [],
          { userId },
        );
      }
      for (const userId of added) {
        await tx.taskCollaborator.upsert({
          where: { taskId_userId: { taskId: t, userId } },
          create: {
            taskId: t,
            workspaceId: w,
            userId,
            addedByUserId: c.userId,
          },
          update: { removedAt: null, addedByUserId: c.userId },
        });
        await this.events.record(
          tx,
          w,
          c.userId,
          'TASK_COLLABORATOR_ADDED',
          'Task',
          t,
          [userId],
          { userId },
        );
      }
      const task = await tx.task.update({
        where: { id: t },
        data: { version: { increment: 1 } },
        select: taskSelect,
      });
      return this.view(tx, task);
    });
  }
  lifecycle(
    c: CustomerContext,
    w: string,
    p: string,
    t: string,
    version: number,
    restore: boolean,
  ) {
    return this.access.run(c, w, true, async (tx, role) => {
      await this.access.plan(tx, w, p);
      const old = await this.access.task(tx, w, p, t, true);
      this.access.creator(role, old.createdById, c.userId);
      this.access.version(old.version, version);
      if (restore === !old.deletedAt) return this.view(tx, old);
      if (!restore)
        await this.invalidation.pending(tx, w, c.userId, { taskId: t });
      const reconcile = restore ? await this.reconcile.data(tx, w, old) : {};
      const task = await tx.task.update({
        where: { id: t },
        data: {
          ...reconcile,
          deletedAt: restore ? null : new Date(),
          deletedById: restore ? null : c.userId,
          version: { increment: 1 },
        },
        select: taskSelect,
      });
      if (restore) {
        await this.invalidation.pending(tx, w, c.userId, { taskId: t });
        if ('assigneeUserId' in reconcile)
          await this.reconcile.assignmentAudit(tx, w, c.userId, old);
        await this.reconcile.collaborators(tx, w, t, c.userId);
      }
      await this.events.record(
        tx,
        w,
        c.userId,
        restore ? 'TASK_RESTORED' : 'TASK_DELETED',
        'Task',
        t,
      );
      return this.view(tx, task);
    });
  }
}
