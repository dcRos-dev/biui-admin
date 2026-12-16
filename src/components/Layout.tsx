import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import { EnvBanner } from './EnvBanner';

export function Layout() {
  const { admin, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  return (
    <div className="shell">
      <EnvBanner />
      <header className="topbar">
        <strong className="brand">{t('app.name')}</strong>
        <nav aria-label={t('nav.label')}>
          <NavLink to="/" end>
            {t('nav.summary')}
          </NavLink>
          <NavLink to="/products">{t('nav.products')}</NavLink>
          <NavLink to="/images">{t('nav.images')}</NavLink>
          <NavLink to="/flags">{t('nav.flags')}</NavLink>
          <NavLink to="/vat">{t('nav.vat')}</NavLink>
          <NavLink to="/stats">{t('nav.stats')}</NavLink>
          <NavLink to="/events">{t('nav.events')}</NavLink>
          <NavLink to="/references">{t('nav.references')}</NavLink>
          <NavLink to="/audit">{t('nav.audit')}</NavLink>
        </nav>
        <div className="who">
          <span>{admin?.displayName || admin?.email}</span>
          <select
            aria-label={t('nav.language')}
            value={lang}
            onChange={(e) => setLang(e.target.value === 'en' ? 'en' : 'it')}
          >
            <option value="it">IT</option>
            <option value="en">EN</option>
          </select>
          <button type="button" onClick={() => void logout()}>
            {t('nav.logout')}
          </button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
