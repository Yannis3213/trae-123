import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import Layout from '@/components/Layout';
import Login from '@/pages/Login';
import DeclarationList from '@/pages/DeclarationList';
import DeclarationDetail from '@/pages/DeclarationDetail';
import BatchProcess from '@/pages/BatchProcess';
import AuditTrail from '@/pages/AuditTrail';
import Stats from '@/pages/Stats';
import { useAuthStore } from '@/store/authStore';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const getDefaultPath = () => {
    if (!user) return '/declarations?tab=registration';
    switch (user.role) {
      case 'customer_manager':
        return '/declarations?tab=registration';
      case 'transaction_specialist':
        return '/declarations?tab=processing';
      case 'risk_manager':
        return '/declarations?tab=review';
      default:
        return '/declarations?tab=registration';
    }
  };

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to={getDefaultPath()} replace />} />
        <Route path="declarations" element={<DeclarationList />} />
        <Route path="declarations/:id" element={<DeclarationDetail />} />
        <Route path="batch" element={<BatchProcess />} />
        <Route path="audit/:id" element={<AuditTrail />} />
        <Route path="stats" element={<Stats />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
