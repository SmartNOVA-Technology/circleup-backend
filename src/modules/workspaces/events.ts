import { writeRecipient } from '../notifications/writer.js';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
@Injectable()
export class WorkspaceEvents {
  async record(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    actorUserId: string | null,
    action: string,
    entityType = 'Workspace',
    entityId = workspaceId,
    recipients: string[] = [],
    metadata: Prisma.InputJsonObject = {},
    state?: { fromStatus: string; toStatus: string },
  ) {
    let targets = recipients;
    if (entityType === 'OwnershipTransfer' && !targets.length) {
      const transfer = await tx.ownershipTransfer.findFirst({
        where: { id: entityId, workspaceId },
        select: { fromUserId: true, toUserId: true },
      });
      if (!transfer) throw new Error('Invalid ownership event target');
      targets = [transfer.fromUserId, transfer.toUserId];
    }
    const audit = await tx.auditEvent.create({
      data: {
        workspaceId,
        actorUserId,
        action,
        entityType,
        entityId,
        metadata,
        ...state,
      },
    });
    const event = await tx.outboxEvent.create({
      data: {
        kind: action,
        safePayload: { workspaceId, entityType, entityId, eventId: audit.id },
      },
    });
    for (const userId of new Set(targets))
      await writeRecipient(tx, event.id, userId, action, workspaceId, entityId);
  }
}
