import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/auth';
import Login from './pages/Login';
import Layout from './components/Layout';
import InvitationList from './pages/InvitationList';
import InvitationDetail from './pages/InvitationDetail';
import ImportPage from './pages/ImportPage';

const PrivateRoute: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const token = useAuthStore((s) => s.token);
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

const App: React.FC = () => {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <PrivateRoute>
            <Layout />
          </PrivateRoute>
        }
      >
        <Route index element={<Navigate to="/invitations" replace />} />
        <Route path="invitations" element={<InvitationList />} />
        <Route path="invitations/:id" element={<InvitationDetail />} />
        <Route path="import" element={<ImportPage />} />
        <Route path="*" element={<Navigate to="/invitations" replace />} />
      </Route>
    </Routes>
  );
};

export default App;
