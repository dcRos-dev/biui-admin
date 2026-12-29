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

## What W2 adds

- Full product edit for the four types (wine, beer, spirit, fermented): every
  field, grapes with shares, vessels, sparkling details, allergens in their three
  states, aromas. Only the changed fields are sent, with `If-Match`; on a
  `PRODUCT_CONFLICT` the page shows mine / saved versions field by field and lets
  the ADMIN choose.
- Restore of a revision (with the "changed since" confirmation) from the history.
- Direct photo upload (packshot or logo, silhouette, background removal).
- VAT numbers of the venues (VIES result, re-check, manual approval, report).
- Platform statistics and photo processing counts.
- Event posters: find a venue, remove an event with a reason.
- Reference lists: vessel types (create, edit, turn off), beer styles and vintage
  blends to verify, spirit categories and grapes (read only).
- Audit log of the ADMIN actions with filters.

## Photos proposed by the venues

Backend side: `docs/product-images.md`. A product has **one photo** (and one
logo), never a photo per vintage (decision of 23/12). A venue may propose one
for a product without a photo; an ADMIN approves it.

- Queue: filter "Proposals from the venues" (`?proposals=true`, it stays on
  while going from one photo to the next), venue, other proposals.
- Review: who proposes, the proposals side by side, what the product shows
  today. Before approving the page says whether the photo is added or replaced
  and how many other proposals are closed (`src/lib/imageApproval.ts`).
- `POST /admin/queue/PRODUCT_IMAGE/next` takes no filter: with the filter on,
  `src/lib/nextProposal.ts` claims the first free proposal of the queue.
- Direct upload: a warning when the product already has a photo.
- `vintageYear` is never sent; the backend ignores it and answers `null`.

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
| `VPS_HOST=… VPS_USER=deploy npm run publish:staging` | by hand, from bash: checks, build, copy to the VPS |

## Publish

Every push to `develop` publishes the portal on https://admin-staging.dcros.tech
(`.github/workflows/deploy-staging.yml`); it can also be started by hand from
the Actions tab. It needs three repository secrets, the same values as the
backend: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`. The folder
`/var/www/biui-admin-staging` must exist on the VPS, owned by that user.
Production is not published from here.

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

## Texts of the venues

Backend side: `docs/text-moderation.md`. Notes and descriptions of the venues
(`LISTING_NOTE`, `VENUE_DESCRIPTION`) arrive in the queue of the text flags, with
the same routes. There the decision changes what the customers see:
**Approve = `dismiss`** (shown), **Reject = `confirm`** (hidden). The opinion of
the AI is only a help: both buttons weigh the same. Codes the portal does not
know (reason, type, category, outcome) are shown as they are.

## Images of the venues

Backend side: `docs/media-moderation.md`. Same queue, entries with `media`.
The images stay blurred until clicked and no decision is suggested.

- `EVENT_POSTER`, from the automatic check: new image, previous one, signals in
  percent. **Approve = `dismiss`**, **Reject = `confirm`**.
- `VENUE_LOGO`, `VENUE_COVER`, reported by customers: **Keep = `dismiss`**,
  **Remove = `confirm`**, after a confirmation.

## Business type and country of the venues

Backend side: `docs/venue-types-and-countries.md`. `GET /admin/venues/vat` is
the only list of venues (at most 200): the VAT page and the search of the events
page both filter it by type and country. The page of the VAT numbers opens on
the pending ones; "All" sends `status=ALL`. The type changes from the VAT page
(`PATCH /admin/venues/:id/business-type`), the country does not change.

## Catalog

`/catalog` lists every product, verified or not, from `GET /product` (the route
of the app: search on name and producer, type, country, order, numbered pages).
Filters and page are in the address, and a product opened from there goes back
to the same page. The backend has no filter on `verified`: the state is a badge.

## Look

The portal speaks the language of the BIUI app: palette, type, radii and spacing
of `src/styles.css` come from `src/shared/theme` of the app (`cirzs`). If they
change there, change them here too.

- Orange: what is selected, and the one decision of a page. Never white text on it.
- Ink (plum): the ordinary button. `secondary` (outline): everything else.
- Cards with a border and no shadow; chips, buttons and search are pills.
- Plus Jakarta Sans is in the bundle (`src/assets/fonts`, OFL): no external host.
  Nothing is inlined as `data:` (`assetsInlineLimit: 0`), or the CSP blocks fonts.
- Below 900 px the side menu becomes a strip on top.

## Layout

```
src/api        fetch wrapper, session (token in memory), endpoints, types, errors
src/auth       AuthProvider: restore, renew, idle and end of session
src/claims     useClaim: take, renew every 2 minutes, release
src/components layout (side menu), icons, chips, banner, notices, claim bar, states
src/i18n       it.ts, en.ts (same keys: the compiler and a test check it)
src/lib        pure logic: conflicts, claim status, idle, shortcuts, formats
src/pages      login/first access, summary, product queue and sheet, photos, flags
```

The OpenAPI document does not describe every answer (the image queue, the image
detail, `GET /product/:id`...): those shapes are written by hand in
`src/api/types.ts` from the backend's `docs/admin-portal.md`.
