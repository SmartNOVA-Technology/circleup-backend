# CU-BE-012 — API and state design contract (implementation target, not an already deployed API)

Apply global `/api/v1` and existing code/message/correlationId error envelope; use current workspace/chat/DM/task URL conventions. Inspect actual controller paths and only then freeze exact endpoints. Proposed behaviors:

| Operation | Suggested shape | Requirements |
|---|---|---|
| Initiate | `POST /files/upload-intents` | Auth and context authorization; allowlisted metadata, reserve quota; return opaque ID + private upload capability, with no public ACL |
| Complete | `POST /files/:fileId/complete` | Idempotent actual object verification; never client-supplied READY |
| Status | `GET /files/:fileId` | Minimal safe status projection; only owner/intended recipient permitted |
| Bind chat | existing workspace chat message creation/add-attachment path | READY-only; max five/message; history visibility and membership checks |
| Bind DM | existing DM message create/edit path | READY-only; 2 participants, consent/block checks, max five/message |
| Task resource | task-specific attachment endpoint | Scoped permitted actors; no permission expansion to collaborators beyond approved support files |
| Preview/download | `POST /files/:fileId/access` or server-stream route | Re-evaluate eligibility per request; short-lived scoped URL or secure stream, no public raw key |
| Soft-delete | `DELETE /files/:fileId` | Authorized owner/context; tombstone, no physical purge by ordinary user |
| Worker | internal non-public handler | persisted scan and cleanup intents, no public READY override |

Use existing underlying `ChatAttachment`, `TaskAttachment`, `ChatMessage` models and field conventions. Inspect the v3.5 DM implementation; if binding needs contextual relations/migrations, keep additions scoped, documented and transactional. Respect existing restrictions on message editing and replies, permissions and histories.

Success/error taxonomy: 400 invalid input, 401 unauthenticated, 403 forbidden where nonenumerating policy permits, 404 indistinguishable unknown/out-of-scope, 409 status/version/conflict, 413 file oversized, 415 unsupported/invalid content, 429 quota/rate abuse depending on semantics (storage quota should normally use documented 409/422, not implicitly rate error), 503 unavailable configured scanner/provider. Return 202/processing when scan incomplete, never a downloadable file.

Security: file IDs are not authorization, signed URLs are secrets, provider acceptance is not scan clearance; content security headers/attachment disposition and CSP/isolation must prevent XSS and inline execution. Size enforced by object-store configuration, stream/process inspection and atomic quotas. Incoming body bytes should not be routed through unrestricted NestJS memory buffers.

Expand/validate canonical OpenAPI and socket catalog only for actually implemented routes and events. Generate/validate consumer DTOs and negative authorization cases, including new group history epochs and DM blocking.
