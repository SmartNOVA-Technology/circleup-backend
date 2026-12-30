import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../dist/generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';

const databaseUrl = process.env.TEST_DATABASE_URL;
const disposable =
  databaseUrl &&
  new URL(databaseUrl).pathname.startsWith('/circleup_test_be002_');
const suite = disposable ? describe : describe.skip;
const updated = new Set([
  'User',
  'Profile',
  'Workspace',
  'WorkspaceMember',
  'Plan',
  'Task',
  'TaskComment',
  'NotificationPreference',
  'TaskAssistanceRequest',
  'ManagementStaff',
  'ManagementCredential',
  'DirectConversation',
  'ChatMessage',
]);
async function insert(c, table, values) {
  const data = {
    ...(![
      'TaskCollaborator',
      'ManagementCredential',
      'NotificationPreference',
    ].includes(table)
      ? { id: randomUUID() }
      : {}),
    ...(updated.has(table) ? { updatedAt: new Date() } : {}),
    ...values,
  };
  // Isolate tenant/FK assertions from the separate native-default precision issue.
  if (table === 'TaskComment' && data.createdAt === undefined) {
    data.createdAt = (
      await c.query(
        "SELECT date_trunc('milliseconds',clock_timestamp()) AS now",
      )
    ).rows[0].now;
  }
  const keys = Object.keys(data);
  const result = await c.query(
    `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING *`,
    Object.values(data),
  );
  return result.rows[0];
}
async function user(c, options = {}) {
  return insert(c, 'User', {
    emailNormalized: `${randomUUID()}@example.invalid`,
    passwordHash: 'synthetic-test-hash',
    status: 'ACTIVE',
    emailVerifiedAt: new Date(),
    ...options,
  });
}
async function workspace(c, owner, options = {}) {
  const ws = await insert(c, 'Workspace', {
    kind: 'GROUP',
    name: 'Synthetic workspace',
    createdById: owner.id,
    ownerUserId: owner.id,
    ...options,
  });
  await insert(c, 'WorkspaceMember', {
    workspaceId: ws.id,
    userId: owner.id,
    role: 'OWNER',
  });
  return ws;
}
async function member(c, ws, u, role = 'MEMBER') {
  return insert(c, 'WorkspaceMember', {
    workspaceId: ws.id,
    userId: u.id,
    role,
  });
}
async function plan(c, ws, u) {
  return insert(c, 'Plan', {
    workspaceId: ws.id,
    createdById: u.id,
    title: 'Synthetic plan',
  });
}
async function task(c, ws, p, u, values = {}) {
  return insert(c, 'Task', {
    workspaceId: ws.id,
    planId: p.id,
    createdById: u.id,
    title: 'Synthetic task',
    ...values,
  });
}
async function dm(c, a, b) {
  const conversation = await insert(c, 'DirectConversation', {
    pairKey: [a.id, b.id].sort().join(':'),
  });
  for (const u of [a, b])
    await insert(c, 'DirectConversationParticipant', {
      conversationId: conversation.id,
      userId: u.id,
    });
  return conversation;
}
async function message(c, conversation, sender, values = {}) {
  return insert(c, 'ChatMessage', {
    conversationId: conversation.id,
    senderId: sender.id,
    text: 'Synthetic test content',
    clientMessageId: randomUUID(),
    ...values,
  });
}
async function invalid(c, operation, code = '23514') {
  await c.query('SAVEPOINT invalid_write');
  let caught;
  try {
    await operation();
    await c.query('SET CONSTRAINTS ALL IMMEDIATE');
  } catch (error) {
    caught = error;
  }
  await c.query('ROLLBACK TO SAVEPOINT invalid_write');
  await c.query('RELEASE SAVEPOINT invalid_write');
  expect(caught, 'database must reject invalid write').toBeTruthy();
  expect(caught.code).toBe(code);
}

