# Release gates (blocking)

- [ ] `prisma validate`, `prisma generate` and migrations succeed with chosen pinned version.
- [ ] Foreign keys, partial unique indexes, one-active-owner guarantee, workspace tenant isolation validated in PostgreSQL with integration tests.
- [ ] All API routes implemented with explicit DTOs and auth/role checks, OpenAPI regenerated and diff-reviewed; no drift versus generated clients.
- [ ] Registration/verification, token rotation, MFA enforcement, staff seed idempotency and password rotation tested.
- [ ] API rejects role spoofing, cross-workspace IDOR, non-assignee status updates and collaborator overreach.
- [ ] Claim race yields exactly one assignee; reject-vs-24h-job race never auto-approves a rejected request; idempotent notification/outbox processing.
- [ ] Soft-delete, restore, audit and plan progress calculations tested; retention/anonymization policies specified.
- [ ] Accessible responsive web/mobile flows, secure credential storage, request error and loading states tested.
- [ ] Production secrets secured, backup restore drill, logging redaction, legal retention/NDPA review and privacy notices signed off.
- [ ] Independent CI passes for all three repositories and deployed cross-system E2E smoke tests pass.

## Evidence update through CU-BE-008

See [backend exit-gate register](BACKEND-EXIT-GATES.md) for executed local evidence and remaining production blockers. The inbox/outbox and implemented domain/auth contracts have local test evidence; live provider acceptance/delivery, credential-bearing mail durability/key management, retention/legal/backup sign-off, worker operations and unimplemented product/client scope remain separate gates. Do not interpret passing local checks as full product release approval.

## CU-BE-009 readiness boundary

The updated BACKEND-EXIT-GATES.md now records status/evidence, remaining work and separate backend/frontend/production impact for each issue. The implemented contract is reconciled, not the full MVP backend. Approved chat, DMs and file sharing are still unimplemented; calling is v1.1. A read-only configured-local database check reports seven migrations pending, while disposable migration tests pass. No checklist item should be treated as closed by contract generation alone.
