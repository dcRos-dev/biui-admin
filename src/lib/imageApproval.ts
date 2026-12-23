import type { ProductImageDetail, SlotImage } from '../api/types';
import type { Key } from '../i18n';

// A product has one photo and one logo: approving replaces the one it has.

export interface Text {
  key: Key;
  params?: Record<string, string | number>;
}

/** Singular and plural of a counted text. */
export function counted(one: Key, many: Key, n: number): Text {
  return n === 1 ? { key: one } : { key: many, params: { n } };
}

export interface ApprovalPlan {
  button: 'image.approve' | 'image.approveReplace';
  effect: Key;
  /** Other proposals closed by the approval. */
  closes: number;
  /** What the product shows today for this role. */
  current: SlotImage | null;
}

/** What approving this photo does: told before pressing the button. */
export function approvalPlan(
  image: Pick<ProductImageDetail, 'id' | 'role' | 'productImages' | 'slotProposals'>,
): ApprovalPlan {
  const current = image.productImages.find((p) => p.role === image.role) ?? null;
  // The photo on screen may be the one already shown (approved automatically).
  const replaces = current !== null && current.id !== image.id;
  const verb = replaces ? 'replace' : current ? 'keep' : 'add';
  return {
    button: replaces ? 'image.approveReplace' : 'image.approve',
    effect: image.role === 'LOGO' ? `effect.${verb}.logo` : `effect.${verb}.photo`,
    closes: image.slotProposals.length,
    current,
  };
}
