<script>
  import { onMount } from 'svelte';
  import { auth } from '$lib/stores/auth';
  import { records } from '$lib/stores/records';
  import QueueDashboard from '$lib/components/QueueDashboard.svelte';
  import { goto } from '$app/navigation';
  import { RECORD_STATUS, canCreateDraft } from '$lib/utils/role';

  let stats = {
    total: 0,
    draft: 0,
    pending: 0,
    archived: 0
  };

  const loadStats = async () => {
    try {
      await records.fetchRecords();
      const list = $records.list;
      stats = {
        total: typeof $records.total === 'number' ? $records.total : list.length,
        draft: list.filter(r => r.status === RECORD_STATUS.DRAFT).length,
        pending: list.filter(r => r.status === RECORD_STATUS.PENDING_REVIEW).length,
        archived: list.filter(r => r.status === RECORD_STATUS.ARCHIVED).length
      };
    } catch (err) {
      console.error('加载统计数据失败:', err);
    }
  };

  const handleCreateDraft = () => {
    goto('/records/new');
  };

  onMount(async () => {
    if (!$auth.isAuthenticated) {
      goto('/login');
      return;
    }
    await loadStats();
  });

  $: currentUser = $auth.user;
  $: canCreate = currentUser && canCreateDraft(currentUser.role);
</script>

<div class="dashboard">
  <div class="dashboard-header">
    <div>
      <h1>仪表盘</h1>
      <p class="welcome">欢迎回来，{$auth.user?.username || '用户'}</p>
    </div>
    {#if canCreate}
      <button class="btn btn-primary create-btn" on:click={handleCreateDraft}>
        + 新建检查记录
      </button>
    {/if}
  </div>

  <div class="stats-cards">
    <div class="stat-card total">
      <div class="stat-icon">📊</div>
      <div class="stat-info">
        <span class="stat-value">{stats.total}</span>
        <span class="stat-label">全部记录</span>
      </div>
    </div>
    <div class="stat-card draft">
      <div class="stat-icon">📝</div>
      <div class="stat-info">
        <span class="stat-value">{stats.draft}</span>
        <span class="stat-label">草稿</span>
      </div>
    </div>
    <div class="stat-card pending">
      <div class="stat-icon">⏳</div>
      <div class="stat-info">
        <span class="stat-value">{stats.pending}</span>
        <span class="stat-label">待复核</span>
      </div>
    </div>
    <div class="stat-card archived">
      <div class="stat-icon">✅</div>
      <div class="stat-info">
        <span class="stat-value">{stats.archived}</span>
        <span class="stat-label">已归档</span>
      </div>
    </div>
  </div>

  <QueueDashboard />
</div>

<style>
  .dashboard {
    padding: 20px;
  }

  .dashboard-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 24px;
  }

  .dashboard-header h1 {
    margin: 0 0 8px 0;
    font-size: 28px;
    font-weight: 700;
    color: #111827;
  }

  .welcome {
    margin: 0;
    color: #6b7280;
    font-size: 14px;
  }

  .create-btn {
    padding: 12px 24px;
    font-size: 15px;
  }

  .stats-cards {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 20px;
    margin-bottom: 32px;
  }

  .stat-card {
    background: white;
    border-radius: 12px;
    padding: 24px;
    display: flex;
    align-items: center;
    gap: 16px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    transition: transform 0.2s, box-shadow 0.2s;
    border-left: 4px solid;
  }

  .stat-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  }

  .stat-card.total {
    border-left-color: #3b82f6;
  }

  .stat-card.draft {
    border-left-color: #6b7280;
  }

  .stat-card.pending {
    border-left-color: #f59e0b;
  }

  .stat-card.archived {
    border-left-color: #22c55e;
  }

  .stat-icon {
    font-size: 36px;
    width: 56px;
    height: 56px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f9fafb;
  }

  .stat-info {
    display: flex;
    flex-direction: column;
  }

  .stat-value {
    font-size: 32px;
    font-weight: 700;
    color: #111827;
    line-height: 1;
    margin-bottom: 4px;
  }

  .stat-label {
    font-size: 14px;
    color: #6b7280;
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

  @media (max-width: 1024px) {
    .stats-cards {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  @media (max-width: 640px) {
    .dashboard-header {
      flex-direction: column;
      gap: 16px;
    }
    
    .stats-cards {
      grid-template-columns: 1fr;
    }
  }
</style>
