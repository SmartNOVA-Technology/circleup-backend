# Repository-specific Codex handoff — no monorepo

## `circleup-backend` — implementation priority
Use existing `backend/CODEX-START.md`, v3.0 locked rules and v3.2 communications docs. Validate consolidated Prisma schema first. Implement signed-upload intents, server-validated completion, antivirus scan job, idempotent message writes, room/DM authorization, block+consent, outbox websocket fan-out, rate limits, report evidence and audit. Do NOT enable calling; do NOT bypass staff/customer identity boundaries. Finish generated OpenAPI + test contract compatibility before frontend integration. Seed initial SUPER_ADMIN from env via explicit idempotent secure bootstrap with mandatory MFA, unchanged.

## `circleup-users-frontend`
Use approved UI v0.2 style and v2.5 design system. Add workspace chat files, messages inbox, DM requests, individual DM threads, files with scan states, blocking/reporting, and realtime recovery. Build distinct Next.js and Expo UIs inside **this repository alone**, with typed client generated from backend OpenAPI artifact; no Prisma/browser DB access. Distinct responsive and native interaction patterns. Do not provide call buttons that imply available MVP functionality.

## `circleup-management-frontend`
Use staff-exclusive Next.js dashboard and roles SUPER_ADMIN/ADMIN/OPS/CUSTOMER_SERVICE from v2.8. Implement scoped abuse case queue, attachment scan operational telemetry and authorized case evidence access only. Do not expose all customer DMs or storage keys. Independent CI, environment and auth/MFA with separate staff sessions.

## Cross-repository handoff
Version generated OpenAPI and realtime event contracts as release artifacts (published packages or copied generated outputs with pinned versions), NEVER relative imports across Git repositories. Backend deployed test environment + contract test fixtures; each frontend tests its own API version support. Document independent release sequencing, rollback and schema compatibility.
