import assert from 'node:assert/strict';

// Startup polling only: never retry a failed restore, catalog or migration gate.
export function permanentCandidate(observation, expected) {
  for (const key of ['containerId', 'volumeName', 'imageId', 'operationId'])
    assert.equal(observation[key], expected[key], `Disposable ${key} changed`);
  assert(observation.running, 'Disposable container stopped during startup');
  assert(
    observation.loopbackOnly,
    'Disposable listener must remain loopback only',
  );
  assert(!observation.originalMounted, 'Original volume must never be mounted');
  return (
    observation.initializationComplete === true &&
    observation.processExecutable === '/usr/lib/postgresql/17/bin/postgres' &&
    observation.postmasterPid === '1'
  );
}
export async function waitForPermanentPostgres({
  observe,
  connectIdentity,
  expected,
  onAttempt = () => {},
  attempts = 100,
  intervalMs = 100,
  pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  assert(Number.isInteger(attempts) && attempts >= 2 && attempts <= 300);
  assert(Number.isInteger(intervalMs) && intervalMs >= 1 && intervalMs <= 1000);
  let first;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const observation = await observe();
    const candidate = permanentCandidate(observation, expected);
    let identity, connectionError;
    if (candidate) {
      try {
        identity = await connectIdentity();
      } catch (error) {
        connectionError = error.code ?? 'CONNECTION_UNAVAILABLE';
      }
      if (identity) {
        assert.equal(identity.database, 'postgres');
        assert.equal(identity.role, 'circleup');
        assert(identity.version.startsWith('17.7'));
        assert.equal(identity.recovery, false);
        assert(/^\d+$/.test(identity.cluster));
        assert.notEqual(identity.cluster, '7700377417857826854');
        assert(identity.startedAt && identity.port === 5432);
        if (first)
          assert.deepEqual(
            identity,
            first,
            'Permanent server identity changed',
          );
      }
    }
    onAttempt({ attempt, candidate, identity, connectionError });
    if (candidate && identity && first) return identity;
    // A follow-up must be a distinct authenticated connection in a later poll.
    first = candidate && identity ? identity : undefined;
    if (attempt < attempts) await pause(intervalMs);
  }
  throw new Error(
    `Permanent disposable PostgreSQL not stably ready after ${attempts} polls`,
  );
}

// Decode independent command results; a later successful PID read cannot mask
// a failed executable read. Only a single Linux line per field is supported.
export function decodePostgresProcess(executableResult, pidResult) {
  assert.equal(executableResult?.status, 0, 'Executable probe failed');
  assert.equal(pidResult?.status, 0, 'PID probe failed');
  assert(
    typeof executableResult.stdout === 'string' &&
      /^\/usr\/lib\/postgresql\/17\/bin\/postgres\n?$/.test(
        executableResult.stdout,
      ),
    'Unexpected or malformed PostgreSQL executable',
  );
  assert(
    typeof pidResult.stdout === 'string' && /^1\n?$/.test(pidResult.stdout),
    'Missing or malformed permanent PostgreSQL PID',
  );
  return {
    processExecutable: executableResult.stdout.trim(),
    postmasterPid: pidResult.stdout.trim(),
  };
}
export async function readPostgresProcess(execute, container) {
  assert(typeof container === 'string' && /^[a-zA-Z0-9_-]+$/.test(container));
  for (const flag of ['-u', '-g']) {
    const result = await execute(['exec', container, 'id', flag, 'postgres']);
    assert.equal(result.status, 0, 'PostgreSQL identity probe failed');
    assert(/^999\n?$/.test(result.stdout), 'Unexpected PostgreSQL UID/GID');
  }
  const executable = await execute([
    'exec',
    '--user',
    '999:999',
    container,
    'readlink',
    '--verbose',
    '/proc/1/exe',
  ]);
  assert.equal(executable.status, 0, 'Executable probe failed');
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
  return decodePostgresProcess(executable, pid);
}
