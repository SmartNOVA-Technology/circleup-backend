# CircleUp Backend — Codex Start (v3.2 complete local references)

You are in the independent **circleup-backend** repository. Do NOT make a monorepo or frontend.

## Read in order
1. `docs/governance/LOCKED-RULES.md`
2. `docs/governance/v3.2-SCOPE-OVERRIDE.md`
3. `docs/governance/RELEASE-GATES.md`
4. `docs/communications/00-INDEX.md` and `docs/communications/06-THREE-REPO-CODEX.md`
5. `docs/chat/01-PRODUCT-RULES.md`
6. `docs/communications/01-BUSINESS-RULES.md`
7. `docs/communications/03-API-CONTRACTS.md`
8. `docs/communications/04-PRIVACY-SECURITY.md`
9. `docs/contracts/STATUS.md`
10. `docs/backend/SCHEMA-VALIDATION.md`

The reference Prisma draft is `docs/backend/schema.reference.prisma`. It is NOT validated. Do not treat it as an executable production schema before running actual Prisma format/validate against pinned dependency versions and fixing errors with documented diffs. SQL and bootstrap seed files in `docs/backend/` are also references, not automatically executable migrations or operational scripts.

## Scope and locked architecture
- Separate `circleup-users-frontend`, `circleup-management-frontend`, and `circleup-backend` repositories.
- NestJS + Prisma + PostgreSQL. Customer User/Profile must remain separate. Staff ManagementStaff roles are independent of workspace roles.
- Customer-facing chat + attachments and private 1:1 DMs are MVP 1.0; voice/video is v1.1.
- Initial SUPER_ADMIN is securely seeded via explicitly invoked idempotent environment-backed process, with first-login password rotation and MFA. Never log credentials.
- Do not invent permissions, retention policy, or data sharing decisions when unresolved.

## Current ticket: CU-BE-001 only
1. Inspect existing repository, then create strict TypeScript NestJS foundation and health checks.
2. Add typed validated environment config, safe logging, request IDs, DTO validation, versioned `/api/v1` routes and locked-down CORS.
3. Set up Docker Compose local PostgreSQL, Prisma dependencies and scripts, but avoid pretending unvalidated draft schema is ready.
4. Set up tests, lint, formatting, CI, `.gitignore`, `.env.example`, README for MacBook M1 Pro.
5. Prepare module boundaries; do NOT implement product endpoints yet.
6. Execute and report actual commands and test outcomes, plus blockers. Do not claim success for unexecuted steps.
7. Stop after CU-BE-001 and recommend CU-BE-002.

The attached OpenAPI files are drafts/addenda and must be reconciled into a complete contract before frontend integration. No sensitive logs, fabricated fixtures for production, or role escalations.
