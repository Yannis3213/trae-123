import { useState } from 'react';
import { Link, useNavigate, useLocation } from '@remix-run/react';
import { useAuth } from '~/context/auth';
import { ROLE_NAMES, NODE_NAMES } from '~/types';

const DEMO_USERS = [
  { username: 'inspector1', name: '张三', role: '站点巡检员' },
  { username: 'inspector2', name: '李四', role: '站点巡检员' },
  { username: 'engineer1', name: '王五', role: '运维工程师' },
  { username: 'engineer2', name: '赵六', role: '运维工程师' },
  { username: 'manager1', name: '钱七', role: '区域负责人' },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const { currentUser, roleName, logout, switchUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showRoleSwitch, setShowRoleSwitch] = useState(false);
  const [switchError, setSwitchError] = useState('');

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const handleSwitchRole = async (username: string) => {
    setSwitchError('');
    try {
      await switchUser(username);
      setShowRoleSwitch(false);
      navigate('/analyses');
    } catch (err: any) {
      setSwitchError(err.message || '切换失败');
    }
  };

  const navItems = [
    { path: '/analyses', label: '发电分析单列表', icon: 'list' },
  ];

  if (currentUser?.role === 'inspector') {
    navItems.push({ path: '/analyses/new', label: '新建发电分析单', icon: 'plus' });
  }

  if (currentUser?.role === 'engineer') {
    navItems.unshift({ path: '/analyses/verification', label: '过程核验', icon: 'check' });
  }

  if (currentUser?.role === 'manager') {
    navItems.unshift({ path: '/analyses/review', label: '复核归档', icon: 'file-check' });
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-8">
              <Link to="/analyses" className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-green-600 rounded-lg flex items-center justify-center">
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <div>
                  <h1 className="text-lg font-bold text-gray-900">光伏运维发电分析单系统</h1>
                  <p className="text-xs text-gray-500">月底集中处理 · 异常拦截</p>
                </div>
              </Link>
              <nav className="hidden md:flex space-x-1">
                {navItems.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      location.pathname.startsWith(item.path)
                        ? 'bg-green-100 text-green-700'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>

            <div className="flex items-center space-x-4">
              <div className="text-right">
                <div className="text-sm font-medium text-gray-900">{currentUser?.name}</div>
                <div className="text-xs text-gray-500">{roleName}</div>
              </div>
              <div className="relative">
                <button
                  onClick={() => setShowRoleSwitch(!showRoleSwitch)}
                  className="btn btn-secondary text-sm py-1.5"
                >
                  切换角色
                </button>
                {showRoleSwitch && (
                  <div className="absolute right-0 mt-2 w-72 bg-white rounded-lg shadow-xl border border-gray-200 z-50">
                    <div className="p-4 border-b border-gray-200">
                      <h3 className="font-medium text-gray-900">切换登录身份</h3>
                      <p className="text-xs text-gray-500">演示模式，可快速切换不同角色体验流程</p>
                    </div>
                    {switchError && (
                      <div className="mx-4 mt-2 p-2 bg-red-50 text-red-700 text-sm rounded">
                        {switchError}
                      </div>
                    )}
                    <div className="py-2 max-h-80 overflow-y-auto">
                      {DEMO_USERS.map((user) => (
                        <button
                          key={user.username}
                          onClick={() => handleSwitchRole(user.username)}
                          disabled={user.username === currentUser?.username}
                          className="w-full px-4 py-3 text-left hover:bg-gray-50 flex items-center justify-between disabled:opacity-50"
                        >
                          <div>
                            <div className="font-medium text-gray-900">{user.name}</div>
                            <div className="text-sm text-gray-500">{user.role}</div>
                          </div>
                          {user.username === currentUser?.username && (
                            <span className="text-xs text-green-600 font-medium">当前</span>
                          )}
                        </button>
                      ))}
                    </div>
                    <div className="p-4 border-t border-gray-200">
                      <button
                        onClick={handleLogout}
                        className="w-full btn btn-danger text-sm py-2"
                      >
                        退出登录
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </div>
      </main>

      <footer className="bg-white border-t border-gray-200 py-4">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center text-sm text-gray-500">
            <div>
              <span className="font-medium text-gray-700">业务模块：</span>
              <span className="ml-2">{NODE_NAMES.registration}</span>
              <span className="mx-2">·</span>
              <span>{NODE_NAMES.verification}</span>
              <span className="mx-2">·</span>
              <span>{NODE_NAMES.review}</span>
            </div>
            <div>
              前端端口: 3010 · 后端端口: 8010
            </div>
          </div>
        </div>
      </footer>

      {showRoleSwitch && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowRoleSwitch(false)}
        />
      )}
    </div>
  );
}
