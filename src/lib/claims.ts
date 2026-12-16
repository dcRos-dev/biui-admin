import type { AdminRef } from '../api/types';

export type ClaimStatus = 'FREE' | 'MINE' | 'OTHER';

export interface ClaimLike {
  claimedBy: AdminRef | null;
  claimedUntil: string | null;
}

/** Who holds an element, as the list shows it. An expired claim is free. */
export function claimStatus(
  item: ClaimLike,
  myId: string,
  now = Date.now(),
): ClaimStatus {
  if (!item.claimedBy || !item.claimedUntil) return 'FREE';
  if (Date.parse(item.claimedUntil) <= now) return 'FREE';
  return item.claimedBy.id === myId ? 'MINE' : 'OTHER';
}

export function adminName(admin: AdminRef): string {
  return admin.displayName || admin.email;
}
