import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors';
import type { Claim } from '../api/types';
import { useClaim, type ClaimState } from './useClaim';

const api = vi.hoisted(() => ({
  take: vi.fn(),
  heartbeat: vi.fn(),
  release: vi.fn(),
}));
vi.mock('../api/endpoints', () => ({ claimApi: api }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const claim: Claim = {
  entityType: 'PRODUCT_REVIEW',
  entityId: 'p1',
  productId: 'p1',
  claimedBy: { id: 'me', displayName: 'Io', email: 'me@x.it' },
  claimedUntil: '2026-12-16T10:10:00Z',
};

let latest: ClaimState;
function Probe({ id }: { id: string }) {
  latest = useClaim('PRODUCT_REVIEW', id);
  return null;
}

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  api.take.mockReset();
  api.heartbeat.mockReset();
  api.release.mockReset().mockResolvedValue(undefined);
  host = document.createElement('div');
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

const mount = async (id = 'p1') => {
  await act(async () => root.render(<Probe id={id} />));
};

describe('useClaim', () => {
  it('takes the claim on opening', async () => {
    api.take.mockResolvedValue({ claim });
    await mount();
    expect(api.take).toHaveBeenCalledWith('PRODUCT_REVIEW', 'p1');
    expect(latest).toEqual({ status: 'mine', claim });
  });

  it('renews it every two minutes', async () => {
    api.take.mockResolvedValue({ claim });
    api.heartbeat.mockResolvedValue({ claim });
    await mount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60_000);
    });
    expect(api.heartbeat).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60_000);
    });
    expect(api.heartbeat).toHaveBeenCalledTimes(2);
  });

  it('releases it on leaving', async () => {
    api.take.mockResolvedValue({ claim });
    await mount();
    await act(async () => root.unmount());
    expect(api.release).toHaveBeenCalledWith('PRODUCT_REVIEW', 'p1', true);
    root = createRoot(host);
  });

  it('another ADMIN holding it is shown, and nothing is released', async () => {
    const other = { ...claim, claimedBy: { id: 'you', displayName: 'Anna', email: 'a@x.it' } };
    api.take.mockRejectedValue(new ApiError(409, 'CLAIMED_BY_OTHER', { claim: other }));
    await mount();
    expect(latest).toEqual({ status: 'other', claim: other });
    await act(async () => root.unmount());
    expect(api.release).not.toHaveBeenCalled();
    root = createRoot(host);
  });

  it('losing the claim during a renewal turns it into "other"', async () => {
    api.take.mockResolvedValue({ claim });
    api.heartbeat.mockRejectedValue(new ApiError(409, 'CLAIMED_BY_OTHER', {}));
    await mount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60_000);
    });
    expect(latest).toEqual({ status: 'other', claim: null });
  });

  it('another error is shown, a failed renewal is not', async () => {
    api.take.mockRejectedValue(new ApiError(404, 'PRODUCT_NOT_FOUND'));
    await mount();
    expect(latest.status).toBe('error');
  });

  it('a network failure while renewing keeps the claim', async () => {
    api.take.mockResolvedValue({ claim });
    api.heartbeat.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR'));
    await mount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60_000);
    });
    expect(latest.status).toBe('mine');
  });
});
