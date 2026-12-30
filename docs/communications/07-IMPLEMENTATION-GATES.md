> Workspace chat update: the approved [v3.4 policy](../governance/CU-BE-010-CHAT-POLICY-v3.4.md) governs history, rejoining, edits/deletes, moderation, disclosure and limits. See [CU-BE-010 implementation](../chat/cu-be-010.md). Older conflicting proposals below are historical; separate DM/file/release gates remain.

# Implementation gates, decisions and acceptance

## Approvals vs proposed defaults
**APPROVED:** Chat file sharing and private DMs in MVP 1.0; voice/video in v1.1; three independent repositories; workspace and task rules from earlier releases; independent staff identities and env-seeded SUPER_ADMIN.
**PROPOSED — obtain sign-off:** DM eligibility/recipient consent, blocking edge cases, whether shared workspace departure stops DMs, new-member workspace-chat history, edit/delete windows, message/file retention, per-file size and MIME limits, quotas, moderation cases, push previews. We adopt privacy-safe implementation placeholders only; do not advertise unapproved values as policy.

## Test obligations (backend)
- Unauthorized user denied workspace chat and attachments; removed member immediately loses subscriptions and file downloads.
- Workspace owner cannot read DMs without being a participant. Management staff token cannot access any customer messaging endpoint.
- Distinct DM participant pair, refusal/acceptance, blocked/unblocked, cross-conversation IDOR and fake IDs; duplicate pair race creates one room.
- File wrong MIME, oversize, malware, unscanned download, forged attachment binding, one-use pre-signed expiry, object key leak and infected thumbnail prevention.
- Idempotent sends, pagination gaps/reconnect, conflicting edits, reaction abuse, replaying socket events, delete tombstones, safety case access.
- Soft deletion, account erasure, legal hold, backup recovery and safe notification previews; no message body/PII in telemetry.
- Test user-facing web and Expo flows; admin role-based scoped report review and denied general read.

## Before claiming ready to code / ship
1. Run pinned `prisma format` and `prisma validate`; generate/review migration against disposable PostgreSQL, including SQL CHECKs; run e2e integrity tests.
2. Pin Node/Nest/Prisma/Next/Expo versions and storage/AV providers; test signed URLs against chosen provider.
3. Complete exact OpenAPI DTO schemas and generated clients, event versions and auth API contracts.
4. Test real-time gateway authorization, reconnect, revocation and rate limiting; separate migration release from API rollout.
5. Complete Nigeria privacy/data retention/legal review and operations restore drills **before handling real user data**.
6. Validate management env bootstrap and MFA in isolated test environment with fake secrets; never echo or hardcode credentials.

**Validation honesty:** This handoff is a specification. No Prisma CLI validation, database migrations, live object storage integration or deployed end-to-end tests were executed in this document generation.
