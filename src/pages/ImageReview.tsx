import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { imageApi } from '../api/endpoints';
import type { ProductImageDetail } from '../api/types';
import { useClaim } from '../claims/useClaim';
import { ClaimBar } from '../components/ClaimBar';
import { DecisionNotice } from '../components/DecisionNotice';
import { EffectLines, ImageFacts, ProductImages, ProposalCompare } from '../components/ImageProposal';
import { Notice } from '../components/Notice';
import { ErrorState, Loading } from '../components/States';
import { hasKey, useI18n, type Key } from '../i18n';
import { formatValue } from '../lib/format';
import { approvalPlan } from '../lib/imageApproval';
import { shortcutFor } from '../lib/shortcuts';
import { useDecision } from '../lib/useDecision';
import { useTakeNext } from '../lib/useTakeNext';

const QUICK_REASONS: Key[] = [
  'reject.quality',
  'reject.background',
  'reject.notProduct',
  'reject.content',
];
const ZOOMS = [1, 2, 3] as const;

type Pending = { action: 'approve' } | { action: 'reject'; reason: string } | { action: 'remove' };

/** Keyed by the photo: reason and outcome never pass to the next one. */
export function ImageReviewPage() {
  const { id } = useParams<{ id: string }>();
  return <ImageReview key={id} imageId={id ?? ''} />;
}

