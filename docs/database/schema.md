# Implemented domain schema

Generated from prisma/schema.prisma by npm run db:docs. SQL-only constraints are documented in integrity.md and the versioned migration.

The implemented models preserve customer User/Profile, per-workspace roles and independent staff identities. Customer and staff boundaries remain separate. See the backend exit-gate register for implemented routes and release limitations.

## User

| Field                        | Type                            | Constraints / relation              |
| ---------------------------- | ------------------------------- | ----------------------------------- |
| lifecycleVersion             | Int                             | @default(0)                         |
| authorizationGeneration      | BigInt                          | @default(0) @db.BigInt              |
| privacyReviewRequests        | PrivacyReviewRequest[]          |                                     |
| discussionRevisions          | TaskCommentRevision[]           |                                     |
| discussionReports            | TaskCommentReport[]             |                                     |
| moderationCasesReported      | ModerationCase[]                | @relation("CaseReporter")           |
| moderationCasesAffected      | ModerationCase[]                | @relation("CaseSubject")            |
| workspaceModerationDecisions | ModerationDecision[]            | @relation("DecisionUser")           |
| moderationAppeals            | ModerationAppeal[]              |                                     |
| storedFiles                  | StoredFile[]                    |                                     |
| fileQuota                    | FileQuota?                      |                                     |
| chatRateEvents               | ChatRateEvent[]                 |                                     |
| chatSocketLeases             | ChatSocketLease[]               |                                     |
| chatInvitationDisclosures    | ChatInvitationDisclosure[]      |                                     |
| id                           | String                          | @id @default(uuid()) @db.Uuid       |
| emailNormalized              | String                          | @unique @db.VarChar(320)            |
| passwordHash                 | String                          | @db.Text                            |
| status                       | UserStatus                      | @default(PENDING_VERIFICATION)      |
| emailVerifiedAt              | DateTime?                       | @db.Timestamptz(3)                  |
| passwordChangedAt            | DateTime?                       | @db.Timestamptz(3)                  |
| lastLoginAt                  | DateTime?                       | @db.Timestamptz(3)                  |
| createdAt                    | DateTime                        | @default(now()) @db.Timestamptz(3)  |
| updatedAt                    | DateTime                        | @updatedAt @db.Timestamptz(3)       |
| deletedAt                    | DateTime?                       | @db.Timestamptz(3)                  |
| profile                      | Profile?                        |                                     |
| sessions                     | Session[]                       |                                     |
| authTokens                   | AuthToken[]                     |                                     |
| memberships                  | WorkspaceMember[]               |                                     |
| createdWorkspaces            | Workspace[]                     | @relation("WorkspaceCreator")       |
| ownedWorkspaces              | Workspace[]                     | @relation("WorkspaceOwner")         |
| issuedInvitations            | WorkspaceInvitation[]           | @relation("InviteIssuer")           |
| acceptedInvites              | WorkspaceInvitation[]           | @relation("InviteAcceptor")         |
| transfersFrom                | OwnershipTransfer[]             | @relation("TransferFrom")           |
| transfersTo                  | OwnershipTransfer[]             | @relation("TransferTo")             |
| createdPlans                 | Plan[]                          | @relation("PlanCreator")            |
| archivedPlans                | Plan[]                          | @relation("PlanArchiver")           |
| deletedPlans                 | Plan[]                          | @relation("PlanDeleter")            |
| createdTasks                 | Task[]                          | @relation("TaskCreator")            |
| assignedTasks                | Task[]                          | @relation("TaskAssignee")           |
| deletedTasks                 | Task[]                          | @relation("TaskDeleter")            |
| taskCollaborations           | TaskCollaborator[]              | @relation("CollaboratorUser")       |
| addedCollaborators           | TaskCollaborator[]              | @relation("CollaboratorAdder")      |
| suggestionsMade              | CollaboratorSuggestion[]        | @relation("SuggestionMaker")        |
| suggestionsTarget            | CollaboratorSuggestion[]        | @relation("SuggestionTarget")       |
| suggestionsResolved          | CollaboratorSuggestion[]        | @relation("SuggestionResolver")     |
| commentsAuthored             | TaskComment[]                   | @relation("CommentAuthor")          |
| commentsDeleted              | TaskComment[]                   | @relation("CommentDeleter")         |
| attachmentsUploaded          | TaskAttachment[]                |                                     |
| notifications                | Notification[]                  |                                     |
| notificationSettings         | NotificationPreference?         |                                     |
| auditActions                 | AuditEvent[]                    |                                     |
| erasureRequests              | ErasureRequest[]                |                                     |
| legalHolds                   | LegalHold[]                     | @relation("LegalHoldSubject")       |
| legalHoldsCreated            | LegalHold[]                     | @relation("LegalHoldCreator")       |
| assistanceRequested          | TaskAssistanceRequest[]         | @relation("AssistanceRequester")    |
| assistanceAsHelper           | TaskAssistanceRequest[]         | @relation("AssistanceHelper")       |
| assistanceReviewed           | TaskAssistanceRequest[]         | @relation("AssistanceReviewer")     |
| authoredChatMessages         | ChatMessage[]                   | @relation("ChatMessageAuthor")      |
| chatReactions                | ChatReaction[]                  |                                     |
| chatReadCursors              | ChatReadCursor[]                |                                     |
| chatReports                  | ChatMessageReport[]             |                                     |
| uploadedChatFiles            | ChatAttachment[]                | @relation("ChatAttachmentUploader") |
| dmParticipants               | DirectConversationParticipant[] |                                     |
| dmRequestsSent               | DirectMessageRequest[]          | @relation("DMRequestSender")        |
| dmRequestsReceived           | DirectMessageRequest[]          | @relation("DMRequestRecipient")     |
| userBlocksMade               | UserBlock[]                     | @relation("UserBlockActor")         |
| userBlocksReceived           | UserBlock[]                     | @relation("UserBlockTarget")        |

## Profile

| Field           | Type      | Constraints / relation                                                                |
| --------------- | --------- | ------------------------------------------------------------------------------------- |
| id              | String    | @id @default(uuid()) @db.Uuid                                                         |
| userId          | String    | @unique @db.Uuid                                                                      |
| displayName     | String    | @db.VarChar(120)                                                                      |
| givenName       | String?   | @db.VarChar(120)                                                                      |
| familyName      | String?   | @db.VarChar(120)                                                                      |
| avatarObjectKey | String?   | @db.Text                                                                              |
| locale          | String?   | @db.VarChar(24)                                                                       |
| timeZone        | String?   | @db.VarChar(64)                                                                       |
| createdAt       | DateTime  | @default(now()) @db.Timestamptz(3)                                                    |
| updatedAt       | DateTime  | @updatedAt @db.Timestamptz(3)                                                         |
| deletedAt       | DateTime? | @db.Timestamptz(3)                                                                    |
| user            | User      | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## Session

| Field            | Type      | Constraints / relation                                                                |
| ---------------- | --------- | ------------------------------------------------------------------------------------- |
| id               | String    | @id @default(uuid()) @db.Uuid                                                         |
| userId           | String    | @db.Uuid                                                                              |
| refreshTokenHash | String    | @unique @db.Text                                                                      |
| tokenFamilyId    | String    | @db.Uuid                                                                              |
| deviceLabel      | String?   | @db.VarChar(120)                                                                      |
| expiresAt        | DateTime  | @db.Timestamptz(3)                                                                    |
| revokedAt        | DateTime? | @db.Timestamptz(3)                                                                    |
| rotatedAt        | DateTime? | @db.Timestamptz(3)                                                                    |
| lastUsedAt       | DateTime? | @db.Timestamptz(3)                                                                    |
| createdAt        | DateTime  | @default(now()) @db.Timestamptz(3)                                                    |
| user             | User      | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## AuthToken

| Field      | Type         | Constraints / relation                                                                |
| ---------- | ------------ | ------------------------------------------------------------------------------------- |
| id         | String       | @id @default(uuid()) @db.Uuid                                                         |
| userId     | String       | @db.Uuid                                                                              |
| purpose    | TokenPurpose |                                                                                       |
| tokenHash  | String       | @unique @db.Text                                                                      |
| expiresAt  | DateTime     | @db.Timestamptz(3)                                                                    |
| consumedAt | DateTime?    | @db.Timestamptz(3)                                                                    |
| revokedAt  | DateTime?    | @db.Timestamptz(3)                                                                    |
| createdAt  | DateTime     | @default(now()) @db.Timestamptz(3)                                                    |
| user       | User         | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## Workspace

