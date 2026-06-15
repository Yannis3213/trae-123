<script>
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { onMount, afterUpdate } from 'svelte';
  import { getCurrentUser, clearCurrentUser, roleLabels } from '$lib/api';

  let user = null;
  let mounted = false;

  function checkAuth() {
    if (!mounted) return;
    user = getCurrentUser();
    const path = $page.url.pathname;
    
    if (!user && path !== '/') {
      goto('/');
    }
  }

  function logout() {
    clearCurrentUser();
    user = null;
    goto('/');
  }

  onMount(() => {
    mounted = true;
    checkAuth();
  });

  $: if (mounted && $page.url) {
    checkAuth();
  }

  export function refreshUser() {
    user = getCurrentUser();
  }
</script>

<svelte:head>
  <title>软件外包项目组-月底集中处理缺陷处理单</title>
</svelte:head>

{#if user}
  <div class="app-layout">
    <header class="app-header">
      <div class="header-content">
        <h1 class="app-title">软件外包项目组-月底集中处理缺陷处理单</h1>
        <div class="user-info">
          <span class="user-name">{user.real_name}</span>
          <span class="user-role">{roleLabels[user.role]}</span>
          <button class="logout-btn" on:click={logout}>退出</button>
        </div>
      </div>
      <nav class="nav-bar">
        <a href="/defects" class="nav-link" class:active={$page.url.pathname.startsWith('/defects')}>
          缺陷处理单
        </a>
        <a href="/queue" class="nav-link" class:active={$page.url.pathname === '/queue'}>
          月底队列
        </a>
        <a href="/batch" class="nav-link" class:active={$page.url.pathname === '/batch'}>
          批量结果
        </a>
        <a href="/statistics" class="nav-link" class:active={$page.url.pathname === '/statistics'}>
          统计视图
        </a>
      </nav>
    </header>
    <main class="app-main">
      <slot />
    </main>
  </div>
{:else}
  <slot />
{/if}

<style>
  .app-layout {
    min-height: 100vh;
    background: #f5f7fa;
  }

  .app-header {
    background: linear-gradient(135deg, #1e3a5f 0%, #2c5282 100%);
    color: white;
    box-shadow: 0 2px 8px rgba(0,0,0,0.15);
  }

  .header-content {
    max-width: 1200px;
    margin: 0 auto;
    padding: 16px 24px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .app-title {
    font-size: 20px;
    font-weight: 600;
    margin: 0;
  }

  .user-info {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 14px;
  }

  .user-name {
    font-weight: 500;
  }

  .user-role {
    padding: 4px 10px;
    background: rgba(255,255,255,0.2);
    border-radius: 12px;
    font-size: 12px;
  }

  .logout-btn {
    padding: 6px 14px;
    background: rgba(255,255,255,0.15);
    border: 1px solid rgba(255,255,255,0.3);
    color: white;
    border-radius: 4px;
    cursor: pointer;
    font-size: 13px;
    transition: all 0.2s;
  }

  .logout-btn:hover {
    background: rgba(255,255,255,0.25);
  }

  .nav-bar {
    max-width: 1200px;
    margin: 0 auto;
    padding: 0 24px;
    display: flex;
    gap: 4px;
  }

  .nav-link {
    padding: 12px 20px;
    color: rgba(255,255,255,0.8);
    text-decoration: none;
    font-size: 14px;
    border-bottom: 2px solid transparent;
    transition: all 0.2s;
  }

  .nav-link:hover {
    color: white;
    background: rgba(255,255,255,0.1);
  }

  .nav-link.active {
    color: white;
    border-bottom-color: #fbbf24;
  }

  .app-main {
    max-width: 1200px;
    margin: 0 auto;
    padding: 24px;
  }
</style>
