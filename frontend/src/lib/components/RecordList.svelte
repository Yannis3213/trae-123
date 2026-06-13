<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { records } from '../stores/records';
  import { auth } from '../stores/auth';
  import { RECORD_STATUS, STATUS_LABELS, ROLE_LABELS, ROLES, getNextExpectedRole, canPerformActionOnRecord, isMyTask } from '../utils/role';
  import { formatDate, getDueStatus } from '../utils/date';
  import ProcessForm from './ProcessForm.svelte';

  let currentTab = RECORD_STATUS.DRAFT;
  let searchKeyword = '';
  let sortBy = 'created_at';
  let sortOrder = 'desc';
  let showProcessForm = false;
  let processAction = '';
  let processRecord = null;
  let message = '';

  const TABS = [
    { key: RECORD_STATUS.DRAFT, label: '草稿' },
    { key: RECORD_STATUS.PENDING_REVIEW, label: '待复核' },
    { key: RECORD_STATUS.ARCHIVED, label: '已归档' }
  ];

  const getActionLabel = (action) => {
    const labels = {
      'submit': '提交复核',
      'verify': '核验通过',
      'reject': '退回修改',
      'return': '退回补正',
      'archive': '归档'
    };
    return labels[action] || action;
  };

  const getAvailableActions = (record) => {
    if (!record || !$auth.user) return [];
    const actions = [];
    if (canPerformActionOnRecord(record, 'submit', $auth.user.role)) actions.push('submit');
    if (canPerformActionOnRecord(record, 'verify', $auth.user.role)) actions.push('verify');
    if (canPerformActionOnRecord(record, 'reject', $auth.user.role)) actions.push('reject');
    if (canPerformActionOnRecord(record, 'archive', $auth.user.role)) actions.push('archive');
    if (canPerformActionOnRecord(record, 'return', $auth.user.role)) actions.push('return');
    return actions;
  };

  const handleAction = (record, action) => {
    processRecord = record;
    processAction = action;
    showProcessForm = true;
  };

  const handleProcessSuccess = async () => {
    showProcessForm = false;
    message = '操作成功，列表已刷新';
    setTimeout(() => { message = ''; }, 3000);
    await loadRecords();
    await records.fetchQueue();
  };

  const handleTabChange = (tab) => {
    currentTab = tab;
    loadRecords();
  };

  const loadRecords = async () => {
    await records.fetchRecords({
      status: currentTab,
      patient_name: searchKeyword || undefined,
      sort_by: sortBy,
      sort_order: sortOrder
    });
  };

  const handleSearch = () => {
    loadRecords();
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      sortOrder = sortOrder === 'desc' ? 'asc' : 'desc';
    } else {
      sortBy = field;
      sortOrder = 'desc';
    }
    loadRecords();
  };

  const goToDetail = (id) => {
    goto(`/records/${id}`);
  };

  const goToEdit = (id) => {
    goto(`/records/${id}/edit`);
  };

  const goToBatch = () => {
    goto('/records/batch');
  };

  onMount(() => {
    loadRecords();
  });
</script>

