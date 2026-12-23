import { Link } from 'react-router-dom';
import type { ProductImageDetail, SlotImage, SlotProposal } from '../api/types';
import { useI18n } from '../i18n';
import { counted, type ApprovalPlan } from '../lib/imageApproval';

/** Who proposes, and how many venues have the product. */
export function ProposalHead({ image }: { image: ProductImageDetail }) {
  const { t } = useI18n();
  const venue = image.proposedByVenue;
  if (!venue) return null;
  return (
    <section className="card">
      <strong>{t('proposal.by', { venue: venue.venueName ?? t('proposal.unknownVenue') })}</strong>
      <p className="muted">
        {t('proposal.venues')}: {image.venuesWithProduct}
      </p>
    </section>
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
      <figure key={item.id} className={own ? 'slot-card own' : 'slot-card'}>
        <div className="slot-frame checker">
          {url ? (
            <img src={url} alt={venue} referrerPolicy="no-referrer" />
          ) : (
            <span className="muted">{t('image.none')}</span>
          )}
        </div>
        <figcaption>
          <strong>{venue}</strong>
          <span className="muted">{date(item.confirmedAt)}</span>
          {own ? (
            <span className="badge">{t('proposal.this')}</span>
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
      <div className="slot-cards">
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
        <p>
          <strong>{t(closes.key, closes.params)}</strong>
        </p>
      )}
    </div>
  );
}

/** What the product shows today: its photo and its logo. */
export function ProductImages({ images }: { images: SlotImage[] }) {
  const { t } = useI18n();
  return (
    <section>
      <h2>{t('image.productImages')}</h2>
      {images.length === 0 ? (
        <p className="muted">{t('image.noCurrent')}</p>
      ) : (
        <div className="slot-cards">
          {images.map((item) => {
            const text = t(`enum.${item.role}`);
            const url = item.urls.md ?? item.urls.lg ?? item.urls.sm ?? null;
            return (
              <figure key={item.id} className="slot-card">
                <div className="slot-frame">
                  {url && <img src={url} alt={text} loading="lazy" referrerPolicy="no-referrer" />}
                </div>
                <figcaption>{text}</figcaption>
              </figure>
            );
          })}
        </div>
      )}
    </section>
  );
}
