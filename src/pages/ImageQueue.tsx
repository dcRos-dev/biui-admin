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
import { useTakeNext } from '../lib/useTakeNext';

const CLAIMS: ClaimFilter[] = ['MINE', 'FREE', 'OTHERS'];

export function ImageQueuePage() {
  const { admin } = useAuth();
  const { t, date } = useI18n();
  const [params, setParams] = useSearchParams();
  const raw = params.get('claim');
  const claim = CLAIMS.find((c) => c === raw);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const next = useTakeNext();

  useEffect(() => {
    setCursors([null]);
  }, [claim]);

  const page = cursors.length - 1;
  const query = useQuery({
    queryKey: ['image-queue', claim ?? '', cursors[page]],
    queryFn: () => queueApi.images(claim, cursors[page] ?? null, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <h1>{t('queue.images')}</h1>
      <div className="filters">
        <label>
          {t('filter.claim')}
          <select
            value={claim ?? ''}
            onChange={(e) => {
              const copy = new URLSearchParams(params);
              if (e.target.value) copy.set('claim', e.target.value);
              else copy.delete('claim');
              setParams(copy, { replace: true });
            }}
          >
            <option value="">{t('filter.all')}</option>
            {CLAIMS.map((v) => (
              <option key={v} value={v}>
                {t(`claimFilter.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => next.take('PRODUCT_IMAGE')} disabled={next.pending}>
          {t('action.takeNext')}
        </button>
      </div>
      {next.empty === 'PRODUCT_IMAGE' && <Notice kind="info">{t('queue.noneFree')}</Notice>}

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
                <th>{t('col.status')}</th>
                <th>{t('col.reviewState')}</th>
                <th>{t('col.claim')}</th>
                <th>{t('col.created')}</th>
              </tr>
            </thead>
            <tbody>
              {query.data.items.map((item) => {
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
                      <Link to={`/images/${item.id}`}>
                        <strong>{item.product.name}</strong>
                      </Link>
                      <div className="muted">{item.product.producer}</div>
                    </td>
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
