<script>
  import { onMount } from 'svelte';
  import { auth } from '$lib/stores/auth';
  import { goto } from '$app/navigation';
  import RecordList from '$lib/components/RecordList.svelte';
  import { canCreateDraft } from '$lib/utils/role';

  const handleCreateDraft = () => {
    goto('/records/new');
  };

  onMount(() => {
    if (!$auth.isAuthenticated) {
      goto('/login');
    }
  });

  $: currentUser = $auth.user;
  $: canCreate = currentUser && canCreateDraft(currentUser.role);
</script>

<div class="records-page">
  <div class="page-header">
    <div>
      <h1>检查记录</h1>
      <p class="subtitle">管理所有患者的眼科检查记录</p>
    </div>
    {#if canCreate}
      <button class="btn btn-primary create-btn" on:click={handleCreateDraft}>
        + 新建记录
      </button>
    {/if}
  </div>

  <RecordList showTabs={true} />
</div>

<style>
  .records-page {
    padding: 20px;
  }

  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 20px;
    padding: 0 20px;
  }

  .page-header h1 {
    margin: 0 0 8px 0;
    font-size: 24px;
    font-weight: 600;
    color: #111827;
  }

  .subtitle {
    margin: 0;
    color: #6b7280;
    font-size: 14px;
  }

  .create-btn {
    padding: 10px 20px;
    font-size: 14px;
  }

  .btn {
    padding: 10px 20px;
    border: none;
    border-radius: 6px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-primary {
    background: #2563eb;
    color: white;
  }

  .btn-primary:hover {
    background: #1d4ed8;
  }

  @media (max-width: 640px) {
    .page-header {
      flex-direction: column;
      gap: 16px;
    }
  }
</style>
