<script>
  import { onMount } from 'svelte';
  import { records } from '../stores/records';
  import { auth } from '../stores/auth';
  import { RECORD_STATUS, STATUS_LABELS, ROLES, ROLE_LABELS, isMyTask, canPerformActionOnRecord } from '../utils/role';
  import { formatDate, getDueStatus } from '../utils/date';
  import api from '../utils/api';

  let selectedIds = new Set();
  let processAction = '';
  let anomalyReason = '';
  let remarks = '';
  let processing = false;
  let loading = false;
  let batchResults = null;
  let exceptionReasons = [];
  let message = '';

  const actionOptions = [
    { value: 'verify', label: '核验通过', roles: ['ophthalmologist'], needEvidence: 'verification' },
    { value: 'reject', label: '退回修改', roles: ['ophthalmologist'], needReason: true },
    { value: 'return', label: '退回补正', roles: ['operation_supervisor'], needReason: true },
    { value: 'archive', label: '归档', roles: ['operation_supervisor'], needEvidence: 'review' }
  ];

  $: currentUser = $auth.user;
  $: availableActions = actionOptions.filter(opt => opt.roles.includes(currentUser?.role));
  $: pendingRecords = ($records.list || [])
    .filter(r => r.status === RECORD_STATUS.PENDING_REVIEW)
    .filter(r => isMyTask(r, currentUser?.role));

  $: allSelected = pendingRecords.length > 0 && selectedIds.size === pendingRecords.length;
  $: selectedCount = selectedIds.size;
  $: needReason = processAction === 'reject' || processAction === 'return';

  const getCurrentStage = (record) => {
    const nextRole = record.next_handler_role;
    if (nextRole === ROLES.DOCTOR) return '待眼科医生核验';
    if (nextRole === ROLES.OPERATIONS) return '待运营主管归档';
    if (nextRole === ROLES.OPTICIAN) return '待验光师补充';
    return '待处理';
  };

  const getNextRoleLabel = (record) => {
    return record.next_handler_role ? ROLE_LABELS[record.next_handler_role] : '-';
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      selectedIds = new Set();
    } else {
      selectedIds = new Set(pendingRecords.map(r => r.id));
    }
  };

  const toggleSelect = (id) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    selectedIds = newSet;
  };

  const loadExceptionReasons = async () => {
    try {
      const data = await api.get('/exception-reasons');
      exceptionReasons = data.data || [];
    } catch (err) {
      console.error('加载异常原因失败:', err);
    }
  };

  const loadRecords = async () => {
    loading = true;
    try {
      await records.fetchRecords({ status: RECORD_STATUS.PENDING_REVIEW });
    } catch (err) {
      console.error('加载记录失败:', err);
    } finally {
      loading = false;
    }
  };

  const handleBatchProcess = async () => {
    if (selectedIds.size === 0) {
      message = '请至少选择一条记录';
      setTimeout(() => message = '', 3000);
      return;
    }
    if (!processAction) {
      message = '请选择处理方式';
      setTimeout(() => message = '', 3000);
      return;
    }
    if (needReason && !anomalyReason) {
      message = '请选择异常原因';
      setTimeout(() => message = '', 3000);
      return;
    }

    processing = true;
    message = '';
    batchResults = null;

    try {
      const selectedRecords = pendingRecords.filter(r => selectedIds.has(r.id));
      const actions = selectedRecords.map(r => ({
        id: r.id,
        action: processAction,
        remark: remarks || null,
        anomaly_reason: anomalyReason || null,
        evidenceIds: [],
        version: r.version
      }));

      const response = await records.batchProcess(actions);
      batchResults = response.data || response;
      
      message = `批量处理完成，成功${batchResults.success}条，失败${batchResults.failed}条`;
      
      selectedIds = new Set();
      
      setTimeout(async () => {
        await loadRecords();
        await records.fetchQueue();
        message = '';
      }, 3000);
      
    } catch (err) {
      message = err.message || '批量处理失败';
    } finally {
      processing = false;
    }
  };

  const getResultStatusClass = (result) => {
    if (result.success) return 'result-success';
    return 'result-failed';
  };

  onMount(() => {
    loadRecords();
    loadExceptionReasons();
  });
