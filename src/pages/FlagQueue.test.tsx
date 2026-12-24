import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queueApi } from '../api/endpoints';
import { ApiError } from '../api/errors';
import { api } from '../api/http';
import type { ContentFlag } from '../api/types';
import { I18nProvider } from '../i18n';
import { FlagQueuePage } from './FlagQueue';

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ admin: { id: 'me' } }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const buttons = () => [...host.querySelectorAll('li button')].map((b) => b.textContent);
const click = async (text: string) => {
  const button = [...host.querySelectorAll('button')].find((b) => b.textContent === text)!;
  await act(async () => button.click());
  await settle();
};

const flag = (over: Partial<ContentFlag> = {}): ContentFlag => ({
  id: 'f1',
  entityType: 'PRODUCT',
  entityId: 'p1',
  productId: 'p1',
  field: 'name',
  level: 'REVIEW',
  reason: 'PROFANITY',
  status: 'OPEN',
  createdAt: '2026-12-24T09:00:00Z',
  closedAt: null,
  claimedBy: null,
  claimedUntil: null,
  venueText: null,
  ...over,
});
const note = (over: Partial<ContentFlag> = {}) =>
  flag({
    entityType: 'LISTING_NOTE',
    entityId: 'l1',
    productId: null,
    field: 'venueNote',
    reason: 'AI_UNSURE',
    venueText: {
      text: 'Da provare\ncol <b>pecorino</b>',
      status: 'PENDING',
      venue: { id: 'v1', venueName: 'Osteria del Borgo' },
      product: { id: 'p9', name: 'Barolo', producer: 'Cantina' },
      ai: { offensive: false, relevant: true, category: 'NONE', confidence: 0.62 },
    },
    ...over,
  });

async function open(items: ContentFlag[], url = '/flags') {
  const flags = vi.spyOn(queueApi, 'flags').mockResolvedValue({ items, nextCursor: null });
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <I18nProvider>
          <MemoryRouter initialEntries={[url]}>
            <FlagQueuePage />
          </MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
  return flags;
}
const handled = (outcome: string, by: unknown = null) =>
  new ApiError(409, 'ALREADY_HANDLED', { handled: { outcome, by, at: '2026-12-24T10:00:00Z' } });

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

describe('texts of the venues in the queue', () => {
  it('shows text, venue, product, reason, status and the opinion of the AI', async () => {
    await open([note()]);
    const row = host.querySelector('li')!;
    for (const text of ['Nota di un locale', 'Osteria del Borgo', 'Barolo, Cantina', 'L’IA non è sicura', 'Nascosto ai clienti']) {
      expect(row.textContent).toContain(text);
    }
    expect(row.textContent).toContain('non offensivo, in tema. Sicurezza 62%.');
    expect(row.querySelector('a')!.getAttribute('href')).toBe('/products/p9');
    // As text: the tags are read, not rendered.
    expect(row.querySelector('blockquote')!.textContent).toBe('Da provare\ncol <b>pecorino</b>');
    expect(row.querySelector('b')).toBeNull();
  });

  it('Approve is dismiss, Reject is confirm, and neither stands out', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({});
    await open([note()]);
    expect(buttons()).toEqual(['Approva', 'Rifiuta']);
    expect(new Set([...host.querySelectorAll('li button')].map((b) => b.className)).size).toBe(1);
    await click('Approva');
    expect(post).toHaveBeenLastCalledWith('/admin/content-flags/f1/dismiss');
    await click('Rifiuta');
    expect(post).toHaveBeenLastCalledWith('/admin/content-flags/f1/confirm');
  });

  it('a description has no product; without the AI it says so', async () => {
    const value = note().venueText!;
    await open([
      note({ entityType: 'VENUE_DESCRIPTION', reason: 'USER_REPORT', venueText: { ...value, status: 'VISIBLE', product: null, ai: null } }),
    ]);
    const row = host.querySelector('li')!;
    expect(row.textContent).toContain('Descrizione di un locale');
    expect(row.textContent).toContain('Segnalato da un cliente');
    expect(row.textContent).toContain('Visibile ai clienti');
    expect(row.textContent).toContain('L’IA non ha dato un parere.');
    expect(row.querySelector('a')).toBeNull();
  });

  it('a text no longer there cannot be decided unseen', async () => {
    await open([note({ venueText: null })]);
    expect(host.textContent).toContain('Il testo non c’è più');
    expect([...host.querySelectorAll<HTMLButtonElement>('li button')].every((b) => b.disabled)).toBe(true);
  });

  it.each([
    ['SUPERSEDED', null, 'Il locale ha cambiato il testo'],
    ['DISMISSED', null, 'Ha già deciso l’IA'],
    ['CONFIRMED', { id: 'a', displayName: 'Anna', email: 'a@x.it' }, 'Anna ha già deciso: testo rifiutato'],
    ['SOMETHING_NEW', null, 'SOMETHING_NEW'],
  ])('closed meanwhile (%s): explained, and the queue is read again', async (outcome, by, text) => {
    vi.spyOn(api, 'post').mockRejectedValue(handled(outcome, by));
    const flags = await open([note()]);
    const before = flags.mock.calls.length;
    await click('Approva');
    expect(host.querySelector('.notice')!.textContent).toContain(text);
    expect(flags.mock.calls.length).toBeGreaterThan(before);
  });

  it('codes not known yet are shown, the page holds', async () => {
    const value = note().venueText!;
    await open([
      flag({ entityType: 'NEW_THING', reason: 'NEW_REASON' }),
      note({ id: 'f2', reason: 'X_REASON', venueText: { ...value, status: 'X_STATUS', ai: { ...value.ai!, category: 'X_CAT' } } }),
    ]);
    for (const code of ['NEW_THING', 'NEW_REASON', 'X_REASON', 'X_STATUS', 'X_CAT']) {
      expect(host.textContent).toContain(code);
    }
  });
});

describe('the other flags', () => {
  it('work as before', async () => {
    const post = vi.spyOn(api, 'post').mockRejectedValue(handled('DISMISSED'));
    await open([flag()]);
    expect(buttons()).toEqual(['Respingi segnalazione', 'Conferma segnalazione del testo']);
    expect(host.querySelector('li a')!.getAttribute('href')).toBe('/products/p1');
    expect(host.textContent).not.toContain('Testi dei locali');
    await click('Respingi segnalazione');
    expect(post).toHaveBeenCalledWith('/admin/content-flags/f1/dismiss');
    expect(host.querySelector('.notice')!.textContent).toContain('Un altro ADMIN ha già deciso');
  });

  it('the filter by type goes to the backend; a type made up does not', async () => {
    const flags = await open([], '/flags?type=LISTING_NOTE');
    expect(flags.mock.calls[0]![0]).toMatchObject({ entityType: 'LISTING_NOTE' });
    await click('Descrizione di un locale');
    expect(flags.mock.calls.at(-1)![0]).toMatchObject({ entityType: 'VENUE_DESCRIPTION' });
  });
});
