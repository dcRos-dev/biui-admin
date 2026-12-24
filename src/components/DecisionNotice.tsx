import type { DecisionState } from '../lib/useDecision';
import { adminName } from '../lib/claims';
import { useI18n } from '../i18n';
import { HandledNotice, Notice, type Subject } from './Notice';

export function DecisionNotice({
  state,
  subject,
  onNext,
  onForce,
  doneKey = 'decision.done',
}: {
  state: DecisionState;
  subject?: Subject;
  onNext?: () => void;
  /** Repeats the decision on purpose, over the one already taken. */
  onForce?: () => void;
  doneKey?: 'decision.done';
}) {
  const { t, error } = useI18n();
  switch (state.kind) {
    case 'idle':
      return null;
    case 'done':
      return (
        <Notice kind="success">
          <p>{t(doneKey)}</p>
          {state.overridden && (
            <p>{t('decision.overridden', { name: adminName(state.overridden) })}</p>
          )}
          {onNext && (
            <button type="button" onClick={onNext}>
              {t('action.nextItem')}
            </button>
          )}
        </Notice>
      );
    case 'conflict':
      if (state.conflict.kind === 'ALREADY_HANDLED') {
        return <HandledNotice conflict={state.conflict} subject={subject} onNext={onNext} onForce={onForce} />;
      }
      if (state.conflict.kind === 'PRODUCT_CONFLICT') {
        return (
          <Notice kind="warning">
            <p>
              {t('conflict.product', {
                fields: state.conflict.changedFields.join(', ') || '-',
              })}
            </p>
          </Notice>
        );
      }
      return (
        <Notice kind="warning">
          {state.conflict.claim
            ? t('claim.banner', { name: adminName(state.conflict.claim.claimedBy) })
            : t('claim.bannerUnknown')}
        </Notice>
      );
    default:
      return <Notice kind="error">{error(state.error)}</Notice>;
  }
}
