import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { editApi, IMAGE_ROLES, SILHOUETTES, uploadApi } from '../api/admin';
import { ApiError } from '../api/errors';
import type { Product } from '../api/types';
import { hasKey, useI18n } from '../i18n';
import { humanize } from '../lib/format';
import { parseVintage, slotTaken, VINTAGE_YEAR_MIN, vintageYearMax } from '../lib/imageScope';
import { Notice } from './Notice';

function defaultSilhouette(product: Product, role: string): string {
  if (role === 'LOGO') return 'FREE';
  const wine = product.wine as { category?: string } | undefined;
  if (product.type === 'WINE') return wine?.category === 'SPARKLING' ? 'SPARKLING_BOTTLE' : 'WINE_BOTTLE';
  if (product.type === 'BEER') return 'BEER_BOTTLE';
  if (product.type === 'SPIRIT') return 'SPIRIT_BOTTLE';
  return 'FREE';
}

/** Direct upload of a photo: approved when processed, no content check. */
export function PhotoUpload({ product, disabled }: { product: Product; disabled?: boolean }) {
  const { t, error } = useI18n();
  const queryClient = useQueryClient();
  const [role, setRole] = useState<(typeof IMAGE_ROLES)[number]>('PACKSHOT');
  const [silhouette, setSilhouette] = useState<string | null>(null);
  const [removeBackground, setRemoveBackground] = useState(true);
  const [vintage, setVintage] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);

  // A logo has no vintage; an empty field is the photo for every vintage.
  const typed = role === 'PACKSHOT' ? vintage.trim() : '';
  const vintageYear = typed ? parseVintage(typed) : null;
  const vintageWrong = typed !== '' && vintageYear === null;
  const taken = !vintageWrong && slotTaken(product, role, vintageYear);

  const upload = useMutation({
    mutationFn: () => {
      if (!file) throw new Error('NO_FILE');
      return uploadApi.upload(product.id, role, file, {
        silhouette: silhouette ?? defaultSilhouette(product, role),
        removeBackground,
        vintageYear,
      });
    },
    onSuccess: () => {
      setFile(null);
      setVintage('');
      setInputKey((n) => n + 1);
      void queryClient.invalidateQueries({ queryKey: ['product', product.id] });
    },
  });
  const label = (value: string) => {
    const key = `enum.${value}`;
    return hasKey(key) ? t(key) : humanize(value);
  };
  return (
    <details className="card">
      <summary>{t('upload.title')}</summary>
      <p className="hint">{t('upload.hint')}</p>
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          if (file && !vintageWrong) upload.mutate();
        }}
      >
        <label className="edit-row">
          <span>{t('upload.role')}</span>
          <select
            value={role}
            onChange={(e) => {
              setRole(e.target.value === 'LOGO' ? 'LOGO' : 'PACKSHOT');
              setSilhouette(null);
            }}
          >
            {IMAGE_ROLES.map((r) => (
              <option key={r} value={r}>
                {label(r)}
              </option>
            ))}
          </select>
        </label>
        {role === 'PACKSHOT' && (
          <label className="edit-row">
            <span>{t('upload.vintage')}</span>
            <input
              type="number"
              min={VINTAGE_YEAR_MIN}
              max={vintageYearMax()}
              step={1}
              value={vintage}
              placeholder={t('scope.all')}
              aria-invalid={vintageWrong}
              onChange={(e) => setVintage(e.target.value)}
            />
          </label>
        )}
        {vintageWrong && (
          <p className="bad">{t('scope.invalid', { min: VINTAGE_YEAR_MIN, max: vintageYearMax() })}</p>
        )}
        <label className="edit-row">
          <span>{t('upload.silhouette')}</span>
          <select
            value={silhouette ?? defaultSilhouette(product, role)}
            onChange={(e) => setSilhouette(e.target.value)}
          >
            {SILHOUETTES.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={removeBackground}
            onChange={(e) => setRemoveBackground(e.target.checked)}
          />{' '}
          {t('upload.removeBackground')}
        </label>
        <label className="edit-row">
          <span>{t('upload.file')}</span>
          <input
            key={inputKey}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        {taken && (
          <Notice kind="warning">
            {role === 'LOGO'
              ? t('upload.taken.logo')
              : vintageYear === null
                ? t('upload.taken.all')
                : t('upload.taken.vintage', { year: vintageYear })}
          </Notice>
        )}
        {upload.isError && <Notice kind="error">{error(upload.error)}</Notice>}
        {upload.isSuccess && <Notice kind="success">{t('upload.accepted')}</Notice>}
        <div className="actions">
          <button type="submit" disabled={!file || vintageWrong || upload.isPending || disabled}>
            {upload.isPending ? t('upload.sending') : t('upload.send')}
          </button>
        </div>
      </form>
    </details>
  );
}

/** Puts a revision back; a field changed since asks to confirm. */
export function RestoreButton({ productId, revisionId }: { productId: string; revisionId: string }) {
  const { t, error } = useI18n();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<'idle' | 'confirm'>('idle');
  const refresh = () => {
    setStep('idle');
    void queryClient.invalidateQueries({ queryKey: ['product', productId] });
    void queryClient.invalidateQueries({ queryKey: ['revisions', productId] });
  };
  const restore = useMutation({
    mutationFn: (force: boolean) => editApi.restore(productId, revisionId, force),
    onSuccess: refresh,
  });
  const conflict =
    restore.error instanceof ApiError && restore.error.code === 'REVISION_CONFLICT' ? restore.error : null;
  const fields = conflict && Array.isArray(conflict.body.fields) ? (conflict.body.fields as unknown[]).map(String) : [];

  if (step === 'idle' && !restore.isError) {
    return (
      <button type="button" onClick={() => setStep('confirm')}>
        {t('revision.restore')}
      </button>
    );
  }
  return (
    <div>
      {step === 'confirm' && !restore.isError && (
        <Notice kind="warning">
          <p>{t('revision.confirm')}</p>
          <div className="actions">
            <button type="button" disabled={restore.isPending} onClick={() => restore.mutate(false)}>
              {t('revision.restoreNow')}
            </button>
            <button type="button" onClick={() => setStep('idle')}>
              {t('action.cancel')}
            </button>
          </div>
        </Notice>
      )}
      {restore.isError && (
        <Notice kind={conflict ? 'warning' : 'error'}>
          <p>{error(restore.error)}</p>
          {fields.length > 0 && <p className="muted">{fields.map(humanize).join(', ')}</p>}
          <div className="actions">
            {conflict && (
              <button type="button" disabled={restore.isPending} onClick={() => restore.mutate(true)}>
                {t('revision.restoreAnyway')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                restore.reset();
                setStep('idle');
              }}
            >
              {t('action.cancel')}
            </button>
          </div>
        </Notice>
      )}
    </div>
  );
}
