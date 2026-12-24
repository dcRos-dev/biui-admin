import { describe, expect, it } from 'vitest';
import { cameFromCatalog, catalogFrom, withParam } from './catalog';

const params = (text: string) => new URLSearchParams(text);

describe('catalogFrom', () => {
  it('reads filters, order and page', () => {
    expect(catalogFrom(params('q= rosso &type=WINE&country=IT&sort=recent&page=3'))).toEqual({
      q: 'rosso',
      type: 'WINE',
      countryCode: 'IT',
      sort: 'recent',
      page: 3,
    });
  });
  it('an address written by hand never reaches the backend as it is', () => {
    const read = catalogFrom(params('type=WATER&sort=x&page=-2&q=%20'));
    expect(read).toEqual({ q: undefined, type: undefined, countryCode: undefined, sort: 'name', page: 1 });
    expect(catalogFrom(params('page=1.5')).page).toBe(1);
  });
});

describe('withParam', () => {
  it('a new filter goes back to the first page, a new page keeps the filters', () => {
    expect(withParam(params('type=WINE&page=4'), 'q', 'rosso').toString()).toBe('type=WINE&q=rosso');
    expect(withParam(params('type=WINE&page=4'), 'page', '5').toString()).toBe('type=WINE&page=5');
    expect(withParam(params('type=WINE'), 'type', undefined).toString()).toBe('');
  });
});

describe('cameFromCatalog', () => {
  it('only an address of the catalog', () => {
    expect(cameFromCatalog({ from: '/catalog?q=a&page=2' })).toBe('/catalog?q=a&page=2');
    expect(cameFromCatalog({ from: '/catalog' })).toBe('/catalog');
    for (const other of [null, undefined, {}, { from: '/products' }, { from: '//evil.example' }, { from: 3 }]) {
      expect(cameFromCatalog(other)).toBeNull();
    }
  });
});
