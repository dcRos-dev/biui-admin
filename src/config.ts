/** Address of the API: the only host that ever receives credentials. */
export const API_URL = (
  import.meta.env.VITE_API_URL ?? 'http://localhost:3000'
).replace(/\/+$/, '');

/** Banner on every page ("STAGING"). */
export const ENV_LABEL = import.meta.env.VITE_ENV_LABEL ?? '';

/** Disconnection after this much inactivity (mandate: 30 minutes). */
export const IDLE_LIMIT_MS = 30 * 60_000;

/** A claim lasts 10 minutes on the server: renewed every 2. */
export const CLAIM_HEARTBEAT_MS = 2 * 60_000;

/** The access token is renewed this long before it expires. */
export const REFRESH_MARGIN_MS = 60_000;

export const PAGE_SIZE = 25;
