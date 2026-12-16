/** True when nothing happened for `limitMs` (the session ends at that point). */
export function isIdle(lastActivity: number, now: number, limitMs: number): boolean {
  return now - lastActivity >= limitMs;
}

/** Milliseconds before the access token must be renewed; never negative. */
export function refreshDelay(
  expiresInSeconds: number,
  marginMs: number,
  minMs = 5_000,
): number {
  return Math.max(minMs, expiresInSeconds * 1000 - marginMs);
}
