import type { AdminRef } from '../api/types';
import { adminName, claimStatus, type ClaimLike } from '../lib/claims';
import { useI18n } from '../i18n';

export function ClaimBadge({ item, myId }: { item: ClaimLike; myId: string }) {
  const { t } = useI18n();
  const status = claimStatus(item, myId);
  if (status === 'FREE') return <span className="badge badge-free">{t('claim.free')}</span>;
  if (status === 'MINE') return <span className="badge badge-mine">{t('claim.mine')}</span>;
  return (
    <span className="badge badge-other">
      {t('claim.other', { name: adminName(item.claimedBy as AdminRef) })}
    </span>
  );
}
