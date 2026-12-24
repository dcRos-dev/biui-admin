import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { editApi, refApi, type ProductConflictBody } from '../api/admin';
import { productApi } from '../api/endpoints';
import { ApiError } from '../api/errors';
import type { Product } from '../api/types';
import { Notice } from '../components/Notice';
import { ErrorState, Loading } from '../components/States';
import { hasKey, useI18n, type Key } from '../i18n';
import { COUNTRIES, countryName } from '../lib/countries';
import {
  ALLERGENS,
  BEER_COLORS,
  MAX_VESSELS,
  SPARKLING_DOSAGES,
  SPARKLING_METHODS,
  SPARKLING_STYLES,
  SPIRIT_BASES,
  SPIRIT_DISTILLATIONS,
  WINE_CATEGORIES,
  WINE_FEATURES,
  changedKeys,
  classificationsFor,
  conflictRows,
  draftOf,
  etagOf,
  mergeChoices,
  patchOf,
  problemsOf,
  type ConflictRow,
  type Draft,
  type DraftKey,
  type FormProblem,
  type Tri,
} from '../lib/editor';
import { formatValue, humanize } from '../lib/format';

interface Pending {
  base: Draft;
  mine: Draft;
  current: Draft;
  rows: ConflictRow[];
  etag: string;
}

type Outcome =
  | { kind: 'idle' }
  | { kind: 'saved' }
  | { kind: 'nothing' }
  | { kind: 'error'; error: unknown }
  | { kind: 'similar'; productId: string | null };

