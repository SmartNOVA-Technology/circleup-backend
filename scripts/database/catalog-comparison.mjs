import assert from 'node:assert/strict';

export const FILE_ALLOWLIST_SOURCE =
  "CHECK ((extension::text = ANY (ARRAY['jpg'::character varying, 'jpeg'::character varying]::text[])) AND \"claimedMime\"::text = 'image/jpeg'::text OR extension::text = 'png'::text AND \"claimedMime\"::text = 'image/png'::text OR extension::text = 'webp'::text AND \"claimedMime\"::text = 'image/webp'::text OR extension::text = 'pdf'::text AND \"claimedMime\"::text = 'application/pdf'::text OR extension::text = 'docx'::text AND \"claimedMime\"::text = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'::text OR extension::text = 'xlsx'::text AND \"claimedMime\"::text = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'::text OR extension::text = 'txt'::text AND \"claimedMime\"::text = 'text/plain'::text)";
export const FILE_ALLOWLIST_RESTORED =
  "CHECK ((extension::text = ANY (ARRAY['jpg'::character varying::text, 'jpeg'::character varying::text])) AND \"claimedMime\"::text = 'image/jpeg'::text OR extension::text = 'png'::text AND \"claimedMime\"::text = 'image/png'::text OR extension::text = 'webp'::text AND \"claimedMime\"::text = 'image/webp'::text OR extension::text = 'pdf'::text AND \"claimedMime\"::text = 'application/pdf'::text OR extension::text = 'docx'::text AND \"claimedMime\"::text = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'::text OR extension::text = 'xlsx'::text AND \"claimedMime\"::text = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'::text OR extension::text = 'txt'::text AND \"claimedMime\"::text = 'text/plain'::text)";

export const COMMENT_REPORT_STATUS_SOURCE =
  "CHECK (status::text = ANY (ARRAY['OPEN'::character varying, 'CLOSED'::character varying]::text[]))";
export const COMMENT_REPORT_STATUS_RESTORED =
  "CHECK (status::text = ANY (ARRAY['OPEN'::character varying::text, 'CLOSED'::character varying::text]))";

export const PRIVACY_REVIEW_KIND_SOURCE =
  "CHECK (kind::text = ANY (ARRAY['CLOSURE_REVIEW'::character varying, 'DEACTIVATION_REVIEW'::character varying, 'EXPORT_REVIEW'::character varying]::text[]))";
export const PRIVACY_REVIEW_KIND_RESTORED =
  "CHECK (kind::text = ANY (ARRAY['CLOSURE_REVIEW'::character varying::text, 'DEACTIVATION_REVIEW'::character varying::text, 'EXPORT_REVIEW'::character varying::text]))";

// Exact reviewed PostgreSQL 17 expression renderings only. Preserve every other
// row property; full-catalog comparison must still check columns, collations,
// constraint validity/deferral, indexes, triggers and functions independently.
export function normalizeConstraint(row) {
  if (
    row.table_name === 'PrivacyReviewRequest' &&
    row.name === 'privacy_review_kind'
  ) {
    assert(
      row.contype === 'c' &&
        row.convalidated === true &&
        row.condeferrable === false &&
        row.condeferred === false,
      'Unreviewed privacy-review CHECK metadata',
    );
    assert(
      row.definition === PRIVACY_REVIEW_KIND_SOURCE ||
        row.definition === PRIVACY_REVIEW_KIND_RESTORED,
      'Unreviewed privacy-review kind expression',
    );
    return { ...row, definition: PRIVACY_REVIEW_KIND_SOURCE };
  }

  if (
    row.table_name === 'TaskCommentReport' &&
    row.name === 'cu013_comment_report_status'
  ) {
    assert(
      row.definition === COMMENT_REPORT_STATUS_SOURCE ||
        row.definition === COMMENT_REPORT_STATUS_RESTORED,
      'Unreviewed TaskCommentReport status expression',
    );
    return { ...row, definition: COMMENT_REPORT_STATUS_SOURCE };
  }

  if (row.table_name === 'StoredFile' && row.name === 'file_type_allowlist') {
    assert(
      row.definition === FILE_ALLOWLIST_SOURCE ||
        row.definition === FILE_ALLOWLIST_RESTORED,
      'Unreviewed StoredFile file allowlist expression',
    );
    return { ...row, definition: FILE_ALLOWLIST_SOURCE };
  }
  const specs = {
    'Notification.notification_email_state': [
      '"emailState"',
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
    'Notification.notification_inapp_state': [
      '"inAppState"',
      ['AVAILABLE', 'SUPPRESSED'],
    ],
    'OutboxEvent.outbox_status': [
      'status',
      ['PENDING', 'PROCESSING', 'RETRY', 'COMPLETED', 'DEAD'],
    ],
  };
  const spec = specs[row.table_name + '.' + row.name];
  if (!spec) return row;
  const [column, labels] = spec,
    values = labels.map((v) => "'" + v + "'::character varying");
  const source =
    'CHECK (' +
    column +
    '::text = ANY (ARRAY[' +
    values.join(', ') +
    ']::text[]))';
  const restored =
    'CHECK (' +
    column +
    '::text = ANY (ARRAY[' +
    values.map((v) => v + '::text').join(', ') +
    ']))';
  assert(
    row.definition === source || row.definition === restored,
    'Unexpected CHECK expression shape',
  );
  return { ...row, definition: source };
}
export function assertConstraintEquivalent(source, restored) {
  assert.deepEqual(normalizeConstraint(source), normalizeConstraint(restored));
}
