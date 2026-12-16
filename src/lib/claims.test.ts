import { describe, expect, it } from 'vitest';
import { adminName, claimStatus } from './claims';

const admin = (id: string, displayName = '') => ({ id, displayName, email: `${id}@x.it` });
const now = Date.parse('2026-12-16T10:00:00Z');
const later = '2026-12-16T10:05:00Z';
const earlier = '2026-12-16T09:55:00Z';

describe('claimStatus', () => {
  it('free when nobody holds it', () => {
    expect(claimStatus({ claimedBy: null, claimedUntil: null }, 'me', now)).toBe('FREE');
  });
  it('mine and other', () => {
    expect(claimStatus({ claimedBy: admin('me'), claimedUntil: later }, 'me', now)).toBe('MINE');
    expect(claimStatus({ claimedBy: admin('you'), claimedUntil: later }, 'me', now)).toBe('OTHER');
  });
  it('an expired claim is free, whoever held it', () => {
    expect(claimStatus({ claimedBy: admin('you'), claimedUntil: earlier }, 'me', now)).toBe('FREE');
    expect(claimStatus({ claimedBy: admin('me'), claimedUntil: earlier }, 'me', now)).toBe('FREE');
  });
});

describe('adminName', () => {
  it('prefers the display name, then the e-mail', () => {
    expect(adminName(admin('a', 'Anna'))).toBe('Anna');
    expect(adminName(admin('a'))).toBe('a@x.it');
  });
});
