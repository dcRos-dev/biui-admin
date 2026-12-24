import { Link } from 'react-router-dom';
import type { ProductImageDetail, SlotImage, SlotProposal } from '../api/types';
import { hasKey, useI18n } from '../i18n';
import { counted, type ApprovalPlan } from '../lib/imageApproval';

/** What to know before looking: the kind, who proposes, why it is here. */
export function ImageFacts({ image, mine }: { image: ProductImageDetail; mine: boolean }) {
  const { t } = useI18n();
  const venue = image.proposedByVenue;
  const type = `type.${image.product.type}`;
  const menus = counted('image.menus.one', 'image.menus.many', image.venuesWithProduct);
  // "Proposed by a venue" says less than the name of the venue, already there.
  const reasons = image.reviewReasons.filter((r) => !(venue && r === 'PROPOSED_BY_VENUE'));
  return (
    <div className="badges">
      <span className="badge">
        <span className={`dot kind-${image.product.type}`} />
        {hasKey(type) ? t(type) : image.product.type}
      </span>
      {image.role === 'LOGO' && <span className="badge">{t('enum.LOGO')}</span>}
      {venue && (
        <span className="badge accent">
          {t('proposal.by', { venue: venue.venueName ?? t('proposal.unknownVenue') })}
        </span>
      )}
      <span className="badge">{t(menus.key, menus.params)}</span>
      {reasons.map((reason) => {
        const key = `reviewReason.${reason}`;
        return (
          <span key={reason} className="badge warning">
            {hasKey(key) ? t(key) : t('reviewReason.UNKNOWN', { code: reason })}
          </span>
        );
      })}
      {mine && <span className="badge ink">{t('claim.mineNow')}</span>}
    </div>
  );
}

/** The photos waiting for the same product, side by side. */
export function ProposalCompare({ image, search }: { image: ProductImageDetail; search: string }) {
  const { t, date } = useI18n();
  if (image.slotProposals.length === 0) return null;
  const card = (item: SlotProposal, own: boolean) => {
    const url = item.previewUrls?.md ?? item.previewUrls?.lg ?? item.previewUrls?.sm ?? null;
    const venue = item.createdInVenue?.venueName ?? t('proposal.unknownVenue');
    return (
      <figure key={item.id} className={own ? 'rival own' : 'rival'}>
        <div className="photo">
          {url ? <img src={url} alt={venue} referrerPolicy="no-referrer" /> : t('image.none')}
        </div>
        <figcaption>
          <strong>{venue}</strong>
          <span className="muted">{date(item.confirmedAt)}</span>
          {own ? (
            <span className="badge accent">{t('proposal.this')}</span>
          ) : (
            <Link to={`/images/${item.id}${search}`}>{t('proposal.open')}</Link>
          )}
        </figcaption>
      </figure>
    );
  };
  return (
    <section>
      <h2>{t('proposal.compare')}</h2>
      <div className="rivals">
        {card(image, true)}
        {image.slotProposals.map((item) => card(item, false))}
      </div>
    </section>
  );
}

/** What the approval does, before pressing the button. */
export function EffectLines({ plan }: { plan: ApprovalPlan }) {
  const { t } = useI18n();
  const closes = counted('effect.closes.one', 'effect.closes.many', plan.closes);
  return (
    <div className="effect" role="status">
      <p>{t(plan.effect)}</p>
      {plan.closes > 0 && (
        <p className="muted">
          {t(closes.key, closes.params)}
        </p>
      )}
    </div>
  );
}

/** What the product shows today: its photo and its logo. */
export function ProductImages({ images }: { images: SlotImage[] }) {
  const { t } = useI18n();
  if (images.length === 0) return null;
  return (
    <section>
      <h2>{t('image.productImages')}</h2>
      <div className="photos">
        {images.map((item) => {
          const text = t(`enum.${item.role}`);
          const url = item.urls.md ?? item.urls.lg ?? item.urls.sm ?? null;
          return (
            <figure key={item.id}>
              <div className="photo">
                {url && <img src={url} alt={text} loading="lazy" referrerPolicy="no-referrer" />}
              </div>
              <figcaption>{text}</figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
