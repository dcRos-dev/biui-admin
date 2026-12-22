import { afterEach, describe, expect, it, vi } from 'vitest';
import { claimApi, queueApi } from '../api/endpoints';
import { ApiError } from '../api/errors';
import type { Claim } from '../api/types';
import { item } from '../test/fixtures';
import { nextProposal } from './nextProposal';

afterEach(() => vi.restoreAllMocks());

const claimOf = (id: string) => ({ claim: { entityType: 'PRODUCT_IMAGE', entityId: id } as Claim });

describe('nextProposal', () => {
  it('claims the first free proposal, in the order of the queue', async () => {
    const images = vi
      .spyOn(queueApi, 'images')
      .mockResolvedValue({ items: [item({ id: 'a' }), item({ id: 'b' })], nextCursor: null });
    const take = vi.spyOn(claimApi, 'take').mockImplementation(async (_, id) => claimOf(id));
    expect((await nextProposal()).claim?.entityId).toBe('a');
    expect(images).toHaveBeenCalledWith({ proposals: true, claim: 'FREE' }, null, expect.any(Number));
    expect(take).toHaveBeenCalledTimes(1);
  });
  it('goes on when another ADMIN was faster, also over the page', async () => {
    vi.spyOn(queueApi, 'images')
      .mockResolvedValueOnce({ items: [item({ id: 'a' })], nextCursor: 'x' })
      .mockResolvedValueOnce({ items: [item({ id: 'b' })], nextCursor: null });
    vi.spyOn(claimApi, 'take').mockImplementation(async (_, id) => {
      if (id === 'a') throw new ApiError(409, 'CLAIMED_BY_OTHER');
      return claimOf(id);
    });
    expect((await nextProposal()).claim?.entityId).toBe('b');
  });
  it('nothing free: an empty claim; any other error is not hidden', async () => {
    const images = vi.spyOn(queueApi, 'images').mockResolvedValue({ items: [], nextCursor: null });
    expect(await nextProposal()).toEqual({ claim: null });
    images.mockResolvedValue({ items: [item()], nextCursor: null });
    vi.spyOn(claimApi, 'take').mockRejectedValue(new ApiError(500, 'WHATEVER'));
    await expect(nextProposal()).rejects.toMatchObject({ code: 'WHATEVER' });
  });
});
