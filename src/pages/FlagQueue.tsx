import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { flagApi, queueApi } from '../api/endpoints';
import type { ClaimFilter, ContentFlag } from '../api/types';
import { useAuth } from '../auth/AuthProvider';
import { useClaim } from '../claims/useClaim';
import { ChoiceChips } from '../components/Chips';
import { ClaimBadge } from '../components/ClaimBadge';
import { ClaimBar } from '../components/ClaimBar';
import { DecisionNotice } from '../components/DecisionNotice';
import { Notice, type Subject } from '../components/Notice';
import { PageHead } from '../components/PageHead';
import { Pager } from '../components/Pager';
import { Empty, ErrorState, Loading } from '../components/States';
import { isVenueText, VenueTextBody } from '../components/VenueText';
import { PAGE_SIZE } from '../config';
import { codeLabel, useI18n } from '../i18n';
import { useDecision } from '../lib/useDecision';
import { useTakeNext } from '../lib/useTakeNext';

const CLAIMS: ClaimFilter[] = ['MINE', 'FREE', 'OTHERS'];
const ENTITIES = ['PRODUCT', 'PRODUCT_REPORT', 'EVENT', 'LISTING_NOTE', 'VENUE_DESCRIPTION'] as const;

export function FlagQueuePage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const focus = params.get('focus');
  const raw = params.get('claim');
  const claimFilter = CLAIMS.find((c) => c === raw);
  const entityType = ENTITIES.find((e) => e === params.get('type'));
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const next = useTakeNext();
  const claim = useClaim('CONTENT_FLAG', focus ?? undefined);
  const [override, setOverride] = useState(false);
  // One notice for the page: a closed flag leaves the list, and its row with it.
  const decision = useDecision();
  const [subject, setSubject] = useState<Subject>('photo');

  useEffect(() => {
    setCursors([null]);
  }, [claimFilter, entityType]);

  const page = cursors.length - 1;
  const query = useQuery({
    queryKey: ['flag-queue', claimFilter ?? '', entityType ?? '', cursors[page]],
    queryFn: () => queueApi.flags({ claim: claimFilter, entityType }, cursors[page] ?? null, PAGE_SIZE),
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
      <PageHead title={t('queue.flags')}>
        <button type="button" onClick={() => next.take('CONTENT_FLAG')} disabled={next.pending}>
          {t('action.takeNext')}
        </button>
      </PageHead>
      {focus && <ClaimBar state={claim} override={override} onOverride={setOverride} />}
      <ChoiceChips
        label={t('filter.type')}
        all={t('filter.all')}
        options={ENTITIES.map((value) => ({ value, label: t(`entity.${value}`) }))}
        value={entityType}
        onChange={(value) => setFilter('type', value)}
      />
      <ChoiceChips
        label={t('filter.claim')}
        all={t('filter.all')}
        options={CLAIMS.map((value) => ({ value, label: t(`claimFilter.${value}`) }))}
        value={claimFilter}
        onChange={(value) => setFilter('claim', value)}
      />
      {next.empty === 'CONTENT_FLAG' && <Notice kind="info">{t('queue.noneFree')}</Notice>}
      <DecisionNotice state={decision.state} subject={subject} onNext={() => next.take('CONTENT_FLAG')} />

      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Empty>{t('queue.empty')}</Empty>
      ) : (
        <>
          {query.data.items.some(isVenueText) && <p className="hint">{t('flag.text.hint')}</p>}
          <ul className="list">
            {query.data.items.map((flag) => (
              <FlagRow
                key={flag.id}
                flag={flag}
                focused={flag.id === focus}
                forced={flag.id === focus && override}
                decision={decision}
                onDecide={setSubject}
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
  onDecide,
}: {
  flag: ContentFlag;
  focused: boolean;
  forced: boolean;
  decision: ReturnType<typeof useDecision>;
  onDecide: (subject: Subject) => void;
}) {
  const { admin } = useAuth();
  const { t, date } = useI18n();
  const queryClient = useQueryClient();
  const heldByOther =
    flag.claimedBy !== null && admin !== null && flag.claimedBy.id !== admin.id && !forced;

  const ofVenue = isVenueText(flag);
  // A text that is not there cannot be judged: nobody approves it unseen.
  const disabled = heldByOther || decision.pending || (ofVenue && !flag.venueText);
  const productId = ofVenue ? flag.venueText?.product?.id : flag.productId;

  const decide = async (kind: 'dismiss' | 'confirm') => {
    onDecide(ofVenue ? 'venueText' : 'photo');
    await decision.run(() => (kind === 'dismiss' ? flagApi.dismiss(flag.id) : flagApi.confirm(flag.id)));
    // Also after a refusal: closed meanwhile, the flag is no longer in the queue.
    void queryClient.invalidateQueries({ queryKey: ['flag-queue'] });
    void queryClient.invalidateQueries({ queryKey: ['summary'] });
    void queryClient.invalidateQueries({ queryKey: ['review-queue'] });
  };

  return (
    <li className={focused ? 'focused' : undefined}>
      <div className="badges">
        <strong>
          {codeLabel(t, 'entity', flag.entityType)}
          {!ofVenue && ` · ${flag.field}`}
        </strong>
        {ofVenue ? (
          <span className="badge warning">{codeLabel(t, 'flagReason', flag.reason)}</span>
        ) : (
          <span className="badge warning">{flag.level}</span>
        )}
        {admin && <ClaimBadge item={flag} myId={admin.id} />}
      </div>
      {!ofVenue ? (
        <p>{codeLabel(t, 'flagReason', flag.reason)}</p>
      ) : flag.venueText ? (
        <VenueTextBody value={flag.venueText} />
      ) : (
        <p>{t('flag.text.gone')}</p>
      )}
      <div className="muted">{date(flag.createdAt)}</div>
      <div className="actions">
        <button type="button" className="secondary" disabled={disabled} onClick={() => void decide('dismiss')}>
          {t(ofVenue ? 'flag.text.approve' : 'flag.dismiss')}
        </button>
        {/* On a text of a venue the two weigh the same: nothing is suggested. */}
        <button
          type="button"
          className={ofVenue ? 'secondary' : undefined}
          disabled={disabled}
          onClick={() => void decide('confirm')}
        >
          {t(ofVenue ? 'flag.text.reject' : 'flag.confirm')}
        </button>
        {productId && <Link to={`/products/${productId}`}>{t('flag.openProduct')}</Link>}
      </div>
    </li>
  );
}
