<script lang="ts">
  import '../app.css';
  import { FileText, Upload, ScrollText } from 'lucide-svelte';
  import { page } from '$app/stores';
  import RoleSwitcher from '$lib/components/RoleSwitcher.svelte';

  let { children } = $props();

  const navItems = [
    { href: '/', label: '进度报告', icon: FileText },
    { href: '/batch', label: '批量导入', icon: Upload },
    { href: '/audit', label: '审计轨迹', icon: ScrollText },
  ];

  const pathname = $derived($page.url.pathname as string);

  function pageTitle(): string {
    if (pathname === '/') return '进度报告';
    if (pathname === '/batch') return '批量导入';
    if (pathname === '/audit') return '审计轨迹';
    if (pathname.startsWith('/reports/new')) return '新建报告';
    if (pathname.startsWith('/reports/')) return '报告详情';
    return '进度报告系统';
  }
</script>

<div class="flex h-screen overflow-hidden">
  <aside class="w-60 bg-slate-800 flex flex-col shrink-0">
    <div class="px-6 py-5 border-b border-slate-700">
      <div class="text-white font-bold text-lg tracking-wide">工程监理公司</div>
      <div class="text-slate-400 text-sm mt-1">进度报告系统</div>
    </div>
    <nav class="flex-1 py-4">
      {#each navItems as item}
        <a
          href={item.href}
          class="flex items-center gap-3 px-6 py-3 text-sm font-medium transition-colors {pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href)) ? 'bg-slate-700 text-amber-400' : 'text-slate-300 hover:bg-slate-700/50 hover:text-white'}"
        >
          <item.icon size={18} />
          <span>{item.label}</span>
        </a>
      {/each}
    </nav>
    <div class="px-6 py-4 border-t border-slate-700">
      <div class="text-xs text-slate-500">v1.0.0</div>
    </div>
  </aside>

  <div class="flex-1 flex flex-col min-w-0">
    <header class="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0">
      <h1 class="text-base font-semibold text-slate-800">
        {pageTitle()}
      </h1>
      <RoleSwitcher />
    </header>

    <main class="flex-1 overflow-auto bg-slate-50 p-6">
      {@render children()}
    </main>
  </div>
</div>
