# CircleUp backend

Independent NestJS API for SmartNova Vertex Technologies. CU-BE-013 adds task discussions, report-scoped moderation and privacy-safe author/reporter appeals to the existing customer/staff authentication, workspaces, tasks, notifications, chat, private DMs and secure-file foundation. External providers and operational release gates remain gated. See [CU-BE-013 evidence](docs/implementation/cu-be-013-completion.md) and the [Backend Exit-Gate Register](docs/governance/BACKEND-EXIT-GATES.md).

## Local setup on MacBook M1 Pro

Install native ARM64 Node using nvm (`nvm install && nvm use`) and Docker Desktop for Apple Silicon. Use npm and the committed package-lock.json.

```sh
npm ci
cp .env.example .env
# Edit .env: set a local POSTGRES_PASSWORD and matching URL-encoded DATABASE_URL.
docker compose up -d --wait
npm run prisma:format
npm run prisma:validate
npm run dev
```

Health: `http://localhost:3000/health` and `/api/v1/health`. These are liveness endpoints with a static response; they do not report database readiness. Startup checks PostgreSQL connectivity and fails closed. Use `docker compose down` to stop PostgreSQL; the named volume persists data.

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
TEST_DATABASE_URL='postgresql://...' npm run test:integration
npm run build
npm start
```

Development loads `.env` through Nest config. Production must inject validated environment variables and use PostgreSQL TLS as appropriate through connection URL options. Startup never seeds users. Configure explicit comma-separated CORS origins, without trailing slashes; wildcard origins are rejected. Errors use top-level string `code`, safe `message` and `correlationId`, matching the draft ApiError shape. Error code names remain foundation conventions pending contract freeze. HTTP API versions use the URI prefix `/api/v1`; future versions require an explicit contract change. Unknown DTO fields are rejected. Logs contain operational event fields only, never request bodies, headers, URLs, exception objects or credentials. Correlation IDs are server-generated UUIDs; incoming correlation text is ignored to keep credentials and PII out of operational logs.

## Domain schema and disposable database validation

Read [CODEX-START.md](CODEX-START.md), the [locked rules](docs/governance/LOCKED-RULES.md), and [database integrity notes](docs/database/integrity.md). The latest user instruction authorizes CU-BE-002 over the starter's older CU-BE-001 scope. `prisma/schema.prisma` consolidates all 37 reference models for Prisma 7.10.1. The canonical reference remains unchanged. Connection URLs stay in `prisma.config.ts`; generated ESM client imports and the PostgreSQL adapter are unchanged.

```sh
npm run test:domain
npm run db:docs
```

`test:domain` builds the app, creates a uniquely named local disposable database, applies the versioned migration, checks migration status, runs real PostgreSQL tests, verifies repeat deployment has no pending migrations, and drops only that database. The configured PostgreSQL role needs CREATEDB; the runner refuses remote hosts. It never resets or migrates the database named in your existing DATABASE_URL. CI runs the same runner. A direct Vitest domain-test invocation skips unless its URL has the runner's disposable database prefix.

For a separately provisioned **disposable development database**, inject its DATABASE_URL and use `npm run prisma:migrate:deploy` followed by `npm run prisma:migrate:status`. Never point development migration commands at production. No `db push` is used. See [migration notes](docs/database/migrations.md), [schema deviations](docs/database/schema-deviations.md), [schema inventory](docs/database/schema.md), [ERD](docs/database/erd.md), and [PII register](docs/database/pii-register.md).

Module boundaries are in `src/modules`. Customer identity and staff identity remain separate. Modules contain no business controllers or authorization assumptions.

## SUPER_ADMIN bootstrap

`npm run seed:super-admin` is explicitly invoked and reads only environment-backed bootstrap credentials. Disabled mode does no database work. Enabled mode creates the initial pending staff identity under a transaction lock; any existing SUPER_ADMIN makes reruns unnecessary without changing credentials. No seed runs on API startup. Email verification, a different first-login password and verified TOTP are required before normal staff access. See [staff security and operations](docs/management/security.md).

## Tests and CI

`npm test` builds production TypeScript and runs configuration, password, logger and HTTP integration tests with a mocked DatabaseService. The real PostgreSQL test is skipped unless TEST_DATABASE_URL is set. CI supplies PostgreSQL and runs that test separately. The domain migration and integrity suite are separately exercised by `npm run test:domain`.

See [CU-BE-001 completion report](docs/cu-be-001-completion.md) for the earlier foundation review. The current [CU-BE-002 report](docs/database/cu-be-002-completion.md) records schema work and remaining gates.

## Customer authentication (CU-BE-003)

Read [security defaults and delivery requirements](docs/auth/security.md), [schema justification](docs/auth/schema-changes.md), and the [completion report](docs/auth/cu-be-003-completion.md). The implemented model count is now 38: the approved 37 domains plus shared security rate-limit counters.

Set CUSTOMER_ACCESS_TOKEN_SECRET in your ignored .env to 32 cryptographically random bytes encoded as hex (`openssl rand -hex 32`; do not publish the output). Production also requires the HTTPS email gateway URL and bearer secret. Development can inject an email adapter or use the in-memory test adapter; unconfigured development mode sends no email. No token is printed for manual testing. The gateway receives transient tokens and must redact its own logs.

```sh
npm run test:auth
npm run test:domain
npm test
npm run openapi:generate
npm run openapi:validate
```

The auth suite uses a real disposable PostgreSQL database and HTTP app, with email delivery mocked in memory. Both migrations, status and schema drift are checked in the disposable runner. To run the API manually, provision a separate disposable local database, set DATABASE_URL to it, then run the reviewed `npm run prisma:migrate:deploy` before `npm run dev`; the test runner drops its own database and does not migrate your application database.

The generated customer contract is [customer-auth.openapi.json](docs/contracts/customer-auth.openapi.json). Bearer access JWTs and opaque refresh credentials are returned only from login/refresh; registration and public recovery responses are generic. Refresh clients must serialize rotations. No management endpoints are implemented. This ticket does not add avatar upload or profile identifiers in URLs.

## Management authentication (CU-BE-004)

Read [staff security and recovery procedures](docs/management/security.md), [schema changes](docs/management/schema-changes.md), and the [completion report](docs/management/cu-be-004-completion.md). Set independent MANAGEMENT_ACCESS_TOKEN_SECRET and MANAGEMENT_MFA_ENCRYPTION_KEY (64 hex characters each), distinct from CUSTOMER_ACCESS_TOKEN_SECRET; use external secret-manager injection in production. Production also requires the independent staff HTTPS mail gateway. Enrollment/recovery secrets are disclosed only by explicit no-store setup/recovery operations and must never enter logs or screenshots.

```sh
npm run test:management
npm run openapi:generate
npm run openapi:validate
# Explicit provisioning only, with BOOTSTRAP_* injected by your secret manager:
npm run seed:super-admin
```

The staff suite uses a real disposable PostgreSQL database and actual HTTP app, injects only the email channel and a deterministic clock, and executes concurrent CLI provisioning. The generated [management contract](docs/contracts/management-auth.openapi.json) describes 18 operations, including the preserved /management/me alias. Only SUPER_ADMIN can manage invitations. There is no public staff registration, customer-content browsing or general management business API. Customer contracts and authentication remain separate. The current 40 models include the original domains plus the three additive security infrastructure models across CU-BE-003/004.

## Workspace management (CU-BE-005)

Read [behavior and BR-MEMBER-001](docs/workspaces/behavior.md), [SQL migration notes](docs/workspaces/migration.md), and the [completion report](docs/workspaces/cu-be-005-completion.md). The Prisma model count stays 40, with a fourth SQL-only migration for personal privacy, pending transfers and departed-member assignment integrity.

```sh
npm run test:workspaces
npm run openapi:generate
npm run openapi:validate
```

The workspace suite uses real PostgreSQL/HTTP/customer guards and captures only email delivery in memory. The [workspace contract](docs/contracts/workspaces.openapi.json) documents 19 operations. Invitation and ownership-transfer expiry are supplied explicitly; no seven-day default is assumed. TODO/IN_PROGRESS work is unassigned/reset on departure; completed, soft-deleted and archived history is preserved transactionally under the approved BR-MEMBER-001. The current Task schema has no completion timestamp field; CU-BE-006 must address that before task completion APIs.

The customer mail gateway must support WORKSPACE_INVITATION. Audit/outbox/notification records are durable; email dispatch and external notification fan-out remain operational integration work. No new plan/task controllers, chat, file or frontend features are included.

## Plans and tasks (CU-BE-006)

See [behavior and permissions](docs/plans/behavior.md), [completion timestamp migration](docs/plans/migration.md), and [completion report](docs/plans/cu-be-006-completion.md). The [plan/task contract](docs/contracts/plans-tasks.openapi.json) covers 17 operations. Mutations require the current resource version and return 409 for stale writes. No duplication policy was invented.

```sh
npm run test:plans
npm run openapi:generate
npm run openapi:validate
npm run db:docs
```

The PostgreSQL suite tests upgrade from four migrations with an existing completed row, preservation of unknown legacy completion time, all status transitions, permissions, progress, inactive-member restoration and transaction/concurrency behavior. Only disposable local databases are migrated. Review CU-BE-006 before starting CU-BE-007.

## Volunteering and assistance (CU-BE-007)

See [behavior/worker operations](docs/volunteering/behavior.md), [sixth migration](docs/volunteering/migration.md), [completion report](docs/volunteering/cu-be-007-completion.md), and [nine-operation OpenAPI](docs/contracts/assistance.openapi.json).

```sh
npm run test:assistance
npm run worker:assistance
```

Run the worker as a supervised independent process. PostgreSQL stores acceptance deadlines and reminder markers; restart/downtime does not lose jobs. Reviewers get a reminder near hour 20, and unresolved eligible requests auto-approve after 24 hours. Notifications/outbox are persisted only; no external delivery provider is configured by this ticket. No chat, file sharing or frontend modules were implemented.

## Notifications and outbox (CU-BE-008)

Read [behavior and operations](docs/notifications/behavior.md), [credential-mail release gate](docs/notifications/credential-delivery-gate.md), [migration](docs/notifications/migration.md), [completion report](docs/notifications/cu-be-008-completion.md), and [backend exit gates](docs/governance/BACKEND-EXIT-GATES.md).

```sh
npm run test:notifications
npm run worker:notifications
```

The independent worker uses persisted leases/retries and stable provider idempotency keys. In-app records are available atomically with their business transaction. Ordinary email is disabled by default; configure an approved HTTPS/idempotent gateway explicitly. Existing credential-bearing email stays separate and best-effort pending approved key management. No mobile push, automatic retention period or new communications feature was added.

## API contract and readiness (CU-BE-009)

The [consolidated OpenAPI v0.9.0 candidate](docs/contracts/circleup-api-v0.9.0.json) covers **84 business operations plus two liveness aliases** verified against actual Express registration. Read the [operation inventory](docs/readiness/api-operation-inventory.md), [reconciliation notes](docs/readiness/contract-reconciliation.md), [MVP gaps](docs/readiness/mvp-inventory.md), [exit gates](docs/governance/BACKEND-EXIT-GATES.md) and [completion report](docs/readiness/cu-be-009-completion.md).

```sh
npm run openapi:generate
npm run openapi:validate
npm run test:contracts
```

Existing HTTP suites also validate actual responses against the consolidated contract. The six domain artifacts remain available with original operation IDs; unified method/path IDs map back through x-domain-operation-id. Each independent frontend should pin a reviewed artifact and generate its own client; no frontend or shared repository was created.

Full MVP backend readiness is not approved: chat, DMs and file sharing remain missing. The configured local circleup database was inspected, backed up, rehearsed and migrated after explicit authorization; see [local migration record](docs/database/local-development-migration-2026-10-25.md). Provider/KMS/retention/deployment gates remain open. CU-BE-010 is recommended as policy-gated workspace chat foundation, after review.

## Workspace chat — CU-BE-010

See [chat behavior and compatibility](docs/chat/cu-be-010.md), [REST contract](docs/contracts/circleup-api-v0.10.0.json), [socket events](docs/chat/events.v1.json), [migration review](docs/database/chat-migration.md) and [release gates](docs/governance/BACKEND-EXIT-GATES.md). `npm run test:all` runs all suites against isolated disposable local PostgreSQL databases and needs a local role able to create/drop those test databases. It does not migrate/reset the configured database. `npm run test:chat` exercises the seven-to-eight migration upgrade and real HTTP/websocket behavior.

Do not run the new code against the configured application database until migration eight has received a fresh target inspection/backup and controlled deployment. DMs, file transport and frontends are later tickets.

## Private DMs — CU-BE-011

Read [DM behavior and gates](docs/direct-messages/implementation.md), [REST v0.11.0](docs/contracts/circleup-api-v0.11.0.json), [socket catalog](docs/direct-messages/events.v1.json) and [migration nine](docs/direct-messages/migration.md). `npm run test:dm` exercises disposable eight-to-nine upgrades, real PostgreSQL/HTTP/sockets; `npm run test:all` preserves the full baseline. Neither migrates the configured database.

First-contact creation requires explicit approved DM_REQUESTS_PER_HOUR configuration; there is no production default. Reopening and staff evidence access remain fail-closed pending policy. Do not use DM routes on the configured target before migration nine receives the approved inspection/backup/rehearsal/deployment procedure. CU-BE-012 files and calling/frontends are not implemented here.

## CU-BE-014A.2-01 compatibility foundation

See the [implementation and validation report](docs/privacy/cu-be-014a201-completion.md). This bounded slice adds three zero-only internal fields/two CHECKs and lifecycle-aware authorization readers; no lifecycle execution or new public API is enabled. `LIFECYCLE_COMPATIBILITY_READS_ENABLED` defaults false. The new Prisma client requires the fourteen-migration schema at startup with either flag; do not run it against the currently configured thirteen-migration application database. Migration fourteen has only disposable-test authorization. Configured-local deployment requires its separately approved inspection/backup/restoration/rehearsal procedure; real privacy intake, execution, providers and later milestones stay gated.
