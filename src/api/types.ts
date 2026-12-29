// Shapes of the answers. Where the OpenAPI document describes the answer
// the types follow it (see schema.d.ts, `npm run api:generate`); the ones it
// leaves out are written here from docs/admin-portal.md of the backend.

export type ClaimType = 'PRODUCT_REVIEW' | 'PRODUCT_IMAGE' | 'CONTENT_FLAG';
export type ClaimFilter = 'MINE' | 'FREE' | 'OTHERS';
export type ProductType = 'WINE' | 'BEER' | 'SPIRIT' | 'FERMENTED';
export type ReviewReason = 'FLAGGED_TEXT' | 'REPORTED' | 'NEW';

export interface AdminRef {
  id: string;
  displayName: string;
  email: string;
}

export interface Claim {
  entityType: ClaimType;
  entityId: string;
  productId: string | null;
  claimedBy: AdminRef;
  claimedUntil: string;
}

export interface ClaimFields {
  claimedBy: AdminRef | null;
  claimedUntil: string | null;
}

export interface AdminProfile {
  id: string;
  email: string;
  displayName: string | null;
}

export interface Session {
  accessToken: string;
  expiresIn: number;
  sessionExpiresAt: string;
  admin: AdminProfile;
  remainingRecoveryCodes?: number;
}

export interface ConfirmedSession extends Session {
  recoveryCodes: string[];
}

export type LoginStep =
  | { step: 'MFA_REQUIRED'; mfaToken: string }
  | { step: 'MFA_SETUP_REQUIRED'; setupToken: string };

export interface MfaSetup {
  secret: string;
  otpauthUrl: string;
  issuer: string;
  account: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface VenueRef {
  id: string;
  venueName: string | null;
}

export interface ProductSummary {
  id: string;
  type: ProductType;
  name: string;
  producer: string;
  verified: boolean;
  [field: string]: unknown;
}

export interface ReviewItem extends ClaimFields {
  product: ProductSummary;
  origin: string;
  createdInVenue: VenueRef | null;
  reason: ReviewReason;
  openReports: number;
  openFlags: number;
  createdAt: string;
  lastEdit: unknown;
  hasPendingImage: boolean;
}

export interface ProductPhoto {
  id: string;
  urls: VariantUrls;
}

export interface Product extends ProductSummary {
  updatedAt: string;
  createdAt: string;
  imageUrl?: string | null;
  /** One per role: the photo and the logo. */
  images?: Record<string, ProductPhoto | null>;
  region?: { name?: string } | null;
  allergens?: unknown;
  aromas?: unknown;
  wine?: Record<string, unknown>;
  beer?: Record<string, unknown>;
  spirit?: Record<string, unknown>;
}

/** GET /product: numbered pages. `limit` is the one really used (the server caps it). */
export interface CatalogResult {
  items: Product[];
  total: number;
  page: number;
  limit: number;
}

export interface ProductReport {
  id: string;
  reason: string;
  message: string;
  status: string;
  reporterKind: string;
  venue: VenueRef | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ProductRevision {
  id: string;
  number: number;
  kind: string;
  actor: { userId: string | null; label: string };
  venue: VenueRef | null;
  changes: unknown;
  restoredFromId: string | null;
  createdAt: string;
}

/** The text of an open flag on a note or a description of a venue. */
export interface FlaggedVenueText {
  text: string;
  /** PENDING: hidden from the customers; VISIBLE: they still see it. */
  status: string;
  venue: { id: string; venueName: string };
  /** Only for a note. */
  product: { id: string; name: string; producer: string } | null;
  /** null: the AI did not answer, or is off. */
  ai: { offensive: boolean; relevant: boolean; category: string; confidence: number } | null;
}

/** An image of a venue to judge: a poster, or a logo or cover reported by a customer. */
export interface FlaggedMedia {
  kind: string;
  url: string;
  /** Only for a poster: what the customers see meanwhile. */
  previousUrl: string | null;
  venue: { id: string; venueName: string };
  /** 0-1 for each signal; null: the AI did not answer, or the image was reported. */
  signals: Record<string, number> | null;
}

export interface ContentFlag extends ClaimFields {
  id: string;
  entityType: string;
  entityId: string;
  productId: string | null;
  field: string;
  level: string;
  reason: string;
  status: string;
  createdAt: string;
  closedAt: string | null;
  /** Notes and descriptions of the venues, while the flag is open. */
  venueText?: FlaggedVenueText | null;
  /** Posters, logos and covers, while the flag is open. */
  media?: FlaggedMedia | null;
}

export type VariantUrls = Record<string, string | null>;

export interface ProductImageItem extends ClaimFields {
  id: string;
  productId: string;
  role: 'PACKSHOT' | 'LOGO';
  /** Proposed by a venue that cannot edit the product. */
  proposal: boolean;
  proposedByVenue: VenueRef | null;
  /** Other photos waiting for the same product and role. */
  otherProposals: number;
  venuesWithProduct: number;
  reviewReasons: string[];
  processingStatus: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  confirmed: boolean;
  maskScore: number | null;
  lowConfidence: boolean;
  previewUrls: VariantUrls | null;
  errorCode: string | null;
  product: { id: string; name: string; producer: string; type: string; verified: boolean };
  silhouette: unknown;
  reviewState: string;
  source: string | null;
  quality: unknown;
  moderation: unknown;
  captureMeta: unknown;
  createdInVenue: VenueRef | null;
  createdAt: string;
  confirmedAt: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
}

/** Another photo waiting for the same product and role. */
export interface SlotProposal {
  id: string;
  previewUrls: VariantUrls | null;
  createdInVenue: VenueRef | null;
  confirmedAt: string | null;
  reviewReasons: string[];
}

/** What the product shows today: one per role. */
export interface SlotImage {
  id: string;
  role: 'PACKSHOT' | 'LOGO';
  reviewState: string;
  urls: VariantUrls;
}

export interface ProductImageDetail extends ProductImageItem {
  slotProposals: SlotProposal[];
  productImages: SlotImage[];
  expectedStatus?: string;
  originalUrl: string | null;
  originalUrlExpiresAt: string | null;
}

export interface SummaryCounts {
  productReview: {
    total: number;
    byReason: Partial<Record<ReviewReason, number>>;
    withPendingImage: number;
  };
  productImage: { total: number };
  contentFlag: { total: number };
  claims: Array<
    { admin: AdminRef } & Partial<Record<ClaimType, number>>
  >;
  mine: Claim[];
}

/** Success of a decision when another ADMIN held the claim. */
export interface DecisionResult {
  claimOverridden?: AdminRef;
  [field: string]: unknown;
}
