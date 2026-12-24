import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { flagApi, productApi, queueApi } from '../api/endpoints';
import type { Product, ProductPhoto } from '../api/types';
import { useClaim } from '../claims/useClaim';
import { ClaimBar } from '../components/ClaimBar';
import { DecisionNotice } from '../components/DecisionNotice';
import { PhotoUpload, RestoreButton } from '../components/ProductTools';
import { Empty, ErrorState, Loading } from '../components/States';
import { codeLabel, hasKey, useI18n, type Key } from '../i18n';
import { cameFromCatalog } from '../lib/catalog';
import { changedFieldNames, formatValue, humanize } from '../lib/format';
import { useDecision } from '../lib/useDecision';
import { useTakeNext } from '../lib/useTakeNext';

const MAIN_FIELDS = [
  'name',
  'producer',
  'type',
  'countryCode',
  'ABV',
  'isGlutenFree',
  'isAlcoholFree',
  'isVegan',
  'origin',
  'verified',
  'verifiedAt',
  'createdAt',
  'updatedAt',
] as const;
const DETAIL_SECTIONS = ['wine', 'beer', 'spirit'] as const;

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const productId = id ?? '';
  const { state } = useLocation();
  const catalog = cameFromCatalog(state);
  const { t, date } = useI18n();
  const claim = useClaim('PRODUCT_REVIEW', productId);
  const [override, setOverride] = useState(false);
  const next = useTakeNext();
  const queryClient = useQueryClient();
  const verify = useDecision();

  const product = useQuery({
    queryKey: ['product', productId],
    queryFn: () => productApi.get(productId),
  });

  const blocked = claim.status === 'other' && !override;
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['product', productId] });
    void queryClient.invalidateQueries({ queryKey: ['reports', productId] });
    void queryClient.invalidateQueries({ queryKey: ['product-flags', productId] });
    void queryClient.invalidateQueries({ queryKey: ['summary'] });
    void queryClient.invalidateQueries({ queryKey: ['review-queue'] });
    void queryClient.invalidateQueries({ queryKey: ['catalog'] });
  };

  if (product.isPending) return <Loading />;
  if (product.isError) return <ErrorState error={product.error} onRetry={() => void product.refetch()} />;
  const data = product.data.product;

  return (
    <>
      <Link className="back" to={catalog ?? '/products'}>
        {t(catalog ? 'nav.backToCatalog' : 'nav.backToProducts')}
      </Link>
      <h1>
        {data.name} <small>{data.producer}</small>
      </h1>
      <div className="badges">
        <span className="badge">
          <span className={`dot kind-${data.type}`} />
          {t(`type.${data.type}`)}
        </span>
        <span className={data.verified ? 'badge ok' : 'badge warning'}>
          {t(data.verified ? 'product.verified' : 'product.notVerified')}
        </span>
      </div>
      <ClaimBar state={claim} override={override} onOverride={setOverride} />

      <div className="actions">
        <button
          type="button"
          className="accent"
          disabled={blocked || verify.pending || data.verified}
          onClick={async () => {
            if (await verify.run(() => productApi.verify(productId))) refresh();
          }}
        >
          {data.verified ? t('product.alreadyVerified') : t('product.verify')}
        </button>
        <Link className="button secondary" to={`/products/${productId}/edit`} state={state}>
          {t('product.edit')}
        </Link>
        <button type="button" className="secondary" onClick={() => next.take('PRODUCT_REVIEW')} disabled={next.pending}>
          {t('action.takeNext')}
        </button>
      </div>
      <p className="hint">{t('product.verifyHint')}</p>
      <DecisionNotice state={verify.state} onNext={() => next.take('PRODUCT_REVIEW')} />

      <div className="two-columns">
        <section className="card">
          <h2>{t('product.fields')}</h2>
          <FieldList product={data} />
        </section>
        <div>
          <section className="card">
            <Photos product={data} />
          </section>
          <PhotoUpload product={data} disabled={blocked} />
          <section className="card">
            <Reports productId={productId} />
          </section>
          <section className="card">
            <Flags productId={productId} blocked={blocked} onChanged={refresh} />
          </section>
          <section className="card">
            <Revisions productId={productId} />
          </section>
        </div>
      </div>
      <p className="muted">{t('product.updatedAt', { when: date(data.updatedAt) })}</p>
    </>
  );
}

function FieldList({ product }: { product: Product }) {
  const { t, date, lang } = useI18n();
  const yes = t('common.yes');
  const no = t('common.no');
  const record = product as Record<string, unknown>;
  const show = (name: string, value: unknown) => {
    if ((name === 'type' || name === 'origin') && typeof value === 'string') {
      const key = `${name}.${value}`;
      return hasKey(key) ? t(key) : value;
    }
    const isDate = name.endsWith('At') && typeof value === 'string';
    return isDate ? date(value as string) : formatValue(value, yes, no);
  };
  return (
    <>
      <dl className="fields">
        {MAIN_FIELDS.map((name) => (
          <div key={name}>
            <dt>{fieldLabel(name, t)}</dt>
            <dd>{show(name, record[name])}</dd>
          </div>
        ))}
        <div>
          <dt>{t('field.region')}</dt>
          <dd>{product.region?.name ?? '-'}</dd>
        </div>
        <div>
          <dt>{t('field.allergens')}</dt>
          <dd>{formatValue(record.allergens, yes, no)}</dd>
        </div>
        <div>
          <dt>{t('field.aromas')}</dt>
          <dd>{formatValue(record.aromas, yes, no)}</dd>
        </div>
      </dl>
      {DETAIL_SECTIONS.map((section) => {
        const detail = record[section];
        if (!detail || typeof detail !== 'object') return null;
        return (
          <div key={section}>
            <h3>{t(`type.${section.toUpperCase() as 'WINE' | 'BEER' | 'SPIRIT'}`)}</h3>
            <dl className="fields" lang={lang}>
              {Object.entries(detail as Record<string, unknown>).map(([name, value]) => (
                <div key={name}>
                  <dt>{humanize(name)}</dt>
                  <dd>{formatValue(value, yes, no)}</dd>
                </div>
              ))}
            </dl>
          </div>
        );
      })}
    </>
  );
}

