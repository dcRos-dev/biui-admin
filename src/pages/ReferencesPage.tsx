import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { refApi, referenceApi, type AdminVesselType } from '../api/admin';
import { DataTable } from '../components/DataTable';
import { Notice } from '../components/Notice';
import { PageHead } from '../components/PageHead';
import { Empty, ErrorState, Loading } from '../components/States';
import { useI18n, type Key } from '../i18n';
import { humanize } from '../lib/format';

type Tab = 'vessels' | 'beerStyles' | 'spirits' | 'grapes' | 'vintages';
const TABS: Tab[] = ['vessels', 'beerStyles', 'spirits', 'grapes', 'vintages'];
const TAB_KEY: Record<Tab, Key> = {
  vessels: 'ref.tab.vessels',
  beerStyles: 'ref.tab.beerStyles',
  spirits: 'ref.tab.spirits',
  grapes: 'ref.tab.grapes',
  vintages: 'ref.tab.vintages',
};
const MATERIALS = ['STEEL', 'CONCRETE', 'CLAY', 'WOOD', 'GLASS', 'OTHER'];

export function ReferencesPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('vessels');
  return (
    <>
      <PageHead title={t('ref.title')} />
      <div className="chips" role="tablist">
        {TABS.map((id) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {t(TAB_KEY[id])}
          </button>
        ))}
      </div>
      {tab === 'vessels' && <Vessels />}
      {tab === 'beerStyles' && <Verifiable kind="beerStyles" />}
      {tab === 'vintages' && <Verifiable kind="vintages" />}
      {tab === 'spirits' && <Spirits />}
      {tab === 'grapes' && <Grapes />}
    </>
  );
}

// ---- Vessel types (create and edit) ---------------------------------------------------

function Vessels() {
  const { t, error } = useI18n();
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ['admin-vessels'], queryFn: referenceApi.vesselTypes });
  const others = useQuery({ queryKey: ['vessel-others'], queryFn: referenceApi.otherTexts });
  const [editing, setEditing] = useState<AdminVesselType | 'new' | null>(null);
  const done = () => {
    setEditing(null);
    void queryClient.invalidateQueries({ queryKey: ['admin-vessels'] });
    void queryClient.invalidateQueries({ queryKey: ['vessel-types'] });
  };
  const toggle = useMutation({
    mutationFn: (v: AdminVesselType) => referenceApi.updateVessel(v.id, { isActive: !v.isActive }),
    onSuccess: done,
  });

  return (
    <>
      <p className="hint">{t('ref.vessels.hint')}</p>
      <div className="actions">
        <button type="button" onClick={() => setEditing('new')}>
          {t('ref.vessels.new')}
        </button>
      </div>
      {toggle.isError && <Notice kind="error">{error(toggle.error)}</Notice>}
      {editing && <VesselForm initial={editing === 'new' ? null : editing} onDone={done} onCancel={() => setEditing(null)} />}
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.length === 0 ? (
        <Empty>{t('state.empty')}</Empty>
      ) : (
        <DataTable
          rows={list.data}
          skip={['names']}
          actions={(row) => {
            const vessel = row as unknown as AdminVesselType;
            return (
              <div className="actions">
                <button type="button" className="secondary" onClick={() => setEditing(vessel)}>
                  {t('ref.edit')}
                </button>
                <button type="button" className="secondary" disabled={toggle.isPending} onClick={() => toggle.mutate(vessel)}>
                  {vessel.isActive ? t('ref.vessels.deactivate') : t('ref.vessels.activate')}
                </button>
              </div>
            );
          }}
        />
      )}
      <h2>{t('ref.vessels.others')}</h2>
      <p className="hint">{t('ref.vessels.othersHint')}</p>
      {others.isPending ? (
        <Loading />
      ) : others.isError ? (
        <ErrorState error={others.error} onRetry={() => void others.refetch()} />
      ) : others.data.length === 0 ? (
        <Empty>{t('state.empty')}</Empty>
      ) : (
        <DataTable rows={others.data} />
      )}
    </>
  );
}

