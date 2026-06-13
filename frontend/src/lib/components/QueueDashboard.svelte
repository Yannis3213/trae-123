<script>
  import { onMount } from 'svelte';
  import { records } from '../stores/records';
  import { auth } from '../stores/auth';
  import { formatDate, fromNow, getDueStatus } from '../utils/date';
  import { STATUS_LABELS, RECORD_STATUS } from '../utils/role';
  import { goto } from '$app/navigation';

  const columns = [
    { key: 'normal', label: '正常', class: 'col-normal', icon: '✓' },
    { key: 'warning', label: '临期', class: 'col-warning', icon: '⚠' },
    { key: 'overdue', label: '逾期', class: 'col-overdue', icon: '!' }
  ];

  const viewDetail = (id) => {
    goto(`/records/${id}`);
  };

  const getStatusClass = (status) => {
    const classes = {
      [RECORD_STATUS.DRAFT]: 'status-draft',
      [RECORD_STATUS.PENDING_REVIEW]: 'status-pending',
      [RECORD_STATUS.ARCHIVED]: 'status-archived'
    };
    return classes[status] || '';
  };

  const loadQueue = async () => {
    try {
      await records.fetchQueue();
    } catch (err) {
      console.error('加载预警队列失败:', err);
    }
  };

  onMount(async () => {
    await loadQueue();
    
    const interval = setInterval(() => {
      loadQueue();
    }, 30000);
    
    return () => clearInterval(interval);
  });

  $: queue = $records.queue;
  $: loading = $records.loading;
  $: currentUser = $auth.user;
</script>

