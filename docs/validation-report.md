# CU-BE-001 validation report

Foundation implemented; full ticket remains gated on the missing approved v3.2 handoff and consolidated schema. See foundation-status.md.

## Changes

Added src/config, common, database, health, and 12 empty domain modules; Prisma configuration and provider-only schema; explicit blocked seed command and Argon2id helper; Docker Compose, environment template, strict TypeScript, ESLint/Prettier, tests, npm lockfile, CI and local setup documentation. Extended existing .gitignore. Original starter received Markdown formatting only. Local .env has generated credentials, is mode 0600 and is ignored. Generated Prisma client and dist are ignored.

## Executed commands and outcomes

- npm init -y; npm install --save-exact / npm install -D --save-exact: dependencies installed and pinned. Initial audit findings addressed by current Vitest/ESLint and Multer 2.5.0 override. Override should be revisited when Nest updates its transitive dependency.
- docker compose up -d --wait: PostgreSQL 17.7 healthy. Container remains running for local development.
- npm run prisma:format: passed.
- npm run prisma:validate: passed for the provider/generator-only skeleton.
- npm run prisma:generate: passed with installed Prisma 7.10.1.
- npm run build and npm run typecheck: passed.
- npm run lint and npm run format:check: passed.
- npm test: 8 passed. HTTP integration tests override DatabaseService; these are not database integration tests.
- TEST_DATABASE_URL supplied from ignored local environment, npm run test:integration: 1 passed against real Docker PostgreSQL through Prisma.
- Production node dist/main.js on temporary port 31009, real PostgreSQL, GET /api/v1/health: passed; process stopped afterward.
- npm run seed:super-admin: disabled, no writes performed. Enabled mode deliberately fails closed pending the staff schema.
- npm audit: zero reported vulnerabilities.

Initial configuration test caught a malformed URL escaping validation; URL refinements now safely reject malformed input. Initial formatting check caught a formatting issue; corrected and final check passed. CI YAML was created; remote GitHub Actions execution has not been observed.

No relationships, constraints or canonical schema errors can be assessed without the supplied schema. No migrations generated. No functional staff seed, MFA flow or business endpoints implemented. Next: CU-BE-002 with the canonical handoff; CU-BE-004 completes staff bootstrap/authentication.

## Exact installed direct dependency versions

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
