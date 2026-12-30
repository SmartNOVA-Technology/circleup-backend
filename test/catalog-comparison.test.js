import { it, expect } from 'vitest';
import {
  FILE_ALLOWLIST_SOURCE as source,
  FILE_ALLOWLIST_RESTORED as restored,
  assertConstraintEquivalent,
  normalizeConstraint,
  COMMENT_REPORT_STATUS_SOURCE,
  COMMENT_REPORT_STATUS_RESTORED,
} from '../scripts/database/catalog-comparison.mjs';
const row = (definition) => ({
  table_name: 'StoredFile',
  name: 'file_type_allowlist',
  contype: 'c',
  convalidated: true,
  condeferrable: false,
  condeferred: false,
  definition,
});
it('accepts only both exact independently verified file allowlist renderings', () => {
  expect(() =>
    assertConstraintEquivalent(row(source), row(restored)),
  ).not.toThrow();
  expect(normalizeConstraint(row(restored))).toEqual(row(source));
  expect(normalizeConstraint(normalizeConstraint(row(restored)))).toEqual(
    row(source),
  );
});
for (const [column, name, labels] of [
  [
    '"emailState"',
    'notification_email_state',
    [
      'LEGACY',
      'PENDING',
      'ACCEPTED',
      'SUPPRESSED',
      'DISABLED',
      'DEAD',
      'RETIRED',
      'INELIGIBLE',
    ],
  ],
  ['"inAppState"', 'notification_inapp_state', ['AVAILABLE', 'SUPPRESSED']],
  [
    'status',
    'outbox_status',
    ['PENDING', 'PROCESSING', 'RETRY', 'COMPLETED', 'DEAD'],
  ],
])
  it('preserves approved ' + name + ' exception', () => {
    const values = labels.map((v) => "'" + v + "'::character varying"),
      a =
        'CHECK (' +
        column +
        '::text = ANY (ARRAY[' +
        values.join(', ') +
        ']::text[]))',
      b =
        'CHECK (' +
        column +
        '::text = ANY (ARRAY[' +
        values.map((v) => v + '::text').join(', ') +
        ']))';
    const r = {
      ...row(a),
      table_name: name === 'outbox_status' ? 'OutboxEvent' : 'Notification',
      name,
    };
    expect(() =>
      assertConstraintEquivalent(r, { ...r, definition: b }),
    ).not.toThrow();
    expect(() =>
      assertConstraintEquivalent(r, {
        ...r,
        definition: b.replace(labels[0], 'UNAPPROVED'),
      }),
    ).toThrow();
  });
for (const [name, change] of [
  ['different MIME', (s) => s.replace("'image/jpeg'", "'image/jpg'")],
  ['additional extension', (s) => s.replace("'jpeg'", "'gif'")],
  ['weakened conjunction', (s) => s.replace(' AND ', ' OR ')],
  ['always true bypass', (s) => s.slice(0, -1) + ' OR true)'],
  ['changed NULL behavior', (s) => s.slice(0, -1) + ' OR extension IS NULL)'],
  [
    'bounded varchar cast',
    (s) => s.replace('::character varying', '::character varying(8)'),
  ],
  [
    'char trimming cast',
    (s) => s.replace('::character varying', '::character'),
  ],
  [
    'different collation',
    (s) => s.replace('extension::text', 'extension::text COLLATE "C"'),
  ],
  ['changed operator', (s) => s.replace(' = ANY', ' <> ALL')],
  ['unreviewed formatting', (s) => s.replace('CHECK (', 'CHECK ( ')],
])
  it('rejects ' + name, () =>
    expect(() =>
      assertConstraintEquivalent(row(source), row(change(restored))),
    ).toThrow(),
  );
for (const [name, change] of [
  ['validation', { convalidated: false }],
  ['deferral', { condeferrable: true }],
  ['table', { table_name: 'Other' }],
  ['constraint name', { name: 'other_allowlist' }],
])
  it('rejects changed constraint ' + name, () =>
    expect(() =>
      assertConstraintEquivalent(row(source), { ...row(restored), ...change }),
    ).toThrow(),
  );
