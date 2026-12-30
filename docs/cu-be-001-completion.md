# CU-BE-001 completion report

Scope: Backend Foundation and Project Setup only. Existing foundation reconciled against the complete local v3.2 handoff. CU-BE-002 has not begun; the reference domain draft has not been adopted, formatted, CLI-validated or migrated.

## Reference accessibility and authority

Read CODEX-START.md in its prescribed order, beginning with docs/governance/LOCKED-RULES.md; reviewed supporting architecture, PII, contract, seed and SQL references. All 19 checked required files are readable and nonempty, including both OpenAPI drafts and the Prisma reference. No missing core input blocks CU-BE-001 now.

Old handoff path aliases are documented here rather than modifying approved text:

| Referenced package path                     | Actual local file                                |
| ------------------------------------------- | ------------------------------------------------ |
| backend/CODEX-START.md                      | CODEX-START.md                                   |
| backend/prisma/schema.prisma                | docs/backend/schema.reference.prisma             |
| contracts/communications-openapi-addon.yaml | docs/contracts/communications-openapi-addon.yaml |
| governance/LOCKED-RULES.md                  | docs/governance/LOCKED-RULES.md                  |

Authority: latest user scope and CODEX-START.md limit this ticket to foundation. General instructions to validate/adopt the consolidated domain schema are deferred to CU-BE-002. v3.2 explicitly supersedes older exclusions of DMs/chat attachments. No business rules, reference docs, retention choices or permissions were changed.

## Files and behavior

Foundation comprises src/config, src/common, src/database, src/modules and src/health; strict TypeScript, npm scripts/lockfile, ESLint/Prettier, .env.example, ignored secrets/generated files, Compose PostgreSQL, CI and Mac M1 setup in README.md. Domain modules have no business endpoints. CustomerAuthModule and ManagementAuthModule remain separate; no shared auth implementation or role escalation exists.

This reconciliation updates src/common/http.ts to match the supplied ApiError shape (top-level string code, safe message and correlationId); src/main.ts uses the narrower typed HTTP configuration; environment validation accepts the reference's empty optional bootstrap fields while rejecting enabled bootstrap without credentials. Added a configuration regression test. Formatting excludes user-supplied canonical reference documents. README no longer claims the handoff is absent. User-deleted earlier reports remain deleted; this report supersedes them.

Health endpoints are /health and /api/v1/health with only {status: ok}. Production bootstrap checks database connectivity. Prisma PostgreSQL adapter uses a bounded pool. No domain migrations or authentication routes were added. Argon2id utility and explicit fail-closed bootstrap command remain preparation only; staff provisioning/idempotency/MFA/first-login enforcement are later tickets.

## Actual verification

- Required documentation access check: 19/19 nonempty files readable.
- npm run lint: passed.
- npm run typecheck: passed, including Prisma client generation.
- npm test: 9 passed; HTTP integration overrides DatabaseService and is explicitly mocked.
- npm run prisma:format and npm run prisma:validate: passed for prisma/schema.prisma, the foundation provider/generator skeleton only.
- npm run test:integration with TEST_DATABASE_URL from the ignored local environment: passed, 1 real PostgreSQL test through Prisma.
- npm run format:check: passed.
- npm audit: zero reported vulnerabilities.
- git diff --check: passed.
- CI workflow is present; remote GitHub Actions execution is not claimed.

## Domain schema and contract gates for subsequent tickets

The supplied Prisma draft is accessible and statically reviewed, not validated. It retains older datasource URL placement and prisma-client-js configuration that need deliberate review for pinned Prisma 7. ChatReadCursor scope/message IDs are scalar fields without declared relations. SQL reference includes XOR context checks and conditional cursor uniqueness, but these have not been applied or tested. Exactly two distinct DM participants, same-context replies, tenant integrity and one-active-owner guarantees require CU-BE-002 assessment and database tests.

The static model inventory contains 37 models; docs/backend/SCHEMA-VALIDATION.md lists 27 original models and is not a current full communications inventory. This discrepancy is a documentation observation, not CLI validation evidence.

Both OpenAPI files are drafts. The baseline lacks complete per-endpoint DTOs and path parameter definitions; the addendum is partial. Shared error shape is respected, while concrete HTTP_* error code names are foundation conventions pending contract freeze. No generated frontend contract or integration readiness is claimed.

Outstanding product decisions remain exactly as documented: invitation expiry, DM eligibility/consent and departure semantics, chat history visibility, limits, moderation, edit/delete and retention windows. None block foundation; they block the relevant business features and launch gates.

Recommended next ticket: CU-BE-002, validate and minimally correct a working copy of the reference schema against the pinned Prisma version, document diffs, generate/review migration SQL including required integrity additions, and run PostgreSQL constraint tests. Stop here before that work.

## Exact direct dependency versions

dependencies:

- @nestjs/common: 11.2.8
- @nestjs/config: 12.0.1
- @nestjs/core: 11.2.8
- @nestjs/platform-express: 11.2.8
- @prisma/adapter-pg: 7.10.1
- @prisma/client: 7.10.1
- argon2: 0.45.1
- class-transformer: 0.5.1
- class-validator: 0.15.1
- dotenv: 18.0.9
- pg: 8.23.1
- pino: 10.4.0
- reflect-metadata: 0.2.2
- rxjs: 7.8.2
- zod: 4.6.7

devDependencies:

- @nestjs/testing: 11.2.8
- @types/express: 5.0.6
- @types/node: 22.20.5
- @types/pg: 8.23.1
- @types/supertest: 7.2.1
- concurrently: 10.0.6
- eslint: 10.13.0
- prettier: 3.9.10
- prisma: 7.10.1
- supertest: 7.3.1
- tsx: 4.23.15
- typescript: 5.9.3
- typescript-eslint: 8.72.0
- vitest: 5.0.5
