BEGIN;
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED', 'DELETION_PENDING');

-- CreateEnum
CREATE TYPE "WorkspaceKind" AS ENUM ('PERSONAL', 'GROUP', 'BUSINESS');

-- CreateEnum
CREATE TYPE "WorkspaceStatus" AS ENUM ('ACTIVE', 'ARCHIVED', 'DELETED');

-- CreateEnum
CREATE TYPE "WorkspaceRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'REMOVED');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "TokenPurpose" AS ENUM ('VERIFY_EMAIL', 'RESET_PASSWORD');

-- CreateEnum
CREATE TYPE "TransferStatus" AS ENUM ('PENDING', 'ACCEPTED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "SuggestionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ScanStatus" AS ENUM ('PENDING', 'CLEAN', 'REJECTED');

-- CreateEnum
CREATE TYPE "ErasureStatus" AS ENUM ('REQUESTED', 'BLOCKED', 'PROCESSING', 'COMPLETED', 'REJECTED');

-- CreateEnum
CREATE TYPE "HoldStatus" AS ENUM ('ACTIVE', 'RELEASED');

-- CreateEnum
CREATE TYPE "TaskAssignmentSource" AS ENUM ('DIRECT', 'SELF_ASSIGNED', 'VOLUNTEERED');

-- CreateEnum
CREATE TYPE "AssistanceRequestStatus" AS ENUM ('PENDING_HELPER', 'PENDING_APPROVAL', 'APPROVED', 'AUTO_APPROVED', 'REJECTED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ManagementRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'OPS', 'CUSTOMER_SERVICE');

-- CreateEnum
CREATE TYPE "ManagementStaffStatus" AS ENUM ('PENDING_SETUP', 'ACTIVE', 'SUSPENDED', 'DISABLED');

-- CreateEnum
CREATE TYPE "ManagementTokenPurpose" AS ENUM ('INVITATION', 'PASSWORD_RESET', 'MFA_RECOVERY');

-- CreateEnum
CREATE TYPE "ManagementMfaType" AS ENUM ('TOTP', 'PASSKEY');

-- CreateEnum
CREATE TYPE "ChatMessageStatus" AS ENUM ('ACTIVE', 'DELETED', 'MODERATED');

-- CreateEnum
CREATE TYPE "ChatAttachmentStatus" AS ENUM ('PENDING_UPLOAD', 'SCANNING', 'READY', 'REJECTED', 'DELETED');

-- CreateEnum
CREATE TYPE "DirectMessageRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "emailNormalized" VARCHAR(320) NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "emailVerifiedAt" TIMESTAMPTZ(3),
    "passwordChangedAt" TIMESTAMPTZ(3),
    "lastLoginAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Profile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "displayName" VARCHAR(120) NOT NULL,
    "givenName" VARCHAR(120),
    "familyName" VARCHAR(120),
    "avatarObjectKey" TEXT,
    "locale" VARCHAR(24),
    "timeZone" VARCHAR(64),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "tokenFamilyId" UUID NOT NULL,
    "deviceLabel" VARCHAR(120),
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "rotatedAt" TIMESTAMPTZ(3),
    "lastUsedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthToken" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "purpose" "TokenPurpose" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "consumedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Workspace" (
    "id" UUID NOT NULL,
    "kind" "WorkspaceKind" NOT NULL,
    "status" "WorkspaceStatus" NOT NULL DEFAULT 'ACTIVE',
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "createdById" UUID NOT NULL,
    "ownerUserId" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "archivedAt" TIMESTAMPTZ(3),
    "deletedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkspaceMember" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" "WorkspaceRole" NOT NULL DEFAULT 'MEMBER',
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "WorkspaceMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkspaceInvitation" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "inviteeEmailNormalized" VARCHAR(320) NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "issuedByUserId" UUID NOT NULL,
    "acceptedByUserId" UUID,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "consumedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkspaceInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OwnershipTransfer" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "fromUserId" UUID NOT NULL,
    "toUserId" UUID NOT NULL,
    "status" "TransferStatus" NOT NULL DEFAULT 'PENDING',
    "initiatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMPTZ(3),
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "OwnershipTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "title" VARCHAR(240) NOT NULL,
    "description" TEXT,
    "dueAt" TIMESTAMPTZ(3),
    "archivedAt" TIMESTAMPTZ(3),
    "archivedById" UUID,
    "deletedAt" TIMESTAMPTZ(3),
    "deletedById" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Task" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "assigneeUserId" UUID,
    "title" VARCHAR(240) NOT NULL,
    "description" TEXT,
    "dueAt" TIMESTAMPTZ(3),
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "version" INTEGER NOT NULL DEFAULT 1,
    "deletedAt" TIMESTAMPTZ(3),
    "deletedById" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "assignmentSource" "TaskAssignmentSource",
    "workspaceId" UUID NOT NULL,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskCollaborator" (
    "taskId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "addedByUserId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMPTZ(3),
    "workspaceId" UUID NOT NULL,

    CONSTRAINT "TaskCollaborator_pkey" PRIMARY KEY ("taskId","userId")
);

-- CreateTable
CREATE TABLE "CollaboratorSuggestion" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "suggestedUserId" UUID NOT NULL,
    "suggestedByUserId" UUID NOT NULL,
    "status" "SuggestionStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMPTZ(3),
    "resolvedByUserId" UUID,
    "workspaceId" UUID NOT NULL,

    CONSTRAINT "CollaboratorSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskComment" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "authorUserId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),
    "deletedById" UUID,
    "workspaceId" UUID NOT NULL,

    CONSTRAINT "TaskComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskAttachment" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "uploadedByUserId" UUID NOT NULL,
    "objectKey" TEXT NOT NULL,
    "originalFilename" VARCHAR(255),
    "mimeType" VARCHAR(150) NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "scanStatus" "ScanStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMPTZ(3),
    "workspaceId" UUID NOT NULL,

    CONSTRAINT "TaskAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationPreference" (
    "userId" UUID NOT NULL,
    "emailReminders" BOOLEAN NOT NULL DEFAULT true,
    "pushReminders" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "NotificationPreference_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "workspaceId" UUID,
    "kind" VARCHAR(100) NOT NULL,
    "safePayload" JSONB NOT NULL DEFAULT '{}',
    "readAt" TIMESTAMPTZ(3),
    "deliveredAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" UUID NOT NULL,
    "workspaceId" UUID,
    "actorUserId" UUID,
    "entityType" VARCHAR(80) NOT NULL,
    "entityId" UUID NOT NULL,
    "action" VARCHAR(120) NOT NULL,
    "fromStatus" VARCHAR(80),
    "toStatus" VARCHAR(80),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutboxEvent" (
    "id" UUID NOT NULL,
    "kind" VARCHAR(100) NOT NULL,
    "safePayload" JSONB NOT NULL DEFAULT '{}',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMPTZ(3),

    CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ErasureRequest" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "status" "ErasureStatus" NOT NULL DEFAULT 'REQUESTED',
    "requestedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueAt" TIMESTAMPTZ(3),
    "processedAt" TIMESTAMPTZ(3),
    "noteCode" VARCHAR(100),

    CONSTRAINT "ErasureRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalHold" (
    "id" UUID NOT NULL,
    "subjectUserId" UUID NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "authorityRef" VARCHAR(240) NOT NULL,
    "scope" VARCHAR(120) NOT NULL,
    "status" "HoldStatus" NOT NULL DEFAULT 'ACTIVE',
    "reviewAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMPTZ(3),

    CONSTRAINT "LegalHold_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskAssistanceRequest" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "requestedByUserId" UUID NOT NULL,
    "helperUserId" UUID NOT NULL,
    "status" "AssistanceRequestStatus" NOT NULL DEFAULT 'PENDING_HELPER',
    "requestMessage" VARCHAR(500),
    "reviewReason" VARCHAR(500),
    "helperRespondedAt" TIMESTAMPTZ(3),
    "reviewStartsAt" TIMESTAMPTZ(3),
    "autoApproveAt" TIMESTAMPTZ(3),
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewedByUserId" UUID,
    "resolvedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "workspaceId" UUID NOT NULL,

    CONSTRAINT "TaskAssistanceRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagementStaff" (
    "id" UUID NOT NULL,
    "emailNormalized" VARCHAR(320) NOT NULL,
    "role" "ManagementRole" NOT NULL,
    "status" "ManagementStaffStatus" NOT NULL DEFAULT 'PENDING_SETUP',
    "emailVerifiedAt" TIMESTAMPTZ(3),
    "mfaEnrolledAt" TIMESTAMPTZ(3),
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT true,
    "bootstrapAccount" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "disabledAt" TIMESTAMPTZ(3),

    CONSTRAINT "ManagementStaff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagementCredential" (
    "staffId" UUID NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "passwordChangedAt" TIMESTAMPTZ(3),
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMPTZ(3),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ManagementCredential_pkey" PRIMARY KEY ("staffId")
);

-- CreateTable
CREATE TABLE "ManagementSession" (
    "id" UUID NOT NULL,
    "staffId" UUID NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "tokenFamilyId" UUID NOT NULL,
    "mfaVerifiedAt" TIMESTAMPTZ(3) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManagementSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagementMfaFactor" (
    "id" UUID NOT NULL,
    "staffId" UUID NOT NULL,
    "type" "ManagementMfaType" NOT NULL,
    "encryptedSecret" TEXT,
    "publicKeyCredential" JSONB,
    "enabledAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManagementMfaFactor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagementInvitation" (
    "id" UUID NOT NULL,
    "invitedEmail" VARCHAR(320) NOT NULL,
    "assignedRole" "ManagementRole" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdByStaffId" UUID NOT NULL,
    "acceptedByStaffId" UUID,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "acceptedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManagementInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManagementAuditEvent" (
    "id" UUID NOT NULL,
    "actorStaffId" UUID,
    "action" VARCHAR(120) NOT NULL,
    "targetType" VARCHAR(80) NOT NULL,
    "targetId" UUID,
    "purposeCode" VARCHAR(100),
    "outcome" VARCHAR(32) NOT NULL,
    "safeMetadata" JSONB NOT NULL DEFAULT '{}',
    "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManagementAuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkspaceChatRoom" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkspaceChatRoom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DirectConversation" (
    "id" UUID NOT NULL,
    "pairKey" VARCHAR(80) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DirectConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DirectConversationParticipant" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hiddenAt" TIMESTAMPTZ(3),

    CONSTRAINT "DirectConversationParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DirectMessageRequest" (
    "id" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "recipientId" UUID NOT NULL,
    "status" "DirectMessageRequestStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMPTZ(3),

    CONSTRAINT "DirectMessageRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserBlock" (
    "id" UUID NOT NULL,
    "blockerId" UUID NOT NULL,
    "blockedId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" UUID NOT NULL,
    "roomId" UUID,
    "conversationId" UUID,
    "senderId" UUID NOT NULL,
    "text" TEXT,
    "replyToMessageId" UUID,
    "clientMessageId" VARCHAR(128) NOT NULL,
    "status" "ChatMessageStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "editedAt" TIMESTAMPTZ(3),
    "deletedAt" TIMESTAMPTZ(3),
    "workspaceId" UUID,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatReaction" (
    "id" UUID NOT NULL,
    "messageId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "emoji" VARCHAR(32) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatReaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatReadCursor" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "roomId" UUID,
    "conversationId" UUID,
    "lastReadMessageId" UUID,
    "lastReadAt" TIMESTAMPTZ(3),
    "workspaceId" UUID,

    CONSTRAINT "ChatReadCursor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatAttachment" (
    "id" UUID NOT NULL,
    "messageId" UUID,
    "uploadedById" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,
    "originalName" VARCHAR(255) NOT NULL,
    "claimedMime" VARCHAR(120) NOT NULL,
    "verifiedMime" VARCHAR(120),
    "byteSize" BIGINT NOT NULL,
    "status" "ChatAttachmentStatus" NOT NULL DEFAULT 'PENDING_UPLOAD',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scannedAt" TIMESTAMPTZ(3),
    "deletedAt" TIMESTAMPTZ(3),
    "workspaceId" UUID,
    "roomId" UUID,
    "conversationId" UUID,

    CONSTRAINT "ChatAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessageReport" (
    "id" UUID NOT NULL,
    "messageId" UUID NOT NULL,
    "reporterId" UUID NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessageReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_emailNormalized_key" ON "User"("emailNormalized");

-- CreateIndex
CREATE INDEX "User_status_deletedAt_idx" ON "User"("status", "deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Profile_userId_key" ON "Profile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_refreshTokenHash_key" ON "Session"("refreshTokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_revokedAt_idx" ON "Session"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "Session_tokenFamilyId_idx" ON "Session"("tokenFamilyId");

-- CreateIndex
CREATE UNIQUE INDEX "AuthToken_tokenHash_key" ON "AuthToken"("tokenHash");

-- CreateIndex
CREATE INDEX "AuthToken_userId_purpose_expiresAt_idx" ON "AuthToken"("userId", "purpose", "expiresAt");

-- CreateIndex
CREATE INDEX "Workspace_ownerUserId_status_idx" ON "Workspace"("ownerUserId", "status");

-- CreateIndex
CREATE INDEX "Workspace_kind_status_idx" ON "Workspace"("kind", "status");

-- CreateIndex
CREATE INDEX "WorkspaceMember_userId_status_idx" ON "WorkspaceMember"("userId", "status");

-- CreateIndex
CREATE INDEX "WorkspaceMember_workspaceId_status_role_idx" ON "WorkspaceMember"("workspaceId", "status", "role");

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceMember_workspaceId_userId_key" ON "WorkspaceMember"("workspaceId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceInvitation_tokenHash_key" ON "WorkspaceInvitation"("tokenHash");

-- CreateIndex
CREATE INDEX "WorkspaceInvitation_workspaceId_inviteeEmailNormalized_idx" ON "WorkspaceInvitation"("workspaceId", "inviteeEmailNormalized");

-- CreateIndex
CREATE INDEX "WorkspaceInvitation_expiresAt_consumedAt_revokedAt_idx" ON "WorkspaceInvitation"("expiresAt", "consumedAt", "revokedAt");

-- CreateIndex
CREATE INDEX "OwnershipTransfer_workspaceId_status_idx" ON "OwnershipTransfer"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "Plan_workspaceId_deletedAt_archivedAt_idx" ON "Plan"("workspaceId", "deletedAt", "archivedAt");

-- CreateIndex
CREATE INDEX "Plan_workspaceId_createdAt_id_idx" ON "Plan"("workspaceId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Plan_id_workspaceId_key" ON "Plan"("id", "workspaceId");

-- CreateIndex
CREATE INDEX "Task_planId_deletedAt_status_idx" ON "Task"("planId", "deletedAt", "status");

-- CreateIndex
CREATE INDEX "Task_assigneeUserId_status_dueAt_idx" ON "Task"("assigneeUserId", "status", "dueAt");

-- CreateIndex
CREATE INDEX "Task_planId_createdAt_id_idx" ON "Task"("planId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Task_id_workspaceId_key" ON "Task"("id", "workspaceId");

-- CreateIndex
CREATE INDEX "TaskCollaborator_userId_removedAt_idx" ON "TaskCollaborator"("userId", "removedAt");

-- CreateIndex
CREATE INDEX "CollaboratorSuggestion_taskId_status_idx" ON "CollaboratorSuggestion"("taskId", "status");

-- CreateIndex
CREATE INDEX "TaskComment_taskId_deletedAt_createdAt_idx" ON "TaskComment"("taskId", "deletedAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TaskAttachment_objectKey_key" ON "TaskAttachment"("objectKey");

-- CreateIndex
CREATE INDEX "TaskAttachment_taskId_deletedAt_idx" ON "TaskAttachment"("taskId", "deletedAt");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_workspaceId_occurredAt_idx" ON "AuditEvent"("workspaceId", "occurredAt");

-- CreateIndex
CREATE INDEX "AuditEvent_entityType_entityId_occurredAt_idx" ON "AuditEvent"("entityType", "entityId", "occurredAt");

-- CreateIndex
CREATE INDEX "OutboxEvent_processedAt_createdAt_idx" ON "OutboxEvent"("processedAt", "createdAt");

-- CreateIndex
CREATE INDEX "ErasureRequest_status_dueAt_idx" ON "ErasureRequest"("status", "dueAt");

-- CreateIndex
CREATE INDEX "LegalHold_subjectUserId_status_idx" ON "LegalHold"("subjectUserId", "status");

-- CreateIndex
CREATE INDEX "TaskAssistanceRequest_status_autoApproveAt_idx" ON "TaskAssistanceRequest"("status", "autoApproveAt");

-- CreateIndex
CREATE INDEX "TaskAssistanceRequest_taskId_status_idx" ON "TaskAssistanceRequest"("taskId", "status");

-- CreateIndex
CREATE INDEX "TaskAssistanceRequest_helperUserId_status_idx" ON "TaskAssistanceRequest"("helperUserId", "status");

-- CreateIndex
CREATE INDEX "TaskAssistanceRequest_requestedByUserId_createdAt_idx" ON "TaskAssistanceRequest"("requestedByUserId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ManagementStaff_emailNormalized_key" ON "ManagementStaff"("emailNormalized");

-- CreateIndex
CREATE INDEX "ManagementStaff_role_status_idx" ON "ManagementStaff"("role", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ManagementSession_refreshTokenHash_key" ON "ManagementSession"("refreshTokenHash");

-- CreateIndex
CREATE INDEX "ManagementSession_staffId_revokedAt_idx" ON "ManagementSession"("staffId", "revokedAt");

-- CreateIndex
CREATE INDEX "ManagementSession_tokenFamilyId_idx" ON "ManagementSession"("tokenFamilyId");

-- CreateIndex
CREATE INDEX "ManagementMfaFactor_staffId_revokedAt_idx" ON "ManagementMfaFactor"("staffId", "revokedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ManagementInvitation_tokenHash_key" ON "ManagementInvitation"("tokenHash");

-- CreateIndex
CREATE INDEX "ManagementInvitation_invitedEmail_expiresAt_idx" ON "ManagementInvitation"("invitedEmail", "expiresAt");

-- CreateIndex
CREATE INDEX "ManagementAuditEvent_actorStaffId_occurredAt_idx" ON "ManagementAuditEvent"("actorStaffId", "occurredAt");

-- CreateIndex
CREATE INDEX "ManagementAuditEvent_targetType_targetId_occurredAt_idx" ON "ManagementAuditEvent"("targetType", "targetId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceChatRoom_workspaceId_key" ON "WorkspaceChatRoom"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceChatRoom_id_workspaceId_key" ON "WorkspaceChatRoom"("id", "workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "DirectConversation_pairKey_key" ON "DirectConversation"("pairKey");

-- CreateIndex
CREATE INDEX "DirectConversationParticipant_userId_joinedAt_idx" ON "DirectConversationParticipant"("userId", "joinedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DirectConversationParticipant_conversationId_userId_key" ON "DirectConversationParticipant"("conversationId", "userId");

-- CreateIndex
CREATE INDEX "DirectMessageRequest_recipientId_status_createdAt_idx" ON "DirectMessageRequest"("recipientId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "DirectMessageRequest_senderId_status_createdAt_idx" ON "DirectMessageRequest"("senderId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "UserBlock_blockerId_blockedId_key" ON "UserBlock"("blockerId", "blockedId");

-- CreateIndex
CREATE INDEX "ChatMessage_roomId_createdAt_id_idx" ON "ChatMessage"("roomId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "ChatMessage_conversationId_createdAt_id_idx" ON "ChatMessage"("conversationId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ChatMessage_senderId_clientMessageId_key" ON "ChatMessage"("senderId", "clientMessageId");

-- CreateIndex
CREATE UNIQUE INDEX "ChatMessage_id_roomId_key" ON "ChatMessage"("id", "roomId");

-- CreateIndex
CREATE UNIQUE INDEX "ChatMessage_id_conversationId_key" ON "ChatMessage"("id", "conversationId");

-- CreateIndex
CREATE UNIQUE INDEX "ChatReaction_messageId_userId_emoji_key" ON "ChatReaction"("messageId", "userId", "emoji");

-- CreateIndex
CREATE INDEX "ChatReadCursor_userId_roomId_idx" ON "ChatReadCursor"("userId", "roomId");

-- CreateIndex
CREATE INDEX "ChatReadCursor_userId_conversationId_idx" ON "ChatReadCursor"("userId", "conversationId");

-- CreateIndex
CREATE UNIQUE INDEX "ChatAttachment_storageKey_key" ON "ChatAttachment"("storageKey");

-- CreateIndex
CREATE INDEX "ChatAttachment_messageId_status_idx" ON "ChatAttachment"("messageId", "status");

-- CreateIndex
CREATE INDEX "ChatAttachment_uploadedById_status_createdAt_idx" ON "ChatAttachment"("uploadedById", "status", "createdAt");

-- CreateIndex
CREATE INDEX "ChatMessageReport_messageId_status_idx" ON "ChatMessageReport"("messageId", "status");

-- CreateIndex
CREATE INDEX "ChatMessageReport_reporterId_createdAt_idx" ON "ChatMessageReport"("reporterId", "createdAt");

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AuthToken" ADD CONSTRAINT "AuthToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "WorkspaceMember" ADD CONSTRAINT "WorkspaceMember_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "WorkspaceMember" ADD CONSTRAINT "WorkspaceMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "WorkspaceInvitation" ADD CONSTRAINT "WorkspaceInvitation_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "WorkspaceInvitation" ADD CONSTRAINT "WorkspaceInvitation_issuedByUserId_fkey" FOREIGN KEY ("issuedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "WorkspaceInvitation" ADD CONSTRAINT "WorkspaceInvitation_acceptedByUserId_fkey" FOREIGN KEY ("acceptedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "WorkspaceInvitation" ADD CONSTRAINT "WorkspaceInvitation_workspaceId_issuedByUserId_fkey" FOREIGN KEY ("workspaceId", "issuedByUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "OwnershipTransfer" ADD CONSTRAINT "OwnershipTransfer_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "OwnershipTransfer" ADD CONSTRAINT "OwnershipTransfer_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "OwnershipTransfer" ADD CONSTRAINT "OwnershipTransfer_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "OwnershipTransfer" ADD CONSTRAINT "OwnershipTransfer_workspaceId_fromUserId_fkey" FOREIGN KEY ("workspaceId", "fromUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "OwnershipTransfer" ADD CONSTRAINT "OwnershipTransfer_workspaceId_toUserId_fkey" FOREIGN KEY ("workspaceId", "toUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_archivedById_fkey" FOREIGN KEY ("archivedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_workspaceId_createdById_fkey" FOREIGN KEY ("workspaceId", "createdById") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_workspaceId_archivedById_fkey" FOREIGN KEY ("workspaceId", "archivedById") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_workspaceId_deletedById_fkey" FOREIGN KEY ("workspaceId", "deletedById") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_planId_workspaceId_fkey" FOREIGN KEY ("planId", "workspaceId") REFERENCES "Plan"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_assigneeUserId_fkey" FOREIGN KEY ("assigneeUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_workspaceId_createdById_fkey" FOREIGN KEY ("workspaceId", "createdById") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_workspaceId_assigneeUserId_fkey" FOREIGN KEY ("workspaceId", "assigneeUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_workspaceId_deletedById_fkey" FOREIGN KEY ("workspaceId", "deletedById") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskCollaborator" ADD CONSTRAINT "TaskCollaborator_taskId_workspaceId_fkey" FOREIGN KEY ("taskId", "workspaceId") REFERENCES "Task"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskCollaborator" ADD CONSTRAINT "TaskCollaborator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskCollaborator" ADD CONSTRAINT "TaskCollaborator_addedByUserId_fkey" FOREIGN KEY ("addedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskCollaborator" ADD CONSTRAINT "TaskCollaborator_workspaceId_userId_fkey" FOREIGN KEY ("workspaceId", "userId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskCollaborator" ADD CONSTRAINT "TaskCollaborator_workspaceId_addedByUserId_fkey" FOREIGN KEY ("workspaceId", "addedByUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CollaboratorSuggestion" ADD CONSTRAINT "CollaboratorSuggestion_taskId_workspaceId_fkey" FOREIGN KEY ("taskId", "workspaceId") REFERENCES "Task"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CollaboratorSuggestion" ADD CONSTRAINT "CollaboratorSuggestion_suggestedUserId_fkey" FOREIGN KEY ("suggestedUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CollaboratorSuggestion" ADD CONSTRAINT "CollaboratorSuggestion_suggestedByUserId_fkey" FOREIGN KEY ("suggestedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CollaboratorSuggestion" ADD CONSTRAINT "CollaboratorSuggestion_resolvedByUserId_fkey" FOREIGN KEY ("resolvedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CollaboratorSuggestion" ADD CONSTRAINT "CollaboratorSuggestion_workspaceId_suggestedUserId_fkey" FOREIGN KEY ("workspaceId", "suggestedUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CollaboratorSuggestion" ADD CONSTRAINT "CollaboratorSuggestion_workspaceId_suggestedByUserId_fkey" FOREIGN KEY ("workspaceId", "suggestedByUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CollaboratorSuggestion" ADD CONSTRAINT "CollaboratorSuggestion_workspaceId_resolvedByUserId_fkey" FOREIGN KEY ("workspaceId", "resolvedByUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskComment" ADD CONSTRAINT "TaskComment_taskId_workspaceId_fkey" FOREIGN KEY ("taskId", "workspaceId") REFERENCES "Task"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskComment" ADD CONSTRAINT "TaskComment_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskComment" ADD CONSTRAINT "TaskComment_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskComment" ADD CONSTRAINT "TaskComment_workspaceId_authorUserId_fkey" FOREIGN KEY ("workspaceId", "authorUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskComment" ADD CONSTRAINT "TaskComment_workspaceId_deletedById_fkey" FOREIGN KEY ("workspaceId", "deletedById") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskAttachment" ADD CONSTRAINT "TaskAttachment_taskId_workspaceId_fkey" FOREIGN KEY ("taskId", "workspaceId") REFERENCES "Task"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskAttachment" ADD CONSTRAINT "TaskAttachment_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskAttachment" ADD CONSTRAINT "TaskAttachment_workspaceId_uploadedByUserId_fkey" FOREIGN KEY ("workspaceId", "uploadedByUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "NotificationPreference" ADD CONSTRAINT "NotificationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_workspaceId_userId_fkey" FOREIGN KEY ("workspaceId", "userId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_workspaceId_actorUserId_fkey" FOREIGN KEY ("workspaceId", "actorUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ErasureRequest" ADD CONSTRAINT "ErasureRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "LegalHold" ADD CONSTRAINT "LegalHold_subjectUserId_fkey" FOREIGN KEY ("subjectUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "LegalHold" ADD CONSTRAINT "LegalHold_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskAssistanceRequest" ADD CONSTRAINT "TaskAssistanceRequest_taskId_workspaceId_fkey" FOREIGN KEY ("taskId", "workspaceId") REFERENCES "Task"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskAssistanceRequest" ADD CONSTRAINT "TaskAssistanceRequest_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskAssistanceRequest" ADD CONSTRAINT "TaskAssistanceRequest_helperUserId_fkey" FOREIGN KEY ("helperUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskAssistanceRequest" ADD CONSTRAINT "TaskAssistanceRequest_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskAssistanceRequest" ADD CONSTRAINT "TaskAssistanceRequest_workspaceId_requestedByUserId_fkey" FOREIGN KEY ("workspaceId", "requestedByUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskAssistanceRequest" ADD CONSTRAINT "TaskAssistanceRequest_workspaceId_helperUserId_fkey" FOREIGN KEY ("workspaceId", "helperUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TaskAssistanceRequest" ADD CONSTRAINT "TaskAssistanceRequest_workspaceId_reviewedByUserId_fkey" FOREIGN KEY ("workspaceId", "reviewedByUserId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ManagementCredential" ADD CONSTRAINT "ManagementCredential_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "ManagementStaff"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ManagementSession" ADD CONSTRAINT "ManagementSession_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "ManagementStaff"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ManagementMfaFactor" ADD CONSTRAINT "ManagementMfaFactor_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "ManagementStaff"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ManagementInvitation" ADD CONSTRAINT "ManagementInvitation_createdByStaffId_fkey" FOREIGN KEY ("createdByStaffId") REFERENCES "ManagementStaff"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ManagementInvitation" ADD CONSTRAINT "ManagementInvitation_acceptedByStaffId_fkey" FOREIGN KEY ("acceptedByStaffId") REFERENCES "ManagementStaff"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ManagementAuditEvent" ADD CONSTRAINT "ManagementAuditEvent_actorStaffId_fkey" FOREIGN KEY ("actorStaffId") REFERENCES "ManagementStaff"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "WorkspaceChatRoom" ADD CONSTRAINT "WorkspaceChatRoom_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DirectConversationParticipant" ADD CONSTRAINT "DirectConversationParticipant_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "DirectConversation"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DirectConversationParticipant" ADD CONSTRAINT "DirectConversationParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DirectMessageRequest" ADD CONSTRAINT "DirectMessageRequest_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DirectMessageRequest" ADD CONSTRAINT "DirectMessageRequest_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "UserBlock" ADD CONSTRAINT "UserBlock_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "UserBlock" ADD CONSTRAINT "UserBlock_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_roomId_workspaceId_fkey" FOREIGN KEY ("roomId", "workspaceId") REFERENCES "WorkspaceChatRoom"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "DirectConversation"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_replyToMessageId_fkey" FOREIGN KEY ("replyToMessageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_workspaceId_senderId_fkey" FOREIGN KEY ("workspaceId", "senderId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_conversationId_senderId_fkey" FOREIGN KEY ("conversationId", "senderId") REFERENCES "DirectConversationParticipant"("conversationId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_replyToMessageId_roomId_fkey" FOREIGN KEY ("replyToMessageId", "roomId") REFERENCES "ChatMessage"("id", "roomId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_replyToMessageId_conversationId_fkey" FOREIGN KEY ("replyToMessageId", "conversationId") REFERENCES "ChatMessage"("id", "conversationId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatReaction" ADD CONSTRAINT "ChatReaction_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatReaction" ADD CONSTRAINT "ChatReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatReadCursor" ADD CONSTRAINT "ChatReadCursor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatReadCursor" ADD CONSTRAINT "ChatReadCursor_workspaceId_userId_fkey" FOREIGN KEY ("workspaceId", "userId") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatReadCursor" ADD CONSTRAINT "ChatReadCursor_conversationId_userId_fkey" FOREIGN KEY ("conversationId", "userId") REFERENCES "DirectConversationParticipant"("conversationId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatReadCursor" ADD CONSTRAINT "ChatReadCursor_roomId_workspaceId_fkey" FOREIGN KEY ("roomId", "workspaceId") REFERENCES "WorkspaceChatRoom"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatReadCursor" ADD CONSTRAINT "ChatReadCursor_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "DirectConversation"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatReadCursor" ADD CONSTRAINT "ChatReadCursor_lastReadMessageId_roomId_fkey" FOREIGN KEY ("lastReadMessageId", "roomId") REFERENCES "ChatMessage"("id", "roomId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatReadCursor" ADD CONSTRAINT "ChatReadCursor_lastReadMessageId_conversationId_fkey" FOREIGN KEY ("lastReadMessageId", "conversationId") REFERENCES "ChatMessage"("id", "conversationId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatReadCursor" ADD CONSTRAINT "ChatReadCursor_lastReadMessageId_fkey" FOREIGN KEY ("lastReadMessageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_workspaceId_uploadedById_fkey" FOREIGN KEY ("workspaceId", "uploadedById") REFERENCES "WorkspaceMember"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_conversationId_uploadedById_fkey" FOREIGN KEY ("conversationId", "uploadedById") REFERENCES "DirectConversationParticipant"("conversationId", "userId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_roomId_workspaceId_fkey" FOREIGN KEY ("roomId", "workspaceId") REFERENCES "WorkspaceChatRoom"("id", "workspaceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "DirectConversation"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_messageId_roomId_fkey" FOREIGN KEY ("messageId", "roomId") REFERENCES "ChatMessage"("id", "roomId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_messageId_conversationId_fkey" FOREIGN KEY ("messageId", "conversationId") REFERENCES "ChatMessage"("id", "conversationId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMessageReport" ADD CONSTRAINT "ChatMessageReport_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ChatMessageReport" ADD CONSTRAINT "ChatMessageReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- CU-BE-002 reviewed PostgreSQL-only invariants. Included in initial migration.
CREATE UNIQUE INDEX workspace_one_active_owner ON "WorkspaceMember" ("workspaceId")
 WHERE role = 'OWNER' AND status = 'ACTIVE';
CREATE UNIQUE INDEX assistance_one_live_request ON "TaskAssistanceRequest" ("taskId", "helperUserId")
 WHERE status IN ('PENDING_HELPER', 'PENDING_APPROVAL', 'APPROVED', 'AUTO_APPROVED');
CREATE UNIQUE INDEX invitation_one_outstanding_email ON "WorkspaceInvitation" ("workspaceId", "inviteeEmailNormalized")
 WHERE "consumedAt" IS NULL AND "revokedAt" IS NULL;
CREATE UNIQUE INDEX staff_one_bootstrap ON "ManagementStaff" ("bootstrapAccount") WHERE "bootstrapAccount";
CREATE UNIQUE INDEX chat_cursor_workspace_unique ON "ChatReadCursor" ("userId", "roomId") WHERE "roomId" IS NOT NULL;
CREATE UNIQUE INDEX chat_cursor_dm_unique ON "ChatReadCursor" ("userId", "conversationId") WHERE "conversationId" IS NOT NULL;

ALTER TABLE "User" ADD CONSTRAINT user_email_normalized CHECK ("emailNormalized" = lower(btrim("emailNormalized")) AND "emailNormalized" <> '');
ALTER TABLE "ManagementStaff" ADD CONSTRAINT staff_email_normalized CHECK ("emailNormalized" = lower(btrim("emailNormalized")) AND "emailNormalized" <> '');
ALTER TABLE "Workspace" ADD CONSTRAINT workspace_deleted_state CHECK ((status = 'DELETED') = ("deletedAt" IS NOT NULL));
ALTER TABLE "WorkspaceMember" ADD CONSTRAINT membership_removed_state CHECK ((status = 'REMOVED') = ("removedAt" IS NOT NULL));
ALTER TABLE "Plan" ADD CONSTRAINT plan_delete_actor CHECK (("deletedAt" IS NULL) = ("deletedById" IS NULL)), ADD CONSTRAINT plan_archive_actor CHECK (("archivedAt" IS NULL) = ("archivedById" IS NULL));
ALTER TABLE "Task" ADD CONSTRAINT task_delete_actor CHECK (("deletedAt" IS NULL) = ("deletedById" IS NULL)),
 ADD CONSTRAINT task_unassigned_todo CHECK ("assigneeUserId" IS NOT NULL OR status = 'TODO'),
 ADD CONSTRAINT task_assignment_source CHECK (("assigneeUserId" IS NULL) = ("assignmentSource" IS NULL));
ALTER TABLE "TaskComment" ADD CONSTRAINT comment_delete_actor CHECK (("deletedAt" IS NULL) = ("deletedById" IS NULL));
ALTER TABLE "TaskAttachment" ADD CONSTRAINT task_attachment_positive_size CHECK ("sizeBytes" > 0);
ALTER TABLE "ChatAttachment" ADD CONSTRAINT chat_attachment_positive_size CHECK ("byteSize" > 0),
 ADD CONSTRAINT chat_attachment_deleted_state CHECK ((status = 'DELETED') = ("deletedAt" IS NOT NULL)),
 ADD CONSTRAINT chat_attachment_ready_metadata CHECK (status <> 'READY' OR ("scannedAt" IS NOT NULL AND "verifiedMime" IS NOT NULL));
ALTER TABLE "WorkspaceInvitation" ADD CONSTRAINT invitation_acceptance_pair CHECK (("consumedAt" IS NULL) = ("acceptedByUserId" IS NULL)),
 ADD CONSTRAINT invitation_terminal_exclusive CHECK ("consumedAt" IS NULL OR "revokedAt" IS NULL),
 ADD CONSTRAINT invitation_valid_times CHECK ("expiresAt" > "createdAt" AND ("consumedAt" IS NULL OR ("consumedAt" >= "createdAt" AND "consumedAt" < "expiresAt"))),
 ADD CONSTRAINT invitation_email_normalized CHECK ("inviteeEmailNormalized" = lower(btrim("inviteeEmailNormalized")) AND "inviteeEmailNormalized" <> '');
ALTER TABLE "TaskAssistanceRequest" ADD CONSTRAINT assistance_review_clock CHECK (
 ("reviewStartsAt" IS NULL AND "autoApproveAt" IS NULL) OR
 ("helperRespondedAt" IS NOT NULL AND "reviewStartsAt" IS NOT NULL AND "autoApproveAt" IS NOT NULL AND "reviewStartsAt" = "helperRespondedAt" AND "autoApproveAt" = "reviewStartsAt" + interval '24 hours')),
 ADD CONSTRAINT assistance_accepted_before_approval CHECK (status NOT IN ('PENDING_APPROVAL', 'APPROVED', 'AUTO_APPROVED') OR ("helperRespondedAt" IS NOT NULL AND "reviewStartsAt" IS NOT NULL AND "autoApproveAt" IS NOT NULL)),
 ADD CONSTRAINT assistance_human_decision CHECK (status NOT IN ('APPROVED', 'REJECTED') OR ("reviewedByUserId" IS NOT NULL AND "reviewedAt" IS NOT NULL)),
 ADD CONSTRAINT assistance_auto_not_human CHECK (status <> 'AUTO_APPROVED' OR ("reviewedByUserId" IS NULL AND "reviewedAt" IS NULL));
ALTER TABLE "DirectMessageRequest" ADD CONSTRAINT dm_request_distinct CHECK ("senderId" <> "recipientId");
ALTER TABLE "UserBlock" ADD CONSTRAINT block_distinct CHECK ("blockerId" <> "blockedId");
ALTER TABLE "ChatMessage" ADD CONSTRAINT chat_message_exactly_one_context CHECK (("roomId" IS NULL) <> ("conversationId" IS NULL)),
 ADD CONSTRAINT chat_message_workspace_scope CHECK (("roomId" IS NULL) = ("workspaceId" IS NULL)),
 ADD CONSTRAINT chat_reply_not_self CHECK ("replyToMessageId" IS DISTINCT FROM id),
 ADD CONSTRAINT chat_message_deleted_state CHECK ((status = 'DELETED') = ("deletedAt" IS NOT NULL));
ALTER TABLE "ChatReadCursor" ADD CONSTRAINT chat_cursor_exactly_one_context CHECK (("roomId" IS NULL) <> ("conversationId" IS NULL)),
 ADD CONSTRAINT chat_cursor_workspace_scope CHECK (("roomId" IS NULL) = ("workspaceId" IS NULL));
ALTER TABLE "ChatAttachment" ADD CONSTRAINT chat_attachment_exactly_one_context CHECK (("roomId" IS NULL) <> ("conversationId" IS NULL)),
 ADD CONSTRAINT chat_attachment_workspace_scope CHECK (("roomId" IS NULL) = ("workspaceId" IS NULL));

-- Serialize membership changes per workspace before checking deferred owner counts.
-- Conflicting operations in different workspaces do not take a global lock.
CREATE FUNCTION lock_workspace_integrity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE scope uuid;
BEGIN
 scope := ((COALESCE(to_jsonb(NEW), to_jsonb(OLD))) ->> CASE WHEN TG_TABLE_NAME = 'Workspace' THEN 'id' ELSE 'workspaceId' END)::uuid;
 IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'WorkspaceMember' THEN
 IF (NEW."workspaceId", NEW."userId") IS DISTINCT FROM (OLD."workspaceId", OLD."userId") THEN
  RAISE EXCEPTION 'membership identity is immutable' USING ERRCODE = '23514';
 END IF;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('workspace:' || scope::text, 0));
 IF TG_TABLE_NAME = 'WorkspaceMember' THEN PERFORM 1 FROM "Workspace" WHERE id = scope FOR UPDATE; END IF;
 IF TG_TABLE_NAME = 'Workspace' AND TG_OP = 'UPDATE' THEN
  IF NEW.id <> OLD.id OR NEW.kind <> OLD.kind OR (OLD.kind = 'PERSONAL' AND NEW."ownerUserId" <> OLD."ownerUserId") THEN
   RAISE EXCEPTION 'workspace identity or personal ownership is immutable' USING ERRCODE = '23514';
  END IF;
 END IF;
 RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER workspace_integrity_lock BEFORE INSERT OR UPDATE OR DELETE ON "Workspace" FOR EACH ROW EXECUTE FUNCTION lock_workspace_integrity();
CREATE TRIGGER membership_integrity_lock BEFORE INSERT OR UPDATE OR DELETE ON "WorkspaceMember" FOR EACH ROW EXECUTE FUNCTION lock_workspace_integrity();
CREATE FUNCTION check_workspace_owner() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE scope uuid; ws "Workspace"; owner_count integer;
BEGIN
 scope := ((COALESCE(to_jsonb(NEW), to_jsonb(OLD))) ->> CASE WHEN TG_TABLE_NAME = 'Workspace' THEN 'id' ELSE 'workspaceId' END)::uuid;
 SELECT * INTO ws FROM "Workspace" WHERE id = scope;
 IF FOUND AND ws.status = 'ACTIVE' THEN
  SELECT count(*) INTO owner_count FROM "WorkspaceMember" WHERE "workspaceId" = scope AND role = 'OWNER' AND status = 'ACTIVE';
  IF owner_count <> 1 OR NOT EXISTS (SELECT 1 FROM "WorkspaceMember" WHERE "workspaceId" = scope AND "userId" = ws."ownerUserId" AND role = 'OWNER' AND status = 'ACTIVE') THEN
   RAISE EXCEPTION 'active workspace requires its one active owner' USING ERRCODE = '23514';
  END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER workspace_owner_check AFTER INSERT OR UPDATE OR DELETE ON "Workspace" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_workspace_owner();
CREATE CONSTRAINT TRIGGER membership_owner_check AFTER INSERT OR UPDATE OR DELETE ON "WorkspaceMember" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_workspace_owner();

-- A DM and its two participant rows must be created in one transaction.
CREATE FUNCTION lock_dm_integrity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE scope uuid;
BEGIN
 scope := ((COALESCE(to_jsonb(NEW), to_jsonb(OLD))) ->> CASE WHEN TG_TABLE_NAME = 'DirectConversation' THEN 'id' ELSE 'conversationId' END)::uuid;
 PERFORM pg_advisory_xact_lock(hashtextextended('dm:' || scope::text, 0));
 IF TG_OP = 'UPDATE' THEN
  IF TG_TABLE_NAME = 'DirectConversationParticipant' THEN
   IF (NEW."conversationId", NEW."userId") IS DISTINCT FROM (OLD."conversationId", OLD."userId") THEN
   RAISE EXCEPTION 'DM participant identity is immutable' USING ERRCODE = '23514';
   END IF;
  END IF;
  IF TG_TABLE_NAME = 'DirectConversation' THEN
   IF (NEW.id, NEW."pairKey") IS DISTINCT FROM (OLD.id, OLD."pairKey") THEN
   RAISE EXCEPTION 'DM pair identity is immutable' USING ERRCODE = '23514';
   END IF;
  END IF;
 END IF;
 RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER dm_integrity_lock BEFORE INSERT OR UPDATE OR DELETE ON "DirectConversation" FOR EACH ROW EXECUTE FUNCTION lock_dm_integrity();
CREATE TRIGGER participant_integrity_lock BEFORE INSERT OR UPDATE OR DELETE ON "DirectConversationParticipant" FOR EACH ROW EXECUTE FUNCTION lock_dm_integrity();
CREATE FUNCTION check_dm_participants() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE scope uuid; actual text; expected text; participant_count integer;
BEGIN
 scope := ((COALESCE(to_jsonb(NEW), to_jsonb(OLD))) ->> CASE WHEN TG_TABLE_NAME = 'DirectConversation' THEN 'id' ELSE 'conversationId' END)::uuid;
 SELECT "pairKey" INTO expected FROM "DirectConversation" WHERE id = scope;
 IF FOUND THEN
  SELECT count(*), string_agg("userId"::text, ':' ORDER BY "userId"::text COLLATE "C") INTO participant_count, actual FROM "DirectConversationParticipant" WHERE "conversationId" = scope;
  IF participant_count <> 2 OR actual <> expected THEN
   RAISE EXCEPTION 'DM requires exactly two distinct canonical participants' USING ERRCODE = '23514';
  END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER dm_participant_check AFTER INSERT OR UPDATE OR DELETE ON "DirectConversation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_dm_participants();
CREATE CONSTRAINT TRIGGER participant_count_check AFTER INSERT OR UPDATE OR DELETE ON "DirectConversationParticipant" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_dm_participants();

CREATE FUNCTION guard_invitation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP <> 'INSERT' AND (OLD."consumedAt" IS NOT NULL OR OLD."revokedAt" IS NOT NULL) THEN
  RAISE EXCEPTION 'resolved invitation is immutable' USING ERRCODE = '23514';
 END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 IF TG_OP = 'UPDATE' AND (NEW.id, NEW."workspaceId", NEW."inviteeEmailNormalized", NEW."tokenHash", NEW."issuedByUserId", NEW."expiresAt") IS DISTINCT FROM (OLD.id, OLD."workspaceId", OLD."inviteeEmailNormalized", OLD."tokenHash", OLD."issuedByUserId", OLD."expiresAt") THEN
  RAISE EXCEPTION 'invitation binding is immutable' USING ERRCODE = '23514';
 END IF;
 IF NEW."consumedAt" IS NOT NULL AND (NEW."expiresAt" <= clock_timestamp() OR NOT EXISTS (
  SELECT 1 FROM "User" WHERE id = NEW."acceptedByUserId" AND "emailNormalized" = NEW."inviteeEmailNormalized" AND status = 'ACTIVE' AND "emailVerifiedAt" IS NOT NULL AND "deletedAt" IS NULL
 )) THEN
  RAISE EXCEPTION 'invitation requires unexpired verified email-bound acceptance' USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER invitation_guard BEFORE INSERT OR UPDATE OR DELETE ON "WorkspaceInvitation" FOR EACH ROW EXECUTE FUNCTION guard_invitation();

CREATE FUNCTION guard_assistance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP = 'UPDATE' THEN
  IF (NEW."taskId", NEW."workspaceId", NEW."requestedByUserId", NEW."helperUserId") IS DISTINCT FROM (OLD."taskId", OLD."workspaceId", OLD."requestedByUserId", OLD."helperUserId") OR (OLD.status IN ('REJECTED','DECLINED','CANCELLED') AND NEW IS DISTINCT FROM OLD) THEN
   RAISE EXCEPTION 'resolved assistance or identity is immutable' USING ERRCODE = '23514';
  END IF;
 END IF;
 IF NEW.status = 'AUTO_APPROVED' AND NEW."autoApproveAt" > clock_timestamp() THEN
  RAISE EXCEPTION 'automatic approval window has not elapsed' USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER assistance_guard BEFORE INSERT OR UPDATE ON "TaskAssistanceRequest" FOR EACH ROW EXECUTE FUNCTION guard_assistance();

-- A context-bearing identity cannot be moved after creation; composite reply/cursor FKs
-- therefore remain valid when referenced messages are changed.
CREATE FUNCTION guard_message_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id, NEW."roomId", NEW."workspaceId", NEW."conversationId", NEW."senderId", NEW."clientMessageId") IS DISTINCT FROM (OLD.id, OLD."roomId", OLD."workspaceId", OLD."conversationId", OLD."senderId", OLD."clientMessageId") THEN
  RAISE EXCEPTION 'message identity is immutable' USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER message_identity_guard BEFORE UPDATE ON "ChatMessage" FOR EACH ROW EXECUTE FUNCTION guard_message_identity();

CREATE FUNCTION guard_task_write() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent "Plan";
BEGIN
 IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'tasks require soft deletion' USING ERRCODE = '23514'; END IF;
 SELECT * INTO parent FROM "Plan" WHERE id = NEW."planId" FOR SHARE;
 IF parent."archivedAt" IS NOT NULL OR parent."deletedAt" IS NOT NULL THEN
  RAISE EXCEPTION 'inactive plan tasks are read-only' USING ERRCODE = '23514';
 END IF;
 IF TG_OP = 'UPDATE' AND (NEW.id, NEW."planId", NEW."workspaceId", NEW."createdById") IS DISTINCT FROM (OLD.id, OLD."planId", OLD."workspaceId", OLD."createdById") THEN
  RAISE EXCEPTION 'task scope is immutable' USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER task_write_guard BEFORE INSERT OR UPDATE OR DELETE ON "Task" FOR EACH ROW EXECUTE FUNCTION guard_task_write();

-- Historical content remains when an account/member becomes inactive. New writes and
-- cursor advances recheck live eligibility while holding share locks until commit.
CREATE FUNCTION check_chat_actor() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE actor uuid; workspace_scope uuid; conversation_scope uuid;
BEGIN
 actor := ((to_jsonb(NEW)) ->> TG_ARGV[0])::uuid;
 workspace_scope := NEW."workspaceId";
 conversation_scope := NEW."conversationId";
 PERFORM 1 FROM "User" WHERE id = actor AND status = 'ACTIVE' AND "emailVerifiedAt" IS NOT NULL AND "deletedAt" IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'chat actor must be an active verified customer' USING ERRCODE = '23514'; END IF;
 IF workspace_scope IS NOT NULL THEN
  PERFORM 1 FROM "WorkspaceMember" m JOIN "Workspace" w ON w.id = m."workspaceId"
   WHERE m."workspaceId" = workspace_scope AND m."userId" = actor AND m.status = 'ACTIVE'
   AND (w.status = 'ACTIVE' OR (TG_TABLE_NAME = 'ChatReadCursor' AND w.status = 'ARCHIVED')) FOR SHARE OF m, w;
  IF NOT FOUND THEN RAISE EXCEPTION 'chat requires current workspace membership' USING ERRCODE = '23514'; END IF;
 ELSE
  PERFORM 1 FROM "DirectConversationParticipant" WHERE "conversationId" = conversation_scope AND "userId" = actor FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'chat requires conversation participation' USING ERRCODE = '23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER message_actor_guard BEFORE INSERT ON "ChatMessage" FOR EACH ROW EXECUTE FUNCTION check_chat_actor('senderId');
CREATE TRIGGER cursor_actor_guard BEFORE INSERT OR UPDATE ON "ChatReadCursor" FOR EACH ROW EXECUTE FUNCTION check_chat_actor('userId');
CREATE TRIGGER attachment_actor_guard BEFORE INSERT ON "ChatAttachment" FOR EACH ROW EXECUTE FUNCTION check_chat_actor('uploadedById');

CREATE FUNCTION check_new_dm_participant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM "User" WHERE id = NEW."userId" AND status = 'ACTIVE' AND "emailVerifiedAt" IS NOT NULL AND "deletedAt" IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'DM participant must be an active verified customer' USING ERRCODE = '23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER participant_eligibility_guard BEFORE INSERT ON "DirectConversationParticipant" FOR EACH ROW EXECUTE FUNCTION check_new_dm_participant();

CREATE FUNCTION reject_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'audit records are append-only' USING ERRCODE = '23514'; END $$;
CREATE TRIGGER customer_audit_append_only BEFORE UPDATE OR DELETE ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_audit_change();
CREATE TRIGGER management_audit_append_only BEFORE UPDATE OR DELETE ON "ManagementAuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_audit_change();

CREATE FUNCTION guard_task_child_write() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE task_scope uuid; parent_task "Task"; parent_plan "Plan";
BEGIN
 task_scope := ((COALESCE(to_jsonb(NEW), to_jsonb(OLD))) ->> 'taskId')::uuid;
 SELECT * INTO parent_task FROM "Task" WHERE id = task_scope FOR SHARE;
 IF FOUND THEN
  SELECT * INTO parent_plan FROM "Plan" WHERE id = parent_task."planId" FOR SHARE;
  IF parent_task."deletedAt" IS NOT NULL OR parent_plan."archivedAt" IS NOT NULL OR parent_plan."deletedAt" IS NOT NULL THEN
   RAISE EXCEPTION 'inactive task content is read-only' USING ERRCODE = '23514';
  END IF;
 END IF;
 IF TG_OP = 'UPDATE' AND (NEW."taskId", NEW."workspaceId") IS DISTINCT FROM (OLD."taskId", OLD."workspaceId") THEN
  RAISE EXCEPTION 'task child scope is immutable' USING ERRCODE = '23514';
 END IF;
 RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER collaborator_task_guard BEFORE INSERT OR UPDATE OR DELETE ON "TaskCollaborator" FOR EACH ROW EXECUTE FUNCTION guard_task_child_write();
CREATE TRIGGER suggestion_task_guard BEFORE INSERT OR UPDATE OR DELETE ON "CollaboratorSuggestion" FOR EACH ROW EXECUTE FUNCTION guard_task_child_write();
CREATE TRIGGER comment_task_guard BEFORE INSERT OR UPDATE OR DELETE ON "TaskComment" FOR EACH ROW EXECUTE FUNCTION guard_task_child_write();
CREATE TRIGGER task_attachment_task_guard BEFORE INSERT OR UPDATE OR DELETE ON "TaskAttachment" FOR EACH ROW EXECUTE FUNCTION guard_task_child_write();
CREATE TRIGGER assistance_task_guard BEFORE INSERT OR UPDATE OR DELETE ON "TaskAssistanceRequest" FOR EACH ROW EXECUTE FUNCTION guard_task_child_write();

CREATE FUNCTION guard_plan_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id, NEW."workspaceId", NEW."createdById") IS DISTINCT FROM (OLD.id, OLD."workspaceId", OLD."createdById") THEN
  RAISE EXCEPTION 'plan scope is immutable' USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER plan_scope_guard BEFORE UPDATE ON "Plan" FOR EACH ROW EXECUTE FUNCTION guard_plan_scope();
ALTER TABLE "ManagementStaff" ADD CONSTRAINT staff_active_setup_complete CHECK (status <> 'ACTIVE' OR ("emailVerifiedAt" IS NOT NULL AND "mfaEnrolledAt" IS NOT NULL AND NOT "mustChangePassword"));
ALTER TABLE "ManagementMfaFactor" ADD CONSTRAINT staff_mfa_material CHECK (
 (type = 'TOTP' AND "encryptedSecret" IS NOT NULL AND "publicKeyCredential" IS NULL) OR
 (type = 'PASSKEY' AND "encryptedSecret" IS NULL AND "publicKeyCredential" IS NOT NULL));

ALTER TABLE "User" ADD CONSTRAINT active_customer_verified CHECK (status <> 'ACTIVE' OR "emailVerifiedAt" IS NOT NULL);
ALTER TABLE "ManagementInvitation" ADD CONSTRAINT staff_invitation_acceptance_pair CHECK (("acceptedAt" IS NULL) = ("acceptedByStaffId" IS NULL)),
 ADD CONSTRAINT staff_invitation_terminal_exclusive CHECK ("acceptedAt" IS NULL OR "revokedAt" IS NULL),
 ADD CONSTRAINT staff_invitation_valid_times CHECK ("expiresAt" > "createdAt" AND ("acceptedAt" IS NULL OR ("acceptedAt" >= "createdAt" AND "acceptedAt" < "expiresAt")));
CREATE FUNCTION guard_management_invitation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP <> 'INSERT' AND (OLD."acceptedAt" IS NOT NULL OR OLD."revokedAt" IS NOT NULL) THEN
  RAISE EXCEPTION 'resolved staff invitation is immutable' USING ERRCODE = '23514';
 END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 IF TG_OP = 'UPDATE' AND (NEW.id, NEW."invitedEmail", NEW."assignedRole", NEW."tokenHash", NEW."createdByStaffId", NEW."expiresAt") IS DISTINCT FROM (OLD.id, OLD."invitedEmail", OLD."assignedRole", OLD."tokenHash", OLD."createdByStaffId", OLD."expiresAt") THEN
  RAISE EXCEPTION 'staff invitation binding is immutable' USING ERRCODE = '23514';
 END IF;
 IF NEW."acceptedAt" IS NOT NULL AND (NEW."expiresAt" <= clock_timestamp() OR NOT EXISTS (
  SELECT 1 FROM "ManagementStaff" WHERE id = NEW."acceptedByStaffId" AND "emailNormalized" = lower(btrim(NEW."invitedEmail"))
 )) THEN
  RAISE EXCEPTION 'staff invitation requires email-bound acceptance before expiry' USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER management_invitation_guard BEFORE INSERT OR UPDATE OR DELETE ON "ManagementInvitation" FOR EACH ROW EXECUTE FUNCTION guard_management_invitation();

CREATE FUNCTION guard_attachment_binding() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP = 'UPDATE' THEN
  IF (NEW.id, NEW."roomId", NEW."workspaceId", NEW."conversationId", NEW."uploadedById", NEW."storageKey") IS DISTINCT FROM (OLD.id, OLD."roomId", OLD."workspaceId", OLD."conversationId", OLD."uploadedById", OLD."storageKey") OR (OLD."messageId" IS NOT NULL AND NEW."messageId" IS DISTINCT FROM OLD."messageId") THEN
   RAISE EXCEPTION 'attachment context and completed binding are immutable' USING ERRCODE = '23514';
  END IF;
 END IF;
 IF NEW."messageId" IS NOT NULL THEN
  IF TG_OP = 'INSERT' THEN
   IF NEW.status <> 'READY' THEN RAISE EXCEPTION 'only ready attachments can bind to messages' USING ERRCODE = '23514'; END IF;
  ELSIF OLD."messageId" IS NULL AND NEW.status <> 'READY' THEN
   RAISE EXCEPTION 'only ready attachments can bind to messages' USING ERRCODE = '23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER attachment_binding_guard BEFORE INSERT OR UPDATE ON "ChatAttachment" FOR EACH ROW EXECUTE FUNCTION guard_attachment_binding();
CREATE FUNCTION check_message_content() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE message_scope uuid; message_row "ChatMessage";
BEGIN
 message_scope := ((COALESCE(to_jsonb(NEW), to_jsonb(OLD))) ->> CASE WHEN TG_TABLE_NAME = 'ChatMessage' THEN 'id' ELSE 'messageId' END)::uuid;
 SELECT * INTO message_row FROM "ChatMessage" WHERE id = message_scope;
 IF FOUND AND message_row.status = 'ACTIVE' AND nullif(btrim(message_row.text), '') IS NULL AND NOT EXISTS (
  SELECT 1 FROM "ChatAttachment" WHERE "messageId" = message_scope AND status = 'READY'
 ) THEN
  RAISE EXCEPTION 'active message needs text or ready attachment' USING ERRCODE = '23514';
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER message_content_check AFTER INSERT OR UPDATE ON "ChatMessage" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_message_content();
CREATE CONSTRAINT TRIGGER attachment_message_content_check AFTER INSERT OR UPDATE OR DELETE ON "ChatAttachment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_message_content();

-- Serialize attachment-content changes against their parent message to avoid
-- write skew when two transactions remove the last READY attachments.
CREATE FUNCTION lock_attachment_message() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE message_scope uuid;
BEGIN
 message_scope := ((COALESCE(to_jsonb(NEW), to_jsonb(OLD))) ->> 'messageId')::uuid;
 IF message_scope IS NOT NULL THEN PERFORM 1 FROM "ChatMessage" WHERE id = message_scope FOR UPDATE; END IF;
 RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER attachment_content_lock BEFORE INSERT OR UPDATE OR DELETE ON "ChatAttachment" FOR EACH ROW EXECUTE FUNCTION lock_attachment_message();

COMMIT;
