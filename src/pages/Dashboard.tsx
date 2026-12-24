import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { queueApi } from '../api/endpoints';
import type { ClaimType, ReviewReason } from '../api/types';
import { useAuth } from '../auth/AuthProvider';
import { Icon, type IconName } from '../components/Icon';
import { Notice } from '../components/Notice';
import { PageHead } from '../components/PageHead';
import { Empty, ErrorState, Loading } from '../components/States';
import { useI18n, type Key } from '../i18n';
import { adminName } from '../lib/claims';
import { counted } from '../lib/imageApproval';
import { routeFor, useTakeNext } from '../lib/useTakeNext';

const REASONS: ReviewReason[] = ['REPORTED', 'FLAGGED_TEXT', 'NEW'];
const QUEUES: Record<ClaimType, { title: Key; one: Key; icon: IconName; tone: string }> = {
  PRODUCT_REVIEW: { title: 'queue.products', one: 'claimType.PRODUCT_REVIEW', icon: 'bottle', tone: 'tone-flame' },
  PRODUCT_IMAGE: { title: 'queue.images', one: 'claimType.PRODUCT_IMAGE', icon: 'photo', tone: 'tone-orange' },
  CONTENT_FLAG: { title: 'queue.flags', one: 'claimType.CONTENT_FLAG', icon: 'flag', tone: 'tone-lavender' },
};
const TYPES = Object.keys(QUEUES) as ClaimType[];

export function DashboardPage() {
  const { admin } = useAuth();
  const { t, date, error } = useI18n();
  const next = useTakeNext();
  const summary = useQuery({
    queryKey: ['summary'],
    queryFn: queueApi.summary,
    refetchInterval: 60_000,
  });

  if (summary.isPending) return <Loading />;
  if (summary.isError) return <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />;
  const data = summary.data;
  const total = data.productReview.total + data.productImage.total + data.contentFlag.total;
  const waiting = counted('summary.waiting.one', 'summary.waiting.many', total);

  return (
    <>
      <PageHead
        title={t('summary.hello', { name: admin?.displayName || admin?.email || '' })}
        hint={total === 0 ? t('summary.waiting.none') : t(waiting.key, waiting.params)}
      />
      {next.error != null && <Notice kind="error">{error(next.error)}</Notice>}
      <div className="cards">
        <Todo type="PRODUCT_REVIEW" total={data.productReview.total} next={next}>
          {REASONS.map((reason) => (
            <Link key={reason} className="chip" to={`/products?reason=${reason}`}>
              {t(`reason.${reason}`)} · {data.productReview.byReason[reason] ?? 0}
            </Link>
          ))}
          <Link className="chip" to="/products?withPendingImage=true">
            {t('summary.withPendingImage')} · {data.productReview.withPendingImage}
          </Link>
        </Todo>
        <Todo type="PRODUCT_IMAGE" total={data.productImage.total} next={next}>
          <Link className="chip" to="/images?proposals=true">
            {t('filter.proposals')}
          </Link>
          <Link className="chip" to="/images">
            {t('summary.openList')}
          </Link>
        </Todo>
        <Todo type="CONTENT_FLAG" total={data.contentFlag.total} next={next}>
          <Link className="chip" to="/flags">
            {t('summary.openList')}
          </Link>
        </Todo>
      </div>

      <div className="cards">
        <section>
          <h2>{t('summary.mine')}</h2>
          {data.mine.length === 0 ? (
            <div className="card">
              <Empty>{t('summary.noneMine')}</Empty>
            </div>
          ) : (
            <ul className="rows">
              {data.mine.map((claim) => (
                <li key={`${claim.entityType}-${claim.entityId}`}>
                  <Link to={routeFor(claim)}>
                    <Icon name={QUEUES[claim.entityType].icon} />
                    <span className="grow">{t(QUEUES[claim.entityType].one)}</span>
                    <span className="muted">{t('summary.until', { when: date(claim.claimedUntil) })}</span>
                    <strong>{t('summary.resume')}</strong>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2>{t('summary.team')}</h2>
          {data.claims.length === 0 ? (
            <div className="card">
              <Empty>{t('summary.noTeam')}</Empty>
            </div>
          ) : (
            <ul className="rows">
              {data.claims.map((row) => {
                const me = row.admin.id === admin?.id;
                const name = adminName(row.admin);
                return (
                  <li key={row.admin.id}>
                    <div>
                      <span className={me ? 'avatar' : 'avatar other'} aria-hidden="true">
                        {name.charAt(0).toUpperCase()}
                      </span>
                      <strong className="grow">
                        {name}
                        {me ? ` (${t('summary.you')})` : ''}
                      </strong>
                      {TYPES.filter((type) => (row[type] ?? 0) > 0).map((type) => (
                        <span
                          key={type}
                          className="mini"
                          role="img"
                          title={t(QUEUES[type].title)}
                          aria-label={`${t(QUEUES[type].title)}: ${row[type]}`}
                        >
                          <Icon name={QUEUES[type].icon} size={18} />
                          {row[type]}
                        </span>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

/** One queue: how many, the shortcuts into it, and the button to start. */
function Todo({
  type,
  total,
  next,
  children,
}: {
  type: ClaimType;
  total: number;
  next: ReturnType<typeof useTakeNext>;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const { title, icon, tone } = QUEUES[type];
  return (
    <section className="card todo">
      <header>
        <span className={`disc ${tone}`}>
          <Icon name={icon} size={26} />
        </span>
        <h2>{t(title)}</h2>
        <p className="big">{total}</p>
      </header>
      <div className="chips">{children}</div>
      <div className="take">
        <button type="button" onClick={() => next.take(type)} disabled={next.pending}>
          {t('action.takeNext')}
        </button>
        {next.empty === type && <p className="hint">{t('queue.noneFree')}</p>}
      </div>
    </section>
  );
}
