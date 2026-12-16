import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { queueApi } from '../api/endpoints';
import type { ClaimType, ReviewReason } from '../api/types';
import { useAuth } from '../auth/AuthProvider';
import { Empty, ErrorState, Loading } from '../components/States';
import { Notice } from '../components/Notice';
import { useI18n, type Key } from '../i18n';
import { adminName } from '../lib/claims';
import { routeFor, useTakeNext } from '../lib/useTakeNext';

const REASONS: ReviewReason[] = ['FLAGGED_TEXT', 'REPORTED', 'NEW'];
const CLAIM_LABELS: Record<ClaimType, Key> = {
  PRODUCT_REVIEW: 'queue.products',
  PRODUCT_IMAGE: 'queue.images',
  CONTENT_FLAG: 'queue.flags',
};

export function DashboardPage() {
  const { admin } = useAuth();
  const { t, error } = useI18n();
  const next = useTakeNext();
  const summary = useQuery({
    queryKey: ['summary'],
    queryFn: queueApi.summary,
    refetchInterval: 60_000,
  });

  if (summary.isPending) return <Loading />;
  if (summary.isError) return <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />;
  const data = summary.data;
  const nobodyFree = (type: ClaimType) => next.empty === type;

  return (
    <>
      <h1>{t('summary.title')}</h1>
      {next.error != null && <Notice kind="error">{error(next.error)}</Notice>}
      <div className="cards">
        <section className="card">
          <h2>{t('queue.products')}</h2>
          <p className="big">{data.productReview.total}</p>
          <ul className="plain">
            {REASONS.map((reason) => (
              <li key={reason}>
                <Link to={`/products?reason=${reason}`}>{t(`reason.${reason}`)}</Link>:{' '}
                {data.productReview.byReason[reason] ?? 0}
              </li>
            ))}
            <li>
              <Link to="/products?withPendingImage=true">{t('summary.withPendingImage')}</Link>:{' '}
              {data.productReview.withPendingImage}
            </li>
          </ul>
          <TakeNext type="PRODUCT_REVIEW" next={next} none={nobodyFree('PRODUCT_REVIEW')} />
        </section>
        <section className="card">
          <h2>{t('queue.images')}</h2>
          <p className="big">{data.productImage.total}</p>
          <p>
            <Link to="/images">{t('summary.openList')}</Link>
          </p>
          <TakeNext type="PRODUCT_IMAGE" next={next} none={nobodyFree('PRODUCT_IMAGE')} />
        </section>
        <section className="card">
          <h2>{t('queue.flags')}</h2>
          <p className="big">{data.contentFlag.total}</p>
          <p>
            <Link to="/flags">{t('summary.openList')}</Link>
          </p>
          <TakeNext type="CONTENT_FLAG" next={next} none={nobodyFree('CONTENT_FLAG')} />
        </section>
      </div>

      <section>
        <h2>{t('summary.mine')}</h2>
        {data.mine.length === 0 ? (
          <Empty>{t('summary.noneMine')}</Empty>
        ) : (
          <ul className="plain">
            {data.mine.map((claim) => (
              <li key={`${claim.entityType}-${claim.entityId}`}>
                <Link to={routeFor(claim)}>
                  {t(CLAIM_LABELS[claim.entityType])} - {claim.entityId.slice(0, 8)}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>{t('summary.team')}</h2>
        <table className="table">
          <thead>
            <tr>
              <th>{t('summary.admin')}</th>
              {(Object.keys(CLAIM_LABELS) as ClaimType[]).map((type) => (
                <th key={type}>{t(CLAIM_LABELS[type])}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.claims.map((row) => (
              <tr key={row.admin.id}>
                <td>
                  {adminName(row.admin)}
                  {row.admin.id === admin?.id ? ` (${t('summary.you')})` : ''}
                </td>
                {(Object.keys(CLAIM_LABELS) as ClaimType[]).map((type) => (
                  <td key={type}>{row[type] ?? 0}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function TakeNext({
  type,
  next,
  none,
}: {
  type: ClaimType;
  next: ReturnType<typeof useTakeNext>;
  none: boolean;
}) {
  const { t } = useI18n();
  return (
    <>
      <button type="button" onClick={() => next.take(type)} disabled={next.pending}>
        {t('action.takeNext')}
      </button>
      {none && <p className="hint">{t('queue.noneFree')}</p>}
    </>
  );
}
