import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claimApi, imageApi } from '../api/endpoints';
import { ApiError } from '../api/errors';
import { api } from '../api/http';
import type { Claim, ProductImageDetail } from '../api/types';
import { I18nProvider } from '../i18n';
import { detail, shown } from '../test/fixtures';
import { ImageReviewPage } from './ImageReview';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const button = (text: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.startsWith(text));
const press = (key: string, target: EventTarget = window) =>
  act(async () => void target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));
async function open(images: ProductImageDetail[]) {
  vi.spyOn(imageApi, 'detail').mockImplementation(async (id) => images.find((i) => i.id === id)!);
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <I18nProvider>
          <MemoryRouter initialEntries={[`/images/${images[0]!.id}?proposals=true`]}>
            <Routes>
              <Route path="/images/:id" element={<ImageReviewPage />} />
            </Routes>
          </MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
}

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  vi.spyOn(claimApi, 'take').mockResolvedValue({ claim: {} as Claim });
  vi.spyOn(claimApi, 'release').mockResolvedValue(undefined);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const rival = {
  id: 'img-b',
  previewUrls: null,
  createdInVenue: { id: 'v-b', venueName: 'Bar Bruno' },
  confirmedAt: '2026-12-22T10:00:00.000Z',
  reviewReasons: ['PROPOSED_BY_VENUE'],
};

describe('review of a proposal', () => {
  it('tells who proposes, and what the approval replaces and closes', async () => {
    const approve = vi.spyOn(imageApi, 'approve').mockResolvedValue({});
    await open([detail({ slotProposals: [rival], productImages: [shown('now')] })]);
    expect(host.textContent).toContain('Proposta da Enoteca Aurora');
    expect(host.textContent).toContain('Sostituisce la foto del prodotto.');
    expect(host.textContent).toContain('L’altra proposta in attesa verrà chiusa.');
    expect(host.textContent).not.toContain('PROPOSED_BY_VENUE');
    await act(async () => button('Approva e sostituisci')!.click());
    expect(approve).toHaveBeenCalledWith('img-a', false);
  });

  it('the reasons of the check are readable and in sight', async () => {
    await open([detail({ reviewReasons: ['BLURRY', 'PROPOSED_BY_VENUE'], proposedByVenue: null })]);
    const facts = host.querySelector('.badges')!.textContent;
    expect(facts).toContain('Foto sfocata');
    expect(facts).toContain('Proposta da un locale');
  });

  it('A approves with no vintage in the request, never while typing the reason', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({});
    await open([detail()]);
    expect(host.querySelector('fieldset')).toBeNull();
    await press('r');
    await press('a', host.querySelector('textarea')!);
    expect(post).not.toHaveBeenCalled();
    await press('a');
    expect(post).toHaveBeenCalledWith('/admin/product-images/img-a/approve', {});
  });

  it('goes to another proposal without carrying the reason over', async () => {
    await open([
      detail({ slotProposals: [rival] }),
      detail({ id: 'img-b', proposedByVenue: { id: 'v-b', venueName: 'Bar Bruno' } }),
    ]);
    await press('r');
    expect(host.querySelector('textarea')).not.toBeNull();
    const link = [...host.querySelectorAll('a')].find((a) => a.textContent === 'Apri questa proposta')!;
    expect(link.getAttribute('href')).toBe('/images/img-b?proposals=true');
    await act(async () => link.click());
    await settle();
    expect(host.textContent).toContain('Proposta da Bar Bruno');
    expect(host.querySelector('textarea')).toBeNull();
  });

  it('closed meanwhile by another approval: explained, only the next one is offered', async () => {
    vi.spyOn(imageApi, 'approve').mockRejectedValue(
      new ApiError(409, 'ALREADY_HANDLED', {
        handled: { outcome: 'SUPERSEDED', by: null, at: '2026-12-22T11:00:00Z' },
      }),
    );
    await open([detail()]);
    await press('a');
    await settle();
    expect(host.textContent).toContain('Questa foto non è più in attesa');
    expect(button('Cambia comunque')).toBeUndefined();
    expect(host.querySelector('.notice button')?.textContent).toBe('Prossimo');
  });

  it('a decision already taken can still be changed on purpose', async () => {
    const approve = vi.spyOn(imageApi, 'approve').mockRejectedValueOnce(
      new ApiError(409, 'ALREADY_HANDLED', {
        handled: { outcome: 'REJECTED', by: null, at: '2026-12-22T11:00:00Z' },
      }),
    );
    approve.mockResolvedValue({});
    await open([detail()]);
    await press('a');
    await settle();
    await act(async () => button('Cambia comunque')!.click());
    expect(approve).toHaveBeenLastCalledWith('img-a', true);
  });
});
