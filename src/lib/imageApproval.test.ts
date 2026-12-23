import { describe, expect, it } from 'vitest';
import { detail, shown } from '../test/fixtures';
import { approvalPlan } from './imageApproval';

const other = (id: string) => ({
  id,
  previewUrls: null,
  createdInVenue: null,
  confirmedAt: null,
  reviewReasons: [],
});

describe('approvalPlan', () => {
  it('adds the photo when the product has none', () => {
    expect(approvalPlan(detail())).toEqual({
      button: 'image.approve',
      effect: 'effect.add.photo',
      closes: 0,
      current: null,
    });
  });
  it('replaces the photo the product has', () => {
    const plan = approvalPlan(detail({ productImages: [shown('now'), shown('logo', 'LOGO')] }));
    expect(plan.button).toBe('image.approveReplace');
    expect(plan.effect).toBe('effect.replace.photo');
    expect(plan.current?.id).toBe('now');
  });
  it('photo and logo do not mix', () => {
    const plan = approvalPlan(detail({ role: 'LOGO', productImages: [shown('now')] }));
    expect(plan.effect).toBe('effect.add.logo');
    expect(plan.current).toBeNull();
  });
  it('confirms the photo already shown', () => {
    const plan = approvalPlan(detail({ id: 'now', status: 'APPROVED', productImages: [shown('now')] }));
    expect(plan.button).toBe('image.approve');
    expect(plan.effect).toBe('effect.keep.photo');
  });
  it('counts the other proposals it closes', () => {
    expect(approvalPlan(detail({ slotProposals: [other('b'), other('c')] })).closes).toBe(2);
  });
});
