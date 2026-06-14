import { Routes, Route, Navigate, Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { FileText, AlertTriangle, LogOut } from 'lucide-react';
import useStore from './store/useStore';
import LoginPage from './pages/LoginPage';
import RecordsPage from './pages/RecordsPage';
import RecordDetailPage from './pages/RecordDetailPage';
import AuditTrailPage from './pages/AuditTrailPage';
import WarningPage from './pages/WarningPage';
import { ROLE_MAP } from '../shared/types';

const ROLES = [
  { username: 'clerk01', label: '采购员' },
  { username: 'supervisor01', label: '门店主管' },
  { username: 'reviewer01', label: '区域督导' },
];

function Layout() {
  const { user, clearUser } = useStore();
  const location = useLocation();
  const navigate = useNavigate();

  if (!user) {
    return <Navigate to="/" replace />;
  }

  const navItems = [
    { path: '/records', label: '损耗记录列表', icon: FileText },
    { path: '/warning', label: '到期预警', icon: AlertTriangle },
  ];

  const isActive = (path: string) => location.pathname.startsWith(path);

  const handleRoleSwitch = () => {
    clearUser();
    navigate('/');
  };

  return (
    <div className="flex h-screen bg-gray-50">
      <aside className="w-60 bg-white border-r border-gray-200 flex flex-col shadow-sm">
        <div className="p-5 border-b border-gray-100">
          <h1 className="text-sm font-bold text-primary-700 leading-tight">
            生鲜超市-月底集中处理
            <br />
            损耗记录系统
          </h1>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={`sidebar-item ${isActive(item.path) ? 'active' : ''}`}
            >
              <item.icon size={20} />
              <span className="text-sm font-medium">{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="p-3 border-t border-gray-100">
          <button
            onClick={() => {
              clearUser();
              navigate('/');
            }}
            className="sidebar-item w-full text-red-500 hover:bg-red-50 hover:text-red-600"
          >
            <LogOut size={18} />
            <span className="text-sm">退出登录</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-6 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500">当前角色：</span>
            <span className="text-sm font-semibold text-primary-700">
              {ROLE_MAP[user.username] || user.displayName}
            </span>
            <span className="text-xs text-gray-400">({user.displayName})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">切换角色：</span>
            {ROLES.filter((r) => r.username !== user.username).map((r) => (
              <button
                key={r.username}
                onClick={() => handleRoleSwitch()}
                className="px-3 py-1 text-xs rounded-md border border-gray-300 text-gray-600 hover:border-primary-500 hover:text-primary-600 transition-colors"
              >
                {r.label}
              </button>
            ))}
          </div>
        </header>

        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const user = useStore((s) => s.user);

  return (
    <Routes>
      <Route path="/" element={user ? <Navigate to="/records" replace /> : <LoginPage />} />
      <Route element={user ? <Layout /> : <Navigate to="/" replace />}>
        <Route path="/records" element={<RecordsPage />} />
        <Route path="/records/:id" element={<RecordDetailPage />} />
        <Route path="/audit/:id" element={<AuditTrailPage />} />
        <Route path="/warning" element={<WarningPage />} />
      </Route>
    </Routes>
  );
}
