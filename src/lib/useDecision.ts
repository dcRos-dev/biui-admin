import { useCallback, useState } from 'react';
import type { AdminRef, DecisionResult } from '../api/types';
import { interpretConflict, type Conflict } from './conflicts';

export type DecisionState =
  | { kind: 'idle' }
  | { kind: 'done'; overridden: AdminRef | null }
  | { kind: 'conflict'; conflict: Conflict }
  | { kind: 'error'; error: unknown };

/** Runs one decision and sorts the answer: done, a conflict, or an error. */
export function useDecision() {
  const [state, setState] = useState<DecisionState>({ kind: 'idle' });
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async (action: () => Promise<DecisionResult | void>): Promise<boolean> => {
      setPending(true);
      setState({ kind: 'idle' });
      try {
        const result = await action();
        const overridden =
          result && typeof result === 'object' && result.claimOverridden
            ? result.claimOverridden
            : null;
        setState({ kind: 'done', overridden });
        return true;
      } catch (error) {
        const conflict = interpretConflict(error);
        setState(conflict ? { kind: 'conflict', conflict } : { kind: 'error', error });
        return false;
      } finally {
        setPending(false);
      }
    },
    [],
  );
  const reset = useCallback(() => setState({ kind: 'idle' }), []);
  return { state, pending, run, reset };
}
