import { describe, expect, it } from 'vitest';
import { recoveryFileText } from './recovery';

describe('recoveryFileText', () => {
  it('lists every code, the account and the date', () => {
    const text = recoveryFileText(['AAAA-1111', 'BBBB-2222'], 'ros@x.it', 'BIUI Staging', new Date('2026-12-16T10:00:00Z'));
    expect(text).toContain('AAAA-1111');
    expect(text).toContain('BBBB-2222');
    expect(text).toContain('ros@x.it');
    expect(text).toContain('2026-12-16');
  });
});
