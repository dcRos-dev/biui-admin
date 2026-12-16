import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/errors';
import { interpretConflict } from './conflicts';

const conflict = (code: string, body: Record<string, unknown> = {}, status = 409) =>
  new ApiError(status, code, body);

describe('interpretConflict', () => {
  it('reads who decided first', () => {
    const result = interpretConflict(
      conflict('ALREADY_HANDLED', {
        handled: {
          outcome: 'APPROVED',
          by: { id: 'a1', displayName: 'Anna', email: 'a@x.it' },
          at: '2026-12-16T10:00:00.000Z',
        },
      }),
    );
    expect(result).toEqual({
      kind: 'ALREADY_HANDLED',
      handled: {
        outcome: 'APPROVED',
        by: { id: 'a1', displayName: 'Anna', email: 'a@x.it' },
        at: '2026-12-16T10:00:00.000Z',
      },
    });
  });

  it('accepts an unknown author (removed photo, old decision)', () => {
    const result = interpretConflict(
      conflict('ALREADY_HANDLED', { handled: { outcome: 'REMOVED', by: null, at: 'x' } }),
    );
    expect(result).toMatchObject({ kind: 'ALREADY_HANDLED', handled: { by: null } });
  });

  it('survives a 409 without the handled block', () => {
    expect(interpretConflict(conflict('ALREADY_HANDLED'))).toBeNull();
  });

  it('reads the product conflict with the changed fields', () => {
    const result = interpretConflict(
      conflict('PRODUCT_CONFLICT', { current: { id: 'p' }, changedFields: ['name', 3, 'producer'] }),
    );
    expect(result).toEqual({
      kind: 'PRODUCT_CONFLICT',
      current: { id: 'p' },
      changedFields: ['name', 'producer'],
    });
  });

  it('reads the claim held by another ADMIN', () => {
    const claim = { entityType: 'PRODUCT_REVIEW', entityId: 'p' };
    expect(interpretConflict(conflict('CLAIMED_BY_OTHER', { claim }))).toEqual({
      kind: 'CLAIMED_BY_OTHER',
      claim,
    });
    expect(interpretConflict(conflict('CLAIMED_BY_OTHER'))).toEqual({
      kind: 'CLAIMED_BY_OTHER',
      claim: null,
    });
  });

  it('ignores everything else', () => {
    expect(interpretConflict(conflict('SOMETHING_ELSE'))).toBeNull();
    expect(interpretConflict(conflict('ALREADY_HANDLED', {}, 400))).toBeNull();
    expect(interpretConflict(new Error('boom'))).toBeNull();
    expect(interpretConflict(null)).toBeNull();
  });
});
