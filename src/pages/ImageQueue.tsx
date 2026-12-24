import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { queueApi } from '../api/endpoints';
import type { ClaimFilter, ProductImageItem } from '../api/types';
import { useAuth } from '../auth/AuthProvider';
import { ChoiceChips, ToggleChip } from '../components/Chips';
import { ClaimBadge } from '../components/ClaimBadge';
import { Notice } from '../components/Notice';
import { PageHead } from '../components/PageHead';
import { Pager } from '../components/Pager';
import { Empty, ErrorState, Loading } from '../components/States';
import { PAGE_SIZE } from '../config';
import { useI18n, type Key } from '../i18n';
import { counted } from '../lib/imageApproval';
import { useTakeNext } from '../lib/useTakeNext';

const CLAIMS: ClaimFilter[] = ['MINE', 'FREE', 'OTHERS'];

export function ImageQueuePage() {
  const { admin } = useAuth();
  const { t, error } = useI18n();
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
      <PageHead title={t('queue.images')}>
        <button type="button" onClick={() => next.take('PRODUCT_IMAGE', { proposals })} disabled={next.pending}>
          {t('action.takeNext')}
        </button>
      </PageHead>
      <div className="chips queue-filters">
        <ToggleChip on={proposals} onChange={(on) => setFilter('proposals', on ? 'true' : undefined)}>
          {t('filter.proposals')}
        </ToggleChip>
        <span className="chips-sep" aria-hidden="true" />
        <ChoiceChips
          label={t('filter.claim')}
          all={t('filter.all')}
          options={CLAIMS.map((value) => ({ value, label: t(`claimFilter.${value}`) }))}
          value={claim}
          onChange={(value) => setFilter('claim', value)}
        />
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
          <ul className="tiles">
            {query.data.items.map((item) => (
              <li key={item.id}>
                <ImageTile item={item} search={proposals ? '?proposals=true' : ''} myId={admin?.id} />
              </li>
            ))}
          </ul>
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

/** One photo waiting, like a product of the app's catalog. */
function ImageTile({ item, search, myId }: { item: ProductImageItem; search: string; myId?: string }) {
  const { t, date } = useI18n();
  const url = item.previewUrls?.md ?? item.previewUrls?.lg ?? item.previewUrls?.sm ?? null;
  const others = counted('proposal.others.one', 'proposal.others.many', item.otherProposals);
  const menus = counted('image.menus.one', 'image.menus.many', item.venuesWithProduct);
  return (
    <Link className="tile" to={`/images/${item.id}${search}`}>
      <span className="photo">
        {url ? <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" /> : t('image.none')}
      </span>
      <span className="tile-text">
        <span>
          <span className="tile-name">{item.product.name}</span>
          <br />
          <span className="muted">{item.product.producer}</span>
        </span>
        {item.proposedByVenue && (
          <span>{t('proposal.by', { venue: item.proposedByVenue.venueName ?? t('proposal.unknownVenue') })}</span>
        )}
        <span className="badges">
          {myId && <ClaimBadge item={item} myId={myId} />}
          {item.otherProposals > 0 && <span className="badge accent">{t(others.key, others.params)}</span>}
          {item.role === 'LOGO' && <span className="badge">{t('enum.LOGO')}</span>}
          {item.status !== 'PENDING' && (
            <>
              <span className="badge ok">{t(`imageStatus.${item.status}` as Key)}</span>
              <span className="badge">{t(`reviewState.${item.reviewState}` as Key)}</span>
            </>
          )}
        </span>
        <span className="muted">
          {t(menus.key, menus.params)} · {date(item.createdAt)}
        </span>
      </span>
    </Link>
  );
}
