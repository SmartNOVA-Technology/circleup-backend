import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { format } from 'prettier';
async function writeMarkdown(path, value) {
  writeFileSync(path, await format(value, { parser: 'markdown' }));
}
const source = readFileSync('prisma/schema.prisma', 'utf8');
const models = [...source.matchAll(/^model (\w+) \{\n([\s\S]*?)^\}/gm)].map(
  ([, name, body]) => ({
    name,
    fields: body
      .split('\n')
      .map((line) => line.trim())
      .filter(
        (line) => line && !line.startsWith('//') && !line.startsWith('@@'),
      )
      .map((line) => {
        const [, name, type, attributes] = line.match(/^(\w+)\s+(\S+)\s*(.*)$/);
        return { name, type, attributes };
      }),
  }),
);
const names = new Set(models.map((m) => m.name));
const scalar = (f) => !names.has(f.type.replace(/[?\[\]]/g, ''));
mkdirSync('docs/database', { recursive: true });
let schema =
  '# Implemented domain schema\n\nGenerated from prisma/schema.prisma by npm run db:docs. SQL-only constraints are documented in integrity.md and the versioned migration.\n\nThe implemented models preserve customer User/Profile, per-workspace roles and independent staff identities. Customer and staff boundaries remain separate. See the backend exit-gate register for implemented routes and release limitations.\n\n';
let pii =
  '# Field-level PII register\n\nGenerated inventory of every scalar/enum field in the implemented schema. Classifications are conservative engineering handling requirements, not a legal retention policy. No personal data, content, tokens, hashes, object keys or linked identifiers belong in operational logs.\n\nAccess: customer identity/security fields are restricted to customer auth/account operations; Profile display fields require privacy-aware serializers. Workspace content requires current membership; DM content requires participation and current delivery policy. Staff credentials/MFA/session fields use the independent management audience. Audit/legal data needs purpose-bound permissions and audited access. The approved v3.7 moderation exception is limited to an existing report case and exact item/version, live privileged staff MFA, explicit purpose and immutable access audit; no general private inbox or file access. BR-MOD-008 customer appeals expose only involved-party metadata and own appeal status.\n\nRetention and erasure windows, legal bases and backup expiry remain unresolved in the approved handoff; there are no invented TTL defaults. Restrict FKs preserve history; pseudonymization/erasure orchestration and lawful exceptions require later implementation. Credentials are hashes, TOTP material must be KMS encrypted, files remain private and scan-gated. Synthetic test values are never production seed data.\n\n| Model.field | Type | Classification / handling |\n| --- | --- | --- |\n';
