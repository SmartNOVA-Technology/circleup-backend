# CU-BE-001 scope and blockers

Read: CircleUp-Backend-CODEX-START.md and the user's CU-BE-001 request. No v3.2 handoff package was present in the repository or supplied attachment.

Missing canonical inputs: communications/00-INDEX.md, communications/06-THREE-REPO-CODEX.md, governance/LOCKED-RULES.md, governance/RELEASE-GATES.md, approved authorization/PII policies, API contracts and consolidated Prisma schema. Canonical documents cannot be copied or reviewed until provided.

Scope discrepancy: starter assigns schema work to CU-BE-002 and staff bootstrap to CU-BE-004; the latest explicit user request asks for preparation in CU-BE-001. Foundation configuration, hashing and a fail-closed seed command are supplied now. No domain behavior is inferred.

No schema relationships or constraints can be audited without the supplied consolidated schema. No migrations created. The idempotent SUPER_ADMIN database seed remains blocked; it must atomically create an absent staff identity, avoid overwriting existing credentials, and persist approved first-login security flags. Password rotation and verified MFA must gate staff access when authentication is implemented.

Next recommended ticket: CU-BE-002, obtain canonical handoff, review/fix consolidated schema minimally, generate Prisma client and reviewed initial migration, and run real PostgreSQL relationship/constraint tests. CU-BE-004 then completes bootstrap and staff authentication.
