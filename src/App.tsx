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

  useEffect(() => {
    checkAuth();
  }, []);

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
        <Route index element={<Navigate to="/declarations" replace />} />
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
