import { h } from 'preact';
import { useAuth, logout } from '../hooks/useAuth';
import { ROLE_LABELS } from '@shared/types';

const NAV_ITEMS = [
  { href: '/', label: '校准单列表', icon: '📋' },
  { href: '/queue', label: '月底队列', icon: '📊' },
  { href: '/stats', label: '统计导出', icon: '📈' },
];

export function Layout({ children }: { children: preact.ComponentChildren }) {
  const { currentUser, role } = useAuth();
  const currentPath = location.pathname;

  function handleNavClick(e: Event, href: string) {
    e.preventDefault();
    location.href = href;
  }

  return (
    <div class="flex h-screen overflow-hidden bg-slate-50">
      <aside class="w-60 flex-shrink-0 bg-primary-800 text-white flex flex-col">
        <div class="px-5 py-4 border-b border-primary-700">
          <h1 class="text-sm font-bold leading-tight">食品检测机构</h1>
          <p class="text-xs text-primary-200 mt-1">设备校准单管理系统</p>
        </div>
        <nav class="flex-1 py-4">
          {NAV_ITEMS.map((item) => {
            const isActive = item.href === '/'
              ? currentPath === '/' || currentPath.startsWith('/calibration')
              : currentPath.startsWith(item.href);
            return (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href)}
                class={`flex items-center gap-3 px-5 py-3 text-sm transition-colors ${
                  isActive
                    ? 'bg-primary-900 text-white font-medium'
                    : 'text-primary-100 hover:bg-primary-700'
                }`}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>
        <div class="px-5 py-3 border-t border-primary-700 text-xs text-primary-300">
          v1.0.0
        </div>
      </aside>

      <div class="flex-1 flex flex-col overflow-hidden">
        <header class="h-14 flex-shrink-0 bg-white border-b border-slate-200 flex items-center justify-between px-6">
          <div class="text-sm text-slate-500">
            {currentUser?.name && (
              <>
                <span class="font-medium text-slate-700">{currentUser.name}</span>
                <span class="mx-2">·</span>
                <span>{role ? ROLE_LABELS[role] : ''}</span>
              </>
            )}
          </div>
          <button
            onClick={() => { logout(); location.href = '/login'; }}
            class="text-sm text-slate-500 hover:text-red-600 transition-colors"
          >
            退出登录
          </button>
        </header>

        <main class="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