function fieldLabel(name: (typeof MAIN_FIELDS)[number], t: (key: Key) => string): string {
  return t(`field.${name}` as Key);
}

function Photos({ product }: { product: Product }) {
  const { t } = useI18n();
  const entries = Object.entries(product.images ?? {}).filter(
    (entry): entry is [string, ProductPhoto] => entry[1] !== null,
  );
  const roleName = (role: string) => (role === 'LOGO' ? t('enum.LOGO') : t('enum.PACKSHOT'));
  return (
    <>
      <h2>{t('product.photos')}</h2>
      {entries.length === 0 && !product.imageUrl ? (
        <Empty>{t('product.noPhoto')}</Empty>
      ) : (
        <div className="photos">
          {entries.map(([role, { urls }]) => {
            const src = urls.md ?? urls.lg ?? urls.sm;
            return src ? (
              <figure key={role}>
                <div className="photo">
                  <img src={src} alt={roleName(role)} loading="lazy" referrerPolicy="no-referrer" />
                </div>
                <figcaption>{roleName(role)}</figcaption>
              </figure>
            ) : null;
          })}
        </div>
      )}
      <p>
        <Link className="chip" to="/images">{t('product.goToImages')}</Link>
      </p>
    </>
  );
}

function Reports({ productId }: { productId: string }) {
  const { t, date } = useI18n();
  const reports = useQuery({
    queryKey: ['reports', productId],
    queryFn: () => productApi.reports(productId),
  });
  return (
    <>
      <h2>{t('product.reports')}</h2>
      {reports.isPending ? (
        <Loading />
      ) : reports.isError ? (
        <ErrorState error={reports.error} onRetry={() => void reports.refetch()} />
      ) : reports.data.length === 0 ? (
        <Empty>{t('product.noReports')}</Empty>
      ) : (
        <ul className="list">
          {reports.data.map((report) => (
            <li key={report.id}>
              <strong>{t(`reportReason.${report.reason}` as Key)}</strong>{' '}
              <span className="badge">{t(`reportStatus.${report.status}` as Key)}</span>
              <p className="user-text">{report.message}</p>
              <span className="muted">
                {date(report.createdAt)}
                {report.venue?.venueName ? ` - ${report.venue.venueName}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Flags({
  productId,
  blocked,
  onChanged,
}: {
  productId: string;
  blocked: boolean;
  onChanged: () => void;
}) {
  const { t, date } = useI18n();
  const decision = useDecision();
  const flags = useQuery({
    queryKey: ['product-flags', productId],
    queryFn: () => queueApi.flags({ productId }, null, 50),
  });
  return (
    <>
      <h2>{t('product.flags')}</h2>
      <DecisionNotice state={decision.state} />
      {flags.isPending ? (
        <Loading />
      ) : flags.isError ? (
        <ErrorState error={flags.error} onRetry={() => void flags.refetch()} />
      ) : flags.data.items.length === 0 ? (
        <Empty>{t('product.noFlags')}</Empty>
      ) : (
        <ul className="list">
          {flags.data.items.map((flag) => (
            <li key={flag.id}>
              <strong>{flag.field}</strong> - {codeLabel(t, 'flagReason', flag.reason)}
              <div className="muted">{date(flag.createdAt)}</div>
              <div className="actions">
                <button
                  type="button"
                  className="secondary"
                  disabled={blocked || decision.pending}
                  onClick={async () => {
                    if (await decision.run(() => flagApi.dismiss(flag.id))) onChanged();
                  }}
                >
                  {t('flag.dismiss')}
                </button>
                <button
                  type="button"
                  disabled={blocked || decision.pending}
                  onClick={async () => {
                    if (await decision.run(() => flagApi.confirm(flag.id))) onChanged();
                  }}
                >
                  {t('flag.confirm')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Revisions({ productId }: { productId: string }) {
  const { t, date } = useI18n();
  const revisions = useQuery({
    queryKey: ['revisions', productId],
    queryFn: () => productApi.revisions(productId),
  });
  return (
    <>
      <h2>{t('product.revisions')}</h2>
      {revisions.isPending ? (
        <Loading />
      ) : revisions.isError ? (
        <ErrorState error={revisions.error} onRetry={() => void revisions.refetch()} />
      ) : revisions.data.items.length === 0 ? (
        <Empty>{t('product.noRevisions')}</Empty>
      ) : (
        <ul className="list">
          {revisions.data.items.map((revision) => (
            <li key={revision.id}>
              <strong>#{revision.number}</strong> {revision.actor.label}{' '}
              <span className="muted">{date(revision.createdAt)}</span>
              <div className="muted">{changedFieldNames(revision.changes).join(', ') || '-'}</div>
              {revision.kind !== 'RESTORE' && (
                <RestoreButton productId={productId} revisionId={revision.id} />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
