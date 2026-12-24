import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider';
import { Layout } from './components/Layout';
import { Loading } from './components/States';
import { CatalogPage } from './pages/CatalogPage';
import { DashboardPage } from './pages/Dashboard';
import { FlagQueuePage } from './pages/FlagQueue';
import { ImageQueuePage } from './pages/ImageQueue';
import { ImageReviewPage } from './pages/ImageReview';
import { LoginPage } from './pages/Login';
import { AuditPage } from './pages/AuditPage';
import { EventsPage } from './pages/EventsPage';
import { ProductDetailPage } from './pages/ProductDetail';
import { ProductEditPage } from './pages/ProductEdit';
import { ReferencesPage } from './pages/ReferencesPage';
import { StatsPage } from './pages/StatsPage';
import { VatPage } from './pages/VatPage';
import { ProductQueuePage } from './pages/ProductQueue';
import { EnvBanner } from './components/EnvBanner';

function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Layout />;
}

export function App() {
  const { status } = useAuth();
  const queryClient = useQueryClient();

  // Nothing of one session stays in memory for the next one.
  useEffect(() => {
    if (status === 'anonymous') queryClient.clear();
  }, [status, queryClient]);

  return (
    <Routes>
      <Route
        path="/login"
        element={
          <>
            <EnvBanner />
            <LoginPage />
          </>
        }
      />
      <Route element={<RequireAuth />}>
        <Route index element={<DashboardPage />} />
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="products" element={<ProductQueuePage />} />
        <Route path="products/:id" element={<ProductDetailPage />} />
        <Route path="products/:id/edit" element={<ProductEditPage />} />
        <Route path="vat" element={<VatPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="references" element={<ReferencesPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="images" element={<ImageQueuePage />} />
        <Route path="images/:id" element={<ImageReviewPage />} />
        <Route path="flags" element={<FlagQueuePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
