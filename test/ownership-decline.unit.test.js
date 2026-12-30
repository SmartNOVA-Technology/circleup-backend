import 'reflect-metadata';
import { it, expect, vi } from 'vitest';
import { OwnershipService } from '../dist/modules/workspaces/ownership.service.js';
import { transferPreparationState } from '../dist/modules/workspaces/ownership-preparation.js';
import {
  knownKind,
  category,
  templates,
} from '../dist/modules/notifications/policy.js';
it('DECLINED is terminal and never completed, including after expiry', () => {
  for (const expiresAt of [new Date(0), new Date('2099-01-01')])
    expect(
      transferPreparationState(
        { status: 'DECLINED', acceptedAt: null, expiresAt },
        new Date(),
      ),
    ).toEqual({
      storedStatus: 'DECLINED',
      effectiveStatus: 'DECLINED',
      completed: false,
    });
});
it('DECLINED cannot carry acceptance evidence', () =>
  expect(() =>
    transferPreparationState(
      { status: 'DECLINED', acceptedAt: new Date(), expiresAt: new Date() },
      new Date(),
    ),
  ).toThrow());
it('decline uses the closed authorization event allowlist and existing template', () => {
  expect(knownKind('OWNERSHIP_TRANSFER_DECLINED')).toBe(true);
  expect(category('OWNERSHIP_TRANSFER_DECLINED')).toBe('AUTHORIZATION');
  expect(templates.AUTHORIZATION).toBe('WORKSPACE_NOTICE');
  expect(knownKind('OWNERSHIP_TRANSFER_DECLINED_ARBITRARY')).toBe(false);
});
it.each([
  { code: 'P2034' },
  { code: 'P2010', meta: { code: '40001' } },
  {
    code: 'P2004',
    meta: { driverAdapterError: { cause: { originalCode: '40P01' } } },
  },
])('retries only bounded existing transaction failures %j', async (error) => {
  const fn = vi
    .fn()
    .mockRejectedValueOnce(error)
    .mockRejectedValueOnce(error)
    .mockResolvedValue({ status: 'DECLINED' });
  expect(
    await new OwnershipService({ $transaction: fn }, {}, {}).decline(
      {},
      'w',
      't',
    ),
  ).toEqual({ status: 'DECLINED' });
  expect(fn).toHaveBeenCalledTimes(3);
  expect(fn.mock.calls[0][1]).toEqual({ maxWait: 5000, timeout: 15000 });
});
it('stops after three transaction aborts', async () => {
  const fn = vi.fn().mockRejectedValue({ code: 'P2034' });
  await expect(
    new OwnershipService({ $transaction: fn }, {}, {}).decline({}, 'w', 't'),
  ).rejects.toMatchObject({ status: 409 });
  expect(fn).toHaveBeenCalledTimes(3);
});
it('maps a SQL decline-integrity rejection to safe conflict', async () => {
  const fn = vi.fn().mockRejectedValue({
    code: 'P2004',
    meta: { driverAdapterError: { cause: { originalCode: '23514' } } },
  });
  await expect(
    new OwnershipService({ $transaction: fn }, {}, {}).decline({}, 'w', 't'),
  ).rejects.toMatchObject({ status: 409 });
  expect(fn).toHaveBeenCalledTimes(1);
});
it('does not retry unrelated application or driver failures', async () => {
  const error = new Error('synthetic');
  const fn = vi.fn().mockRejectedValue(error);
  await expect(
    new OwnershipService({ $transaction: fn }, {}, {}).decline({}, 'w', 't'),
  ).rejects.toBe(error);
  expect(fn).toHaveBeenCalledTimes(1);
});

it('missing decline schema/guards fails closed before workspace or mutation access', async () => {
  const scope = vi.fn(),
    tx = {
      session: { findUnique: async () => ({ tokenFamilyId: 'family' }) },
      $queryRaw: async () => [{ ready: false }],
    },
    db = { $transaction: async (fn) => fn(tx) },
    service = new OwnershipService(db, { actor: async () => {}, scope }, {});
  await expect(
    service.decline({ familyId: 'family' }, 'w', 't'),
  ).rejects.toMatchObject({ status: 503 });
  expect(scope).not.toHaveBeenCalled();
});
