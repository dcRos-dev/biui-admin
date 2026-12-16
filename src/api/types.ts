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

export interface Product extends ProductSummary {
  updatedAt: string;
  createdAt: string;
  imageUrl?: string | null;
  images?: Record<string, Record<string, string | null> | null>;
  region?: { name?: string } | null;
  allergens?: unknown;
  aromas?: unknown;
  wine?: Record<string, unknown>;
  beer?: Record<string, unknown>;
  spirit?: Record<string, unknown>;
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
}

export type VariantUrls = Record<string, string | null>;

export interface ProductImageItem extends ClaimFields {
  id: string;
  productId: string;
  role: string;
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

export interface ProductImageDetail extends ProductImageItem {
  reviewReasons?: string[];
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
