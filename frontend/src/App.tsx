import { type Component, createEffect } from 'solid-js';
import { Routes, Route, useNavigate, useLocation, Navigate } from '@solidjs/router';
import { useAuth } from './contexts/AuthContext';
import Login from './pages/Login';
import Layout from './pages/Layout';
import OrderList from './pages/OrderList';
import OrderDetail from './pages/OrderDetail';
import OrderForm from './pages/OrderForm';
import BatchImport from './pages/BatchImport';
import BatchResult from './pages/BatchResult';
import AuditTrail from './pages/AuditTrail';

const ProtectedRoute: Component<{ children: any }> = (props) => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated()) {
    return <Navigate href="/login" state={{ from: location.pathname }} />;
  }

  return props.children;
};

const AppContent: Component = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  createEffect(() => {
    if (!isAuthenticated() && location.pathname !== '/login') {
      navigate('/login');
    }
  });

  return (
    <Routes>
      <Route path="/login" component={Login} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout>
              <Navigate href="/orders" />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders"
        element={
          <ProtectedRoute>
            <Layout>
              <OrderList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders/review"
        element={
          <ProtectedRoute>
            <Layout>
              <OrderList filterStatus="submitted" />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders/archive"
        element={
          <ProtectedRoute>
            <Layout>
              <OrderList filterStatus="rechecking" />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders/new"
        element={
          <ProtectedRoute>
            <Layout>
              <OrderForm />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders/:id"
        element={
          <ProtectedRoute>
            <Layout>
              <OrderDetail />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders/:id/edit"
        element={
          <ProtectedRoute>
            <Layout>
              <OrderForm />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders/:id/audit"
        element={
          <ProtectedRoute>
            <Layout>
              <AuditTrail />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/batch-import"
        element={
          <ProtectedRoute>
            <Layout>
              <BatchImport />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/batch-result/:batchId"
        element={
          <ProtectedRoute>
            <Layout>
              <BatchResult />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/audit-trail"
        element={
          <ProtectedRoute>
            <Layout>
              <AuditTrail />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate href="/orders" />} />
    </Routes>
  );
};

const App: Component = () => {
  return <AppContent />;
};

export default App;
