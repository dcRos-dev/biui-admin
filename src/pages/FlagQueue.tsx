import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { flagApi, queueApi } from '../api/endpoints';
import type { ClaimFilter, ContentFlag } from '../api/types';
import { useAuth } from '../auth/AuthProvider';
import { useClaim } from '../claims/useClaim';
import { ClaimBadge } from '../components/ClaimBadge';
import { ClaimBar } from '../components/ClaimBar';
import { DecisionNotice } from '../components/DecisionNotice';
import { Notice } from '../components/Notice';
import { Pager } from '../components/Pager';
import { Empty, ErrorState, Loading } from '../components/States';
import { PAGE_SIZE } from '../config';
import { useI18n, type Key } from '../i18n';
import { useDecision } from '../lib/useDecision';
import { useTakeNext } from '../lib/useTakeNext';

const CLAIMS: ClaimFilter[] = ['MINE', 'FREE', 'OTHERS'];

export function FlagQueuePage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const focus = params.get('focus');
  const raw = params.get('claim');
  const claimFilter = CLAIMS.find((c) => c === raw);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const next = useTakeNext();
  const claim = useClaim('CONTENT_FLAG', focus ?? undefined);
  const [override, setOverride] = useState(false);
  // One notice for the page: a closed flag leaves the list, and its row with it.
  const decision = useDecision();

  useEffect(() => {
    setCursors([null]);
  }, [claimFilter]);

  const page = cursors.length - 1;
  const query = useQuery({
    queryKey: ['flag-queue', claimFilter ?? '', cursors[page]],
    queryFn: () => queueApi.flags({ claim: claimFilter }, cursors[page] ?? null, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <h1>{t('queue.flags')}</h1>
      {focus && <ClaimBar state={claim} override={override} onOverride={setOverride} />}
      <div className="filters">
        <label>
          {t('filter.claim')}
          <select
            value={claimFilter ?? ''}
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
        <button type="button" onClick={() => next.take('CONTENT_FLAG')} disabled={next.pending}>
          {t('action.takeNext')}
        </button>
      </div>
      {next.empty === 'CONTENT_FLAG' && <Notice kind="info">{t('queue.noneFree')}</Notice>}
      <DecisionNotice state={decision.state} onNext={() => next.take('CONTENT_FLAG')} />

      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Empty>{t('queue.empty')}</Empty>
      ) : (
        <>
          <ul className="list flags">
            {query.data.items.map((flag) => (
              <FlagRow
                key={flag.id}
                flag={flag}
                focused={flag.id === focus}
                forced={flag.id === focus && override}
                decision={decision}
              />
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

function FlagRow({
  flag,
  focused,
  forced,
  decision,
}: {
  flag: ContentFlag;
  focused: boolean;
  forced: boolean;
  decision: ReturnType<typeof useDecision>;
}) {
  const { admin } = useAuth();
  const { t, date } = useI18n();
  const queryClient = useQueryClient();
  const heldByOther =
    flag.claimedBy !== null && admin !== null && flag.claimedBy.id !== admin.id && !forced;

  const done = () => {
    void queryClient.invalidateQueries({ queryKey: ['flag-queue'] });
    void queryClient.invalidateQueries({ queryKey: ['summary'] });
    void queryClient.invalidateQueries({ queryKey: ['review-queue'] });
  };
  const decide = async (kind: 'dismiss' | 'confirm') => {
    if (await decision.run(() => (kind === 'dismiss' ? flagApi.dismiss(flag.id) : flagApi.confirm(flag.id)))) {
      done();
    }
  };

  return (
    <li className={focused ? 'focused' : undefined}>
      <div>
        <strong>{t(`entity.${flag.entityType}` as Key)}</strong> - {flag.field}{' '}
        <span className="badge">{flag.level}</span>
        {admin && <ClaimBadge item={flag} myId={admin.id} />}
      </div>
      <p>{flag.reason}</p>
      <div className="muted">{date(flag.createdAt)}</div>
      <div className="actions">
        <button type="button" disabled={heldByOther || decision.pending} onClick={() => void decide('dismiss')}>
          {t('flag.dismiss')}
        </button>
        <button type="button" disabled={heldByOther || decision.pending} onClick={() => void decide('confirm')}>
          {t('flag.confirm')}
        </button>
        {flag.productId && <Link to={`/products/${flag.productId}`}>{t('flag.openProduct')}</Link>}
      </div>
    </li>
  );
}
