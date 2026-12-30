import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { WorkspaceEvents } from '../workspaces/events.js';
import { taskSelect } from './access.js';
@Injectable()
export class TaskReconciliation {
  constructor(private readonly events: WorkspaceEvents) {}
  async data(
    tx: Prisma.TransactionClient,
    w: string,
    task: { assigneeUserId: string | null; status: string },
  ) {
    if (task.assigneeUserId && task.status !== 'COMPLETED') {
      const member = await tx.workspaceMember.findUnique({
        where: {
          workspaceId_userId: { workspaceId: w, userId: task.assigneeUserId },
        },
        select: { status: true },
      });
      if (!member || member.status !== 'ACTIVE')
        return {
          assigneeUserId: null,
          assignmentSource: null,
          status: 'TODO' as const,
        };
    }
    return {};
  }
  async collaborators(
    tx: Prisma.TransactionClient,
    w: string,
    t: string,
    actor: string,
  ) {
    const rows = await tx.taskCollaborator.findMany({
      where: {
        workspaceId: w,
        taskId: t,
        removedAt: null,
        membership_userId: { status: { not: 'ACTIVE' } },
      },
      orderBy: { userId: 'asc' },
      select: { userId: true },
    });
    for (const row of rows) {
      await tx.taskCollaborator.update({
        where: { taskId_userId: { taskId: t, userId: row.userId } },
        data: { removedAt: new Date() },
      });
      await this.events.record(
        tx,
        w,
        actor,
        'TASK_COLLABORATOR_RECONCILED',
        'Task',
        t,
        [],
        { userId: row.userId },
      );
    }
    return rows.length;
  }
  async assignmentAudit(
    tx: Prisma.TransactionClient,
    w: string,
    actor: string,
    task: { id: string; assigneeUserId: string | null; status: string },
  ) {
    await this.events.record(
      tx,
      w,
      actor,
      'TASK_UNASSIGNED_ON_RESTORE',
      'Task',
      task.id,
      [],
      { previousAssigneeUserId: task.assigneeUserId },
      { fromStatus: task.status, toStatus: 'TODO' },
    );
  }
  async plan(
    tx: Prisma.TransactionClient,
    w: string,
    p: string,
    actor: string,
  ) {
    const tasks = await tx.task.findMany({
      where: { workspaceId: w, planId: p, deletedAt: null },
      orderBy: { id: 'asc' },
      select: taskSelect,
    });
    for (const task of tasks) {
      const data = await this.data(tx, w, task);
      if ('assigneeUserId' in data) {
        await tx.task.update({
          where: { id: task.id },
          data: { ...data, version: { increment: 1 } },
        });
        await this.assignmentAudit(tx, w, actor, task);
      }
      const removed = await this.collaborators(tx, w, task.id, actor);
      if (removed && !('assigneeUserId' in data))
        await tx.task.update({
          where: { id: task.id },
          data: { version: { increment: 1 } },
        });
    }
  }
}
