import { AssistanceInvalidation } from '../workspaces/assistance-invalidation.js';
import { Injectable, BadRequestException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import type { PageInput } from '../workspaces/dto.js';
import { WorkspaceEvents } from '../workspaces/events.js';
import { PlanTaskAccess, planSelect } from './access.js';
import { TaskReconciliation } from './reconciliation.js';
import type { CreatePlanInput, UpdatePlanInput } from './dto.js';
export function requirements(input: {
  title?: string;
  description?: string | null;
  dueAt?: string | null;
}) {
  return {
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.description !== undefined
      ? { description: input.description }
      : {}),
    ...(input.dueAt !== undefined
      ? { dueAt: input.dueAt === null ? null : new Date(input.dueAt) }
      : {}),
  };
}
export function changed(old: object, data: object) {
  return Object.entries(data).some(([key, value]) => {
    const prior = (old as Record<string, unknown>)[key];
    return (
      (prior instanceof Date ? prior.toISOString() : prior) !==
      (value instanceof Date ? value.toISOString() : value)
    );
  });
}
@Injectable()
export class PlansService {
  constructor(
    private readonly invalidation: AssistanceInvalidation,
    private readonly access: PlanTaskAccess,
    private readonly events: WorkspaceEvents,
    private readonly reconcile: TaskReconciliation,
  ) {}
  async progress(tx: Prisma.TransactionClient, w: string, p: string) {
    const groups = await tx.task.groupBy({
      by: ['status'],
      where: { workspaceId: w, planId: p, deletedAt: null },
      _count: { _all: true },
    });
    const total = groups.reduce((n, g) => n + g._count._all, 0),
      completed =
        groups.find((g) => g.status === 'COMPLETED')?._count._all ?? 0;
    return { total, completed, percent: total ? (completed / total) * 100 : 0 };
  }
  create(c: CustomerContext, w: string, input: CreatePlanInput) {
    return this.access.run(c, w, true, async (tx) => {
      const plan = await tx.plan.create({
        data: {
          workspaceId: w,
          createdById: c.userId,
          title: input.title,
          ...requirements(input),
        },
        select: planSelect,
      });
      await this.events.record(
        tx,
        w,
        c.userId,
        'PLAN_CREATED',
        'Plan',
        plan.id,
      );
      return { ...plan, progress: await this.progress(tx, w, plan.id) };
    });
  }
  list(c: CustomerContext, w: string, page: PageInput) {
    return this.access.run(c, w, false, async (tx) => {
      const rows = await tx.plan.findMany({
        where: {
          workspaceId: w,
          deletedAt: null,
          ...(page.cursor ? { id: { gt: page.cursor } } : {}),
        },
        select: planSelect,
        orderBy: { id: 'asc' },
        take: page.limit + 1,
      });
      const items = await Promise.all(
        rows.slice(0, page.limit).map(async (p) => ({
          ...p,
          progress: await this.progress(tx, w, p.id),
        })),
      );
      return {
        items,
        nextCursor: rows.length > page.limit ? items.at(-1)!.id : null,
      };
    });
  }
  get(c: CustomerContext, w: string, p: string, onlyProgress = false) {
    return this.access.run(c, w, false, async (tx) => {
      const plan = await this.access.plan(tx, w, p, 'read'),
        progress = await this.progress(tx, w, p);
      return onlyProgress ? progress : { ...plan, progress };
    });
  }
  update(c: CustomerContext, w: string, p: string, input: UpdatePlanInput) {
    return this.access.run(c, w, true, async (tx) => {
      const old = await this.access.plan(tx, w, p);
      this.access.version(old.version, input.version);
      const data = requirements(input);
      if (!Object.keys(data).length) throw new BadRequestException();
      let plan = old;
      if (changed(old, data)) {
        plan = await tx.plan.update({
          where: { id: p },
          data: { ...data, version: { increment: 1 } },
          select: planSelect,
        });
        await this.events.record(
          tx,
          w,
          c.userId,
          'PLAN_UPDATED',
          'Plan',
          p,
          [],
          { fields: Object.keys(data) },
        );
      }
      return { ...plan, progress: await this.progress(tx, w, p) };
    });
  }
  lifecycle(
    c: CustomerContext,
    w: string,
    p: string,
    version: number,
    action: 'archive' | 'delete' | 'restore',
  ) {
    return this.access.run(c, w, true, async (tx, role) => {
      const old = await this.access.plan(
        tx,
        w,
        p,
        action === 'restore' ? 'restore' : 'read',
      );
      this.access.creator(role, old.createdById, c.userId);
      this.access.version(old.version, version);
      let plan = old;
      const noop =
        action === 'archive'
          ? !!old.archivedAt
          : action === 'delete'
            ? !!old.deletedAt
            : !old.deletedAt && !old.archivedAt;
      if (!noop) {
        const data =
          action === 'archive'
            ? { archivedAt: new Date(), archivedById: c.userId }
            : action === 'delete'
              ? { deletedAt: new Date(), deletedById: c.userId }
              : {
                  archivedAt: null,
                  archivedById: null,
                  deletedAt: null,
                  deletedById: null,
                };
        // Parent becomes writable inside this transaction before reconciliation; none is externally visible until commit.
        if (action !== 'restore' && !old.archivedAt && !old.deletedAt)
          await this.invalidation.pending(tx, w, c.userId, {
            task: { planId: p, deletedAt: null },
          });
        plan = await tx.plan.update({
          where: { id: p },
          data: { ...data, version: { increment: 1 } },
          select: planSelect,
        });
        if (action === 'restore') {
          await this.invalidation.pending(tx, w, c.userId, {
            task: { planId: p, deletedAt: null },
          });
          await this.reconcile.plan(tx, w, p, c.userId);
        }
        await this.events.record(
          tx,
          w,
          c.userId,
          (
            {
              archive: 'PLAN_ARCHIVED',
              restore: 'PLAN_RESTORED',
              delete: 'PLAN_DELETED',
            } as const
          )[action],
          'Plan',
          p,
        );
      }
      return { ...plan, progress: await this.progress(tx, w, p) };
    });
  }
}
