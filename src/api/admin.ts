// W2: product editing, restore, direct photo upload, VAT, statistics, events
// and reference lists. Shapes written from docs/admin-portal.md and the
// controllers of the backend (the OpenAPI document leaves most answers out).

import { api, send } from './http';
import type { Page, Product } from './types';

// ---- Product edit ----------------------------------------------------------

export interface GrapeInput {
  name: string;
  percentage?: number;
}

export interface VesselInput {
  phase: 'FERMENTATION' | 'AGING';
  vesselTypeId: string;
  otherText?: string | null;
  months?: number | null;
}

export interface SparklingInput {
  method?: string | null;
  dosage?: string | null;
  style?: string | null;
  isReserve?: boolean;
  isVintage?: boolean;
  monthsOnLees?: number | null;
}

export interface ProductPatch {
  name?: string;
  producer?: string;
  ABV?: number;
  countryCode?: string | null;
  regionId?: string | null;
  isGlutenFree?: boolean;
  isAlcoholFree?: boolean;
  isVegan?: boolean;
  allergens?: string[] | null;
  aromaIds?: string[];
  wine?: {
    category?: string;
    features?: string[];
    classification?: string | null;
    grapes?: GrapeInput[];
    vessels?: VesselInput[];
    sparkling?: SparklingInput;
  };
  beer?: {
    styleId?: string;
    colorBand?: string;
    isFiltered?: boolean;
    isPasteurized?: boolean;
  };
  spirit?: {
    categoryId?: string;
    ageYears?: number;
    caskType?: string;
    baseIngredient?: string;
    distillation?: string;
    isCaskStrength?: boolean;
  };
  force?: boolean;
}

export interface EditedProduct extends Product {
  canEdit?: boolean;
}

export const editApi = {
  /** `etag` is the version read: if it is not the current one, 409 PRODUCT_CONFLICT. */
  update: async (id: string, patch: ProductPatch, etag: string | null) => {
    const reply = await send<EditedProduct>(`/product/${id}`, {
      method: 'PATCH',
      body: patch,
      headers: etag ? { 'If-Match': etag } : undefined,
    });
    return { product: reply.data, etag: reply.headers.get('ETag') };
  },
  restore: (productId: string, revisionId: string, force = false) =>
    api.post<unknown>(
      `/admin/products/${productId}/revisions/${revisionId}/restore`,
      force ? { force: true } : {},
    ),
};

/** 409 PRODUCT_CONFLICT: what the product is now and what changed since. */
export interface ProductConflictBody {
  current: Product;
  changedFields: string[];
}

// ---- Reference lists (public routes the app also uses) ----------------------

export interface Region {
  id: string;
  name: string;
  kind?: string;
}
export interface Aroma {
  id: string;
  key: string;
  name: string;
  group: { key: string; name: string };
}
export interface VesselTypeRef {
  id: string;
  code: string;
  name: string;
  material: string;
}
export interface BeerStyleRef {
  id: string;
  name: string;
  fermentation: string;
  family: string | null;
  verified?: boolean;
}
export interface SpiritCategoryRef {
  id: string;
  name: string;
  family: string;
  familyId: string | null;
}

export const refApi = {
  regions: (country: string, type?: string) =>
    api.get<Region[]>('/region', { country, type }),
  aromas: () => api.get<Aroma[]>('/aroma'),
  vesselTypes: () => api.get<VesselTypeRef[]>('/vessel-types'),
  beerStyles: () => api.get<BeerStyleRef[]>('/beer-style'),
  spiritCategories: () => api.get<SpiritCategoryRef[]>('/spirit-category'),
  grapes: (q?: string) => api.get<Array<{ id?: string; name: string }>>('/grape', { q }),
};

// ---- Direct photo upload -----------------------------------------------------

export const IMAGE_ROLES = ['PACKSHOT', 'LOGO'] as const;
export const SILHOUETTES = [
  'WINE_BOTTLE',
  'SPARKLING_BOTTLE',
  'BEER_BOTTLE',
  'CAN',
  'SPIRIT_BOTTLE',
  'FREE',
] as const;

export const uploadApi = {
  upload: (
    productId: string,
    role: (typeof IMAGE_ROLES)[number],
    file: File,
    options: { silhouette?: string; removeBackground: boolean },
  ) => {
    const form = new FormData();
    form.append('file', file);
    if (options.silhouette) form.append('silhouette', options.silhouette);
    form.append('removeBackground', String(options.removeBackground));
    return api.put<{ imageId?: string; id?: string; status?: string }>(
      `/admin/products/${productId}/images/${role}`,
      form,
    );
  },
};

// ---- VAT numbers ---------------------------------------------------------------

export type VatFilter =
  | 'ALL'
  | 'NOT_CHECKED'
  | 'PENDING'
  | 'VALID'
  | 'INVALID'
  | 'UNAVAILABLE'
  | 'MANUALLY_APPROVED'
  | 'NAME_MISMATCH';

export interface VatRow {
  id: string;
  venueName: string | null;
  /** One of BUSINESS_TYPES; a code this version does not know is shown as it is. */
  businessType?: string;
  countryCode?: string;
  companyName: string | null;
  vatNumber: string | null;
  vatStatus: string;
  vatCheckedAt: string | null;
  vatCheckAttempts: number;
  vatNextCheckAt: string | null;
  vatRegisteredName: string | null;
  vatNameMismatch: boolean;
}

