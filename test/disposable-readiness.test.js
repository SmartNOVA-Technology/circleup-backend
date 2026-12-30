import { describe, it, expect, vi } from 'vitest';
import {
  permanentCandidate,
  waitForPermanentPostgres,
} from '../scripts/database/disposable-readiness.mjs';
const expected = {
  containerId: 'owned-container',
  volumeName: 'owned-volume',
  imageId: 'pinned-image',
  operationId: 'operation',
};
const final = () => ({
  ...expected,
  running: true,
  loopbackOnly: true,
  originalMounted: false,
  initializationComplete: true,
  processExecutable: '/usr/lib/postgresql/17/bin/postgres',
  postmasterPid: '1',
});
const identity = () => ({
  database: 'postgres',
  role: 'circleup',
  version: '17.7',
  recovery: false,
  cluster: '123456789',
  startedAt: '2026-11-07T17:00:00Z',
  port: 5432,
});
const options = (extra = {}) => ({
  expected,
  observe: async () => final(),
  connectIdentity: async () => identity(),
  attempts: 4,
  intervalMs: 1,
  pause: async () => {},
  ...extra,
});
describe('owned disposable PostgreSQL permanent startup readiness', () => {
  it('rejects temporary readiness and transition, then requires two permanent authenticated connections', async () => {
    const states = [
      {
        ...final(),
        initializationComplete: false,
        processExecutable: '/usr/bin/bash',
        postmasterPid: '59',
      },
      { ...final(), initializationComplete: false, postmasterPid: null },
      final(),
      final(),
    ];
    const connect = vi.fn(async () => identity()),
      events = [];
    await expect(
      waitForPermanentPostgres(
        options({
          observe: async () => states.shift(),
          connectIdentity: connect,
          onAttempt: (e) => events.push(e),
        }),
      ),
    ).resolves.toEqual(identity());
    expect(connect).toHaveBeenCalledTimes(2);
    expect(events.map((e) => e.candidate)).toEqual([false, false, true, true]);
  });
  it.each(['containerId', 'volumeName', 'imageId', 'operationId'])(
    'fails immediately on changed %s ownership',
    async (key) => {
      const connect = vi.fn();
      await expect(
        waitForPermanentPostgres(
          options({
            observe: async () => ({ ...final(), [key]: 'foreign' }),
            connectIdentity: connect,
          }),
        ),
      ).rejects.toThrow();
      expect(connect).not.toHaveBeenCalled();
    },
  );
  it.each([
    { originalMounted: true },
    { loopbackOnly: false },
    { running: false },
  ])('refuses unsafe observation %s', (change) =>
    expect(() =>
      permanentCandidate({ ...final(), ...change }, expected),
    ).toThrow(),
  );
  it('does not accept a final executable without initialization completion', () =>
    expect(
      permanentCandidate(
        { ...final(), initializationComplete: false },
        expected,
      ),
    ).toBe(false));
  it('bounds temporary-server polling and exposes each unsuccessful attempt', async () => {
    const onAttempt = vi.fn(),
      connect = vi.fn();
    await expect(
      waitForPermanentPostgres(
        options({
          observe: async () => ({ ...final(), postmasterPid: '59' }),
          connectIdentity: connect,
          onAttempt,
        }),
      ),
    ).rejects.toThrow('after 4 polls');
    expect(onAttempt).toHaveBeenCalledTimes(4);
    expect(connect).not.toHaveBeenCalled();
  });
  it('refuses changed server identity on independent follow-up', async () => {
    let n = 0;
    await expect(
      waitForPermanentPostgres(
        options({
          connectIdentity: async () => ({
            ...identity(),
            cluster: ++n === 1 ? '123' : '456',
          }),
        }),
      ),
    ).rejects.toThrow('identity changed');
  });
  it('refuses a recovering permanent server', async () =>
    expect(
      waitForPermanentPostgres(
        options({
          connectIdentity: async () => ({ ...identity(), recovery: true }),
        }),
      ),
    ).rejects.toThrow());
  it('allows bounded connection waiting during startup but still requires two subsequent successes', async () => {
    const connect = vi
      .fn()
      .mockRejectedValueOnce(
        Object.assign(new Error('startup'), { code: 'ECONNREFUSED' }),
      )
      .mockResolvedValue(identity());
    await expect(
      waitForPermanentPostgres(options({ connectIdentity: connect })),
    ).resolves.toEqual(identity());
    expect(connect).toHaveBeenCalledTimes(3);
  });
});

