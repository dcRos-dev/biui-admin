// The product form as plain data: draft <-> product <-> PATCH body, and the
// choice between two versions on a conflict. No React here.

import type { ProductPatch } from '../api/admin';
import type { Product } from '../api/types';

export type Tri = 'unset' | 'true' | 'false';

export interface GrapeRow {
  name: string;
  percentage: string;
}
export interface VesselRow {
  phase: 'FERMENTATION' | 'AGING';
  vesselTypeId: string;
  otherText: string;
  months: string;
}
export interface SparklingDraft {
  method: string;
  dosage: string;
  style: string;
  isReserve: boolean;
  isVintage: boolean;
  monthsOnLees: string;
}

/** Every key is the name the revisions use for the field, so a conflict can point at it. */
export interface Draft {
  name: string;
  producer: string;
  ABV: string;
  countryCode: string;
  regionId: string;
  isGlutenFree: Tri;
  isAlcoholFree: Tri;
  isVegan: Tri;
  /** null = not declared, [] = none, list = contains. */
  allergens: string[] | null;
  aromas: string[];
  'wine.category': string;
  'wine.features': string[];
  'wine.classification': string;
  'wine.grapes': GrapeRow[];
  'wine.vessels': VesselRow[];
  'wine.sparkling': SparklingDraft;
  'beer.styleId': string;
  'beer.colorBand': string;
  'beer.isFiltered': Tri;
  'beer.isPasteurized': Tri;
  'spirit.categoryId': string;
  'spirit.ageYears': string;
  'spirit.caskType': string;
  'spirit.baseIngredient': string;
  'spirit.distillation': string;
  'spirit.isCaskStrength': Tri;
}

export type DraftKey = keyof Draft;

export const ALLERGENS = [
  'GLUTEN',
  'CRUSTACEANS',
  'EGGS',
  'FISH',
  'PEANUTS',
  'SOYBEANS',
  'MILK',
  'TREE_NUTS',
  'CELERY',
  'MUSTARD',
  'SESAME',
  'SULPHITES',
  'LUPIN',
  'MOLLUSCS',
] as const;
export const WINE_CATEGORIES = ['RED', 'WHITE', 'ROSE', 'ORANGE', 'SPARKLING', 'DESSERT'] as const;
export const WINE_FEATURES = [
  'ORGANIC',
  'BIODYNAMIC',
  'TRIPLE_A',
  'VIN_METHODE_NATURE',
  'UNFILTERED',
  'FRIZZANTE',
] as const;
export const SPARKLING_METHODS = ['CLASSIC', 'CHARMAT'] as const;
export const SPARKLING_DOSAGES = ['PAS_DOSE', 'EXTRA_BRUT', 'BRUT', 'EXTRA_DRY', 'DRY', 'DEMI_SEC'] as const;
export const SPARKLING_STYLES = ['BLANC_DE_BLANCS', 'BLANC_DE_NOIRS', 'ROSE', 'RED', 'CUVEE'] as const;
export const BEER_COLORS = ['PALE', 'GOLDEN', 'AMBER', 'DARK'] as const;
export const SPIRIT_BASES = ['GRAIN', 'GRAPE', 'AGAVE', 'SUGARCANE', 'FRUIT', 'POTATO', 'OTHER'] as const;
export const SPIRIT_DISTILLATIONS = ['POT_STILL', 'COLUMN_STILL', 'HYBRID'] as const;
export const MAX_VESSELS = 6;
export const VESSEL_MONTHS_MAX = 120;
export const MONTHS_ON_LEES_MAX = 240;

// Same list as the backend (shared/wine/classifications.ts).
const CLASSIFICATIONS_BY_COUNTRY: Record<string, readonly string[]> = {
  IT: ['DOCG', 'DOC', 'IGT', 'VINO'],
  FR: ['AOC', 'IGP', 'VIN_DE_FRANCE'],
  ES: ['DOCA', 'DO', 'IGP', 'VINO'],
  PT: ['DOC', 'IGP'],
  DE: ['PRADIKATSWEIN', 'QUALITATSWEIN', 'LANDWEIN'],
  AT: ['DAC', 'QUALITATSWEIN', 'LANDWEIN'],
};
const EU = new Set(
  'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' '),
);

