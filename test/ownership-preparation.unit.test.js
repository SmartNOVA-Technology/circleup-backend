import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import {
  sharedPreparationState,
  transferPreparationState,
} from '../dist/modules/workspaces/ownership-preparation.js';
import { OwnershipDependenciesService } from '../dist/modules/workspaces/ownership-dependencies.service.js';
import { randomUUID } from 'node:crypto';
const now = new Date('2026-11-07T10:00:00.000Z');
const row = (status = 'PENDING', change = {}) => ({
  status,
  acceptedAt: status === 'ACCEPTED' ? new Date(+now - 1000) : null,
  expiresAt: new Date(+now + 1000),
  ...change,
});
describe('R-01 positive state and historical consent classification', () => {
  for (const kind of ['GROUP', 'BUSINESS'])
    it.each(['ACTIVE', 'ARCHIVED', 'DELETED'])(
      kind + ' preserves %s',
      (status) =>
        expect(sharedPreparationState(kind, status)).toEqual({ kind, status }),
    );
  it.each(['PERSONAL', 'UNKNOWN', undefined])(
    'refuses unsupported shared kind %s',
    (kind) => expect(() => sharedPreparationState(kind, 'ACTIVE')).toThrow(),
  );
  it.each(['DISSOLVED', 'PERSONAL_RETIRED', 'CLOSED', 'UNKNOWN', null])(
    'never treats %s as active',
    (status) => expect(() => sharedPreparationState('GROUP', status)).toThrow(),
  );
  it.each(['PENDING', 'ACCEPTED', 'CANCELLED', 'EXPIRED'])(
    'classifies existing %s without mutation',
    (status) => {
      const r = row(status),
        before = { ...r };
      const x = transferPreparationState(r, now);
      expect(x.storedStatus).toBe(status);
      expect(x.completed).toBe(status === 'ACCEPTED');
      expect(r).toEqual(before);
    },
  );
  it('pending expiry at the exact boundary is informational, never persisted', () => {
    const r = row('PENDING', { expiresAt: now });
    expect(transferPreparationState(r, now)).toEqual({
      storedStatus: 'PENDING',
      effectiveStatus: 'EXPIRED',
      completed: false,
    });
    expect(r.status).toBe('PENDING');
  });
  it('historically accepted stays completed after the request expiry', () =>
    expect(
      transferPreparationState(
        row('ACCEPTED', { expiresAt: new Date(+now - 1000) }),
        now,
      ).completed,
    ).toBe(true));
  it.each(['FUTURE_UNAPPROVED', 'REJECTED', 'CLOSED', 'UNKNOWN', null])(
    'unsupported %s cannot count as completed consent',
    (status) =>
      expect(() => transferPreparationState(row(status), now)).toThrow(),
  );
  it.each([{ acceptedAt: null }, { acceptedAt: new Date('invalid') }])(
    'invalid accepted timestamp fails closed %s',
    (change) =>
      expect(() =>
        transferPreparationState(row('ACCEPTED', change), now),
      ).toThrow(),
  );
  it('pending cannot carry an accepted timestamp', () =>
    expect(() =>
      transferPreparationState(row('PENDING', { acceptedAt: now }), now),
    ).toThrow());
  it('invalid expiry cannot count as eligible', () =>
    expect(() =>
      transferPreparationState(
        row('PENDING', { expiresAt: new Date('invalid') }),
        now,
      ),
    ).toThrow());
});
describe('R-01 self-only internal input contract', () => {
  const c = {
    userId: randomUUID(),
    sessionId: randomUUID(),
    familyId: randomUUID(),
  };
  it.each([
    { subjectUserId: randomUUID() },
    { proposals: null },
    {
      proposals: [
        {
          workspaceId: randomUUID(),
          recipientUserId: randomUUID(),
          force: true,
        },
      ],
    },
    { proposals: [{ workspaceId: 'bad', recipientUserId: randomUUID() }] },
  ])(
    'rejects cross-subject or malformed input without database access %s',
    (input) => {
      const tx = vi.fn();
      const s = new OwnershipDependenciesService({ $transaction: tx }, {}, {});
      expect(() => s.assess(c, input)).toThrow();
      expect(tx).not.toHaveBeenCalled();
    },
  );
  it('rejects duplicate per-workspace proposals including case variants', () => {
    const id = randomUUID(),
      s = new OwnershipDependenciesService({}, {}, {});
    expect(() =>
      s.assess(c, {
        proposals: [
          { workspaceId: id, recipientUserId: randomUUID() },
          { workspaceId: id.toUpperCase(), recipientUserId: randomUUID() },
        ],
      }),
    ).toThrow();
  });
  it('staff-shaped context cannot open a customer transaction', async () => {
    const tx = vi.fn(),
      s = new OwnershipDependenciesService({ $transaction: tx }, {}, {});
    await expect(
      s.assess({
        staffId: randomUUID(),
        sessionId: randomUUID(),
        familyId: randomUUID(),
      }),
    ).rejects.toMatchObject({ status: 401 });
    expect(tx).not.toHaveBeenCalled();
  });
});