suite('CU-BE-002 actual PostgreSQL integrity', () => {
  let pool;
  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl, max: 6 });
  });
  afterAll(async () => {
    await pool?.end();
  });
  async function tx(fn) {
    const c = await pool.connect();
    await c.query('BEGIN');
    try {
      await fn(c);
      await c.query('SET CONSTRAINTS ALL IMMEDIATE');
    } finally {
      await c.query('ROLLBACK');
      c.release();
    }
  }
  it('requires an owner at commit, rejects two owners and permits atomic ownership transfer', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c);
      await invalid(c, () =>
        insert(c, 'Workspace', {
          kind: 'GROUP',
          name: 'Invalid ownerless',
          createdById: a.id,
          ownerUserId: a.id,
        }),
      );
      const ws = await workspace(c, a);
      await member(c, ws, b);
      await invalid(
        c,
        () =>
          c.query(
            'UPDATE "WorkspaceMember" SET role=\'OWNER\' WHERE "workspaceId"=$1 AND "userId"=$2',
            [ws.id, b.id],
          ),
        '23505',
      );
      await invalid(c, () =>
        c.query(
          'UPDATE "WorkspaceMember" SET role=\'MEMBER\' WHERE "workspaceId"=$1 AND "userId"=$2',
          [ws.id, a.id],
        ),
      );
      await c.query('SET CONSTRAINTS ALL DEFERRED');
      await c.query(
        'UPDATE "WorkspaceMember" SET role=\'MEMBER\' WHERE "workspaceId"=$1 AND "userId"=$2',
        [ws.id, a.id],
      );
      await c.query(
        'UPDATE "WorkspaceMember" SET role=\'OWNER\' WHERE "workspaceId"=$1 AND "userId"=$2',
        [ws.id, b.id],
      );
      await c.query('UPDATE "Workspace" SET "ownerUserId"=$2 WHERE id=$1', [
        ws.id,
        b.id,
      ]);
    }));
  it('prevents duplicate memberships and reactivates the same historical row', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        ws = await workspace(c, a);
      const m = await member(c, ws, b);
      await invalid(c, () => member(c, ws, b), '23505');
      await c.query(
        'UPDATE "WorkspaceMember" SET status=\'REMOVED\',"removedAt"=now() WHERE id=$1',
        [m.id],
      );
      await invalid(c, () => member(c, ws, b), '23505');
      await c.query(
        'UPDATE "WorkspaceMember" SET status=\'ACTIVE\',"removedAt"=NULL WHERE id=$1',
        [m.id],
      );
    }));
  it('rejects cross-workspace plans, task assignees, collaborators and assistance', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        ws = await workspace(c, a),
        other = await workspace(c, b),
        p = await plan(c, ws, a);
      await invalid(c, () => task(c, other, p, b), '23503');
      await invalid(
        c,
        () =>
          task(c, ws, p, a, {
            assigneeUserId: b.id,
            assignmentSource: 'DIRECT',
          }),
        '23503',
      );
      const t = await task(c, ws, p, a);
      await invalid(
        c,
        () =>
          insert(c, 'TaskCollaborator', {
            workspaceId: ws.id,
            taskId: t.id,
            userId: b.id,
            addedByUserId: a.id,
          }),
        '23503',
      );
      await invalid(
        c,
        () =>
          insert(c, 'TaskAssistanceRequest', {
            workspaceId: ws.id,
            taskId: t.id,
            requestedByUserId: a.id,
            helperUserId: b.id,
          }),
        '23503',
      );
      await invalid(
        c,
        () =>
          insert(c, 'TaskComment', {
            workspaceId: other.id,
            taskId: t.id,
            authorUserId: b.id,
            body: 'synthetic',
          }),
        '23503',
      );
    }));
  it('keeps a single assignee, allows collaborators and rejects unassigned progress', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        ws = await workspace(c, a);
      await member(c, ws, b);
      const p = await plan(c, ws, a);
      await invalid(c, () => task(c, ws, p, a, { status: 'COMPLETED' }));
      const t = await task(c, ws, p, a, {
        assigneeUserId: a.id,
        assignmentSource: 'SELF_ASSIGNED',
      });
      await insert(c, 'TaskCollaborator', {
        workspaceId: ws.id,
        taskId: t.id,
        userId: b.id,
        addedByUserId: a.id,
      });
      await invalid(
        c,
        () =>
          insert(c, 'TaskCollaborator', {
            workspaceId: ws.id,
            taskId: t.id,
            userId: b.id,
            addedByUserId: a.id,
          }),
        '23505',
      );
      expect(
        (
          await c.query('SELECT "assigneeUserId" FROM "Task" WHERE id=$1', [
            t.id,
          ])
        ).rows[0].assigneeUserId,
      ).toBe(a.id);
    }));
  it('enforces invitation uniqueness, verified email binding and one-way consumption', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        wrong = await user(c),
        ws = await workspace(c, a);
      const values = {
        workspaceId: ws.id,
        issuedByUserId: a.id,
        inviteeEmailNormalized: b.emailNormalized,
        tokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      };
      const invite = await insert(c, 'WorkspaceInvitation', values);
      await invalid(
        c,
        () =>
          insert(c, 'WorkspaceInvitation', {
            ...values,
            tokenHash: randomUUID(),
          }),
        '23505',
      );
      await invalid(c, () =>
        c.query(
          'UPDATE "WorkspaceInvitation" SET "acceptedByUserId"=$2,"consumedAt"=now() WHERE id=$1',
          [invite.id, wrong.id],
        ),
      );
      await c.query(
        'UPDATE "WorkspaceInvitation" SET "acceptedByUserId"=$2,"consumedAt"=clock_timestamp() WHERE id=$1',
        [invite.id, b.id],
      );
      await invalid(c, () =>
        c.query(
          'UPDATE "WorkspaceInvitation" SET "consumedAt"=NULL,"acceptedByUserId"=NULL WHERE id=$1',
          [invite.id],
        ),
      );
      await insert(c, 'WorkspaceInvitation', {
        ...values,
        tokenHash: randomUUID(),
      });
    }));
  it('rejects expired and unverified invitation consumption', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c, {
          status: 'PENDING_VERIFICATION',
          emailVerifiedAt: null,
        }),
        ws = await workspace(c, a);
      const invitation = await insert(c, 'WorkspaceInvitation', {
        workspaceId: ws.id,
        issuedByUserId: a.id,
        inviteeEmailNormalized: b.emailNormalized,
        tokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      });
      await invalid(c, () =>
        c.query(
          'UPDATE "WorkspaceInvitation" SET "acceptedByUserId"=$2,"consumedAt"=clock_timestamp() WHERE id=$1',
          [invitation.id, b.id],
        ),
      );
      await invalid(c, () =>
        insert(c, 'WorkspaceInvitation', {
          workspaceId: ws.id,
          issuedByUserId: a.id,
          inviteeEmailNormalized: a.emailNormalized,
          tokenHash: randomUUID(),
          createdAt: new Date(Date.now() - 7200000),
          expiresAt: new Date(Date.now() - 3600000),
          acceptedByUserId: a.id,
          consumedAt: new Date(Date.now() - 4000000),
        }),
      );
    }));
  it('prevents duplicate live assistance, enforces consent clock and terminal rejection', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        ws = await workspace(c, a);
      await member(c, ws, b);
      const p = await plan(c, ws, a),
        t = await task(c, ws, p, a);
      const values = {
        workspaceId: ws.id,
        taskId: t.id,
        requestedByUserId: a.id,
        helperUserId: b.id,
      };
      const assistance = await insert(c, 'TaskAssistanceRequest', values);
      await invalid(
        c,
        () => insert(c, 'TaskAssistanceRequest', values),
        '23505',
      );
      await invalid(c, () =>
        c.query(
          'UPDATE "TaskAssistanceRequest" SET status=\'PENDING_APPROVAL\' WHERE id=$1',
          [assistance.id],
        ),
      );
      await c.query(
        'UPDATE "TaskAssistanceRequest" SET status=\'PENDING_APPROVAL\',"helperRespondedAt"=now(),"reviewStartsAt"=now(),"autoApproveAt"=now()+interval \'24 hours\' WHERE id=$1',
        [assistance.id],
      );
      await invalid(c, () =>
        c.query(
          'UPDATE "TaskAssistanceRequest" SET status=\'AUTO_APPROVED\' WHERE id=$1',
          [assistance.id],
        ),
      );
      await c.query(
        'UPDATE "TaskAssistanceRequest" SET status=\'REJECTED\',"reviewedAt"=now(),"reviewedByUserId"=$2 WHERE id=$1',
        [assistance.id, a.id],
      );
      await invalid(c, () =>
        c.query(
          'UPDATE "TaskAssistanceRequest" SET status=\'AUTO_APPROVED\',"reviewedAt"=NULL,"reviewedByUserId"=NULL WHERE id=$1',
          [assistance.id],
        ),
      );
      await insert(c, 'TaskAssistanceRequest', values);
    }));
  it('requires exactly two distinct canonical DM participants and disallows duplicates', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        third = await user(c);
      await invalid(c, () =>
        insert(c, 'DirectConversation', { pairKey: randomUUID() }),
      );
      const conversation = await dm(c, a, b);
      await invalid(c, () =>
        insert(c, 'DirectConversationParticipant', {
          conversationId: conversation.id,
          userId: third.id,
        }),
      );
      await invalid(
        c,
        () =>
          insert(c, 'DirectConversationParticipant', {
            conversationId: conversation.id,
            userId: a.id,
          }),
        '23505',
      );
      await invalid(c, () => dm(c, b, a), '23505');
      await invalid(c, () =>
        c.query(
          'DELETE FROM "DirectConversationParticipant" WHERE "conversationId"=$1 AND "userId"=$2',
          [conversation.id, b.id],
        ),
      );
    }));
  it('requires same-conversation replies and participants as message senders', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        third = await user(c),
        one = await dm(c, a, b),
        two = await dm(c, a, third);
      const first = await message(c, one, a);
      await message(c, one, b, { replyToMessageId: first.id });
      await invalid(
        c,
        () => message(c, two, a, { replyToMessageId: first.id }),
        '23503',
      );
      await invalid(c, () => message(c, one, third));
      await invalid(c, () => message(c, one, a, { roomId: randomUUID() }));
      await invalid(c, () =>
        c.query('UPDATE "ChatMessage" SET "conversationId"=$2 WHERE id=$1', [
          first.id,
          two.id,
        ]),
      );
    }));
  it('enforces cursor context, existing message, membership and uniqueness', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        third = await user(c),
        one = await dm(c, a, b),
        two = await dm(c, a, third),
        m = await message(c, one, a),
        other = await message(c, two, a);
      await insert(c, 'ChatReadCursor', {
        userId: b.id,
        conversationId: one.id,
        lastReadMessageId: m.id,
      });
      await invalid(
        c,
        () =>
          insert(c, 'ChatReadCursor', {
            userId: b.id,
            conversationId: one.id,
            lastReadMessageId: m.id,
          }),
        '23505',
      );
      await invalid(c, () =>
        insert(c, 'ChatReadCursor', {
          userId: third.id,
          conversationId: one.id,
        }),
      );
      await invalid(
        c,
        () =>
          insert(c, 'ChatReadCursor', {
            userId: a.id,
            conversationId: one.id,
            lastReadMessageId: other.id,
          }),
        '23503',
      );
      await invalid(
        c,
        () =>
          insert(c, 'ChatReadCursor', {
            userId: a.id,
            conversationId: one.id,
            lastReadMessageId: randomUUID(),
          }),
        '23503',
      );
    }));
  it('keeps workspace chat replies and cursors in the room and attachments bound to upload context', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        ws = await workspace(c, a),
        other = await workspace(c, b);
      const room = await insert(c, 'WorkspaceChatRoom', { workspaceId: ws.id }),
        otherRoom = await insert(c, 'WorkspaceChatRoom', {
          workspaceId: other.id,
        });
      const values = {
        roomId: room.id,
        workspaceId: ws.id,
        senderId: a.id,
        text: 'Synthetic',
        clientMessageId: randomUUID(),
      };
      const m = await insert(c, 'ChatMessage', values);
      await invalid(
        c,
        () =>
          insert(c, 'ChatMessage', {
            ...values,
            roomId: otherRoom.id,
            clientMessageId: randomUUID(),
          }),
        '23503',
      );
      await invalid(
        c,
        () =>
          insert(c, 'ChatMessage', {
            roomId: otherRoom.id,
            workspaceId: other.id,
            senderId: b.id,
            clientMessageId: randomUUID(),
            replyToMessageId: m.id,
          }),
        '23503',
      );
      await insert(c, 'ChatReadCursor', {
        roomId: room.id,
        workspaceId: ws.id,
        userId: a.id,
        lastReadMessageId: m.id,
      });
      await invalid(c, () =>
        insert(c, 'ChatReadCursor', {
          roomId: room.id,
          workspaceId: ws.id,
          userId: b.id,
        }),
      );
      const attachment = {
        roomId: room.id,
        workspaceId: ws.id,
        messageId: m.id,
        uploadedById: a.id,
        storageKey: randomUUID(),
        originalName: 'synthetic.txt',
        claimedMime: 'text/plain',
        byteSize: 1n,
        status: 'READY',
        verifiedMime: 'text/plain',
        scannedAt: new Date(),
      };
      await insert(c, 'ChatAttachment', attachment);
      await invalid(
        c,
        () =>
          insert(c, 'ChatAttachment', {
            ...attachment,
            roomId: otherRoom.id,
            workspaceId: other.id,
            uploadedById: b.id,
            storageKey: randomUUID(),
          }),
        '23503',
      );
    }));
  it('supports audited soft deletion/restoration and blocks hard task deletion or archived plan writes', () =>
    tx(async (c) => {
      const a = await user(c),
        ws = await workspace(c, a),
        p = await plan(c, ws, a),
        t = await task(c, ws, p, a);
      await invalid(c, () =>
        c.query('UPDATE "Task" SET "deletedAt"=now() WHERE id=$1', [t.id]),
      );
      await c.query(
        'UPDATE "Task" SET "deletedAt"=now(),"deletedById"=$2 WHERE id=$1',
        [t.id, a.id],
      );
      await c.query(
        'UPDATE "Task" SET "deletedAt"=NULL,"deletedById"=NULL WHERE id=$1',
        [t.id],
      );
      await invalid(c, () => c.query('DELETE FROM "Task" WHERE id=$1', [t.id]));
      await c.query(
        'UPDATE "Plan" SET "archivedAt"=now(),"archivedById"=$2 WHERE id=$1',
        [p.id, a.id],
      );
      await invalid(c, () =>
        c.query('UPDATE "Task" SET title=\'changed\' WHERE id=$1', [t.id]),
      );
    }));
  it('prevents personal ownership transfer and workspace restoration without an active owner', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        ws = await workspace(c, a, { kind: 'PERSONAL' });
      await invalid(c, () =>
        c.query('UPDATE "Workspace" SET "ownerUserId"=$2 WHERE id=$1', [
          ws.id,
          b.id,
        ]),
      );
      await c.query(
        'UPDATE "Workspace" SET status=\'DELETED\',"deletedAt"=now() WHERE id=$1',
        [ws.id],
      );
      await c.query(
        'UPDATE "WorkspaceMember" SET status=\'REMOVED\',"removedAt"=now() WHERE "workspaceId"=$1',
        [ws.id],
      );
      await invalid(c, () =>
        c.query(
          'UPDATE "Workspace" SET status=\'ACTIVE\',"deletedAt"=NULL WHERE id=$1',
          [ws.id],
        ),
      );
    }));
  it('separates customer/staff credentials, sessions, role enums and audit actors', () =>
    tx(async (c) => {
      const a = await user(c);
      const staff = await insert(c, 'ManagementStaff', {
        emailNormalized: a.emailNormalized,
        role: 'SUPER_ADMIN',
        bootstrapAccount: true,
      });
      await insert(c, 'ManagementCredential', {
        staffId: staff.id,
        passwordHash: 'synthetic',
      });
      await invalid(
        c,
        () =>
          insert(c, 'ManagementCredential', {
            staffId: a.id,
            passwordHash: 'synthetic',
          }),
        '23503',
      );
      await invalid(
        c,
        () =>
          insert(c, 'Session', {
            userId: staff.id,
            refreshTokenHash: randomUUID(),
            tokenFamilyId: randomUUID(),
            expiresAt: new Date(Date.now() + 3600000),
          }),
        '23503',
      );
      await invalid(
        c,
        () =>
          insert(c, 'ManagementStaff', {
            emailNormalized: `${randomUUID()}@example.invalid`,
            role: 'OWNER',
          }),
        '22P02',
      );
      await insert(c, 'ManagementAuditEvent', {
        actorStaffId: staff.id,
        action: 'SYNTHETIC',
        targetType: 'ManagementStaff',
        targetId: staff.id,
        outcome: 'SUCCESS',
      });
      await invalid(
        c,
        () =>
          insert(c, 'AuditEvent', {
            actorUserId: staff.id,
            action: 'SYNTHETIC',
            entityType: 'User',
            entityId: a.id,
          }),
        '23503',
      );
      await invalid(
        c,
        () => c.query('DELETE FROM "ManagementStaff" WHERE id=$1', [staff.id]),
        '23503',
      );
    }));
  it('restricts customer erasure cascades and preserves audit/privacy references', () =>
    tx(async (c) => {
      const a = await user(c),
        ws = await workspace(c, a);
      await insert(c, 'Profile', { userId: a.id, displayName: 'Synthetic' });
      await insert(c, 'AuditEvent', {
        workspaceId: ws.id,
        actorUserId: a.id,
        entityType: 'Workspace',
        entityId: ws.id,
        action: 'SYNTHETIC',
      });
      await insert(c, 'ErasureRequest', { userId: a.id });
      await insert(c, 'LegalHold', {
        subjectUserId: a.id,
        createdByUserId: a.id,
        authorityRef: 'synthetic',
        scope: 'synthetic',
        reviewAt: new Date(),
      });
      await invalid(
        c,
        () => c.query('DELETE FROM "User" WHERE id=$1', [a.id]),
        '23503',
      );
      await invalid(
        c,
        () =>
          c.query('UPDATE "User" SET id=$2 WHERE id=$1', [a.id, randomUUID()]),
        '23503',
      );
      expect(
        Number(
          (
            await c.query(
              'SELECT count(*) FROM "AuditEvent" WHERE "actorUserId"=$1',
              [a.id],
            )
          ).rows[0].count,
        ),
      ).toBe(1);
    }));
  it('revokes new chat writes and cursor advances after membership removal without erasing history', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        ws = await workspace(c, a);
      const membership = await member(c, ws, b);
      const room = await insert(c, 'WorkspaceChatRoom', { workspaceId: ws.id });
      const m = await insert(c, 'ChatMessage', {
        roomId: room.id,
        workspaceId: ws.id,
        senderId: b.id,
        text: 'synthetic',
        clientMessageId: randomUUID(),
      });
      const cursor = await insert(c, 'ChatReadCursor', {
        roomId: room.id,
        workspaceId: ws.id,
        userId: b.id,
        lastReadMessageId: m.id,
      });
      await c.query(
        `UPDATE "WorkspaceMember" SET status='REMOVED',"removedAt"=now() WHERE id=$1`,
        [membership.id],
      );
      await invalid(c, () =>
        c.query(`UPDATE "ChatReadCursor" SET "lastReadAt"=now() WHERE id=$1`, [
          cursor.id,
        ]),
      );
      await invalid(c, () =>
        insert(c, 'ChatMessage', {
          roomId: room.id,
          workspaceId: ws.id,
          senderId: b.id,
          text: 'synthetic',
          clientMessageId: randomUUID(),
        }),
      );
      expect(
        (await c.query('SELECT id FROM "ChatMessage" WHERE id=$1', [m.id]))
          .rowCount,
      ).toBe(1);
    }));
  it('keeps audit events append-only and staff access pending until setup completes', () =>
    tx(async (c) => {
      const a = await user(c),
        event = await insert(c, 'AuditEvent', {
          actorUserId: a.id,
          entityType: 'User',
          entityId: a.id,
          action: 'SYNTHETIC',
        });
      await invalid(c, () =>
        c.query(`DELETE FROM "AuditEvent" WHERE id=$1`, [event.id]),
      );
      await invalid(c, () =>
        c.query(`UPDATE "AuditEvent" SET action='CHANGED' WHERE id=$1`, [
          event.id,
        ]),
      );
      await invalid(c, () =>
        insert(c, 'ManagementStaff', {
          emailNormalized: `${randomUUID()}@example.invalid`,
          role: 'ADMIN',
          status: 'ACTIVE',
        }),
      );
      const staff = await insert(c, 'ManagementStaff', {
        emailNormalized: `${randomUUID()}@example.invalid`,
        role: 'ADMIN',
      });
      await insert(c, 'ManagementMfaFactor', {
        staffId: staff.id,
        type: 'TOTP',
        encryptedSecret: 'synthetic-ciphertext-only',
      });
      await invalid(c, () =>
        insert(c, 'ManagementMfaFactor', {
          staffId: staff.id,
          type: 'PASSKEY',
          encryptedSecret: 'wrong-kind',
        }),
      );
    }));
  it('serializes concurrent owner removal: the second transaction cannot leave an ownerless active workspace', async () => {
    const a = await pool.connect(),
      b = await pool.connect();
    try {
      await a.query('BEGIN');
      const owner = await user(a),
        next = await user(a),
        ws = await workspace(a, owner);
      await member(a, ws, next);
      await a.query('COMMIT');
      await a.query('BEGIN');
      await b.query('BEGIN');
      await b.query("SET LOCAL lock_timeout='2s'");
      await a.query(
        `UPDATE "WorkspaceMember" SET role='MEMBER' WHERE "workspaceId"=$1 AND "userId"=$2`,
        [ws.id, owner.id],
      );
      await a.query(
        `UPDATE "WorkspaceMember" SET role='OWNER' WHERE "workspaceId"=$1 AND "userId"=$2`,
        [ws.id, next.id],
      );
      await a.query(`UPDATE "Workspace" SET "ownerUserId"=$2 WHERE id=$1`, [
        ws.id,
        next.id,
      ]);
      const pending = b.query(
        `UPDATE "WorkspaceMember" SET status='REMOVED',"removedAt"=now() WHERE "workspaceId"=$1 AND "userId"=$2`,
        [ws.id, next.id],
      );
      await a.query('COMMIT');
      await pending;
      await expect(b.query('COMMIT')).rejects.toMatchObject({ code: '23514' });
    } finally {
      await a.query('ROLLBACK');
      await b.query('ROLLBACK');
      a.release();
      b.release();
    }
  });
  it('unique pending invitation consumption yields exactly one winner under concurrent updates', async () => {
    const a = await pool.connect(),
      b = await pool.connect();
    try {
      await a.query('BEGIN');
      const owner = await user(a),
        recipient = await user(a),
        ws = await workspace(a, owner);
      const invitation = await insert(a, 'WorkspaceInvitation', {
        workspaceId: ws.id,
        issuedByUserId: owner.id,
        inviteeEmailNormalized: recipient.emailNormalized,
        tokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 3600000),
      });
      await a.query('COMMIT');
      await a.query('BEGIN');
      await b.query('BEGIN');
      const sql =
        'UPDATE "WorkspaceInvitation" SET "acceptedByUserId"=$2,"consumedAt"=clock_timestamp() WHERE id=$1 AND "consumedAt" IS NULL AND "revokedAt" IS NULL';
      const first = await a.query(sql, [invitation.id, recipient.id]);
      const pending = b.query(sql, [invitation.id, recipient.id]);
      await a.query('COMMIT');
      const second = await pending;
      await b.query('COMMIT');
      expect(first.rowCount + second.rowCount).toBe(1);
    } finally {
      await a.query('ROLLBACK');
      await b.query('ROLLBACK');
      a.release();
      b.release();
    }
  });

  it('rejects one-participant and noncanonical DM transactions', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c);
      await invalid(c, async () => {
        const conv = await insert(c, 'DirectConversation', {
          pairKey: [a.id, b.id].sort().join(':'),
        });
        await insert(c, 'DirectConversationParticipant', {
          conversationId: conv.id,
          userId: a.id,
        });
      });
      await invalid(c, async () => {
        const conv = await insert(c, 'DirectConversation', {
          pairKey: 'not-a-canonical-pair',
        });
        for (const u of [a, b])
          await insert(c, 'DirectConversationParticipant', {
            conversationId: conv.id,
            userId: u.id,
          });
      });
    }));
  it('keeps staff invitations email-bound and single-use', () =>
    tx(async (c) => {
      const issuer = await insert(c, 'ManagementStaff', {
        emailNormalized: `${randomUUID()}@example.invalid`,
        role: 'SUPER_ADMIN',
      });
      const recipient = await insert(c, 'ManagementStaff', {
        emailNormalized: `${randomUUID()}@example.invalid`,
        role: 'OPS',
      });
      const invitation = await insert(c, 'ManagementInvitation', {
        invitedEmail: recipient.emailNormalized,
        assignedRole: 'OPS',
        tokenHash: randomUUID(),
        createdByStaffId: issuer.id,
        expiresAt: new Date(Date.now() + 3600000),
      });
      await invalid(c, () =>
        c.query(
          'UPDATE "ManagementInvitation" SET "acceptedByStaffId"=$2,"acceptedAt"=clock_timestamp() WHERE id=$1',
          [invitation.id, issuer.id],
        ),
      );
      await c.query(
        'UPDATE "ManagementInvitation" SET "acceptedByStaffId"=$2,"acceptedAt"=clock_timestamp() WHERE id=$1',
        [invitation.id, recipient.id],
      );
      await invalid(c, () =>
        c.query(
          'UPDATE "ManagementInvitation" SET "acceptedByStaffId"=NULL,"acceptedAt"=NULL WHERE id=$1',
          [invitation.id],
        ),
      );
    }));
  it('permits attachment-only messages atomically and refuses empty/unscanned/rebound attachments', () =>
    tx(async (c) => {
      const a = await user(c),
        b = await user(c),
        conversation = await dm(c, a, b);
      await invalid(c, () => message(c, conversation, a, { text: null }));
      const m = await message(c, conversation, a, { text: null });
      const values = {
        conversationId: conversation.id,
        uploadedById: a.id,
        storageKey: randomUUID(),
        originalName: 'synthetic.txt',
        claimedMime: 'text/plain',
        byteSize: 1n,
      };
      await invalid(c, () =>
        insert(c, 'ChatAttachment', { ...values, messageId: m.id }),
      );
      const attachment = await insert(c, 'ChatAttachment', {
        ...values,
        messageId: m.id,
        status: 'READY',
        verifiedMime: 'text/plain',
        scannedAt: new Date(),
      });
      const second = await message(c, conversation, a);
      await invalid(c, () =>
        c.query('UPDATE "ChatAttachment" SET "messageId"=$2 WHERE id=$1', [
          attachment.id,
          second.id,
        ]),
      );
    }));

  it('writes the consolidated domain with the generated Prisma 7 client and pg adapter', async () => {
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: databaseUrl }),
      log: [],
      errorFormat: 'minimal',
    });
    const rollback = new Error('synthetic rollback');
    try {
      await expect(
        prisma.$transaction(async (tx) => {
          const owner = await tx.user.create({
            data: {
              emailNormalized: `${randomUUID()}@example.invalid`,
              passwordHash: 'synthetic',
              status: 'ACTIVE',
              emailVerifiedAt: new Date(),
            },
          });
          const ws = await tx.workspace.create({
            data: {
              kind: 'GROUP',
              name: 'Synthetic Prisma workspace',
              createdById: owner.id,
              ownerUserId: owner.id,
            },
          });
          await tx.workspaceMember.create({
            data: { workspaceId: ws.id, userId: owner.id, role: 'OWNER' },
          });
          const p = await tx.plan.create({
            data: {
              workspaceId: ws.id,
              createdById: owner.id,
              title: 'Synthetic',
            },
          });
          const t = await tx.task.create({
            data: {
              workspaceId: ws.id,
              planId: p.id,
              createdById: owner.id,
              title: 'Synthetic',
            },
          });
          expect(t.workspaceId).toBe(ws.id);
          await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
          throw rollback;
        }),
      ).rejects.toBe(rollback);
    } finally {
      await prisma.$disconnect();
    }
  });
  it('creates one canonical conversation under concurrent pair creation', async () => {
    const a = await pool.connect(),
      b = await pool.connect();
    try {
      await a.query('BEGIN');
      const first = await user(a),
        second = await user(a);
      await a.query('COMMIT');
      await a.query('BEGIN');
      await b.query('BEGIN');
      await dm(a, first, second);
      const pending = dm(b, second, first).catch((error) => error);
      await a.query('COMMIT');
      expect(await pending).toMatchObject({ code: '23505' });
    } finally {
      await a.query('ROLLBACK');
      await b.query('ROLLBACK');
      a.release();
      b.release();
    }
  });
  it('serializes removal of the last ready attachments to prevent content write skew', async () => {
    const a = await pool.connect(),
      b = await pool.connect();
    try {
      await a.query('BEGIN');
      const first = await user(a),
        second = await user(a),
        conversation = await dm(a, first, second),
        m = await message(a, conversation, first, { text: null });
      const values = {
        conversationId: conversation.id,
        messageId: m.id,
        uploadedById: first.id,
        originalName: 'synthetic.txt',
        claimedMime: 'text/plain',
        byteSize: 1n,
        status: 'READY',
        verifiedMime: 'text/plain',
        scannedAt: new Date(),
      };
      const one = await insert(a, 'ChatAttachment', {
          ...values,
          storageKey: randomUUID(),
        }),
        two = await insert(a, 'ChatAttachment', {
          ...values,
          storageKey: randomUUID(),
        });
      await a.query('COMMIT');
      await a.query('BEGIN');
      await b.query('BEGIN');
      const sql =
        'UPDATE "ChatAttachment" SET status=\'DELETED\',"deletedAt"=now() WHERE id=$1';
      await a.query(sql, [one.id]);
      const pending = b.query(sql, [two.id]);
      await a.query('COMMIT');
      await pending;
      await expect(b.query('COMMIT')).rejects.toMatchObject({ code: '23514' });
    } finally {
      await a.query('ROLLBACK');
      await b.query('ROLLBACK');
      a.release();
      b.release();
    }
  });
});
