import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { queueApi } from '../api/endpoints';
import type { ClaimFilter } from '../api/types';
import { useAuth } from '../auth/AuthProvider';
import { ClaimBadge } from '../components/ClaimBadge';
import { Notice } from '../components/Notice';
import { Pager } from '../components/Pager';
import { Empty, ErrorState, Loading } from '../components/States';
import { PAGE_SIZE } from '../config';
import { useI18n, type Key } from '../i18n';
import { counted, slotLabel } from '../lib/imageScope';
import { useTakeNext } from '../lib/useTakeNext';

const CLAIMS: ClaimFilter[] = ['MINE', 'FREE', 'OTHERS'];

export function ImageQueuePage() {
  const { admin } = useAuth();
  const { t, date, error } = useI18n();
  const [params, setParams] = useSearchParams();
  const raw = params.get('claim');
  const claim = CLAIMS.find((c) => c === raw);
  const proposals = params.get('proposals') === 'true';
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const next = useTakeNext();

  useEffect(() => {
    setCursors([null]);
  }, [claim, proposals]);

  const page = cursors.length - 1;
  const query = useQuery({
    queryKey: ['image-queue', claim ?? '', proposals, cursors[page]],
    queryFn: () => queueApi.images({ claim, proposals }, cursors[page] ?? null, PAGE_SIZE),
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
      <h1>{t('queue.images')}</h1>
      <div className="filters">
        <label>
          {t('filter.claim')}
          <select
            value={claim ?? ''}
            onChange={(e) => setFilter('claim', e.target.value)}
          >
            <option value="">{t('filter.all')}</option>
            {CLAIMS.map((v) => (
              <option key={v} value={v}>
                {t(`claimFilter.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={proposals}
            onChange={(e) => setFilter('proposals', e.target.checked ? 'true' : undefined)}
          />{' '}
          {t('filter.proposals')}
        </label>
        <button type="button" onClick={() => next.take('PRODUCT_IMAGE', { proposals })} disabled={next.pending}>
          {t('action.takeNext')}
        </button>
      </div>
      {next.empty === 'PRODUCT_IMAGE' && <Notice kind="info">{t('queue.noneFree')}</Notice>}
      {next.error != null && <Notice kind="error">{error(next.error)}</Notice>}

      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Empty>{t('queue.empty')}</Empty>
      ) : (
        <>
          <table className="table">
            <thead>
              <tr>
                <th>{t('col.preview')}</th>
                <th>{t('col.product')}</th>
                <th>{t('col.scope')}</th>
                <th>{t('col.proposedBy')}</th>
                <th>{t('col.venues')}</th>
                <th>{t('col.status')}</th>
                <th>{t('col.reviewState')}</th>
                <th>{t('col.claim')}</th>
                <th>{t('col.created')}</th>
              </tr>
            </thead>
            <tbody>
              {query.data.items.map((item) => {
                const scope = slotLabel(item);
                const others = counted('proposal.others.one', 'proposal.others.many', item.otherProposals);
                const thumb = item.previewUrls?.sm ?? item.previewUrls?.md ?? null;
                return (
                  <tr key={item.id}>
                    <td>
                      {thumb ? (
                        <img className="thumb" src={thumb} alt="" loading="lazy" referrerPolicy="no-referrer" />
                      ) : (
                        '-'
                      )}
                    </td>
                    <td>
                      <Link to={`/images/${item.id}${proposals ? '?proposals=true' : ''}`}>
                        <strong>{item.product.name}</strong>
                      </Link>
                      <div className="muted">{item.product.producer}</div>
                    </td>
                    <td>{t(scope.key, scope.params)}</td>
                    <td>
                      {item.proposedByVenue
                        ? (item.proposedByVenue.venueName ?? t('proposal.unknownVenue'))
                        : '-'}
                      {item.otherProposals > 0 && (
                        <div className="muted">{t(others.key, others.params)}</div>
                      )}
                    </td>
                    <td>{item.venuesWithProduct}</td>
                    <td>{t(`imageStatus.${item.status}` as Key)}</td>
                    <td>{t(`reviewState.${item.reviewState}` as Key)}</td>
                    <td>{admin && <ClaimBadge item={item} myId={admin.id} />}</td>
                    <td>{date(item.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
