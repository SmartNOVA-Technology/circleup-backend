# CircleUp Backend Codex Transfer Package

This folder is designed to be copied **into the root of your existing `circleup-backend` Git repository**. It contains only instruction/reference documents, not a prebuilt application.

**Instructions (Mac):** Extract ZIP, open the extracted `CircleUp-Backend-Ready-for-Codex` folder, then copy its `CODEX-START.md`, `README-FIRST.md`, and `docs/` folder into the backend repository root. Keep your existing source files.

Example (adapt paths):
```bash
cp -R ~/Downloads/CircleUp-Backend-Ready-for-Codex/docs /path/to/circleup-backend/
cp ~/Downloads/CircleUp-Backend-Ready-for-Codex/CODEX-START.md /path/to/circleup-backend/
cp ~/Downloads/CircleUp-Backend-Ready-for-Codex/README-FIRST.md /path/to/circleup-backend/
```

Run Codex from backend repo root: `Read CODEX-START.md and docs/governance/LOCKED-RULES.md, then implement CU-BE-001 only.`

DO NOT copy reference Prisma schema over existing `prisma/schema.prisma` without validation. Source of truth is latest approved rule docs; unresolved items are not silently approved. Do not commit `.env` secrets.