export function classificationsFor(country: string): readonly string[] {
  if (!country) return [];
  return CLASSIFICATIONS_BY_COUNTRY[country] ?? (EU.has(country) ? ['DOP', 'IGP'] : []);
}

// ---- Product -> draft ------------------------------------------------------------

type Obj = Record<string, unknown>;

const obj = (value: unknown): Obj => (value && typeof value === 'object' ? (value as Obj) : {});
const text = (value: unknown): string =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const tri = (value: unknown): Tri => (value === true ? 'true' : value === false ? 'false' : 'unset');

function abvText(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : '';
}

export function draftOf(product: Product): Draft {
  const p = product as unknown as Obj;
  const wine = obj(p.wine);
  const beer = obj(p.beer);
  const spirit = obj(p.spirit);
  const sparkling = obj(wine.sparkling);
  const allergens = p.allergens;
  return {
    name: text(p.name),
    producer: text(p.producer),
    ABV: abvText(p.ABV),
    countryCode: text(p.countryCode),
    regionId: text(obj(p.region).id) || text(p.regionId),
    isGlutenFree: tri(p.isGlutenFree),
    isAlcoholFree: tri(p.isAlcoholFree),
    isVegan: tri(p.isVegan),
    allergens: Array.isArray(allergens) ? (allergens as string[]).map(String) : null,
    aromas: list(p.aromas)
      .map((a) => text(obj(a).id))
      .filter(Boolean),
    'wine.category': text(wine.category),
    'wine.features': list(wine.features).map(String),
    'wine.classification': text(wine.classification),
    'wine.grapes': list(wine.grapes).map((g) => ({
      name: text(obj(g).name),
      percentage: text(obj(g).percentage),
    })),
    'wine.vessels': list(wine.vessels).map((v) => ({
      phase: obj(v).phase === 'AGING' ? 'AGING' : 'FERMENTATION',
      vesselTypeId: text(obj(obj(v).vesselType).id),
      otherText: text(obj(v).otherText),
      months: text(obj(v).months),
    })),
    'wine.sparkling': {
      method: text(sparkling.method),
      dosage: text(sparkling.dosage),
      style: text(sparkling.style),
      isReserve: sparkling.isReserve === true,
      isVintage: sparkling.isVintage === true,
      monthsOnLees: text(sparkling.monthsOnLees),
    },
    'beer.styleId': text(obj(beer.style).id),
    'beer.colorBand': text(beer.colorBand),
    'beer.isFiltered': tri(beer.isFiltered),
    'beer.isPasteurized': tri(beer.isPasteurized),
    'spirit.categoryId': text(obj(spirit.category).id),
    'spirit.ageYears': text(spirit.ageYears),
    'spirit.caskType': text(spirit.caskType),
    'spirit.baseIngredient': text(spirit.baseIngredient),
    'spirit.distillation': text(spirit.distillation),
    'spirit.isCaskStrength': tri(spirit.isCaskStrength),
  };
}

// ---- Which keys belong to which type ---------------------------------------------

export const BASE_KEYS: DraftKey[] = [
  'name',
  'producer',
  'ABV',
  'countryCode',
  'regionId',
  'isGlutenFree',
  'isAlcoholFree',
  'isVegan',
  'allergens',
  'aromas',
];