</script>

<div class="batch-process-container">
  <div class="page-header">
    <h2 class="page-title">批量处理</h2>
    <div class="header-right">
      <span class="user-role-info">
        当前角色: <strong>{currentUser ? ROLE_LABELS[currentUser.role] : '-'}</strong>
      </span>
    </div>
  </div>

  {#if message}
    <div class="alert-message" class:alert-success={batchResults && batchResults.success > 0} class:alert-error={!batchResults || batchResults.success === 0}>
      {message}
    </div>
  {/if}

  <div class="config-panel">
    <div class="config-row">
      <div class="config-item">
        <label class="config-label">处理方式</label>
        <select 
          bind:value={processAction}
          class="form-select"
        >
          <option value="">请选择处理方式</option>
          {#each availableActions as opt}
            <option value={opt.value}>{opt.label}</option>
          {/each}
        </select>
      </div>

      {#if needReason}
        <div class="config-item">
          <label class="config-label required">异常原因</label>
          <select 
            bind:value={anomalyReason}
            class="form-select"
          >
            <option value="">请选择异常原因</option>
            {#each exceptionReasons as reason}
              <option value={reason.code}>{reason.name}</option>
            {/each}
          </select>
        </div>
      {/if}

      <div class="config-item flex-1">
        <label class="config-label">统一备注</label>
        <input 
          type="text" 
          class="form-input"
          bind:value={remarks}
          placeholder="请输入统一备注（可选）"
        />
      </div>

      <div class="config-item actions">
        <button 
          class="btn btn-primary btn-process"
          on:click={handleBatchProcess}
          disabled={processing || selectedCount === 0 || !processAction}
        >
          {processing ? '处理中...' : `批量处理 (${selectedCount}条)`}
        </button>
      </div>
    </div>
  </div>

  <div class="selection-info">
    <label class="select-all-label">
      <input 
        type="checkbox" 
        checked={allSelected}
        on:change={toggleSelectAll}
      />
      <span>全选</span>
    </label>
    <span class="selection-count">已选择 <strong>{selectedCount}</strong> / {pendingRecords.length} 条</span>
  </div>

  <div class="table-container">
    {#if loading}
      <div class="loading">加载中...</div>
    {:else if pendingRecords.length === 0}
      <div class="empty-state">
        暂无需要您处理的待复核记录
      </div>
    {:else}
      <table class="record-table">
        <thead>
          <tr>
            <th width="40"></th>
            <th>记录编号</th>
            <th>患者姓名</th>
            <th>检查类型</th>
            <th>当前阶段</th>
            <th>下一步处理</th>
            <th>截止日期</th>
            <th>预警</th>
            <th>版本</th>
          </tr>
        </thead>
        <tbody>
          {#each pendingRecords as record (record.id)}
            <tr 
              class="{selectedIds.has(record.id) ? 'selected' : ''} {record.is_overdue ? 'row-overdue' : ''}"
              on:click={() => toggleSelect(record.id)}
            >
              <td on:click|stopPropagation>
                <input 
                  type="checkbox" 
                  checked={selectedIds.has(record.id)}
                  on:change={() => toggleSelect(record.id)}
                />
              </td>
              <td class="record-no">{record.record_no}</td>
              <td class="patient-name">{record.patient_name}</td>
              <td>{record.examination_type}</td>
              <td>
                <span class="stage-tag">{getCurrentStage(record)}</span>
              </td>
              <td>
                <span class="next-role" class:role-me={record.next_handler_role === currentUser?.role}>
                  {getNextRoleLabel(record)}
                  {#if record.next_handler_role === currentUser?.role}
                    <span class="mini-badge">我的</span>
                  {/if}
                </span>
              </td>
              <td>
                <span class={getDueStatus(record.deadline) === 'overdue' ? 'due-overdue' : getDueStatus(record.deadline) === 'warning' ? 'due-warning' : ''}>
                  {formatDate(record.deadline)}
                </span>
              </td>
              <td>
                {#if record.is_overdue}
                  <span class="warn-tag warn-overdue">逾期</span>
                {:else if getDueStatus(record.deadline) === 'warning'}
                  <span class="warn-tag warn-warning">临期</span>
                {:else}
                  <span class="warn-tag warn-normal">正常</span>
                {/if}
              </td>
              <td class="version-cell">v{record.version}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>

  {#if batchResults && batchResults.results && batchResults.results.length > 0}
    <div class="results-panel">
      <div class="results-header">
        <h3>批量处理结果</h3>
        <div class="results-summary">
          <span class="summary-item success">成功: {batchResults.success}</span>
          <span class="summary-item failed">失败: {batchResults.failed}</span>
          <span class="summary-item">总计: {batchResults.total}</span>
        </div>
      </div>
      <div class="results-list">
        {#each batchResults.results as result (result.id)}
          <div class="result-item {getResultStatusClass(result)}">
            <div class="result-header">
              <span class="result-icon">{result.success ? '✓' : '✗'}</span>
              <span class="result-record">记录 #{result.id}</span>
              <span class="result-badge">{result.success ? '成功' : '失败'}</span>
            </div>
            <div class="result-message">{result.message}</div>
            {#if result.success}
              <div class="result-details">
                {#if result.status}
                  <span>状态: {STATUS_LABELS[result.status]}</span>
                {/if}
                {#if result.version}
                  <span>版本: v{result.version}</span>
                {/if}
                {#if result.next_handler_role}
                  <span>下一步: {ROLE_LABELS[result.next_handler_role]}</span>
                {/if}
                {#if result.anomaly_reason}
                  <span>异常原因: {result.anomaly_reason}</span>
                {/if}
              </div>
            {:else}
              <div class="result-details error-details">
                {#if result.needRole}
                  <span class="detail-error">需要角色: {ROLE_LABELS[result.needRole]}</span>
                {/if}
                {#if result.currentVersion}
                  <span class="detail-error">当前版本: v{result.currentVersion}</span>
                {/if}
                {#if result.currentStatus}
                  <span class="detail-error">当前状态: {STATUS_LABELS[result.currentStatus]}</span>
                {/if}
                {#if result.needStatus}
                  <span class="detail-error">需要状态: {STATUS_LABELS[result.needStatus]}</span>
                {/if}
                {#if result.missingEvidence && result.missingEvidence.length > 0}
                  <span class="detail-error">缺少证据: {result.missingEvidence.join(', ')}</span>
                {/if}
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .batch-process-container {
    background: white;
    border-radius: 12px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    padding: 24px;
  }

  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;
  }

  .page-title {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
    color: #111827;
  }

  .user-role-info {
    font-size: 14px;
    color: #6b7280;
  }

  .user-role-info strong {
    color: #2563eb;
  }

  .alert-message {
    padding: 12px 16px;
    border-radius: 6px;
    margin-bottom: 16px;
    font-size: 14px;
  }

  .alert-success {
    background: #d1fae5;
    color: #065f46;
  }

  .alert-error {
    background: #fee2e2;
    color: #991b1b;
  }

  .config-panel {
    background: #f9fafb;
    padding: 16px;
    border-radius: 8px;
    margin-bottom: 16px;
  }

  .config-row {
    display: flex;
    gap: 16px;
    align-items: flex-end;
    flex-wrap: wrap;
  }

  .config-item {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .config-item.flex-1 {
    flex: 1;
    min-width: 200px;
  }

  .config-item.actions {
    flex: 0 0 auto;
  }

  .config-label {
    font-size: 13px;
    font-weight: 500;
    color: #374151;
  }

  .config-label.required::after {
    content: ' *';
    color: #ef4444;
  }

  .form-select,
  .form-input {
    padding: 9px 14px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 14px;
    outline: none;
    min-width: 160px;
    background: white;
  }

  .form-input {
    min-width: 200px;
  }

  .form-select:focus,
  .form-input:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
  }

  .btn {
    padding: 10px 20px;
    border: none;
    border-radius: 6px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
    white-space: nowrap;
  }

  .btn-primary {
    background: #2563eb;
    color: white;
  }

  .btn-primary:hover:not(:disabled) {
    background: #1d4ed8;
  }

  .btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-process {
    min-width: 160px;
  }

  .selection-info {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 0;
    border-bottom: 1px solid #e5e7eb;
    margin-bottom: 12px;
  }

  .select-all-label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    font-size: 14px;
    color: #374151;
  }

  .selection-count {
    font-size: 14px;
    color: #6b7280;
  }

  .selection-count strong {
    color: #2563eb;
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

  .record-table tbody tr {
    cursor: pointer;
    transition: background 0.15s;
  }

  .record-table tbody tr:hover {
    background: #f9fafb;
  }

  .record-table tbody tr.selected {
    background: #eff6ff;
  }

  .record-table tbody tr.row-overdue {
    background: #fef2f2;
  }

  .record-table tbody tr.selected.row-overdue {
    background: #fee2e2;
  }

  .record-no {
    font-family: monospace;
    color: #2563eb;
    font-weight: 500;
  }

  .patient-name {
    font-weight: 500;
    color: #111827;
  }

  .stage-tag {
    display: inline-block;
    padding: 3px 10px;
    background: #e0e7ff;
    color: #3730a3;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 500;
  }

  .next-role {
    font-size: 13px;
    color: #374151;
  }

  .next-role.role-me {
    color: #1d4ed8;
    font-weight: 600;
  }

  .mini-badge {
    display: inline-block;
    margin-left: 6px;
    padding: 1px 8px;
    background: #dbeafe;
    color: #1d4ed8;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 500;
  }

  .due-warning {
    color: #d97706;
  }

  .due-overdue {
    color: #dc2626;
  }

  .warn-tag {
    display: inline-block;
    padding: 3px 8px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 500;
  }

  .warn-tag.warn-overdue {
    background: #fee2e2;
    color: #991b1b;
  }

  .warn-tag.warn-warning {
    background: #fef3c7;
    color: #92400e;
  }

  .warn-tag.warn-normal {
    background: #d1fae5;
    color: #065f46;
  }

  .version-cell {
    font-family: monospace;
    color: #6b7280;
    font-size: 13px;
  }

  .loading,
  .empty-state {
    text-align: center;
    padding: 40px;
    color: #6b7280;
  }

  .results-panel {
    margin-top: 24px;
    padding: 20px;
    background: #f9fafb;
    border-radius: 8px;
  }

  .results-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid #e5e7eb;
  }

  .results-header h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: #111827;
  }

  .results-summary {
    display: flex;
    gap: 16px;
    font-size: 13px;
  }

  .summary-item {
    padding: 4px 10px;
    background: white;
    border-radius: 4px;
    color: #6b7280;
  }

  .summary-item.success {
    color: #065f46;
    background: #d1fae5;
  }

  .summary-item.failed {
    color: #991b1b;
    background: #fee2e2;
  }

  .results-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .result-item {
    padding: 14px 16px;
    background: white;
    border-radius: 6px;
    border-left: 4px solid;
  }

  .result-item.result-success {
    border-left-color: #10b981;
  }

  .result-item.result-failed {
    border-left-color: #ef4444;
  }

  .result-header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 8px;
  }

  .result-icon {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: bold;
    color: white;
  }

  .result-success .result-icon {
    background: #10b981;
  }

  .result-failed .result-icon {
    background: #ef4444;
  }

  .result-record {
    font-weight: 600;
    color: #111827;
    font-size: 14px;
  }

  .result-badge {
    margin-left: auto;
    padding: 2px 10px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 500;
  }

  .result-success .result-badge {
    background: #d1fae5;
    color: #065f46;
  }

  .result-failed .result-badge {
    background: #fee2e2;
    color: #991b1b;
  }

  .result-message {
    font-size: 14px;
    color: #4b5563;
    margin-bottom: 8px;
  }

  .result-details {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    padding-top: 8px;
    border-top: 1px solid #f3f4f6;
    font-size: 12px;
    color: #6b7280;
  }

  .result-details span {
    padding: 2px 8px;
    background: #f9fafb;
    border-radius: 4px;
  }

  .error-details span {
    background: #fef2f2;
    color: #dc2626;
  }
</style>
