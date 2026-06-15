<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { 
    getMonthEndQueue, 
    getCurrentUser,
    statusLabels, 
    severityLabels,
    warningLabels 
  } from '$lib/api';

  let user = null;
  let queueItems = [];
  let loading = true;
  let sortBy = 'due_date';
  let sortOrder = 'asc';

  onMount(() => {
    user = getCurrentUser();
    loadQueue();
  });

  async function loadQueue() {
    if (!user) return;
    
    loading = true;
    try {
      const result = await getMonthEndQueue(user.role);
      if (result.success) {
        queueItems = result.data;
      }
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  function goToDetail(id) {
    goto(`/defects/${id}`);
  }

  function getStatusClass(status) {
    switch (status) {
      case 'pending_correction': return 'status-pending';
      case 'reviewing': return 'status-reviewing';
      case 'completed': return 'status-completed';
      default: return '';
    }
  }

  function getSeverityClass(severity) {
    switch (severity) {
      case 'high': return 'sev-high';
      case 'medium': return 'sev-medium';
      case 'low': return 'sev-low';
      default: return '';
    }
  }

  function getWarningClass(level) {
    switch (level) {
      case 'high': return 'warn-high';
      case 'normal': return 'warn-normal';
      case 'low': return 'warn-low';
      default: return '';
    }
  }

  function getStats() {
    const stats = {
      total: queueItems.length,
      pending: queueItems.filter(i => i.status === 'pending_correction').length,
      reviewing: queueItems.filter(i => i.status === 'reviewing').length,
      completed: queueItems.filter(i => i.status === 'completed').length,
      overdue: queueItems.filter(i => i.is_overdue).length,
      highWarning: queueItems.filter(i => i.warning_level === 'high').length
    };
    return stats;
  }

  function changeSort(field) {
    if (sortBy === field) {
      sortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      sortBy = field;
      sortOrder = 'asc';
    }
    sortItems();
  }

  function sortItems() {
    queueItems = [...queueItems].sort((a, b) => {
      let valA, valB;
      
      switch (sortBy) {
        case 'due_date':
          valA = a.due_date || '';
          valB = b.due_date || '';
          break;
        case 'severity':
          const sevOrder = { high: 1, medium: 2, low: 3 };
          valA = sevOrder[a.severity] || 99;
          valB = sevOrder[b.severity] || 99;
          break;
        case 'warning_level':
          const warnOrder = { high: 1, normal: 2, low: 3 };
          valA = warnOrder[a.warning_level] || 99;
          valB = warnOrder[b.warning_level] || 99;
          break;
        case 'status':
          const statusOrder = { pending_correction: 1, reviewing: 2, completed: 3 };
          valA = statusOrder[a.status] || 99;
          valB = statusOrder[b.status] || 99;
          break;
        default:
          return 0;
      }

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }

  $: stats = queueItems.length > 0 ? getStats() : { total: 0, pending: 0, reviewing: 0, completed: 0, overdue: 0, highWarning: 0 };
</script>

<div class="page-container">
  <div class="page-header">
    <h2 class="page-title">软件外包项目组月底队列</h2>
  </div>

  <div class="stats-cards">
    <div class="stat-card">
      <div class="stat-value">{stats.total}</div>
      <div class="stat-label">缺陷处理单总数</div>
    </div>
    <div class="stat-card stat-pending">
      <div class="stat-value">{stats.pending}</div>
      <div class="stat-label">待补正</div>
    </div>
    <div class="stat-card stat-reviewing">
      <div class="stat-value">{stats.reviewing}</div>
      <div class="stat-label">复核中</div>
    </div>
    <div class="stat-card stat-completed">
      <div class="stat-value">{stats.completed}</div>
      <div class="stat-label">已办结</div>
    </div>
    <div class="stat-card stat-overdue">
      <div class="stat-value">{stats.overdue}</div>
      <div class="stat-label">已逾期</div>
    </div>
    <div class="stat-card stat-warning">
      <div class="stat-value">{stats.highWarning}</div>
      <div class="stat-label">红色预警</div>
    </div>
  </div>

  <div class="sort-bar">
    <span class="sort-label">排序方式：</span>
    <button 
      class="sort-btn {sortBy === 'due_date' ? 'active' : ''}"
      on:click={() => changeSort('due_date')}
    >
      截止日期 {sortBy === 'due_date' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
    </button>
    <button 
      class="sort-btn {sortBy === 'severity' ? 'active' : ''}"
      on:click={() => changeSort('severity')}
    >
      严重程度 {sortBy === 'severity' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
    </button>
    <button 
      class="sort-btn {sortBy === 'warning_level' ? 'active' : ''}"
      on:click={() => changeSort('warning_level')}
    >
      预警等级 {sortBy === 'warning_level' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
    </button>
    <button 
      class="sort-btn {sortBy === 'status' ? 'active' : ''}"
      on:click={() => changeSort('status')}
    >
      处理状态 {sortBy === 'status' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
    </button>
  </div>

  <div class="queue-list">
    {#if loading}
      <div class="loading">加载中...</div>
    {:else if queueItems.length === 0}
      <div class="empty">暂无队列数据</div>
    {:else}
      {#each queueItems as item}
        <div 
          class="queue-item {item.is_overdue ? 'overdue' : ''}"
          on:click={() => goToDetail(item.id)}
        >
          <div class="item-main">
            <div class="item-header">
              <span class="item-no">{item.defect_no}</span>
              <span class="item-title">{item.title}</span>
            </div>
            <div class="item-meta">
              <span class="severity-tag {getSeverityClass(item.severity)}">
                {severityLabels[item.severity]}
              </span>
              <span class="status-tag {getStatusClass(item.status)}">
                {statusLabels[item.status]}
              </span>
              <span class="warning-tag {getWarningClass(item.warning_level)}">
                {warningLabels[item.warning_level]}
              </span>
              {#if item.is_overdue}
                <span class="overdue-tag">已逾期</span>
              {/if}
            </div>
          </div>
          <div class="item-side">
            <div class="side-item">
              <span class="side-label">责任人</span>
              <span class="side-value">{item.responsible_person || '-'}</span>
            </div>
            <div class="side-item">
              <span class="side-label">截止日期</span>
              <span class="side-value {item.is_overdue ? 'overdue-text' : ''}">
                {item.due_date || '-'}
              </span>
            </div>
            <div class="side-item">
              <span class="side-label">当前处理人</span>
              <span class="side-value">{item.current_handler}</span>
            </div>
          </div>
        </div>
      {/each}
    {/if}
  </div>
</div>

<style>
  .page-container {
    max-width: 1000px;
    margin: 0 auto;
  }

  .page-header {
    margin-bottom: 20px;
  }

  .page-title {
    margin: 0;
    font-size: 20px;
    color: #1a365d;
  }

  .stats-cards {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 12px;
    margin-bottom: 20px;
  }

  .stat-card {
    background: white;
    border-radius: 8px;
    padding: 16px;
    text-align: center;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    border-left: 4px solid #e2e8f0;
  }

  .stat-value {
    font-size: 28px;
    font-weight: 700;
    color: #2d3748;
    margin-bottom: 4px;
  }

  .stat-label {
    font-size: 13px;
    color: #718096;
  }

  .stat-pending { border-left-color: #eab308; }
  .stat-pending .stat-value { color: #a16207; }
  .stat-reviewing { border-left-color: #3b82f6; }
  .stat-reviewing .stat-value { color: #1d4ed8; }
  .stat-completed { border-left-color: #22c55e; }
  .stat-completed .stat-value { color: #15803d; }
  .stat-overdue { border-left-color: #ef4444; }
  .stat-overdue .stat-value { color: #dc2626; }
  .stat-warning { border-left-color: #f97316; }
  .stat-warning .stat-value { color: #ea580c; }

  .sort-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 16px;
    padding: 12px 16px;
    background: white;
    border-radius: 8px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }

  .sort-label {
    font-size: 14px;
    color: #4a5568;
  }

  .sort-btn {
    padding: 6px 12px;
    border: 1px solid #e2e8f0;
    background: white;
    border-radius: 4px;
    cursor: pointer;
    font-size: 13px;
    color: #4a5568;
    transition: all 0.2s;
  }

  .sort-btn:hover {
    border-color: #cbd5e0;
    background: #f7fafc;
  }

  .sort-btn.active {
    background: #3182ce;
    border-color: #3182ce;
    color: white;
  }

  .queue-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .queue-item {
    background: white;
    border-radius: 8px;
    padding: 16px 20px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    cursor: pointer;
    transition: all 0.2s;
    border-left: 4px solid #e2e8f0;
  }

  .queue-item:hover {
    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
    transform: translateX(4px);
  }

  .queue-item.overdue {
    border-left-color: #ef4444;
    background: linear-gradient(to right, #fef2f2 0%, white 5%);
  }

  .item-main {
    flex: 1;
  }

  .item-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 10px;
  }

  .item-no {
    font-size: 14px;
    color: #3182ce;
    font-weight: 600;
  }

  .item-title {
    font-size: 16px;
    color: #1a365d;
    font-weight: 500;
  }

  .item-meta {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .item-side {
    display: flex;
    gap: 24px;
    padding-left: 24px;
    border-left: 1px solid #e2e8f0;
  }

  .side-item {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
  }

  .side-label {
    font-size: 12px;
    color: #a0aec0;
  }

  .side-value {
    font-size: 14px;
    color: #2d3748;
    font-weight: 500;
  }

  .overdue-text {
    color: #dc2626;
  }

  .severity-tag, .status-tag, .warning-tag, .overdue-tag {
    display: inline-block;
    padding: 2px 10px;
    border-radius: 12px;
    font-size: 12px;
  }

  .sev-high { background: #fff5f5; color: #c53030; }
  .sev-medium { background: #fffaf0; color: #c05621; }
  .sev-low { background: #f0fff4; color: #2f855a; }
  .status-pending { background: #fefce8; color: #a16207; }
  .status-reviewing { background: #dbeafe; color: #1d4ed8; }
  .status-completed { background: #dcfce7; color: #15803d; }
  .warn-high { background: #fee2e2; color: #dc2626; font-weight: 500; }
  .warn-normal { background: #fef3c7; color: #d97706; }
  .warn-low { background: #d1fae5; color: #059669; }
  .overdue-tag { background: #fee2e2; color: #dc2626; font-weight: 500; }

  .loading, .empty {
    text-align: center;
    padding: 60px;
    color: #718096;
    background: white;
    border-radius: 8px;
  }

  @media (max-width: 900px) {
    .stats-cards {
      grid-template-columns: repeat(3, 1fr);
    }
    
    .queue-item {
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
    }
    
    .item-side {
      width: 100%;
      padding-left: 0;
      border-left: none;
      border-top: 1px solid #e2e8f0;
      padding-top: 12px;
      justify-content: space-between;
    }
    
    .side-item {
      align-items: flex-start;
    }
  }
</style>
