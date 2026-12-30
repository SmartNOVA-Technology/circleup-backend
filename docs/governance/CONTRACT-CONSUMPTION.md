# Cross-repo integration without a monorepo

1. Backend releases an immutable versioned OpenAPI artifact (`circleup-api-vX.Y.yaml`), generated from the implemented NestJS contract with CI schema/lint validation.
2. Each independent frontend pins the contract artifact version and generates its own typed client as a local build step or vendored generated output. No shared TypeScript source symlinks across repositories.
3. Consumer contract checks run in each repo. Backend CI compares generated contract to committed artifact; breaking changes require versioning/migration plan.
4. Customer endpoints and management endpoints have separate security schemes/audiences. Distinct cookie domains/token storage. Never put privileged secrets in frontend env or bundles.
5. Cross-repo release order: backend backwards-compatible release, management/user frontend rollouts, then removal of deprecated API contract only after safe migration.

## CU-BE-009 implemented artifact

The current review candidate is ../contracts/circleup-api-v0.9.0.json (OpenAPI JSON), with 84 business operations and 2 liveness aliases verified against runtime registration. The JSON format is machine-readable OpenAPI and replaces no frontend repository. Preserve the six domain JSON documents and their IDs; the unified document uses method/path IDs with x-domain-operation-id mappings. Publish/pin a reviewed immutable version plus hash before consumer adoption; this working-tree candidate is not a published release or full MVP freeze. Missing chat/DM/files and production gates remain in BACKEND-EXIT-GATES.md.
