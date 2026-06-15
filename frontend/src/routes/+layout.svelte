<script lang="ts">
  import '../app.css';
  import Navbar from '$lib/components/Navbar.svelte';
  import Sidebar from '$lib/components/Sidebar.svelte';
  import { page } from '$app/stores';
  import { userStore } from '$lib/store/user';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';

  let sidebarCollapsed = false;

  onMount(() => {
    if (!$userStore) {
      goto('/login');
    }
  });

  $: isLoginPage = $page.url.pathname === '/login';
</script>

{#if isLoginPage}
  <slot />
{:else}
  <div class="min-h-screen bg-gray-50 flex flex-col">
    <Navbar onToggleSidebar={() => sidebarCollapsed = !sidebarCollapsed} />
    <div class="flex flex-1 overflow-hidden">
      <Sidebar collapsed={sidebarCollapsed} />
      <main class="flex-1 overflow-auto p-6">
        <slot />
      </main>
    </div>
  </div>
{/if}
