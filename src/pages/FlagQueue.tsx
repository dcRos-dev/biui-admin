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
import { isPoster, isVenueMedia, VenueMediaBody } from '../components/VenueMedia';
import { isVenueText, VenueTextBody } from '../components/VenueText';
import { PAGE_SIZE } from '../config';
import { codeLabel, useI18n, type Key } from '../i18n';
import { useDecision } from '../lib/useDecision';
import { useTakeNext } from '../lib/useTakeNext';

const CLAIMS: ClaimFilter[] = ['MINE', 'FREE', 'OTHERS'];
const ENTITIES = [
  'PRODUCT',
  'PRODUCT_REPORT',
  'EVENT',
  'LISTING_NOTE',
  'VENUE_DESCRIPTION',
  'EVENT_POSTER',
  'VENUE_LOGO',
  'VENUE_COVER',
] as const;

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
          {query.data.items.some((flag) => isVenueMedia(flag) && isPoster(flag)) && (
            <p className="hint">{t('flag.poster.hint')}</p>
          )}
          {query.data.items.some((flag) => isVenueMedia(flag) && !isPoster(flag)) && (
            <p className="hint">{t('flag.venuePhoto.hint')}</p>
          )}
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

const WORDS: Record<Subject, { dismiss: Key; confirm: Key }> = {
  photo: { dismiss: 'flag.dismiss', confirm: 'flag.confirm' },
  venueText: { dismiss: 'flag.text.approve', confirm: 'flag.text.reject' },
  poster: { dismiss: 'flag.text.approve', confirm: 'flag.text.reject' },
  venuePhoto: { dismiss: 'flag.venuePhoto.keep', confirm: 'flag.venuePhoto.remove' },
};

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
  const ofMedia = isVenueMedia(flag);
  const poster = ofMedia && isPoster(flag);
  // What is not there cannot be judged: nobody approves it unseen.
  const gone = (ofVenue && !flag.venueText) || (ofMedia && !flag.media);
  const disabled = heldByOther || decision.pending || gone;
  // Removing a logo or a cover takes a second click.
  const [asking, setAsking] = useState(false);
  const subject: Subject = ofVenue ? 'venueText' : poster ? 'poster' : ofMedia ? 'venuePhoto' : 'photo';
  const words = WORDS[subject];
  // Published by a venue: the two decisions weigh the same, nothing is suggested.
  const even = ofVenue || ofMedia;
  const productId = ofVenue ? flag.venueText?.product?.id : flag.productId;

  const decide = async (kind: 'dismiss' | 'confirm') => {
    setAsking(false);
    onDecide(subject);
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
          {!even && ` · ${flag.field}`}
        </strong>
        {even ? (
          <span className="badge warning">{codeLabel(t, 'flagReason', flag.reason)}</span>
        ) : (
          <span className="badge warning">{flag.level}</span>
        )}
        {admin && <ClaimBadge item={flag} myId={admin.id} />}
      </div>
      {ofMedia ? (
        flag.media ? (
          <VenueMediaBody value={flag.media} poster={poster} />
        ) : (
          <p>{t('flag.media.gone')}</p>
        )
      ) : !ofVenue ? (
        <p>{codeLabel(t, 'flagReason', flag.reason)}</p>
      ) : flag.venueText ? (
        <VenueTextBody value={flag.venueText} />
      ) : (
        <p>{t('flag.text.gone')}</p>
      )}
      <div className="muted">{date(flag.createdAt)}</div>
      <div className="actions">
        <button type="button" className="secondary" disabled={disabled} onClick={() => void decide('dismiss')}>
          {t(words.dismiss)}
        </button>
        <button
          type="button"
          className={even ? 'secondary' : undefined}
          disabled={disabled}
          onClick={() => (ofMedia && !poster ? setAsking(true) : void decide('confirm'))}
        >
          {t(words.confirm)}
        </button>
        {productId && <Link to={`/products/${productId}`}>{t('flag.openProduct')}</Link>}
      </div>
      {asking && !gone && (
        <div role="group" aria-label={t('flag.venuePhoto.remove')}>
          <p>{t('flag.venuePhoto.ask', { venue: flag.media?.venue.venueName ?? '' })}</p>
          <div className="actions">
            <button type="button" disabled={disabled} onClick={() => void decide('confirm')}>
              {t('flag.venuePhoto.removeConfirm')}
            </button>
            <button type="button" className="secondary" onClick={() => setAsking(false)}>
              {t('action.cancel')}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
