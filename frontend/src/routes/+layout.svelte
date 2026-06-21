<script lang="ts">
  import '../app.css';
  import { currentUser, isLoggedIn, metaInfo } from '$lib/stores';
  import { api } from '$lib/api';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';

  onMount(async () => {
    try {
      const meta = await api.meta();
      metaInfo.set(meta);
    } catch (e) {
      console.warn('Failed to load meta', e);
    }
  });

  function logout() {
    currentUser.set(null);
    goto('/login');
  }
</script>

{#if $isLoggedIn}
  <div class="layout">
    <header class="layout-header">
      <div class="layout-header-inner">
        <div class="layout-title">企业人事共享中心 - 月底集中处理异动申请</div>
        <nav class="nav">
          <a href="/" class:active={$page.url.pathname === '/'}>异动申请列表</a>
          {#if $currentUser?.role === 'hr_specialist'}
            <a href="/new" class:active={$page.url.pathname === '/new'}>异动申请登记</a>
          {/if}
        </nav>
        <div class="layout-user">
          <span>
            <strong>{$currentUser?.name}</strong>
            {#if $currentUser?.role === 'hr_specialist'}
              <span class="tag tag-primary ml-2">人事专员</span>
            {:else if $currentUser?.role === 'salary_supervisor'}
              <span class="tag tag-info ml-2">薪酬主管</span>
            {:else if $currentUser?.role === 'hrbp_manager'}
              <span class="tag tag-success ml-2">HRBP负责人</span>
            {/if}
          </span>
          <button class="btn btn-sm" on:click={logout}>退出</button>
        </div>
      </div>
    </header>
    <main class="layout-main">
      <slot />
    </main>
  </div>
{:else}
  <slot />
{/if}
