import { type Component, type ParentComponent, createSignal, Show } from 'solid-js';
import { useNavigate, useLocation, A } from '@solidjs/router';
import { useAuth } from '../contexts/AuthContext';
import { RoleLabels } from '../types/auth';

interface MenuItem {
  key: string;
  label: string;
  path: string;
  icon: string;
}

const menuItems: MenuItem[] = [
  {
    key: 'register',
    label: '库存调整单登记',
    path: '/orders',
    icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  },
  {
    key: 'review',
    label: '过程核验',
    path: '/orders/review',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  },
  {
    key: 'archive',
    label: '复核归档',
    path: '/orders/archive',
    icon: 'M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4',
  },
  {
    key: 'batch',
    label: '批量导入',
    path: '/batch-import',
    icon: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12',
  },
  {
    key: 'audit',
    label: '审计轨迹',
    path: '/audit-trail',
    icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  },
];

const Layout: ParentComponent = (props) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [showUserMenu, setShowUserMenu] = createSignal(false);

  const currentPath = location.pathname;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div class="min-h-screen bg-gray-50">
      <div class="flex h-screen">
        <aside class="w-64 bg-white border-r border-gray-200 flex flex-col">
          <div class="h-16 flex items-center px-6 border-b border-gray-200">
            <div class="flex items-center">
              <div class="h-10 w-10 bg-blue-600 rounded-lg flex items-center justify-center">
                <svg class="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              </div>
              <span class="ml-3 text-lg font-semibold text-gray-900">库存调整系统</span>
            </div>
          </div>

          <nav class="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {menuItems.map((item) => {
              const isActive = currentPath.startsWith(item.path);
              return (
                <A
                  href={item.path}
                  class={`flex items-center px-3 py-2.5 text-sm font-medium rounded-lg transition-colors
                    ${isActive
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    }
                  `}
                >
                  <svg class="h-5 w-5 mr-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d={item.icon} />
                  </svg>
                  {item.label}
                </A>
              );
            })}
          </nav>

          <div class="p-4 border-t border-gray-200">
            <div class="text-xs text-gray-500 mb-2">当前角色</div>
            <div class="text-sm font-medium text-gray-900">
              {user() ? RoleLabels[user()!.role] : '-'}
            </div>
            <Show when={user()?.department}>
              <div class="text-xs text-gray-500 mt-1">{user()!.department}</div>
            </Show>
          </div>
        </aside>

        <div class="flex-1 flex flex-col overflow-hidden">
          <header class="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6">
            <div class="flex items-center">
              <h2 class="text-lg font-semibold text-gray-900">
                {menuItems.find(item => currentPath.startsWith(item.path))?.label || '工作台'}
              </h2>
            </div>

            <div class="flex items-center space-x-4">
              <div class="relative">
                <button
                  onClick={() => setShowUserMenu(!showUserMenu())}
                  class="flex items-center space-x-2 p-2 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  <div class="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center">
                    <span class="text-blue-600 text-sm font-medium">
                      {user()?.name?.charAt(0) || user()?.username?.charAt(0) || 'U'}
                    </span>
                  </div>
                  <span class="text-sm font-medium text-gray-700">
                    {user()?.name || user()?.username}
                  </span>
                  <svg class="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {showUserMenu() && (
                  <>
                    <div class="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)}></div>
                    <div class="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
                      <div class="px-4 py-2 border-b border-gray-100">
                        <p class="text-sm font-medium text-gray-900">{user()?.name || user()?.username}</p>
                        <p class="text-xs text-gray-500">{user() ? RoleLabels[user()!.role] : ''}</p>
                        <Show when={user()?.department}>
                          <p class="text-xs text-gray-500 mt-0.5">{user()!.department}</p>
                        </Show>
                      </div>
                      <button
                        onClick={handleLogout}
                        class="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      >
                        退出登录
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </header>

          <main class="flex-1 overflow-y-auto p-6">
            {props.children}
          </main>
        </div>
      </div>
    </div>
  );
};

export default Layout;
