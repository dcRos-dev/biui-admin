import { describe, expect, it } from 'vitest';
import { changedFieldNames, formatValue, humanize } from './format';

describe('formatValue', () => {
  it('empty values', () => {
    expect(formatValue(null)).toBe('-');
    expect(formatValue(undefined)).toBe('-');
    expect(formatValue('')).toBe('-');
    expect(formatValue([])).toBe('-');
  });
  it('booleans use the given words', () => {
    expect(formatValue(true, 'Sì', 'No')).toBe('Sì');
    expect(formatValue(false, 'Sì', 'No')).toBe('No');
  });
  it('lists of grapes and aromas', () => {
    expect(formatValue([{ name: 'Sangiovese', percentage: 80 }, { name: 'Merlot', percentage: null }])).toBe(
      'Sangiovese (80%), Merlot',
    );
  });
  it('numbers and unknown objects', () => {
    expect(formatValue(13.5)).toBe('13.5');
    expect(formatValue({ a: 1 })).toBe('{"a":1}');
  });
});

describe('humanize', () => {
  it('splits camel case', () => {
    expect(humanize('isGlutenFree')).toBe('Is gluten free');
    expect(humanize('aging_months')).toBe('Aging months');
  });
});

describe('changedFieldNames', () => {
  it('reads names from a list or an object', () => {
    expect(changedFieldNames(['name', { field: 'producer' }, 5])).toEqual(['name', 'producer']);
    expect(changedFieldNames({ name: { from: 'a', to: 'b' } })).toEqual(['name']);
    expect(changedFieldNames(null)).toEqual([]);
  });
});
