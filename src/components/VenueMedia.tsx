import { useState } from 'react';
import type { ContentFlag, FlaggedMedia } from '../api/types';
import { codeLabel, useI18n } from '../i18n';

/** Posters stopped by the automatic check, logos and covers reported by customers. */
const KINDS = ['EVENT_POSTER', 'VENUE_LOGO', 'VENUE_COVER'];

export function isVenueMedia(flag: Pick<ContentFlag, 'entityType' | 'media'>): boolean {
  return Boolean(flag.media) || KINDS.includes(flag.entityType);
}

export function isPoster(flag: Pick<ContentFlag, 'entityType' | 'media'>): boolean {
  return (flag.media?.kind ?? flag.entityType) === 'EVENT_POSTER';
}

/** The image to judge, blurred until clicked; for a poster, the previous one and the signals too. */
export function VenueMediaBody({ value, poster }: { value: FlaggedMedia; poster: boolean }) {
  const { t } = useI18n();
  const { url, previousUrl, venue, signals } = value;
  return (
    <>
      <div className="badges">
        <strong>{venue.venueName}</strong>
      </div>
      <div className="compare media">
        {/* Keyed by address: another image starts blurred again. */}
        <BlurredImage
          key={url}
          url={url}
          caption={poster ? t('flag.media.new') : codeLabel(t, 'flag.media.kind', value.kind)}
        />
        {poster &&
          (previousUrl ? (
            <BlurredImage key={previousUrl} url={previousUrl} caption={t('flag.media.previous')} />
          ) : (
            <figure className="pane">
              <figcaption>{t('flag.media.previous')}</figcaption>
              <div className="frame empty muted">{t('flag.media.noPrevious')}</div>
            </figure>
          ))}
      </div>
      {poster && <Signals signals={signals} />}
    </>
  );
}

function BlurredImage({ url, caption }: { url: string; caption: string }) {
  const { t } = useI18n();
  const [shown, setShown] = useState(false);
  const [broken, setBroken] = useState(false);
  return (
    <figure className="pane">
      <figcaption>{caption}</figcaption>
      {broken ? (
        <div className="frame empty muted">{t('flag.media.broken')}</div>
      ) : (
        <button
          type="button"
          className="frame reveal"
          aria-label={`${caption}: ${t(shown ? 'flag.media.hide' : 'flag.media.show')}`}
          onClick={() => setShown((value) => !value)}
        >
          <img
            className={shown ? undefined : 'blurred'}
            src={url}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBroken(true)}
          />
          {!shown && <span className="badge ink">{t('flag.media.show')}</span>}
        </button>
      )}
    </figure>
  );
}

/** Highest first. No colour and no threshold: those live in the backend. */
function Signals({ signals }: { signals: FlaggedMedia['signals'] }) {
  const { t } = useI18n();
  const entries = Object.entries(signals ?? {}).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return <p className="muted">{t('flag.media.noSignals')}</p>;
  return (
    <ul className="badges plain" aria-label={t('flag.media.signals')}>
      {entries.map(([code, value]) => (
        <li key={code} className="badge">
          {codeLabel(t, 'signal', code)} {Math.round(value * 100)}%
        </li>
      ))}
    </ul>
  );
}
