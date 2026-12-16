import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Call = { url: string; init: RequestInit };

const session = (token: string) => ({
  accessToken: token,
  expiresIn: 900,
  sessionExpiresAt: '2026-12-17T00:00:00.000Z',
  admin: { id: 'a1', email: 'a@x.it', displayName: 'Anna' },
});

const json = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

let calls: Call[];
let answers: Array<(call: Call) => Response | Promise<Response>>;

async function load() {
  vi.resetModules();
  const http = await import('./http');
  const sessionStore = await import('./session');
  return { http, sessionStore };
}

beforeEach(() => {
  calls = [];
  answers = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const call = { url, init };
      calls.push(call);
      const answer = answers.shift();
      if (!answer) throw new Error(`unexpected call to ${url}`);
      return answer(call);
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

const headersOf = (call: Call) => call.init.headers as Record<string, string>;

describe('requests', () => {
  it('send the token and the credentials only to the API address', async () => {
    const { http, sessionStore } = await load();
    sessionStore.setToken('tok');
    answers.push(() => json(200, { ok: true }));
    await http.api.get('/admin/summary');
    expect(calls[0]?.url.startsWith('http://localhost:3000/')).toBe(true);
    expect(calls[0]?.init.credentials).toBe('include');
    expect(headersOf(calls[0] as Call).Authorization).toBe('Bearer tok');
    expect(headersOf(calls[0] as Call)['X-Requested-With']).toBeUndefined();
  });

  it('auth calls carry X-Requested-With and no token', async () => {
    const { http, sessionStore } = await load();
    sessionStore.setToken('tok');
    answers.push(() => json(200, { success: true }));
    await http.api.post('/admin/auth/logout', undefined, { auth: false });
    expect(headersOf(calls[0] as Call)['X-Requested-With']).toBe('biui-admin');
    expect(headersOf(calls[0] as Call).Authorization).toBeUndefined();
  });

  it('turns a failure into an ApiError with the code and Retry-After', async () => {
    const { http } = await load();
    answers.push(() => json(429, { statusCode: 429, message: 'MFA_LOCKED' }, { 'Retry-After': '900' }));
    await expect(http.api.post('/admin/auth/mfa/verify', {}, { auth: false })).rejects.toMatchObject({
      status: 429,
      code: 'MFA_LOCKED',
      retryAfterSeconds: 900,
    });
  });

  it('a dead network is its own code', async () => {
    const { http } = await load();
    answers.push(() => {
      throw new TypeError('Failed to fetch');
    });
    await expect(http.api.get('/admin/summary')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('204 has no body', async () => {
    const { http } = await load();
    answers.push(() => new Response(null, { status: 204 }));
    await expect(http.api.del('/admin/claims/PRODUCT_REVIEW/p1')).resolves.toBeUndefined();
  });

  it('exposes the ETag of a read', async () => {
    const { http } = await load();
    answers.push(() => json(200, { id: 'p' }, { ETag: '"2026-12-16T10:00:00.000Z"' }));
    const reply = await http.send('/product/p');
    expect(reply.headers.get('ETag')).toBe('"2026-12-16T10:00:00.000Z"');
  });
});

describe('the access token', () => {
  it('lives in memory only', async () => {
    const { http, sessionStore } = await load();
    http.adoptSession(session('secret-token'));
    expect(sessionStore.getToken()).toBe('secret-token');
    const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    expect(stored).not.toContain('secret-token');
    expect(document.cookie).not.toContain('secret-token');
  });
});

describe('refresh on a 401', () => {
  it('renews once and repeats the call', async () => {
    const { http, sessionStore } = await load();
    sessionStore.setToken('old');
    answers.push(() => json(401, { message: 'Unauthorized' }));
    answers.push(() => json(200, session('new')));
    answers.push(() => json(200, { items: [] }));
    const data = await http.api.get<{ items: unknown[] }>('/admin/summary');
    expect(data.items).toEqual([]);
    expect(calls.map((c) => c.url.replace('http://localhost:3000', ''))).toEqual([
      '/admin/summary',
      '/admin/auth/refresh',
      '/admin/summary',
    ]);
    expect(headersOf(calls[2] as Call).Authorization).toBe('Bearer new');
    expect(headersOf(calls[1] as Call)['X-Requested-With']).toBe('biui-admin');
    expect(headersOf(calls[1] as Call).Authorization).toBeUndefined();
  });

  it('three calls failing together cause a single refresh', async () => {
    const { http, sessionStore } = await load();
    sessionStore.setToken('old');
    let refreshes = 0;
    const handler = (call: Call) => {
      if (call.url.endsWith('/admin/auth/refresh')) {
        refreshes += 1;
        return json(200, session('new'));
      }
      return headersOf(call).Authorization === 'Bearer new' ? json(200, { ok: 1 }) : json(401, {});
    };
    answers.push(handler, handler, handler, handler, handler, handler, handler);
    await Promise.all([http.api.get('/a'), http.api.get('/b'), http.api.get('/c')]);
    expect(refreshes).toBe(1);
  });

  it('a refused refresh ends the session', async () => {
    const { http, sessionStore } = await load();
    sessionStore.setToken('old');
    const events: string[] = [];
    http.onSessionEvent((event) => events.push(event.type));
    answers.push(() => json(401, {}));
    answers.push(() => json(401, { message: 'ADMIN_SESSION_INVALID' }));
    await expect(http.api.get('/admin/summary')).rejects.toMatchObject({ code: 'ADMIN_SESSION_INVALID' });
    expect(events).toContain('ended');
    expect(sessionStore.getToken()).toBeNull();
  });

  it('a dead network while renewing does not end the session', async () => {
    const { http, sessionStore } = await load();
    sessionStore.setToken('old');
    const events: string[] = [];
    http.onSessionEvent((event) => events.push(event.type));
    answers.push(() => json(401, {}));
    answers.push(() => {
      throw new TypeError('offline');
    });
    await expect(http.api.get('/admin/summary')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(events).not.toContain('ended');
    expect(sessionStore.getToken()).toBe('old');
  });

  it('does not loop: a second 401 after the renewal is an error', async () => {
    const { http, sessionStore } = await load();
    sessionStore.setToken('old');
    answers.push(() => json(401, {}));
    answers.push(() => json(200, session('new')));
    answers.push(() => json(401, { message: 'Unauthorized' }));
    await expect(http.api.get('/admin/summary')).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(3);
  });

  it('a 401 on the sign-in calls is not renewed', async () => {
    const { http } = await load();
    answers.push(() => json(401, { message: 'Invalid credentials' }));
    await expect(
      http.api.post('/admin/auth/login', { email: 'a', password: 'b' }, { auth: false }),
    ).rejects.toMatchObject({ code: 'Invalid credentials' });
    expect(calls).toHaveLength(1);
  });

  it('uses the Web Lock when the browser has it, and reuses a token another tab just renewed', async () => {
    const { http } = await load();
    const locks: string[] = [];
    vi.stubGlobal('navigator', {
      ...navigator,
      locks: {
        request: async (name: string, run: () => Promise<unknown>) => {
          locks.push(name);
          return run();
        },
      },
    });
    // "another tab" renewed the session a moment ago: this tab must not refresh again
    http.adoptSession(session('fresh'));
    answers.push(() => json(401, {}));
    answers.push(() => json(200, { ok: true }));
    await http.api.get('/admin/summary').catch(() => undefined);
    expect(locks).toEqual(['biui-admin-refresh']);
    expect(calls.some((c) => c.url.endsWith('/admin/auth/refresh'))).toBe(false);
  });
});
