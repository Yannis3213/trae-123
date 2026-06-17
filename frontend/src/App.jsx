import { BrowserRouter, Routes, Route, Navigate, NavLink } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import NotificationPanel from './components/NotificationPanel';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import AgentView from './pages/AgentView';
import SupervisorView from './pages/SupervisorView';
import ManagerView from './pages/ManagerView';
import RepairOrderDetail from './pages/RepairOrderDetail';
import CreateOrderForm from './components/CreateOrderForm';
import EditOrderForm from './components/EditOrderForm';
import CorrectOrderForm from './components/CorrectOrderForm';
import './App.css';

const ROLE_LABELS = {
  agent: '客服坐席',
  supervisor: '安检主管',
  manager: '运营负责人',
};

function ProtectedRoute({ children, roles }) {
  const { isAuthenticated, loading, user } = useAuth();
  if (loading) return <div className="loading">加载中...</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user?.role)) return <Navigate to="/" replace />;
  return children;
}

function Navbar() {
  const { isAuthenticated, user, logout } = useAuth();
  if (!isAuthenticated) return null;

  const role = user?.role;

  return (
    <nav className="navbar">
      <NavLink to="/" className="navbar-brand">
        <span className="icon">🔥</span>
        燃气报修单校验系统
      </NavLink>
      <ul className="navbar-links">
        <li>
          <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>
            首页
          </NavLink>
        </li>
        {role === 'agent' && (
          <li>
            <NavLink to="/agent" className={({ isActive }) => (isActive ? 'active' : '')}>
              我的报修单
            </NavLink>
          </li>
        )}
        {role === 'supervisor' && (
          <li>
            <NavLink to="/supervisor" className={({ isActive }) => (isActive ? 'active' : '')}>
              审核管理
            </NavLink>
          </li>
        )}
        {role === 'manager' && (
          <li>
            <NavLink to="/manager" className={({ isActive }) => (isActive ? 'active' : '')}>
              确认管理
            </NavLink>
          </li>
        )}
      </ul>
      <div className="navbar-user">
        <NotificationPanel />
        <span>{user?.username || user?.name}</span>
        <span className="role-badge">{ROLE_LABELS[role] || role}</span>
        <button onClick={logout}>退出</button>
      </div>
    </nav>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/agent"
        element={
          <ProtectedRoute roles={['agent']}>
            <AgentView />
          </ProtectedRoute>
        }
      />
      <Route
        path="/supervisor"
        element={
          <ProtectedRoute roles={['supervisor']}>
            <SupervisorView />
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager"
        element={
          <ProtectedRoute roles={['manager']}>
            <ManagerView />
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders/new"
        element={
          <ProtectedRoute roles={['agent']}>
            <CreateOrderForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders/:id/edit"
        element={
          <ProtectedRoute roles={['agent']}>
            <EditOrderForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders/:id/correct"
        element={
          <ProtectedRoute roles={['agent']}>
            <CorrectOrderForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/orders/:id"
        element={
          <ProtectedRoute>
            <RepairOrderDetail />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="app-layout">
          <Navbar />
          <main className="main-content">
            <AppRoutes />
          </main>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
