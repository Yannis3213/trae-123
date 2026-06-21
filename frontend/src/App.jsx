import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import ServiceOrderList from './pages/ServiceOrderList';
import ServiceOrderDetail from './pages/ServiceOrderDetail';
import CreateOrder from './pages/CreateOrder';
import StudentList from './pages/StudentList';
import HistoryTrace from './pages/HistoryTrace';

function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div>加载中...</div>;
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/service-orders" element={<ServiceOrderList />} />
        <Route path="/service-orders/:id" element={<ServiceOrderDetail />} />
        <Route path="/create-order" element={<CreateOrder />} />
        <Route path="/students" element={<StudentList />} />
        <Route path="/history-trace" element={<HistoryTrace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Layout>
  );
}

export default App;
