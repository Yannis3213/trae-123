import type { Component } from 'solid-js';
import { A, useNavigate, useLocation } from '@solidjs/router';
import { getCurrentUser, logout, getRoleName } from '@/lib/auth';
import { QueueView } from './QueueView';

export const Layout: Component<{ children: any }> = (props) => {
  const navigate = useNavigate();
  const location = useLocation();
  const user = getCurrentUser();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isActive = (path: string) => location.pathname.startsWith(path);

  return (
    <div class="min-h-screen flex">
      <aside class="w-64 bg-white border-r flex flex-col">
        <div class="h-16 flex items-center px-4 border-b">
          <h1 class="text-lg font-bold text-primary-600">医疗事件单系统</h1>
        </div>

        <nav class="flex-1 p-4 space-y-1">
          <A
            href="/events"
            class={`flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors ${
              isActive('/events') ? 'bg-primary-50 text-primary-700' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <span>📋</span>
            <span>事件单管理</span>
          </A>
          <A
            href="/import"
            class={`flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors ${
              isActive('/import') ? 'bg-primary-50 text-primary-700' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <span>📥</span>
            <span>批量导入</span>
          </A>
        </nav>

        <div class="p-4 border-t">
          <QueueView />
        </div>
      </aside>

      <div class="flex-1 flex flex-col">
        <header class="h-16 bg-white border-b flex items-center justify-between px-6">
          <div>
            <h2 class="text-lg font-semibold text-gray-800">
              三甲医院医务部-批量导入后校验医疗事件单系统
            </h2>
          </div>
          <div class="flex items-center gap-4">
            <div class="text-right">
              <div class="text-sm font-medium text-gray-900">{user?.name}</div>
              <div class="text-xs text-gray-500">{getRoleName(user?.role || 'dept_secretary')}</div>
            </div>
            <button
              onClick={handleLogout}
              class="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
            >
              退出登录
            </button>
          </div>
        </header>

        <main class="flex-1 p-6 overflow-auto bg-gray-50">{props.children}</main>
      </div>
    </div>
  );
};
