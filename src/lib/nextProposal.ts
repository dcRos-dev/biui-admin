import { claimApi, queueApi } from '../api/endpoints';
import { isApiError } from '../api/errors';
import type { Claim } from '../api/types';

const PAGE = 20;

/**
 * "Take the next one" among the venues' proposals only. The backend's
 * POST /admin/queue/PRODUCT_IMAGE/next takes no filter, so the first free
 * proposal is read from the queue (same order as the page) and claimed: the
 * claim is atomic, and one lost to another ADMIN leads to the next.
 */
export async function nextProposal(): Promise<{ claim: Claim | null }> {
  let cursor: string | null = null;
  do {
    const page: Awaited<ReturnType<typeof queueApi.images>> = await queueApi.images(
      { proposals: true, claim: 'FREE' },
      cursor,
      PAGE,
    );
    for (const item of page.items) {
      try {
        return await claimApi.take('PRODUCT_IMAGE', item.id);
      } catch (error) {
        const lost =
          isApiError(error, 'CLAIMED_BY_OTHER') ||
          isApiError(error, 'ALREADY_HANDLED') ||
          isApiError(error, 'IMAGE_NOT_FOUND');
        if (!lost) throw error;
      }
    }
    cursor = page.nextCursor;
  } while (cursor !== null);
  return { claim: null };
}
