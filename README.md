# CircleUp backend

Independent NestJS API for SmartNova Vertex Technologies. CU-BE-001 foundation only; no business endpoints, authentication flows or migrations.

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

Development loads `.env` through Nest config. Production must inject validated environment variables and use PostgreSQL TLS as appropriate through connection URL options. Startup never seeds users. Configure explicit comma-separated CORS origins, without trailing slashes; wildcard origins are rejected. HTTP API versions use the URI prefix `/api/v1`; future versions require an explicit contract change. Unknown DTO fields are rejected. Logs contain operational event fields only, never request bodies, headers, URLs, exception objects or credentials. Correlation IDs must be 1–64 ASCII letters, digits, underscores or hyphens; otherwise the server generates a UUID.

## Schema and release gate

The supplied starter references a v3.2 handoff package that is absent. `prisma/schema.prisma` contains only provider/generator configuration, not the consolidated business schema. Formatting/validation of this skeleton does not establish domain-schema correctness. Do not run migrations or invent User/Profile/WorkspaceMember/ManagementStaff models. Copy and review the canonical specs when supplied. The Prisma client uses a bounded PostgreSQL adapter pool and verifies connectivity at startup. Domain models remain gated on the approved schema.

Module boundaries are in `src/modules`. Customer identity and staff identity remain separate. Modules contain no business controllers or authorization assumptions.

## SUPER_ADMIN bootstrap

`npm run seed:super-admin` is an explicit fail-closed command. Disabled mode performs no writes. Enabled mode refuses to proceed until the approved ManagementStaff model exists. The Argon2id hashing utility is ready and tested. Actual idempotent database creation, mandatory first-login password rotation and verified MFA enrollment belong to CU-BE-004 after schema approval; no fake authentication flow is supplied. Never place credentials in source control or logs.

## Tests and CI

`npm test` builds production TypeScript and runs configuration, password, logger and HTTP integration tests with a mocked DatabaseService. The real PostgreSQL test is skipped unless TEST_DATABASE_URL is set. CI supplies PostgreSQL and runs that test separately. No domain migration or domain database test exists yet.

See [foundation status](docs/foundation-status.md) for missing inputs and remaining gates.
