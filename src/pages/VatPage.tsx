import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { vatApi, type VatFilter, type VatRow } from '../api/admin';
import { Notice } from '../components/Notice';
import { PageHead } from '../components/PageHead';
import { Empty, ErrorState, Loading } from '../components/States';
import { hasKey, useI18n } from '../i18n';

const FILTERS: VatFilter[] = [
  'PENDING',
  'UNAVAILABLE',
  'UNSUPPORTED',
  'INVALID',
  'VALID',
  'MANUALLY_APPROVED',
  'NAME_MISMATCH',
];

const TONES: Record<string, string> = { VALID: 'ok', MANUALLY_APPROVED: 'ok', INVALID: 'error' };

export function VatPage() {
  const { t, date, error } = useI18n();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<VatFilter | ''>('');
  const [showReport, setShowReport] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ['vat', filter],
    queryFn: () => vatApi.list(filter || undefined),
  });
  const report = useQuery({
    queryKey: ['vat-report'],
    queryFn: vatApi.report,
    enabled: showReport,
    staleTime: 0,
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['vat'] });
  const approve = useMutation({ mutationFn: vatApi.approve, onSuccess: refresh });
  const check = useMutation({ mutationFn: vatApi.check, onSuccess: refresh });
  const status = (value: string) => {
    const key = `vat.status.${value}`;
    return hasKey(key) ? t(key) : value;
  };

  return (
    <>
      <PageHead title={t('vat.title')} hint={t('vat.hint')} />
      <div className="filters">
        <label>
          {t('vat.filter')}
          <select value={filter} onChange={(e) => setFilter(e.target.value as VatFilter | '')}>
            <option value="">{t('vat.all')}</option>
            {FILTERS.map((f) => (
              <option key={f} value={f}>
                {status(f)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="secondary" onClick={() => setShowReport((v) => !v)}>
          {showReport ? t('vat.hideReport') : t('vat.report')}
        </button>
      </div>

      {approve.isError && <Notice kind="error">{error(approve.error)}</Notice>}
      {check.isError && <Notice kind="error">{error(check.error)}</Notice>}

      {showReport && (
        <section className="card">
          <h2>{t('vat.reportTitle')}</h2>
          <p className="hint">{t('vat.reportHint')}</p>
          {report.isPending ? (
            <Loading />
          ) : report.isError ? (
            <ErrorState error={report.error} onRetry={() => void report.refetch()} />
          ) : (
            <>
              <p>{t('vat.reportChecked', { n: report.data.checked })}</p>
              <ul className="plain">
                {Object.entries(report.data.totals).map(([key, value]) => (
                  <li key={key}>
                    {status(key)}: <strong>{value}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.length === 0 ? (
        <Empty>{t('state.empty')}</Empty>
      ) : (
        <>
          {list.data.length >= 200 && <Notice kind="info">{t('vat.limit')}</Notice>}
          <div className="scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('vat.venue')}</th>
                  <th>{t('vat.company')}</th>
                  <th>{t('vat.number')}</th>
                  <th>{t('vat.status')}</th>
                  <th>{t('vat.registeredName')}</th>
                  <th>{t('vat.checked')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.data.map((row: VatRow) => (
                  <tr key={row.id}>
                    <td>{row.venueName ?? '-'}</td>
                    <td>{row.companyName ?? '-'}</td>
                    <td>{row.vatNumber ?? '-'}</td>
                    <td>
                      <span className="badges">
                        <span className={`badge ${TONES[row.vatStatus] ?? 'warning'}`}>{status(row.vatStatus)}</span>
                        {row.vatNameMismatch && <span className="badge warning">{t('vat.mismatch')}</span>}
                      </span>
                    </td>
                    <td>{row.vatRegisteredName ?? '-'}</td>
                    <td>
                      {row.vatCheckedAt ? date(row.vatCheckedAt) : '-'}
                      {row.vatCheckAttempts > 0 && (
                        <div className="muted">{t('vat.attempts', { n: row.vatCheckAttempts })}</div>
                      )}
                    </td>
                    <td>
                      <div className="actions">
                        <button
                          type="button"
                          className="secondary"
                          disabled={check.isPending}
                          onClick={() => check.mutate(row.id)}
                        >
                          {t('vat.recheck')}
                        </button>
                        {row.vatStatus !== 'MANUALLY_APPROVED' &&
                          (confirming === row.id ? (
                            <>
                              <button
                                type="button"
                                disabled={approve.isPending}
                                onClick={() => {
                                  setConfirming(null);
                                  approve.mutate(row.id);
                                }}
                              >
                                {t('vat.approveConfirm')}
                              </button>
                              <button type="button" className="secondary" onClick={() => setConfirming(null)}>
                                {t('action.cancel')}
                              </button>
                            </>
                          ) : (
                            <button type="button" onClick={() => setConfirming(row.id)}>
                              {t('vat.approve')}
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
