import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/auth';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import OrderList from './pages/OrderList';
import OrderDetail from './pages/OrderDetail';
import BatchList from './pages/BatchList';
import BatchDetail from './pages/BatchDetail';
import WarningList from './pages/WarningList';
import ReviewList from './pages/ReviewList';
import CompensationList from './pages/CompensationList';
import ExceptionList from './pages/ExceptionList';

const PrivateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" />;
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
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="orders" element={<OrderList />} />
        <Route path="orders/:id" element={<OrderDetail />} />
        <Route path="batch" element={<BatchList />} />
        <Route path="batch/:id" element={<BatchDetail />} />
        <Route path="warnings" element={<WarningList />} />
        <Route path="reviews" element={<ReviewList />} />
        <Route path="compensations" element={<CompensationList />} />
        <Route path="exceptions" element={<ExceptionList />} />
      </Route>
    </Routes>
  );
};

export default App;