export function ProductEditPage() {
  const { id } = useParams<{ id: string }>();
  const productId = id ?? '';
  const { state } = useLocation();
  const read = useQuery({
    queryKey: ['product-edit', productId],
    queryFn: () => productApi.get(productId),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const { t } = useI18n();
  if (read.isPending) return <Loading />;
  if (read.isError) return <ErrorState error={read.error} onRetry={() => void read.refetch()} />;
  return (
    <>
      <Link className="back" to={`/products/${productId}`} state={state}>
        {t('edit.back')}
      </Link>
      <Editor
        key={read.data.product.updatedAt}
        productId={productId}
        initial={read.data.product}
        initialEtag={read.data.etag ?? etagOf(read.data.product)}
      />
    </>
  );
}

function Editor({
  productId,
  initial,
  initialEtag,
}: {
  productId: string;
  initial: Product;
  initialEtag: string;
}) {
  const { t, error: errorMessage } = useI18n();
  const queryClient = useQueryClient();
  const type = initial.type;

  // The version I started from: it moves only when I save or settle a conflict.
  const [base, setBase] = useState<Draft>(() => draftOf(initial));
  const [etag, setEtag] = useState(initialEtag);
  const [draft, setDraft] = useState<Draft>(base);
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' });
  const [pendingConflict, setPendingConflict] = useState<Pending | null>(null);
  const [saving, setSaving] = useState(false);
  const [product, setProduct] = useState<Product>(initial);

  const problems = useMemo(() => problemsOf(type, draft), [type, draft]);
  const changed = useMemo(() => changedKeys(type, base, draft), [type, base, draft]);
  const dirty = changed.length > 0;

  // Leaving with unsaved changes: the browser asks.
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  const set = <K extends DraftKey>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  async function save(force = false) {
    if (problems.length > 0 || saving) return;
    const patch = patchOf(type, base, draft);
    if (Object.keys(patch).length === 0) {
      setOutcome({ kind: 'nothing' });
      return;
    }
    setSaving(true);
    setOutcome({ kind: 'idle' });
    try {
      const result = await editApi.update(
        productId,
        force ? { ...patch, force: true } : patch,
        etag,
      );
      const next = result.product;
      const fresh = draftOf(next);
      setProduct(next);
      setBase(fresh);
      setDraft(fresh);
      setEtag(result.etag ?? etagOf(next));
      setPendingConflict(null);
      setOutcome({ kind: 'saved' });
      void queryClient.invalidateQueries({ queryKey: ['product', productId] });
      void queryClient.invalidateQueries({ queryKey: ['revisions', productId] });
      void queryClient.invalidateQueries({ queryKey: ['review-queue'] });
      void queryClient.invalidateQueries({ queryKey: ['catalog'] });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PRODUCT_CONFLICT') {
        const body = error.body as Partial<ProductConflictBody>;
        if (body.current) {
          const current = draftOf(body.current);
          setPendingConflict({
            base,
            mine: draft,
            current,
            rows: conflictRows(type, base, draft, current, body.changedFields ?? []),
            etag: etagOf(body.current),
          });
          setProduct(body.current);
          setOutcome({ kind: 'idle' });
          return;
        }
      }
      if (error instanceof ApiError && error.code === 'PRODUCT_PROBABLY_EXISTS') {
        const other = error.body.productId;
        setOutcome({ kind: 'similar', productId: typeof other === 'string' ? other : null });
        return;
      }
      setOutcome({ kind: 'error', error });
    } finally {
      setSaving(false);
    }
  }

  function settle(keepCurrent: ReadonlySet<DraftKey>) {
    if (!pendingConflict) return;
    const merged = mergeChoices(
      type,
      pendingConflict.base,
      pendingConflict.mine,
      pendingConflict.current,
      keepCurrent,
    );
    setBase(pendingConflict.current);
    setEtag(pendingConflict.etag);
    setDraft(merged);
    setPendingConflict(null);
  }

  const locked = pendingConflict !== null;

  return (
    <form
      className="edit"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <h1>
        {t('edit.title')} <small>{product.name}</small>
      </h1>
      <p className="hint">{t('edit.hint')}</p>

      {pendingConflict && (
        <ConflictPanel
          pending={pendingConflict}
          onSettle={settle}
          onDiscard={() => {
            setBase(pendingConflict.current);
            setEtag(pendingConflict.etag);
            setDraft(pendingConflict.current);
            setPendingConflict(null);
          }}
        />
      )}

      <fieldset disabled={locked || saving} className="edit-body">
        <BaseFields draft={draft} set={set} type={type} problems={problems} />
        {type === 'WINE' && <WineFields draft={draft} set={set} problems={problems} />}
        {type === 'BEER' && <BeerFields draft={draft} set={set} />}
        {type === 'SPIRIT' && <SpiritFields draft={draft} set={set} problems={problems} />}
        <Allergens draft={draft} set={set} />
        <Aromas draft={draft} set={set} />
      </fieldset>

      {outcome.kind === 'saved' && <Notice kind="success">{t('edit.saved')}</Notice>}
      {outcome.kind === 'nothing' && <Notice kind="info">{t('edit.nothing')}</Notice>}
      {outcome.kind === 'error' && <ErrorNotice error={outcome.error} message={errorMessage} />}
      {outcome.kind === 'similar' && (
        <Notice kind="warning">
          <p>{t('edit.similar')}</p>
          <div className="actions">
            {outcome.productId && (
              <Link to={`/products/${outcome.productId}`} target="_blank" rel="noreferrer">
                {t('edit.similarOpen')}
              </Link>
            )}
            <button type="button" onClick={() => void save(true)} disabled={saving}>
              {t('edit.saveAnyway')}
            </button>
          </div>
        </Notice>
      )}
      {problems.length > 0 && (
        <Notice kind="error">
          <ul className="plain">
            {problems.map((problem) => (
              <li key={problem}>{t(PROBLEM_TEXT[problem])}</li>
            ))}
          </ul>
        </Notice>
      )}

      <div className="actions sticky">
        <button type="submit" disabled={!dirty || problems.length > 0 || saving || locked}>
          {saving ? t('edit.saving') : t('edit.save')}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={!dirty || saving || locked}
          onClick={() => {
            setDraft(base);
            setOutcome({ kind: 'idle' });
          }}
        >
          {t('edit.reset')}
        </button>
        <span className="muted">
          {dirty ? t('edit.changes', { n: changed.length }) : t('edit.noChanges')}
        </span>
      </div>
    </form>
  );
}

const PROBLEM_TEXT: Record<FormProblem, Key> = {
  name: 'edit.problem.name',
  producer: 'edit.problem.producer',
  abv: 'edit.problem.abv',
  grapesShare: 'edit.problem.grapesShare',
  grapesDuplicate: 'edit.problem.grapesDuplicate',
  vesselOther: 'edit.problem.vesselOther',
  vesselMonths: 'edit.problem.vesselMonths',
  tooManyVessels: 'edit.problem.tooManyVessels',
  lees: 'edit.problem.lees',
  age: 'edit.problem.age',
};

function ErrorNotice({ error, message }: { error: unknown; message: (e: unknown) => string }) {
  // A 400 from the validation lists what is wrong, in the backend's own words.
  const detail =
    error instanceof ApiError && Array.isArray(error.body.message)
      ? (error.body.message as unknown[]).map(String)
      : [];
  return (
    <Notice kind="error">
      <p>{message(error)}</p>
      {detail.length > 0 && (
        <ul className="plain">
          {detail.map((line) => (
            <li key={line} className="muted">
              {line}
            </li>
          ))}
        </ul>
      )}
    </Notice>
  );
}

// ---- Conflict ---------------------------------------------------------------------------

function ConflictPanel({
  pending,
  onSettle,
  onDiscard,
}: {
  pending: Pending;
  onSettle: (keepCurrent: ReadonlySet<DraftKey>) => void;
  onDiscard: () => void;
}) {
  const { t } = useI18n();
  const [keep, setKeep] = useState<ReadonlySet<DraftKey>>(new Set());
  const toggle = (key: DraftKey, useCurrent: boolean) =>
    setKeep((prev) => {
      const next = new Set(prev);
      if (useCurrent) next.add(key);
      else next.delete(key);
      return next;
    });
  return (
    <Notice kind="warning">
      <h2>{t('edit.conflict.title')}</h2>
      <p>{t('edit.conflict.body')}</p>
      {pending.rows.length === 0 ? (
        <p>{t('edit.conflict.noOverlap')}</p>
      ) : (
        <div className="scroll">
        <table className="table">
          <thead>
            <tr>
              <th>{t('edit.conflict.field')}</th>
              <th>{t('edit.conflict.mine')}</th>
              <th>{t('edit.conflict.current')}</th>
            </tr>
          </thead>
          <tbody>
            {pending.rows.map((row) => (
              <tr key={row.key}>
                <td>{fieldTitle(row.key, t)}</td>
                <td>
                  <label>
                    <input
                      type="radio"
                      name={`pick-${row.key}`}
                      checked={!keep.has(row.key)}
                      onChange={() => toggle(row.key, false)}
                    />{' '}
                    {formatValue(row.mine, t('common.yes'), t('common.no'))}
                  </label>
                </td>
                <td>
                  <label>
                    <input
                      type="radio"
                      name={`pick-${row.key}`}
                      checked={keep.has(row.key)}
                      onChange={() => toggle(row.key, true)}
                    />{' '}
                    {formatValue(row.current, t('common.yes'), t('common.no'))}
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
      <p className="hint">{t('edit.conflict.hint')}</p>
      <div className="actions">
        <button type="button" onClick={() => onSettle(keep)}>
          {t('edit.conflict.apply')}
        </button>
        <button type="button" className="secondary" onClick={onDiscard}>
          {t('edit.conflict.discard')}
        </button>
      </div>
    </Notice>
  );
}

function fieldTitle(key: DraftKey, t: (k: Key) => string): string {
  const k = `edit.field.${key}`;
  return hasKey(k) ? t(k) : humanize(key);
}

// ---- Small controls ------------------------------------------------------------------------

type SetFn = <K extends DraftKey>(key: K, value: Draft[K]) => void;

function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="edit-row">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

function useEnumLabel() {
  const { t } = useI18n();
  return (value: string) => {
    const key = `enum.${value}`;
    return hasKey(key) ? t(key) : humanize(value);
  };
}

function Select({
  value,
  options,
  onChange,
  empty,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
  empty?: string;
}) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function TriSelect({ value, onChange }: { value: Tri; onChange: (value: Tri) => void }) {
  const { t } = useI18n();
  return (
    <select value={value} onChange={(event) => onChange(event.target.value as Tri)}>
      <option value="unset">{t('edit.unknown')}</option>
      <option value="true">{t('common.yes')}</option>
      <option value="false">{t('common.no')}</option>
    </select>
  );
}

function Checks({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: string; label: string }>;
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <div className="checks">
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="checkbox"
            checked={value.includes(option.value)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? [...value, option.value]
                  : value.filter((v) => v !== option.value),
              )
            }
          />{' '}
          {option.label}
        </label>
      ))}
    </div>
  );
}

// ---- Fields shared by every type ---------------------------------------------------------------

function BaseFields({
  draft,
  set,
  type,
  problems,
}: {
  draft: Draft;
  set: SetFn;
  type: string;
  problems: FormProblem[];
}) {
  const { t, lang } = useI18n();
  const regions = useQuery({
    queryKey: ['regions', draft.countryCode, type],
    queryFn: () => refApi.regions(draft.countryCode, type === 'FERMENTED' ? undefined : type),
    enabled: draft.countryCode !== '',
    staleTime: 10 * 60 * 1000,
  });
  const regionOptions = (regions.data ?? [])
    .map((r) => ({ value: r.id, label: r.name }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
  const codes = draft.countryCode && !COUNTRIES.includes(draft.countryCode)
    ? [...COUNTRIES, draft.countryCode]
    : COUNTRIES;
  const countryOptions = codes.map((code) => ({
    value: code,
    label: `${countryName(code, lang)} (${code})`,
  })).sort((a, b) => a.label.localeCompare(b.label, lang));
  return (
    <section className="card">
      <h2>{t('edit.section.base')}</h2>
      <Row label={t('edit.field.name')}>
        <input
          value={draft.name}
          maxLength={200}
          onChange={(e) => set('name', e.target.value)}
          aria-invalid={problems.includes('name')}
        />
      </Row>
      <Row label={t('edit.field.producer')}>
        <input
          value={draft.producer}
          maxLength={200}
          onChange={(e) => set('producer', e.target.value)}
          aria-invalid={problems.includes('producer')}
        />
      </Row>
      <Row label={t('edit.field.ABV')} hint={t('edit.abvHint')}>
        <input
          value={draft.ABV}
          inputMode="decimal"
          onChange={(e) => set('ABV', e.target.value)}
          aria-invalid={problems.includes('abv')}
        />
      </Row>
      <Row label={t('edit.field.countryCode')}>
        <Select
          value={draft.countryCode}
          options={countryOptions}
          empty="-"
          onChange={(value) => {
            set('countryCode', value);
            // A region of another country, or a classification the country
            // does not have, would be refused: clear them with the country.
            set('regionId', '');
            if (!classificationsFor(value).includes(draft['wine.classification'])) {
              set('wine.classification', '');
            }
          }}
        />
      </Row>
      <Row
        label={t('edit.field.regionId')}
        hint={draft.countryCode ? undefined : t('edit.regionNeedsCountry')}
      >
        <Select
          value={draft.regionId}
          options={regionOptions}
          empty="-"
          onChange={(value) => set('regionId', value)}
        />
      </Row>
      <div className="edit-tri">
        <Row label={t('edit.field.isGlutenFree')}>
          <TriSelect value={draft.isGlutenFree} onChange={(v) => set('isGlutenFree', v)} />
        </Row>
        <Row label={t('edit.field.isAlcoholFree')}>
          <TriSelect value={draft.isAlcoholFree} onChange={(v) => set('isAlcoholFree', v)} />
        </Row>
        <Row label={t('edit.field.isVegan')}>
          <TriSelect value={draft.isVegan} onChange={(v) => set('isVegan', v)} />
        </Row>
      </div>
      <p className="hint">{t('edit.triHint')}</p>
    </section>
  );
}

function Allergens({ draft, set }: { draft: Draft; set: SetFn }) {
  const { t } = useI18n();
  const label = useEnumLabel();
  const mode = draft.allergens === null ? 'undeclared' : draft.allergens.length === 0 ? 'none' : 'list';
  return (
    <section className="card">
      <h2>{t('edit.field.allergens')}</h2>
      <Select
        value={mode}
        options={[
          { value: 'undeclared', label: t('edit.allergens.undeclared') },
          { value: 'none', label: t('edit.allergens.none') },
          { value: 'list', label: t('edit.allergens.list') },
        ]}
        onChange={(value) => {
          if (value === 'undeclared') set('allergens', null);
          else if (value === 'none') set('allergens', []);
          else set('allergens', draft.allergens && draft.allergens.length ? draft.allergens : ['GLUTEN']);
        }}
      />
      {draft.allergens !== null && draft.allergens.length > 0 && (
        <Checks
          options={ALLERGENS.map((a) => ({ value: a, label: label(a) }))}
          value={draft.allergens}
          onChange={(value) => set('allergens', value.length ? value : [])}
        />
      )}
      <p className="hint">{t('edit.allergens.hint')}</p>
    </section>
  );
}

function Aromas({ draft, set }: { draft: Draft; set: SetFn }) {
  const { t } = useI18n();
  const aromas = useQuery({ queryKey: ['aromas'], queryFn: refApi.aromas, staleTime: 30 * 60 * 1000 });
  const groups = useMemo(() => {
    const map = new Map<string, { name: string; items: Array<{ id: string; name: string }> }>();
    for (const aroma of aromas.data ?? []) {
      const entry = map.get(aroma.group.key) ?? { name: aroma.group.name, items: [] };
      entry.items.push({ id: aroma.id, name: aroma.name });
      map.set(aroma.group.key, entry);
    }
    return [...map.values()];
  }, [aromas.data]);
  return (
    <section className="card">
      <h2>{t('edit.field.aromas')}</h2>
      {aromas.isPending ? (
        <Loading />
      ) : aromas.isError ? (
        <ErrorState error={aromas.error} onRetry={() => void aromas.refetch()} />
      ) : (
        groups.map((group) => (
          <div key={group.name}>
            <h3>{group.name}</h3>
            <Checks
              options={group.items.map((i) => ({ value: i.id, label: i.name }))}
              value={draft.aromas}
              onChange={(value) => {
                // The groups are shown apart: keep the ids of the others.
                const inGroup = new Set(group.items.map((i) => i.id));
                set('aromas', [...draft.aromas.filter((id) => !inGroup.has(id)), ...value.filter((id) => inGroup.has(id))]);
              }}
            />
          </div>
        ))
      )}
    </section>
  );
}

// ---- Wine ----------------------------------------------------------------------------------------

function WineFields({
  draft,
  set,
  problems,
}: {
  draft: Draft;
  set: SetFn;
  problems: FormProblem[];
}) {
  const { t } = useI18n();
  const label = useEnumLabel();
  const vessels = useQuery({ queryKey: ['vessel-types'], queryFn: refApi.vesselTypes, staleTime: 10 * 60 * 1000 });
  const classes = classificationsFor(draft.countryCode);
  const sparkling = draft['wine.category'] === 'SPARKLING';
  const grapes = draft['wine.grapes'];
  const rows = draft['wine.vessels'];
  const vesselTypes = vessels.data ?? [];
  const isOther = (id: string) => vesselTypes.find((v) => v.id === id)?.code === 'OTHER';
  const total = grapes.reduce((sum, g) => sum + (Number(g.percentage) || 0), 0);

  return (
    <section className="card">
      <h2>{t('edit.section.wine')}</h2>
      <Row label={t('edit.field.wine.category')}>
        <Select
          value={draft['wine.category']}
          options={WINE_CATEGORIES.map((c) => ({ value: c, label: label(c) }))}
          onChange={(value) => set('wine.category', value)}
        />
      </Row>
      <div>
        <strong>{t('edit.field.wine.features')}</strong>
        <Checks
          options={WINE_FEATURES.map((f) => ({ value: f, label: label(f) }))}
          value={draft['wine.features']}
          onChange={(value) => set('wine.features', value)}
        />
      </div>
      <Row
        label={t('edit.field.wine.classification')}
        hint={classes.length === 0 ? t('edit.classificationNone') : undefined}
      >
        <Select
          value={draft['wine.classification']}
          options={classes.map((c) => ({ value: c, label: label(c) }))}
          empty="-"
          onChange={(value) => set('wine.classification', value)}
        />
      </Row>

      <h3>{t('edit.field.wine.grapes')}</h3>
      {grapes.map((grape, index) => (
        <div className="edit-line" key={index}>
          <input
            aria-label={t('edit.grape.name')}
            placeholder={t('edit.grape.name')}
            value={grape.name}
            maxLength={100}
            onChange={(e) =>
              set('wine.grapes', grapes.map((g, i) => (i === index ? { ...g, name: e.target.value } : g)))
            }
          />
          <input
            aria-label={t('edit.grape.share')}
            placeholder="%"
            inputMode="numeric"
            size={4}
            value={grape.percentage}
            onChange={(e) =>
              set('wine.grapes', grapes.map((g, i) => (i === index ? { ...g, percentage: e.target.value } : g)))
            }
          />
          <button
            type="button"
            className="secondary round"
            onClick={() => set('wine.grapes', grapes.filter((_, i) => i !== index))}
            aria-label={t('edit.remove')}
          >
            ✕
          </button>
        </div>
      ))}
      <div className="actions">
        <button type="button" className="secondary" onClick={() => set('wine.grapes', [...grapes, { name: '', percentage: '' }])}>
          {t('edit.grape.add')}
        </button>
        <span className={problems.includes('grapesShare') ? 'muted bad' : 'muted'}>
          {t('edit.grape.total', { n: total })}
        </span>
      </div>
      <p className="hint">{t('edit.grape.hint')}</p>

      <h3>{t('edit.field.wine.vessels')}</h3>
      {vessels.isPending && <Loading />}
      {vessels.isError && <ErrorState error={vessels.error} onRetry={() => void vessels.refetch()} />}
      {rows.map((row, index) => {
        const update = (patch: Partial<typeof row>) =>
          set('wine.vessels', rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
        return (
          <div className="edit-line" key={index}>
            <Select
              value={row.phase}
              options={[
                { value: 'FERMENTATION', label: label('FERMENTATION') },
                { value: 'AGING', label: label('AGING') },
              ]}
              onChange={(value) => update({ phase: value === 'AGING' ? 'AGING' : 'FERMENTATION' })}
            />
            <Select
              value={row.vesselTypeId}
              options={vesselTypes.map((v) => ({ value: v.id, label: v.name }))}
              empty="-"
              onChange={(value) => update({ vesselTypeId: value, otherText: isOther(value) ? row.otherText : '' })}
            />
            {isOther(row.vesselTypeId) && (
              <input
                aria-label={t('edit.vessel.other')}
                placeholder={t('edit.vessel.other')}
                maxLength={60}
                value={row.otherText}
                onChange={(e) => update({ otherText: e.target.value })}
              />
            )}
            <input
              aria-label={t('edit.vessel.months')}
              placeholder={t('edit.vessel.months')}
              inputMode="numeric"
              size={5}
              value={row.months}
              onChange={(e) => update({ months: e.target.value })}
            />
            <button
              type="button"
              className="secondary round"
              onClick={() => set('wine.vessels', rows.filter((_, i) => i !== index))}
              aria-label={t('edit.remove')}
            >
              ✕
            </button>
          </div>
        );
      })}
      <div className="actions">
        <button
          type="button"
          className="secondary"
          disabled={rows.length >= MAX_VESSELS}
          onClick={() =>
            set('wine.vessels', [
              ...rows,
              { phase: 'AGING', vesselTypeId: '', otherText: '', months: '' },
            ])
          }
        >
          {t('edit.vessel.add')}
        </button>
      </div>

      {sparkling && (
        <>
          <h3>{t('edit.field.wine.sparkling')}</h3>
          <SparklingFields draft={draft} set={set} />
        </>
      )}
    </section>
  );
}

function SparklingFields({ draft, set }: { draft: Draft; set: SetFn }) {
  const { t } = useI18n();
  const label = useEnumLabel();
  const s = draft['wine.sparkling'];
  const update = (patch: Partial<typeof s>) => set('wine.sparkling', { ...s, ...patch });
  return (
    <>
      <Row label={t('edit.sparkling.method')}>
        <Select
          value={s.method}
          options={SPARKLING_METHODS.map((m) => ({ value: m, label: label(m) }))}
          empty="-"
          onChange={(value) => update({ method: value })}
        />
      </Row>
      <Row label={t('edit.sparkling.dosage')}>
        <Select
          value={s.dosage}
          options={SPARKLING_DOSAGES.map((m) => ({ value: m, label: label(m) }))}
          empty="-"
          onChange={(value) => update({ dosage: value })}
        />
      </Row>
      <Row label={t('edit.sparkling.style')}>
        <Select
          value={s.style}
          options={SPARKLING_STYLES.map((m) => ({ value: `${m}`, label: label(`STYLE_${m}`) }))}
          empty="-"
          onChange={(value) => update({ style: value })}
        />
      </Row>
      <label>
        <input type="checkbox" checked={s.isReserve} onChange={(e) => update({ isReserve: e.target.checked })} />{' '}
        {t('edit.sparkling.reserve')}
      </label>{' '}
      <label>
        <input type="checkbox" checked={s.isVintage} onChange={(e) => update({ isVintage: e.target.checked })} />{' '}
        {t('edit.sparkling.vintage')}
      </label>
      <Row label={t('edit.sparkling.lees')}>
        <input inputMode="numeric" value={s.monthsOnLees} onChange={(e) => update({ monthsOnLees: e.target.value })} />
      </Row>
    </>
  );
}

// ---- Beer and spirit ------------------------------------------------------------------------------------

function BeerFields({ draft, set }: { draft: Draft; set: SetFn }) {
  const { t, lang } = useI18n();
  const label = useEnumLabel();
  const styles = useQuery({ queryKey: ['beer-styles'], queryFn: refApi.beerStyles, staleTime: 10 * 60 * 1000 });
  const options = (styles.data ?? [])
    .map((s) => ({ value: s.id, label: s.name }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
  return (
    <section className="card">
      <h2>{t('edit.section.beer')}</h2>
      {styles.isError && <ErrorState error={styles.error} onRetry={() => void styles.refetch()} />}
      <Row label={t('edit.field.beer.styleId')}>
        <Select
          value={draft['beer.styleId']}
          options={options}
          empty="-"
          onChange={(value) => set('beer.styleId', value)}
        />
      </Row>
      <Row label={t('edit.field.beer.colorBand')}>
        <Select
          value={draft['beer.colorBand']}
          options={BEER_COLORS.map((c) => ({ value: c, label: label(c) }))}
          empty="-"
          onChange={(value) => set('beer.colorBand', value)}
        />
      </Row>
      <Row label={t('edit.field.beer.isFiltered')}>
        <TriSelect value={draft['beer.isFiltered']} onChange={(v) => set('beer.isFiltered', v)} />
      </Row>
      <Row label={t('edit.field.beer.isPasteurized')}>
        <TriSelect value={draft['beer.isPasteurized']} onChange={(v) => set('beer.isPasteurized', v)} />
      </Row>
    </section>
  );
}

function SpiritFields({
  draft,
  set,
  problems,
}: {
  draft: Draft;
  set: SetFn;
  problems: FormProblem[];
}) {
  const { t, lang } = useI18n();
  const label = useEnumLabel();
  const categories = useQuery({
    queryKey: ['spirit-categories'],
    queryFn: refApi.spiritCategories,
    staleTime: 10 * 60 * 1000,
  });
  const options = (categories.data ?? [])
    .map((c) => ({ value: c.id, label: `${c.family} · ${c.name}` }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
  return (
    <section className="card">
      <h2>{t('edit.section.spirit')}</h2>
      {categories.isError && <ErrorState error={categories.error} onRetry={() => void categories.refetch()} />}
      <Row label={t('edit.field.spirit.categoryId')}>
        <Select
          value={draft['spirit.categoryId']}
          options={options}
          empty="-"
          onChange={(value) => set('spirit.categoryId', value)}
        />
      </Row>
      <Row label={t('edit.field.spirit.ageYears')} hint={t('edit.ageHint')}>
        <input
          inputMode="numeric"
          value={draft['spirit.ageYears']}
          onChange={(e) => set('spirit.ageYears', e.target.value)}
          aria-invalid={problems.includes('age')}
        />
      </Row>
      <Row label={t('edit.field.spirit.caskType')}>
        <input
          value={draft['spirit.caskType']}
          maxLength={100}
          onChange={(e) => set('spirit.caskType', e.target.value)}
        />
      </Row>
      <Row label={t('edit.field.spirit.baseIngredient')}>
        <Select
          value={draft['spirit.baseIngredient']}
          options={SPIRIT_BASES.map((b) => ({ value: b, label: label(`BASE_${b}`) }))}
          empty="-"
          onChange={(value) => set('spirit.baseIngredient', value)}
        />
      </Row>
      <Row label={t('edit.field.spirit.distillation')}>
        <Select
          value={draft['spirit.distillation']}
          options={SPIRIT_DISTILLATIONS.map((d) => ({ value: d, label: label(d) }))}
          empty="-"
          onChange={(value) => set('spirit.distillation', value)}
        />
      </Row>
      <Row label={t('edit.field.spirit.isCaskStrength')}>
        <TriSelect value={draft['spirit.isCaskStrength']} onChange={(v) => set('spirit.isCaskStrength', v)} />
      </Row>
    </section>
  );
}
