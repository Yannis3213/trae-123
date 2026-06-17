<script>
  import { page } from '$app/stores';
  import { auth } from '$stores/auth';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import '../app.css';

  let menus = [
    { path: '/', label: '核心工作台', icon: '🏠' },
    { path: '/list', label: '疗程卡列表', icon: '📋' },
    { path: '/month-end', label: '月底集中处理', icon: '📅' },
    { path: '/stats', label: '统计与导出', icon: '📊' }
  ];

  onMount(() => {
    if (!$auth && location.pathname !== '/login') {
      goto('/login');
    }
  });

  function logout() {
    auth.logout();
    goto('/login');
  }

  $: curPath = $page.url.pathname;
</script>

{#if $page.url.pathname === '/login'}
  <slot />
{:else if $auth}
  <div class="app-layout">
    <aside class="app-sidebar">
      <div class="logo">💄 美容连锁<br/>疗程卡管理系统</div>
      <nav class="menu">
        {#each menus as m}
          <a href={m.path} class={curPath === m.path || (m.path !== '/' && curPath.startsWith(m.path)) ? 'active' : ''}>
            {m.icon} {m.label}
          </a>
        {/each}
      </nav>
    </aside>
    <main class="app-main">
      <header class="app-header">
        <div class="title">美容连锁门店-月底集中处理疗程卡记录系统</div>
        <div class="user">
          <span class="role-tag">{$auth.role}</span>
          <span>{$auth.real_name}（{$auth.username}）</span>
          <button on:click={logout}>退出登录</button>
        </div>
      </header>
      <div class="app-body">
        <slot />
      </div>
    </main>
  </div>
{:else}
  <div></div>
{/if}
