import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claimApi, imageApi, queueApi } from '../api/endpoints';
import { ApiError } from '../api/errors';
import type { Claim, ProductImageDetail, ProductImageItem } from '../api/types';
import { I18nProvider } from '../i18n';
import { detail, item, shown } from '../test/fixtures';
import { ImageReviewPage } from './ImageReview';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const button = (text: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.startsWith(text));
const press = (key: string, target: EventTarget = window) =>
  act(async () => void target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));
const typeYear = async (value: string) => {
  const input = host.querySelector<HTMLInputElement>('input[type=number]')!;
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  return input;
};

async function open(images: ProductImageDetail[], waiting: ProductImageItem[] = []) {
  vi.spyOn(imageApi, 'detail').mockImplementation(async (id) => images.find((i) => i.id === id)!);
  vi.spyOn(queueApi, 'imagesOfProduct').mockResolvedValue(waiting);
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
    await open([detail({ slotProposals: [rival], productImages: [shown('gen', null)] })]);
    expect(host.textContent).toContain('Proposta da Enoteca Aurora');
    expect(host.textContent).toContain('2019, senza annata');
    expect(host.textContent).toContain('Sostituisce la foto generica.');
    expect(host.textContent).toContain('L’altra proposta per questa casella verrà chiusa.');
    expect(host.textContent).toContain('Proposta da un locale');
    expect(host.textContent).not.toContain('PROPOSED_BY_VENUE');
    await act(async () => button('Approva e sostituisci')!.click());
    expect(approve).toHaveBeenCalledWith('img-a', { vintageYear: null }, false);
  });

  it('A uses the scope chosen, never while the year is typed', async () => {
    const approve = vi.spyOn(imageApi, 'approve').mockResolvedValue({});
    await open([detail()], [item(), item({ id: 'x', vintageYear: 2018 }), item({ id: 'y', vintageYear: 2018 })]);
    const input = await typeYear('2018');
    expect(host.textContent).toContain('Aggiunge la foto del 2018.');
    expect(host.textContent).toContain('Le altre 2 proposte per questa casella verranno chiuse.');
    await press('a', input);
    expect(approve).not.toHaveBeenCalled();
    await press('a');
    expect(approve).toHaveBeenCalledWith('img-a', { vintageYear: 2018 }, false);
  });

  it('a year out of range stops button and shortcut', async () => {
    const approve = vi.spyOn(imageApi, 'approve').mockResolvedValue({});
    await open([detail()]);
    await typeYear('1800');
    expect(button('Approva')!.disabled).toBe(true);
    await press('a');
    expect(approve).not.toHaveBeenCalled();
  });

  it('a logo has no scope to choose and sends no vintage', async () => {
    const approve = vi.spyOn(imageApi, 'approve').mockResolvedValue({});
    await open([detail({ role: 'LOGO' })]);
    expect(host.querySelector('fieldset')).toBeNull();
    await press('a');
    expect(approve).toHaveBeenCalledWith('img-a', {}, false);
  });

  it('goes to another proposal without carrying the scope over', async () => {
    await open([
      detail({ slotProposals: [rival] }),
      detail({ id: 'img-b', vintageYear: null, proposedByVenue: { id: 'v-b', venueName: 'Bar Bruno', listedVintages: [] } }),
    ]);
    await typeYear('2018');
    const link = [...host.querySelectorAll('a')].find((a) => a.textContent === 'Apri questa proposta')!;
    expect(link.getAttribute('href')).toBe('/images/img-b?proposals=true');
    await act(async () => link.click());
    await settle();
    expect(host.textContent).toContain('Proposta da Bar Bruno');
    expect(host.querySelector<HTMLInputElement>('input[type=radio]')!.checked).toBe(true);
    expect(host.textContent).toContain('Aggiunge la foto generica');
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

  it('a decision already taken can still be changed, with the same scope', async () => {
    const approve = vi.spyOn(imageApi, 'approve').mockRejectedValueOnce(
      new ApiError(409, 'ALREADY_HANDLED', {
        handled: { outcome: 'REJECTED', by: null, at: '2026-12-22T11:00:00Z' },
      }),
    );
    approve.mockResolvedValue({});
    await open([detail({ vintageYear: 2019 })]);
    await press('a');
    await settle();
    await act(async () => button('Cambia comunque')!.click());
    expect(approve).toHaveBeenLastCalledWith('img-a', { vintageYear: 2019 }, true);
  });
});