export interface VatReport {
  checked: number;
  totals: Record<string, number>;
  rows: Array<Record<string, unknown>>;
}

export interface VenueListQuery {
  status: VatFilter;
  businessType?: string;
  countryCode?: string;
}

/** The backend never answers with more venues than this. */
export const VENUE_LIST_LIMIT = 200;

export const vatApi = {
  /** Without a status the backend answers with the PENDING ones only. */
  list: (query: VenueListQuery) => api.get<VatRow[]>('/admin/venues/vat', { ...query }),
  report: () => api.get<VatReport>('/admin/venues/vat/report'),
  approve: (id: string) => api.post<VatRow>(`/admin/venues/${id}/vat/approve`),
  check: (id: string) => api.post<VatRow>(`/admin/venues/${id}/vat/check`),
};

// ---- Venues ----------------------------------------------------------------------

export const BUSINESS_TYPES = ['VENUE', 'PRODUCER', 'DISTRIBUTOR'] as const;

export const venueApi = {
  setBusinessType: (id: string, businessType: string) =>
    api.patch<Pick<VatRow, 'id' | 'venueName' | 'businessType' | 'countryCode'>>(
      `/admin/venues/${id}/business-type`,
      { businessType },
    ),
};

// ---- Statistics ------------------------------------------------------------------

export interface StatsQuery {
  from?: string;
  to?: string;
  region?: string;
  productType?: string;
}

export interface StatsOverview {
  from: string;
  to: string;
  timeZone: string;
  minSessions: number;
  filters: { region: string | null; productType: string | null };
  firstRecordedOn: string | null;
  totals: Record<string, number | null>;
  topProducts: Array<{
    productId: string;
    name: string | null;
    producer: string | null;
    productType: string | null;
    views: number;
    sessions: number;
  }>;
  topVenues: Array<{
    venueId: string;
    venueName: string | null;
    city: string | null;
    region: string | null;
    views: number;
    sessions: number;
  }>;
  regions: Array<{ region: string; views: number; sessions: number }>;
}

export const statsApi = {
  overview: (query: StatsQuery) => api.get<StatsOverview>('/admin/stats/overview', { ...query }),
  images: (days: number) =>
    api.get<Record<string, unknown>>('/admin/product-images/stats', { days }),
};

// ---- Venue events (the posters) --------------------------------------------------

export interface VenueHit {
  id: string;
  venueName: string | null;
  businessType?: string;
  countryCode?: string;
}

export interface VenueEvent {
  id: string;
  title: string;
  [field: string]: unknown;
}

export const eventApi = {
  forVenue: (venueId: string) =>
    api.get<VenueEvent[] | { items: VenueEvent[] }>(`/venue/${venueId}/events`),
  remove: (id: string, reason: string) =>
    api.del<{ success: boolean }>(`/admin/events/${id}`, undefined, { body: { reason } }),
};

/** Lists come bare or in { items }: one way to read both. */
export function itemsOf<T>(value: T[] | { items: T[] } | undefined | null): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : (value.items ?? []);
}

// ---- Reference lists of the ADMIN ----------------------------------------------------

export interface AdminVesselType {
  id: string;
  code: string;
  names?: Record<string, string>;
  name?: string;
  aliases?: string[];
  material: string;
  isActive: boolean;
  sortOrder: number;
  [field: string]: unknown;
}

export interface VesselTypeInput {
  code?: string;
  names: Record<string, string>;
  aliases?: string[];
  material: string;
  isActive?: boolean;
  sortOrder?: number;
}

export interface AdminListRow {
  id: string;
  verified?: boolean;
  [field: string]: unknown;
}

export const referenceApi = {
  vesselTypes: () => api.get<AdminVesselType[]>('/admin/vessel-types'),
  otherTexts: () => api.get<Array<{ text: string; count: number }>>('/admin/vessel-types/other-texts'),
  createVessel: (body: VesselTypeInput & { code: string }) =>
    api.post<AdminVesselType>('/admin/vessel-types', body),
  updateVessel: (id: string, body: Partial<VesselTypeInput>) =>
    api.patch<AdminVesselType>(`/admin/vessel-types/${id}`, body),
  beerStyles: (verified?: boolean) => api.get<AdminListRow[]>('/admin/beer-styles', { verified }),
  verifyBeerStyle: (id: string) => api.post<unknown>(`/admin/beer-styles/${id}/verify`),
  vintages: (verified?: boolean) => api.get<AdminListRow[]>('/admin/product-vintages', { verified }),
  verifyVintage: (id: string) => api.post<unknown>(`/admin/product-vintages/${id}/verify`),
};

// ---- Audit log ---------------------------------------------------------------------------

export interface AuditEntry {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  createdAt: string;
  admin?: { id: string; email: string; displayName: string | null } | null;
  adminId?: string | null;
  details?: unknown;
  ip?: string | null;
}

export interface AuditFilters {
  action?: string;
  entityType?: string;
  entityId?: string;
  from?: string;
  to?: string;
}

export const auditApi = {
  list: (filters: AuditFilters, cursor: string | null, limit: number) =>
    api.get<Page<AuditEntry>>('/admin/audit', { ...filters, cursor, limit }),
};
