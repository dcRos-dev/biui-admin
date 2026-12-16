import { ApiError, type Handled } from '../api/errors';
import type { Claim, Product } from '../api/types';

/** What a 409 means for the screen. */
export type Conflict =
  | { kind: 'ALREADY_HANDLED'; handled: Handled }
  | { kind: 'PRODUCT_CONFLICT'; current: Product | null; changedFields: string[] }
  | { kind: 'CLAIMED_BY_OTHER'; claim: Claim | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** null when the error is not one of the three conflicts. */
export function interpretConflict(error: unknown): Conflict | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const { body } = error;
  switch (error.code) {
    case 'ALREADY_HANDLED': {
      const raw = body.handled;
      if (!isRecord(raw)) return null;
      return {
        kind: 'ALREADY_HANDLED',
        handled: {
          outcome: typeof raw.outcome === 'string' ? raw.outcome : 'UNKNOWN',
          by: isRecord(raw.by) ? (raw.by as unknown as Handled['by']) : null,
          at: typeof raw.at === 'string' ? raw.at : '',
        },
      };
    }
    case 'PRODUCT_CONFLICT':
      return {
        kind: 'PRODUCT_CONFLICT',
        current: isRecord(body.current) ? (body.current as unknown as Product) : null,
        changedFields: Array.isArray(body.changedFields)
          ? body.changedFields.filter((f): f is string => typeof f === 'string')
          : [],
      };
    case 'CLAIMED_BY_OTHER':
      return {
        kind: 'CLAIMED_BY_OTHER',
        claim: isRecord(body.claim) ? (body.claim as unknown as Claim) : null,
      };
    default:
      return null;
  }
}
