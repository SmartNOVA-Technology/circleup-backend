# CircleUp MVP 1.0 — Voice-note messaging implementation specification

**Status:** design for owner/security review; **voice notes are not implemented by this change**. Date: 2026-12-30. This is asynchronous recorded audio in approved DMs and GROUP/BUSINESS workspace chat, **not** live voice calling or video calling (both remain v1.1). Task-specific coordination uses the existing authorized conversation/discussion capabilities; no special task-based bypass of DM consent.

## Existing backend realities (inspect before implementation)

- `docs/direct-messages/implementation.md`: a private DM is permitted only after explicit recipient acceptance, two eligible participants and no block/closure. Departure does not grant a third party access. No helper assignment grants DM visibility.
- `docs/chat/cu-be-010.md`: workspace chat membership and history epochs determine read eligibility; reports/moderation and author deletion remain restricted; realtime events carry **safe IDs**, not content.
- `docs/files/implementation.md`: the existing private upload-intent/content/complete/scan/bind pipeline currently accepts exactly JPEG, PNG, WebP, PDF, DOCX, XLSX, UTF-8 TXT. It does **not** approve or scan audio formats. At most five active attachments per message and the existing decimal 25,000,000-byte per-file and 500,000,000 retained-byte free-user accounting apply to supported files. External storage/scanning are disabled until separately reviewed provider/operations controls.
- `docs/governance/LOCKED-RULES.md`: helpers are task collaborators, not primary assignees; permission to help does not confer account, DM, or workspace OWNER authority.

## Requested user journey

1. An eligible participant chooses microphone record in an authorized conversation (DM or workspace chat); app requests OS/browser mic permission and presents recording state, pause/resume (if supported), cancel, replay, and explicit send confirmation.
2. The client uploads the audio via a **separately reviewed private media transport**. Sending is possible only after server-verified persisted media is accepted; never accept arbitrary client URL, public key, asserted scanner verdict, or duration as trusted proof.
3. A message displays a voice-note indicator, server-validated duration, and an authorized playback control. Playback retrieves a private, authenticated stream checked against the same live parent conversation/epoch/block/session eligibility as ordinary messages. No public signed URL, bearer query parameter, or automatic playback.
4. Failed upload or rejected audio leaves the message unsent (or visibly failed as defined later), with no invented delivered receipt. Retry uses existing clientMessageId/idempotent binding semantics and prevents duplicate messages or quota charges.
5. Delete/moderation/block/deactivation/session revocation must prevent future authorized audio retrieval just as they prevent text/file access, without claiming instantly recalled previously downloaded bytes. No private audio content in Socket.IO payloads, audit, notifications, logs or analytics.

## Critical decisions and design gates before runtime implementation

- **Audio codec/container:** choose and test a concrete interoperable browser/iOS/Android upload+playback format policy. Existing file-parser allowlist cannot be silently expanded by MIME alone. Validate actual media structure/signatures and robust codec metadata; reject malformed/polyglot/oversized/decompression-bomb input. Format transcoding, codecs and sandboxed parser isolation need reviewed decisions.
- **Duration and size:** approve exact finite recording duration, upload size, rate/concurrency ceilings and quota impact; no unrestricted audio uploads and no invented magic product limit. Confirm whether audio is a first-class message kind or a protected attachment; maintain historical compatibility and constraints.
- **Storage/scanning:** review processor/region, encryption, access separation, versioning, content inspection strategy, quarantining, error outcomes, immutable object versions, safe cleanup/holds, backup/copy disposition and real provider tests. Do not fabricate CLEAN for audio or bypass file worker gates.
- **Data model/migration:** if new enum/field/table/constraint needed, design one additive independently reviewed migration, SQL guards, historical record preservation, compat read modes, and safe rolling-binary ordering. Never rewrite migrations 1–15. If leveraging StoredFile, preserve exact existing binding, intent, quota, evidence and deletion invariants.
- **Authorization:** DM consent and blocks, workspace epoch/history windows, active session/account/membership (as applicable), task participant access, soft delete, moderation, archived/deleted parents, worker/socket replay and cross-account security. No automatic DM creation from a helper request.
- **Privacy:** recording consent/UI disclosure, minimization of filenames/transcripts, no automatic transcription, retention/legal hold and erased-subject rights, safe duration/metadata, protected replay and no direct object-key disclosure. Do not silently grant staff or OWNER access to private DMs.
- **Mobile/Web:** independent user web and Expo mobile clients need microphone permission UX, interruption handling, capture format negotiation, playback, accessibility, offline handling and E2E verification. Management frontend receives no private-audio browsing power by default.
- **Notifications:** new activity must use reviewed event allowlists and existing safe-ID invalidation; do not add unsolicited external email/push or new Socket event content.
- **Operations:** storage and AV/provider gates currently disabled; do not enable real media delivery until secure private storage/scanner acceptance and production monitoring/recovery are reviewed.

## Proposed bounded implementation order (each needs separate authorization)

**VN-01 — Contract and safety proof:** inspect actual schema, chat/DM/file code, agree typed message representation, audio allowlist, sizes/duration, storage/scan policy, authorization and required controls. Generate design-only OpenAPI/Socket delta and threat model; no live API/migration.

**VN-02 — Disposable backend implementation:** one additive migration if needed, strict authenticated upload/scan/private playback, chat and DM integration, atomic audit/quotas/idempotency, history and revocation checks. Test with owned disposable PostgreSQL and controlled safe audio fixtures. Providers remain disabled; no configured-local deployment.

**VN-03 — Controlled local deployment and consumer work:** original database only after fresh identity/backup/actual restore/rehearsal/safety approval. Implement in independent frontend repositories; E2E microphone, upload, playback, error/deny and revoked-access scenarios on web/iOS/Android.

**VN-04 — External provider/production release:** separate legal/security/provider/rollout and cross-repository operational approval; test actual scanning, private storage, CDN absence, logging suppression, retention/holds and backups. No automatic activation.

## Future test acceptance criteria

- Consent-gated DM access, workspace history/admission epochs, cross-user/tenant isolation, expired/revoked sessions, block, deletion, moderation and archive/restore handling.
- Actual audio format/size/duration boundaries, corruption/re-encoding and file-type spoofing rejection; parser isolation and scan failure fail-closed.
- Interrupted upload, cancellation, retries/idempotency, simultaneous send, exactly-once binding, accounted retained bytes, cleanup safety and 15-minute edit restrictions.
- Outbox and Socket safe-ID behavior, inaccessible stale events, replay, clientMessageId dedupe and stable read-position behavior.
- Full legacy text/file/chat/DM task/assistance tests preserved and unrestricted `npm run test:all` zero skipped, schema/native invalid-write checks, OpenAPI, Socket, formatting, build and audit.
- Independent frontend E2E and real-provider tests before any external activation.

**This file grants no permission to deploy audio recording/storage/scan, modify the public API, run migrations on the configured database, or activate lifecycle workflows.**
