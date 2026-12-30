import { mkdtempSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { Client } from 'pg';
// Called only by the disposable local runner; seed valid rows at the selected schema version.
export async function prepareLegacy(env, through = 4) {
  const url = new URL(env.TEST_DATABASE_URL);
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    !url.pathname.startsWith('/circleup_test_be002_')
  )
    throw new Error('Legacy fixture requires disposable local database');
  const temp = mkdtempSync(join(tmpdir(), 'circleup-legacy-'));
  const names = [
    '20261024000100_initial_domain',
    '20261024000200_customer_auth_security',
    '20261024000300_management_auth_mfa',
    '20261024000400_workspace_lifecycle',
  ];
  if (through >= 5) names.push('20261025000100_task_completion');
  if (through >= 6) names.push('20261025000200_assistance_processing');
  if (through >= 7) names.push('20261025000300_notification_delivery');
  if (through >= 8) names.push('20261025000400_workspace_chat');
  if (through >= 9) names.push('20261025000500_private_direct_messages');
  if (through >= 10) names.push('20261025000600_secure_files');
  if (through >= 11) names.push('20261025000700_discussions_moderation');
  if (through >= 12) names.push('20261026000100_comment_timestamp_default');
  try {
    for (const name of names)
      cpSync(
        resolve('prisma/migrations', name),
        join(temp, 'migrations', name),
        { recursive: true },
      );
    cpSync(
      resolve('prisma/migrations/migration_lock.toml'),
      join(temp, 'migrations/migration_lock.toml'),
    );
    writeFileSync(
      join(temp, 'prisma.config.ts'),
      `import {defineConfig} from ${JSON.stringify(resolve('node_modules/prisma/config.js'))};\nexport default defineConfig({schema:${JSON.stringify(resolve('prisma/schema.prisma'))},migrations:{path:${JSON.stringify(join(temp, 'migrations'))}},datasource:{url:process.env.DATABASE_URL}});\n`,
    );
    if (
      spawnSync(
        'npx',
        [
          'prisma',
          'migrate',
          'deploy',
          '--config',
          join(temp, 'prisma.config.ts'),
        ],
        { env, stdio: 'inherit' },
      ).status !== 0
    )
      throw new Error('Legacy baseline migration failed');
    const db = new Client({ connectionString: url.toString() });
    await db.connect();
    const u = randomUUID(),
      w = randomUUID(),
      p = randomUUID(),
      t = randomUUID();
    try {
      await db.query('BEGIN');
      await db.query(
        'INSERT INTO "User" (id,"emailNormalized","passwordHash",status,"emailVerifiedAt","updatedAt") VALUES ($1,$2,\'synthetic-only\',\'ACTIVE\',now(),now())',
        [u, u + '@example.invalid'],
      );
      await db.query(
        'INSERT INTO "Workspace" (id,kind,name,"ownerUserId","createdById","updatedAt") VALUES ($1,\'GROUP\',\'Legacy fixture\',$2,$2,now())',
        [w, u],
      );
      await db.query(
        'INSERT INTO "WorkspaceMember" (id,"workspaceId","userId",role,"updatedAt") VALUES ($1,$2,$3,\'OWNER\',now())',
        [randomUUID(), w, u],
      );
      await db.query(
        'INSERT INTO "Plan" (id,"workspaceId","createdById",title,"updatedAt") VALUES ($1,$2,$3,\'Legacy fixture\',now())',
        [p, w, u],
      );
      await db.query(
        'INSERT INTO "Task" (id,"workspaceId","planId","createdById","assigneeUserId","assignmentSource",title,status,"updatedAt") VALUES ($1,$2,$3,$4,$4,\'DIRECT\',\'Legacy completed\',\'COMPLETED\',now())',
        [t, w, p, u],
      );
      if (through >= 5) {
        const unassigned = randomUUID();
        await db.query(
          'INSERT INTO "Task" (id,"workspaceId","planId","createdById",title,"updatedAt") VALUES ($1,$2,$3,$4,\'Legacy unknown\',now())',
          [unassigned, w, p, u],
        );
        env.LEGACY_UNASSIGNED_TASK_ID = unassigned;
      }
      if (through >= 9) {
        const oldTaskAttachment = randomUUID();
        await db.query(
          `INSERT INTO "TaskAttachment" (id,"taskId","uploadedByUserId","objectKey","originalFilename","mimeType","sizeBytes","scanStatus","workspaceId") VALUES ($1,$2,$3,$4,'private legacy.txt','text/plain',8,'CLEAN',$5)`,
          [oldTaskAttachment, t, u, randomUUID(), w],
        );
        env.LEGACY_FILE_TASK_ATTACHMENT_ID = oldTaskAttachment;
      }
      if (through >= 10) {
        const oldComment = randomUUID();
        await db.query(
          'INSERT INTO "TaskComment" (id,"workspaceId","taskId","authorUserId",body,"createdAt","updatedAt") VALUES($1,$2,$3,$4,$5,$6,now())',
          [
            oldComment,
            w,
            t,
            u,
            'Legacy private comment',
            '2026-09-01T00:00:00.000Z',
          ],
        );
        env.LEGACY_TASK_COMMENT_ID = oldComment;
      }
      if (through >= 5)
        await db.query(
          'UPDATE "Plan" SET "archivedAt"=now(),"archivedById"=$2 WHERE id=$1',
          [p, u],
        );
      if (through === 6) {
        const event = randomUUID(),
          notification = randomUUID();
        await db.query(
          'INSERT INTO "OutboxEvent" (id,kind,"processedAt") VALUES ($1,\'TASK_ASSIGNED\',now())',
          [event],
        );
        await db.query(
          'INSERT INTO "Notification" (id,"userId",kind,"readAt","safePayload") VALUES ($1,$2,\'TASK_ASSIGNED\',now(),$3::jsonb)',
          [notification, u, JSON.stringify({ eventId: event })],
        );
        env.LEGACY_NOTIFICATION_ID = notification;
        env.LEGACY_OUTBOX_ID = event;
      }
      if (through >= 7) {
        const room = randomUUID(),
          message = randomUUID();
        await db.query(
          'INSERT INTO "WorkspaceChatRoom" (id,"workspaceId") VALUES ($1,$2)',
          [room, w],
        );
        await db.query(
          'INSERT INTO "ChatMessage" (id,"roomId","workspaceId","senderId",text,"clientMessageId","updatedAt") VALUES ($1,$2,$3,$4,\'Synthetic legacy chat\',$5,now())',
          [message, room, w, u, randomUUID()],
        );
        env.LEGACY_CHAT_MESSAGE_ID = message;
        env.LEGACY_CHAT_OWNER_ID = u;
        env.LEGACY_CHAT_WORKSPACE_ID = w;
      }
      if (through >= 9) {
        const oldAttachment = randomUUID();
        await db.query(
          `INSERT INTO "ChatAttachment" (id,"messageId","uploadedById","storageKey","originalName","claimedMime","verifiedMime","byteSize",status,"scannedAt","workspaceId","roomId") SELECT $1,id,"senderId",$2,'private legacy.txt','text/plain','text/plain',8,'READY',now(),"workspaceId","roomId" FROM "ChatMessage" WHERE id=$3`,
          [oldAttachment, randomUUID(), env.LEGACY_CHAT_MESSAGE_ID],
        );
        env.LEGACY_FILE_ATTACHMENT_ID = oldAttachment;
      }
      if (through >= 8) {
        const peer = randomUUID(),
          conversation = randomUUID(),
          request = randomUUID();
        await db.query(
          'INSERT INTO "User" (id,"emailNormalized","passwordHash",status,"emailVerifiedAt","updatedAt") VALUES ($1,$2,\'synthetic\',\'ACTIVE\',now(),now())',
          [peer, peer + '@example.invalid'],
        );
        const key = [u, peer].sort().join(':');
        await db.query(
          'INSERT INTO "DirectConversation" (id,"pairKey","updatedAt") VALUES ($1,$2,now())',
          [conversation, key],
        );
        for (const userId of [u, peer])
          await db.query(
            'INSERT INTO "DirectConversationParticipant" (id,"conversationId","userId") VALUES ($1,$2,$3)',
            [randomUUID(), conversation, userId],
          );
        await db.query(
          'INSERT INTO "DirectMessageRequest" (id,"senderId","recipientId") VALUES ($1,$2,$3)',
          [request, u, peer],
        );
        env.LEGACY_DM_CONVERSATION_ID = conversation;
        env.LEGACY_DM_OWNER_ID = u;
        env.LEGACY_DM_REQUEST_ID = request;
      }
      if (through === 10) {
        const oldReport = randomUUID();
        await db.query(
          'INSERT INTO "ChatMessageReport" (id,"messageId","reporterId",reason) VALUES($1,$2,$3,$4)',
          [oldReport, env.LEGACY_CHAT_MESSAGE_ID, u, 'Legacy private report'],
        );
        env.LEGACY_UNVERSIONED_REPORT_ID = oldReport;
      }
      await db.query('COMMIT');
      env.LEGACY_COMPLETED_TASK_ID = t;
      console.log(
        'Created completed-task fixture before completion timestamp migration',
      );
    } finally {
      await db.end();
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
