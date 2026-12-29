import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { vatApi, type VatRow } from '../api/admin';
import { api } from '../api/http';
import { I18nProvider } from '../i18n';
import { VatPage } from './VatPage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const button = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === text)!;
const click = async (text: string) => {
  await act(async () => button(text).click());
  await settle();
};
const choose = async (select: HTMLSelectElement, value: string) => {
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await settle();
};

const row = (over: Partial<VatRow> = {}): VatRow => ({
  id: 'v1',
  venueName: 'Enoteca Aurora',
  businessType: 'VENUE',
  countryCode: 'FR',
  companyName: null,
  vatNumber: null,
  vatStatus: 'VALID',
  vatCheckedAt: null,
  vatCheckAttempts: 0,
  vatNextCheckAt: null,
  vatRegisteredName: null,
  vatNameMismatch: false,
  ...over,
});

async function open(rows: VatRow[]) {
  const list = vi.spyOn(vatApi, 'list').mockResolvedValue(rows);
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <I18nProvider>
          <VatPage />
        </I18nProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
  return list;
}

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

it('filters by status, business type and country', async () => {
  const list = await open([row()]);
  expect(list).toHaveBeenLastCalledWith({ status: 'PENDING' });
  const [status, type, country] = [...host.querySelectorAll('select')] as [
    HTMLSelectElement,
    HTMLSelectElement,
    HTMLSelectElement,
  ];
  await choose(status, 'ALL');
  await choose(type, 'PRODUCER');
  await choose(country, 'GR');
  expect(list).toHaveBeenLastCalledWith({ status: 'ALL', businessType: 'PRODUCER', countryCode: 'GR' });
});

it('changes the business type only after the confirmation', async () => {
  const patch = vi.spyOn(api, 'patch').mockResolvedValue({});
  await open([row()]);
  expect(host.querySelector('tbody')!.textContent).toContain('Francia');
  await click('Cambia tipo');
  expect(button('Conferma il cambio').disabled).toBe(true);
  await choose(host.querySelector('tbody select')!, 'PRODUCER');
  expect(host.textContent).toContain('Enoteca Aurora: da «Locale» a «Produttore»');
  expect(patch).not.toHaveBeenCalled();
  await click('Conferma il cambio');
  expect(patch).toHaveBeenCalledExactlyOnceWith('/admin/venues/v1/business-type', { businessType: 'PRODUCER' });
  expect(button('Conferma il cambio')).toBeUndefined();
});

it('shows unknown codes as they are, and rows of a backend without the new fields', async () => {
  await open([
    row({ businessType: 'IMPORTER', countryCode: '??', vatStatus: 'NEW_STATUS' }),
    row({ id: 'v2', businessType: undefined, countryCode: undefined }),
  ]);
  for (const code of ['IMPORTER', '??', 'NEW_STATUS']) expect(host.textContent).toContain(code);
  expect(host.querySelectorAll('tbody tr')).toHaveLength(2);
});
