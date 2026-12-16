import type { ClaimState } from '../claims/useClaim';
import { adminName } from '../lib/claims';
import { useI18n } from '../i18n';

/**
 * "In lavorazione da X": the decision stays possible, but only on purpose
 * (the server decides anyway: a claim never blocks, it is only a courtesy).
 */
export function ClaimBar({
  state,
  override,
  onOverride,
}: {
  state: ClaimState;
  override: boolean;
  onOverride: (value: boolean) => void;
}) {
  const { t, error } = useI18n();
  if (state.status === 'error') {
    return (
      <div className="claim-bar claim-error" role="alert">
        {error(state.error)}
      </div>
    );
  }
  if (state.status !== 'other') return null;
  return (
    <div className="claim-bar claim-other" role="status">
      <span>
        {state.claim
          ? t('claim.banner', { name: adminName(state.claim.claimedBy) })
          : t('claim.bannerUnknown')}
      </span>
      <label>
        <input
          type="checkbox"
          checked={override}
          onChange={(e) => onOverride(e.target.checked)}
        />{' '}
        {t('claim.force')}
      </label>
    </div>
  );
}
