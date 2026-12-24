import type { ContentFlag, FlaggedVenueText } from '../api/types';
import { codeLabel, useI18n } from '../i18n';

/** Notes and descriptions of the venues: here a decision changes what customers see. */
export function isVenueText(flag: Pick<ContentFlag, 'entityType'>): boolean {
  return flag.entityType === 'LISTING_NOTE' || flag.entityType === 'VENUE_DESCRIPTION';
}

/** Who wrote the text, whether customers see it, the whole text, and the AI's opinion. */
export function VenueTextBody({ value }: { value: FlaggedVenueText }) {
  const { t } = useI18n();
  const { text, status, venue, product } = value;
  return (
    <>
      <div className="badges">
        <span>
          <strong>{venue.venueName}</strong>
          {product && ` · ${product.name}, ${product.producer}`}
        </span>
        <span className="badge">{codeLabel(t, 'venueTextStatus', status)}</span>
      </div>
      {/* Plain text, as every text typed by a user: never HTML. */}
      <blockquote className="user-text quoted" dir="auto">
        {text}
      </blockquote>
      <p className="muted">
        <AiOpinion ai={value.ai} />
      </p>
    </>
  );
}

/** A help, not a decision: no colour and no button that follows from it. */
function AiOpinion({ ai }: { ai: FlaggedVenueText['ai'] }) {
  const { t } = useI18n();
  if (!ai) return t('ai.none');
  const opinion = [
    t(ai.offensive ? 'ai.offensive' : 'ai.notOffensive'),
    ...(ai.category === 'NONE' ? [] : [codeLabel(t, 'aiCategory', ai.category)]),
    t(ai.relevant ? 'ai.relevant' : 'ai.offTopic'),
  ].join(', ');
  return t('ai.opinion', { opinion, percent: Math.round(ai.confidence * 100) });
}
