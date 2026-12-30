# CU-BE-011 — Rule traceability and identifier collision resolution

**Canonical DM identifiers:** `CU-DM-001`–`CU-DM-008` in CU-BE-011-DM-POLICY-v3.5.md.

| ID | Approved domain concern | Primary implementation enforcement |
|---|---|---|
| CU-DM-001 | Active shared-workspace eligibility + recipient consent | Request service, membership checks, request acceptance, DB uniqueness |
| CU-DM-002 | Accepted conversations continue after departure | Conversation authorization independent from workspace once accepted |
| CU-DM-003 | Block stops delivery; unblock no auto reopen | Block state checked across HTTP/WebSocket/worker paths |
| CU-DM-004 | Participant-only history; no workspace-admin access | Read queries and socket subscription guards |
| CU-DM-005 | 15m author edits, soft delete, personal inbox hide | Author/clock/version checks, tombstones, per-participant state |
| CU-DM-006 | Report-only scoped staff evidence | Report intake, narrowly purpose-gated case evidence + audit |
| CU-DM-007 | Retention/privacy launch gate | Erasure registry, backup/legal-hold release requirements |
| CU-DM-008 | Live identity and transport checks | Session/participant checks; transaction + event delivery filters |

## Collision policy

- Earlier `BR-CHAT-001/002` identifiers were reused by different historical documents. **Do not repurpose them for DM rules.**
- Workspace-chat policy v3.4 controls group/business room behavior and `CU-CHAT-*` identifiers.
- DM policy v3.5 controls private person-to-person behavior and `CU-DM-*` identifiers.
- Business-rule traceability and generated OpenAPI must link to the **document version and namespace**, not ambiguous unqualified legacy chat IDs.
- Do not rename existing physical code enums/fields or SQL migrations merely to match policy IDs. Record mapping only.

## Preservation

The earlier approved task, workspace, assistance, authentication, PII, management separation, realtime chat and notification rules remain in force. Voice/video calling remains v1.1. DM attachment upload/download remains separate CU-BE-012.
