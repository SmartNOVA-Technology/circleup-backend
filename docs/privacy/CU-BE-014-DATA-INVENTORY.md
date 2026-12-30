# CU-BE-014 — Complete data inventory

Version: policy reconciliation v0.2, 2026-10-28 (initial discovery 2026-10-26). **Current-runtime inventory: no field/model changes. B-01–B-10 product direction is approved; physical disposition and retention settings are not approved by implication.** Coverage: all 55 models from [the implemented schema](../../prisma/schema.prisma), not the historical reference draft. See [decisions](CU-BE-014-DECISION-REGISTER.md) and [retention categories](CU-BE-014-RETENTION-MATRIX.md).

> **2026-10-28 approval boundary:** B-01–B-10 product direction and the shared dissolution constraints are approved. Exact technical/security/legal subdecisions remain pending, as numbered Q-01–Q-14 in the [revised register](CU-BE-014-DECISION-REGISTER.md). Current fields/guards below describe the unchanged twelve-migration runtime, not newly implemented permissions. See the [bounded 014A specification and dissolution design](CU-BE-014A-IMPLEMENTATION-SPEC.md). No implementation is authorized by this reconciliation.

## Reading this inventory

Every scalar/enum/array/JSON field is enumerated below, including indirect identifiers and activity metadata. All are treated as potentially linkable personal data when attached to a subject/context; even UUIDs, hashes, counters and status/timestamps are not automatically anonymous. Explicit content-risk fields are called out. Secret-derived authentication material is excluded from export; object locators/content fingerprints are confidential, not harmless public identifiers.

Every model is stored in PostgreSQL `public.<Model>` and can appear in WAL, replicas and database backups. External bytes/copies are noted separately; actual vendors/replicas/log sinks are not certified by a schema inventory. All listed FK actions are actual Prisma declarations; SQL-only guards add stronger restrictions. Incoming edges show why a parent cannot be blindly deleted. Polymorphic/JSON/string references are **additional** dependencies without automatic FK discovery. No general approved retain-until field/schedule exists; listed metadata records validity or activity, not an automatic disposal deadline. Per-model approval questions inherit the linked R category and listed decision IDs.

A model appearing in this inventory does not authorize an export of its entire row or all linked records. Apply field minimization, third-party redaction, source access and legal review. Shared conversation/workspace ownership never means exclusive personal ownership.

## 01. User

