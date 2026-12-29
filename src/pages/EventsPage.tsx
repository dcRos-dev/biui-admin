import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { eventApi, itemsOf, VENUE_LIST_LIMIT, vatApi, type VenueEvent, type VenueHit } from '../api/admin';
import { Notice } from '../components/Notice';
import { PageHead } from '../components/PageHead';
import { Empty, ErrorState, Loading } from '../components/States';
import { VenueKindFilters, type VenueKind } from '../components/VenueKind';
import { codeLabel, useI18n } from '../i18n';
import { countryName } from '../lib/countries';

const MIN_REASON = 3;

export function EventsPage() {
  const { t, error, lang } = useI18n();
  const queryClient = useQueryClient();
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<VenueKind>({});
  const [venue, setVenue] = useState<VenueHit | null>(null);
  const [target, setTarget] = useState<VenueEvent | null>(null);
  const [reason, setReason] = useState('');

  // There is no venue search for the ADMIN: the list of the VAT checks has every
  // venue with its name (up to 200), and the page filters it.
  const all = useQuery({
    queryKey: ['event-venues', kind],
    queryFn: () => vatApi.list({ status: 'ALL', ...kind }),
    staleTime: 5 * 60 * 1000,
  });
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const venues: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown; data: VenueHit[] } = {
    isPending: all.isPending,
    isError: all.isError,
    error: all.error,
    refetch: all.refetch,
    data: UUID.test(search)
      ? [{ id: search, venueName: search }]
      : (all.data ?? [])
          .filter((row) => (row.venueName ?? '').toLowerCase().includes(search.toLowerCase()))
          .slice(0, 30)
          .map((row) => ({
            id: row.id,
            venueName: row.venueName,
            businessType: row.businessType,
            countryCode: row.countryCode,
          })),
  };
  const events = useQuery({
    queryKey: ['venue-events', venue?.id],
    queryFn: () => eventApi.forVenue(venue?.id ?? ''),
    enabled: venue !== null,
  });
  const remove = useMutation({
    mutationFn: (input: { id: string; reason: string }) => eventApi.remove(input.id, input.reason),
    onSuccess: () => {
      setTarget(null);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['venue-events'] });
    },
  });

  return (
    <>
      <PageHead title={t('events.title')} hint={t('events.hint')} />
      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault();
          setVenue(null);
          setSearch(term.trim());
        }}
      >
        <label>
          {t('events.venue')}
          <input value={term} minLength={2} onChange={(e) => setTerm(e.target.value)} />
        </label>
        <VenueKindFilters value={kind} onChange={setKind} />
        <button type="submit" disabled={term.trim().length < 2}>
          {t('action.search')}
        </button>
      </form>

      {search.length >= 2 && (all.data?.length ?? 0) >= VENUE_LIST_LIMIT && (
        <Notice kind="info">{t('events.limit')}</Notice>
      )}
      {search.length >= 2 &&
        (venues.isPending ? (
          <Loading />
        ) : venues.isError ? (
          <ErrorState error={venues.error} onRetry={() => void venues.refetch()} />
        ) : venues.data.length === 0 ? (
          <Empty>{t('state.empty')}</Empty>
        ) : (
          <ul className="list">
            {venues.data.map((hit) => (
              <li key={hit.id}>
                <button type="button" className="chip" onClick={() => setVenue(hit)} aria-pressed={venue?.id === hit.id}>
                  {hit.venueName ?? hit.id}
                  {hit.businessType ? ` · ${codeLabel(t, 'businessType', hit.businessType)}` : ''}
                  {hit.countryCode ? ` · ${countryName(hit.countryCode, lang)}` : ''}
                </button>
              </li>
            ))}
          </ul>
        ))}

      {venue && (
        <section className="card">
          <h2>{venue.venueName ?? venue.id}</h2>
          {events.isPending ? (
            <Loading />
          ) : events.isError ? (
            <ErrorState error={events.error} onRetry={() => void events.refetch()} />
          ) : itemsOf(events.data).length === 0 ? (
            <Empty>{t('events.none')}</Empty>
          ) : (
            <ul className="list">
              {itemsOf(events.data).map((item) => {
                const image = typeof item.imageUrl === 'string' ? item.imageUrl : null;
                return (
                  <li key={item.id}>
                    <div className="actions">
                      {image && <img className="thumb" src={image} alt="" loading="lazy" />}
                      <strong>{item.title}</strong>
                      {typeof item.startsAt === 'string' && <span className="muted">{item.startsAt}</span>}
                      <button type="button" className="secondary" onClick={() => setTarget(item)}>
                        {t('events.remove')}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {target && (
        <section className="card" role="dialog" aria-label={t('events.remove')}>
          <h2>{t('events.confirmTitle', { title: target.title })}</h2>
          <p className="hint">{t('events.confirmHint')}</p>
          <label className="edit-row">
            <span>{t('events.reason')}</span>
            <textarea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {remove.isError && <Notice kind="error">{error(remove.error)}</Notice>}
          <div className="actions">
            <button
              type="button"
              disabled={reason.trim().length < MIN_REASON || remove.isPending}
              onClick={() => remove.mutate({ id: target.id, reason: reason.trim() })}
            >
              {t('events.confirm')}
            </button>
            <button type="button" className="secondary" onClick={() => setTarget(null)}>
              {t('action.cancel')}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