import {
  decodePostgresProcess,
  readPostgresProcess,
} from '../scripts/database/disposable-readiness.mjs';
const success = (stdout) => ({ status: 0, stdout });
const executable = () => success('/usr/lib/postgresql/17/bin/postgres\n');
const pidResult = () => success('1\n');
describe('Docker process observer independent command results', () => {
  it('root permission-denied executable stays rejected despite a successful later PID read', () => {
    expect(() =>
      decodePostgresProcess(
        { status: 1, stdout: '', stderr: 'Permission denied' },
        pidResult(),
      ),
    ).toThrow('Executable probe failed');
  });
  it('reads the executable and PID as UID/GID 999:999 in separate commands', async () => {
    const execute = vi
      .fn()
      .mockResolvedValueOnce(success('999\n'))
      .mockResolvedValueOnce(success('999\n'))
      .mockResolvedValueOnce(executable())
      .mockResolvedValueOnce(pidResult());
    await expect(
      readPostgresProcess(execute, 'owned-container'),
    ).resolves.toEqual({
      processExecutable: '/usr/lib/postgresql/17/bin/postgres',
      postmasterPid: '1',
    });
    expect(execute.mock.calls[2][0]).toEqual([
      'exec',
      '--user',
      '999:999',
      'owned-container',
      'readlink',
      '--verbose',
      '/proc/1/exe',
    ]);
    expect(execute.mock.calls[3][0]).toEqual([
      'exec',
      '--user',
      '999:999',
      'owned-container',
      'head',
      '-n',
      '1',
      '/var/lib/postgresql/data/postmaster.pid',
    ]);
    expect(execute.mock.calls.flat(2)).not.toContain('sh');
  });
  it('never executes the PID command after failed executable observation', async () => {
    const execute = vi
      .fn()
      .mockResolvedValueOnce(success('999\n'))
      .mockResolvedValueOnce(success('999\n'))
      .mockResolvedValueOnce({ status: 1, stdout: '' });
    await expect(
      readPostgresProcess(execute, 'owned-container'),
    ).rejects.toThrow('Executable probe failed');
    expect(execute).toHaveBeenCalledTimes(3);
  });
  it.each([
    undefined,
    null,
    '',
    '1\n',
    '/usr/bin/bash\n',
    ' /usr/lib/postgresql/17/bin/postgres\n',
    '/usr/lib/postgresql/17/bin/postgres\n1\n',
  ])('rejects malformed executable %s', (value) =>
    expect(() => decodePostgresProcess(success(value), pidResult())).toThrow(),
  );
  it.each([undefined, null, '', '0\n', '01\n', '59\n', '1\n2\n', '1 extra\n'])(
    'rejects malformed PID %s',
    (value) =>
      expect(() =>
        decodePostgresProcess(executable(), success(value)),
      ).toThrow(),
  );
  it('rejects a failed PID command independently', () =>
    expect(() =>
      decodePostgresProcess(executable(), { status: 1, stdout: '1\n' }),
    ).toThrow('PID probe failed'));
  it('refuses unexpected PostgreSQL UID/GID before executable probing', async () => {
    const execute = vi.fn().mockResolvedValueOnce(success('0\n'));
    await expect(
      readPostgresProcess(execute, 'owned-container'),
    ).rejects.toThrow('UID/GID');
    expect(execute).toHaveBeenCalledTimes(1);
  });
});
