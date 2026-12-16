import type { AdminRef } from './types';

/** Any failed call: the code is the backend's `message`, never free text. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly body: Record<string, unknown> = {},
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

export const NETWORK_ERROR = 'NETWORK_ERROR';
export const UNKNOWN_ERROR = 'UNKNOWN_ERROR';

/** Nest answers { statusCode, message, error }; message is a code or a list. */
export function codeFromBody(body: unknown, status: number): string {
  if (body && typeof body === 'object') {
    const message = (body as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
    if (Array.isArray(message)) return 'VALIDATION_ERROR';
  }
  if (status === 429) return 'RATE_LIMITED';
  return UNKNOWN_ERROR;
}

export function isApiError(e: unknown, code?: string): e is ApiError {
  return e instanceof ApiError && (code === undefined || e.code === code);
}

/** Who decided first (409 ALREADY_HANDLED). */
export interface Handled {
  outcome: string;
  by: AdminRef | null;
  at: string;
}
