# CU-BE-011 DM Rate Addendum — v3.6

**APPROVED** by product owner on 2026-10-25. Extends CU-DM-001 with unique identifier **CU-DM-009**; does not supersede or rename CU-DM-001..008 or workspace chat CU-CHAT-* identifiers.

## CU-DM-009: first-contact rate
- At most **10 first-contact DM requests per rolling 60-minute window per sender customer**. Apply to *initiating* new requests, not to messages within already accepted conversations or existing requests' decisions.
- Enforce server-side, atomically across workers/nodes, with UTC/server time and fail-closed handling on unavailable limiter. Document rounding and exact rolling-window strategy in code. Return an appropriate safe HTTP 429 response and Retry-After when feasible. Do not reveal other customers' presence/blocks.
- Preserve existing spam controls, block checks and account restrictions. Avoid charging the limit for rejected malformed/unauthorized requests; decide where the debit occurs transactionally to avoid race/reset abuse. No user-controlled recipient count bypass.
- `DM_REQUESTS_PER_HOUR=10` can be configured for the approved MVP setting; changing product limit requires separate authorization. No daily count or expiration/cooldown policy was approved.
- Test ten successes within window, eleventh denial, boundary/rolling behavior, concurrency, two senders independently, cross-instance consistency, and that existing accepted chats remain usable.

If rate configuration is currently missing and requests return 503, include a specifically scoped migration/configuration change to activate this **approved** value in local/test settings. Do not silently enable any unrelated provider or production infrastructure.