<div class="queue-dashboard">
  <div class="dashboard-header">
    <div>
      <h2>到期预警队列</h2>
      <p class="subtitle">按截止日期自动分类，及时处理临期/逾期记录</p>
    </div>
    {#if queue.stats}
      <div class="queue-stats">
        <div class="stat-item">
          <span class="stat-label">待登记</span>
          <span class="stat-value">{queue.stats.draft || 0}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">待核验</span>
          <span class="stat-value">{queue.stats.pending_verify || 0}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">待归档</span>
          <span class="stat-value">{queue.stats.pending_archive || 0}</span>
        </div>
        <div class="stat-item anomaly">
          <span class="stat-label">异常</span>
          <span class="stat-value">{queue.stats.anomaly || 0}</span>
        </div>
      </div>
    {/if}
  </div>

  {#if loading}
    <div class="loading">加载中...</div>
  {:else}
    <div class="queue-columns">
      {#each columns as column (column.key)}
        <div class="queue-column {column.class}">
          <div class="column-header">
            <span class="column-icon">{column.icon}</span>
            <span class="column-title">{column.label}</span>
            <span class="column-count">{queue[column.key]?.length || 0}</span>
          </div>
          
          <div class="card-list">
            {#if !queue[column.key] || queue[column.key].length === 0}
              <div class="empty-column">
                <p>暂无{column.label}记录</p>
              </div>
            {:else}
              {#each queue[column.key] as item (item.id)}
                <div class="queue-card" on:click={() => viewDetail(item.id)}>
                  <div class="card-header">
                    <span class="card-id">{item.record_no}</span>
                    <span
                      class="status-badge"
                      class:status-draft={item.status === RECORD_STATUS.DRAFT}
                      class:status-pending={item.status === RECORD_STATUS.PENDING_REVIEW}
                      class:status-archived={item.status === RECORD_STATUS.ARCHIVED}
                    >
                      {STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <div class="card-patient">{item.patient_name || '未命名'}</div>
                  <div class="card-body">
                    <div class="card-row">
                      <span class="label">检查类型:</span>
                      <span class="value">{item.examination_type || '-'}</span>
                    </div>
                    <div class="card-row">
                      <span class="label">截止日期:</span>
                      <span class="value highlight">
                        {formatDate(item.deadline, 'YYYY-MM-DD')}
                      </span>
                    </div>
                    <div class="card-row">
                      <span class="label">剩余时间:</span>
                      <span class="value">{fromNow(item.deadline)}</span>
                    </div>
                  </div>
                  <div class="card-footer">
                    <span class="handler">处理人: {item.handler_name || '-'}</span>
                    {#if item.anomaly_reason}
                      <span class="anomaly-tag">异常</span>
                    {/if}
                  </div>
                </div>
              {/each}
            {/if}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .queue-dashboard {
    padding: 20px;
  }

  .dashboard-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 24px;
    flex-wrap: wrap;
    gap: 16px;
  }

  .dashboard-header h2 {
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

  .queue-stats {
    display: flex;
    gap: 16px;
  }

  .stat-item {
    background: white;
    padding: 12px 20px;
    border-radius: 8px;
    text-align: center;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }

  .stat-item.anomaly {
    background: #fef3c7;
  }

  .stat-label {
    display: block;
    font-size: 12px;
    color: #6b7280;
    margin-bottom: 4px;
  }

  .stat-value {
    display: block;
    font-size: 20px;
    font-weight: 700;
    color: #111827;
  }

  .loading {
    text-align: center;
    padding: 60px;
    color: #6b7280;
  }

  .queue-columns {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 20px;
  }

  .queue-column {
    background: #f9fafb;
    border-radius: 12px;
    padding: 16px;
    min-height: 400px;
  }

  .col-normal {
    border-top: 4px solid #3b82f6;
  }

  .col-warning {
    border-top: 4px solid #eab308;
  }

  .col-overdue {
    border-top: 4px solid #ef4444;
  }

  .column-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid #e5e7eb;
  }

  .column-icon {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: bold;
    font-size: 14px;
  }

  .col-normal .column-icon {
    background: #dbeafe;
    color: #1d4ed8;
  }

  .col-warning .column-icon {
    background: #fef3c7;
    color: #92400e;
  }

  .col-overdue .column-icon {
    background: #fee2e2;
    color: #dc2626;
  }

  .column-title {
    flex: 1;
    font-weight: 600;
    font-size: 16px;
    color: #1f2937;
  }

  .column-count {
    background: white;
    padding: 4px 12px;
    border-radius: 12px;
    font-size: 13px;
    font-weight: 600;
    box-shadow: 0 1px 2px rgba(0,0,0,0.05);
  }

  .card-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-height: calc(100vh - 380px);
    overflow-y: auto;
    padding-right: 4px;
  }

  .empty-column {
    text-align: center;
    padding: 40px 20px;
    color: #9ca3af;
    font-size: 14px;
  }

  .queue-card {
    background: white;
    border-radius: 8px;
    padding: 12px;
    cursor: pointer;
    transition: all 0.2s;
    border: 1px solid #e5e7eb;
  }

  .queue-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
  }

  .col-overdue .queue-card {
    border-color: #fecaca;
    background: #fef2f2;
  }

  .col-warning .queue-card {
    border-color: #fde68a;
    background: #fefce8;
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
  }

  .card-id {
    font-size: 12px;
    color: #6b7280;
    font-family: monospace;
  }

  .card-patient {
    font-weight: 600;
    color: #1f2937;
    font-size: 15px;
    margin-bottom: 8px;
  }

  .card-body {
    margin-bottom: 8px;
  }

  .card-row {
    display: flex;
    justify-content: space-between;
    margin-bottom: 4px;
    font-size: 13px;
  }

  .card-row .label {
    color: #6b7280;
  }

  .card-row .value {
    color: #374151;
    font-weight: 500;
  }

  .card-row .value.highlight {
    font-weight: 600;
  }

  .col-warning .highlight {
    color: #ca8a04;
  }

  .col-overdue .highlight {
    color: #dc2626;
  }

  .card-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 8px;
    border-top: 1px solid #f3f4f6;
  }

  .handler {
    font-size: 11px;
    color: #9ca3af;
  }

  .anomaly-tag {
    background: #fee2e2;
    color: #dc2626;
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 500;
  }

  .status-badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 10px;
    font-size: 10px;
    font-weight: 500;
  }

  .status-draft {
    background: #f3f4f6;
    color: #6b7280;
  }

  .status-pending {
    background: #fff7ed;
    color: #c2410c;
  }

  .status-archived {
    background: #dcfce7;
    color: #166534;
  }

  @media (max-width: 1024px) {
    .queue-columns {
      grid-template-columns: 1fr;
    }
    
    .card-list {
      max-height: 300px;
    }
    
    .queue-stats {
      flex-wrap: wrap;
    }
  }
</style>
