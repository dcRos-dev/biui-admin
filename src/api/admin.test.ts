import { afterEach, describe, expect, it, vi } from 'vitest';
import { uploadApi } from './admin';
import { api } from './http';

afterEach(() => vi.restoreAllMocks());

describe('direct upload of a photo', () => {
  const file = new File(['x'], 'a.png', { type: 'image/png' });
  it('sends the file and its options, never a vintage', async () => {
    const put = vi.spyOn(api, 'put').mockResolvedValue({});
    await uploadApi.upload('p', 'PACKSHOT', file, { silhouette: 'FREE', removeBackground: true });
    const [path, form] = put.mock.calls[0]!;
    expect(path).toBe('/admin/products/p/images/PACKSHOT');
    expect([...(form as FormData).keys()]).toEqual(['file', 'silhouette', 'removeBackground']);
  });
});
