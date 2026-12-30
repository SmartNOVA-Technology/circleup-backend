# Outstanding before full code freeze or launch

1. Pin exact versions of Node, NestJS, Prisma, Next.js, Expo; confirm Prisma 6 vs 7 datasource syntax before validation.
2. Verify all relation/enum types in v2.9 schema against actual Prisma CLI. No successful validation claimed.
3. Invitation expiry and file attachment max bytes/types need explicit business sign-off; 7-day expiry is only proposed.
4. Complete detailed API DTOs, standard pagination, exception models and generated OpenAPI in backend.
5. Staff permission boundaries, MFA recovery factors, break-glass procedures and data-access authorization require implementation-level security review.
6. Data retention, backup key management, breach response, legal exceptions and Nigerian privacy counsel operational sign-off.
7. Decide base domains, app identifiers, push/email providers, CI hosting and environment secret stores.
8. Security review for comments/uploads (malware scan, object ACLs, signed URLs and no private metadata leakage).

## Chat feature pending choices
- Message retention/erasure and backup behavior; whether new members see earlier messages; author edit/delete window; moderation/report handling; chat size/rate limits; notification previews; WebSocket implementation choice. Validate legal basis and privacy before real users.

## CU-BE-009 evidence update

Backend Node/Nest/Prisma are now pinned, the working 40-model schema is validated and seven migrations are verified on disposable PostgreSQL; the original reference draft and older static checklist above remain historical. Implemented REST contracts are consolidated and tested, with frontend generation/deployed integration still unexecuted. The configured local application database remains seven migrations behind. Consult BACKEND-EXIT-GATES.md for current backend/frontend/launch impact; expiry, communications policy, provider/KMS/retention, recovery, proxy/rate-limit and lifecycle decisions remain open. Voice/video stay v1.1, not MVP 1.0 blockers.

## Subsequent authorized local database initialization

The local seven-pending-migration observation above is now resolved after explicit user authorization, development-target inspection, private backup, restored-copy rehearsal and reviewed migrate deploy. See ../database/local-development-migration-2026-10-25.md. Production migration/rollback, provider/key/policy and missing-MVP gates remain open. No reset or seed was run.
