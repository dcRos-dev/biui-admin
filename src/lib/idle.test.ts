import { describe, expect, it } from 'vitest';
import { isIdle, refreshDelay } from './idle';

describe('isIdle', () => {
  it('is idle at the limit, not before', () => {
    expect(isIdle(0, 29 * 60_000, 30 * 60_000)).toBe(false);
    expect(isIdle(0, 30 * 60_000, 30 * 60_000)).toBe(true);
  });
});

describe('refreshDelay', () => {
  it('renews a minute before the expiry', () => {
    expect(refreshDelay(900, 60_000)).toBe(840_000);
  });
  it('never asks for a negative or tiny delay', () => {
    expect(refreshDelay(30, 60_000)).toBe(5_000);
  });
});
