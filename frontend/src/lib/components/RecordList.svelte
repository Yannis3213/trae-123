<script>
  import { onMount } from 'svelte';
  import { records } from '../stores/records';
  import { auth } from '../stores/auth';
  import { RECORD_STATUS, STATUS_LABELS, canEditDraft, canSubmitForReview, canReview, canArchive } from '../utils/role';
  import { formatDate, getDueStatus } from '../utils/date';
  import { goto } from '$app/navigation';

  export let showTabs = true;

  let searchQuery = '';
  let sortBy = 'created_at';
  let sortOrder = 'desc';
  let activeTab = null;

  const tabs = [
    { key: null, label: '全部' },
    { key: RECORD_STATUS.DRAFT, label: '草稿' },
    { key: RECORD_STATUS.PENDING_REVIEW, label: '待复核' },
    { key: RECORD_STATUS.ARCHIVED, label: '已归档' }
  ];

  const statusClass = (status) => {
    const classes = {
      [RECORD_STATUS.DRAFT]: 'status-draft',
      [RECORD_STATUS.PENDING_REVIEW]: 'status-pending',
      [RECORD_STATUS.ARCHIVED]: 'status-archived'
    };
    return classes[status] || '';
  };

  const dueStatusClass = (date) => {
    const status = getDueStatus(date);
    const classes = {
      'normal': 'due-normal',
      'warning': 'due-warning',
      'overdue': 'due-overdue'
    };
    return classes[status] || '';
  };

  const handleTabClick = (tabKey) => {
    activeTab = tabKey;
    records.setStatusFilter(tabKey);
  };

  const handleSearch = (e) => {
    searchQuery = e.target.value;
    records.setSearch(searchQuery);
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      sortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      sortBy = field;
      sortOrder = 'desc';
    }
    records.setSort(sortBy, sortOrder);
  };

  const viewDetail = (id) => {
    goto(`/records/${id}`);
  };

  const handleAction = async (e, id, action) => {
    e.stopPropagation();
    try {
      const record = $records.list.find(r => r.id === id);
      await records.processRecord(id, action, { version: record?.version || 1 });
    } catch (err) {
      console.error('操作失败:', err);
      alert(err.message || '操作失败');
    }
  };

  const getSortIcon = (field) => {
    if (sortBy !== field) return '↕';
    return sortOrder === 'asc' ? '↑' : '↓';
  };

  onMount(async () => {
    try {
      await records.fetchRecords();
    } catch (err) {
      console.error('加载记录失败:', err);
    }
  });

  $: currentUser = $auth.user;
  $: filteredList = $records.filteredRecords;
  $: loading = $records.loading;
  $: error = $records.error;
</script>