it('does not normalize or ignore unrelated constraints', () => {
  const a = {
    ...row('CHECK (version>0)'),
    table_name: 'Unrelated',
    name: 'new_guard',
  };
  expect(normalizeConstraint(a)).toEqual(a);
  expect(() =>
    assertConstraintEquivalent(a, { ...a, definition: 'CHECK (version>=0)' }),
  ).toThrow();
});

const commentRow = (definition) => ({
  ...row(definition),
  table_name: 'TaskCommentReport',
  name: 'cu013_comment_report_status',
});
it('accepts only the two independently verified comment-report status definitions', () => {
  const a = commentRow(COMMENT_REPORT_STATUS_SOURCE),
    b = commentRow(COMMENT_REPORT_STATUS_RESTORED);
  expect(() => assertConstraintEquivalent(a, b)).not.toThrow();
  expect(normalizeConstraint(b)).toEqual(a);
  expect(normalizeConstraint(normalizeConstraint(b))).toEqual(a);
});
for (const [name, change] of [
  ['altered OPEN', (s) => s.replace("'OPEN'", "'PENDING'")],
  ['altered CLOSED', (s) => s.replace("'CLOSED'", "'RESOLVED'")],
  ['lowercase value', (s) => s.replace("'OPEN'", "'open'")],
  [
    'added status',
    (s) =>
      s.replace(
        "'CLOSED'::character varying::text",
        "'CLOSED'::character varying::text, 'OTHER'::text",
      ),
  ],
  ['changed operator', (s) => s.replace(' = ANY', ' <> ALL')],
  ['ALL instead of ANY', (s) => s.replace('ANY', 'ALL')],
  ['OR true', (s) => s.slice(0, -1) + ' OR true)'],
  ['NULL bypass', (s) => s.slice(0, -1) + ' OR status IS NULL)'],
  ['AND false', (s) => s.slice(0, -1) + ' AND false)'],
  [
    'bounded varchar',
    (s) => s.replace('::character varying', '::character varying(32)'),
  ],
  ['char cast', (s) => s.replace('::character varying', '::character')],
  [
    'unreviewed direct text',
    (s) => s.replace('::character varying::text', '::text'),
  ],
  ['input cast', (s) => s.replace('status::text', 'status::character varying')],
  ['collation', (s) => s.replace('status::text', 'status::text COLLATE "C"')],
  [
    'constant collation',
    (s) =>
      s.replace(
        "'OPEN'::character varying::text",
        '\'OPEN\'::character varying::text COLLATE "C"',
      ),
  ],
  ['unreviewed formatting', (s) => s.replace('CHECK (', 'CHECK ( ')],
])
  it('rejects comment-report ' + name, () =>
    expect(() =>
      assertConstraintEquivalent(
        commentRow(COMMENT_REPORT_STATUS_SOURCE),
        commentRow(change(COMMENT_REPORT_STATUS_RESTORED)),
      ),
    ).toThrow(),
  );
for (const [name, change] of [
  ['constraint type', { contype: 'f' }],
  ['validation', { convalidated: false }],
  ['deferrable', { condeferrable: true }],
  ['deferred', { condeferred: true }],
  ['table', { table_name: 'Unrelated' }],
  ['name', { name: 'another_check' }],
  ['extra metadata', { collation: 'C' }],
])
  it('rejects altered comment-report ' + name, () =>
    expect(() =>
      assertConstraintEquivalent(commentRow(COMMENT_REPORT_STATUS_SOURCE), {
        ...commentRow(COMMENT_REPORT_STATUS_RESTORED),
        ...change,
      }),
    ).toThrow(),
  );
it('does not recognize the status rendering under an unrelated constraint identity', () => {
  const a = {
      ...commentRow(COMMENT_REPORT_STATUS_SOURCE),
      table_name: 'Other',
      name: 'other_status',
    },
    b = { ...a, definition: COMMENT_REPORT_STATUS_RESTORED };
  expect(normalizeConstraint(b)).toEqual(b);
  expect(() => assertConstraintEquivalent(a, b)).toThrow();
});

