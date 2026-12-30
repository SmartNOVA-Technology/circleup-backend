import { createHash } from 'node:crypto';
export const REVIEW_KINDS = [
  'CLOSURE_REVIEW',
  'DEACTIVATION_REVIEW',
  'EXPORT_REVIEW',
] as const;
export const CONTRACT_VERSION = 'CU-BE-014A.1/1';
export const REVIEW_NOTICE =
  'Your review request was received. No account or workspace change, export or deletion has been performed. Review availability and any next steps require separate approval.';
export function intentDigest(subject: string, kind: string) {
  return createHash('sha256')
    .update(JSON.stringify(['CU-BE-014A.1', '1', subject.toLowerCase(), kind]))
    .digest('hex');
}
