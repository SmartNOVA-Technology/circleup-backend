# Database relationship diagram

Generated from the implemented Prisma relations. Arrows point from referencing model to referenced model and label the foreign-key fields; they describe data relationships, not authorization grants. See schema.md for nullability and uniqueness and integrity.md for SQL-only rules.

```mermaid
flowchart LR
  User["User"]
  Profile["Profile"]
  Profile -->|"userId"| User
  Session["Session"]
  Session -->|"userId"| User
  AuthToken["AuthToken"]
  AuthToken -->|"userId"| User
  Workspace["Workspace"]
  Workspace -->|"createdById"| User
  Workspace -->|"ownerUserId"| User
  WorkspaceMember["WorkspaceMember"]
  WorkspaceMember -->|"workspaceId"| Workspace
  WorkspaceMember -->|"userId"| User
  WorkspaceInvitation["WorkspaceInvitation"]
  WorkspaceInvitation -->|"workspaceId"| Workspace
  WorkspaceInvitation -->|"issuedByUserId"| User
  WorkspaceInvitation -->|"acceptedByUserId"| User
  WorkspaceInvitation -->|"workspaceId, issuedByUserId"| WorkspaceMember
  OwnershipTransfer["OwnershipTransfer"]
  OwnershipTransfer -->|"workspaceId"| Workspace
  OwnershipTransfer -->|"fromUserId"| User
  OwnershipTransfer -->|"toUserId"| User
  OwnershipTransfer -->|"workspaceId, fromUserId"| WorkspaceMember
  OwnershipTransfer -->|"workspaceId, toUserId"| WorkspaceMember
  Plan["Plan"]
  Plan -->|"workspaceId"| Workspace
  Plan -->|"createdById"| User
  Plan -->|"archivedById"| User
  Plan -->|"deletedById"| User
  Plan -->|"workspaceId, createdById"| WorkspaceMember
  Plan -->|"workspaceId, archivedById"| WorkspaceMember
  Plan -->|"workspaceId, deletedById"| WorkspaceMember
  Task["Task"]
  Task -->|"planId, workspaceId"| Plan
  Task -->|"createdById"| User
  Task -->|"assigneeUserId"| User
  Task -->|"deletedById"| User
  Task -->|"workspaceId, createdById"| WorkspaceMember
  Task -->|"workspaceId, assigneeUserId"| WorkspaceMember
  Task -->|"workspaceId, deletedById"| WorkspaceMember
  TaskCollaborator["TaskCollaborator"]
  TaskCollaborator -->|"taskId, workspaceId"| Task
  TaskCollaborator -->|"userId"| User
  TaskCollaborator -->|"addedByUserId"| User
  TaskCollaborator -->|"workspaceId, userId"| WorkspaceMember
  TaskCollaborator -->|"workspaceId, addedByUserId"| WorkspaceMember
  CollaboratorSuggestion["CollaboratorSuggestion"]
  CollaboratorSuggestion -->|"taskId, workspaceId"| Task
  CollaboratorSuggestion -->|"suggestedUserId"| User
  CollaboratorSuggestion -->|"suggestedByUserId"| User
  CollaboratorSuggestion -->|"resolvedByUserId"| User
  CollaboratorSuggestion -->|"workspaceId, suggestedUserId"| WorkspaceMember
  CollaboratorSuggestion -->|"workspaceId, suggestedByUserId"| WorkspaceMember
  CollaboratorSuggestion -->|"workspaceId, resolvedByUserId"| WorkspaceMember
  TaskComment["TaskComment"]
  TaskComment -->|"taskId, workspaceId"| Task
  TaskComment -->|"authorUserId"| User
  TaskComment -->|"deletedById"| User
  TaskComment -->|"workspaceId, authorUserId"| WorkspaceMember
  TaskComment -->|"workspaceId, deletedById"| WorkspaceMember
  TaskAttachment["TaskAttachment"]
  TaskAttachment -->|"commentId, taskId, workspaceId"| TaskComment
  TaskAttachment -->|"fileId"| StoredFile
  TaskAttachment -->|"taskId, workspaceId"| Task
  TaskAttachment -->|"uploadedByUserId"| User
  TaskAttachment -->|"workspaceId, uploadedByUserId"| WorkspaceMember
  NotificationPreference["NotificationPreference"]
  NotificationPreference -->|"userId"| User
  Notification["Notification"]
  Notification -->|"eventId"| OutboxEvent
  Notification -->|"userId"| User
  Notification -->|"workspaceId"| Workspace
  Notification -->|"workspaceId, userId"| WorkspaceMember
  AuditEvent["AuditEvent"]
  AuditEvent -->|"workspaceId"| Workspace
  AuditEvent -->|"actorUserId"| User
  AuditEvent -->|"workspaceId, actorUserId"| WorkspaceMember
  OutboxEvent["OutboxEvent"]
  OutboxEvent -->|"notificationId"| Notification
  ErasureRequest["ErasureRequest"]
  ErasureRequest -->|"userId"| User
  LegalHold["LegalHold"]
  LegalHold -->|"subjectUserId"| User
  LegalHold -->|"createdByUserId"| User
  TaskAssistanceRequest["TaskAssistanceRequest"]
  TaskAssistanceRequest -->|"taskId, workspaceId"| Task
  TaskAssistanceRequest -->|"requestedByUserId"| User
  TaskAssistanceRequest -->|"helperUserId"| User
  TaskAssistanceRequest -->|"reviewedByUserId"| User
  TaskAssistanceRequest -->|"workspaceId, requestedByUserId"| WorkspaceMember
  TaskAssistanceRequest -->|"workspaceId, helperUserId"| WorkspaceMember
  TaskAssistanceRequest -->|"workspaceId, reviewedByUserId"| WorkspaceMember
  ManagementStaff["ManagementStaff"]
  ManagementCredential["ManagementCredential"]
  ManagementCredential -->|"staffId"| ManagementStaff
  ManagementSession["ManagementSession"]
  ManagementSession -->|"staffId"| ManagementStaff
  ManagementMfaFactor["ManagementMfaFactor"]
  ManagementMfaFactor -->|"staffId"| ManagementStaff
  ManagementInvitation["ManagementInvitation"]
  ManagementInvitation -->|"createdByStaffId"| ManagementStaff
  ManagementInvitation -->|"acceptedByStaffId"| ManagementStaff
  ManagementAuditEvent["ManagementAuditEvent"]
  ManagementAuditEvent -->|"actorStaffId"| ManagementStaff
  WorkspaceChatRoom["WorkspaceChatRoom"]
  WorkspaceChatRoom -->|"workspaceId"| Workspace
  DirectConversation["DirectConversation"]
  DirectConversation -->|"consentRequestId"| DirectMessageRequest
  DirectConversationParticipant["DirectConversationParticipant"]
  DirectConversationParticipant -->|"conversationId"| DirectConversation
  DirectConversationParticipant -->|"userId"| User
  DirectMessageRequest["DirectMessageRequest"]
  DirectMessageRequest -->|"contextWorkspaceId"| Workspace
  DirectMessageRequest -->|"senderId"| User
  DirectMessageRequest -->|"recipientId"| User
  UserBlock["UserBlock"]
  UserBlock -->|"blockerId"| User
  UserBlock -->|"blockedId"| User
  ChatMessage["ChatMessage"]
  ChatMessage -->|"epochId, roomId"| ChatPolicyEpoch
  ChatMessage -->|"roomId, workspaceId"| WorkspaceChatRoom
  ChatMessage -->|"conversationId"| DirectConversation
  ChatMessage -->|"senderId"| User
  ChatMessage -->|"replyToMessageId"| ChatMessage
  ChatMessage -->|"workspaceId, senderId"| WorkspaceMember
  ChatMessage -->|"conversationId, senderId"| DirectConversationParticipant
  ChatMessage -->|"replyToMessageId, roomId"| ChatMessage
  ChatMessage -->|"replyToMessageId, conversationId"| ChatMessage
  ChatReaction["ChatReaction"]
  ChatReaction -->|"messageId"| ChatMessage
  ChatReaction -->|"userId"| User
  ChatReadCursor["ChatReadCursor"]
  ChatReadCursor -->|"userId"| User
  ChatReadCursor -->|"workspaceId, userId"| WorkspaceMember
  ChatReadCursor -->|"conversationId, userId"| DirectConversationParticipant
  ChatReadCursor -->|"roomId, workspaceId"| WorkspaceChatRoom
  ChatReadCursor -->|"conversationId"| DirectConversation
  ChatReadCursor -->|"lastReadMessageId, roomId"| ChatMessage
  ChatReadCursor -->|"lastReadMessageId, conversationId"| ChatMessage
  ChatReadCursor -->|"lastReadMessageId"| ChatMessage
  ChatAttachment["ChatAttachment"]
  ChatAttachment -->|"fileId"| StoredFile
  ChatAttachment -->|"messageId"| ChatMessage
  ChatAttachment -->|"uploadedById"| User
  ChatAttachment -->|"workspaceId, uploadedById"| WorkspaceMember
  ChatAttachment -->|"conversationId, uploadedById"| DirectConversationParticipant
  ChatAttachment -->|"roomId, workspaceId"| WorkspaceChatRoom
  ChatAttachment -->|"conversationId"| DirectConversation
  ChatAttachment -->|"messageId, roomId"| ChatMessage
  ChatAttachment -->|"messageId, conversationId"| ChatMessage
  ChatMessageReport["ChatMessageReport"]
  ChatMessageReport -->|"messageId"| ChatMessage
  ChatMessageReport -->|"reporterId"| User
  AuthRateLimit["AuthRateLimit"]
  ManagementAuthToken["ManagementAuthToken"]
  ManagementAuthToken -->|"staffId"| ManagementStaff
  ManagementRecoveryCode["ManagementRecoveryCode"]
  ManagementRecoveryCode -->|"staffId"| ManagementStaff
  ChatPolicyEpoch["ChatPolicyEpoch"]
  ChatPolicyEpoch -->|"roomId"| WorkspaceChatRoom
  ChatMembershipPeriod["ChatMembershipPeriod"]
  ChatMembershipPeriod -->|"membershipId"| WorkspaceMember
  ChatMessageRevision["ChatMessageRevision"]
  ChatMessageRevision -->|"messageId"| ChatMessage
  ChatRateEvent["ChatRateEvent"]
  ChatRateEvent -->|"userId"| User
  ChatSocketLease["ChatSocketLease"]
  ChatSocketLease -->|"userId"| User
  ChatSocketReceipt["ChatSocketReceipt"]
  ChatSocketReceipt -->|"leaseId"| ChatSocketLease
  ChatSocketReceipt -->|"eventId"| OutboxEvent
  ChatInvitationDisclosure["ChatInvitationDisclosure"]
  ChatInvitationDisclosure -->|"invitationId"| WorkspaceInvitation
  ChatInvitationDisclosure -->|"userId"| User
  FileQuota["FileQuota"]
  FileQuota -->|"userId"| User
  StoredFile["StoredFile"]
  StoredFile -->|"conversationId, ownerUserId"| DirectConversationParticipant
  StoredFile -->|"workspaceId, ownerUserId"| WorkspaceMember
  StoredFile -->|"ownerUserId"| User
  StoredFile -->|"roomId, workspaceId"| WorkspaceChatRoom
  StoredFile -->|"conversationId"| DirectConversation
  StoredFile -->|"taskId, workspaceId"| Task
  FileScanJob["FileScanJob"]
  FileScanJob -->|"fileId"| StoredFile
  TaskCommentRevision["TaskCommentRevision"]
  TaskCommentRevision -->|"commentId"| TaskComment
  TaskCommentRevision -->|"editedByUserId"| User
  TaskCommentReport["TaskCommentReport"]
  TaskCommentReport -->|"commentId, workspaceId"| TaskComment
  TaskCommentReport -->|"reporterUserId"| User
  ModerationCase["ModerationCase"]
  ModerationCase -->|"messageReportId"| ChatMessageReport
  ModerationCase -->|"commentReportId"| TaskCommentReport
  ModerationCase -->|"reporterUserId"| User
  ModerationCase -->|"subjectUserId"| User
  ModerationCase -->|"workspaceId"| Workspace
  ModerationDecision["ModerationDecision"]
  ModerationDecision -->|"caseId"| ModerationCase
  ModerationDecision -->|"actorStaffId"| ManagementStaff
  ModerationDecision -->|"actorUserId"| User
  ModerationDecision -->|"originalDecisionId"| ModerationDecision
  ModerationAppeal["ModerationAppeal"]
  ModerationAppeal -->|"assignedReviewerStaffId"| ManagementStaff
  ModerationAppeal -->|"caseId"| ModerationCase
  ModerationAppeal -->|"originalDecisionId"| ModerationDecision
  ModerationAppeal -->|"appellantUserId"| User
  ModerationAppeal -->|"reviewerStaffId"| ManagementStaff
  ModerationAppeal -->|"resolutionDecisionId"| ModerationDecision
  PrivacyReviewRequest["PrivacyReviewRequest"]
  PrivacyReviewRequest -->|"subjectUserId"| User
  PrivacyReviewRequest -->|"creationAuditId"| AuditEvent
```