| Field                   | Type                   | Constraints / relation                                                                                         |
| ----------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| authorizationGeneration | BigInt                 | @default(0) @db.BigInt                                                                                         |
| moderationCases         | ModerationCase[]       |                                                                                                                |
| dmRequests              | DirectMessageRequest[] |                                                                                                                |
| id                      | String                 | @id @default(uuid()) @db.Uuid                                                                                  |
| kind                    | WorkspaceKind          |                                                                                                                |
| status                  | WorkspaceStatus        | @default(ACTIVE)                                                                                               |
| name                    | String                 | @db.VarChar(160)                                                                                               |
| description             | String?                | @db.Text                                                                                                       |
| createdById             | String                 | @db.Uuid                                                                                                       |
| ownerUserId             | String                 | @db.Uuid                                                                                                       |
| version                 | Int                    | @default(1)                                                                                                    |
| archivedAt              | DateTime?              | @db.Timestamptz(3)                                                                                             |
| deletedAt               | DateTime?              | @db.Timestamptz(3)                                                                                             |
| createdAt               | DateTime               | @default(now()) @db.Timestamptz(3)                                                                             |
| updatedAt               | DateTime               | @updatedAt @db.Timestamptz(3)                                                                                  |
| creator                 | User                   | @relation("WorkspaceCreator", fields: [createdById], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| owner                   | User                   | @relation("WorkspaceOwner", fields: [ownerUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)   |
| members                 | WorkspaceMember[]      |                                                                                                                |
| invitations             | WorkspaceInvitation[]  |                                                                                                                |
| transfers               | OwnershipTransfer[]    |                                                                                                                |
| plans                   | Plan[]                 |                                                                                                                |
| notifications           | Notification[]         |                                                                                                                |
| chatRoom                | WorkspaceChatRoom?     |                                                                                                                |
| auditEvents             | AuditEvent[]           |                                                                                                                |

## WorkspaceMember

| Field                                    | Type                     | Constraints / relation                                                                     |
| ---------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------ |
| storedFiles                              | StoredFile[]             |                                                                                            |
| chatMembershipPeriods                    | ChatMembershipPeriod[]   |                                                                                            |
| id                                       | String                   | @id @default(uuid()) @db.Uuid                                                              |
| workspaceId                              | String                   | @db.Uuid                                                                                   |
| userId                                   | String                   | @db.Uuid                                                                                   |
| role                                     | WorkspaceRole            | @default(MEMBER)                                                                           |
| status                                   | MembershipStatus         | @default(ACTIVE)                                                                           |
| joinedAt                                 | DateTime                 | @default(now()) @db.Timestamptz(3)                                                         |
| removedAt                                | DateTime?                | @db.Timestamptz(3)                                                                         |
| createdAt                                | DateTime                 | @default(now()) @db.Timestamptz(3)                                                         |
| updatedAt                                | DateTime                 | @updatedAt @db.Timestamptz(3)                                                              |
| workspace                                | Workspace                | @relation(fields: [workspaceId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| user                                     | User                     | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)      |
| plan_createdById                         | Plan[]                   | @relation("Plan_membership_createdById")                                                   |
| plan_archivedById                        | Plan[]                   | @relation("Plan_membership_archivedById")                                                  |
| plan_deletedById                         | Plan[]                   | @relation("Plan_membership_deletedById")                                                   |
| task_createdById                         | Task[]                   | @relation("Task_membership_createdById")                                                   |
| task_assigneeUserId                      | Task[]                   | @relation("Task_membership_assigneeUserId")                                                |
| task_deletedById                         | Task[]                   | @relation("Task_membership_deletedById")                                                   |
| taskCollaborator_userId                  | TaskCollaborator[]       | @relation("TaskCollaborator_membership_userId")                                            |
| taskCollaborator_addedByUserId           | TaskCollaborator[]       | @relation("TaskCollaborator_membership_addedByUserId")                                     |
| collaboratorSuggestion_suggestedUserId   | CollaboratorSuggestion[] | @relation("CollaboratorSuggestion_membership_suggestedUserId")                             |
| collaboratorSuggestion_suggestedByUserId | CollaboratorSuggestion[] | @relation("CollaboratorSuggestion_membership_suggestedByUserId")                           |
| collaboratorSuggestion_resolvedByUserId  | CollaboratorSuggestion[] | @relation("CollaboratorSuggestion_membership_resolvedByUserId")                            |
| taskComment_authorUserId                 | TaskComment[]            | @relation("TaskComment_membership_authorUserId")                                           |
| taskComment_deletedById                  | TaskComment[]            | @relation("TaskComment_membership_deletedById")                                            |
| taskAttachment_uploadedByUserId          | TaskAttachment[]         | @relation("TaskAttachment_membership_uploadedByUserId")                                    |
| taskAssistanceRequest_requestedByUserId  | TaskAssistanceRequest[]  | @relation("TaskAssistanceRequest_membership_requestedByUserId")                            |
| taskAssistanceRequest_helperUserId       | TaskAssistanceRequest[]  | @relation("TaskAssistanceRequest_membership_helperUserId")                                 |
| taskAssistanceRequest_reviewedByUserId   | TaskAssistanceRequest[]  | @relation("TaskAssistanceRequest_membership_reviewedByUserId")                             |
| workspaceInvitation_issuedByUserId       | WorkspaceInvitation[]    | @relation("WorkspaceInvitation_membership_issuedByUserId")                                 |
| ownershipTransfer_fromUserId             | OwnershipTransfer[]      | @relation("OwnershipTransfer_membership_fromUserId")                                       |
| ownershipTransfer_toUserId               | OwnershipTransfer[]      | @relation("OwnershipTransfer_membership_toUserId")                                         |
| notification_userId                      | Notification[]           | @relation("Notification_membership_userId")                                                |
| auditEvent_actorUserId                   | AuditEvent[]             | @relation("AuditEvent_membership_actorUserId")                                             |
| chatMessageMemberships                   | ChatMessage[]            | @relation("ChatMessage_workspaceMembership")                                               |
| chatReadCursorMemberships                | ChatReadCursor[]         | @relation("ChatReadCursor_workspaceMembership")                                            |
| chatAttachmentMemberships                | ChatAttachment[]         | @relation("ChatAttachment_workspaceMembership")                                            |

## WorkspaceInvitation

| Field                     | Type                       | Constraints / relation                                                                                                                                                       |
| ------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| chatDisclosures           | ChatInvitationDisclosure[] |                                                                                                                                                                              |
| id                        | String                     | @id @default(uuid()) @db.Uuid                                                                                                                                                |
| workspaceId               | String                     | @db.Uuid                                                                                                                                                                     |
| inviteeEmailNormalized    | String                     | @db.VarChar(320)                                                                                                                                                             |
| tokenHash                 | String                     | @unique @db.Text                                                                                                                                                             |
| issuedByUserId            | String                     | @db.Uuid                                                                                                                                                                     |
| acceptedByUserId          | String?                    | @db.Uuid                                                                                                                                                                     |
| expiresAt                 | DateTime                   | @db.Timestamptz(3)                                                                                                                                                           |
| consumedAt                | DateTime?                  | @db.Timestamptz(3)                                                                                                                                                           |
| revokedAt                 | DateTime?                  | @db.Timestamptz(3)                                                                                                                                                           |
| createdAt                 | DateTime                   | @default(now()) @db.Timestamptz(3)                                                                                                                                           |
| workspace                 | Workspace                  | @relation(fields: [workspaceId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                                   |
| issuer                    | User                       | @relation("InviteIssuer", fields: [issuedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                |
| acceptor                  | User?                      | @relation("InviteAcceptor", fields: [acceptedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                            |
| membership_issuedByUserId | WorkspaceMember            | @relation("WorkspaceInvitation_membership_issuedByUserId", fields: [workspaceId, issuedByUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict) |

## OwnershipTransfer

| Field                 | Type            | Constraints / relation                                                                                                                                             |
| --------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| id                    | String          | @id @default(uuid()) @db.Uuid                                                                                                                                      |
| workspaceId           | String          | @db.Uuid                                                                                                                                                           |
| fromUserId            | String          | @db.Uuid                                                                                                                                                           |
| toUserId              | String          | @db.Uuid                                                                                                                                                           |
| status                | TransferStatus  | @default(PENDING)                                                                                                                                                  |
| initiatedAt           | DateTime        | @default(now()) @db.Timestamptz(3)                                                                                                                                 |
| acceptedAt            | DateTime?       | @db.Timestamptz(3)                                                                                                                                                 |
| expiresAt             | DateTime        | @db.Timestamptz(3)                                                                                                                                                 |
| workspace             | Workspace       | @relation(fields: [workspaceId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                         |
| fromUser              | User            | @relation("TransferFrom", fields: [fromUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                          |
| toUser                | User            | @relation("TransferTo", fields: [toUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                              |
| membership_fromUserId | WorkspaceMember | @relation("OwnershipTransfer_membership_fromUserId", fields: [workspaceId, fromUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict) |
| membership_toUserId   | WorkspaceMember | @relation("OwnershipTransfer_membership_toUserId", fields: [workspaceId, toUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)     |

## Plan

| Field                   | Type             | Constraints / relation                                                                                                                                    |
| ----------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id                      | String           | @id @default(uuid()) @db.Uuid                                                                                                                             |
| workspaceId             | String           | @db.Uuid                                                                                                                                                  |
| createdById             | String           | @db.Uuid                                                                                                                                                  |
| title                   | String           | @db.VarChar(240)                                                                                                                                          |
| description             | String?          | @db.Text                                                                                                                                                  |
| dueAt                   | DateTime?        | @db.Timestamptz(3)                                                                                                                                        |
| archivedAt              | DateTime?        | @db.Timestamptz(3)                                                                                                                                        |
| archivedById            | String?          | @db.Uuid                                                                                                                                                  |
| deletedAt               | DateTime?        | @db.Timestamptz(3)                                                                                                                                        |
| deletedById             | String?          | @db.Uuid                                                                                                                                                  |
| version                 | Int              | @default(1)                                                                                                                                               |
| createdAt               | DateTime         | @default(now()) @db.Timestamptz(3)                                                                                                                        |
| updatedAt               | DateTime         | @updatedAt @db.Timestamptz(3)                                                                                                                             |
| workspace               | Workspace        | @relation(fields: [workspaceId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                |
| creator                 | User             | @relation("PlanCreator", fields: [createdById], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                 |
| archiver                | User?            | @relation("PlanArchiver", fields: [archivedById], references: [id], onDelete: Restrict, onUpdate: Restrict)                                               |
| deleter                 | User?            | @relation("PlanDeleter", fields: [deletedById], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                 |
| tasks                   | Task[]           |                                                                                                                                                           |
| membership_createdById  | WorkspaceMember  | @relation("Plan_membership_createdById", fields: [workspaceId, createdById], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)   |
| membership_archivedById | WorkspaceMember? | @relation("Plan_membership_archivedById", fields: [workspaceId, archivedById], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict) |
| membership_deletedById  | WorkspaceMember? | @relation("Plan_membership_deletedById", fields: [workspaceId, deletedById], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)   |

## Task

| Field                     | Type                     | Constraints / relation                                                                                                                                        |
| ------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| storedFiles               | StoredFile[]             |                                                                                                                                                               |
| id                        | String                   | @id @default(uuid()) @db.Uuid                                                                                                                                 |
| planId                    | String                   | @db.Uuid                                                                                                                                                      |
| createdById               | String                   | @db.Uuid                                                                                                                                                      |
| assigneeUserId            | String?                  | @db.Uuid                                                                                                                                                      |
| title                     | String                   | @db.VarChar(240)                                                                                                                                              |
| description               | String?                  | @db.Text                                                                                                                                                      |
| dueAt                     | DateTime?                | @db.Timestamptz(3)                                                                                                                                            |
| status                    | TaskStatus               | @default(TODO)                                                                                                                                                |
| everAssigned              | Boolean?                 | @default(false)                                                                                                                                               |
| completedAt               | DateTime?                | @db.Timestamptz(3)                                                                                                                                            |
| version                   | Int                      | @default(1)                                                                                                                                                   |
| deletedAt                 | DateTime?                | @db.Timestamptz(3)                                                                                                                                            |
| deletedById               | String?                  | @db.Uuid                                                                                                                                                      |
| createdAt                 | DateTime                 | @default(now()) @db.Timestamptz(3)                                                                                                                            |
| updatedAt                 | DateTime                 | @updatedAt @db.Timestamptz(3)                                                                                                                                 |
| plan                      | Plan                     | @relation(fields: [planId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict)                                               |
| creator                   | User                     | @relation("TaskCreator", fields: [createdById], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                     |
| assignee                  | User?                    | @relation("TaskAssignee", fields: [assigneeUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                 |
| deleter                   | User?                    | @relation("TaskDeleter", fields: [deletedById], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                     |
| collaborators             | TaskCollaborator[]       |                                                                                                                                                               |
| assignmentSource          | TaskAssignmentSource?    |                                                                                                                                                               |
| assistanceRequests        | TaskAssistanceRequest[]  |                                                                                                                                                               |
| suggestions               | CollaboratorSuggestion[] |                                                                                                                                                               |
| comments                  | TaskComment[]            |                                                                                                                                                               |
| attachments               | TaskAttachment[]         |                                                                                                                                                               |
| workspaceId               | String                   | @db.Uuid                                                                                                                                                      |
| membership_createdById    | WorkspaceMember          | @relation("Task_membership_createdById", fields: [workspaceId, createdById], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)       |
| membership_assigneeUserId | WorkspaceMember?         | @relation("Task_membership_assigneeUserId", fields: [workspaceId, assigneeUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict) |
| membership_deletedById    | WorkspaceMember?         | @relation("Task_membership_deletedById", fields: [workspaceId, deletedById], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)       |

## TaskCollaborator

| Field                    | Type            | Constraints / relation                                                                                                                                                  |
| ------------------------ | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| taskId                   | String          | @db.Uuid                                                                                                                                                                |
| userId                   | String          | @db.Uuid                                                                                                                                                                |
| addedByUserId            | String          | @db.Uuid                                                                                                                                                                |
| createdAt                | DateTime        | @default(now()) @db.Timestamptz(3)                                                                                                                                      |
| removedAt                | DateTime?       | @db.Timestamptz(3)                                                                                                                                                      |
| task                     | Task            | @relation(fields: [taskId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict)                                                         |
| user                     | User            | @relation("CollaboratorUser", fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                               |
| addedBy                  | User            | @relation("CollaboratorAdder", fields: [addedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                       |
| workspaceId              | String          | @db.Uuid                                                                                                                                                                |
| membership_userId        | WorkspaceMember | @relation("TaskCollaborator_membership_userId", fields: [workspaceId, userId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)               |
| membership_addedByUserId | WorkspaceMember | @relation("TaskCollaborator_membership_addedByUserId", fields: [workspaceId, addedByUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict) |

## CollaboratorSuggestion

| Field                        | Type             | Constraints / relation                                                                                                                                                                |
| ---------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id                           | String           | @id @default(uuid()) @db.Uuid                                                                                                                                                         |
| taskId                       | String           | @db.Uuid                                                                                                                                                                              |
| suggestedUserId              | String           | @db.Uuid                                                                                                                                                                              |
| suggestedByUserId            | String           | @db.Uuid                                                                                                                                                                              |
| status                       | SuggestionStatus | @default(PENDING)                                                                                                                                                                     |
| createdAt                    | DateTime         | @default(now()) @db.Timestamptz(3)                                                                                                                                                    |
| resolvedAt                   | DateTime?        | @db.Timestamptz(3)                                                                                                                                                                    |
| resolvedByUserId             | String?          | @db.Uuid                                                                                                                                                                              |
| task                         | Task             | @relation(fields: [taskId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict)                                                                       |
| target                       | User             | @relation("SuggestionTarget", fields: [suggestedUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                    |
| suggester                    | User             | @relation("SuggestionMaker", fields: [suggestedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                   |
| resolver                     | User?            | @relation("SuggestionResolver", fields: [resolvedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                 |
| workspaceId                  | String           | @db.Uuid                                                                                                                                                                              |
| membership_suggestedUserId   | WorkspaceMember  | @relation("CollaboratorSuggestion_membership_suggestedUserId", fields: [workspaceId, suggestedUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)     |
| membership_suggestedByUserId | WorkspaceMember  | @relation("CollaboratorSuggestion_membership_suggestedByUserId", fields: [workspaceId, suggestedByUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict) |
| membership_resolvedByUserId  | WorkspaceMember? | @relation("CollaboratorSuggestion_membership_resolvedByUserId", fields: [workspaceId, resolvedByUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)   |

## TaskComment

| Field                   | Type                  | Constraints / relation                                                                                                                                           |
| ----------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| version                 | Int                   | @default(1)                                                                                                                                                      |
| editedAt                | DateTime?             | @db.Timestamptz(3)                                                                                                                                               |
| moderatedAt             | DateTime?             | @db.Timestamptz(3)                                                                                                                                               |
| initialFileIds          | String[]              | @default([]) @db.Uuid                                                                                                                                            |
| clientCommentId         | String?               | @db.VarChar(128)                                                                                                                                                 |
| revisions               | TaskCommentRevision[] |                                                                                                                                                                  |
| reports                 | TaskCommentReport[]   |                                                                                                                                                                  |
| files                   | TaskAttachment[]      |                                                                                                                                                                  |
| id                      | String                | @id @default(uuid()) @db.Uuid                                                                                                                                    |
| taskId                  | String                | @db.Uuid                                                                                                                                                         |
| authorUserId            | String                | @db.Uuid                                                                                                                                                         |
| body                    | String                | @db.Text                                                                                                                                                         |
| createdAt               | DateTime              | @default(dbgenerated("date_trunc('milliseconds'::text, CURRENT_TIMESTAMP)")) @db.Timestamptz(3)                                                                  |
| updatedAt               | DateTime              | @updatedAt @db.Timestamptz(3)                                                                                                                                    |
| deletedAt               | DateTime?             | @db.Timestamptz(3)                                                                                                                                               |
| deletedById             | String?               | @db.Uuid                                                                                                                                                         |
| task                    | Task                  | @relation(fields: [taskId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict)                                                  |
| author                  | User                  | @relation("CommentAuthor", fields: [authorUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                     |
| deleter                 | User?                 | @relation("CommentDeleter", fields: [deletedById], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                     |
| workspaceId             | String                | @db.Uuid                                                                                                                                                         |
| membership_authorUserId | WorkspaceMember       | @relation("TaskComment_membership_authorUserId", fields: [workspaceId, authorUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict) |
| membership_deletedById  | WorkspaceMember?      | @relation("TaskComment_membership_deletedById", fields: [workspaceId, deletedById], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)   |

## TaskAttachment

| Field                       | Type            | Constraints / relation                                                                                                                                                      |
| --------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| commentId                   | String?         | @db.Uuid                                                                                                                                                                    |
| comment                     | TaskComment?    | @relation(fields: [commentId, taskId, workspaceId], references: [id, taskId, workspaceId], onDelete: Restrict, onUpdate: Restrict)                                          |
| fileId                      | String?         | @unique @db.Uuid                                                                                                                                                            |
| file                        | StoredFile?     | @relation(fields: [fileId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                                       |
| id                          | String          | @id @default(uuid()) @db.Uuid                                                                                                                                               |
| taskId                      | String          | @db.Uuid                                                                                                                                                                    |
| uploadedByUserId            | String          | @db.Uuid                                                                                                                                                                    |
| objectKey                   | String          | @unique @db.Text                                                                                                                                                            |
| originalFilename            | String?         | @db.VarChar(255)                                                                                                                                                            |
| mimeType                    | String          | @db.VarChar(150)                                                                                                                                                            |
| sizeBytes                   | BigInt          |                                                                                                                                                                             |
| scanStatus                  | ScanStatus      | @default(PENDING)                                                                                                                                                           |
| createdAt                   | DateTime        | @default(now()) @db.Timestamptz(3)                                                                                                                                          |
| deletedAt                   | DateTime?       | @db.Timestamptz(3)                                                                                                                                                          |
| task                        | Task            | @relation(fields: [taskId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict)                                                             |
| uploader                    | User            | @relation(fields: [uploadedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                             |
| workspaceId                 | String          | @db.Uuid                                                                                                                                                                    |
| membership_uploadedByUserId | WorkspaceMember | @relation("TaskAttachment_membership_uploadedByUserId", fields: [workspaceId, uploadedByUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict) |

## NotificationPreference

| Field          | Type     | Constraints / relation                                                                |
| -------------- | -------- | ------------------------------------------------------------------------------------- |
| userId         | String   | @id @db.Uuid                                                                          |
| inAppActivity  | Boolean  | @default(true)                                                                        |
| emailActivity  | Boolean  | @default(false)                                                                       |
| emailReminders | Boolean  | @default(true)                                                                        |
| pushReminders  | Boolean  | @default(true)                                                                        |
| updatedAt      | DateTime | @updatedAt @db.Timestamptz(3)                                                         |
| user           | User     | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## Notification

| Field             | Type             | Constraints / relation                                                                                                                                |
| ----------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| id                | String           | @id @default(uuid()) @db.Uuid                                                                                                                         |
| userId            | String           | @db.Uuid                                                                                                                                              |
| workspaceId       | String?          | @db.Uuid                                                                                                                                              |
| kind              | String           | @db.VarChar(100)                                                                                                                                      |
| safePayload       | Json             | @default("{}")                                                                                                                                        |
| readAt            | DateTime?        | @db.Timestamptz(3)                                                                                                                                    |
| deliveredAt       | DateTime?        | @db.Timestamptz(3)                                                                                                                                    |
| createdAt         | DateTime         | @default(now()) @db.Timestamptz(3)                                                                                                                    |
| eventId           | String?          | @db.Uuid                                                                                                                                              |
| inAppState        | String           | @default("AVAILABLE") @db.VarChar(24)                                                                                                                 |
| emailState        | String           | @default("LEGACY") @db.VarChar(24)                                                                                                                    |
| retiredAt         | DateTime?        | @db.Timestamptz(3)                                                                                                                                    |
| event             | OutboxEvent?     | @relation("NotificationOrigin", fields: [eventId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                          |
| deliveries        | OutboxEvent[]    | @relation("NotificationDelivery")                                                                                                                     |
| user              | User             | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                 |
| workspace         | Workspace?       | @relation(fields: [workspaceId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                            |
| membership_userId | WorkspaceMember? | @relation("Notification_membership_userId", fields: [workspaceId, userId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict) |

## AuditEvent

| Field                  | Type                  | Constraints / relation                                                                                                                                        |
| ---------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| privacyReviewRequest   | PrivacyReviewRequest? |                                                                                                                                                               |
| id                     | String                | @id @default(uuid()) @db.Uuid                                                                                                                                 |
| workspaceId            | String?               | @db.Uuid                                                                                                                                                      |
| actorUserId            | String?               | @db.Uuid                                                                                                                                                      |
| entityType             | String                | @db.VarChar(80)                                                                                                                                               |
| entityId               | String                | @db.Uuid                                                                                                                                                      |
| action                 | String                | @db.VarChar(120)                                                                                                                                              |
| fromStatus             | String?               | @db.VarChar(80)                                                                                                                                               |
| toStatus               | String?               | @db.VarChar(80)                                                                                                                                               |
| metadata               | Json                  | @default("{}")                                                                                                                                                |
| occurredAt             | DateTime              | @default(now()) @db.Timestamptz(3)                                                                                                                            |
| workspace              | Workspace?            | @relation(fields: [workspaceId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                    |
| actor                  | User?                 | @relation(fields: [actorUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                    |
| membership_actorUserId | WorkspaceMember?      | @relation("AuditEvent_membership_actorUserId", fields: [workspaceId, actorUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict) |

## OutboxEvent

| Field              | Type                | Constraints / relation                                                                                                |
| ------------------ | ------------------- | --------------------------------------------------------------------------------------------------------------------- |
| chatSocketReceipts | ChatSocketReceipt[] |                                                                                                                       |
| id                 | String              | @id @default(uuid()) @db.Uuid                                                                                         |
| kind               | String              | @db.VarChar(100)                                                                                                      |
| safePayload        | Json                | @default("{}")                                                                                                        |
| attempts           | Int                 | @default(0)                                                                                                           |
| createdAt          | DateTime            | @default(now()) @db.Timestamptz(3)                                                                                    |
| processedAt        | DateTime?           | @db.Timestamptz(3)                                                                                                    |
| status             | String              | @default("PENDING") @db.VarChar(24)                                                                                   |
| availableAt        | DateTime            | @default(now()) @db.Timestamptz(3)                                                                                    |
| leaseToken         | String?             | @db.Uuid                                                                                                              |
| leaseUntil         | DateTime?           | @db.Timestamptz(3)                                                                                                    |
| lastErrorCode      | String?             | @db.VarChar(80)                                                                                                       |
| dedupeKey          | String?             | @unique @db.VarChar(160)                                                                                              |
| channel            | String?             | @db.VarChar(24)                                                                                                       |
| notificationId     | String?             | @db.Uuid                                                                                                              |
| replayCount        | Int                 | @default(0)                                                                                                           |
| notification       | Notification?       | @relation("NotificationDelivery", fields: [notificationId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| recipients         | Notification[]      | @relation("NotificationOrigin")                                                                                       |

## ErasureRequest

| Field       | Type          | Constraints / relation                                                                |
| ----------- | ------------- | ------------------------------------------------------------------------------------- |
| id          | String        | @id @default(uuid()) @db.Uuid                                                         |
| userId      | String        | @db.Uuid                                                                              |
| status      | ErasureStatus | @default(REQUESTED)                                                                   |
| requestedAt | DateTime      | @default(now()) @db.Timestamptz(3)                                                    |
| dueAt       | DateTime?     | @db.Timestamptz(3)                                                                    |
| processedAt | DateTime?     | @db.Timestamptz(3)                                                                    |
| noteCode    | String?       | @db.VarChar(100)                                                                      |
| user        | User          | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## LegalHold

| Field           | Type       | Constraints / relation                                                                                             |
| --------------- | ---------- | ------------------------------------------------------------------------------------------------------------------ |
| id              | String     | @id @default(uuid()) @db.Uuid                                                                                      |
| subjectUserId   | String     | @db.Uuid                                                                                                           |
| createdByUserId | String     | @db.Uuid                                                                                                           |
| authorityRef    | String     | @db.VarChar(240)                                                                                                   |
| scope           | String     | @db.VarChar(120)                                                                                                   |
| status          | HoldStatus | @default(ACTIVE)                                                                                                   |
| reviewAt        | DateTime   | @db.Timestamptz(3)                                                                                                 |
| createdAt       | DateTime   | @default(now()) @db.Timestamptz(3)                                                                                 |
| releasedAt      | DateTime?  | @db.Timestamptz(3)                                                                                                 |
| subject         | User       | @relation("LegalHoldSubject", fields: [subjectUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)   |
| creator         | User       | @relation("LegalHoldCreator", fields: [createdByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## TaskAssistanceRequest

| Field                        | Type                    | Constraints / relation                                                                                                                                                               |
| ---------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| id                           | String                  | @id @default(uuid()) @db.Uuid                                                                                                                                                        |
| taskId                       | String                  | @db.Uuid                                                                                                                                                                             |
| requestedByUserId            | String                  | @db.Uuid                                                                                                                                                                             |
| helperUserId                 | String                  | @db.Uuid                                                                                                                                                                             |
| status                       | AssistanceRequestStatus | @default(PENDING_HELPER)                                                                                                                                                             |
| requestMessage               | String?                 | @db.VarChar(500)                                                                                                                                                                     |
| reviewReason                 | String?                 | @db.VarChar(500)                                                                                                                                                                     |
| helperRespondedAt            | DateTime?               | @db.Timestamptz(3)                                                                                                                                                                   |
| reviewStartsAt               | DateTime?               | @db.Timestamptz(3)                                                                                                                                                                   |
| autoApproveAt                | DateTime?               | @db.Timestamptz(3)                                                                                                                                                                   |
| remindedAt                   | DateTime?               | @db.Timestamptz(3)                                                                                                                                                                   |
| reviewedAt                   | DateTime?               | @db.Timestamptz(3)                                                                                                                                                                   |
| reviewedByUserId             | String?                 | @db.Uuid                                                                                                                                                                             |
| resolvedAt                   | DateTime?               | @db.Timestamptz(3)                                                                                                                                                                   |
| createdAt                    | DateTime                | @default(now()) @db.Timestamptz(3)                                                                                                                                                   |
| updatedAt                    | DateTime                | @updatedAt @db.Timestamptz(3)                                                                                                                                                        |
| version                      | Int                     | @default(1)                                                                                                                                                                          |
| task                         | Task                    | @relation(fields: [taskId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict)                                                                      |
| requester                    | User                    | @relation("AssistanceRequester", fields: [requestedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                              |
| helper                       | User                    | @relation("AssistanceHelper", fields: [helperUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                      |
| reviewer                     | User?                   | @relation("AssistanceReviewer", fields: [reviewedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                |
| workspaceId                  | String                  | @db.Uuid                                                                                                                                                                             |
| membership_requestedByUserId | WorkspaceMember         | @relation("TaskAssistanceRequest_membership_requestedByUserId", fields: [workspaceId, requestedByUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict) |
| membership_helperUserId      | WorkspaceMember         | @relation("TaskAssistanceRequest_membership_helperUserId", fields: [workspaceId, helperUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)           |
| membership_reviewedByUserId  | WorkspaceMember?        | @relation("TaskAssistanceRequest_membership_reviewedByUserId", fields: [workspaceId, reviewedByUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)   |

## ManagementStaff

| Field               | Type                     | Constraints / relation                 |
| ------------------- | ------------------------ | -------------------------------------- |
| moderationDecisions | ModerationDecision[]     | @relation("DecisionStaff")             |
| appealsAssigned     | ModerationAppeal[]       | @relation("AppealAssignment")          |
| appealsReviewed     | ModerationAppeal[]       |                                        |
| id                  | String                   | @id @default(uuid()) @db.Uuid          |
| emailNormalized     | String                   | @unique @db.VarChar(320)               |
| role                | ManagementRole           |                                        |
| status              | ManagementStaffStatus    | @default(PENDING_SETUP)                |
| emailVerifiedAt     | DateTime?                | @db.Timestamptz(3)                     |
| mfaEnrolledAt       | DateTime?                | @db.Timestamptz(3)                     |
| mustChangePassword  | Boolean                  | @default(true)                         |
| bootstrapAccount    | Boolean                  | @default(false)                        |
| createdAt           | DateTime                 | @default(now()) @db.Timestamptz(3)     |
| updatedAt           | DateTime                 | @updatedAt @db.Timestamptz(3)          |
| disabledAt          | DateTime?                | @db.Timestamptz(3)                     |
| credential          | ManagementCredential?    |                                        |
| sessions            | ManagementSession[]      |                                        |
| factors             | ManagementMfaFactor[]    |                                        |
| invitationsSent     | ManagementInvitation[]   | @relation("ManagementInviteIssuer")    |
| invitationsAccepted | ManagementInvitation[]   | @relation("ManagementInviteRecipient") |
| authTokens          | ManagementAuthToken[]    |                                        |
| recoveryCodes       | ManagementRecoveryCode[] |                                        |
| auditEvents         | ManagementAuditEvent[]   | @relation("ManagementAuditActor")      |

## ManagementCredential

| Field             | Type            | Constraints / relation                                                                 |
| ----------------- | --------------- | -------------------------------------------------------------------------------------- |
| staffId           | String          | @id @db.Uuid                                                                           |
| passwordHash      | String          | @db.Text                                                                               |
| passwordChangedAt | DateTime?       | @db.Timestamptz(3)                                                                     |
| failedLoginCount  | Int             | @default(0)                                                                            |
| lockedUntil       | DateTime?       | @db.Timestamptz(3)                                                                     |
| updatedAt         | DateTime        | @updatedAt @db.Timestamptz(3)                                                          |
| staff             | ManagementStaff | @relation(fields: [staffId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## ManagementSession

| Field            | Type            | Constraints / relation                                                                 |
| ---------------- | --------------- | -------------------------------------------------------------------------------------- |
| rotatedAt        | DateTime?       | @db.Timestamptz(3)                                                                     |
| id               | String          | @id @default(uuid()) @db.Uuid                                                          |
| staffId          | String          | @db.Uuid                                                                               |
| refreshTokenHash | String          | @unique @db.Text                                                                       |
| tokenFamilyId    | String          | @db.Uuid                                                                               |
| mfaVerifiedAt    | DateTime        | @db.Timestamptz(3)                                                                     |
| expiresAt        | DateTime        | @db.Timestamptz(3)                                                                     |
| revokedAt        | DateTime?       | @db.Timestamptz(3)                                                                     |
| createdAt        | DateTime        | @default(now()) @db.Timestamptz(3)                                                     |
| staff            | ManagementStaff | @relation(fields: [staffId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## ManagementMfaFactor

| Field               | Type              | Constraints / relation                                                                 |
| ------------------- | ----------------- | -------------------------------------------------------------------------------------- |
| lastAcceptedStep    | Int               | @default(-1)                                                                           |
| enrollmentExpiresAt | DateTime?         | @db.Timestamptz(3)                                                                     |
| id                  | String            | @id @default(uuid()) @db.Uuid                                                          |
| staffId             | String            | @db.Uuid                                                                               |
| type                | ManagementMfaType |                                                                                        |
| encryptedSecret     | String?           | @db.Text // TOTP only; decrypt using external KMS-managed key                          |
| publicKeyCredential | Json?             | // passkey metadata only, no private keys                                              |
| enabledAt           | DateTime?         | @db.Timestamptz(3)                                                                     |
| revokedAt           | DateTime?         | @db.Timestamptz(3)                                                                     |
| createdAt           | DateTime          | @default(now()) @db.Timestamptz(3)                                                     |
| staff               | ManagementStaff   | @relation(fields: [staffId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## ManagementInvitation

| Field             | Type             | Constraints / relation                                                                                                        |
| ----------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| id                | String           | @id @default(uuid()) @db.Uuid                                                                                                 |
| invitedEmail      | String           | @db.VarChar(320)                                                                                                              |
| assignedRole      | ManagementRole   |                                                                                                                               |
| tokenHash         | String           | @unique @db.Text                                                                                                              |
| createdByStaffId  | String           | @db.Uuid                                                                                                                      |
| acceptedByStaffId | String?          | @db.Uuid                                                                                                                      |
| expiresAt         | DateTime         | @db.Timestamptz(3)                                                                                                            |
| acceptedAt        | DateTime?        | @db.Timestamptz(3)                                                                                                            |
| revokedAt         | DateTime?        | @db.Timestamptz(3)                                                                                                            |
| createdAt         | DateTime         | @default(now()) @db.Timestamptz(3)                                                                                            |
| issuer            | ManagementStaff  | @relation("ManagementInviteIssuer", fields: [createdByStaffId], references: [id], onDelete: Restrict, onUpdate: Restrict)     |
| recipient         | ManagementStaff? | @relation("ManagementInviteRecipient", fields: [acceptedByStaffId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## ManagementAuditEvent

| Field        | Type             | Constraints / relation                                                                                              |
| ------------ | ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| id           | String           | @id @default(uuid()) @db.Uuid                                                                                       |
| actorStaffId | String?          | @db.Uuid // null permitted for controlled bootstrap/system events                                                   |
| action       | String           | @db.VarChar(120)                                                                                                    |
| targetType   | String           | @db.VarChar(80)                                                                                                     |
| targetId     | String?          | @db.Uuid                                                                                                            |
| purposeCode  | String?          | @db.VarChar(100)                                                                                                    |
| outcome      | String           | @db.VarChar(32)                                                                                                     |
| safeMetadata | Json             | @default("{}")                                                                                                      |
| occurredAt   | DateTime         | @default(now()) @db.Timestamptz(3)                                                                                  |
| actor        | ManagementStaff? | @relation("ManagementAuditActor", fields: [actorStaffId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## WorkspaceChatRoom

| Field               | Type              | Constraints / relation                                                                     |
| ------------------- | ----------------- | ------------------------------------------------------------------------------------------ |
| storedFiles         | StoredFile[]      |                                                                                            |
| historyPolicy       | ChatHistoryPolicy | @default(FULL_AVAILABLE)                                                                   |
| policyVersion       | Int               | @default(1)                                                                                |
| epochs              | ChatPolicyEpoch[] |                                                                                            |
| id                  | String            | @id @default(uuid()) @db.Uuid                                                              |
| workspaceId         | String            | @unique @db.Uuid                                                                           |
| createdAt           | DateTime          | @default(now()) @db.Timestamptz(3)                                                         |
| workspace           | Workspace         | @relation(fields: [workspaceId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| messages            | ChatMessage[]     |                                                                                            |
| chatReadCursorRooms | ChatReadCursor[]  | @relation("ChatReadCursor_room")                                                           |
| chatAttachmentRooms | ChatAttachment[]  | @relation("ChatAttachment_room")                                                           |

## DirectConversation

| Field                       | Type                            | Constraints / relation                                                                          |
| --------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------- |
| storedFiles                 | StoredFile[]                    |                                                                                                 |
| consentRequestId            | String?                         | @unique @db.Uuid                                                                                |
| consentRequest              | DirectMessageRequest?           | @relation(fields: [consentRequestId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| closedAt                    | DateTime?                       | @db.Timestamptz(3)                                                                              |
| id                          | String                          | @id @default(uuid()) @db.Uuid                                                                   |
| pairKey                     | String                          | @unique @db.VarChar(80)                                                                         |
| createdAt                   | DateTime                        | @default(now()) @db.Timestamptz(3)                                                              |
| updatedAt                   | DateTime                        | @updatedAt @db.Timestamptz(3)                                                                   |
| participants                | DirectConversationParticipant[] |                                                                                                 |
| messages                    | ChatMessage[]                   |                                                                                                 |
| chatReadCursorConversations | ChatReadCursor[]                | @relation("ChatReadCursor_conversation")                                                        |
| chatAttachmentConversations | ChatAttachment[]                | @relation("ChatAttachment_conversation")                                                        |

## DirectConversationParticipant

| Field                      | Type               | Constraints / relation                                                                        |
| -------------------------- | ------------------ | --------------------------------------------------------------------------------------------- |
| storedFiles                | StoredFile[]       |                                                                                               |
| id                         | String             | @id @default(uuid()) @db.Uuid                                                                 |
| conversationId             | String             | @db.Uuid                                                                                      |
| userId                     | String             | @db.Uuid                                                                                      |
| joinedAt                   | DateTime           | @default(now()) @db.Timestamptz(3)                                                            |
| hiddenAt                   | DateTime?          | @db.Timestamptz(3)                                                                            |
| conversation               | DirectConversation | @relation(fields: [conversationId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| user                       | User               | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)         |
| chatMessageParticipants    | ChatMessage[]      | @relation("ChatMessage_participant")                                                          |
| chatReadCursorParticipants | ChatReadCursor[]   | @relation("ChatReadCursor_participant")                                                       |
| chatAttachmentParticipants | ChatAttachment[]   | @relation("ChatAttachment_participant")                                                       |

## DirectMessageRequest

| Field              | Type                       | Constraints / relation                                                                                           |
| ------------------ | -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| pairKey            | String?                    | @unique @db.VarChar(80)                                                                                          |
| contextWorkspaceId | String?                    | @db.Uuid                                                                                                         |
| contextWorkspace   | Workspace?                 | @relation(fields: [contextWorkspaceId], references: [id], onDelete: Restrict, onUpdate: Restrict)                |
| conversation       | DirectConversation?        |                                                                                                                  |
| id                 | String                     | @id @default(uuid()) @db.Uuid                                                                                    |
| senderId           | String                     | @db.Uuid                                                                                                         |
| recipientId        | String                     | @db.Uuid                                                                                                         |
| status             | DirectMessageRequestStatus | @default(PENDING)                                                                                                |
| createdAt          | DateTime                   | @default(now()) @db.Timestamptz(3)                                                                               |
| resolvedAt         | DateTime?                  | @db.Timestamptz(3)                                                                                               |
| sender             | User                       | @relation("DMRequestSender", fields: [senderId], references: [id], onDelete: Restrict, onUpdate: Restrict)       |
| recipient          | User                       | @relation("DMRequestRecipient", fields: [recipientId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## UserBlock

| Field     | Type     | Constraints / relation                                                                                      |
| --------- | -------- | ----------------------------------------------------------------------------------------------------------- |
| id        | String   | @id @default(uuid()) @db.Uuid                                                                               |
| blockerId | String   | @db.Uuid                                                                                                    |
| blockedId | String   | @db.Uuid                                                                                                    |
| createdAt | DateTime | @default(now()) @db.Timestamptz(3)                                                                          |
| blocker   | User     | @relation("UserBlockActor", fields: [blockerId], references: [id], onDelete: Restrict, onUpdate: Restrict)  |
| blocked   | User     | @relation("UserBlockTarget", fields: [blockedId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## ChatMessage

| Field                           | Type                           | Constraints / relation                                                                                                                                              |
| ------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| initialFileIds                  | String[]                       | @default([]) @db.Uuid                                                                                                                                               |
| version                         | Int                            | @default(1)                                                                                                                                                         |
| epochId                         | String?                        | @db.Uuid                                                                                                                                                            |
| epoch                           | ChatPolicyEpoch?               | @relation(fields: [epochId, roomId], references: [id, roomId], onDelete: Restrict, onUpdate: Restrict)                                                              |
| revisions                       | ChatMessageRevision[]          |                                                                                                                                                                     |
| id                              | String                         | @id @default(uuid()) @db.Uuid                                                                                                                                       |
| roomId                          | String?                        | @db.Uuid                                                                                                                                                            |
| conversationId                  | String?                        | @db.Uuid                                                                                                                                                            |
| senderId                        | String                         | @db.Uuid                                                                                                                                                            |
| text                            | String?                        | @db.Text                                                                                                                                                            |
| replyToMessageId                | String?                        | @db.Uuid                                                                                                                                                            |
| clientMessageId                 | String                         | @db.VarChar(128)                                                                                                                                                    |
| status                          | ChatMessageStatus              | @default(ACTIVE)                                                                                                                                                    |
| createdAt                       | DateTime                       | @default(now()) @db.Timestamptz(3)                                                                                                                                  |
| updatedAt                       | DateTime                       | @updatedAt @db.Timestamptz(3)                                                                                                                                       |
| editedAt                        | DateTime?                      | @db.Timestamptz(3)                                                                                                                                                  |
| deletedAt                       | DateTime?                      | @db.Timestamptz(3)                                                                                                                                                  |
| room                            | WorkspaceChatRoom?             | @relation(fields: [roomId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict)                                                     |
| conversation                    | DirectConversation?            | @relation(fields: [conversationId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                       |
| sender                          | User                           | @relation("ChatMessageAuthor", fields: [senderId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                        |
| replyTo                         | ChatMessage?                   | @relation("ChatMessageReplies", fields: [replyToMessageId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                               |
| replies                         | ChatMessage[]                  | @relation("ChatMessageReplies")                                                                                                                                     |
| reactions                       | ChatReaction[]                 |                                                                                                                                                                     |
| attachments                     | ChatAttachment[]               |                                                                                                                                                                     |
| reports                         | ChatMessageReport[]            |                                                                                                                                                                     |
| workspaceId                     | String?                        | @db.Uuid                                                                                                                                                            |
| workspaceMembership             | WorkspaceMember?               | @relation("ChatMessage_workspaceMembership", fields: [workspaceId, senderId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)            |
| participant                     | DirectConversationParticipant? | @relation("ChatMessage_participant", fields: [conversationId, senderId], references: [conversationId, userId], onDelete: Restrict, onUpdate: Restrict)              |
| reply_roomId                    | ChatMessage?                   | @relation("ChatMessage_reply_roomId", fields: [replyToMessageId, roomId], references: [id, roomId], onDelete: Restrict, onUpdate: Restrict)                         |
| replies_roomId                  | ChatMessage[]                  | @relation("ChatMessage_reply_roomId")                                                                                                                               |
| readCursors_roomId              | ChatReadCursor[]               | @relation("ChatReadCursor_lastRead_roomId")                                                                                                                         |
| boundAttachments_roomId         | ChatAttachment[]               | @relation("ChatAttachment_message_roomId")                                                                                                                          |
| reply_conversationId            | ChatMessage?                   | @relation("ChatMessage_reply_conversationId", fields: [replyToMessageId, conversationId], references: [id, conversationId], onDelete: Restrict, onUpdate: Restrict) |
| replies_conversationId          | ChatMessage[]                  | @relation("ChatMessage_reply_conversationId")                                                                                                                       |
| readCursors_conversationId      | ChatReadCursor[]               | @relation("ChatReadCursor_lastRead_conversationId")                                                                                                                 |
| boundAttachments_conversationId | ChatAttachment[]               | @relation("ChatAttachment_message_conversationId")                                                                                                                  |
| readCursors                     | ChatReadCursor[]               | @relation("ChatReadCursor_lastReadMessage")                                                                                                                         |

## ChatReaction

| Field     | Type        | Constraints / relation                                                                   |
| --------- | ----------- | ---------------------------------------------------------------------------------------- |
| id        | String      | @id @default(uuid()) @db.Uuid                                                            |
| messageId | String      | @db.Uuid                                                                                 |
| userId    | String      | @db.Uuid                                                                                 |
| emoji     | String      | @db.VarChar(32)                                                                          |
| createdAt | DateTime    | @default(now()) @db.Timestamptz(3)                                                       |
| message   | ChatMessage | @relation(fields: [messageId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| user      | User        | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)    |

## ChatReadCursor

| Field                   | Type                           | Constraints / relation                                                                                                                                                     |
| ----------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id                      | String                         | @id @default(uuid()) @db.Uuid                                                                                                                                              |
| userId                  | String                         | @db.Uuid                                                                                                                                                                   |
| roomId                  | String?                        | @db.Uuid                                                                                                                                                                   |
| conversationId          | String?                        | @db.Uuid                                                                                                                                                                   |
| lastReadMessageId       | String?                        | @db.Uuid                                                                                                                                                                   |
| lastReadAt              | DateTime?                      | @db.Timestamptz(3)                                                                                                                                                         |
| user                    | User                           | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                                      |
| workspaceId             | String?                        | @db.Uuid                                                                                                                                                                   |
| workspaceMembership     | WorkspaceMember?               | @relation("ChatReadCursor_workspaceMembership", fields: [workspaceId, userId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)                  |
| participant             | DirectConversationParticipant? | @relation("ChatReadCursor_participant", fields: [conversationId, userId], references: [conversationId, userId], onDelete: Restrict, onUpdate: Restrict)                    |
| room                    | WorkspaceChatRoom?             | @relation("ChatReadCursor_room", fields: [roomId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict)                                     |
| conversation            | DirectConversation?            | @relation("ChatReadCursor_conversation", fields: [conversationId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                               |
| lastRead_roomId         | ChatMessage?                   | @relation("ChatReadCursor_lastRead_roomId", fields: [lastReadMessageId, roomId], references: [id, roomId], onDelete: Restrict, onUpdate: Restrict)                         |
| lastRead_conversationId | ChatMessage?                   | @relation("ChatReadCursor_lastRead_conversationId", fields: [lastReadMessageId, conversationId], references: [id, conversationId], onDelete: Restrict, onUpdate: Restrict) |
| lastReadMessage         | ChatMessage?                   | @relation("ChatReadCursor_lastReadMessage", fields: [lastReadMessageId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                         |

## ChatAttachment

| Field                  | Type                           | Constraints / relation                                                                                                                                            |
| ---------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| fileId                 | String?                        | @unique @db.Uuid                                                                                                                                                  |
| file                   | StoredFile?                    | @relation(fields: [fileId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                             |
| id                     | String                         | @id @default(uuid()) @db.Uuid                                                                                                                                     |
| messageId              | String?                        | @db.Uuid                                                                                                                                                          |
| uploadedById           | String                         | @db.Uuid                                                                                                                                                          |
| storageKey             | String                         | @unique @db.Text                                                                                                                                                  |
| originalName           | String                         | @db.VarChar(255)                                                                                                                                                  |
| claimedMime            | String                         | @db.VarChar(120)                                                                                                                                                  |
| verifiedMime           | String?                        | @db.VarChar(120)                                                                                                                                                  |
| byteSize               | BigInt                         |                                                                                                                                                                   |
| status                 | ChatAttachmentStatus           | @default(PENDING_UPLOAD)                                                                                                                                          |
| createdAt              | DateTime                       | @default(now()) @db.Timestamptz(3)                                                                                                                                |
| scannedAt              | DateTime?                      | @db.Timestamptz(3)                                                                                                                                                |
| deletedAt              | DateTime?                      | @db.Timestamptz(3)                                                                                                                                                |
| message                | ChatMessage?                   | @relation(fields: [messageId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                                                          |
| uploadedBy             | User                           | @relation("ChatAttachmentUploader", fields: [uploadedById], references: [id], onDelete: Restrict, onUpdate: Restrict)                                             |
| workspaceId            | String?                        | @db.Uuid                                                                                                                                                          |
| roomId                 | String?                        | @db.Uuid                                                                                                                                                          |
| conversationId         | String?                        | @db.Uuid                                                                                                                                                          |
| workspaceMembership    | WorkspaceMember?               | @relation("ChatAttachment_workspaceMembership", fields: [workspaceId, uploadedById], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)   |
| participant            | DirectConversationParticipant? | @relation("ChatAttachment_participant", fields: [conversationId, uploadedById], references: [conversationId, userId], onDelete: Restrict, onUpdate: Restrict)     |
| room                   | WorkspaceChatRoom?             | @relation("ChatAttachment_room", fields: [roomId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict)                            |
| conversation           | DirectConversation?            | @relation("ChatAttachment_conversation", fields: [conversationId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                      |
| message_roomId         | ChatMessage?                   | @relation("ChatAttachment_message_roomId", fields: [messageId, roomId], references: [id, roomId], onDelete: Restrict, onUpdate: Restrict)                         |
| message_conversationId | ChatMessage?                   | @relation("ChatAttachment_message_conversationId", fields: [messageId, conversationId], references: [id, conversationId], onDelete: Restrict, onUpdate: Restrict) |

## ChatMessageReport

| Field           | Type            | Constraints / relation                                                                    |
| --------------- | --------------- | ----------------------------------------------------------------------------------------- |
| reportedVersion | Int?            |                                                                                           |
| moderationCase  | ModerationCase? |                                                                                           |
| id              | String          | @id @default(uuid()) @db.Uuid                                                             |
| messageId       | String          | @db.Uuid                                                                                  |
| reporterId      | String          | @db.Uuid                                                                                  |
| reason          | String          | @db.VarChar(500)                                                                          |
| status          | String          | @default("OPEN") @db.VarChar(32)                                                          |
| createdAt       | DateTime        | @default(now()) @db.Timestamptz(3)                                                        |
| message         | ChatMessage     | @relation(fields: [messageId], references: [id], onDelete: Restrict, onUpdate: Restrict)  |
| reporter        | User            | @relation(fields: [reporterId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## AuthRateLimit

| Field     | Type     | Constraints / relation |
| --------- | -------- | ---------------------- |
| bucketKey | String   | @id @db.Char(64)       |
| hits      | Int      | @default(1)            |
| expiresAt | DateTime | @db.Timestamptz(3)     |

## ManagementAuthToken

| Field      | Type                  | Constraints / relation                                                                 |
| ---------- | --------------------- | -------------------------------------------------------------------------------------- |
| id         | String                | @id @default(uuid()) @db.Uuid                                                          |
| staffId    | String                | @db.Uuid                                                                               |
| purpose    | ManagementAuthPurpose |                                                                                        |
| tokenHash  | String                | @unique @db.Text                                                                       |
| expiresAt  | DateTime              | @db.Timestamptz(3)                                                                     |
| consumedAt | DateTime?             | @db.Timestamptz(3)                                                                     |
| revokedAt  | DateTime?             | @db.Timestamptz(3)                                                                     |
| createdAt  | DateTime              | @default(now()) @db.Timestamptz(3)                                                     |
| staff      | ManagementStaff       | @relation(fields: [staffId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## ManagementRecoveryCode

| Field     | Type            | Constraints / relation                                                                 |
| --------- | --------------- | -------------------------------------------------------------------------------------- |
| id        | String          | @id @default(uuid()) @db.Uuid                                                          |
| staffId   | String          | @db.Uuid                                                                               |
| codeHash  | String          | @unique @db.Text                                                                       |
| usedAt    | DateTime?       | @db.Timestamptz(3)                                                                     |
| revokedAt | DateTime?       | @db.Timestamptz(3)                                                                     |
| createdAt | DateTime        | @default(now()) @db.Timestamptz(3)                                                     |
| staff     | ManagementStaff | @relation(fields: [staffId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## ChatPolicyEpoch

| Field       | Type              | Constraints / relation                                                                |
| ----------- | ----------------- | ------------------------------------------------------------------------------------- |
| id          | String            | @id @default(uuid()) @db.Uuid                                                         |
| roomId      | String            | @db.Uuid                                                                              |
| version     | Int               |                                                                                       |
| policy      | ChatHistoryPolicy |                                                                                       |
| effectiveAt | DateTime          | @default(now()) @db.Timestamptz(3)                                                    |
| room        | WorkspaceChatRoom | @relation(fields: [roomId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| messages    | ChatMessage[]     |                                                                                       |

## ChatMembershipPeriod

| Field        | Type            | Constraints / relation                                                                      |
| ------------ | --------------- | ------------------------------------------------------------------------------------------- |
| id           | String          | @id @default(uuid()) @db.Uuid                                                               |
| membershipId | String          | @db.Uuid                                                                                    |
| admittedAt   | DateTime        | @db.Timestamptz(3)                                                                          |
| endedAt      | DateTime?       | @db.Timestamptz(3)                                                                          |
| provenance   | String          | @db.VarChar(32)                                                                             |
| membership   | WorkspaceMember | @relation(fields: [membershipId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## ChatMessageRevision

| Field        | Type        | Constraints / relation                                                                   |
| ------------ | ----------- | ---------------------------------------------------------------------------------------- |
| id           | String      | @id @default(uuid()) @db.Uuid                                                            |
| messageId    | String      | @db.Uuid                                                                                 |
| version      | Int         |                                                                                          |
| previousText | String      | @db.Text                                                                                 |
| newText      | String      | @db.Text                                                                                 |
| createdAt    | DateTime    | @default(now()) @db.Timestamptz(3)                                                       |
| message      | ChatMessage | @relation(fields: [messageId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## ChatRateEvent

| Field     | Type     | Constraints / relation                                                                |
| --------- | -------- | ------------------------------------------------------------------------------------- |
| id        | String   | @id @default(uuid()) @db.Uuid                                                         |
| userId    | String   | @db.Uuid                                                                              |
| operation | String   | @db.VarChar(16)                                                                       |
| createdAt | DateTime | @default(now()) @db.Timestamptz(3)                                                    |
| user      | User     | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## ChatSocketLease

| Field     | Type                | Constraints / relation                                                                |
| --------- | ------------------- | ------------------------------------------------------------------------------------- |
| id        | String              | @id @db.Uuid                                                                          |
| userId    | String              | @db.Uuid                                                                              |
| expiresAt | DateTime            | @db.Timestamptz(3)                                                                    |
| createdAt | DateTime            | @default(now()) @db.Timestamptz(3)                                                    |
| user      | User                | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| receipts  | ChatSocketReceipt[] |                                                                                       |

## ChatSocketReceipt

| Field   | Type            | Constraints / relation                                                                 |
| ------- | --------------- | -------------------------------------------------------------------------------------- |
| leaseId | String          | @db.Uuid                                                                               |
| eventId | String          | @db.Uuid                                                                               |
| lease   | ChatSocketLease | @relation(fields: [leaseId], references: [id], onDelete: Cascade, onUpdate: Restrict)  |
| event   | OutboxEvent     | @relation(fields: [eventId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## ChatInvitationDisclosure

| Field         | Type                | Constraints / relation                                                                      |
| ------------- | ------------------- | ------------------------------------------------------------------------------------------- |
| invitationId  | String              | @db.Uuid                                                                                    |
| userId        | String              | @db.Uuid                                                                                    |
| policyVersion | Int                 |                                                                                             |
| reviewedAt    | DateTime            | @default(now()) @db.Timestamptz(3)                                                          |
| invitation    | WorkspaceInvitation | @relation(fields: [invitationId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| user          | User                | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)       |

## FileQuota

| Field     | Type   | Constraints / relation                                                                |
| --------- | ------ | ------------------------------------------------------------------------------------- |
| userId    | String | @id @db.Uuid                                                                          |
| usedBytes | BigInt | @default(0)                                                                           |
| owner     | User   | @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## StoredFile

| Field                 | Type                           | Constraints / relation                                                                                                         |
| --------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| id                    | String                         | @id @default(uuid()) @db.Uuid                                                                                                  |
| ownerUserId           | String                         | @db.Uuid                                                                                                                       |
| context               | FileContext                    |                                                                                                                                |
| workspaceId           | String?                        | @db.Uuid                                                                                                                       |
| roomId                | String?                        | @db.Uuid                                                                                                                       |
| conversationId        | String?                        | @db.Uuid                                                                                                                       |
| taskId                | String?                        | @db.Uuid                                                                                                                       |
| planId                | String?                        | @db.Uuid                                                                                                                       |
| clientUploadId        | String                         | @db.VarChar(128)                                                                                                               |
| originalName          | String                         | @db.VarChar(255)                                                                                                               |
| claimedMime           | String                         | @db.VarChar(120)                                                                                                               |
| extension             | String                         | @db.VarChar(8)                                                                                                                 |
| reservedBytes         | BigInt                         |                                                                                                                                |
| chargedBytes          | BigInt                         |                                                                                                                                |
| expectedSha256        | String                         | @db.Char(64)                                                                                                                   |
| storageKey            | String                         | @unique @db.Text                                                                                                               |
| objectVersion         | String?                        | @db.Text                                                                                                                       |
| observedBytes         | BigInt?                        |                                                                                                                                |
| verifiedSha256        | String?                        | @db.Char(64)                                                                                                                   |
| verifiedMime          | String?                        | @db.VarChar(120)                                                                                                               |
| state                 | FileState                      | @default(PENDING_UPLOAD)                                                                                                       |
| previousState         | FileState?                     |                                                                                                                                |
| failureCode           | String?                        | @db.VarChar(32)                                                                                                                |
| createdAt             | DateTime                       | @default(now()) @db.Timestamptz(3)                                                                                             |
| expiresAt             | DateTime?                      | @db.Timestamptz(3)                                                                                                             |
| uploadStartedAt       | DateTime?                      | @db.Timestamptz(3)                                                                                                             |
| uploadedAt            | DateTime?                      | @db.Timestamptz(3)                                                                                                             |
| scannedAt             | DateTime?                      | @db.Timestamptz(3)                                                                                                             |
| deletedAt             | DateTime?                      | @db.Timestamptz(3)                                                                                                             |
| reservationReleasedAt | DateTime?                      | @db.Timestamptz(3)                                                                                                             |
| participant           | DirectConversationParticipant? | @relation(fields: [conversationId, ownerUserId], references: [conversationId, userId], onDelete: Restrict, onUpdate: Restrict) |
| membership            | WorkspaceMember?               | @relation(fields: [workspaceId, ownerUserId], references: [workspaceId, userId], onDelete: Restrict, onUpdate: Restrict)       |
| owner                 | User                           | @relation(fields: [ownerUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                     |
| room                  | WorkspaceChatRoom?             | @relation(fields: [roomId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict)                |
| conversation          | DirectConversation?            | @relation(fields: [conversationId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                  |
| task                  | Task?                          | @relation(fields: [taskId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict)                |
| chatAttachment        | ChatAttachment?                |                                                                                                                                |
| taskAttachment        | TaskAttachment?                |                                                                                                                                |
| scanJob               | FileScanJob?                   |                                                                                                                                |

## FileScanJob

| Field       | Type          | Constraints / relation                                                                |
| ----------- | ------------- | ------------------------------------------------------------------------------------- |
| id          | String        | @id @default(uuid()) @db.Uuid                                                         |
| fileId      | String        | @unique @db.Uuid                                                                      |
| state       | FileScanState | @default(QUEUED)                                                                      |
| attempts    | Int           | @default(0)                                                                           |
| availableAt | DateTime      | @default(now()) @db.Timestamptz(3)                                                    |
| leaseToken  | String?       | @db.Uuid                                                                              |
| leaseUntil  | DateTime?     | @db.Timestamptz(3)                                                                    |
| completedAt | DateTime?     | @db.Timestamptz(3)                                                                    |
| failureCode | String?       | @db.VarChar(32)                                                                       |
| createdAt   | DateTime      | @default(now()) @db.Timestamptz(3)                                                    |
| file        | StoredFile    | @relation(fields: [fileId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## TaskCommentRevision

| Field          | Type        | Constraints / relation                                                                        |
| -------------- | ----------- | --------------------------------------------------------------------------------------------- |
| id             | String      | @id @default(uuid()) @db.Uuid                                                                 |
| commentId      | String      | @db.Uuid                                                                                      |
| editedByUserId | String      | @db.Uuid                                                                                      |
| version        | Int         |                                                                                               |
| previousBody   | String      | @db.Text                                                                                      |
| newBody        | String      | @db.Text                                                                                      |
| createdAt      | DateTime    | @default(now()) @db.Timestamptz(3)                                                            |
| comment        | TaskComment | @relation(fields: [commentId], references: [id], onDelete: Restrict, onUpdate: Restrict)      |
| editor         | User        | @relation(fields: [editedByUserId], references: [id], onDelete: Restrict, onUpdate: Restrict) |

## TaskCommentReport

| Field           | Type            | Constraints / relation                                                                                             |
| --------------- | --------------- | ------------------------------------------------------------------------------------------------------------------ |
| id              | String          | @id @default(uuid()) @db.Uuid                                                                                      |
| commentId       | String          | @db.Uuid                                                                                                           |
| workspaceId     | String          | @db.Uuid                                                                                                           |
| reporterUserId  | String          | @db.Uuid                                                                                                           |
| reportedVersion | Int             |                                                                                                                    |
| reason          | String          | @db.VarChar(500)                                                                                                   |
| status          | String          | @default("OPEN") @db.VarChar(32)                                                                                   |
| createdAt       | DateTime        | @default(now()) @db.Timestamptz(3)                                                                                 |
| comment         | TaskComment     | @relation(fields: [commentId, workspaceId], references: [id, workspaceId], onDelete: Restrict, onUpdate: Restrict) |
| reporter        | User            | @relation(fields: [reporterUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                      |
| moderationCase  | ModerationCase? |                                                                                                                    |

## ModerationCase

| Field           | Type                 | Constraints / relation                                                                                        |
| --------------- | -------------------- | ------------------------------------------------------------------------------------------------------------- |
| id              | String               | @id @default(uuid()) @db.Uuid                                                                                 |
| kind            | ModerationCaseKind   |                                                                                                               |
| messageReportId | String?              | @unique @db.Uuid                                                                                              |
| commentReportId | String?              | @unique @db.Uuid                                                                                              |
| reporterUserId  | String               | @db.Uuid                                                                                                      |
| subjectUserId   | String               | @db.Uuid                                                                                                      |
| workspaceId     | String?              | @db.Uuid                                                                                                      |
| status          | ModerationCaseState  | @default(OPEN)                                                                                                |
| version         | Int                  | @default(1)                                                                                                   |
| createdAt       | DateTime             | @default(now()) @db.Timestamptz(3)                                                                            |
| updatedAt       | DateTime             | @updatedAt @db.Timestamptz(3)                                                                                 |
| messageReport   | ChatMessageReport?   | @relation(fields: [messageReportId], references: [id], onDelete: Restrict, onUpdate: Restrict)                |
| commentReport   | TaskCommentReport?   | @relation(fields: [commentReportId], references: [id], onDelete: Restrict, onUpdate: Restrict)                |
| reporter        | User                 | @relation("CaseReporter", fields: [reporterUserId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| subject         | User                 | @relation("CaseSubject", fields: [subjectUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)   |
| workspace       | Workspace?           | @relation(fields: [workspaceId], references: [id], onDelete: Restrict, onUpdate: Restrict)                    |
| decisions       | ModerationDecision[] |                                                                                                               |
| appeals         | ModerationAppeal[]   |                                                                                                               |

## ModerationDecision

| Field               | Type                 | Constraints / relation                                                                                                |
| ------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| id                  | String               | @id @default(uuid()) @db.Uuid                                                                                         |
| caseVersionBefore   | Int                  |                                                                                                                       |
| caseId              | String               | @db.Uuid                                                                                                              |
| action              | ModerationAction     |                                                                                                                       |
| actorStaffId        | String?              | @db.Uuid                                                                                                              |
| actorUserId         | String?              | @db.Uuid                                                                                                              |
| purposeCode         | String               | @db.VarChar(100)                                                                                                      |
| rationale           | String               | @db.Text                                                                                                              |
| clientDecisionId    | String               | @unique @default(uuid()) @db.Uuid                                                                                     |
| originalDecisionId  | String?              | @db.Uuid                                                                                                              |
| beforeStatus        | ChatMessageStatus?   |                                                                                                                       |
| afterStatus         | ChatMessageStatus?   |                                                                                                                       |
| targetVersionBefore | Int?                 |                                                                                                                       |
| targetVersionAfter  | Int?                 |                                                                                                                       |
| createdAt           | DateTime             | @default(now()) @db.Timestamptz(3)                                                                                    |
| moderationCase      | ModerationCase       | @relation(fields: [caseId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                 |
| staff               | ManagementStaff?     | @relation("DecisionStaff", fields: [actorStaffId], references: [id], onDelete: Restrict, onUpdate: Restrict)          |
| user                | User?                | @relation("DecisionUser", fields: [actorUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)            |
| original            | ModerationDecision?  | @relation("DecisionOriginal", fields: [originalDecisionId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| reversals           | ModerationDecision[] | @relation("DecisionOriginal")                                                                                         |
| appeals             | ModerationAppeal[]   | @relation("AppealOriginal")                                                                                           |
| resolvedAppeal      | ModerationAppeal?    | @relation("AppealResolution")                                                                                         |

## ModerationAppeal

| Field                   | Type                | Constraints / relation                                                                                                     |
| ----------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| id                      | String              | @id @default(uuid()) @db.Uuid                                                                                              |
| caseId                  | String              | @db.Uuid                                                                                                                   |
| originalDecisionId      | String              | @db.Uuid                                                                                                                   |
| appellantUserId         | String              | @db.Uuid                                                                                                                   |
| party                   | AppealParty         |                                                                                                                            |
| reason                  | String              | @db.Text                                                                                                                   |
| status                  | AppealState         | @default(PENDING)                                                                                                          |
| version                 | Int                 | @default(1)                                                                                                                |
| createdAt               | DateTime            | @default(now()) @db.Timestamptz(3)                                                                                         |
| resolvedAt              | DateTime?           | @db.Timestamptz(3)                                                                                                         |
| assignedReviewerStaffId | String?             | @db.Uuid                                                                                                                   |
| assignedReviewer        | ManagementStaff?    | @relation("AppealAssignment", fields: [assignedReviewerStaffId], references: [id], onDelete: Restrict, onUpdate: Restrict) |
| reviewerStaffId         | String?             | @db.Uuid                                                                                                                   |
| resolutionDecisionId    | String?             | @unique @db.Uuid                                                                                                           |
| moderationCase          | ModerationCase      | @relation(fields: [caseId], references: [id], onDelete: Restrict, onUpdate: Restrict)                                      |
| originalDecision        | ModerationDecision  | @relation("AppealOriginal", fields: [originalDecisionId], references: [id], onDelete: Restrict, onUpdate: Restrict)        |
| appellant               | User                | @relation(fields: [appellantUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)                             |
| reviewer                | ManagementStaff?    | @relation(fields: [reviewerStaffId], references: [id], onDelete: Restrict, onUpdate: Restrict)                             |
| resolutionDecision      | ModerationDecision? | @relation("AppealResolution", fields: [resolutionDecisionId], references: [id], onDelete: Restrict, onUpdate: Restrict)    |

## PrivacyReviewRequest

| Field           | Type       | Constraints / relation                                                                          |
| --------------- | ---------- | ----------------------------------------------------------------------------------------------- |
| id              | String     | @id @default(uuid()) @db.Uuid                                                                   |
| subjectUserId   | String     | @db.Uuid                                                                                        |
| clientRequestId | String     | @db.Uuid                                                                                        |
| kind            | String     | @db.VarChar(32)                                                                                 |
| status          | String     | @default("RECEIVED") @db.VarChar(32)                                                            |
| version         | Int        | @default(1)                                                                                     |
| intentDigest    | String     | @db.VarChar(64)                                                                                 |
| contractVersion | String     | @default("CU-BE-014A.1/1") @db.VarChar(32)                                                      |
| createdAt       | DateTime   | @default(dbgenerated("date_trunc('milliseconds'::text, CURRENT_TIMESTAMP)")) @db.Timestamptz(3) |
| creationAuditId | String     | @unique @db.Uuid                                                                                |
| subject         | User       | @relation(fields: [subjectUserId], references: [id], onDelete: Restrict, onUpdate: Restrict)    |
| creationAudit   | AuditEvent | @relation(fields: [creationAuditId], references: [id], onDelete: Restrict, onUpdate: Restrict)  |
