import { supportedWorkspace } from '../../database/lifecycle-policy.js';
import {
  Injectable,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.module.js';
import { WorkspaceAccess } from '../workspaces/access.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const planSelect = {
  id: true,
  workspaceId: true,
  createdById: true,
  title: true,
  description: true,
  dueAt: true,
  archivedAt: true,
  deletedAt: true,
  version: true,
  createdAt: true,
  updatedAt: true,
} as const;
export const taskSelect = {
  id: true,
  workspaceId: true,
  planId: true,
  createdById: true,
  assigneeUserId: true,
  assignmentSource: true,
  title: true,
  description: true,
  dueAt: true,
  status: true,
  completedAt: true,
  deletedAt: true,
  version: true,
  createdAt: true,
  updatedAt: true,
} as const;
@Injectable()
export class PlanTaskAccess {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
  ) {}
  async run<T>(
    c: CustomerContext,
    w: string,
    write: boolean,
    fn: (tx: Prisma.TransactionClient, role: string) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(
          async (tx) => {
            await this.access.actor(tx, c);
            const { member } = await this.access.scope(
              tx,
              c,
              w,
              write ? 'active' : 'read',
            );
            if (write)
              await tx.$queryRaw`SELECT id FROM "WorkspaceMember" WHERE "workspaceId"=${w}::uuid ORDER BY "userId" FOR SHARE`;
            return fn(tx, member.role);
          },
          { maxWait: 5000, timeout: 15000 },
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
  compatibilityCapture(
    ...args: Parameters<WorkspaceAccess['compatibility']['capture']>
  ) {
    return this.access.compatibility.capture(...args);
  }
  compatibilityRecheck(
    ...args: Parameters<WorkspaceAccess['compatibility']['recheck']>
  ) {
    return this.access.compatibility.recheck(...args);
  }
  async background<T>(
    w: string,
    fn: (tx: Prisma.TransactionClient, role: string) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(
          async (tx) => {
            await this.access.lock(tx, w);
            const workspace = await tx.workspace.findUnique({
              where: { id: w },
              select: { status: true },
            });
            if (!workspace || !supportedWorkspace(workspace.status))
              throw new NotFoundException();
            await this.access.compatibility.workspace(tx, w);
            await tx.$queryRaw`SELECT id FROM "WorkspaceMember" WHERE "workspaceId"=${w}::uuid ORDER BY "userId" FOR SHARE`;
            return fn(tx, 'SYSTEM');
          },
          { maxWait: 5000, timeout: 15000 },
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
  async plan(
    tx: Prisma.TransactionClient,
    w: string,
    p: string,
    mode: 'read' | 'active' | 'restore' = 'active',
  ) {
    await tx.$queryRaw`SELECT id FROM "Plan" WHERE id=${p}::uuid AND "workspaceId"=${w}::uuid FOR UPDATE`;
    const plan = await tx.plan.findFirst({
      where: { id: p, workspaceId: w },
      select: planSelect,
    });
    if (!plan || (plan.deletedAt && mode !== 'restore'))
      throw new NotFoundException();
    if (mode === 'active' && plan.archivedAt) throw new ConflictException();
    return plan;
  }
  async task(
    tx: Prisma.TransactionClient,
    w: string,
    p: string,
    t: string,
    restore = false,
  ) {
    await tx.$queryRaw`SELECT id FROM "Task" WHERE id=${t}::uuid AND "workspaceId"=${w}::uuid AND "planId"=${p}::uuid FOR UPDATE`;
    const task = await tx.task.findFirst({
      where: { id: t, workspaceId: w, planId: p },
      select: taskSelect,
    });
    if (!task || (task.deletedAt && !restore)) throw new NotFoundException();
    return task;
  }
  version(actual: number, expected: number) {
    if (actual !== expected) throw new ConflictException();
  }
  admin(role: string) {
    return role === 'OWNER' || role === 'ADMIN';
  }
  creator(role: string, creator: string, actor: string) {
    if (creator !== actor && !this.admin(role)) throw new ForbiddenException();
  }
  async eligible(tx: Prisma.TransactionClient, w: string, u: string) {
    await this.access.eligibleMember(tx, w, u);
  }
}