export function keysFor(type: string): DraftKey[] {
  if (type === 'WINE') {
    return [
      ...BASE_KEYS,
      'wine.category',
      'wine.features',
      'wine.classification',
      'wine.grapes',
      'wine.vessels',
      'wine.sparkling',
    ];
  }
  if (type === 'BEER') return [...BASE_KEYS, 'beer.styleId', 'beer.colorBand', 'beer.isFiltered', 'beer.isPasteurized'];
  if (type === 'SPIRIT') {
    return [
      ...BASE_KEYS,
      'spirit.categoryId',
      'spirit.ageYears',
      'spirit.caskType',
      'spirit.baseIngredient',
      'spirit.distillation',
      'spirit.isCaskStrength',
    ];
  }
  return BASE_KEYS;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function changedKeys(type: string, before: Draft, after: Draft): DraftKey[] {
  return keysFor(type).filter((key) => !same(before[key], after[key]));
}

// ---- Draft -> PATCH body --------------------------------------------------------------

const boolOf = (value: Tri): boolean | undefined =>
  value === 'true' ? true : value === 'false' ? false : undefined;
const intOrNull = (value: string): number | null => {
  const t = value.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};

/** Only the fields that changed; `undefined` where a value cannot be sent. */
export function patchOf(type: string, before: Draft, after: Draft): ProductPatch {
  const patch: ProductPatch = {};
  const wine: NonNullable<ProductPatch['wine']> = {};
  const beer: NonNullable<ProductPatch['beer']> = {};
  const spirit: NonNullable<ProductPatch['spirit']> = {};

  for (const key of changedKeys(type, before, after)) {
    switch (key) {
      case 'name':
        patch.name = after.name.trim();
        break;
      case 'producer':
        patch.producer = after.producer.trim();
        break;
      case 'ABV': {
        const n = Number(after.ABV.replace(',', '.'));
        if (after.ABV.trim() && Number.isFinite(n)) patch.ABV = n;
        break;
      }
      case 'countryCode':
        patch.countryCode = after.countryCode || null;
        break;
      case 'regionId':
        patch.regionId = after.regionId || null;
        break;
      case 'isGlutenFree':
      case 'isAlcoholFree':
      case 'isVegan': {
        const value = boolOf(after[key]);
        if (value !== undefined) patch[key] = value;
        break;
      }
      case 'allergens':
        patch.allergens = after.allergens;
        break;
      case 'aromas':
        patch.aromaIds = after.aromas;
        break;
      case 'wine.category':
        wine.category = after['wine.category'];
        break;
      case 'wine.features':
        wine.features = after['wine.features'];
        break;
      case 'wine.classification':
        wine.classification = after['wine.classification'] || null;
        break;
      case 'wine.grapes':
        wine.grapes = after['wine.grapes']
          .filter((g) => g.name.trim())
          .map((g) => {
            const percentage = intOrNull(g.percentage);
            return percentage === null
              ? { name: g.name.trim() }
              : { name: g.name.trim(), percentage };
          });
        break;
      case 'wine.vessels':
        wine.vessels = after['wine.vessels']
          .filter((v) => v.vesselTypeId)
          .map((v) => ({
            phase: v.phase,
            vesselTypeId: v.vesselTypeId,
            otherText: v.otherText.trim() || null,
            months: intOrNull(v.months),
          }));
        break;
      case 'wine.sparkling': {
        const s = after['wine.sparkling'];
        wine.sparkling = {
          method: s.method || null,
          dosage: s.dosage || null,
          style: s.style || null,
          isReserve: s.isReserve,
          isVintage: s.isVintage,
          monthsOnLees: intOrNull(s.monthsOnLees),
        };
        break;
      }
      case 'beer.styleId':
        if (after['beer.styleId']) beer.styleId = after['beer.styleId'];
        break;
      case 'beer.colorBand':
        if (after['beer.colorBand']) beer.colorBand = after['beer.colorBand'];
        break;
      case 'beer.isFiltered': {
        const value = boolOf(after['beer.isFiltered']);
        if (value !== undefined) beer.isFiltered = value;
        break;
      }
      case 'beer.isPasteurized': {
        const value = boolOf(after['beer.isPasteurized']);
        if (value !== undefined) beer.isPasteurized = value;
        break;
      }
      case 'spirit.categoryId':
        if (after['spirit.categoryId']) spirit.categoryId = after['spirit.categoryId'];
        break;
      case 'spirit.ageYears': {
        const n = intOrNull(after['spirit.ageYears']);
        if (n !== null) spirit.ageYears = n;
        break;
      }
      case 'spirit.caskType':
        spirit.caskType = after['spirit.caskType'].trim();
        break;
      case 'spirit.baseIngredient':
        if (after['spirit.baseIngredient']) spirit.baseIngredient = after['spirit.baseIngredient'];
        break;
      case 'spirit.distillation':
        if (after['spirit.distillation']) spirit.distillation = after['spirit.distillation'];
        break;
      case 'spirit.isCaskStrength': {
        const value = boolOf(after['spirit.isCaskStrength']);
        if (value !== undefined) spirit.isCaskStrength = value;
        break;
      }
    }
  }
  if (Object.keys(wine).length) patch.wine = wine;
  if (Object.keys(beer).length) patch.beer = beer;
  if (Object.keys(spirit).length) patch.spirit = spirit;
  return patch;
}

// ---- Checks the form can do before asking ----------------------------------------------

export type FormProblem =
  | 'name'
  | 'producer'
  | 'abv'
  | 'grapesShare'
  | 'grapesDuplicate'
  | 'vesselOther'
  | 'vesselMonths'
  | 'tooManyVessels'
  | 'lees'
  | 'age';

export function problemsOf(type: string, draft: Draft): FormProblem[] {
  const found: FormProblem[] = [];
  if (!draft.name.trim()) found.push('name');
  if (!draft.producer.trim()) found.push('producer');
  if (draft.ABV.trim()) {
    const n = Number(draft.ABV.replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || n > 100) found.push('abv');
  }
  if (type === 'WINE') {
    const grapes = draft['wine.grapes'].filter((g) => g.name.trim());
    const shares = grapes.map((g) => intOrNull(g.percentage) ?? 0);
    if (shares.some((n) => n < 0 || n > 100) || shares.reduce((a, b) => a + b, 0) > 100) {
      found.push('grapesShare');
    }
    const names = grapes.map((g) => g.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) found.push('grapesDuplicate');
    if (draft['wine.vessels'].length > MAX_VESSELS) found.push('tooManyVessels');
    for (const v of draft['wine.vessels']) {
      const months = intOrNull(v.months);
      if (months !== null && (months < 0 || months > VESSEL_MONTHS_MAX)) found.push('vesselMonths');
    }
    const lees = intOrNull(draft['wine.sparkling'].monthsOnLees);
    if (lees !== null && (lees < 0 || lees > MONTHS_ON_LEES_MAX)) found.push('lees');
  }
  if (type === 'SPIRIT') {
    const age = intOrNull(draft['spirit.ageYears']);
    if (age !== null && age < 0) found.push('age');
  }
  return [...new Set(found)];
}

// ---- Conflict: mine or theirs, field by field -----------------------------------------------

/** The draft key a field name of a revision belongs to (null: not a field of the form). */
export function draftKeyFor(field: string): DraftKey | null {
  const aliases: Record<string, DraftKey> = {
    'beer.style': 'beer.styleId',
    'spirit.category': 'spirit.categoryId',
    'wine.vessels': 'wine.vessels',
    'wine.grapes': 'wine.grapes',
    aromaIds: 'aromas',
  };
  if (field in aliases) return aliases[field] ?? null;
  if (field.startsWith('wine.sparkling')) return 'wine.sparkling';
  const known = Object.keys(draftOf({} as Product)) as DraftKey[];
  return known.includes(field as DraftKey) ? (field as DraftKey) : null;
}

export interface ConflictRow {
  field: string;
  key: DraftKey;
  mine: unknown;
  current: unknown;
}

/** The fields that changed on the server AND that I changed too: those need a choice. */
export function conflictRows(
  type: string,
  base: Draft,
  mine: Draft,
  current: Draft,
  changedFields: string[],
): ConflictRow[] {
  const mineChanged = new Set(changedKeys(type, base, mine));
  const rows: ConflictRow[] = [];
  const seen = new Set<DraftKey>();
  for (const field of changedFields) {
    const key = draftKeyFor(field);
    if (!key || seen.has(key) || !mineChanged.has(key)) continue;
    if (same(mine[key], current[key])) continue;
    seen.add(key);
    rows.push({ field, key, mine: mine[key], current: current[key] });
  }
  return rows;
}

/**
 * The draft after the choices: the server's version, with my own edits on top,
 * except the fields where the ADMIN kept the server's value.
 */
export function mergeChoices(
  type: string,
  base: Draft,
  mine: Draft,
  current: Draft,
  keepCurrent: ReadonlySet<DraftKey>,
): Draft {
  const merged = { ...current } as Record<DraftKey, unknown>;
  for (const key of changedKeys(type, base, mine)) {
    if (!keepCurrent.has(key)) merged[key] = mine[key];
  }
  return merged as unknown as Draft;
}

/** `If-Match` value of a product read: the quoted updatedAt, as the ETag header has it. */
export function etagOf(product: Product): string {
  return `"${product.updatedAt}"`;
}
