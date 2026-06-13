<script>
  import { page } from '$app/stores';
  import { auth } from '$lib/stores/auth';
  import { goto } from '$app/navigation';
  import { ROLE_LABELS } from '$lib/utils/role';
  import '../app.css';

  const navItems = [
    { path: '/', label: '仪表盘', icon: '📊' },
    { path: '/records', label: '检查记录', icon: '📋' },
    { path: '/records/batch', label: '批量处理', icon: '⚡' }
  ];

  const handleLogout = () => {
    auth.logout();
    goto('/login');
  };

  $: isLoginPage = $page.url.pathname === '/login';
  $: currentPath = $page.url.pathname;
</script>

{#if isLoginPage}
  <slot />
{:else}
  <div class="app-layout">
    <aside class="sidebar">
      <div class="sidebar-header">
        <h1 class="logo">👁️ 眼科诊所</h1>
        <p class="logo-subtitle">检查记录系统</p>
      </div>

      <nav class="nav-menu">
        {#each navItems as item}
          <a 
            href={item.path}
            class="nav-item {currentPath === item.path || (item.path !== '/' && currentPath.startsWith(item.path)) ? 'active' : ''}"
          >
            <span class="nav-icon">{item.icon}</span>
            <span class="nav-label">{item.label}</span>
          </a>
        {/each}
      </nav>

      <div class="sidebar-footer">
        {#if $auth.user}
          <div class="user-info">
            <div class="user-avatar">
              {$auth.user.username?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div class="user-details">
              <p class="user-name">{$auth.user.username}</p>
              <p class="user-role">{ROLE_LABELS[$auth.user.role] || $auth.user.role}</p>
            </div>
          </div>
          <button class="logout-btn" on:click={handleLogout}>
            退出登录
          </button>
        {/if}
      </div>
    </aside>

    <main class="main-content">
      <slot />
    </main>
  </div>
{/if}
