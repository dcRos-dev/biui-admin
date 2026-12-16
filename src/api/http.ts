import { API_URL } from '../config';
import { ApiError, NETWORK_ERROR, codeFromBody } from './errors';
import { getToken, setToken, tokenAgeMs } from './session';
import type { Session } from './types';

/** Sent on every /admin/auth call: forces a CORS preflight (extra defence). */
const CLIENT_HEADERS = { 'X-Requested-With': 'biui-admin' } as const;
const AUTH_PREFIX = '/admin/auth/';
/** A token younger than this was refreshed by another tab a moment ago. */
const SHARED_FRESH_MS = 10_000;
const LOCK_NAME = 'biui-admin-refresh';

export type SessionEvent =
  | { type: 'session'; session: Session }
  | { type: 'ended'; reason: 'LOGOUT' | 'EXPIRED' }
  | { type: 'activity'; at: number };

type Wire =
  | { type: 'session'; session: Session }
  | { type: 'ended'; reason: 'LOGOUT' | 'EXPIRED' }
  | { type: 'activity'; at: number };

const listeners = new Set<(event: SessionEvent) => void>();
const channel =
  typeof BroadcastChannel === 'undefined'
    ? null
    : new BroadcastChannel('biui-admin-session');
let lastSession: Session | null = null;

export function onSessionEvent(fn: (event: SessionEvent) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(event: SessionEvent): void {
  listeners.forEach((fn) => fn(event));
}

/** Another tab's news: same token, same end of session, same activity. */
if (channel) {
  channel.onmessage = (message: MessageEvent<Wire>) => {
    const wire = message.data;
    if (wire.type === 'session') {
      lastSession = wire.session;
      setToken(wire.session.accessToken);
    } else if (wire.type === 'ended') {
      lastSession = null;
      setToken(null);
    }
    emit(wire);
  };
}

export function shareActivity(at: number): void {
  channel?.postMessage({ type: 'activity', at } satisfies Wire);
}

/** A new session, from login, confirm or refresh: every tab gets it. */
export function adoptSession(session: Session): void {
  lastSession = session;
  setToken(session.accessToken);
  channel?.postMessage({ type: 'session', session } satisfies Wire);
  emit({ type: 'session', session });
}

export function endSession(reason: 'LOGOUT' | 'EXPIRED'): void {
  lastSession = null;
  setToken(null);
  channel?.postMessage({ type: 'ended', reason } satisfies Wire);
  emit({ type: 'ended', reason });
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  headers?: Record<string, string>;
  /** Default true: sends the access token and renews it on a 401. */
  auth?: boolean;
  signal?: AbortSignal;
  /** The page is closing (releasing a claim). */
  keepalive?: boolean;
}

export interface Reply<T> {
  data: T;
  headers: Headers;
  status: number;
}

function urlFor(path: string, query?: RequestOptions['query']): string {
  const url = new URL(API_URL + path);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === '') continue;
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function parse(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

async function once<T>(
  path: string,
  options: RequestOptions,
): Promise<Reply<T>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(path.startsWith(AUTH_PREFIX) ? CLIENT_HEADERS : {}),
    ...options.headers,
  };
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  // A form carries its own boundary: the browser writes the content type.
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (options.auth !== false && token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(urlFor(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body:
        options.body === undefined
          ? undefined
          : isForm
            ? (options.body as FormData)
            : JSON.stringify(options.body),
      // Credentials go to the API address and nowhere else.
      credentials: 'include',
      signal: options.signal,
      keepalive: options.keepalive,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, NETWORK_ERROR);
  }
  const body = await parse(response);
  if (!response.ok) {
    const retryAfter = Number(response.headers.get('Retry-After'));
    throw new ApiError(
      response.status,
      codeFromBody(body, response.status),
      body && typeof body === 'object' ? (body as Record<string, unknown>) : {},
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
    );
  }
  return { data: body as T, headers: response.headers, status: response.status };
}

let inflight: Promise<Session> | null = null;

/**
 * One refresh at a time, across all the tabs: the cookie rotates at every use
 * and a reuse closes the whole session. Within a tab a shared promise; across
 * tabs a Web Lock, and a token renewed by another tab a moment ago is reused.
 */
export function refreshSession(): Promise<Session> {
  inflight ??= (async () => {
    const run = async (): Promise<Session> => {
      if (lastSession && tokenAgeMs() < SHARED_FRESH_MS) return lastSession;
      const { data } = await once<Session>('/admin/auth/refresh', {
        method: 'POST',
        auth: false,
      });
      adoptSession(data);
      return data;
    };
    return typeof navigator !== 'undefined' && navigator.locks
      ? navigator.locks.request(LOCK_NAME, run)
      : run();
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

export async function send<T>(
  path: string,
  options: RequestOptions = {},
): Promise<Reply<T>> {
  try {
    return await once<T>(path, options);
  } catch (error) {
    const retry =
      error instanceof ApiError &&
      error.status === 401 &&
      options.auth !== false &&
      !path.startsWith(AUTH_PREFIX) &&
      getToken() !== null;
    if (!retry) throw error;
  }
  try {
    await refreshSession();
  } catch (error) {
    // A network failure is not the end of the session: only a refusal is.
    if (error instanceof ApiError && error.status === 0) throw error;
    endSession('EXPIRED');
    throw new ApiError(401, 'ADMIN_SESSION_INVALID');
  }
  return once<T>(path, options);
}

export const api = {
  async get<T>(path: string, query?: RequestOptions['query'], signal?: AbortSignal) {
    return (await send<T>(path, { query, signal })).data;
  },
  async post<T>(path: string, body?: unknown, options: RequestOptions = {}) {
    return (await send<T>(path, { ...options, method: 'POST', body })).data;
  },
  async patch<T>(path: string, body: unknown, headers?: Record<string, string>) {
    return (await send<T>(path, { method: 'PATCH', body, headers })).data;
  },
  async put<T>(path: string, body: unknown, options: RequestOptions = {}) {
    return (await send<T>(path, { ...options, method: 'PUT', body })).data;
  },
  async del<T>(path: string, query?: RequestOptions['query'], options: RequestOptions = {}) {
    return (await send<T>(path, { ...options, method: 'DELETE', query })).data;
  },
};
