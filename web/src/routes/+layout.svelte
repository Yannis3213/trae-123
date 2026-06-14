<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { userStore, warningStore } from '$lib/stores';
  import { roleDisplayNames } from '$lib/types';
  import type { Role } from '$lib/types';
  import { login } from '$lib/utils/api';

  let showRoleSwitcher = false;

  const demoUsers: { username: string; role: Role; name: string }[] = [
    { username: 'registrar', role: 'registrar', name: '张登记' },
    { username: 'supervisor', role: 'supervisor', name: '李审核' },
    { username: 'reviewer', role: 'reviewer', name: '王复核' }
  ];

  async function switchRole(username: string) {
    const res = await login(username);
    if (res.success && res.data) {
      userStore.login(res.data.user);
      warningStore.load();
      showRoleSwitcher = false;
      goto('/');
    }
  }

  function handleLogout() {
    userStore.logout();
    warningStore.reset();
    goto('/login');
  }

  onMount(async () => {
    const user = await userStore.load();
    if (user) {
      warningStore.load();
    }
  });
</script>

<div class="app-container">
  <header class="app-header">
    <div class="header-left">
      <h1>🏗️ 建筑施工项目部</h1>
      <span class="subtitle">材料报验单管理系统</span>
    </div>
    <div class="header-right">
      {#if $userStore}
        <div class="warning-stats">
          <span class="stat normal" title="正常">
            ● {$warningStore.normal}
          </span>
          <span class="stat approaching" title="临期">
            ● {$warningStore.approaching}
          </span>
          <span class="stat overdue" title="逾期">
            ● {$warningStore.overdue}
          </span>
        </div>
        <div class="user-info">
          <span class="user-name">{$userStore.name}</span>
          <span class="user-role">{roleDisplayNames[$userStore.role]}</span>
        </div>
        <div class="role-switcher">
          <button class="btn-switch" on:click={() => showRoleSwitcher = !showRoleSwitcher}>
            切换角色
          </button>
          {#if showRoleSwitcher}
            <div class="role-dropdown">
              {#each demoUsers as u}
                <button
                  class="role-option"
                  class:active={u.username === $userStore.username}
                  on:click={() => switchRole(u.username)}
                >
                  <span class="role-name">{u.name}</span>
                  <span class="role-label">{roleDisplayNames[u.role]}</span>
                </button>
              {/each}
              <button class="role-option logout" on:click={handleLogout}>
                退出登录
              </button>
            </div>
          {/if}
        </div>
      {:else}
        <button class="btn-login" on:click={() => goto('/login')}>登录</button>
      {/if}
    </div>
  </header>

  <main class="app-main">
    <slot />
  </main>
</div>

<style>
  .app-container {
    min-height: 100vh;
    background: #f3f4f6;
  }

  .app-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0 24px;
    height: 64px;
    background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%);
    color: white;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  }

  .header-left {
    display: flex;
    align-items: baseline;
    gap: 12px;
  }

  .header-left h1 {
    font-size: 20px;
    font-weight: 600;
    margin: 0;
  }

  .subtitle {
    font-size: 13px;
    opacity: 0.85;
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .warning-stats {
    display: flex;
    gap: 12px;
    background: rgba(255, 255, 255, 0.15);
    padding: 6px 12px;
    border-radius: 20px;
    font-size: 13px;
  }

  .stat.normal { color: #86efac; }
  .stat.approaching { color: #fde047; }
  .stat.overdue { color: #fca5a5; }

  .user-info {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    line-height: 1.3;
  }

  .user-name {
    font-weight: 500;
    font-size: 14px;
  }

  .user-role {
    font-size: 12px;
    opacity: 0.8;
  }

  .role-switcher {
    position: relative;
  }

  .btn-switch,
  .btn-login {
    padding: 6px 14px;
    background: rgba(255, 255, 255, 0.2);
    border: 1px solid rgba(255, 255, 255, 0.3);
    color: white;
    border-radius: 6px;
    cursor: pointer;
    font-size: 13px;
    transition: all 0.2s;
  }

  .btn-switch:hover,
  .btn-login:hover {
    background: rgba(255, 255, 255, 0.3);
  }

  .role-dropdown {
    position: absolute;
    right: 0;
    top: 100%;
    margin-top: 8px;
    background: white;
    border-radius: 8px;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
    min-width: 200px;
    z-index: 1000;
    overflow: hidden;
  }

  .role-option {
    display: flex;
    flex-direction: column;
    padding: 10px 16px;
    border: none;
    background: none;
    width: 100%;
    text-align: left;
    cursor: pointer;
    border-bottom: 1px solid #f3f4f6;
    transition: background 0.2s;
  }

  .role-option:hover {
    background: #f0f9ff;
  }

  .role-option.active {
    background: #eff6ff;
  }

  .role-option.logout {
    color: #ef4444;
  }

  .role-name {
    font-size: 14px;
    font-weight: 500;
    color: #1f2937;
  }

  .role-label {
    font-size: 12px;
    color: #6b7280;
    margin-top: 2px;
  }

  .app-main {
    padding: 20px 24px;
  }
</style>
