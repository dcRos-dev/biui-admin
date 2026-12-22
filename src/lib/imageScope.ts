import type { Product, ProductImageDetail, ProductImageItem, SlotImage } from '../api/types';
import type { Key } from '../i18n';

// The slot of a photo is (product, role, vintage): vintage null is the photo
// valid for every vintage. Only a packshot has vintages, a logo never does.

export const VINTAGE_YEAR_MIN = 1900;

/** Same rule as the backend: from 1900 to next year. */
export function vintageYearMax(now = new Date()): number {
  return now.getFullYear() + 1;
}

/** The year typed, or null when it is not one the backend accepts. */
export function parseVintage(text: string, now = new Date()): number | null {
  const clean = text.trim();
  if (!/^\d{4}$/.test(clean)) return null;
  const year = Number(clean);
  return year >= VINTAGE_YEAR_MIN && year <= vintageYearMax(now) ? year : null;
}

export interface Text {
  key: Key;
  params?: Record<string, string | number>;
}

/** "All the vintages", "Vintage 2019" or "Logo". */
export function slotLabel(slot: { role: string; vintageYear: number | null }): Text {
  if (slot.role === 'LOGO') return { key: 'scope.logo' };
  return slot.vintageYear === null
    ? { key: 'scope.all' }
    : { key: 'scope.vintage', params: { year: slot.vintageYear } };
}

/** Singular and plural of a counted text. */
export function counted(one: Key, many: Key, n: number): Text {
  return n === 1 ? { key: one } : { key: many, params: { n } };
}

/** What the ADMIN picked. The year stays as typed: it may not be valid yet. */
export interface Scope {
  mode: 'ALL' | 'YEAR';
  year: string;
}

/**
 * Starts from the proposal. For a generic one the year is prepared only when
 * the venue lists a single vintage: otherwise there is nothing to suggest.
 */
export function initialScope(
  image: Pick<ProductImageDetail, 'vintageYear' | 'proposedByVenue'>,
): Scope {
  if (image.vintageYear !== null) return { mode: 'YEAR', year: String(image.vintageYear) };
  const listed = (image.proposedByVenue?.listedVintages ?? []).filter((y) => y !== null);
  return { mode: 'ALL', year: listed.length === 1 ? String(listed[0]) : '' };
}

/** The other photos an approval in this slot closes. */
export function waitingInSlot(
  waiting: ProductImageItem[],
  slot: { role: string; vintageYear: number | null },
  exceptId: string,
): number {
  return waiting.filter(
    (w) =>
      w.id !== exceptId &&
      w.status === 'PENDING' &&
      w.confirmed &&
      w.role === slot.role &&
      w.vintageYear === slot.vintageYear,
  ).length;
}

export interface ApprovalPlan {
  /** Body of the approval: null = every vintage, a year, or nothing (logo). */
  body: { vintageYear?: number | null };
  button: 'image.approve' | 'image.approveReplace';
  effects: Text[];
  /** Other proposals closed by the approval; null when not known (yet). */
  closes: number | null;
  /** The photo of the chosen slot, or the generic one shown in its place. */
  current: { image: SlotImage; fallback: boolean } | null;
  slot: { role: string; vintageYear: number | null };
}

/**
 * From the photo, the scope chosen and what the product has today: the request,
 * the button and the lines that tell what happens. null = the year is not valid.
 *
 * The backend closes the proposals of the slot CHOSEN, not of the one proposed:
 * `slotProposals` covers only the latter, `waiting` (every photo of the product
 * waiting for the ADMIN) all of them.
 */
export function approvalPlan(
  image: ProductImageDetail,
  scope: Scope,
  waiting: ProductImageItem[] | null,
  now = new Date(),
): ApprovalPlan | null {
  const isLogo = image.role === 'LOGO';
  const vintageYear = isLogo || scope.mode === 'ALL' ? null : parseVintage(scope.year, now);
  if (!isLogo && scope.mode === 'YEAR' && vintageYear === null) return null;

  const slot = { role: image.role, vintageYear };
  const sameRole = image.productImages.filter((p) => p.role === image.role);
  const inSlot = sameRole.find((p) => p.vintageYear === vintageYear) ?? null;
  const generic = sameRole.find((p) => p.vintageYear === null) ?? null;
  const replaces = inSlot !== null && inSlot.id !== image.id;

  const verb = replaces ? 'replace' : inSlot ? 'keep' : 'add';
  const effects: Text[] = [
    isLogo
      ? { key: `effect.${verb}.logo` }
      : vintageYear === null
        ? { key: `effect.${verb}.all` }
        : { key: `effect.${verb}.vintage`, params: { year: vintageYear } },
  ];
  // Already visible elsewhere: approving it here empties the slot it had.
  const leaves = sameRole.find((p) => p.id === image.id && p.vintageYear !== vintageYear);
  if (leaves) {
    effects.push(
      leaves.vintageYear === null
        ? { key: 'effect.leaves.all' }
        : { key: 'effect.leaves.vintage', params: { year: leaves.vintageYear } },
    );
  }

  const closes =
    vintageYear === image.vintageYear
      ? image.slotProposals.length
      : waiting && waitingInSlot(waiting, slot, image.id);

  return {
    body: isLogo ? {} : { vintageYear },
    button: replaces ? 'image.approveReplace' : 'image.approve',
    effects,
    closes,
    current: inSlot
      ? { image: inSlot, fallback: false }
      : generic
        ? { image: generic, fallback: true }
        : null,
    slot,
  };
}

/** Direct upload: does the slot already show a photo of its own? */
export function slotTaken(
  product: Pick<Product, 'images' | 'vintages'>,
  role: string,
  vintageYear: number | null,
): boolean {
  if (vintageYear === null) return Boolean(product.images?.[role]);
  return (product.vintages ?? []).some(
    (v) => v.year === vintageYear && v.image?.source === 'VINTAGE',
  );
}
