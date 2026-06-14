import { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  ClipboardList, 
  FilePlus, 
  Upload, 
  LogOut, 
  User,
  Menu,
  X
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { ROLE_LABELS } from '../types';
import type { UserRole } from '../types';

interface LayoutProps {
  children: React.ReactNode;
  activePage: string;
}

const menuItems = [
  { id: 'dashboard', label: '统计概览', icon: LayoutDashboard, path: '/' },
  { id: 'orders', label: '菜品上新单', icon: ClipboardList, path: '/orders' },
  { id: 'new-order', label: '新建单据', icon: FilePlus, path: '/orders/new' },
  { id: 'import', label: '批量导入', icon: Upload, path: '/import' },
];

export default function Layout({ children, activePage }: LayoutProps) {
  const { user, logout } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('auth_token');
    if (!token && !user) {
      window.location.href = '/login';
    }
  }, [user]);

  const handleLogout = () => {
    logout();
    window.location.href = '/login';
  };

  if (!user) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-100">加载中...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <aside 
        className={`fixed left-0 top-0 h-full bg-[#1e3a5f] text-white transition-all duration-300 z-50 ${
          sidebarOpen ? 'w-64' : 'w-20'
        }`}
      >
        <div className="p-4 border-b border-blue-800 flex items-center justify-between">
          {sidebarOpen && (
            <h1 className="text-lg font-bold text-white">菜品上新校验系统</h1>
          )}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 hover:bg-blue-800 rounded-lg transition-colors"
          >
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <nav className="p-4 space-y-2">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <a
                key={item.id}
                href={item.path}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-all ${
                  isActive 
                    ? 'bg-blue-600 text-white' 
                    : 'text-blue-200 hover:bg-blue-800 hover:text-white'
                }`}
              >
                <Icon size={20} />
                {sidebarOpen && <span>{item.label}</span>}
              </a>
            );
          })}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-blue-800">
          <div className={`flex items-center gap-3 mb-3 ${!sidebarOpen && 'justify-center'}`}>
            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center">
              <User size={20} />
            </div>
            {sidebarOpen && (
              <div>
                <div className="font-medium">{user.name}</div>
                <div className="text-xs text-blue-300">{ROLE_LABELS[user.role as UserRole]}</div>
              </div>
            )}
          </div>
          <button
            onClick={handleLogout}
            className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg text-blue-200 hover:bg-red-600 hover:text-white transition-colors ${
              !sidebarOpen && 'justify-center'
            }`}
          >
            <LogOut size={20} />
            {sidebarOpen && <span>退出登录</span>}
          </button>
        </div>
      </aside>

      <main className={`flex-1 transition-all duration-300 ${sidebarOpen ? 'ml-64' : 'ml-20'}`}>
        <header className="bg-white shadow-sm px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-800">
              {menuItems.find(m => m.id === activePage)?.label || '系统'}
            </h2>
            <p className="text-sm text-gray-500">
              {user.name} · {ROLE_LABELS[user.role as UserRole]}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <select 
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              defaultValue={user.role}
              onChange={(e) => {
                const role = e.target.value;
                const accounts: Record<string, { username: string; password: string }> = {
                  STORE_MANAGER: { username: 'manager01', password: '123456' },
                  QC_SPECIALIST: { username: 'qc01', password: '123456' },
                  OPERATIONS_MANAGER: { username: 'ops01', password: '123456' },
                };
                const account = accounts[role];
                if (account) {
                  useAuthStore.getState().login(account.username, account.password)
                    .then(() => window.location.reload());
                }
              }}
            >
              <option value="STORE_MANAGER">门店店长</option>
              <option value="QC_SPECIALIST">品控专员</option>
              <option value="OPERATIONS_MANAGER">营运经理</option>
            </select>
          </div>
        </header>

        <div className="p-6">
          {children}
        </div>
      </main>
    </div>
  );
}
