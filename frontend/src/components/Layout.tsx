import { component$, useSignal, useTask$ } from '@builder.io/qwik';
import { Link, useLocation, useNavigate } from '@builder.io/qwik-city';
import { getUser, clearAuth } from '@/utils/auth';
import type { UserInfo } from '@/types';
import { RoleMap } from '@/types';

interface LayoutProps {
  children: any;
}

export const Layout = component$<LayoutProps>(({ children }) => {
  const user = useSignal<UserInfo | null>(null);
  const showMenu = useSignal(false);
  const loc = useLocation();
  const nav = useNavigate();

  useTask$(() => {
    user.value = getUser();
    if (!user.value && loc.url.pathname !== '/login') {
      nav('/login');
    }
  });

  const handleLogout = () => {
    clearAuth();
    nav('/login');
  };

  const isActive = (path: string) => {
    return loc.url.pathname === path || loc.url.pathname.startsWith(path + '/');
  };

  if (!user.value && loc.url.pathname !== '/login') {
    return null;
  }

  if (loc.url.pathname === '/login') {
    return <>{children}</>;
  }

  return (
    <div class="min-h-screen bg-neutral-50">
      <header class="bg-white border-b border-neutral-200 sticky top-0 z-40">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="flex justify-between items-center h-16">
            <div class="flex items-center gap-4">
              <div class="flex items-center gap-2">
                <div class="w-8 h-8 bg-primary-500 rounded-md flex items-center justify-center">
                  <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <span class="text-lg font-semibold text-neutral-700">证券营业部开户复核单系统</span>
              </div>
              
              <nav class="hidden md:flex items-center gap-1 ml-8">
                <Link 
                  href="/" 
                  class={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    isActive('/') && !isActive('/import') && !isActive('/audit')
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
                  }`}
                >
                  开户复核单
                </Link>
                {(user.value?.role === 'advisor' || user.value?.role === 'manager') && (
                  <Link 
                    href="/import" 
                    class={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      isActive('/import')
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
                    }`}
                  >
                    批量导入
                  </Link>
                )}
                {user.value?.role === 'manager' && (
                  <Link 
                    href="/audit" 
                    class={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      isActive('/audit')
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
                    }`}
                  >
                    审计查询
                  </Link>
                )}
              </nav>
            </div>

            <div class="flex items-center gap-4">
              <div class="hidden sm:flex items-center gap-2">
                <span class="text-sm text-neutral-500">{RoleMap[user.value?.role || '']}</span>
                <span class="text-sm font-medium text-neutral-700">{user.value?.name}</span>
              </div>
              
              <div class="relative">
                <button 
                  onClick$={() => showMenu.value = !showMenu.value}
                  class="flex items-center gap-2 p-2 rounded-md hover:bg-neutral-100 transition-colors"
                >
                  <div class="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
                    <span class="text-primary-700 font-medium text-sm">
                      {user.value?.name?.charAt(0)}
                    </span>
                  </div>
                  <svg class={`w-4 h-4 text-neutral-500 transition-transform ${showMenu.value ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {showMenu.value && (
                  <div class="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg border border-neutral-200 py-1 z-50">
                    <div class="px-4 py-2 border-b border-neutral-100">
                      <p class="text-sm font-medium text-neutral-700">{user.value?.name}</p>
                      <p class="text-xs text-neutral-500">{RoleMap[user.value?.role || '']}</p>
                    </div>
                    <button 
                      onClick$={handleLogout}
                      class="w-full text-left px-4 py-2 text-sm text-neutral-700 hover:bg-neutral-50 transition-colors"
                    >
                      退出登录
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div class="md:hidden border-t border-neutral-200 bg-white">
          <div class="px-4 py-2 flex gap-2 overflow-x-auto">
            <Link 
              href="/" 
              class={`flex-shrink-0 px-3 py-2 rounded-md text-sm font-medium ${
                isActive('/') && !isActive('/import') && !isActive('/audit')
                  ? 'bg-primary-50 text-primary-700'
                  : 'text-neutral-600'
              }`}
            >
              开户复核单
            </Link>
            {(user.value?.role === 'advisor' || user.value?.role === 'manager') && (
              <Link 
                href="/import" 
                class={`flex-shrink-0 px-3 py-2 rounded-md text-sm font-medium ${
                  isActive('/import')
                    ? 'bg-primary-50 text-primary-700'
                    : 'text-neutral-600'
                }`}
              >
                批量导入
              </Link>
            )}
            {user.value?.role === 'manager' && (
              <Link 
                href="/audit" 
                class={`flex-shrink-0 px-3 py-2 rounded-md text-sm font-medium ${
                  isActive('/audit')
                    ? 'bg-primary-50 text-primary-700'
                    : 'text-neutral-600'
                }`}
              >
                审计查询
              </Link>
            )}
          </div>
        </div>
      </header>

      <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>
    </div>
  );
});
