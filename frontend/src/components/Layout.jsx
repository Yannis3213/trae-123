import { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  FileText,
  Upload,
  History,
  BookOpen,
  User,
  LogOut,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const roleLabels = {
  registrar: '客诉整改登记员',
  supervisor: '客诉整改审核主管',
  manager: '电子元器件工厂复核负责人',
  material: '物料员',
  quality: '品质工程师',
  production: '生产经理',
};

const menuItems = [
  { path: '/complaints', label: '客诉整改单', icon: FileText },
  { path: '/import', label: '批量导入', icon: Upload },
  { path: '/audit', label: '审计轨迹', icon: History },
  { path: '/ledger', label: '线下台账', icon: BookOpen },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-20'
        } bg-primary-600 text-white transition-all duration-300 flex flex-col shadow-xl`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-primary-700">
          {sidebarOpen && (
            <h1 className="text-lg font-bold truncate">客诉整改系统</h1>
          )}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 rounded-lg hover:bg-primary-700 transition-colors"
          >
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <nav className="flex-1 py-4">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/complaints'}
                className={({ isActive }) =>
                  `flex items-center px-4 py-3 mx-2 mb-1 rounded-lg transition-all duration-200 group ${
                    isActive
                      ? 'bg-white text-primary-600 font-medium shadow-md'
                      : 'text-primary-100 hover:bg-primary-700 hover:text-white'
                  }`
                }
              >
                <Icon size={20} className="flex-shrink-0" />
                {sidebarOpen && (
                  <>
                    <span className="ml-3 flex-1">{item.label}</span>
                    <ChevronRight
                      size={16}
                      className="opacity-0 group-hover:opacity-100 transition-opacity"
                    />
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {sidebarOpen && (
          <div className="p-4 border-t border-primary-700">
            <div className="text-xs text-primary-200">当前角色</div>
            <div className="text-sm font-medium text-white mt-1">
              {roleLabels[user?.role] || user?.role}
            </div>
          </div>
        )}
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 shadow-sm">
          <div className="flex items-center">
            <h2 className="text-xl font-semibold text-gray-800">
              {menuItems.find((item) =>
                item.path === '/complaints'
                  ? location.pathname === '/complaints' || location.pathname === '/'
                  : location.pathname.startsWith(item.path)
              )?.label || '客诉整改系统'}
            </h2>
          </div>

          <div className="relative">
            <button
              onClick={() => setUserMenuOpen(!userMenuOpen)}
              className="flex items-center space-x-3 px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
                <User size={16} className="text-primary-600" />
              </div>
              <div className="text-left hidden sm:block">
                <div className="text-sm font-medium text-gray-700">
                  {user?.username}
                </div>
                <div className="text-xs text-gray-500">
                  {roleLabels[user?.role] || user?.role}
                </div>
              </div>
            </button>

            {userMenuOpen && (
              <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50 animate-fadeIn">
                <div className="px-4 py-2 border-b border-gray-100">
                  <div className="text-sm font-medium text-gray-700">
                    {user?.username}
                  </div>
                  <div className="text-xs text-gray-500">
                    {roleLabels[user?.role] || user?.role}
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center transition-colors"
                >
                  <LogOut size={16} className="mr-2" />
                  退出登录
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-6 overflow-auto">
          <Outlet />
        </main>
      </div>

      {userMenuOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setUserMenuOpen(false)}
        />
      )}
    </div>
  );
}
