import { describe, expect, it } from 'vitest';
import { detail, item, shown } from '../test/fixtures';
import { approvalPlan, initialScope, parseVintage, slotLabel, slotTaken } from './imageScope';

const NOW = new Date('2026-12-22T12:00:00Z');
const ALL = { mode: 'ALL', year: '' } as const;
const year = (y: number | string) => ({ mode: 'YEAR', year: String(y) }) as const;
const other = (id: string) => ({
  id,
  previewUrls: null,
  createdInVenue: null,
  confirmedAt: null,
  reviewReasons: [],
});

describe('parseVintage', () => {
  it('from 1900 to next year, as the backend', () => {
    expect(parseVintage('1900', NOW)).toBe(1900);
    expect(parseVintage(' 2027 ', NOW)).toBe(2027);
    for (const bad of ['1899', '2028', '', '19', '2019.5', '2e3', 'abcd']) {
      expect(parseVintage(bad, NOW), bad).toBeNull();
    }
  });
});

describe('initialScope', () => {
  it('starts from the proposal', () => {
    expect(initialScope(detail({ vintageYear: 2019 }))).toEqual({ mode: 'YEAR', year: '2019' });
    expect(initialScope(detail({ vintageYear: null })).mode).toBe('ALL');
  });
  it('prepares the year only when the venue lists a single vintage', () => {
    const venue = (listedVintages: Array<number | null>) =>
      detail({ proposedByVenue: { id: 'v', venueName: null, listedVintages } });
    expect(initialScope(venue([null, 2019])).year).toBe('2019');
    expect(initialScope(venue([2018, 2019])).year).toBe('');
    expect(initialScope(venue([])).year).toBe('');
  });
});

describe('approvalPlan: the request', () => {
  it('null for every vintage, the number for one, nothing for a logo', () => {
    expect(approvalPlan(detail({ vintageYear: 2019 }), ALL, [], NOW)?.body).toEqual({ vintageYear: null });
    expect(approvalPlan(detail(), year(2019), [], NOW)?.body).toEqual({ vintageYear: 2019 });
    expect(approvalPlan(detail({ role: 'LOGO' }), ALL, [], NOW)?.body).toEqual({});
    expect(approvalPlan(detail({ role: 'LOGO' }), year(2019), [], NOW)?.body).toEqual({});
  });
  it('no request with a year the backend refuses', () => {
    expect(approvalPlan(detail(), year(''), [], NOW)).toBeNull();
    expect(approvalPlan(detail(), year(1850), [], NOW)).toBeNull();
  });
});

describe('approvalPlan: button, effect and photo of the slot', () => {
  const productImages = [shown('gen', null), shown('y18', 2018), shown('logo', null, 'LOGO')];

  it('replaces the photo of the slot', () => {
    const plan = approvalPlan(detail({ productImages }), ALL, [], NOW);
    expect(plan?.button).toBe('image.approveReplace');
    expect(plan?.effects).toEqual([{ key: 'effect.replace.all' }]);
    expect(plan?.current).toMatchObject({ image: { id: 'gen' }, fallback: false });
    expect(approvalPlan(detail({ productImages }), year(2018), [], NOW)?.effects).toEqual([
      { key: 'effect.replace.vintage', params: { year: 2018 } },
    ]);
  });
  it('adds to an empty slot, and shows the generic one as generic', () => {
    const plan = approvalPlan(detail({ productImages }), year(2019), [], NOW);
    expect(plan?.button).toBe('image.approve');
    expect(plan?.effects).toEqual([{ key: 'effect.add.vintage', params: { year: 2019 } }]);
    expect(plan?.current).toMatchObject({ image: { id: 'gen' }, fallback: true });
  });
  it('never falls back on the photo of another vintage', () => {
    const plan = approvalPlan(detail({ productImages: [shown('y18', 2018)] }), year(2019), [], NOW);
    expect(plan?.current).toBeNull();
  });
  it('a logo looks only at logos', () => {
    const plan = approvalPlan(detail({ role: 'LOGO', productImages: [shown('gen', null)] }), ALL, [], NOW);
    expect(plan?.effects).toEqual([{ key: 'effect.add.logo' }]);
    expect(plan?.current).toBeNull();
  });
  it('a photo already visible is confirmed, or leaves its slot empty', () => {
    const image = detail({ id: 'gen', status: 'APPROVED', proposal: false, productImages });
    expect(approvalPlan(image, ALL, [], NOW)).toMatchObject({
      button: 'image.approve',
      effects: [{ key: 'effect.keep.all' }],
    });
    expect(approvalPlan(image, year(2019), [], NOW)?.effects).toEqual([
      { key: 'effect.add.vintage', params: { year: 2019 } },
      { key: 'effect.leaves.all' },
    ]);
  });
});

describe('approvalPlan: proposals closed', () => {
  const image = detail({ slotProposals: [other('b'), other('c')] });
  const waiting = [
    item({ id: 'img-a' }),
    item({ id: 'b' }),
    item({ id: 'c' }),
    item({ id: 'd', vintageYear: 2019 }),
    item({ id: 'e', vintageYear: 2019, confirmed: false }),
    item({ id: 'f', vintageYear: 2019, status: 'APPROVED' }),
    item({ id: 'g', vintageYear: 2020 }),
    item({ id: 'h', role: 'LOGO' }),
  ];
  it('counts the slot chosen, not the one proposed', () => {
    expect(approvalPlan(image, ALL, waiting, NOW)?.closes).toBe(2);
    expect(approvalPlan(image, year(2019), waiting, NOW)?.closes).toBe(1);
    expect(approvalPlan(image, year(2017), waiting, NOW)?.closes).toBe(0);
  });
  it('unknown for another slot until the list is there', () => {
    expect(approvalPlan(image, ALL, null, NOW)?.closes).toBe(2);
    expect(approvalPlan(image, year(2019), null, NOW)?.closes).toBeNull();
  });
});

describe('slotLabel and slotTaken', () => {
  it('names the slot', () => {
    expect(slotLabel({ role: 'PACKSHOT', vintageYear: null }).key).toBe('scope.all');
    expect(slotLabel({ role: 'PACKSHOT', vintageYear: 2019 }).params).toEqual({ year: 2019 });
    expect(slotLabel({ role: 'LOGO', vintageYear: null }).key).toBe('scope.logo');
  });
  it('a vintage showing the generic photo is still free', () => {
    const photo = { id: 'x', urls: {}, source: 'USER_UPLOAD', vintageYear: null };
    const product = {
      images: { PACKSHOT: photo, LOGO: null },
      vintages: [
        { year: 2019, image: { ...photo, source: 'GENERIC' as const } },
        { year: 2018, image: { ...photo, source: 'VINTAGE' as const } },
      ],
    };
    expect(slotTaken(product, 'PACKSHOT', null)).toBe(true);
    expect(slotTaken(product, 'LOGO', null)).toBe(false);
    expect(slotTaken(product, 'PACKSHOT', 2019)).toBe(false);
    expect(slotTaken(product, 'PACKSHOT', 2018)).toBe(true);
  });
});
