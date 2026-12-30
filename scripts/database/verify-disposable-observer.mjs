import assert from 'node:assert/strict';
import {
  decodePostgresProcess,
  permanentCandidate,
  readPostgresProcess,
} from './disposable-readiness.mjs';

// Called only by operation-owned disposable orchestration, before source preflight.
export async function verifyDisposableObserver({
  execute,
  container,
  observe,
  connectIdentity,
  expected,
  identity,
}) {
  const observation = await observe();
  assert(permanentCandidate(observation, expected));
  // Intentional negative probe reproduces the documented default-root failure.
  const denied = await execute([
    'exec',
    container,
    'readlink',
    '--verbose',
    '/proc/1/exe',
  ]);
  const pid = await execute([
    'exec',
    '--user',
    '999:999',
    container,
    'head',
    '-n',
    '1',
    '/var/lib/postgresql/data/postmaster.pid',
  ]);
  assert.notEqual(
    denied.status,
    0,
    'Expected pinned-container cross-UID restriction',
  );
  assert.match(denied.stderr, /Permission denied/);
  assert.equal(pid.status, 0);
  assert.throws(
    () => decodePostgresProcess(denied, pid),
    /Executable probe failed/,
  );
  const process = await readPostgresProcess(execute, container);
  assert.equal(
    process.processExecutable,
    '/usr/lib/postgresql/17/bin/postgres',
  );
  assert.equal(process.postmasterPid, '1');
  for (const key of ['containerId', 'volumeName', 'imageId', 'operationId'])
    assert.throws(() =>
      permanentCandidate(observation, { ...expected, [key]: 'foreign' }),
    );
  const first = await connectIdentity(),
    second = await connectIdentity();
  assert.deepEqual(first, identity);
  assert.deepEqual(second, first);
  assert.equal(first.recovery, false);
  return {
    rootDenialReproduced: true,
    failedExecutableNotMasked: true,
    postgresUidProcessVerified: true,
    permanentPidOne: true,
    ownershipNegativeCases: 4,
    independentAuthenticatedFollowups: 2,
    stableIdentity: true,
  };
}
