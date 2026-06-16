import { render } from 'solid-js/web';
import { Router, Routes, Route, Navigate } from '@solidjs/router';
import './styles/global.css';
import AppLayout from './components/AppLayout.jsx';
import Login from './pages/Login.jsx';
import Workbench from './pages/Workbench.jsx';
import OrderList from './pages/OrderList.jsx';
import OrderDetail from './pages/OrderDetail.jsx';
import ImportPage from './pages/ImportPage.jsx';
import Notifications from './pages/Notifications.jsx';
import Statistics from './pages/Statistics.jsx';
import ExportPage from './pages/ExportPage.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';

function AppRoutes() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<Navigate href="/workbench" />} />
        <Route path="/workbench" element={<ProtectedRoute><AppLayout><Workbench /></AppLayout></ProtectedRoute>} />
        <Route path="/orders" element={<ProtectedRoute><AppLayout><OrderList /></AppLayout></ProtectedRoute>} />
        <Route path="/orders/:id" element={<ProtectedRoute><AppLayout><OrderDetail /></AppLayout></ProtectedRoute>} />
        <Route path="/import" element={<ProtectedRoute><AppLayout><ImportPage /></AppLayout></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><AppLayout><Notifications /></AppLayout></ProtectedRoute>} />
        <Route path="/statistics" element={<ProtectedRoute><AppLayout><Statistics /></AppLayout></ProtectedRoute>} />
        <Route path="/export" element={<ProtectedRoute><AppLayout><ExportPage /></AppLayout></ProtectedRoute>} />
        <Route path="*" element={<Navigate href="/workbench" />} />
      </Routes>
    </Router>
  );
}

render(() => <AppRoutes />, document.getElementById('root'));
