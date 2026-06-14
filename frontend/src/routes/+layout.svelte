<script>
  import '../app.css';
  import { currentUser, apiGet } from '$lib/store.js';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';

  let users = [];
  let showUserMenu = false;

  onMount(async () => {
    const res = await apiGet('/users');
    if (res.code === 0) {
      users = res.data;
      if (users.length > 0) {
        currentUser.set(users[0]);
      }
    }
  });

  function switchUser(user) {
    currentUser.set(user);
    showUserMenu = false;
  }

  $: user = $currentUser;
</script>

<div class="layout">
  <header class="header">
    <div class="logo">
      <span class="logo-icon">🏔️</span>
      <span class="logo-text">景区运营公司 · 设施巡检单系统</span>
    </div>
    <div class="user-section">
      <div class="current-user" on:click={() => showUserMenu = !showUserMenu}>
        <span class="user-avatar">{user?.name?.charAt(0) || '?'}</span>
        <span class="user-name">{user?.name || '未登录'}</span>
        <span class="user-role tag tag-{user?.role || 'ticket_clerk'}">{user?.role_label || ''}</span>
        <span class="arrow">▼</span>
      </div>
      {#if showUserMenu}
        <div class="user-menu">
          <div class="menu-title">切换角色</div>
          {#each users as u}
            <div class="menu-item" class:active={u.id === user?.id} on:click={() => switchUser(u)}>
              <span class="menu-avatar">{u.name.charAt(0)}</span>
              <span class="menu-name">{u.name}</span>
              <span class="menu-role tag tag-{u.role}">{u.role_label}</span>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </header>

  <main class="main">
    <slot />
  </main>
</div>

<style>
  .layout {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .header {
    height: 60px;
    background: linear-gradient(90deg, #001529 0%, #003a8c 100%);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 24px;
    color: white;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  }

  .logo {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .logo-icon {
    font-size: 24px;
  }

  .logo-text {
    font-size: 18px;
    font-weight: 500;
  }

  .user-section {
    position: relative;
  }

  .current-user {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 16px;
    border-radius: 20px;
    background: rgba(255, 255, 255, 0.1);
    cursor: pointer;
    transition: background 0.3s;
  }

  .current-user:hover {
    background: rgba(255, 255, 255, 0.2);
  }

  .user-avatar {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: #1890ff;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 500;
    font-size: 14px;
  }

  .user-name {
    font-weight: 500;
  }

  .arrow {
    font-size: 10px;
    opacity: 0.7;
  }

  .user-menu {
    position: absolute;
    top: 50px;
    right: 0;
    background: white;
    border-radius: 8px;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
    min-width: 240px;
    z-index: 100;
    overflow: hidden;
  }

  .menu-title {
    padding: 12px 16px;
    font-size: 13px;
    color: #999;
    background: #fafafa;
    border-bottom: 1px solid #f0f0f0;
  }

  .menu-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    cursor: pointer;
    transition: background 0.2s;
    color: #333;
  }

  .menu-item:hover {
    background: #f5f5f5;
  }

  .menu-item.active {
    background: #e6f7ff;
  }

  .menu-avatar {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: #1890ff;
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 500;
  }

  .menu-name {
    flex: 1;
    font-weight: 500;
  }

  .main {
    flex: 1;
    padding: 24px;
  }

  .tag-ticket_clerk {
    background: #e6f7ff;
    color: #1890ff;
    border: 1px solid #91d5ff;
  }

  .tag-site_dispatcher {
    background: #fff7e6;
    color: #fa8c16;
    border: 1px solid #ffd591;
  }

  .tag-scenic_manager {
    background: #f6ffed;
    color: #52c41a;
    border: 1px solid #b7eb8f;
  }
</style>
