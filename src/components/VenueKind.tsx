import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { BUSINESS_TYPES, venueApi, type VatRow } from '../api/admin';
import { codeLabel, useI18n } from '../i18n';
import { countryName, VENUE_COUNTRIES } from '../lib/countries';
import { Notice } from './Notice';

export interface VenueKind {
  businessType?: string;
  countryCode?: string;
}

/** Business type and country: the same two filters on every list of venues. */
export function VenueKindFilters({
  value,
  onChange,
}: {
  value: VenueKind;
  onChange: (value: VenueKind) => void;
}) {
  const { t, lang } = useI18n();
  const countries = VENUE_COUNTRIES.map((code) => ({ code, name: countryName(code, lang) })).sort((a, b) =>
    a.name.localeCompare(b.name, lang),
  );
  return (
    <>
      <label>
        {t('venue.businessType')}
        <select
          value={value.businessType ?? ''}
          onChange={(e) => onChange({ ...value, businessType: e.target.value || undefined })}
        >
          <option value="">{t('filter.all')}</option>
          {BUSINESS_TYPES.map((code) => (
            <option key={code} value={code}>
              {codeLabel(t, 'businessType', code)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('venue.country')}
        <select
          value={value.countryCode ?? ''}
          onChange={(e) => onChange({ ...value, countryCode: e.target.value || undefined })}
        >
          <option value="">{t('filter.all')}</option>
          {countries.map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** The type of a venue, and its change: choose, then confirm. */
export function BusinessTypeCell({ row }: { row: VatRow }) {
  const { t, error } = useI18n();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState('');
  const change = useMutation({
    mutationFn: (businessType: string) => venueApi.setBusinessType(row.id, businessType),
    onSuccess: () => {
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['vat'] });
      void queryClient.invalidateQueries({ queryKey: ['event-venues'] });
    },
  });
  const label = (code: string | undefined) => (code ? codeLabel(t, 'businessType', code) : '-');

  if (!open) {
    return (
      <>
        <div>{label(row.businessType)}</div>
        <button
          type="button"
          className="link"
          aria-label={`${t('venue.changeType')}: ${row.venueName ?? row.id}`}
          onClick={() => {
            change.reset();
            setChosen('');
            setOpen(true);
          }}
        >
          {t('venue.changeType')}
        </button>
      </>
    );
  }
  return (
    <div className="stack" role="group" aria-label={t('venue.changeType')}>
      <select
        aria-label={t('venue.newType')}
        value={chosen}
        disabled={change.isPending}
        onChange={(e) => setChosen(e.target.value)}
      >
        <option value="">{t('venue.newType')}</option>
        {BUSINESS_TYPES.filter((code) => code !== row.businessType).map((code) => (
          <option key={code} value={code}>
            {label(code)}
          </option>
        ))}
      </select>
      {chosen && (
        <p className="hint">
          {t('venue.changeTypeConfirm', {
            venue: row.venueName ?? row.id,
            from: label(row.businessType),
            to: label(chosen),
          })}
        </p>
      )}
      {change.isError && <Notice kind="error">{error(change.error)}</Notice>}
      <div className="actions">
        <button type="button" disabled={!chosen || change.isPending} onClick={() => change.mutate(chosen)}>
          {t('venue.changeTypeDo')}
        </button>
        <button type="button" className="secondary" disabled={change.isPending} onClick={() => setOpen(false)}>
          {t('action.cancel')}
        </button>
      </div>
    </div>
  );
}
