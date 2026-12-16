// The access token lives here, in memory: never in localStorage, never in a
// cookie. A reload loses it and the session is recovered through the refresh
// cookie.

let token: string | null = null;
let tokenSetAt = 0;
const listeners = new Set<() => void>();

export function getToken(): string | null {
  return token;
}

/** Milliseconds since the token was last replaced (0 when none). */
export function tokenAgeMs(now = Date.now()): number {
  return token ? now - tokenSetAt : Number.POSITIVE_INFINITY;
}

export function setToken(next: string | null, now = Date.now()): void {
  token = next;
  tokenSetAt = next ? now : 0;
  listeners.forEach((fn) => fn());
}

export function subscribeToken(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
