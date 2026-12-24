import { api, send } from './http';
import type {
  CatalogResult,
  Claim,
  ClaimFilter,
  ClaimType,
  ConfirmedSession,
  ContentFlag,
  DecisionResult,
  LoginStep,
  MfaSetup,
  Page,
  Product,
  ProductImageDetail,
  ProductImageItem,
  ProductReport,
  ProductRevision,
  ReviewItem,
  ReviewReason,
  Session,
  SummaryCounts,
} from './types';

// ---- Access (no token yet: auth false) ------------------------------------

export const authApi = {
  login: (email: string, password: string) =>
    api.post<LoginStep>('/admin/auth/login', { email, password }, { auth: false }),
  setup: (setupToken: string, activationCode: string) =>
    api.post<MfaSetup>(
      '/admin/auth/mfa/setup',
      { setupToken, activationCode },
      { auth: false },
    ),
  confirm: (setupToken: string, code: string) =>
    api.post<ConfirmedSession>(
      '/admin/auth/mfa/confirm',
      { setupToken, code },
      { auth: false },
    ),
  verify: (mfaToken: string, proof: { code: string } | { recoveryCode: string }) =>
    api.post<Session>('/admin/auth/mfa/verify', { mfaToken, ...proof }, { auth: false }),
  logout: () => api.post<{ success: boolean }>('/admin/auth/logout', undefined, { auth: false }),
};

// ---- Queues ---------------------------------------------------------------

export interface ReviewFilters {
  reason?: ReviewReason;
  type?: string;
  origin?: string;
  q?: string;
  withPendingImage?: boolean;
  claim?: ClaimFilter;
}

export interface ImageFilters {
  claim?: ClaimFilter;
  /** Only the venues' proposals, the products on more menus first. */
  proposals?: boolean;
}

export const queueApi = {
  summary: () => api.get<SummaryCounts>('/admin/summary'),
  products: (filters: ReviewFilters, cursor: string | null, limit: number) =>
    api.get<Page<ReviewItem>>('/admin/products/review-queue', {
      ...filters,
      withPendingImage: filters.withPendingImage ? true : undefined,
      cursor,
      limit,
    }),
  images: (filters: ImageFilters, cursor: string | null, limit: number) =>
    api.get<Page<ProductImageItem>>('/admin/product-images', {
      ...filters,
      proposals: filters.proposals ? true : undefined,
      cursor,
      limit,
    }),
  flags: (
    query: { claim?: ClaimFilter; productId?: string; entityType?: string },
    cursor: string | null,
    limit: number,
  ) => api.get<Page<ContentFlag>>('/admin/content-flags', { ...query, cursor, limit }),
};

// ---- Claims ----------------------------------------------------------------

export const claimApi = {
  next: (type: ClaimType, filters: ReviewFilters = {}) =>
    api.post<{ claim: Claim | null }>(`/admin/queue/${type}/next`, undefined, {
      query: type === 'PRODUCT_REVIEW' ? { ...filters, withPendingImage: filters.withPendingImage ? true : undefined } : undefined,
    }),
  take: (type: ClaimType, id: string) =>
    api.post<{ claim: Claim }>(`/admin/claims/${type}/${id}`),
  heartbeat: (type: ClaimType, id: string) =>
    api.post<{ claim: Claim }>(`/admin/claims/${type}/${id}/heartbeat`),
  release: (type: ClaimType, id: string, keepalive = false) =>
    api.del<void>(`/admin/claims/${type}/${id}`, undefined, { keepalive }),
};

// ---- Product ----------------------------------------------------------------

export interface ProductRead {
  product: Product;
  /** Version read: goes back as If-Match on every edit (W2). */
  etag: string | null;
}

export interface CatalogFilters {
  /** In the name or in the producer. */
  q?: string;
  type?: string;
  countryCode?: string;
}

export const productApi = {
  /** The whole catalog, verified or not. */
  list: (filters: CatalogFilters, sort: 'name' | 'recent', page: number, limit: number) =>
    api.get<CatalogResult>('/product', {
      ...filters,
      sortBy: sort === 'recent' ? 'createdAt' : 'name',
      sortOrder: sort === 'recent' ? 'desc' : 'asc',
      page,
      limit,
    }),
  get: async (id: string): Promise<ProductRead> => {
    const reply = await send<Product>(`/product/${id}`);
    return { product: reply.data, etag: reply.headers.get('ETag') };
  },
  reports: (id: string) => api.get<ProductReport[]>(`/admin/products/${id}/reports`),
  revisions: (id: string) =>
    api.get<Page<ProductRevision>>(`/admin/products/${id}/revisions`, { limit: 20 }),
  verify: (id: string) => api.post<DecisionResult>(`/admin/products/${id}/verify`),
};

// ---- Photos -------------------------------------------------------------------

export const imageApi = {
  detail: (id: string) => api.get<ProductImageDetail>(`/admin/product-images/${id}`),
  approve: (id: string, force = false) =>
    api.post<DecisionResult>(`/admin/product-images/${id}/approve`, force ? { force } : {}),
  reject: (id: string, reason: string, force = false) =>
    api.post<DecisionResult>(`/admin/product-images/${id}/reject`, {
      reason,
      ...(force ? { force } : {}),
    }),
  remove: (id: string, force = false) =>
    api.del<DecisionResult>(`/admin/product-images/${id}`, force ? { force: true } : undefined),
};

// ---- Text flags -----------------------------------------------------------------

/** On a text of a venue: dismiss = approved, shown; confirm = refused, hidden. */
export const flagApi = {
  dismiss: (id: string) => api.post<DecisionResult>(`/admin/content-flags/${id}/dismiss`),
  confirm: (id: string) => api.post<DecisionResult>(`/admin/content-flags/${id}/confirm`),
};
