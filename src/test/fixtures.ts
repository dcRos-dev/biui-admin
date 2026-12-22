import type { ProductImageDetail, ProductImageItem, SlotImage } from '../api/types';

const urls = (id: string) => ({ sm: `https://img.test/${id}/sm.webp`, md: `https://img.test/${id}/md.webp`, lg: `https://img.test/${id}/lg.webp` });

export function item(over: Partial<ProductImageItem> = {}): ProductImageItem {
  const id = over.id ?? 'img-a';
  return {
    id,
    productId: 'prod-1',
    role: 'PACKSHOT',
    vintageYear: null,
    proposal: true,
    proposedByVenue: { id: 'v-a', venueName: 'Enoteca Aurora', listedVintages: [2019, null] },
    otherProposals: 0,
    venuesWithProduct: 3,
    reviewReasons: ['PROPOSED_BY_VENUE'],
    processingStatus: 'READY',
    status: 'PENDING',
    confirmed: true,
    maskScore: 0.8,
    lowConfidence: false,
    previewUrls: urls(id),
    errorCode: null,
    product: { id: 'prod-1', name: 'Rosso di Prova', producer: 'Cantina Esempio', type: 'WINE', verified: true },
    silhouette: 'WINE_BOTTLE',
    reviewState: 'NONE',
    source: 'USER_UPLOAD',
    quality: null,
    moderation: null,
    captureMeta: null,
    createdInVenue: { id: 'v-a', venueName: 'Enoteca Aurora' },
    createdAt: '2026-12-22T09:00:00.000Z',
    confirmedAt: '2026-12-22T09:01:00.000Z',
    reviewedAt: null,
    rejectionReason: null,
    claimedBy: null,
    claimedUntil: null,
    ...over,
  };
}

export function detail(over: Partial<ProductImageDetail> = {}): ProductImageDetail {
  return {
    ...item(over),
    slotProposals: [],
    productImages: [],
    originalUrl: null,
    originalUrlExpiresAt: null,
    ...over,
  };
}

export function shown(id: string, vintageYear: number | null, role: SlotImage['role'] = 'PACKSHOT'): SlotImage {
  return { id, role, vintageYear, reviewState: 'ADMIN', urls: urls(id) };
}
