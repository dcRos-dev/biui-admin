import { useCallback, useEffect, useRef, useState } from 'react';
import { claimApi } from '../api/endpoints';
import type { Claim, ClaimType } from '../api/types';
import { CLAIM_HEARTBEAT_MS } from '../config';
import { interpretConflict } from '../lib/conflicts';

export type ClaimState =
  | { status: 'loading' }
  | { status: 'mine'; claim: Claim }
  | { status: 'other'; claim: Claim | null }
  | { status: 'error'; error: unknown };

/**
 * The claim of the element on screen: taken on opening, renewed every two
 * minutes, released on leaving. Another ADMIN's claim does not block: the
 * screen shows it and the decision can still be forced.
 */
export function useClaim(type: ClaimType, id: string | undefined): ClaimState {
  const [state, setState] = useState<ClaimState>({ status: 'loading' });
  const holding = useRef(false);

  const take = useCallback(
    async (renew: boolean) => {
      if (!id) return;
      try {
        const { claim } = await (renew
          ? claimApi.heartbeat(type, id)
          : claimApi.take(type, id));
        holding.current = true;
        setState({ status: 'mine', claim });
      } catch (error) {
        const conflict = interpretConflict(error);
        if (conflict?.kind === 'CLAIMED_BY_OTHER') {
          holding.current = false;
          setState({ status: 'other', claim: conflict.claim });
        } else if (!renew) {
          setState({ status: 'error', error });
        }
        // a failed renewal keeps the last state: the next beat tries again
      }
    },
    [type, id],
  );

  useEffect(() => {
    if (!id) return;
    holding.current = false;
    setState({ status: 'loading' });
    void take(false);
    const beat = window.setInterval(() => void take(holding.current), CLAIM_HEARTBEAT_MS);
    const leave = () => {
      if (holding.current) void claimApi.release(type, id, true).catch(() => undefined);
    };
    window.addEventListener('pagehide', leave);
    return () => {
      window.clearInterval(beat);
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [type, id, take]);

  return state;
}
