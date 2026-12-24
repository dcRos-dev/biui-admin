import { useQuery } from '@tanstack/react-query';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { queueApi } from '../api/endpoints';
import type { SummaryCounts } from '../api/types';
import { useAuth } from '../auth/AuthProvider';
import { useI18n, type Key } from '../i18n';
import { cameFromCatalog } from '../lib/catalog';
import { EnvBanner } from './EnvBanner';
import { Icon, type IconName } from './Icon';
import { Logo } from './Logo';

interface Item {
  to: string;
  label: Key;
  icon: IconName;
  count?: (summary: SummaryCounts) => number;
}

const GROUPS: Array<{ title: Key; items: Item[] }> = [
  {
    title: 'nav.group.todo',
    items: [
      { to: '/', label: 'nav.summary', icon: 'home' },
      { to: '/products', label: 'nav.products', icon: 'bottle', count: (s) => s.productReview.total },
      { to: '/images', label: 'nav.images', icon: 'photo', count: (s) => s.productImage.total },
      { to: '/flags', label: 'nav.flags', icon: 'flag', count: (s) => s.contentFlag.total },
    ],
  },
  {
    title: 'nav.group.manage',
    items: [
      { to: '/catalog', label: 'nav.catalog', icon: 'grid' },
      { to: '/vat', label: 'nav.vat', icon: 'vat' },
      { to: '/events', label: 'nav.events', icon: 'calendar' },
      { to: '/references', label: 'nav.references', icon: 'list' },
    ],
  },
  {
    title: 'nav.group.control',
    items: [
      { to: '/stats', label: 'nav.stats', icon: 'chart' },
      { to: '/audit', label: 'nav.audit', icon: 'clock' },
    ],
  },
];

export function Layout() {
  const { admin, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  // Same query as the summary page: one request for both.
  const summary = useQuery({
    queryKey: ['summary'],
    queryFn: queueApi.summary,
    refetchInterval: 60_000,
  });
  // A product opened from the catalog belongs to it, not to the work to do.
  const inCatalog = cameFromCatalog(useLocation().state) !== null;
  const name = admin?.displayName || admin?.email || '';
  return (
    <>
      <EnvBanner />
      <div className="frame-shell">
        <aside className="sidebar">
          <div className="brand">
            <Logo />
            <span className="badge">Admin</span>
          </div>
          <nav aria-label={t('nav.label')}>
            {GROUPS.map((group) => (
              <div className="nav-group" key={group.title}>
                <div className="nav-title">{t(group.title)}</div>
                {group.items.map(({ to, label, icon, count }) => {
                  const waiting = count && summary.data ? count(summary.data) : 0;
                  return (
                    <NavLink
                      key={to}
                      to={to}
                      end={to === '/'}
                      className={({ isActive }) =>
                        (to === '/products' ? isActive && !inCatalog : isActive || (to === '/catalog' && inCatalog))
                          ? 'active'
                          : ''
                      }
                    >
                      <Icon name={icon} />
                      <span>{t(label)}</span>
                      {waiting > 0 && <span className="count">{waiting > 999 ? '999+' : waiting}</span>}
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="who">
            <span className="avatar" aria-hidden="true">
              {name.charAt(0).toUpperCase()}
            </span>
            <strong title={name}>{name}</strong>
            <select
              aria-label={t('nav.language')}
              value={lang}
              onChange={(e) => setLang(e.target.value === 'en' ? 'en' : 'it')}
            >
              <option value="it">IT</option>
              <option value="en">EN</option>
            </select>
            <button type="button" className="link" onClick={() => void logout()}>
              {t('nav.logout')}
            </button>
          </div>
        </aside>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </>
  );
}
