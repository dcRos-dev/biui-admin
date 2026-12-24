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
  onNext,
  onForce,
}: {
  conflict: Extract<Conflict, { kind: 'ALREADY_HANDLED' }>;
  onNext?: () => void;
  onForce?: () => void;
}) {
  const { t, date } = useI18n();
  const { handled } = conflict;
  const outcomeKey = OUTCOMES[handled.outcome];
  // Nobody decided on this photo: it was closed by what happened in its slot.
  const superseded = handled.outcome === 'SUPERSEDED';
  return (
    <Notice kind="warning">
      <p>
        {superseded
          ? t('conflict.superseded', { when: date(handled.at) })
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