- **Fields / personal linkage:** `id: String`, `emailNormalized: String`, `passwordHash: String`, `status: UserStatus`, `emailVerifiedAt: DateTime?`, `passwordChangedAt: DateTime?`, `lastLoginAt: DateTime?`, `createdAt: DateTime`, `updatedAt: DateTime`, `deletedAt: DateTime?`.
- **Confidential/content risk:** emailNormalized; status, verification/login times and stable identity links. **Security material:** `passwordHash`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Customer self-service only; display fields through explicit authorized projections. Staff identity is never inferred from email. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** None declared; HMAC/polymorphic/string references can still identify a subject.
- **Incoming preservation dependencies:** `Profile(userId)`, `Session(userId)`, `AuthToken(userId)`, `Workspace(createdById)`, `Workspace(ownerUserId)`, `WorkspaceMember(userId)`, `WorkspaceInvitation(issuedByUserId)`, `WorkspaceInvitation(acceptedByUserId)`, `OwnershipTransfer(fromUserId)`, `OwnershipTransfer(toUserId)`, `Plan(createdById)`, `Plan(archivedById)`, `Plan(deletedById)`, `Task(createdById)`, `Task(assigneeUserId)`, `Task(deletedById)`, `TaskCollaborator(userId)`, `TaskCollaborator(addedByUserId)`, `CollaboratorSuggestion(suggestedUserId)`, `CollaboratorSuggestion(suggestedByUserId)`, `CollaboratorSuggestion(resolvedByUserId)`, `TaskComment(authorUserId)`, `TaskComment(deletedById)`, `TaskAttachment(uploadedByUserId)`, `NotificationPreference(userId)`, `Notification(userId)`, `AuditEvent(actorUserId)`, `ErasureRequest(userId)`, `LegalHold(subjectUserId)`, `LegalHold(createdByUserId)`, `TaskAssistanceRequest(requestedByUserId)`, `TaskAssistanceRequest(helperUserId)`, `TaskAssistanceRequest(reviewedByUserId)`, `DirectConversationParticipant(userId)`, `DirectMessageRequest(senderId)`, `DirectMessageRequest(recipientId)`, `UserBlock(blockerId)`, `UserBlock(blockedId)`, `ChatMessage(senderId)`, `ChatReaction(userId)`, `ChatReadCursor(userId)`, `ChatAttachment(uploadedById)`, `ChatMessageReport(reporterId)`, `ChatRateEvent(userId)`, `ChatSocketLease(userId)`, `ChatInvitationDisclosure(userId)`, `FileQuota(userId)`, `StoredFile(ownerUserId)`, `TaskCommentRevision(editedByUserId)`, `TaskCommentReport(reporterUserId)`, `ModerationCase(reporterUserId)`, `ModerationCase(subjectUserId)`, `ModerationDecision(actorUserId)`, `ModerationAppeal(appellantUserId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** deletedAt/status exist, but no account closure/erasure service. Unique non-null email and extensive Restrict references prevent blind deletion or NULL replacement.
- **Existing retention-related metadata:** `deletedAt`. These are not a signed retention policy. **Open decisions:** R01; Account/profile purpose and closure disposition; B-01, B-02, C-01, C-02, D-01.

## 02. Profile

- **Fields / personal linkage:** `id: String`, `userId: String`, `displayName: String`, `givenName: String?`, `familyName: String?`, `avatarObjectKey: String?`, `locale: String?`, `timeZone: String?`, `createdAt: DateTime`, `updatedAt: DateTime`, `deletedAt: DateTime?`.
- **Confidential/content risk:** displayName, givenName, familyName, locale, timeZone, avatarObjectKey. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** `avatarObjectKey`.
- **Ownership/access:** Customer self-service only; display fields through explicit authorized projections. Staff identity is never inferred from email. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule). Avatar object storage/legacy references require a distinct inventory; no StoredFile FK.
- **Current lifecycle / preservation:** deletedAt masks some display projections; avatar bytes lack a StoredFile FK and need separate inventory. Soft masking is not byte deletion.
- **Existing retention-related metadata:** `deletedAt`. These are not a signed retention policy. **Open decisions:** R01; Account/profile purpose and closure disposition; B-01, B-02, C-01, C-02, D-01.

## 03. Session

- **Fields / personal linkage:** `id: String`, `userId: String`, `refreshTokenHash: String`, `tokenFamilyId: String`, `deviceLabel: String?`, `expiresAt: DateTime`, `revokedAt: DateTime?`, `rotatedAt: DateTime?`, `lastUsedAt: DateTime?`, `createdAt: DateTime`.
- **Confidential/content risk:** deviceLabel and token-family/session usage history. **Security material:** `refreshTokenHash`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Customer authentication internals; safe own session projections only. Never export credential hashes or raw security material. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** revokedAt/rotatedAt retain one-way evidence; session guard forbids rewriting hashes/bindings. Expiry is validity only.
- **Existing retention-related metadata:** `expiresAt`, `revokedAt`. These are not a signed retention policy. **Open decisions:** R03; Revocation is not deletion; replay/security evidence period and fraud purpose; C-02, D-02.

## 04. AuthToken

- **Fields / personal linkage:** `id: String`, `userId: String`, `purpose: TokenPurpose`, `tokenHash: String`, `expiresAt: DateTime`, `consumedAt: DateTime?`, `revokedAt: DateTime?`, `createdAt: DateTime`.
- **Confidential/content risk:** purpose and identity/action timing. **Security material:** `tokenHash`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Customer authentication internals; safe own session projections only. Never export credential hashes or raw security material. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** consumed/revoked evidence and binding are immutable. No general disposal worker.
- **Existing retention-related metadata:** `expiresAt`, `consumedAt`, `revokedAt`. These are not a signed retention policy. **Open decisions:** R02; Revocation is not deletion; replay/security evidence period and fraud purpose; C-02, D-02.

## 05. Workspace

- **Fields / personal linkage:** `id: String`, `kind: WorkspaceKind`, `status: WorkspaceStatus`, `name: String`, `description: String?`, `createdById: String`, `ownerUserId: String`, `version: Int`, `archivedAt: DateTime?`, `deletedAt: DateTime?`, `createdAt: DateTime`, `updatedAt: DateTime`.
- **Confidential/content risk:** name, description, owner/creator associations. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members; invitation/ownership administration has narrower OWNER/ADMIN/recipient scopes. No staff browsing grant. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(createdById)` → `User(id)` (Restrict); `(ownerUserId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** `WorkspaceMember(workspaceId)`, `WorkspaceInvitation(workspaceId)`, `OwnershipTransfer(workspaceId)`, `Plan(workspaceId)`, `Notification(workspaceId)`, `AuditEvent(workspaceId)`, `WorkspaceChatRoom(workspaceId)`, `DirectMessageRequest(contextWorkspaceId)`, `ModerationCase(workspaceId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** ACTIVE/ARCHIVED/DELETED; children retained. PERSONAL is non-transferable and ordinary lifecycle operations are refused; active owner invariant must survive.
- **Existing retention-related metadata:** `deletedAt`. These are not a signed retention policy. **Open decisions:** R04; Owner/consent and retained membership identity; B-03, D-03, C-02.

## 06. WorkspaceMember

- **Fields / personal linkage:** `id: String`, `workspaceId: String`, `userId: String`, `role: WorkspaceRole`, `status: MembershipStatus`, `joinedAt: DateTime`, `removedAt: DateTime?`, `createdAt: DateTime`, `updatedAt: DateTime`.
- **Confidential/content risk:** membership/role/admission/removal history. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members; invitation/ownership administration has narrower OWNER/ADMIN/recipient scopes. No staff browsing grant. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(workspaceId)` → `Workspace(id)` (Restrict); `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** `WorkspaceInvitation(workspaceId, issuedByUserId)`, `OwnershipTransfer(workspaceId, fromUserId)`, `OwnershipTransfer(workspaceId, toUserId)`, `Plan(workspaceId, createdById)`, `Plan(workspaceId, archivedById)`, `Plan(workspaceId, deletedById)`, `Task(workspaceId, createdById)`, `Task(workspaceId, assigneeUserId)`, `Task(workspaceId, deletedById)`, `TaskCollaborator(workspaceId, userId)`, `TaskCollaborator(workspaceId, addedByUserId)`, `CollaboratorSuggestion(workspaceId, suggestedUserId)`, `CollaboratorSuggestion(workspaceId, suggestedByUserId)`, `CollaboratorSuggestion(workspaceId, resolvedByUserId)`, `TaskComment(workspaceId, authorUserId)`, `TaskComment(workspaceId, deletedById)`, `TaskAttachment(workspaceId, uploadedByUserId)`, `Notification(workspaceId, userId)`, `AuditEvent(workspaceId, actorUserId)`, `TaskAssistanceRequest(workspaceId, requestedByUserId)`, `TaskAssistanceRequest(workspaceId, helperUserId)`, `TaskAssistanceRequest(workspaceId, reviewedByUserId)`, `ChatMessage(workspaceId, senderId)`, `ChatReadCursor(workspaceId, userId)`, `ChatAttachment(workspaceId, uploadedById)`, `ChatMembershipPeriod(membershipId)`, `StoredFile(workspaceId, ownerUserId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** REMOVED preserves identity and cross-model membership FKs; active admission immutable. Never delete membership to simulate closure.
- **Existing retention-related metadata:** `removedAt`. These are not a signed retention policy. **Open decisions:** R04; Owner/consent and retained membership identity; B-03, D-03, C-02.

## 07. WorkspaceInvitation

- **Fields / personal linkage:** `id: String`, `workspaceId: String`, `inviteeEmailNormalized: String`, `tokenHash: String`, `issuedByUserId: String`, `acceptedByUserId: String?`, `expiresAt: DateTime`, `consumedAt: DateTime?`, `revokedAt: DateTime?`, `createdAt: DateTime`.
- **Confidential/content risk:** inviteeEmailNormalized, issuer/acceptor and disclosure evidence. **Security material:** `tokenHash`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members; invitation/ownership administration has narrower OWNER/ADMIN/recipient scopes. No staff browsing grant. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(workspaceId)` → `Workspace(id)` (Restrict); `(issuedByUserId)` → `User(id)` (Restrict); `(acceptedByUserId)` → `User(id)` (Restrict); `(workspaceId, issuedByUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict).
- **Incoming preservation dependencies:** `ChatInvitationDisclosure(invitationId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** single-use email-bound; consumed/revoked rows immutable. No rewrite of historic email on account email changes.
- **Existing retention-related metadata:** `expiresAt`, `consumedAt`, `revokedAt`. These are not a signed retention policy. **Open decisions:** R04; Owner/consent and retained membership identity; B-03, D-03, C-02.

## 08. OwnershipTransfer

- **Fields / personal linkage:** `id: String`, `workspaceId: String`, `fromUserId: String`, `toUserId: String`, `status: TransferStatus`, `initiatedAt: DateTime`, `acceptedAt: DateTime?`, `expiresAt: DateTime`.
- **Confidential/content risk:** fromUserId, toUserId, acceptance history. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members; invitation/ownership administration has narrower OWNER/ADMIN/recipient scopes. No staff browsing grant. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(workspaceId)` → `Workspace(id)` (Restrict); `(fromUserId)` → `User(id)` (Restrict); `(toUserId)` → `User(id)` (Restrict); `(workspaceId, fromUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(workspaceId, toUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** recipient consent and eligible source/recipient required; terminal evidence immutable. Cannot deactivate owner first then assume acceptance works.
- **Existing retention-related metadata:** `expiresAt`. These are not a signed retention policy. **Open decisions:** R04; Owner/consent and retained membership identity; B-03, D-03, C-02.

## 09. Plan

- **Fields / personal linkage:** `id: String`, `workspaceId: String`, `createdById: String`, `title: String`, `description: String?`, `dueAt: DateTime?`, `archivedAt: DateTime?`, `archivedById: String?`, `deletedAt: DateTime?`, `deletedById: String?`, `version: Int`, `createdAt: DateTime`, `updatedAt: DateTime`.
- **Confidential/content risk:** title, description, dueAt and actor history. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members for reads; creator/assignee/collaborator and OWNER/ADMIN writes retain their existing distinct permissions. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(workspaceId)` → `Workspace(id)` (Restrict); `(createdById)` → `User(id)` (Restrict); `(archivedById)` → `User(id)` (Restrict); `(deletedById)` → `User(id)` (Restrict); `(workspaceId, createdById)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(workspaceId, archivedById)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(workspaceId, deletedById)` → `WorkspaceMember(workspaceId, userId)` (Restrict).
- **Incoming preservation dependencies:** `Task(planId, workspaceId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** archived/deletedAt retained, scope immutable. Archived parent makes task/child writes read-only.
- **Existing retention-related metadata:** `dueAt`, `deletedAt`. These are not a signed retention policy. **Open decisions:** R05; BR-MEMBER-001 creator/completion/assignment evidence; B-04, D-04, C-02.

## 10. Task

- **Fields / personal linkage:** `id: String`, `planId: String`, `createdById: String`, `assigneeUserId: String?`, `title: String`, `description: String?`, `dueAt: DateTime?`, `status: TaskStatus`, `everAssigned: Boolean?`, `completedAt: DateTime?`, `version: Int`, `deletedAt: DateTime?`, `deletedById: String?`, `createdAt: DateTime`, `updatedAt: DateTime`, `assignmentSource: TaskAssignmentSource?`, `workspaceId: String`.
- **Confidential/content risk:** title, description, assignmentSource/everAssigned and completedAt. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members for reads; creator/assignee/collaborator and OWNER/ADMIN writes retain their existing distinct permissions. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(planId, workspaceId)` → `Plan(id, workspaceId)` (Restrict); `(createdById)` → `User(id)` (Restrict); `(assigneeUserId)` → `User(id)` (Restrict); `(deletedById)` → `User(id)` (Restrict); `(workspaceId, createdById)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(workspaceId, assigneeUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(workspaceId, deletedById)` → `WorkspaceMember(workspaceId, userId)` (Restrict).
- **Incoming preservation dependencies:** `TaskCollaborator(taskId, workspaceId)`, `CollaboratorSuggestion(taskId, workspaceId)`, `TaskComment(taskId, workspaceId)`, `TaskAttachment(taskId, workspaceId)`, `TaskAssistanceRequest(taskId, workspaceId)`, `StoredFile(taskId, workspaceId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** soft delete only; creator/scope immutable; SQL owns completion time. COMPLETED may have unknown legacy NULL completion; never fabricate it.
- **Existing retention-related metadata:** `dueAt`, `completedAt`, `deletedAt`. These are not a signed retention policy. **Open decisions:** R05; BR-MEMBER-001 creator/completion/assignment evidence; B-04, D-04, C-02.

## 11. TaskCollaborator

- **Fields / personal linkage:** `taskId: String`, `userId: String`, `addedByUserId: String`, `createdAt: DateTime`, `removedAt: DateTime?`, `workspaceId: String`.
- **Confidential/content risk:** who added whom to which task. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members for reads; creator/assignee/collaborator and OWNER/ADMIN writes retain their existing distinct permissions. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(taskId, workspaceId)` → `Task(id, workspaceId)` (Restrict); `(userId)` → `User(id)` (Restrict); `(addedByUserId)` → `User(id)` (Restrict); `(workspaceId, userId)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(workspaceId, addedByUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** removedAt deactivates relationships; frozen-context historical rows cannot be blindly rewritten.
- **Existing retention-related metadata:** `removedAt`. These are not a signed retention policy. **Open decisions:** R05; BR-MEMBER-001 creator/completion/assignment evidence; B-04, D-04, C-02.

## 12. CollaboratorSuggestion

- **Fields / personal linkage:** `id: String`, `taskId: String`, `suggestedUserId: String`, `suggestedByUserId: String`, `status: SuggestionStatus`, `createdAt: DateTime`, `resolvedAt: DateTime?`, `resolvedByUserId: String?`, `workspaceId: String`.
- **Confidential/content risk:** suggested actor/target and resolution links. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members for reads; creator/assignee/collaborator and OWNER/ADMIN writes retain their existing distinct permissions. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(taskId, workspaceId)` → `Task(id, workspaceId)` (Restrict); `(suggestedUserId)` → `User(id)` (Restrict); `(suggestedByUserId)` → `User(id)` (Restrict); `(resolvedByUserId)` → `User(id)` (Restrict); `(workspaceId, suggestedUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(workspaceId, suggestedByUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(workspaceId, resolvedByUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** terminal status preserves suggestion history; no approved erasure path.
- **Existing retention-related metadata:** `resolvedAt`. These are not a signed retention policy. **Open decisions:** R05; BR-MEMBER-001 creator/completion/assignment evidence; B-04, D-04, C-02.

## 13. TaskComment

- **Fields / personal linkage:** `version: Int`, `editedAt: DateTime?`, `moderatedAt: DateTime?`, `initialFileIds: String[]`, `clientCommentId: String?`, `id: String`, `taskId: String`, `authorUserId: String`, `body: String`, `createdAt: DateTime`, `updatedAt: DateTime`, `deletedAt: DateTime?`, `deletedById: String?`, `workspaceId: String`.
- **Confidential/content risk:** body, author/deleter, attachment receipts and clientCommentId. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Shared history evaluator or task-discussion permissions; DM participant/consent/block/account checks. Staff evidence only through existing approved case scope. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(taskId, workspaceId)` → `Task(id, workspaceId)` (Restrict); `(authorUserId)` → `User(id)` (Restrict); `(deletedById)` → `User(id)` (Restrict); `(workspaceId, authorUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(workspaceId, deletedById)` → `WorkspaceMember(workspaceId, userId)` (Restrict).
- **Incoming preservation dependencies:** `TaskAttachment(commentId, taskId, workspaceId)`, `TaskCommentRevision(commentId)`, `TaskCommentReport(commentId, workspaceId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** author soft deletion retains text; moderation separate. Immutable identity/creation time, 15-minute edits and revisions. Migration twelve floors native transaction default.
- **Existing retention-related metadata:** `deletedAt`. These are not a signed retention policy. **Open decisions:** R06; Content/revision/third-party PII and surviving participant rights; B-05, D-04, C-02.

## 14. TaskAttachment

- **Fields / personal linkage:** `commentId: String?`, `fileId: String?`, `id: String`, `taskId: String`, `uploadedByUserId: String`, `objectKey: String`, `originalFilename: String?`, `mimeType: String`, `sizeBytes: BigInt`, `scanStatus: ScanStatus`, `createdAt: DateTime`, `deletedAt: DateTime?`, `workspaceId: String`.
- **Confidential/content risk:** originalFilename, objectKey, uploader and content metadata. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** `objectKey`.
- **Ownership/access:** Live owner/context/session, history/task rights and CLEAN/READY proof; no public URLs or role-based DM override. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(commentId, taskId, workspaceId)` → `TaskComment(id, taskId, workspaceId)` (Restrict); `(fileId)` → `StoredFile(id)` (Restrict); `(taskId, workspaceId)` → `Task(id, workspaceId)` (Restrict); `(uploadedByUserId)` → `User(id)` (Restrict); `(workspaceId, uploadedByUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule). Private S3-compatible object bytes/versions plus scanner/scratch/provider copies; legacy keys may not map to a managed version.
- **Current lifecycle / preservation:** soft deletedAt; nullable legacy fileId may have no trusted storage/scan provenance. Managed binding deletion is blocked.
- **Existing retention-related metadata:** `deletedAt`. These are not a signed retention policy. **Open decisions:** R07; Provider/version inventory, physical purge guard and quota policy; B-06, D-05, E-02.

## 15. NotificationPreference

- **Fields / personal linkage:** `userId: String`, `inAppActivity: Boolean`, `emailActivity: Boolean`, `emailReminders: Boolean`, `pushReminders: Boolean`, `updatedAt: DateTime`.
- **Confidential/content risk:** delivery and reminder preferences. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Own eligible inbox/preferences; delivery internals; existing SUPER_ADMIN operations remain purpose/MFA/audit restricted. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** preferences are not generic consent to retain unrelated content; no physical cleanup policy.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R09; Immutable payload/circular FK cleanup and accepted external copies; D-06, C-02, E-03.

## 16. Notification

- **Fields / personal linkage:** `id: String`, `userId: String`, `workspaceId: String?`, `kind: String`, `safePayload: Json`, `readAt: DateTime?`, `deliveredAt: DateTime?`, `createdAt: DateTime`, `eventId: String?`, `inAppState: String`, `emailState: String`, `retiredAt: DateTime?`.
- **Confidential/content risk:** safePayload references, recipient/workspace and read/delivery times. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Own eligible inbox/preferences; delivery internals; existing SUPER_ADMIN operations remain purpose/MFA/audit restricted. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(eventId)` → `OutboxEvent(id)` (Restrict); `(userId)` → `User(id)` (Restrict); `(workspaceId)` → `Workspace(id)` (Restrict); `(workspaceId, userId)` → `WorkspaceMember(workspaceId, userId)` (Restrict).
- **Incoming preservation dependencies:** `OutboxEvent(notificationId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** retiredAt hides; active subject hold blocks current retirement. Binding/content immutable; eventId and delivery outbox form a Restrict cycle.
- **Existing retention-related metadata:** `retiredAt`. These are not a signed retention policy. **Open decisions:** R09; Immutable payload/circular FK cleanup and accepted external copies; D-06, C-02, E-03.

## 17. AuditEvent

- **Fields / personal linkage:** `id: String`, `workspaceId: String?`, `actorUserId: String?`, `entityType: String`, `entityId: String`, `action: String`, `fromStatus: String?`, `toStatus: String?`, `metadata: Json`, `occurredAt: DateTime`.
- **Confidential/content risk:** metadata, actor/workspace/entityId, fromStatus/toStatus. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Purpose-bound audit/security access; no general customer/staff bulk-content export. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(workspaceId)` → `Workspace(id)` (Restrict); `(actorUserId)` → `User(id)` (Restrict); `(workspaceId, actorUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** append-only UPDATE/DELETE rejected. Polymorphic entity references require application scoping; minimal does not mean anonymous.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R10; Append-only history, identifying references and approved restricted preservation; D-04, C-02, C-04.

## 18. OutboxEvent

- **Fields / personal linkage:** `id: String`, `kind: String`, `safePayload: Json`, `attempts: Int`, `createdAt: DateTime`, `processedAt: DateTime?`, `status: String`, `availableAt: DateTime`, `leaseToken: String?`, `leaseUntil: DateTime?`, `lastErrorCode: String?`, `dedupeKey: String?`, `channel: String?`, `notificationId: String?`, `replayCount: Int`.
- **Confidential/content risk:** safePayload, dedupeKey, notificationId and delivery/error history. **Security material:** `leaseToken`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Internal durable dispatcher; existing SUPER_ADMIN delivery diagnostics/replay with dedicated permission, purpose, MFA and audit. Customers may read only separately authorized inbox projections, not outbox rows.
- **Outbound FKs:** `(notificationId)` → `Notification(id)` (Restrict).
- **Incoming preservation dependencies:** `Notification(eventId)`, `ChatSocketReceipt(eventId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** payload/delivery binding immutable. Durable leases/retries/replay and circular Notification FKs need controlled disposal design; accepted mail cannot be recalled.
- **Existing retention-related metadata:** `processedAt`, `availableAt`, `leaseUntil`. These are not a signed retention policy. **Open decisions:** R09; Immutable payload/circular FK cleanup and accepted external copies; D-06, C-02, E-03.

## 19. ErasureRequest

- **Fields / personal linkage:** `id: String`, `userId: String`, `status: ErasureStatus`, `requestedAt: DateTime`, `dueAt: DateTime?`, `processedAt: DateTime?`, `noteCode: String?`.
- **Confidential/content risk:** userId, noteCode and request/deadline/process metadata. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** No general privacy API currently implemented; schema FK is not authorization. The existing notification-retirement hold check is narrow. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** REQUESTED/BLOCKED/PROCESSING/COMPLETED/REJECTED are existing schema values, not proof of an implemented workflow or completion verification.
- **Existing retention-related metadata:** `dueAt`, `processedAt`. These are not a signed retention policy. **Open decisions:** R12; Typed staff-authorized hold scope, authority and durable verified erasure; D-01, D-07, C-03.

## 20. LegalHold

- **Fields / personal linkage:** `id: String`, `subjectUserId: String`, `createdByUserId: String`, `authorityRef: String`, `scope: String`, `status: HoldStatus`, `reviewAt: DateTime`, `createdAt: DateTime`, `releasedAt: DateTime?`.
- **Confidential/content risk:** authorityRef, scope, subject and customer creator. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** No general privacy API currently implemented; schema FK is not authorization. The existing notification-retirement hold check is narrow. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(subjectUserId)` → `User(id)` (Restrict); `(createdByUserId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** ACTIVE/RELEASED, reviewAt/releasedAt; creator FK is User, not staff. No typed resource scope, custody/approval or platform-wide enforcement.
- **Existing retention-related metadata:** `reviewAt`, `releasedAt`. These are not a signed retention policy. **Open decisions:** R12; Typed staff-authorized hold scope, authority and durable verified erasure; D-01, D-07, C-03.

## 21. TaskAssistanceRequest

- **Fields / personal linkage:** `id: String`, `taskId: String`, `requestedByUserId: String`, `helperUserId: String`, `status: AssistanceRequestStatus`, `requestMessage: String?`, `reviewReason: String?`, `helperRespondedAt: DateTime?`, `reviewStartsAt: DateTime?`, `autoApproveAt: DateTime?`, `remindedAt: DateTime?`, `reviewedAt: DateTime?`, `reviewedByUserId: String?`, `resolvedAt: DateTime?`, `createdAt: DateTime`, `updatedAt: DateTime`, `version: Int`, `workspaceId: String`.
- **Confidential/content risk:** requestMessage, reviewReason, requester/helper/reviewer and consent timestamps. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members for reads; creator/assignee/collaborator and OWNER/ADMIN writes retain their existing distinct permissions. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(taskId, workspaceId)` → `Task(id, workspaceId)` (Restrict); `(requestedByUserId)` → `User(id)` (Restrict); `(helperUserId)` → `User(id)` (Restrict); `(reviewedByUserId)` → `User(id)` (Restrict); `(workspaceId, requestedByUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(workspaceId, helperUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(workspaceId, reviewedByUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** 24-hour decision and 20-hour reminder are workflow clocks, not retention; terminal rejection/decline/cancellation immutable.
- **Existing retention-related metadata:** `resolvedAt`. These are not a signed retention policy. **Open decisions:** R05; BR-MEMBER-001 creator/completion/assignment evidence; B-04, D-04, C-02.

## 22. ManagementStaff

- **Fields / personal linkage:** `id: String`, `emailNormalized: String`, `role: ManagementRole`, `status: ManagementStaffStatus`, `emailVerifiedAt: DateTime?`, `mfaEnrolledAt: DateTime?`, `mustChangePassword: Boolean`, `bootstrapAccount: Boolean`, `createdAt: DateTime`, `updatedAt: DateTime`, `disabledAt: DateTime?`.
- **Confidential/content risk:** emailNormalized, role, status, enrollment/disable history. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Independent ManagementStaff realm, supported staff permissions, current MFA and separate secrets. Customer closure cannot erase staff identities. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** None declared; HMAC/polymorphic/string references can still identify a subject.
- **Incoming preservation dependencies:** `ManagementCredential(staffId)`, `ManagementSession(staffId)`, `ManagementMfaFactor(staffId)`, `ManagementInvitation(createdByStaffId)`, `ManagementInvitation(acceptedByStaffId)`, `ManagementAuditEvent(actorStaffId)`, `ManagementAuthToken(staffId)`, `ManagementRecoveryCode(staffId)`, `ModerationDecision(actorStaffId)`, `ModerationAppeal(assignedReviewerStaffId)`, `ModerationAppeal(reviewerStaffId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** independent identity; disabledAt/status and revocation triggers. Bootstrap cannot be silently deleted/recreated by customer closure.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R13; Employee/controller records, purpose and independent security retention; C-01, C-02, B-10.

## 23. ManagementCredential

- **Fields / personal linkage:** `staffId: String`, `passwordHash: String`, `passwordChangedAt: DateTime?`, `failedLoginCount: Int`, `lockedUntil: DateTime?`, `updatedAt: DateTime`.
- **Confidential/content risk:** failedLoginCount, lockedUntil and password-change metadata. **Security material:** `passwordHash`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Independent staff authentication internals only; no generic staff row dump or customer export, including password hashes.
- **Outbound FKs:** `(staffId)` → `ManagementStaff(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** credential-binding/revocation interactions require protected security disposal, not customer export.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R13; Employee/controller records, purpose and independent security retention; C-01, C-02, B-10.

## 24. ManagementSession

- **Fields / personal linkage:** `rotatedAt: DateTime?`, `id: String`, `staffId: String`, `refreshTokenHash: String`, `tokenFamilyId: String`, `mfaVerifiedAt: DateTime`, `expiresAt: DateTime`, `revokedAt: DateTime?`, `createdAt: DateTime`.
- **Confidential/content risk:** staff session/family/MFA verification history. **Security material:** `refreshTokenHash`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Independent staff authentication internals and approved minimized own-session handling; never customer sessions or raw refresh hashes.
- **Outbound FKs:** `(staffId)` → `ManagementStaff(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** one-way rotation/revocation evidence; active staff/MFA gate. Expiry is not a retention TTL.
- **Existing retention-related metadata:** `expiresAt`, `revokedAt`. These are not a signed retention policy. **Open decisions:** R13; Employee/controller records, purpose and independent security retention; C-01, C-02, B-10.

## 25. ManagementMfaFactor

- **Fields / personal linkage:** `lastAcceptedStep: Int`, `enrollmentExpiresAt: DateTime?`, `id: String`, `staffId: String`, `type: ManagementMfaType`, `encryptedSecret: String?`, `publicKeyCredential: Json?`, `enabledAt: DateTime?`, `revokedAt: DateTime?`, `createdAt: DateTime`.
- **Confidential/content risk:** authenticator/publicKeyCredential metadata, replay step and enrollment history. **Security material:** `encryptedSecret`, `publicKeyCredential`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Independent staff MFA internals and narrowly allowed self enrollment/revocation projections; no raw secret/authenticator JSON export.
- **Outbound FKs:** `(staffId)` → `ManagementStaff(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** encryptedSecret and cryptographic enrollment material restricted. Current auth supports TOTP; do not assume arbitrary JSON is safe to export.
- **Existing retention-related metadata:** `enrollmentExpiresAt`, `revokedAt`. These are not a signed retention policy. **Open decisions:** R13; Employee/controller records, purpose and independent security retention; C-01, C-02, B-10.

## 26. ManagementInvitation

- **Fields / personal linkage:** `id: String`, `invitedEmail: String`, `assignedRole: ManagementRole`, `tokenHash: String`, `createdByStaffId: String`, `acceptedByStaffId: String?`, `expiresAt: DateTime`, `acceptedAt: DateTime?`, `revokedAt: DateTime?`, `createdAt: DateTime`.
- **Confidential/content risk:** invitedEmail, assignedRole, issuer/acceptor. **Security material:** `tokenHash`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Independent ManagementStaff realm, supported staff permissions, current MFA and separate secrets. Customer closure cannot erase staff identities. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(createdByStaffId)` → `ManagementStaff(id)` (Restrict); `(acceptedByStaffId)` → `ManagementStaff(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** email-bound terminal invitations immutable; inviter remains independently identified.
- **Existing retention-related metadata:** `expiresAt`, `revokedAt`. These are not a signed retention policy. **Open decisions:** R13; Employee/controller records, purpose and independent security retention; C-01, C-02, B-10.

## 27. ManagementAuditEvent

- **Fields / personal linkage:** `id: String`, `actorStaffId: String?`, `action: String`, `targetType: String`, `targetId: String?`, `purposeCode: String?`, `outcome: String`, `safeMetadata: Json`, `occurredAt: DateTime`.
- **Confidential/content risk:** safeMetadata, targetId, purposeCode, actor and outcome. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Immutable independently scoped management audit; authorized purpose-bound investigation only, with no automatic entire-stream grant from staff role.
- **Outbound FKs:** `(actorStaffId)` → `ManagementStaff(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** append-only; self-contained target references are polymorphic. Not a lawful-basis or retention exception by themselves.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R13; Employee/controller records, purpose and independent security retention; C-01, C-02, B-10.

## 28. WorkspaceChatRoom

- **Fields / personal linkage:** `historyPolicy: ChatHistoryPolicy`, `policyVersion: Int`, `id: String`, `workspaceId: String`, `createdAt: DateTime`.
- **Confidential/content risk:** workspace association and policy settings. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members; invitation/ownership administration has narrower OWNER/ADMIN/recipient scopes. No staff browsing grant. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(workspaceId)` → `Workspace(id)` (Restrict).
- **Incoming preservation dependencies:** `ChatMessage(roomId, workspaceId)`, `ChatReadCursor(roomId, workspaceId)`, `ChatAttachment(roomId, workspaceId)`, `ChatPolicyEpoch(roomId)`, `StoredFile(roomId, workspaceId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** one shared room; history rules are access controls, not deletion schedules.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R04; Owner/consent and retained membership identity; B-03, D-03, C-02.

## 29. DirectConversation

- **Fields / personal linkage:** `consentRequestId: String?`, `closedAt: DateTime?`, `id: String`, `pairKey: String`, `createdAt: DateTime`, `updatedAt: DateTime`.
- **Confidential/content risk:** pairKey embeds two stable user UUIDs; consent/closure links. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Shared history evaluator or task-discussion permissions; DM participant/consent/block/account checks. Staff evidence only through existing approved case scope. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(consentRequestId)` → `DirectMessageRequest(id)` (Restrict).
- **Incoming preservation dependencies:** `DirectConversationParticipant(conversationId)`, `ChatMessage(conversationId)`, `ChatReadCursor(conversationId)`, `ChatAttachment(conversationId)`, `StoredFile(conversationId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** exactly two canonical participants; pair/consent binding immutable. closedAt is interaction restriction, not erasure.
- **Existing retention-related metadata:** `closedAt`. These are not a signed retention policy. **Open decisions:** R06; Content/revision/third-party PII and surviving participant rights; B-05, D-04, C-02.

## 30. DirectConversationParticipant

- **Fields / personal linkage:** `id: String`, `conversationId: String`, `userId: String`, `joinedAt: DateTime`, `hiddenAt: DateTime?`.
- **Confidential/content risk:** userId, joinedAt and hiddenAt. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Shared history evaluator or task-discussion permissions; DM participant/consent/block/account checks. Staff evidence only through existing approved case scope. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(conversationId)` → `DirectConversation(id)` (Restrict); `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** `ChatMessage(conversationId, senderId)`, `ChatReadCursor(conversationId, userId)`, `ChatAttachment(conversationId, uploadedById)`, `StoredFile(conversationId, ownerUserId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** identity immutable; hiding is per-participant. Removing one row violates deferred two-participant integrity.
- **Existing retention-related metadata:** `hiddenAt`. These are not a signed retention policy. **Open decisions:** R06; Content/revision/third-party PII and surviving participant rights; B-05, D-04, C-02.

## 31. DirectMessageRequest

- **Fields / personal linkage:** `pairKey: String?`, `contextWorkspaceId: String?`, `id: String`, `senderId: String`, `recipientId: String`, `status: DirectMessageRequestStatus`, `createdAt: DateTime`, `resolvedAt: DateTime?`.
- **Confidential/content risk:** sender/recipient, pairKey and contextWorkspaceId. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Shared history evaluator or task-discussion permissions; DM participant/consent/block/account checks. Staff evidence only through existing approved case scope. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(contextWorkspaceId)` → `Workspace(id)` (Restrict); `(senderId)` → `User(id)` (Restrict); `(recipientId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** `DirectConversation(consentRequestId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** explicit consent; resolved consent immutable. No approved request-expiry/cooldown retention schedule.
- **Existing retention-related metadata:** `resolvedAt`. These are not a signed retention policy. **Open decisions:** R06; Content/revision/third-party PII and surviving participant rights; B-05, D-04, C-02.

## 32. UserBlock

- **Fields / personal linkage:** `id: String`, `blockerId: String`, `blockedId: String`, `createdAt: DateTime`.
- **Confidential/content risk:** blockerId/blockedId reveals private safety relationship. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Shared history evaluator or task-discussion permissions; DM participant/consent/block/account checks. Staff evidence only through existing approved case scope. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(blockerId)` → `User(id)` (Restrict); `(blockedId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** block identity immutable; unblocking does not reopen. Erasure must not accidentally revive contact or reveal who blocked whom.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R06; Content/revision/third-party PII and surviving participant rights; B-05, D-04, C-02.

## 33. ChatMessage

- **Fields / personal linkage:** `initialFileIds: String[]`, `version: Int`, `epochId: String?`, `id: String`, `roomId: String?`, `conversationId: String?`, `senderId: String`, `text: String?`, `replyToMessageId: String?`, `clientMessageId: String`, `status: ChatMessageStatus`, `createdAt: DateTime`, `updatedAt: DateTime`, `editedAt: DateTime?`, `deletedAt: DateTime?`, `workspaceId: String?`.
- **Confidential/content risk:** text, sender, reply/epoch/context IDs and initialFileIds. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Shared history evaluator or task-discussion permissions; DM participant/consent/block/account checks. Staff evidence only through existing approved case scope. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(epochId, roomId)` → `ChatPolicyEpoch(id, roomId)` (Restrict); `(roomId, workspaceId)` → `WorkspaceChatRoom(id, workspaceId)` (Restrict); `(conversationId)` → `DirectConversation(id)` (Restrict); `(senderId)` → `User(id)` (Restrict); `(replyToMessageId)` → `ChatMessage(id)` (Restrict); `(workspaceId, senderId)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(conversationId, senderId)` → `DirectConversationParticipant(conversationId, userId)` (Restrict); `(replyToMessageId, roomId)` → `ChatMessage(id, roomId)` (Restrict); `(replyToMessageId, conversationId)` → `ChatMessage(id, conversationId)` (Restrict).
- **Incoming preservation dependencies:** `ChatMessage(replyToMessageId)`, `ChatMessage(replyToMessageId, roomId)`, `ChatMessage(replyToMessageId, conversationId)`, `ChatReaction(messageId)`, `ChatReadCursor(lastReadMessageId, roomId)`, `ChatReadCursor(lastReadMessageId, conversationId)`, `ChatReadCursor(lastReadMessageId)`, `ChatAttachment(messageId)`, `ChatAttachment(messageId, roomId)`, `ChatAttachment(messageId, conversationId)`, `ChatMessageReport(messageId)`, `ChatMessageRevision(messageId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** soft tombstones retain text; author/context/time/epoch immutable. Attachment-only content guard and exact reply context must survive.
- **Existing retention-related metadata:** `deletedAt`. These are not a signed retention policy. **Open decisions:** R06; Content/revision/third-party PII and surviving participant rights; B-05, D-04, C-02.

## 34. ChatReaction

- **Fields / personal linkage:** `id: String`, `messageId: String`, `userId: String`, `emoji: String`, `createdAt: DateTime`.
- **Confidential/content risk:** userId, emoji, message association/time. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Shared history evaluator or task-discussion permissions; DM participant/consent/block/account checks. Staff evidence only through existing approved case scope. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(messageId)` → `ChatMessage(id)` (Restrict); `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** ordinary reaction removal exists; per-user/same-emoji uniqueness and context access remain. Purge scope must not delete others reactions.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R06; Content/revision/third-party PII and surviving participant rights; B-05, D-04, C-02.

## 35. ChatReadCursor

- **Fields / personal linkage:** `id: String`, `userId: String`, `roomId: String?`, `conversationId: String?`, `lastReadMessageId: String?`, `lastReadAt: DateTime?`, `workspaceId: String?`.
- **Confidential/content risk:** lastReadMessageId/At reveal reading behavior. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Shared history evaluator or task-discussion permissions; DM participant/consent/block/account checks. Staff evidence only through existing approved case scope. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(userId)` → `User(id)` (Restrict); `(workspaceId, userId)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(conversationId, userId)` → `DirectConversationParticipant(conversationId, userId)` (Restrict); `(roomId, workspaceId)` → `WorkspaceChatRoom(id, workspaceId)` (Restrict); `(conversationId)` → `DirectConversation(id)` (Restrict); `(lastReadMessageId, roomId)` → `ChatMessage(id, roomId)` (Restrict); `(lastReadMessageId, conversationId)` → `ChatMessage(id, conversationId)` (Restrict); `(lastReadMessageId)` → `ChatMessage(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** exclusive context and participant/member FKs; no invalid or invisible cursor advancement. Not a right to export someone else read behavior.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R06; Content/revision/third-party PII and surviving participant rights; B-05, D-04, C-02.

## 36. ChatAttachment

- **Fields / personal linkage:** `fileId: String?`, `id: String`, `messageId: String?`, `uploadedById: String`, `storageKey: String`, `originalName: String`, `claimedMime: String`, `verifiedMime: String?`, `byteSize: BigInt`, `status: ChatAttachmentStatus`, `createdAt: DateTime`, `scannedAt: DateTime?`, `deletedAt: DateTime?`, `workspaceId: String?`, `roomId: String?`, `conversationId: String?`.
- **Confidential/content risk:** originalName, storageKey, verified/claimed type, uploader. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** `storageKey`.
- **Ownership/access:** Live owner/context/session, history/task rights and CLEAN/READY proof; no public URLs or role-based DM override. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(fileId)` → `StoredFile(id)` (Restrict); `(messageId)` → `ChatMessage(id)` (Restrict); `(uploadedById)` → `User(id)` (Restrict); `(workspaceId, uploadedById)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(conversationId, uploadedById)` → `DirectConversationParticipant(conversationId, userId)` (Restrict); `(roomId, workspaceId)` → `WorkspaceChatRoom(id, workspaceId)` (Restrict); `(conversationId)` → `DirectConversation(id)` (Restrict); `(messageId, roomId)` → `ChatMessage(id, roomId)` (Restrict); `(messageId, conversationId)` → `ChatMessage(id, conversationId)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule). Private S3-compatible object bytes/versions plus scanner/scratch/provider copies; legacy keys may not map to a managed version.
- **Current lifecycle / preservation:** soft deletion; immutable binding/context. Legacy nullable fileId and unknown object versions require inventory rather than invented proof.
- **Existing retention-related metadata:** `deletedAt`. These are not a signed retention policy. **Open decisions:** R07; Provider/version inventory, physical purge guard and quota policy; B-06, D-05, E-02.

## 37. ChatMessageReport

- **Fields / personal linkage:** `reportedVersion: Int?`, `id: String`, `messageId: String`, `reporterId: String`, `reason: String`, `status: String`, `createdAt: DateTime`.
- **Confidential/content risk:** reason, reporterId and reportedVersion. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Involved customer metadata only; ADMIN/SUPER_ADMIN exact case/version evidence with MFA/purpose/audit, independent appeal review. OPS/CS no default evidence. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(messageId)` → `ChatMessage(id)` (Restrict); `(reporterId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** `ModerationCase(messageReportId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** legacy reportedVersion may be unknown. Reporter confidentiality and exact-version evidence; do not infer or backfill unknown history.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R08; Reporter confidentiality, evidence/appeal hold dependencies and inaccessible source contexts; B-05, D-08, C-03.

## 38. AuthRateLimit

- **Fields / personal linkage:** `bucketKey: String`, `hits: Int`, `expiresAt: DateTime`.
- **Confidential/content risk:** bucketKey is keyed HMAC derived from sensitive inputs, not raw email/IP. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Internal keyed-HMAC abuse limiter only; no direct subject lookup, staff disclosure or raw input export is inferred.
- **Outbound FKs:** None declared; HMAC/polymorphic/string references can still identify a subject.
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** expiresAt supports bounded request-time cleanup. No user FK: subject matching is not safely inferable from prefix/string search.
- **Existing retention-related metadata:** `expiresAt`. These are not a signed retention policy. **Open decisions:** R02; Revocation is not deletion; replay/security evidence period and fraud purpose; C-02, D-02.

## 39. ManagementAuthToken

- **Fields / personal linkage:** `id: String`, `staffId: String`, `purpose: ManagementAuthPurpose`, `tokenHash: String`, `expiresAt: DateTime`, `consumedAt: DateTime?`, `revokedAt: DateTime?`, `createdAt: DateTime`.
- **Confidential/content risk:** challenge/purpose, staff and expiry/revocation history. **Security material:** `tokenHash`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Independent staff authentication challenge internals only; no generic staff browsing or customer export.
- **Outbound FKs:** `(staffId)` → `ManagementStaff(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** immutable authentication challenge evidence; no customer audience or export.
- **Existing retention-related metadata:** `expiresAt`, `consumedAt`, `revokedAt`. These are not a signed retention policy. **Open decisions:** R13; Employee/controller records, purpose and independent security retention; C-01, C-02, B-10.

## 40. ManagementRecoveryCode

- **Fields / personal linkage:** `id: String`, `staffId: String`, `codeHash: String`, `usedAt: DateTime?`, `revokedAt: DateTime?`, `createdAt: DateTime`.
- **Confidential/content risk:** staffId and usage/revocation metadata. **Security material:** `codeHash`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Independent staff authentication/recovery internals; no stored hash export or customer access.
- **Outbound FKs:** `(staffId)` → `ManagementStaff(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** codeHash secret-derived security material; one-time use evidence retained, no ordinary export.
- **Existing retention-related metadata:** `revokedAt`. These are not a signed retention policy. **Open decisions:** R13; Employee/controller records, purpose and independent security retention; C-01, C-02, B-10.

## 41. ChatPolicyEpoch

- **Fields / personal linkage:** `id: String`, `roomId: String`, `version: Int`, `policy: ChatHistoryPolicy`, `effectiveAt: DateTime`.
- **Confidential/content risk:** room, policy and effectiveAt disclosure history. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members; invitation/ownership administration has narrower OWNER/ADMIN/recipient scopes. No staff browsing grant. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(roomId)` → `WorkspaceChatRoom(id)` (Restrict).
- **Incoming preservation dependencies:** `ChatMessage(epochId, roomId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** immutable epoch; policy widening cannot disclose restricted old messages. RECENT_30_DAYS is visibility, not a 30-day retention authorization.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R04; Owner/consent and retained membership identity; B-03, D-03, C-02.

## 42. ChatMembershipPeriod

- **Fields / personal linkage:** `id: String`, `membershipId: String`, `admittedAt: DateTime`, `endedAt: DateTime?`, `provenance: String`.
- **Confidential/content risk:** admittedAt/endedAt and provenance. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members; invitation/ownership administration has narrower OWNER/ADMIN/recipient scopes. No staff browsing grant. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(membershipId)` → `WorkspaceMember(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** immutable prior period; rejoining creates a new period. Old membership history does not restore access.
- **Existing retention-related metadata:** `endedAt`. These are not a signed retention policy. **Open decisions:** R04; Owner/consent and retained membership identity; B-03, D-03, C-02.

## 43. ChatMessageRevision

- **Fields / personal linkage:** `id: String`, `messageId: String`, `version: Int`, `previousText: String`, `newText: String`, `createdAt: DateTime`.
- **Confidential/content risk:** previousText/newText contain edited-away PII. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Shared history evaluator or task-discussion permissions; DM participant/consent/block/account checks. Staff evidence only through existing approved case scope. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(messageId)` → `ChatMessage(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** immutable revisions may reconstruct reported versions; no generic user history export or out-of-window rewrite.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R06; Content/revision/third-party PII and surviving participant rights; B-05, D-04, C-02.

## 44. ChatRateEvent

- **Fields / personal linkage:** `id: String`, `userId: String`, `operation: String`, `createdAt: DateTime`.
- **Confidential/content risk:** operation, user and activity timestamp. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Internal customer-scoped lease/rate/receipt operations; authorized live sockets only. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** rolling limiter inputs; cleanup/retention must not enable rate-reset abuse or become an indefinite activity archive.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R03; Credential/coordination expiry does not establish historical retention; C-02, D-02.

## 45. ChatSocketLease

- **Fields / personal linkage:** `id: String`, `userId: String`, `expiresAt: DateTime`, `createdAt: DateTime`.
- **Confidential/content risk:** user and connection/lease timing. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Internal customer-scoped lease/rate/receipt operations; authorized live sockets only. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** `ChatSocketReceipt(leaseId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** expiry/disconnection cleanup; no durable business retention implied.
- **Existing retention-related metadata:** `expiresAt`. These are not a signed retention policy. **Open decisions:** R03; Credential/coordination expiry does not establish historical retention; C-02, D-02.

## 46. ChatSocketReceipt

- **Fields / personal linkage:** `leaseId: String`, `eventId: String`.
- **Confidential/content risk:** lease/event links reveal delivery/replay activity. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Internal customer-scoped lease/rate/receipt operations; authorized live sockets only. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(leaseId)` → `ChatSocketLease(id)` (Cascade); `(eventId)` → `OutboxEvent(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** the one Prisma Cascade edge is leaseId -> ChatSocketLease; eventId remains Restrict. Cascading this does not erase the event or message.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R03; Credential/coordination expiry does not establish historical retention; C-02, D-02.

## 47. ChatInvitationDisclosure

- **Fields / personal linkage:** `invitationId: String`, `userId: String`, `policyVersion: Int`, `reviewedAt: DateTime`.
- **Confidential/content risk:** invitation/user, reviewed policy version/time. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Current eligible workspace members; invitation/ownership administration has narrower OWNER/ADMIN/recipient scopes. No staff browsing grant. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(invitationId)` → `WorkspaceInvitation(id)` (Restrict); `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** disclosure evidence immutable; may relate to a nonmember before acceptance. Closure must distinguish issuer, acceptor and unregistered invitee.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R04; Owner/consent and retained membership identity; B-03, D-03, C-02.

## 48. FileQuota

- **Fields / personal linkage:** `userId: String`, `usedBytes: BigInt`.
- **Confidential/content risk:** owner user and usage bytes. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Owning eligible customer may receive an approved aggregate usage projection; only SQL file-ledger accounting may write the counter. It is not a general file-content or job-inspection permission.
- **Outbound FKs:** `(userId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** counter maintained from file ledger by SQL; manual writes prohibited. Soft delete/hold does not refund retained bytes.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R07; Provider/version inventory, physical purge guard and quota policy; B-06, D-05, E-02.

## 49. StoredFile

- **Fields / personal linkage:** `id: String`, `ownerUserId: String`, `context: FileContext`, `workspaceId: String?`, `roomId: String?`, `conversationId: String?`, `taskId: String?`, `planId: String?`, `clientUploadId: String`, `originalName: String`, `claimedMime: String`, `extension: String`, `reservedBytes: BigInt`, `chargedBytes: BigInt`, `expectedSha256: String`, `storageKey: String`, `objectVersion: String?`, `observedBytes: BigInt?`, `verifiedSha256: String?`, `verifiedMime: String?`, `state: FileState`, `previousState: FileState?`, `failureCode: String?`, `createdAt: DateTime`, `expiresAt: DateTime?`, `uploadStartedAt: DateTime?`, `uploadedAt: DateTime?`, `scannedAt: DateTime?`, `deletedAt: DateTime?`, `reservationReleasedAt: DateTime?`.
- **Confidential/content risk:** originalName, owner/context IDs, storageKey/objectVersion, hashes and scan/error history. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** `expectedSha256`, `storageKey`, `objectVersion`, `verifiedSha256`.
- **Ownership/access:** Live owner/context/session, history/task rights and CLEAN/READY proof; no public URLs or role-based DM override. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(conversationId, ownerUserId)` → `DirectConversationParticipant(conversationId, userId)` (Restrict); `(workspaceId, ownerUserId)` → `WorkspaceMember(workspaceId, userId)` (Restrict); `(ownerUserId)` → `User(id)` (Restrict); `(roomId, workspaceId)` → `WorkspaceChatRoom(id, workspaceId)` (Restrict); `(conversationId)` → `DirectConversation(id)` (Restrict); `(taskId, workspaceId)` → `Task(id, workspaceId)` (Restrict).
- **Incoming preservation dependencies:** `TaskAttachment(fileId)`, `ChatAttachment(fileId)`, `FileScanJob(fileId)`.
- **Storage:** PostgreSQL and database copies (common rule). Private S3-compatible object bytes/versions plus scanner/scratch/provider copies; legacy keys may not map to a managed version.
- **Current lifecycle / preservation:** immutable owner/context/object identity; physical DELETE forbidden. Quota release narrowly guarded. ExpiresAt is optional intent expiry, not purge approval.
- **Existing retention-related metadata:** `expiresAt`, `deletedAt`, `reservationReleasedAt`. These are not a signed retention policy. **Open decisions:** R07; Provider/version inventory, physical purge guard and quota policy; B-06, D-05, E-02.

## 50. FileScanJob

- **Fields / personal linkage:** `id: String`, `fileId: String`, `state: FileScanState`, `attempts: Int`, `availableAt: DateTime`, `leaseToken: String?`, `leaseUntil: DateTime?`, `completedAt: DateTime?`, `failureCode: String?`, `createdAt: DateTime`.
- **Confidential/content risk:** file link, scan failure and scheduling history. **Security material:** `leaseToken`. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Trusted scan worker and approved minimized operational diagnostics only; customers do not receive raw job/lease/provider metadata merely because they own the file.
- **Outbound FKs:** `(fileId)` → `StoredFile(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule). Bounded parser/AV scratch and external scanner copies are downstream, not separate Prisma rows.
- **Current lifecycle / preservation:** durable lease/attempt/completion state; scratch/object/provider copies require separate reconciliation. No physical delete API.
- **Existing retention-related metadata:** `availableAt`, `leaseUntil`, `completedAt`. These are not a signed retention policy. **Open decisions:** R07; Provider/version inventory, physical purge guard and quota policy; B-06, D-05, E-02.

## 51. TaskCommentRevision

- **Fields / personal linkage:** `id: String`, `commentId: String`, `editedByUserId: String`, `version: Int`, `previousBody: String`, `newBody: String`, `createdAt: DateTime`.
- **Confidential/content risk:** previousBody/newBody, editor identity. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Shared history evaluator or task-discussion permissions; DM participant/consent/block/account checks. Staff evidence only through existing approved case scope. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(commentId)` → `TaskComment(id)` (Restrict); `(editedByUserId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** immutable exact-version discussion evidence; raw body erasure conflicts with current guards until an approved narrow design exists.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R06; Content/revision/third-party PII and surviving participant rights; B-05, D-04, C-02.

## 52. TaskCommentReport

- **Fields / personal linkage:** `id: String`, `commentId: String`, `workspaceId: String`, `reporterUserId: String`, `reportedVersion: Int`, `reason: String`, `status: String`, `createdAt: DateTime`.
- **Confidential/content risk:** reason and reporter identity/current reported version. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Involved customer metadata only; ADMIN/SUPER_ADMIN exact case/version evidence with MFA/purpose/audit, independent appeal review. OPS/CS no default evidence. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(commentId, workspaceId)` → `TaskComment(id, workspaceId)` (Restrict); `(reporterUserId)` → `User(id)` (Restrict).
- **Incoming preservation dependencies:** `ModerationCase(commentReportId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** OPEN/CLOSED CHECK and FK protections; cannot erase required case/version links by rewriting source identity.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R08; Reporter confidentiality, evidence/appeal hold dependencies and inaccessible source contexts; B-05, D-08, C-03.

## 53. ModerationCase

- **Fields / personal linkage:** `id: String`, `kind: ModerationCaseKind`, `messageReportId: String?`, `commentReportId: String?`, `reporterUserId: String`, `subjectUserId: String`, `workspaceId: String?`, `status: ModerationCaseState`, `version: Int`, `createdAt: DateTime`, `updatedAt: DateTime`.
- **Confidential/content risk:** reporterUserId, subjectUserId, report/workspace associations. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Involved customer metadata only; ADMIN/SUPER_ADMIN exact case/version evidence with MFA/purpose/audit, independent appeal review. OPS/CS no default evidence. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(messageReportId)` → `ChatMessageReport(id)` (Restrict); `(commentReportId)` → `TaskCommentReport(id)` (Restrict); `(reporterUserId)` → `User(id)` (Restrict); `(subjectUserId)` → `User(id)` (Restrict); `(workspaceId)` → `Workspace(id)` (Restrict).
- **Incoming preservation dependencies:** `ModerationDecision(caseId)`, `ModerationAppeal(caseId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** current immutable case/source identity and versioning; no general private-inbox grant.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R08; Reporter confidentiality, evidence/appeal hold dependencies and inaccessible source contexts; B-05, D-08, C-03.

## 54. ModerationDecision

- **Fields / personal linkage:** `id: String`, `caseVersionBefore: Int`, `caseId: String`, `action: ModerationAction`, `actorStaffId: String?`, `actorUserId: String?`, `purposeCode: String`, `rationale: String`, `clientDecisionId: String`, `originalDecisionId: String?`, `beforeStatus: ChatMessageStatus?`, `afterStatus: ChatMessageStatus?`, `targetVersionBefore: Int?`, `targetVersionAfter: Int?`, `createdAt: DateTime`.
- **Confidential/content risk:** rationale, purposeCode and staff/customer actor; reversal chain. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Involved customer metadata only; ADMIN/SUPER_ADMIN exact case/version evidence with MFA/purpose/audit, independent appeal review. OPS/CS no default evidence. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(caseId)` → `ModerationCase(id)` (Restrict); `(actorStaffId)` → `ManagementStaff(id)` (Restrict); `(actorUserId)` → `User(id)` (Restrict); `(originalDecisionId)` → `ModerationDecision(id)` (Restrict).
- **Incoming preservation dependencies:** `ModerationDecision(originalDecisionId)`, `ModerationAppeal(originalDecisionId)`, `ModerationAppeal(resolutionDecisionId)`.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** immutable private decisions and source versions; scoped actors remain distinct; retention requires actual purpose/legal approval.
- **Existing retention-related metadata:** No explicit expiry/disposal field. These are not a signed retention policy. **Open decisions:** R08; Reporter confidentiality, evidence/appeal hold dependencies and inaccessible source contexts; B-05, D-08, C-03.

## 55. ModerationAppeal

- **Fields / personal linkage:** `id: String`, `caseId: String`, `originalDecisionId: String`, `appellantUserId: String`, `party: AppealParty`, `reason: String`, `status: AppealState`, `version: Int`, `createdAt: DateTime`, `resolvedAt: DateTime?`, `assignedReviewerStaffId: String?`, `reviewerStaffId: String?`, `resolutionDecisionId: String?`.
- **Confidential/content risk:** reason, appellant/party, reviewer and original/resolution decisions. **Security material:** No dedicated credential field; context IDs/metadata remain sensitive. **Private locators/fingerprints:** No dedicated object locator.
- **Ownership/access:** Involved customer metadata only; ADMIN/SUPER_ADMIN exact case/version evidence with MFA/purpose/audit, independent appeal review. OPS/CS no default evidence. Actual subject/owner fields and FK targets are listed below; no inference of exclusive ownership from a foreign key.
- **Outbound FKs:** `(assignedReviewerStaffId)` → `ManagementStaff(id)` (Restrict); `(caseId)` → `ModerationCase(id)` (Restrict); `(originalDecisionId)` → `ModerationDecision(id)` (Restrict); `(appellantUserId)` → `User(id)` (Restrict); `(reviewerStaffId)` → `ManagementStaff(id)` (Restrict); `(resolutionDecisionId)` → `ModerationDecision(id)` (Restrict).
- **Incoming preservation dependencies:** No declared incoming FK; audit/JSON/provider references still require inventory.
- **Storage:** PostgreSQL and database copies (common rule).
- **Current lifecycle / preservation:** author AND reporter interests; protected identity/version, independent reviewer and restrictive decision cycles. No automatic reversal/retention deadline.
- **Existing retention-related metadata:** `resolvedAt`. These are not a signed retention policy. **Open decisions:** R08; Reporter confidentiality, evidence/appeal hold dependencies and inaccessible source contexts; B-05, D-08, C-03.

## Non-FK and downstream dependencies

`DirectConversation.pairKey`, `DirectMessageRequest.pairKey`, audit `entityId`/`targetId`, outbox/notification JSON IDs, dedupe strings, upload client IDs, immutable initial-file arrays, object keys/versions, content hashes, emails in issued invitations and HMAC rate buckets can survive removal of their apparent FK parent. Logs/trace/error/APM sinks, mail acceptance, operator exports, worker retry/scratch files, local development archives, replicas/WAL and disaster-recovery copies are separate inventory targets. No connected external provider was queried or activated in discovery.

Free text in Profile names, workspace/plan/task descriptions, message/comment/revision bodies, assistance request/review reasons, file names/content, report/appeal reasons, decision rationale and legacy JSON may identify third parties or contain highly sensitive information. Redacting a Profile alone is insufficient. Notification/outbox writers currently minimize payloads; their names do not establish that all historical JSON or derived copies are safe. Application/audit logs must keep fixed codes/opaque references and exclude bodies, credentials and download URLs.

The [field-level PII register](../database/pii-register.md) remains the existing field-classification reference; this discovery adds lifecycle/dependency decisions rather than changing those classifications. No physical deletion or anonymization claim follows from any tombstone.

## Non-model and transient surfaces

Passwords, raw refresh/action/invitation tokens and future privacy grants exist only in necessary request/response/delivery channels and transient process memory; persisted token/password hashes remain protected security data. Current auth delivery can use process-memory dispatch after commit, so reliable delivery/key custody is a separate gate. Customer/staff signing keys, MFA encryption keys, email/webhook and object-store/scanner credentials are operational secrets, never export fields. This discovery does not inspect secret values or activate a transport.

File HTTP streams, parser child processes, bounded scratch and AV transport are additional copy surfaces even though no separate Prisma model represents their bytes. Filename/content sensitivity persists after normalization. Client/browser/mobile caches and already accepted mail cannot be proven erased from a database tombstone. Export artifacts and a restore-suppression ledger are proposed future surfaces, not existing implemented models. Unknown actual deployments/providers/copies remain inventory/release gates, not assumed absent.

## Reconciled disposition dependencies — 2026-10-28

B direction in per-model decision references is approved; unresolved mechanics are Q-01–Q-14, C legal review and D/E gaps, not a blanket pending B decision. Workspace/WorkspaceMember/OwnershipTransfer now require shared dissolution or PERSONAL retirement planning in addition to transfer. Proposed terminal receipts/proof references are future fields, not a 56th implemented model. Plans/tasks/completion, assistance/consent, epochs/revisions, attachments/versions/quota and audit/moderation records retain their existing guards. Terminal workspace access denial is not physical deletion or an unlimited retention grant. Do not transform legacy ARCHIVED/DELETED rows into terminal records by inference. Exact identifiers/aliases, receipt/proof metadata and legal-retention fields needing review are listed in the retention matrix and revised register.
