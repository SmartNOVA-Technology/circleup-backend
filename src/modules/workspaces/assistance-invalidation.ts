import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { WorkspaceEvents } from './events.js';
@Injectable()
export class AssistanceInvalidation {
  constructor(private readonly events: WorkspaceEvents) {}
  async pending(
    tx: Prisma.TransactionClient,
    w: string,
    actor: string | null,
    filter: Prisma.TaskAssistanceRequestWhereInput = {},
  ) {
    const rows = await tx.taskAssistanceRequest.findMany({
      where: {
        AND: [
          {
            workspaceId: w,
            status: { in: ['PENDING_HELPER', 'PENDING_APPROVAL'] },
          },
          filter,
        ],
      },
      orderBy: { id: 'asc' },
    });
    for (const r of rows) {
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
        w,
        actor,
        'ASSISTANCE_CANCELLED',
        'TaskAssistanceRequest',
        r.id,
        [r.requestedByUserId, r.helperUserId],
        { actorType: actor ? 'CUSTOMER' : 'SYSTEM' },
      );
    }
  }
}
