import { spawnSync } from 'node:child_process';
// Suites assert database-wide counts and need their own migration-upgrade fixtures.
// Never share their database or auth-rate state concurrently.
const commands = [
  [
    'npx',
    [
      'vitest',
      'run',
      'test/foundation.test.js',
      'test/customer-auth.unit.test.js',
      'test/management-auth.unit.test.js',
      'test/contracts.test.js',
      'test/catalog-comparison.test.js',
      'test/lifecycle.unit.test.js',
      'test/disposable-readiness.test.js',
      'test/ownership-preparation.unit.test.js',
      'test/ownership-decline.unit.test.js',
      'test/fingerprint-projection.test.js',
    ],
  ],
  ...[
    '--connection',
    '--auth',
    '--management',
    '--workspace',
    '--plans',
    '--assistance',
    '--notifications',
    '--chat',
    '--dm',
    '--files',
    '--domain',
    '--moderation',
    '--timestamps',
    '--privacy',
    '--foundation',
    '--ownership-preparation',
    '--ownership-decline',
    '--fingerprint-projection',
  ].map((flag) => ['node', ['scripts/database/run-domain-tests.mjs', flag]]),
];
for (const [cmd, args] of commands) {
  const result = spawnSync(cmd, args, { stdio: 'inherit', env: process.env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