function ImageReview({ imageId }: { imageId: string }) {
  const { t, error } = useI18n();
  const [params] = useSearchParams();
  const proposals = params.get('proposals') === 'true';
  const search = proposals ? '?proposals=true' : '';
  const queryClient = useQueryClient();
  const claim = useClaim('PRODUCT_IMAGE', imageId);
  const [override, setOverride] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(1);
  const [last, setLast] = useState<Pending | null>(null);
  const decision = useDecision();
  const next = useTakeNext();

  // Opening the original is logged: one read per visit, never on focus.
  const detail = useQuery({
    queryKey: ['image', imageId],
    queryFn: () => imageApi.detail(imageId),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const image = detail.data;
  const productId = image?.productId;
  const plan = image ? approvalPlan(image) : null;

  const blocked = claim.status === 'other' && !override;
  const busy = decision.pending;
  const done = decision.state.kind === 'done';


  const decide = async (what: Pending, force: boolean) => {
    setLast(what);
    const ok = await decision.run(() => {
      switch (what.action) {
        case 'approve':
          return imageApi.approve(imageId, force);
        case 'reject':
          return imageApi.reject(imageId, what.reason, force);
        default:
          return imageApi.remove(imageId, force);
      }
    });
    // The other photos of the product may have changed too: read again when
    // opened, not now (every read of an original is logged).
    void queryClient.invalidateQueries({ queryKey: ['image'], refetchType: 'none' });
    if (ok) {
      setRejecting(false);
      setConfirmRemove(false);
      void queryClient.invalidateQueries({ queryKey: ['summary'] });
      void queryClient.invalidateQueries({ queryKey: ['image-queue'] });
      void queryClient.invalidateQueries({ queryKey: ['review-queue'] });
      void queryClient.invalidateQueries({ queryKey: ['product', productId] });
    }
  };

  // The shortcuts always call the latest handlers.
  const handlers = useRef({ approve: () => {}, reject: () => {}, next: () => {}, escape: () => {} });
  handlers.current = {
    approve: () => {
      if (!blocked && !busy) void decide({ action: 'approve' }, false);
    },
    reject: () => {
      if (!blocked && !busy) setRejecting(true);
    },
    next: () => next.take('PRODUCT_IMAGE', { proposals }),
    escape: () => {
      setRejecting(false);
      setConfirmRemove(false);
    },
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = shortcutFor(event);
      if (!action) return;
      event.preventDefault();
      handlers.current[action]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (detail.isPending) return <Loading />;
  if (detail.isError) return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  if (!image || !plan) return null;
  const currentUrls = plan.current?.urls ?? null;
  const currentUrl = currentUrls?.lg ?? currentUrls?.md ?? currentUrls?.sm ?? null;
  // A replaced photo cannot be approved or rejected any more, not even on
  // purpose (the backend answers IMAGE_NOT_READY): only removed.
  const closed =
    decision.state.kind === 'conflict' &&
    decision.state.conflict.kind === 'ALREADY_HANDLED' &&
    decision.state.conflict.handled.outcome === 'SUPERSEDED';
  const canForce = last !== null && (!closed || last.action === 'remove');
  const cutout = image.previewUrls?.lg ?? image.previewUrls?.md ?? null;

  return (
    <>
      <Link className="back" to={`/images${search}`}>
        {t('nav.backToImages')}
      </Link>
      <h1>
        {image.product.name} <small>{image.product.producer}</small>
      </h1>
      <ClaimBar state={claim} override={override} onOverride={setOverride} />

      <div className="review-tools">
        <ImageFacts image={image} mine={claim.status === 'mine'} />
        <div className="zoom" role="group" aria-label={t('image.zoom')}>
          {ZOOMS.map((level) => (
            <button
              key={level}
              type="button"
              className="chip"
              aria-pressed={zoom === level}
              onClick={() => setZoom(level)}
            >
              {level}x
            </button>
          ))}
        </div>
      </div>

      <div className="compare">
        <OriginalPane image={image} zoom={zoom} onReload={() => void detail.refetch()} />
        <Pane title={t('image.cutout')} note={t('image.cutoutNote')} url={cutout} zoom={zoom} cutout />
        <Pane title={t('image.current')} url={currentUrl} zoom={zoom} empty={t('image.noCurrent')} />
      </div>

      <ProposalCompare image={image} search={search} />

      {rejecting && (
        <form
          className="card form"
          onSubmit={(e) => {
            e.preventDefault();
            void decide({ action: 'reject', reason: reason.trim() }, false);
          }}
        >
          <label>
            {t('image.reason')}
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              required
              autoFocus
            />
          </label>
          <div className="chips">
            {QUICK_REASONS.map((key) => (
              <button key={key} type="button" className="chip" onClick={() => setReason(t(key))}>
                {t(key)}
              </button>
            ))}
          </div>
          <div className="actions">
            <button type="submit" disabled={busy || reason.trim().length === 0}>
              {t('image.confirmReject')}
            </button>
            <button type="button" className="secondary" onClick={() => setRejecting(false)}>
              {t('action.cancel')} (Esc)
            </button>
          </div>
        </form>
      )}

      {confirmRemove && (
        <div className="card">
          <p>{t('image.removeAsk')}</p>
          <div className="actions">
            <button type="button" disabled={busy} onClick={() => void decide({ action: 'remove' }, false)}>
              {t('image.removeYes')}
            </button>
            <button type="button" className="secondary" onClick={() => setConfirmRemove(false)}>
              {t('action.cancel')} (Esc)
            </button>
          </div>
        </div>
      )}

      <DecisionNotice
        state={decision.state}
        onNext={() => next.take('PRODUCT_IMAGE', { proposals })}
        onForce={last && canForce ? () => void decide(last, true) : undefined}
      />
      {next.empty === 'PRODUCT_IMAGE' && <p className="hint">{t('queue.noneFree')}</p>}
      {next.error != null && <Notice kind="error">{error(next.error)}</Notice>}

      <div className="decision">
        {done ? <div className="effect" /> : <EffectLines plan={plan} />}
        <div className="actions">
          <button
            type="button"
            className="accent"
            aria-keyshortcuts="A"
            disabled={blocked || busy || done}
            onClick={() => void decide({ action: 'approve' }, false)}
          >
            {t(plan.button)} <kbd>A</kbd>
          </button>
          <button
            type="button"
            className="secondary"
            aria-keyshortcuts="R"
            disabled={blocked || busy || done}
            onClick={() => setRejecting(true)}
          >
            {t('image.reject')} <kbd>R</kbd>
          </button>
          <button
            type="button"
            className={done ? undefined : 'secondary'}
            aria-keyshortcuts="N"
            onClick={() => next.take('PRODUCT_IMAGE', { proposals })}
            disabled={next.pending}
          >
            {t('action.nextItem')} <kbd>N</kbd>
          </button>
          <button type="button" className="danger" disabled={blocked || busy} onClick={() => setConfirmRemove(true)}>
            {t('image.remove')}
          </button>
        </div>
      </div>

      <ProductImages images={image.productImages} />
      <Why image={image} />
    </>
  );
}

function OriginalPane({
  image,
  zoom,
  onReload,
}: {
  image: ProductImageDetail;
  zoom: number;
  onReload: () => void;
}) {
  const { t } = useI18n();
  const [broken, setBroken] = useState(false);
  const expired =
    image.originalUrlExpiresAt !== null && Date.parse(image.originalUrlExpiresAt) <= Date.now();
  return (
    <Pane
      title={t('image.original')}
      url={broken || expired ? null : image.originalUrl}
      zoom={zoom}
      empty={image.originalUrl ? t('image.originalExpired') : t('image.noOriginal')}
      onError={() => setBroken(true)}
      action={
        image.originalUrl && (broken || expired) ? (
          <button type="button" className="secondary" onClick={onReload}>
            {t('image.reloadOriginal')}
          </button>
        ) : null
      }
    />
  );
}

function Pane({
  title,
  url,
  note,
  zoom,
  cutout,
  empty,
  onError,
  action,
}: {
  title: string;
  url: string | null;
  note?: string;
  zoom: number;
  cutout?: boolean;
  empty?: string;
  onError?: () => void;
  action?: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <figure className="pane">
      <figcaption>
        {title} {note && <span className="muted">{note}</span>}
      </figcaption>
      <div className={`frame${cutout ? ' cutout' : ''}${url ? '' : ' empty'}`}>
        {url ? (
          <img
            src={url}
            alt={title}
            style={{ transform: `scale(${zoom})` }}
            referrerPolicy="no-referrer"
            onError={onError}
          />
        ) : (
          <span className="muted">{empty ?? t('image.none')}</span>
        )}
      </div>
      {action}
    </figure>
  );
}

function Why({ image }: { image: ProductImageDetail }) {
  const { t, date } = useI18n();
  const yes = t('common.yes');
  const no = t('common.no');
  const rows: Array<[string, unknown]> = [
    [t('image.status'), t(`imageStatus.${image.status}` as Key)],
    [t('image.reviewState'), t(`reviewState.${image.reviewState}` as Key)],
    [t('image.source'), image.source && hasKey(`imageSource.${image.source}`) ? t(`imageSource.${image.source}` as Key) : image.source],
    [t('image.maskScore'), image.maskScore],
    [t('image.lowConfidence'), image.lowConfidence],
    [t('image.created'), date(image.createdAt)],
    [t('image.confirmed'), date(image.confirmedAt)],
    [t('image.rejectionReason'), image.rejectionReason],
  ];
  const extras: Array<[string, unknown]> = [
    [t('image.quality'), image.quality],
    [t('image.moderation'), image.moderation],
    [t('image.captureMeta'), image.captureMeta],
  ];
  return (
    <details className="card">
      <summary>{t('image.details')}</summary>
      <dl className="fields">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{formatValue(value, yes, no)}</dd>
          </div>
        ))}
        {extras.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <pre className="json">{value ? JSON.stringify(value, null, 1) : '-'}</pre>
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
