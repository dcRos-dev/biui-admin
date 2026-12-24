import type { CatalogFilters } from '../api/endpoints';

export const PRODUCT_TYPES = ['WINE', 'BEER', 'SPIRIT', 'FERMENTED'] as const;
export const CATALOG_SORTS = ['name', 'recent'] as const;
export type CatalogSort = (typeof CATALOG_SORTS)[number];

/** Filters, order and page live in the address: "back" finds them again. */
export function catalogFrom(params: URLSearchParams): CatalogFilters & { sort: CatalogSort; page: number } {
  const page = Number(params.get('page'));
  return {
    q: params.get('q')?.trim() || undefined,
    type: PRODUCT_TYPES.find((type) => type === params.get('type')),
    countryCode: params.get('country') || undefined,
    sort: params.get('sort') === 'recent' ? 'recent' : 'name',
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Another filter starts from the first page; another page keeps the filters. */
export function withParam(params: URLSearchParams, name: string, value: string | undefined): URLSearchParams {
  const copy = new URLSearchParams(params);
  if (value) copy.set(name, value);
  else copy.delete(name);
  if (name !== 'page') copy.delete('page');
  return copy;
}

/**
 * The page of the catalog a product was opened from (router state, kept by a
 * reload), or null when it was opened from elsewhere.
 */
export function cameFromCatalog(state: unknown): string | null {
  const from = state && typeof state === 'object' ? (state as { from?: unknown }).from : null;
  return typeof from === 'string' && /^\/catalog(\?|$)/.test(from) ? from : null;
}