function classify(m, f) {
  const n = f.name;
  if (['lifecycleVersion', 'authorizationGeneration'].includes(n))
    return 'Restricted linkable compatibility metadata; internal authorization use only, zero-fenced in A.2-01; never public DTOs, events or logs; no retention policy implied';
  if (m.name === 'PrivacyReviewRequest')
    return /Digest|clientRequestId/.test(n)
      ? 'Restricted linkable intake idempotency/fingerprint; server use only, never return or log; no invented expiry or permanent retention approval'
      : /Id$|^id$/.test(n)
        ? 'Linkable customer intake/audit identity; self-subject scope only, no new staff access; minimize responses, never operational logs'
        : 'Restricted non-executing review receipt metadata; self-only projection, no execution/compliance claim; legal retention/disposal pending';

  if (/Sha256$/.test(n))
    return 'Sensitive content fingerprint; linkable correlation data, never return or log';
  if (n === 'objectVersion')
    return 'Restricted immutable private storage version; never return or log';
  if (n === 'leaseToken')
    return 'Restricted worker fencing capability; never expose or log';
  if (
    /^(Moderation|TaskCommentReport)/.test(m.name) &&
    /reason|rationale/i.test(n)
  )
    return 'Restricted report/appeal evidence text; purpose-bound privileged case access only; never generic logs, events, notifications or counterpart responses';
  if (/^(Moderation|TaskCommentReport)/.test(m.name) && /Id$/.test(n))
    return 'Restricted linkable case/party/reviewer identifier; minimum involved-party projection or audited purpose-bound staff access only';
  if (n === 'clientCommentId')
    return 'Client-provided discussion idempotency reference; account scoped, minimize and never log';
  if (n === 'clientUploadId')
    return 'Client-provided idempotency reference; account scoped, minimize and never log';
  if (n === 'initialFileIds')
    return 'Immutable linkable file receipt; private history/context authorization required';
  if (m.name === 'FileQuota')
    return 'Restricted customer storage-usage/accounting metadata; own-account access only';
  if (m.name === 'AuthRateLimit' && n === 'bucketKey')
    return 'Pseudonymous keyed security bucket; never raw email/IP, restricted security use';
  if (/passwordHash|refreshTokenHash|tokenHash|codeHash/.test(n))
    return 'Restricted credential hash; never return or log';
  if (n === 'encryptedSecret')
    return 'Restricted MFA secret; external KMS encryption, never return or log';
  if (n === 'publicKeyCredential')
    return 'Restricted authentication metadata; no private keys';
  if (/email/i.test(n))
    return n.endsWith('At')
      ? 'Account verification metadata; restricted'
      : 'Direct contact identifier; restricted, normalize for identity matching';
  if (/displayName|givenName|familyName/.test(n))
    return 'Direct personal identity; privacy-aware Profile display only';
  if (
    /text|body|rationale|description|requestMessage|reviewReason|reason|originalName|originalFilename|authorityRef|^name$|^title$/i.test(
      n,
    )
  )
    return 'Sensitive free text or filename; may contain arbitrary personal data';
  if (/metadata|safePayload|safeMetadata|publicKey/i.test(n))
    return 'Potentially sensitive structured data; field allowlist/minimization required';
  if (/ObjectKey|objectKey|storageKey/.test(n))
    return 'Private storage identifier; authorization and signed URLs, never expose raw';
  if (n === 'pairKey')
    return 'Linkable unordered customer pair; private relationship metadata';
  if (n === 'deviceLabel')
    return 'Potential direct/device identifier; restricted';
  if (/Id$/.test(n) || n === 'id')
    return 'Linkable record/person/context identifier; scoped access only';
  if (/locale|timeZone/.test(n))
    return 'Personal preference/location inference; scoped Profile access';
  if (m.name.startsWith('Management'))
    return 'Restricted staff security/activity metadata';
  if (m.name === 'LegalHold' || m.name === 'ErasureRequest')
    return 'Restricted legal/privacy workflow metadata';
  if (/At$/.test(n) || n === 'joinedAt')
    return 'Linkable activity timestamp; scoped access, no retention default';
  return 'Linkable state/preference/technical metadata; scoped access';
}
let erd = 'flowchart LR\n';
for (const model of models) {
  erd += `  ${model.name}["${model.name}"]\n`;
  schema += `## ${model.name}\n\n| Field | Type | Constraints / relation |\n| --- | --- | --- |\n`;
  for (const field of model.fields) {
    schema += `| ${field.name} | ${field.type} | ${field.attributes.replaceAll('|', '\\|')} |\n`;
    if (scalar(field))
      pii += `| ${model.name}.${field.name} | ${field.type} | ${classify(model, field)} |\n`;
    else if (field.attributes.includes('fields:')) {
      const target = field.type.replace('?', '');
      const fields =
        field.attributes.match(/fields: \[([^\]]+)\]/)?.[1] ?? field.name;
      erd += `  ${model.name} -->|"${fields}"| ${target}\n`;
    }
  }
  schema += '\n';
}
await writeMarkdown('docs/database/schema.md', schema);
await writeMarkdown('docs/database/pii-register.md', pii);
writeFileSync('docs/database/erd.mmd', erd);
await writeMarkdown(
  'docs/database/erd.md',
  '# Database relationship diagram\n\nGenerated from the implemented Prisma relations. Arrows point from referencing model to referenced model and label the foreign-key fields; they describe data relationships, not authorization grants. See schema.md for nullability and uniqueness and integrity.md for SQL-only rules.\n\n```mermaid\n' +
    erd +
    '```\n',
);
console.log(
  `Generated schema, ERD and field-level PII inventory for ${models.length} models`,
);
