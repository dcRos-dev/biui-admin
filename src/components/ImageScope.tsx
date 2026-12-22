import { Link } from 'react-router-dom';
import type { ProductImageDetail, SlotImage, SlotProposal } from '../api/types';
import { useI18n } from '../i18n';
import {
  counted,
  slotLabel,
  VINTAGE_YEAR_MIN,
  vintageYearMax,
  type ApprovalPlan,
  type Scope,
} from '../lib/imageScope';

/** Who proposes, for which slot, and the vintages that venue lists. */
export function ProposalHead({ image }: { image: ProductImageDetail }) {
  const { t } = useI18n();
  const venue = image.proposedByVenue;
  if (!venue) return null;
  const scope = slotLabel(image);
  const listed = venue.listedVintages.map((year) => year ?? t('proposal.noVintage'));
  return (
    <section className="card">
      <strong>{t('proposal.by', { venue: venue.venueName ?? t('proposal.unknownVenue') })}</strong>
      <dl className="fields">
        <div>
          <dt>{t('proposal.scope')}</dt>
          <dd>{t(scope.key, scope.params)}</dd>
        </div>
        <div>
          <dt>{t('proposal.listed')}</dt>
          <dd>{listed.join(', ') || '-'}</dd>
        </div>
        <div>
          <dt>{t('proposal.venues')}</dt>
          <dd>{image.venuesWithProduct}</dd>
        </div>
      </dl>
    </section>
  );
}

/** The photos waiting in the slot proposed, side by side. */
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

/** Every vintage, or only one. Never for a logo. */
export function ScopePicker({
  scope,
  valid,
  disabled,
  onChange,
}: {
  scope: Scope;
  valid: boolean;
  disabled: boolean;
  onChange: (scope: Scope) => void;
}) {
  const { t } = useI18n();
  const max = vintageYearMax();
  return (
    <fieldset className="scope" disabled={disabled}>
      <legend>{t('scope.title')}</legend>
      <label className="check">
        <input
          type="radio"
          name="scope"
          checked={scope.mode === 'ALL'}
          onChange={() => onChange({ ...scope, mode: 'ALL' })}
        />
        {t('scope.forAll')}
      </label>
      <div className="scope-year">
        <label className="check">
          <input
            type="radio"
            name="scope"
            checked={scope.mode === 'YEAR'}
            onChange={() => onChange({ ...scope, mode: 'YEAR' })}
          />
          {t('scope.forVintage')}
        </label>
        <input
          type="number"
          min={VINTAGE_YEAR_MIN}
          max={max}
          step={1}
          aria-label={t('scope.year')}
          aria-invalid={!valid}
          value={scope.year}
          onChange={(e) => onChange({ mode: 'YEAR', year: e.target.value })}
          // The year may be already there: clicking on it is choosing it. Not on
          // focus, or going through with Tab would change the scope.
          onClick={() => scope.mode === 'ALL' && onChange({ ...scope, mode: 'YEAR' })}
        />
      </div>
      {!valid && <p className="bad">{t('scope.invalid', { min: VINTAGE_YEAR_MIN, max })}</p>}
    </fieldset>
  );
}

/** What the approval does, before pressing the button. */
export function EffectLines({ plan, counting }: { plan: ApprovalPlan; counting: boolean }) {
  const { t } = useI18n();
  const closes = counted('effect.closes.one', 'effect.closes.many', plan.closes ?? 0);
  return (
    <div className="effect" role="status">
      {plan.effects.map(({ key, params }) => (
        <p key={key}>{t(key, params)}</p>
      ))}
      {plan.closes === null ? (
        <p>{t(counting ? 'effect.counting' : 'effect.countFailed')}</p>
      ) : (
        plan.closes > 0 && (
          <p>
            <strong>{t(closes.key, closes.params)}</strong>
          </p>
        )
      )}
    </div>
  );
}

/** What the product shows today: generic, per vintage, logo. */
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
            const label = slotLabel(item);
            const text = t(label.key, label.params);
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