<div class="record-list">
  {#if showTabs}
    <div class="tabs">
      {#each tabs as tab}
        <button 
          class="tab-btn {activeTab === tab.key ? 'active' : ''}"
          on:click={() => handleTabClick(tab.key)}
        >
          {tab.label}
          {#if tab.key}
            <span class="tab-count">
              {$records.list.filter(r => r.status === tab.key).length}
            </span>
          {/if}
        </button>
      {/each}
    </div>
  {/if}

  <div class="list-header">
    <div class="search-box">
      <input 
        type="text" 
        placeholder="搜索患者姓名、身份证或记录号..."
        value={searchQuery}
        on:input={handleSearch}
        class="search-input"
      />
    </div>
  </div>

  {#if error}
    <div class="error-message">{error}</div>
  {/if}

  {#if loading}
    <div class="loading">加载中...</div>
  {:else if filteredList.length === 0}
    <div class="empty-state">
      <p>暂无记录</p>
    </div>
  {:else}
    <div class="table-container">
      <table class="record-table">
        <thead>
          <tr>
            <th on:click={() => handleSort('record_no')}>
              记录号 {getSortIcon('record_no')}
            </th>
            <th on:click={() => handleSort('patient_name')}>
              患者姓名 {getSortIcon('patient_name')}
            </th>
            <th>身份证号</th>
            <th on:click={() => handleSort('examination_type')}>
              检查类型 {getSortIcon('examination_type')}
            </th>
            <th>状态</th>
            <th on:click={() => handleSort('deadline')}>
              截止日期 {getSortIcon('deadline')}
            </th>
            <th on:click={() => handleSort('created_at')}>
              创建时间 {getSortIcon('created_at')}
            </th>
            <th>当前处理人</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {#each filteredList as record (record.id)}
            <tr class="record-row {record.is_overdue ? 'row-overdue' : ''}" on:click={() => viewDetail(record.id)}>
              <td>{record.record_no}</td>
              <td>{record.patient_name || '-'}</td>
              <td>{record.patient_id_card || '-'}</td>
              <td>{record.examination_type || '-'}</td>
              <td>
                <span class="status-badge {statusClass(record.status)}">
                  {STATUS_LABELS[record.status] || record.status}
                </span>
                {#if record.anomaly_reason}
                  <span class="anomaly-badge">异常</span>
                {/if}
              </td>
              <td>
                <span class="due-badge {dueStatusClass(record.deadline)}">
                  {formatDate(record.deadline, 'YYYY-MM-DD')}
                </span>
              </td>
              <td>{formatDate(record.created_at)}</td>
              <td>{record.handler_name || '-'}</td>
              <td class="actions-cell" on:click|stopPropagation>
                {#if currentUser && canEditDraft(currentUser.role, record.status)}
                  <button 
                    class="btn btn-sm btn-primary"
                    on:click={(e) => goto(`/records/${record.id}/edit`)}
                  >
                    编辑
                  </button>
                {/if}
                {#if currentUser && canSubmitForReview(currentUser.role, record.status)}
                  <button 
                    class="btn btn-sm btn-warning"
                    on:click={(e) => handleAction(e, record.id, 'submit')}
                  >
                    提交
                  </button>
                {/if}
                {#if currentUser && canReview(currentUser.role, record.status)}
                  <button 
                    class="btn btn-sm btn-success"
                    on:click={(e) => handleAction(e, record.id, 'verify')}
                  >
                    核验
                  </button>
                  <button 
                    class="btn btn-sm btn-danger"
                    on:click={(e) => handleAction(e, record.id, 'reject')}
                  >
                    退回
                  </button>
                {/if}
                {#if currentUser && canArchive(currentUser.role, record.status)}
                  <button 
                    class="btn btn-sm btn-success"
                    on:click={(e) => handleAction(e, record.id, 'archive')}
                  >
                    归档
                  </button>
                  <button 
                    class="btn btn-sm btn-warning"
                    on:click={(e) => handleAction(e, record.id, 'return')}
                  >
                    退回
                  </button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  .record-list {
    padding: 20px;
  }

  .tabs {
    display: flex;
    gap: 8px;
    margin-bottom: 20px;
    border-bottom: 2px solid #e5e7eb;
  }

  .tab-btn {
    padding: 10px 20px;
    border: none;
    background: none;
    cursor: pointer;
    font-size: 14px;
    color: #6b7280;
    border-bottom: 2px solid transparent;
    margin-bottom: -2px;
    display: flex;
    align-items: center;
    gap: 6px;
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
    padding: 2px 8px;
    border-radius: 10px;
    font-size: 12px;
  }

  .list-header {
    margin-bottom: 16px;
  }

  .search-box {
    max-width: 400px;
  }

  .search-input {
    width: 100%;
    padding: 10px 16px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 14px;
    outline: none;
    transition: border-color 0.2s;
  }

  .search-input:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
  }

  .error-message {
    background: #fef2f2;
    color: #dc2626;
    padding: 12px 16px;
    border-radius: 6px;
    margin-bottom: 16px;
  }

  .loading {
    text-align: center;
    padding: 40px;
    color: #6b7280;
  }

  .empty-state {
    text-align: center;
    padding: 60px 20px;
    color: #9ca3af;
  }

  .table-container {
    overflow-x: auto;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
  }

  .record-table {
    width: 100%;
    border-collapse: collapse;
  }

  .record-table th {
    background: #f9fafb;
    padding: 12px 16px;
    text-align: left;
    font-size: 13px;
    font-weight: 600;
    color: #374151;
    border-bottom: 1px solid #e5e7eb;
    cursor: pointer;
    user-select: none;
  }

  .record-table th:hover {
    background: #f3f4f6;
  }

  .record-row {
    cursor: pointer;
    transition: background 0.2s;
  }

  .record-row:hover {
    background: #f9fafb;
  }

  .row-overdue {
    background: #fef2f2;
  }

  .row-overdue:hover {
    background: #fee2e2;
  }

  .record-table td {
    padding: 12px 16px;
    border-bottom: 1px solid #e5e7eb;
    font-size: 14px;
    color: #374151;
  }

  .status-badge {
    display: inline-block;
    padding: 4px 12px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 500;
    margin-right: 6px;
  }

  .anomaly-badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 10px;
    font-size: 10px;
    font-weight: 500;
    background: #fee2e2;
    color: #dc2626;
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

  .due-badge {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 12px;
  }

  .due-normal {
    background: #dbeafe;
    color: #1d4ed8;
  }

  .due-warning {
    background: #fef3c7;
    color: #92400e;
  }

  .due-overdue {
    background: #fee2e2;
    color: #dc2626;
  }

  .actions-cell {
    display: flex;
    gap: 8px;
  }

  .btn {
    padding: 6px 12px;
    border: none;
    border-radius: 4px;
    font-size: 12px;
    cursor: pointer;
    font-weight: 500;
    transition: opacity 0.2s;
  }

  .btn:hover {
    opacity: 0.8;
  }

  .btn-sm {
    padding: 4px 10px;
    font-size: 11px;
  }

  .btn-primary {
    background: #2563eb;
    color: white;
  }

  .btn-warning {
    background: #f59e0b;
    color: white;
  }

  .btn-success {
    background: #22c55e;
    color: white;
  }

  .btn-danger {
    background: #ef4444;
    color: white;
  }
</style>
