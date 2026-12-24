import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { auditApi, type AuditFilters } from '../api/admin';
import { Pager } from '../components/Pager';
import { PageHead } from '../components/PageHead';
import { Empty, ErrorState, Loading } from '../components/States';
import { PAGE_SIZE } from '../config';
import { useI18n } from '../i18n';
import { changedFieldNames } from '../lib/format';

export function AuditPage() {
  const { t, date } = useI18n();
  const [form, setForm] = useState<AuditFilters>({});
  const [applied, setApplied] = useState<AuditFilters>({});
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const page = cursors.length - 1;
  const query = useQuery({
    queryKey: ['audit', applied, cursors[page]],
    queryFn: () => auditApi.list(applied, cursors[page] ?? null, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
  const set = (patch: AuditFilters) => setForm((f) => ({ ...f, ...patch }));
  return (
    <>
      <PageHead title={t('audit.title')} hint={t('audit.hint')} />
      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault();
          setApplied({
            action: form.action?.trim() || undefined,
            entityType: form.entityType?.trim() || undefined,
            entityId: form.entityId?.trim() || undefined,
            from: form.from ? new Date(form.from).toISOString() : undefined,
            to: form.to ? new Date(form.to).toISOString() : undefined,
          });
          setCursors([null]);
        }}
      >
        <label>
          {t('audit.action')}
          <input value={form.action ?? ''} onChange={(e) => set({ action: e.target.value })} />
        </label>
        <label>
          {t('audit.entityType')}
          <input value={form.entityType ?? ''} onChange={(e) => set({ entityType: e.target.value })} />
        </label>
        <label>
          {t('audit.entityId')}
          <input value={form.entityId ?? ''} onChange={(e) => set({ entityId: e.target.value })} />
        </label>
        <label>
          {t('stats.from')}
          <input type="date" value={form.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
        </label>
        <label>
          {t('stats.to')}
          <input type="date" value={form.to ?? ''} onChange={(e) => set({ to: e.target.value })} />
        </label>
        <button type="submit">{t('action.search')}</button>
      </form>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Empty>{t('state.empty')}</Empty>
      ) : (
        <>
          <div className="scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('audit.when')}</th>
                  <th>{t('audit.who')}</th>
                  <th>{t('audit.action')}</th>
                  <th>{t('audit.entity')}</th>
                  <th>{t('audit.details')}</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((entry) => (
                  <tr key={entry.id}>
                    <td>{date(entry.createdAt)}</td>
                    <td>{entry.admin?.displayName || entry.admin?.email || entry.adminId || '-'}</td>
                    <td>{entry.action}</td>
                    <td>
                      {entry.entityType ?? '-'}
                      {entry.entityId && <div className="muted">{entry.entityId}</div>}
                    </td>
                    <td className="muted">{changedFieldNames(entry.details).join(', ') || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager
            page={page}
            hasNext={Boolean(query.data.nextCursor)}
            onPrev={() => setCursors((c) => c.slice(0, -1))}
            onNext={() => setCursors((c) => [...c, query.data.nextCursor])}
          />
        </>
      )}
    </>
  );
}