import {
  PRIVACY_REVIEW_KIND_SOURCE,
  PRIVACY_REVIEW_KIND_RESTORED,
} from '../scripts/database/catalog-comparison.mjs';
const privacyRow = (definition) => ({
  ...row(definition),
  table_name: 'PrivacyReviewRequest',
  name: 'privacy_review_kind',
});
it('accepts only both independently verified privacy-review kind definitions', () => {
  const a = privacyRow(PRIVACY_REVIEW_KIND_SOURCE),
    b = privacyRow(PRIVACY_REVIEW_KIND_RESTORED);
  expect(() => assertConstraintEquivalent(a, b)).not.toThrow();
  expect(normalizeConstraint(b)).toEqual(a);
  expect(normalizeConstraint(normalizeConstraint(b))).toEqual(a);
});
for (const [name, change] of [
  ['altered closure', (s) => s.replace("'CLOSURE_REVIEW'", "'CLOSURE'")],
  [
    'altered deactivation',
    (s) => s.replace("'DEACTIVATION_REVIEW'", "'DEACTIVATE'"),
  ],
  ['altered export', (s) => s.replace("'EXPORT_REVIEW'", "'EXPORT'")],
  ['lowercase', (s) => s.replace("'CLOSURE_REVIEW'", "'closure_review'")],
  [
    'extra kind',
    (s) =>
      s.replace(
        "'EXPORT_REVIEW'::character varying::text",
        "'EXPORT_REVIEW'::character varying::text, 'OTHER'::text",
      ),
  ],
  ['operator', (s) => s.replace(' = ANY', ' <> ALL')],
  ['ALL', (s) => s.replace('ANY', 'ALL')],
  ['OR true', (s) => s.slice(0, -1) + ' OR true)'],
  ['AND false', (s) => s.slice(0, -1) + ' AND false)'],
  ['NULL bypass', (s) => s.slice(0, -1) + ' OR kind IS NULL)'],
  [
    'bounded varchar',
    (s) => s.replace('::character varying', '::character varying(32)'),
  ],
  ['char cast', (s) => s.replace('::character varying', '::character')],
  ['direct text', (s) => s.replace('::character varying::text', '::text')],
  ['input cast', (s) => s.replace('kind::text', 'kind::character varying')],
  ['collation', (s) => s.replace('kind::text', 'kind::text COLLATE "C"')],
  [
    'constant collation',
    (s) =>
      s.replace(
        "'CLOSURE_REVIEW'::character varying::text",
        '\'CLOSURE_REVIEW\'::character varying::text COLLATE "C"',
      ),
  ],
  ['formatting', (s) => s.replace('CHECK (', 'CHECK ( ')],
])
  it('rejects privacy kind ' + name, () =>
    expect(() =>
      assertConstraintEquivalent(
        privacyRow(PRIVACY_REVIEW_KIND_SOURCE),
        privacyRow(change(PRIVACY_REVIEW_KIND_RESTORED)),
      ),
    ).toThrow(),
  );
for (const [name, change] of [
  ['type', { contype: 'f' }],
  ['validation', { convalidated: false }],
  ['deferrable', { condeferrable: true }],
  ['deferred', { condeferred: true }],
  ['table', { table_name: 'Other' }],
  ['name', { name: 'other_kind' }],
  ['case-sensitive table', { table_name: 'privacyreviewrequest' }],
  ['extra collation metadata', { collation: 'C' }],
  ['column type metadata', { column_type: 'character(32)' }],
])
  it('rejects changed privacy constraint ' + name, () =>
    expect(() =>
      assertConstraintEquivalent(privacyRow(PRIVACY_REVIEW_KIND_SOURCE), {
        ...privacyRow(PRIVACY_REVIEW_KIND_RESTORED),
        ...change,
      }),
    ).toThrow(),
  );
it('rejects unvalidated metadata even when both privacy definitions carry it', () =>
  expect(() =>
    assertConstraintEquivalent(
      { ...privacyRow(PRIVACY_REVIEW_KIND_SOURCE), convalidated: false },
      { ...privacyRow(PRIVACY_REVIEW_KIND_RESTORED), convalidated: false },
    ),
  ).toThrow());
it('does not normalize privacy kind expressions under an unrelated identity', () => {
  const a = {
      ...privacyRow(PRIVACY_REVIEW_KIND_SOURCE),
      table_name: 'Other',
      name: 'other_kind',
    },
    b = { ...a, definition: PRIVACY_REVIEW_KIND_RESTORED };
  expect(normalizeConstraint(b)).toEqual(b);
  expect(() => assertConstraintEquivalent(a, b)).toThrow();
});
