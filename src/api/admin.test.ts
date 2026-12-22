import { afterEach, describe, expect, it, vi } from 'vitest';
import { uploadApi } from './admin';
import { api } from './http';

afterEach(() => vi.restoreAllMocks());

describe('direct upload of a photo', () => {
  const file = new File(['x'], 'a.png', { type: 'image/png' });
  const sent = async (vintageYear: number | null) => {
    const put = vi.spyOn(api, 'put').mockResolvedValue({});
    await uploadApi.upload('p', 'PACKSHOT', file, { removeBackground: true, vintageYear });
    return (put.mock.calls[0]![1] as FormData).get('vintageYear');
  };
  it('sends the vintage only when there is one', async () => {
    expect(await sent(2019)).toBe('2019');
    vi.restoreAllMocks();
    expect(await sent(null)).toBeNull();
  });
});