<div class="record-list-container">
  <div class="list-header">
    <div class="header-left">
      <h2 class="page-title">检查记录列表</h2>
      {#if message}
        <span class="success-message">{message}</span>
      {/if}
    </div>
    <div class="header-right">
      {#if $auth.user?.role === ROLES.DOCTOR || $auth.user?.role === ROLES.OPERATIONS}
        <button class="btn btn-outline" on:click={goToBatch}>
          批量处理
        </button>
      {/if}
      {#if $auth.user?.role === ROLES.OPTICIAN}
        <button class="btn btn-primary" on:click={() => goto('/records/new')}>
          新建记录
        </button>
      {/if}
    </div>
  </div>

  <div class="search-bar">
    <div class="search-input-wrap">
      <input 
        type="text" 
        class="search-input"
        bind:value={searchKeyword}
        placeholder="搜索患者姓名..."
        on:keydown={(e) => e.key === 'Enter' && handleSearch()}
      />
      <button class="btn btn-search" on:click={handleSearch}>搜索</button>
    </div>
  </div>

  <div class="tabs">
    {#each TABS as tab}
      <button 
        class="tab-btn {currentTab === tab.key ? 'active' : ''}"
        on:click={() => handleTabChange(tab.key)}
      >
        {tab.label}
        <span class="tab-count">
          {($records.list || []).length}
        </span>
      </button>
    {/each}
  </div>

  <div class="table-container">
    {#if $records.loading}
      <div class="loading">加载中...</div>
    {:else if $records.error}
      <div class="error-state">
        <p>{$records.error}</p>
        <button class="btn btn-primary" on:click={loadRecords}>重新加载</button>
      </div>
    {:else if ($records.list || []).length === 0}
      <div class="empty-state">暂无数据</div>
    {:else}
      <table class="record-table">
        <thead>
          <tr>
            <th on:click={() => handleSort('record_no')} class="sortable">
              记录编号 {sortBy === 'record_no' ? (sortOrder === 'desc' ? '↓' : '↑') : ''}
            </th>
            <th>患者姓名</th>
            <th>检查类型</th>
            <th>状态</th>
            <th on:click={() => handleSort('deadline')} class="sortable">
              截止日期 {sortBy === 'deadline' ? (sortOrder === 'desc' ? '↓' : '↑') : ''}
            </th>
            <th>下一步处理</th>
            <th>预警</th>
            <th class="actions-col">操作</th>
          </tr>
        </thead>
        <tbody>
          {#each $records.list as record (record.id)}
            <tr 
              class="{isMyTask(record, $auth.user?.role) ? 'my-task' : ''} {record.is_overdue ? 'overdue-row' : ''}"
              on:dblclick={() => goToDetail(record.id)}
            >
              <td class="record-no">{record.record_no}</td>
              <td class="patient-name">{record.patient_name}</td>
              <td>{record.examination_type}</td>
              <td>
                <span class="status-badge" class:status-draft={record.status === 'draft'} class:status-pending={record.status === 'pending_review'} class:status-archived={record.status === 'archived'}>
                  {STATUS_LABELS[record.status]}
                </span>
                {#if record.anomaly_reason}
                  <span class="anomaly-dot" title={record.anomaly_reason}>!</span>
                {/if}
              </td>
              <td>
                <span
                  class:due-overdue={getDueStatus(record.deadline) === 'overdue'}
                  class:due-warning={getDueStatus(record.deadline) === 'warning'}
                >
                  {formatDate(record.deadline)}
                </span>
              </td>
              <td>
                {#if record.next_handler_role}
                  <span class:handler-role-me={record.next_handler_role === $auth.user?.role}>
                    {ROLE_LABELS[record.next_handler_role] || '-'}
                    {#if record.next_handler_role === $auth.user?.role}
                      <span class="my-task-tag-inline">我的</span>
                    {/if}
                  </span>
                {:else}
                  <span class="handler-archived">已归档</span>
                {/if}
              </td>
              <td>
                {#if record.is_overdue}
                  <span class="warning-tag overdue">逾期</span>
                {:else if getDueStatus(record.deadline) === 'warning'}
                  <span class="warning-tag warning">临期</span>
                {:else}
                  <span class="warning-tag normal">正常</span>
                {/if}
              </td>
              <td class="actions-col">
                <div class="action-buttons">
                  <button class="btn-link" on:click={() => goToDetail(record.id)}>
                    详情
                  </button>
                  
                  {#each getAvailableActions(record) as action}
                    {#if action === 'submit'}
                      <button class="btn-link action-primary" on:click={() => handleAction(record, action)}>
                        提交
                      </button>
                    {:else if action === 'verify'}
                      <button class="btn-link action-success" on:click={() => handleAction(record, action)}>
                        核验
                      </button>
                    {:else if action === 'archive'}
                      <button class="btn-link action-secondary" on:click={() => handleAction(record, action)}>
                        归档
                      </button>
                    {:else if action === 'reject' || action === 'return'}
                      <button class="btn-link action-danger" on:click={() => handleAction(record, action)}>
                        {action === 'reject' ? '退回' : '补正'}
                      </button>
                    {/if}
                  {/each}

                  {#if record.status === RECORD_STATUS.DRAFT && $auth.user?.role === ROLES.OPTICIAN}
                    <button class="btn-link" on:click={() => goToEdit(record.id)}>
                      编辑
                    </button>
                  {/if}
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>

      {#if $records.total > 0}
        <div class="pagination-info">
          共 {$records.total} 条记录
        </div>
      {/if}
    {/if}
  </div>

  {#if showProcessForm && processRecord}
    <ProcessForm 
      recordId={processRecord.id}
      action={processAction}
      record={processRecord}
      show={showProcessForm}
      on:close={() => { showProcessForm = false; processRecord = null; }}
      on:success={handleProcessSuccess}
    />
  {/if}
</div>

<style>
  .record-list-container {
    background: white;
    border-radius: 12px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    padding: 24px;
  }

  .list-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .page-title {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
    color: #111827;
  }

  .success-message {
    background: #d1fae5;
    color: #065f46;
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 13px;
  }

  .search-bar {
    margin-bottom: 20px;
  }

  .search-input-wrap {
    display: flex;
    gap: 8px;
  }

  .search-input {
    flex: 1;
    max-width: 300px;
    padding: 10px 14px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 14px;
    outline: none;
  }

  .search-input:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
  }

  .btn-search {
    background: #f3f4f6;
    color: #374151;
    padding: 10px 20px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
  }

  .btn-search:hover {
    background: #e5e7eb;
  }

  .tabs {
    display: flex;
    gap: 4px;
    border-bottom: 1px solid #e5e7eb;
    margin-bottom: 20px;
  }

  .tab-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 12px 20px;
    background: none;
    border: none;
    font-size: 14px;
    font-weight: 500;
    color: #6b7280;
    cursor: pointer;
    border-bottom: 2px solid transparent;
    transition: all 0.2s;
  }

  .tab-btn:hover {
    color: #374151;
  }

  .tab-btn.active {
    color: #2563eb;
    border-bottom-color: #2563eb;
  }

  .tab-count {
    background: #e5e7eb;
    color: #6b7280;
    padding: 2px 8px;
    border-radius: 10px;
    font-size: 12px;
  }

  .tab-btn.active .tab-count {
    background: #dbeafe;
    color: #1e40af;
  }

  .table-container {
    overflow-x: auto;
  }

  .record-table {
    width: 100%;
    border-collapse: collapse;
  }

  .record-table th,
  .record-table td {
    padding: 12px 16px;
    text-align: left;
    border-bottom: 1px solid #f3f4f6;
    font-size: 14px;
  }

  .record-table th {
    background: #f9fafb;
    font-weight: 600;
    color: #374151;
    font-size: 13px;
  }

  .record-table th.sortable {
    cursor: pointer;
  }

  .record-table th.sortable:hover {
    color: #2563eb;
  }

  .record-table tbody tr {
    transition: background 0.15s;
  }

  .record-table tbody tr:hover {
    background: #f9fafb;
  }

  .record-table tbody tr.my-task {
    background: #eff6ff;
  }

  .record-table tbody tr.overdue-row {
    background: #fef2f2;
  }

  .record-no {
    font-family: monospace;
    color: #2563eb;
    font-weight: 500;
    cursor: pointer;
  }

  .patient-name {
    font-weight: 500;
    color: #111827;
  }

  .status-badge {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 20px;
    font-size: 12px;
    font-weight: 500;
  }

  .status-badge.status-draft {
    background: #fef3c7;
    color: #92400e;
  }

  .status-badge.status-pending {
    background: #dbeafe;
    color: #1e40af;
  }

  .status-badge.status-archived {
    background: #d1fae5;
    color: #065f46;
  }

  .anomaly-dot {
    display: inline-block;
    width: 18px;
    height: 18px;
    background: #fef2f2;
    color: #dc2626;
    border-radius: 50%;
    text-align: center;
    font-size: 12px;
    font-weight: bold;
    line-height: 18px;
    margin-left: 4px;
  }

  .due-warning {
    color: #d97706;
  }

  .due-overdue {
    color: #dc2626;
  }

  .handler-role-me {
    color: #1d4ed8;
    font-weight: 500;
  }

  .my-task-tag-inline {
    display: inline-block;
    margin-left: 4px;
    padding: 1px 6px;
    background: #dbeafe;
    color: #1d4ed8;
    border-radius: 4px;
    font-size: 11px;
  }

  .handler-archived {
    color: #9ca3af;
    font-size: 13px;
  }

  .warning-tag {
    display: inline-block;
    padding: 3px 8px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 500;
  }

  .warning-tag.overdue {
    background: #fee2e2;
    color: #991b1b;
  }

  .warning-tag.warning {
    background: #fef3c7;
    color: #92400e;
  }

  .warning-tag.normal {
    background: #d1fae5;
    color: #065f46;
  }

  .actions-col {
    min-width: 200px;
  }

  .action-buttons {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .btn-link {
    background: none;
    border: none;
    padding: 4px 8px;
    color: #2563eb;
    cursor: pointer;
    font-size: 13px;
    border-radius: 4px;
    transition: background 0.15s;
  }

  .btn-link:hover {
    background: #eff6ff;
  }

  .btn-link.action-primary {
    color: #2563eb;
    font-weight: 500;
  }

  .btn-link.action-success {
    color: #059669;
    font-weight: 500;
  }

  .btn-link.action-secondary {
    color: #4b5563;
    font-weight: 500;
  }

  .btn-link.action-danger {
    color: #dc2626;
    font-weight: 500;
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

  .btn-outline {
    background: white;
    color: #2563eb;
    border: 1px solid #2563eb;
  }

  .btn-outline:hover {
    background: #eff6ff;
  }

  .loading,
  .empty-state {
    text-align: center;
    padding: 40px;
    color: #6b7280;
  }

  .error-state {
    text-align: center;
    padding: 40px;
    color: #dc2626;
  }

  .pagination-info {
    margin-top: 16px;
    text-align: right;
    color: #6b7280;
    font-size: 13px;
  }
</style>
