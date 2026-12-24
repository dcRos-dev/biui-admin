import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { statsApi, type StatsQuery } from '../api/admin';
import { DataTable } from '../components/DataTable';
import { PageHead } from '../components/PageHead';
import { Empty, ErrorState, Loading } from '../components/States';
import { hasKey, useI18n } from '../i18n';

const TYPES = ['WINE', 'BEER', 'SPIRIT', 'FERMENTED'];

export function StatsPage() {
  const { t } = useI18n();
  const [form, setForm] = useState<StatsQuery>({});
  const [applied, setApplied] = useState<StatsQuery>({});
  const [days, setDays] = useState(30);

  const overview = useQuery({
    queryKey: ['stats', applied],
    queryFn: () => statsApi.overview(applied),
  });
  const images = useQuery({
    queryKey: ['image-stats', days],
    queryFn: () => statsApi.images(days),
  });
  const set = (patch: StatsQuery) => setForm((f) => ({ ...f, ...patch }));
  const label = (key: string) => (hasKey(`stats.total.${key}`) ? t(`stats.total.${key}` as never) : key);

  return (
    <>
      <PageHead title={t('stats.title')} hint={t('stats.hint')} />
      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault();
          setApplied({
            from: form.from || undefined,
            to: form.to || undefined,
            region: form.region?.trim() || undefined,
            productType: form.productType || undefined,
          });
        }}
      >
        <label>
          {t('stats.from')}
          <input type="date" value={form.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
        </label>
        <label>
          {t('stats.to')}
          <input type="date" value={form.to ?? ''} onChange={(e) => set({ to: e.target.value })} />
        </label>
        <label>
          {t('stats.region')}
          <input value={form.region ?? ''} maxLength={80} onChange={(e) => set({ region: e.target.value })} />
        </label>
        <label>
          {t('stats.productType')}
          <select value={form.productType ?? ''} onChange={(e) => set({ productType: e.target.value })}>
            <option value="">{t('stats.venuesViews')}</option>
            {TYPES.map((type) => (
              <option key={type} value={type}>
                {hasKey(`type.${type}`) ? t(`type.${type}` as never) : type}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">{t('action.search')}</button>
      </form>

      {overview.isPending ? (
        <Loading />
      ) : overview.isError ? (
        <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
      ) : (
        <>
          <p className="muted">
            {t('stats.range', { from: overview.data.from, to: overview.data.to })} ·{' '}
            {t('stats.minSessions', { n: overview.data.minSessions })}
          </p>
          <div className="cards">
            {Object.entries(overview.data.totals).map(([key, value]) => (
              <section className="card" key={key}>
                <h3>{label(key)}</h3>
                <p className="big">{value === null ? '-' : value}</p>
              </section>
            ))}
          </div>
          <h2>{t('stats.topProducts')}</h2>
          {overview.data.topProducts.length === 0 ? (
            <Empty>{t('stats.noData')}</Empty>
          ) : (
            <DataTable rows={overview.data.topProducts} skip={['productId']} />
          )}
          <h2>{t('stats.topVenues')}</h2>
          {overview.data.topVenues.length === 0 ? (
            <Empty>{t('stats.noData')}</Empty>
          ) : (
            <DataTable rows={overview.data.topVenues} skip={['venueId']} />
          )}
          <h2>{t('stats.regions')}</h2>
          {overview.data.regions.length === 0 ? (
            <Empty>{t('stats.noData')}</Empty>
          ) : (
            <DataTable rows={overview.data.regions} />
          )}
        </>
      )}

      <h2>{t('stats.photos')}</h2>
      <div className="filters">
        <label>
          {t('stats.days')}
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 30, 90].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      {images.isPending ? (
        <Loading />
      ) : images.isError ? (
        <ErrorState error={images.error} onRetry={() => void images.refetch()} />
      ) : (
        <div className="card">
          <pre className="json">{JSON.stringify(images.data, null, 2)}</pre>
        </div>
      )}
    </>
  );
}
