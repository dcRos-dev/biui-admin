# biui-admin

The BIUI ADMIN portal: verification of products and photos, for the people who
run the catalog. A separate web app (React, TypeScript, Vite) that talks to the
BIUI backend (`app_vini_backend`). Staging only for now: `https://admin-staging.dcros.tech`.

Mandate: "Portale ADMIN: accesso con 2FA, verifica di prodotti e foto, lavoro in
parallelo". Backend side: `docs/admin-portal.md` in the backend repository.

## What is in the first version (W1)

- Sign-in in two steps (password, then a 6-digit code or a recovery code). First
  access: activation code (created on the server), QR drawn in the browser,
  first code, and the 10 recovery codes shown once, to download.
- Summary: counts per queue, "Take the next one" for each, what is reserved to me
  and to the others.
- Products to verify: table with filters (reason, type, origin, with a photo
  waiting, reserved to me / free / reserved by others), search, pagination.
- Product sheet: all the fields read-only, photos, user reports, language-filter
  flags, edit history. Actions: verify, dismiss or confirm a text flag.
- Photos to approve: original (signed URL), cut-out on a checkerboard and the
  current photo side by side, zoom, reasons for the check, approve, reject with
  a reason, remove. Keys: `A` approve, `R` reject, `N` next, `Esc` close.
- Text flags: list with dismiss and confirm.
- Parallel work: an element is reserved when opened (renewed every 2 minutes,
  released on leaving); another ADMIN's reservation is shown and can be
  overridden on purpose; a second decision gets the 409 `ALREADY_HANDLED` and the
  screen says who decided, and how.
- Italian and English; the texts are in `src/i18n` (add a language = add a file).

Not here (W2, needs the architect's confirmation): full product edit with
`If-Match`, history restore, direct photo upload, VAT numbers, statistics, posters.

## Run it

```bash
npm install
cp .env.example .env.local        # VITE_API_URL, VITE_ENV_LABEL
npm run dev                       # http://localhost:5174
```

For a local backend the API must allow this origin with credentials:
`ADMIN_PORTAL_ORIGIN=http://localhost:5174` (and `ADMIN_MFA_REQUIRED` as needed).

| Command | What it does |
|---|---|
| `npm run typecheck` | `tsc` |
| `npm run lint` | ESLint |
| `npm test` | Vitest (logic, session, claims, conflicts, texts) |
| `npm run build` / `build:staging` | production build (`staging` reads `.env.staging`) |
| `npm run api:generate` | regenerates `src/api/schema.d.ts` from `openapi.json` |
| `OPENAPI_URL=<url>/docs-json npm run api:generate:url` | the same, from a running backend |
| `VPS_HOST=… VPS_USER=deploy npm run publish:staging` | checks, build, copy to the VPS, one command |

## Security, in short

- The access token lives **in memory** only: never in `localStorage`, never in a
  cookie. A reload gets the session back through the `httpOnly` refresh cookie.
- `fetch` always uses `credentials: 'include'` and goes **only** to `VITE_API_URL`.
  Calls under `/admin/auth` carry `X-Requested-With: biui-admin`.
- The refresh cookie rotates at every use and a reuse closes the whole session,
  so there is **one refresh at a time across all the tabs** (Web Locks, and a
  token renewed by another tab a moment ago is reused). See `src/api/http.ts`.
- Signed out after 30 minutes without a click or a key in any tab, and at the end
  of the session (12 hours). The query cache is emptied when the session ends.
- No external script, font or image host: everything is in the bundle. The server
  sets the headers (CSP, HSTS, `nosniff`, `no-referrer`, `noindex`); the app was
  tried under `default-src 'self'; connect-src 'self' <api>; img-src 'self' data: blob: https:`.
- A banner with the environment (`VITE_ENV_LABEL`, "STAGING") is on every page.
- Texts typed by users (report messages) are shown as text, never as HTML.

## Layout

```
src/api        fetch wrapper, session (token in memory), endpoints, types, errors
src/auth       AuthProvider: restore, renew, idle and end of session
src/claims     useClaim: take, renew every 2 minutes, release
src/components layout, banner, notices, claim bar, states
src/i18n       it.ts, en.ts (same keys: the compiler and a test check it)
src/lib        pure logic: conflicts, claim status, idle, shortcuts, formats
src/pages      login/first access, summary, product queue and sheet, photos, flags
```

The OpenAPI document does not describe every answer (the image queue, the image
detail, `GET /product/:id`...): those shapes are written by hand in
`src/api/types.ts` from the backend's `docs/admin-portal.md`.
