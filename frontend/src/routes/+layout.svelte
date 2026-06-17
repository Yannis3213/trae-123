<script>
  import '../app.css';
  import { user, toast } from '$lib/stores';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';

  onMount(async () => {
    await user.fetchCurrent();
  });

  function logout() {
    user.logout();
    goto('/login');
  }

  const navItems = [
    { path: '/applications', label: '结算申请单', icon: '📋' },
    { path: '/batch', label: '批量导入', icon: '📥' },
    { path: '/audit', label: '审计日志', icon: '📊' },
  ];

  $: currentPath = $page.url.pathname;
</script>

{#if $user}
  <div class="layout">
    <aside class="sidebar">
      <div class="logo">
        <span class="logo-icon">🏖️</span>
        <span class="logo-text">结算校验系统</span>
      </div>
      <nav class="nav">
        {#each navItems as item}
          <a href={item.path} class="nav-item {currentPath.startsWith(item.path) ? 'active' : ''}">
            <span class="nav-icon">{item.icon}</span>
            <span class="nav-label">{item.label}</span>
          </a>
        {/each}
      </nav>
      <div class="sidebar-footer">
        <div class="user-info">
          <div class="user-avatar">{$user.username.charAt(0).toUpperCase()}</div>
          <div class="user-detail">
            <div class="user-name">{$user.username}</div>
            <div class="user-role">{$user.role_display}</div>
          </div>
        </div>
        <button class="logout-btn" on:click={logout}>退出登录</button>
      </div>
    </aside>
    <main class="main">
      <slot />
    </main>
  </div>
{:else}
  <slot />
{/if}

<div class="toast-container">
  {#each $toast as t (t.id)}
    <div class="toast toast-{t.type}">{t.message}</div>
  {/each}
</div>

<style>
  .layout {
    display: flex;
    min-height: 100vh;
  }

  .sidebar {
    width: 240px;
    background: var(--gray-800);
    color: white;
    display: flex;
    flex-direction: column;
    position: fixed;
    top: 0;
    left: 0;
    bottom: 0;
  }

  .logo {
    padding: 20px;
    display: flex;
    align-items: center;
    gap: 10px;
    border-bottom: 1px solid var(--gray-700);
  }

  .logo-icon {
    font-size: 24px;
  }

  .logo-text {
    font-size: 16px;
    font-weight: 600;
  }

  .nav {
    flex: 1;
    padding: 12px 0;
  }

  .nav-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 20px;
    color: var(--gray-300);
    text-decoration: none;
    transition: all 0.2s;
  }

  .nav-item:hover {
    background: var(--gray-700);
    color: white;
    text-decoration: none;
  }

  .nav-item.active {
    background: var(--primary);
    color: white;
  }

  .nav-icon {
    font-size: 18px;
  }

  .nav-label {
    font-size: 14px;
  }

  .sidebar-footer {
    padding: 16px;
    border-top: 1px solid var(--gray-700);
  }

  .user-info {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
  }

  .user-avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--primary);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 600;
    font-size: 16px;
  }

  .user-detail {
    flex: 1;
    min-width: 0;
  }

  .user-name {
    font-size: 14px;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .user-role {
    font-size: 12px;
    color: var(--gray-400);
  }

  .logout-btn {
    width: 100%;
    padding: 8px 12px;
    background: var(--gray-700);
    border: none;
    color: var(--gray-300);
    border-radius: 6px;
    font-size: 13px;
  }

  .logout-btn:hover {
    background: var(--gray-600);
    color: white;
  }

  .main {
    margin-left: 240px;
    flex: 1;
    padding: 24px;
    min-height: 100vh;
  }
</style>