function VesselForm({
  initial,
  onDone,
  onCancel,
}: {
  initial: AdminVesselType | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t, error } = useI18n();
  const [code, setCode] = useState(initial?.code ?? '');
  const [it, setIt] = useState(initial?.names?.it ?? '');
  const [en, setEn] = useState(initial?.names?.en ?? '');
  const [aliases, setAliases] = useState((initial?.aliases ?? []).join(', '));
  const [material, setMaterial] = useState(initial?.material ?? 'WOOD');
  const [sortOrder, setSortOrder] = useState(String(initial?.sortOrder ?? 0));

  const save = useMutation({
    mutationFn: () => {
      const names = { ...(initial?.names ?? {}), it: it.trim(), en: en.trim() };
      const body = {
        names,
        aliases: aliases
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean),
        material,
        sortOrder: Number(sortOrder) || 0,
      };
      return initial
        ? referenceApi.updateVessel(initial.id, body)
        : referenceApi.createVessel({ ...body, code: code.trim() });
    },
    onSuccess: onDone,
  });
  const valid = it.trim() && en.trim() && (initial || /^[A-Z0-9_]+$/.test(code.trim()));
  return (
    <form
      className="card"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) save.mutate();
      }}
    >
      <h2>{initial ? t('ref.vessels.editTitle') : t('ref.vessels.new')}</h2>
      {!initial && (
        <label className="edit-row">
          <span>{t('ref.vessels.code')}</span>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <small className="muted">{t('ref.vessels.codeHint')}</small>
        </label>
      )}
      <label className="edit-row">
        <span>{t('ref.vessels.nameIt')}</span>
        <input value={it} onChange={(e) => setIt(e.target.value)} />
      </label>
      <label className="edit-row">
        <span>{t('ref.vessels.nameEn')}</span>
        <input value={en} onChange={(e) => setEn(e.target.value)} />
      </label>
      <label className="edit-row">
        <span>{t('ref.vessels.aliases')}</span>
        <input value={aliases} onChange={(e) => setAliases(e.target.value)} />
        <small className="muted">{t('ref.vessels.aliasesHint')}</small>
      </label>
      <label className="edit-row">
        <span>{t('ref.vessels.material')}</span>
        <select value={material} onChange={(e) => setMaterial(e.target.value)}>
          {MATERIALS.map((m) => (
            <option key={m} value={m}>
              {humanize(m)}
            </option>
          ))}
        </select>
      </label>
      <label className="edit-row">
        <span>{t('ref.vessels.sort')}</span>
        <input inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
      </label>
      {save.isError && <Notice kind="error">{error(save.error)}</Notice>}
      <div className="actions">
        <button type="submit" disabled={!valid || save.isPending}>
          {t('edit.save')}
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          {t('action.cancel')}
        </button>
      </div>
    </form>
  );
}

// ---- Lists an ADMIN verifies (beer styles, vintages) ---------------------------------------

function Verifiable({ kind }: { kind: 'beerStyles' | 'vintages' }) {
  const { t, error } = useI18n();
  const queryClient = useQueryClient();
  const [only, setOnly] = useState<'' | 'false' | 'true'>('false');
  const verified = only === '' ? undefined : only === 'true';
  const list = useQuery({
    queryKey: ['admin-ref', kind, only],
    queryFn: () =>
      kind === 'beerStyles' ? referenceApi.beerStyles(verified) : referenceApi.vintages(verified),
  });
  const verify = useMutation({
    mutationFn: (id: string) =>
      kind === 'beerStyles' ? referenceApi.verifyBeerStyle(id) : referenceApi.verifyVintage(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-ref', kind] }),
  });
  return (
    <>
      <p className="hint">{t(kind === 'beerStyles' ? 'ref.beerStyles.hint' : 'ref.vintages.hint')}</p>
      <div className="filters">
        <label>
          {t('ref.filter')}
          <select value={only} onChange={(e) => setOnly(e.target.value as typeof only)}>
            <option value="false">{t('ref.toVerify')}</option>
            <option value="true">{t('ref.verified')}</option>
            <option value="">{t('vat.all')}</option>
          </select>
        </label>
      </div>
      {verify.isError && <Notice kind="error">{error(verify.error)}</Notice>}
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.length === 0 ? (
        <Empty>{t('state.empty')}</Empty>
      ) : (
        <DataTable
          rows={list.data}
          skip={['id', 'canEdit', 'createdInVenueId', 'productId']}
          actions={(row) =>
            row.verified === false ? (
              <button type="button" disabled={verify.isPending} onClick={() => verify.mutate(String(row.id))}>
                {t('ref.verify')}
              </button>
            ) : null
          }
        />
      )}
    </>
  );
}

// ---- Read only ----------------------------------------------------------------------------------

function Spirits() {
  const { t } = useI18n();
  const list = useQuery({ queryKey: ['spirit-categories'], queryFn: refApi.spiritCategories });
  if (list.isPending) return <Loading />;
  if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
  return (
    <>
      <p className="hint">{t('ref.readOnly')}</p>
      <DataTable rows={list.data as unknown as Array<Record<string, unknown>>} skip={["id", "familyId"]} />
    </>
  );
}

function Grapes() {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const list = useQuery({ queryKey: ['grapes', q], queryFn: () => refApi.grapes(q || undefined) });
  return (
    <>
      <p className="hint">{t('ref.readOnly')}</p>
      <div className="filters">
        <label>
          {t('action.search')}
          <input value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.length === 0 ? (
        <Empty>{t('state.empty')}</Empty>
      ) : (
        <DataTable rows={list.data as Array<Record<string, unknown>>} skip={['id']} />
      )}
    </>
  );
}
