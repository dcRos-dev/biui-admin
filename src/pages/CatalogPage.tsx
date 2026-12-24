import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { productApi } from '../api/endpoints';
import type { Product } from '../api/types';
import { ChoiceChips } from '../components/Chips';
import { Icon } from '../components/Icon';
import { PageHead } from '../components/PageHead';
import { Pager } from '../components/Pager';
import { Empty, ErrorState, Loading } from '../components/States';
import { useI18n } from '../i18n';
import { CATALOG_SORTS, catalogFrom, PRODUCT_TYPES, withParam } from '../lib/catalog';
import { COUNTRIES, countryName } from '../lib/countries';
import { counted } from '../lib/imageApproval';

const TILES = 24;

/** Every product of BIUI, verified or not. The work to do is in /products. */
export function CatalogPage() {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const { sort, page, ...filters } = catalogFrom(params);
  const [search, setSearch] = useState(filters.q ?? '');

  const query = useQuery({
    queryKey: ['catalog', filters, sort, page],
    queryFn: () => productApi.list(filters, sort, page, TILES),
    placeholderData: keepPreviousData,
  });

  const set = (name: string, value: string | undefined) =>
    setParams(withParam(params, name, value), { replace: name !== 'page' });
  const countries = COUNTRIES.map((code) => ({ code, name: countryName(code, lang) })).sort((a, b) =>
    a.name.localeCompare(b.name, lang),
  );
  const found = counted('catalog.found.one', 'catalog.found.many', query.data?.total ?? 0);

  return (
    <>
      <PageHead title={t('nav.catalog')} hint={t('catalog.hint')} />
      <ChoiceChips
        label={t('filter.type')}
        all={t('filter.all')}
        options={PRODUCT_TYPES.map((value) => ({ value, label: t(`type.${value}`) }))}
        value={filters.type}
        onChange={(value) => set('type', value)}
      />
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          set('q', search.trim() || undefined);
        }}
      >
        <label className="search">
          {t('catalog.search')}
          <Icon name="search" size={18} />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              // Emptied with the cross of the field: no need to press Search.
              if (!e.target.value && filters.q) set('q', undefined);
            }}
          />
        </label>
        <button type="submit" className="secondary">
          {t('action.search')}
        </button>
        <label>
          {t('field.countryCode')}
          <select value={filters.countryCode ?? ''} onChange={(e) => set('country', e.target.value)}>
            <option value="">{t('filter.all')}</option>
            {countries.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('catalog.sort')}
          <select
            value={sort}
            onChange={(e) => set('sort', e.target.value === 'recent' ? 'recent' : undefined)}
          >
            {CATALOG_SORTS.map((value) => (
              <option key={value} value={value}>
                {t(`catalog.sort.${value}`)}
              </option>
            ))}
          </select>
        </label>
      </form>

      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Empty>{t('catalog.empty')}</Empty>
      ) : (
        <>
          <p className="hint" role="status">
            {t(found.key, found.params)}
          </p>
          <ul className="tiles">
            {query.data.items.map((product) => (
              <li key={product.id}>
                <ProductTile product={product} />
              </li>
            ))}
          </ul>
        </>
      )}
      {query.data && (page > 1 || query.data.total > query.data.limit) && (
        <Pager
          page={page - 1}
          hasNext={page * query.data.limit < query.data.total}
          onPrev={() => set('page', page > 2 ? String(page - 1) : undefined)}
          onNext={() => set('page', String(page + 1))}
        />
      )}
    </>
  );
}

function ProductTile({ product }: { product: Product }) {
  const { t, lang } = useI18n();
  const location = useLocation();
  const urls = (product.images?.PACKSHOT ?? product.images?.LOGO)?.urls;
  const url = urls?.md ?? urls?.lg ?? urls?.sm ?? product.imageUrl ?? null;
  const country = typeof product.countryCode === 'string' ? countryName(product.countryCode, lang) : null;
  return (
    <Link className="tile" to={`/products/${product.id}`} state={{ from: location.pathname + location.search }}>
      <span className="photo">
        {url ? <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" /> : t('catalog.noPhoto')}
      </span>
      <span className="tile-text">
        <span>
          <span className="tile-name">{product.name}</span>
          <br />
          <span className="muted">
            {product.producer}
            {country && ` · ${country}`}
          </span>
        </span>
        <span className="badges">
          <span className="badge">
            <span className={`dot kind-${product.type}`} />
            {t(`type.${product.type}`)}
          </span>
          <span className={product.verified ? 'badge ok' : 'badge warning'}>
            {t(product.verified ? 'product.verified' : 'product.notVerified')}
          </span>
        </span>
      </span>
    </Link>
  );
}
