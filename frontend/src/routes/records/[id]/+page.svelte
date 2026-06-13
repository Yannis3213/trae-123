<script>
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { auth } from '$lib/stores/auth';
  import { goto } from '$app/navigation';
  import RecordDetail from '$lib/components/RecordDetail.svelte';

  let recordId;

  onMount(() => {
    if (!$auth.isAuthenticated) {
      goto('/login');
    }
  });

  $: if ($page.params.id) {
    recordId = parseInt($page.params.id);
  }
</script>

{#if recordId}
  <RecordDetail recordId={recordId} />
{:else}
  <div class="loading-container">
    <p>加载中...</p>
  </div>
{/if}

<style>
  .loading-container {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 400px;
    color: #6b7280;
  }
</style>
