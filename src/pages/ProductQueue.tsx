import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { queueApi, type ReviewFilters } from '../api/endpoints';
import type { ClaimFilter, ReviewReason } from '../api/types';
import { useAuth } from '../auth/AuthProvider';
import { ChoiceChips, ToggleChip } from '../components/Chips';
import { ClaimBadge } from '../components/ClaimBadge';
import { Icon } from '../components/Icon';
import { Notice } from '../components/Notice';
import { PageHead } from '../components/PageHead';
import { Pager } from '../components/Pager';
import { Empty, ErrorState, Loading } from '../components/States';
import { PAGE_SIZE } from '../config';
import { useI18n } from '../i18n';
import { useTakeNext } from '../lib/useTakeNext';

const REASONS: ReviewReason[] = ['FLAGGED_TEXT', 'REPORTED', 'NEW'];
const TYPES = ['WINE', 'BEER', 'SPIRIT', 'FERMENTED'] as const;
const ORIGINS = ['MANUAL', 'LABEL_SCAN', 'WEB_RESEARCH', 'ADMIN', 'DATA_IMPORT'] as const;
const CLAIMS: ClaimFilter[] = ['MINE', 'FREE', 'OTHERS'];

function filtersFrom(params: URLSearchParams): ReviewFilters {
  const pick = <T extends string>(name: string, allowed: readonly T[]) => {
    const value = params.get(name);
    return allowed.find((item) => item === value);
  };
  return {
    reason: pick('reason', REASONS),
    type: pick('type', TYPES),
    origin: pick('origin', ORIGINS),
    claim: pick('claim', CLAIMS),
    q: params.get('q') ?? undefined,
    withPendingImage: params.get('withPendingImage') === 'true',
  };
}

export function ProductQueuePage() {
  const { admin } = useAuth();
  const { t, date } = useI18n();
  const [params, setParams] = useSearchParams();
  const filters = filtersFrom(params);
  const filterKey = params.toString();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [search, setSearch] = useState(filters.q ?? '');
  const next = useTakeNext();

  // A new filter starts again from the first page.
  useEffect(() => {
    setCursors([null]);
  }, [filterKey]);

  const page = cursors.length - 1;
  const query = useQuery({
    queryKey: ['review-queue', filterKey, cursors[page]],
    queryFn: () => queueApi.products(filters, cursors[page] ?? null, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  const setFilter = (name: string, value: string | undefined) => {
    const copy = new URLSearchParams(params);
    if (value) copy.set(name, value);
    else copy.delete(name);
    setParams(copy, { replace: true });
  };

  return (
    <>
      <PageHead title={t('queue.products')}>
        <button type="button" onClick={() => next.take('PRODUCT_REVIEW', filters)} disabled={next.pending}>
          {t('action.takeNext')}
        </button>
      </PageHead>
      <div className="chips">
        <ChoiceChips
          label={t('filter.reason')}
          all={t('filter.all')}
          options={REASONS.map((value) => ({ value, label: t(`reason.${value}`) }))}
          value={filters.reason}
          onChange={(value) => setFilter('reason', value)}
        />
        <span className="chips-sep" aria-hidden="true" />
        <ToggleChip
          on={filters.withPendingImage === true}
          onChange={(on) => setFilter('withPendingImage', on ? 'true' : undefined)}
        >
          {t('filter.pendingImage')}
        </ToggleChip>
      </div>
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          setFilter('q', search.trim() || undefined);
        }}
      >
        <label className="search">
          {t('filter.search')}
          <Icon name="search" size={18} />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          {t('filter.type')}
          <select value={filters.type ?? ''} onChange={(e) => setFilter('type', e.target.value)}>
            <option value="">{t('filter.all')}</option>
            {TYPES.map((v) => (
              <option key={v} value={v}>
                {t(`type.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('filter.origin')}
          <select value={filters.origin ?? ''} onChange={(e) => setFilter('origin', e.target.value)}>
            <option value="">{t('filter.all')}</option>
            {ORIGINS.map((v) => (
              <option key={v} value={v}>
                {t(`origin.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('filter.claim')}
          <select value={filters.claim ?? ''} onChange={(e) => setFilter('claim', e.target.value)}>
            <option value="">{t('filter.all')}</option>
            {CLAIMS.map((v) => (
              <option key={v} value={v}>
                {t(`claimFilter.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="secondary">
          {t('action.search')}
        </button>
      </form>
      {next.empty === 'PRODUCT_REVIEW' && <Notice kind="info">{t('queue.noneFree')}</Notice>}

      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Empty>{t('queue.empty')}</Empty>
      ) : (
        <>
          <div className="scroll">
          <table className="table">
            <thead>
              <tr>
                <th>{t('col.product')}</th>
                <th>{t('col.type')}</th>
                <th>{t('col.reason')}</th>
                <th>{t('col.reports')}</th>
                <th>{t('col.origin')}</th>
                <th>{t('col.image')}</th>
                <th>{t('col.claim')}</th>
                <th>{t('col.created')}</th>
              </tr>
            </thead>
            <tbody>
              {query.data.items.map((item) => (
                <tr key={item.product.id}>
                  <td>
                    <Link to={`/products/${item.product.id}`}>
                      <strong>{item.product.name}</strong>
                    </Link>
                    <div className="muted">{item.product.producer}</div>
                  </td>
                  <td>
                    <span className="badge">
                      <span className={`dot kind-${item.product.type}`} />
                      {t(`type.${item.product.type}`)}
                    </span>
                  </td>
                  <td>
                    <span className={item.reason === 'NEW' ? 'badge' : 'badge warning'}>
                      {t(`reason.${item.reason}`)}
                    </span>
                  </td>
                  <td>
                    {item.openReports} / {item.openFlags}
                  </td>
                  <td>{t(`origin.${item.origin as (typeof ORIGINS)[number]}`)}</td>
                  <td>{item.hasPendingImage ? t('common.yes') : '-'}</td>
                  <td>{admin && <ClaimBadge item={item} myId={admin.id} />}</td>
                  <td className="nowrap">{date(item.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <Pager
            page={page}
            hasNext={query.data.nextCursor !== null}
            onPrev={() => setCursors((c) => c.slice(0, -1))}
            onNext={() => setCursors((c) => [...c, query.data.nextCursor])}
          />
        </>
      )}
    </>
  );
}
