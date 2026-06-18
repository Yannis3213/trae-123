import { component$, Slot, useVisibleTask$ } from '@builder.io/qwik';
import { Link, useLocation } from '@builder.io/qwik-city';
import { useAuth, ROLE_LABELS } from '../stores/auth-store';

export default component$(() => {
  const auth = useAuth();
  const loc = useLocation();

  useVisibleTask$(() => {
    const saved = localStorage.getItem('auth_data');
    if (saved && !auth.token) {
      try {
        const data = JSON.parse(saved);
        auth.token = data.token;
        auth.userId = data.userId;
        auth.username = data.username;
        auth.role = data.role;
        auth.displayName = data.displayName;
        auth.loaded = true;
      } catch {
        auth.loaded = true;
      }
    } else {
      auth.loaded = true;
    }
  });

  if (!auth.token) {
    return <Slot />;
  }

  return (
    <div class="flex min-h-screen">
      <aside class="w-64 bg-[var(--color-primary)] text-white flex flex-col shrink-0">
        <div class="p-5 border-b border-white/10">
          <h1 class="text-lg font-bold leading-tight">安全整改单</h1>
          <p class="text-xs text-white/60 mt-1">建筑施工项目部管理系统</p>
        </div>
        <nav class="flex-1 p-3">
          <Link
            href="/dashboard"
            class={`flex items-center gap-3 px-4 py-3 rounded-lg mb-1 transition-colors ${
              loc.url.pathname.startsWith('/dashboard')
                ? 'bg-white/15 text-white'
                : 'text-white/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span class="text-lg">📊</span>
            <span class="text-sm">仪表盘</span>
          </Link>
          <Link
            href="/orders"
            class={`flex items-center gap-3 px-4 py-3 rounded-lg mb-1 transition-colors ${
              loc.url.pathname.startsWith('/orders')
                ? 'bg-white/15 text-white'
                : 'text-white/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span class="text-lg">📋</span>
            <span class="text-sm">安全整改单</span>
          </Link>
        </nav>
        <div class="p-4 border-t border-white/10">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-full bg-amber-600 flex items-center justify-center text-white text-sm font-bold">
              {auth.displayName?.[0] || '?'}
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm font-medium truncate">{auth.displayName}</p>
              <p class="text-xs text-white/60">{auth.role ? ROLE_LABELS[auth.role] : ''}</p>
            </div>
          </div>
          <Link
            href="/login"
            class="mt-3 block text-center text-xs text-white/50 hover:text-white/80 transition-colors"
            onClick$={() => {
              auth.token = null;
              auth.userId = null;
              auth.username = null;
              auth.role = null;
              auth.displayName = null;
              localStorage.removeItem('auth_data');
            }}
          >
            退出登录
          </Link>
        </div>
      </aside>
      <main class="flex-1 overflow-auto">
        <Slot />
      </main>
    </div>
  );
});
