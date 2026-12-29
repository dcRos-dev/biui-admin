import type { ReactNode } from 'react';
import type { Conflict } from '../lib/conflicts';
import { adminName } from '../lib/claims';
import { useI18n, type Key } from '../i18n';

const OUTCOMES: Record<string, Key> = {
  VERIFIED: 'outcome.VERIFIED',
  APPROVED: 'outcome.APPROVED',
  REJECTED: 'outcome.REJECTED',
  REMOVED: 'outcome.REMOVED',
  SUPERSEDED: 'outcome.SUPERSEDED',
  DISMISSED: 'outcome.DISMISSED',
  CONFIRMED: 'outcome.CONFIRMED',
};

/** What was being decided: the same outcome reads differently. */
export type Subject = 'photo' | 'venueText' | 'poster' | 'venuePhoto';

/** On what a venue publishes, dismiss lets it through and confirm stops it. */
const SUBJECTS: Record<Subject, { superseded: Key; outcomes: Record<string, Key> }> = {
  photo: { superseded: 'conflict.superseded', outcomes: {} },
  venueText: {
    superseded: 'conflict.textChanged',
    outcomes: { DISMISSED: 'outcome.textApproved', CONFIRMED: 'outcome.textRejected' },
  },
  poster: {
    superseded: 'conflict.posterChanged',
    outcomes: { DISMISSED: 'outcome.posterApproved', CONFIRMED: 'outcome.posterRejected' },
  },
  venuePhoto: {
    superseded: 'conflict.venuePhotoChanged',
    outcomes: { DISMISSED: 'outcome.venuePhotoKept', CONFIRMED: 'outcome.venuePhotoRemoved' },
  },
};

/** What happened to a decision: the conflict, or a plain message. */
export function Notice({
  kind,
  children,
}: {
  kind: 'info' | 'success' | 'warning' | 'error';
  children: ReactNode;
}) {
  return (
    <div className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

/** "Already decided by X: approved, 14:32" - and the way to the next one. */
export function HandledNotice({
  conflict,
  subject = 'photo',
  onNext,
  onForce,
}: {
  conflict: Extract<Conflict, { kind: 'ALREADY_HANDLED' }>;
  subject?: Subject;
  onNext?: () => void;
  onForce?: () => void;
}) {
  const { t, date } = useI18n();
  const { handled } = conflict;
  const ofText = subject === 'venueText';
  const outcomeKey = SUBJECTS[subject].outcomes[handled.outcome] ?? OUTCOMES[handled.outcome];
  // Nobody decided: another photo was approved, or the venue changed what was flagged.
  const superseded = handled.outcome === 'SUPERSEDED';
  return (
    <Notice kind="warning">
      <p>
        {superseded
          ? t(SUBJECTS[subject].superseded, { when: date(handled.at) })
          : ofText && handled.outcome === 'DISMISSED' && !handled.by
            ? t('conflict.textByAi', { when: date(handled.at) })
          : t('conflict.handled', {
              name: handled.by ? adminName(handled.by) : t('conflict.someone'),
              outcome: outcomeKey ? t(outcomeKey) : handled.outcome,
              when: date(handled.at),
            })}
      </p>
      <div className="actions">
        {onNext && (
          <button type="button" onClick={onNext}>
            {t('action.nextItem')}
          </button>
        )}
        {onForce && (
          <button type="button" className="secondary" onClick={onForce}>
            {t('decision.forceAnyway')}
          </button>
        )}
      </div>
    </Notice>
  );
}
