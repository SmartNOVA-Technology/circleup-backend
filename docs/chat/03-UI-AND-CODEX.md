> **v3.2 supersession:** For complete communications UI scope consult `communications/05-UIUX.md`.

# UI/UX and Codex handoff

## Users frontend (web + Expo mobile)
- Add `Chat` tab inside group/business workspace, near Plans/Tasks; personal workspace no Chat tab.
- Approved visual language: friendly indigo/purple, readable message bubbles, clean spacing, avatar initials, server timestamps; responsive desktop two-column workspace/chat layout, mobile single-column.
- States: joining/loading, empty room ('Start the conversation'), send pending/error/retry, unread indicator, reply preview, report dialog, read-only archive notice, removed member/access denied, offline reconnecting.
- Accessible semantic labels, keyboard support, focus management, screen reader message announcements without noisy autoplay, reduced-motion preference, contrast AA, 44px-ish target sizes.
- User can send messages but task status changes still happen exclusively via task actions and existing permissions; message text does not count as an assignment/approval.

## Management dashboard (separate repo)
- No global private-chat browser. Optional reported-message case queue only, once reviewed and approved under documented lawful purpose and audited scoped access. Avoid routine content ingestion to management analytics.

## Backend (separate repo)
- Own ChatModule: room, message, reaction, cursor, reports, gateway, events and rate-limiter; Prisma changes and migrations here only.
- Use standard AuthGuard + verified ACTIVE user + WorkspaceMember active membership; no customer role becomes internal staff permission.
- Emit notifications asynchronously with outbox; workspace mute/preferences. No message body in default push preview.

## Task order
CU-CHAT-001: decision sign-offs and OpenAPI DTO contracts. CU-CHAT-002: schema/migration validation + chat entity tests. CU-CHAT-003: REST auth/CRUD/reporting + rate limit. CU-CHAT-004: WS gateway/reconnect/revocation tests. CU-CHAT-005: web/mobile UI with mock API then generated client. CU-CHAT-006: end-to-end privacy/accessibility/performance QA.

## Scope control
- Chat is a new MVP feature; previous 20–24 day private-beta estimate must be reassessed after benchmarked implementation.
- No public launch until moderation and retention settings are signed off; Prisma/OpenAPI validation still open.
