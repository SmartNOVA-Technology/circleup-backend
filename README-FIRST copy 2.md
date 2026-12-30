# CircleUp CU-BE-013 — Codex handoff

Approved policies: task discussions, platform reporting/moderation role boundaries, appeal handling, scope-limited evidence and outstanding privacy/retention gates.

Copy:
- `docs/governance/CU-BE-013-LOCKED-POLICY-v3.7.md` → matching path in `circleup-backend`
- `docs/implementation/CU-BE-013-CODEX-PROMPT.md` → matching path in `circleup-backend`

Do not overwrite pre-existing LOCKED-RULES.md or other governance records. Cross-reference these new uniquely named CU-TDISC/CU-MOD/CU-APPEAL/CU-PRIV identifiers in the canonical governance index.

Before CU-BE-013 testing against configured local DB, migrations 9 and 10 need a separately approved controlled deployment; disposable test DBs can be used by this ticket without changing that target.

Last reported baseline: 318 tests, 50 Prisma models, ten versioned migrations; these are Codex-reported figures, not independently checked here.
