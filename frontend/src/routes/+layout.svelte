<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { currentUser, setCurrentUser, loadCurrentUser } from '$lib/stores';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import type { User } from '$lib/types';

  $: user = $currentUser;
  $: isLoginPage = $page.url.pathname === '/login';

  onMount(() => {
    const saved = loadCurrentUser();
    if (saved) {
      setCurrentUser(saved);
    } else if (!isLoginPage) {
      goto('/login');
    }
  });

  function logout() {
    setCurrentUser(null);
    localStorage.removeItem('current_user');
    goto('/login');
  }
</script>

{#if isLoginPage}
  <slot />
{:else if user}
  <header class="header-bar">
    <div class="header-inner">
      <div class="header-title">高校实验室 - 历史记录追溯实验预约单系统</div>
      <div class="header-user">
        <div class="header-user-info">
          <div class="header-user-name">{user.name}</div>
          <div class="header-user-role">{user.role} · {user.college}</div>
        </div>
        <button class="btn btn-sm" on:click={logout}>退出登录</button>
      </div>
    </div>
  </header>
  <main class="container">
    <slot />
  </main>
{/if}
