<script>
  import { onMount } from 'svelte';
  import { records } from '../stores/records';
  import { auth } from '../stores/auth';
  import { RECORD_STATUS, STATUS_LABELS, canBatchProcess, ROLES, ROLE_LABELS } from '../utils/role';
  import { formatDate } from '../utils/date';
  import api from '../utils/api';

  let selectedRecords = [];
  let processAction = '';
  let anomalyReason = '';
  let remarks = '';
  let processing = false;
  let results = null;
  let showResults = false;
  let exceptionReasons = [];

  const actionOptions = [
    { value: 'verify', label: '核验通过', roles: ['ophthalmologist'], needEvidence: 'verification' },
    { value: 'reject', label: '退回修改', roles: ['ophthalmologist'], needReason: true },
    { value: 'return', label: '退回补正', roles: ['operation_supervisor'], needReason: true },
    { value: 'archive', label: '归档', roles: ['operation_supervisor'], needEvidence: 'review' }
  ];

  const availableActions = (role) => {
    return actionOptions.filter(opt => opt.roles.includes(role));
  };

  const toggleSelect = (record) => {
    if (selectedRecords.find(r => r.id === record.id)) {
      selectedRecords = selectedRecords.filter(r => r.id !== record.id);
    } else {
      selectedRecords = [...selectedRecords, record];
    }
  };

  const selectAll = () => {
    if (selectedRecords.length === pendingRecords.length) {
      selectedRecords = [];
    } else {
      selectedRecords = [...pendingRecords];
    }
  };

  const isSelected = (record) => {
    return selectedRecords.some(r => r.id === record.id);
  };

  const loadExceptionReasons = async () => {
    try {
      const data = await api.get('/exception-reasons');
      exceptionReasons = data.data || [];
    } catch (err) {
      console.error('加载异常原因失败:', err);
    }
  };

  const handleBatchProcess = async () => {
    if (selectedRecords.length === 0) {
      alert('请至少选择一条记录');
      return;
    }
    if (!processAction) {
      alert('请选择处理方式');
      return;
    }
    const actionConfig = actionOptions.find(a => a.value === processAction);
    if (actionConfig?.needReason && !anomalyReason) {
      alert('请选择异常原因');
      return;
    }

    processing = true;
    showResults = false;
    results = null;

    try {
      const actions = selectedRecords.map(r => ({
        id: r.id,
        action: processAction,
        remark: remarks || null,
        anomaly_reason: anomalyReason || null,
        version: r.version
      }));

      const resultData = await records.batchProcess(actions);
      results = resultData;
      showResults = true;

      selectedRecords = [];
      processAction = '';
      anomalyReason = '';
      remarks = '';
      
      await records.fetchRecords({ status: RECORD_STATUS.PENDING_REVIEW });
      await records.fetchQueue();
    } catch (err) {
      console.error('批量处理失败:', err);
      alert(err.message || '批量处理失败');
    } finally {
      processing = false;
    }
  };

  const getStatusClass = (status) => {
    const classes = {
      [RECORD_STATUS.DRAFT]: 'status-draft',
      [RECORD_STATUS.PENDING_REVIEW]: 'status-pending',
      [RECORD_STATUS.ARCHIVED]: 'status-archived'
    };
    return classes[status] || '';
  };

  const getNextExpectedRole = (record) => {
    if (!record) return null;
    const status = record.status;
    if (status === RECORD_STATUS.DRAFT) return 'optometrist';
    if (status === RECORD_STATUS.PENDING_REVIEW) {
      const history = record.processingHistory || [];
      const lastProcessing = history.length > 0 ? history[history.length - 1] : null;
      if (lastProcessing && lastProcessing.operator_role === 'ophthalmologist' && lastProcessing.to_status === 'pending_review') {
        return 'operation_supervisor';
      }
      return 'ophthalmologist';
    }
    return null;
  };

  const isMyTask = (record) => {
    const expectedRole = getNextExpectedRole(record);
    return expectedRole === currentUser?.role;
  };

  const getCurrentStage = (record) => {
    const expectedRole = getNextExpectedRole(record);
    if (expectedRole === 'ophthalmologist') return '待眼科医生核验';
    if (expectedRole === 'operation_supervisor') return '待运营主管归档';
    if (expectedRole === 'optometrist') return '待验光师补充';
    return '待处理';
  };

  onMount(async () => {
    try {
      await records.fetchRecords({ status: RECORD_STATUS.PENDING_REVIEW });
      await loadExceptionReasons();
    } catch (err) {
      console.error('加载记录失败:', err);
    }
  });

  $: currentUser = $auth.user;
  $: pendingRecords = $records.list
    .filter(r => r.status === RECORD_STATUS.PENDING_REVIEW)
    .filter(r => isMyTask(r));
  $: loading = $records.loading;
  $: allSelected = pendingRecords.length > 0 && selectedRecords.length === pendingRecords.length;
  $: canProcess = currentUser && canBatchProcess(currentUser.role, RECORD_STATUS.PENDING_REVIEW);
</script>

<div class="batch-process">
  <div class="page-header">
    <h2>批量处理</h2>
    <p class="subtitle">批量处理待复核状态的检查记录</p>
  </div>

  {#if !canProcess}
    <div class="permission-denied">
      <p>您没有权限进行批量处理操作</p>
    </div>
  {:else}
    <div class="process-container">
      <div class="process-form">
        <div class="form-section">
          <label class="required">处理方式</label>
          <div class="action-buttons">
            {#each availableActions(currentUser?.role) as action}
              <button 
                class="action-btn"
                class:active={processAction === action.value}
                on:click={() => processAction = action.value}
              >
                {action.label}
              </button>
            {/each}
          </div>
        </div>

        {#if processAction && actionOptions.find(a => a.value === processAction)?.needReason}
          <div class="form-section">
            <label class="required">异常原因</label>
            <select bind:value={anomalyReason} class="form-select">
              <option value="">请选择异常原因</option>
              {#each exceptionReasons as reason}
                <option value={reason.code}>{reason.name}</option>
              {/each}
            </select>
          </div>
        {/if}

        <div class="form-section">
          <label>备注</label>
          <textarea 
            bind:value={remarks}
            class="form-textarea"
            rows="3"
            placeholder="请输入备注信息（可选）"
          ></textarea>
        </div>

        <div class="selected-info">
          已选择 <strong>{selectedRecords.length}</strong> 条记录
        </div>

        <button 
          class="btn btn-primary submit-btn"
          on:click={handleBatchProcess}
          disabled={processing || selectedRecords.length === 0}
        >
          {processing ? '处理中...' : `批量处理 (${selectedRecords.length}条)`}
        </button>
      </div>

      {#if showResults && results}
        <div class="results-section">
          <h3>处理结果</h3>
          <div class="results-summary">
            <span class="total-count">总计: {results.total}条</span>
            <span class="success-count">
              ✓ 成功: {results.success}条
            </span>
            <span class="fail-count">
              ✗ 失败: {results.failed}条
            </span>
          </div>
          <div class="results-list">
            {#each results.results as result (result.id)}
              <div class="result-item {result.success ? 'success' : 'fail'}">
                <div class="result-header">
                  <span class="record-id">
                    {#each $records.list as r}
                      {#if r.id === result.id}{r.record_no}{/if}
                    {/each}
                  </span>
                  <span class="result-status">
                    {result.success ? '✓ 成功' : '✗ 失败'}
                  </span>
                </div>
                {#if !result.success && result.message}
                  <p class="error-detail">{result.message}</p>
                {/if}
                {#if result.needRole}
                  <p class="error-detail">需要{ROLE_LABELS[result.needRole] || result.needRole}处理</p>
                {/if}
                {#if result.currentVersion}
                  <p class="error-detail">当前版本: v{result.currentVersion}</p>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      {/if}

      <div class="records-section">
        <div class="section-header">
          <h3>待处理记录</h3>
          <label class="select-all">
            <input 
              type="checkbox" 
              checked={allSelected}
              on:change={selectAll}
              disabled={pendingRecords.length === 0}
            />
            全选
          </label>
        </div>

        {#if loading}
          <div class="loading">加载中...</div>
        {:else if pendingRecords.length === 0}
          <div class="empty-state">暂无待复核记录</div>
        {:else}
          <div class="records-list">
            {#each pendingRecords as record (record.id)}
              <div class="record-card {isSelected(record) ? 'selected' : ''} {record.is_overdue ? 'overdue' : ''}">
                <div class="record-checkbox">
                  <input 
                    type="checkbox" 
                    checked={isSelected(record)}
                    on:change={() => toggleSelect(record)}
                  />
                </div>
                <div class="record-info" on:click={() => toggleSelect(record)}>
                  <div class="record-main">
                    <span class="record-id">{record.record_no}</span>
                    <span class="patient-name">{record.patient_name || '未命名'}</span>
                    <span class="status-badge {getStatusClass(record.status)}">
                      {STATUS_LABELS[record.status]}
                    </span>
                    {#if record.is_overdue}
                      <span class="overdue-tag">已逾期</span>
                    {/if}
                    {#if record.anomaly_reason}
                      <span class="anomaly-tag">异常</span>
                    {/if}
                  </div>
                  <div class="record-details">
                    <span>检查类型: {record.examination_type || '-'}</span>
                    <span>当前阶段: {getCurrentStage(record)}</span>
                    <span>处理人: {record.handler_name || '-'}</span>
                    <span>截止: {formatDate(record.deadline, 'YYYY-MM-DD')}</span>
                    <span>版本: v{record.version}</span>
                  </div>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .batch-process {
    padding: 20px;
  }

  .page-header {
    margin-bottom: 24px;
  }

  .page-header h2 {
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

  .permission-denied {
    text-align: center;
    padding: 60px 20px;
    color: #9ca3af;
    background: white;
    border-radius: 8px;
  }

  .process-container {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
  }

  .process-form {
    background: white;
    border-radius: 8px;
    padding: 24px;
    height: fit-content;
    position: sticky;
    top: 20px;
  }

  .form-section {
    margin-bottom: 20px;
  }

  .form-section label {
    display: block;
    margin-bottom: 8px;
    font-size: 14px;
    font-weight: 500;
    color: #374151;
  }

  .form-section label.required::after {
    content: ' *';
    color: #ef4444;
  }

  .action-buttons {
    display: flex;
    gap: 12px;
  }

  .action-btn {
    flex: 1;
    padding: 12px;
    border: 2px solid #e5e7eb;
    background: white;
    border-radius: 8px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
    color: #374151;
    transition: all 0.2s;
  }

  .action-btn:hover {
    border-color: #2563eb;
    color: #2563eb;
  }

  .action-btn.active {
    background: #2563eb;
    border-color: #2563eb;
    color: white;
  }

  .form-select,
  .form-textarea {
    width: 100%;
    padding: 10px 14px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 14px;
    outline: none;
    transition: border-color 0.2s, box-shadow 0.2s;
    font-family: inherit;
  }

  .form-select:focus,
  .form-textarea:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
  }

  .form-textarea {
    resize: vertical;
  }

  .selected-info {
    padding: 12px 16px;
    background: #eff6ff;
    border-radius: 6px;
    margin-bottom: 16px;
    font-size: 14px;
    color: #1e40af;
  }

  .submit-btn {
    width: 100%;
    padding: 12px;
    font-size: 16px;
  }

  .results-section {
    grid-column: 1 / -1;
    background: white;
    border-radius: 8px;
    padding: 24px;
  }

  .results-section h3 {
    margin: 0 0 16px 0;
    font-size: 18px;
    font-weight: 600;
    color: #111827;
  }

  .results-summary {
    display: flex;
    gap: 24px;
    margin-bottom: 16px;
    padding-bottom: 16px;
    border-bottom: 1px solid #e5e7eb;
    flex-wrap: wrap;
  }

  .total-count {
    color: #374151;
    font-weight: 600;
  }

  .success-count {
    color: #22c55e;
    font-weight: 600;
  }

  .fail-count {
    color: #ef4444;
    font-weight: 600;
  }

  .results-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-height: 400px;
    overflow-y: auto;
  }

  .result-item {
    padding: 12px 16px;
    border-radius: 6px;
    border-left: 4px solid;
  }

  .result-item.success {
    background: #f0fdf4;
    border-color: #22c55e;
  }

  .result-item.fail {
    background: #fef2f2;
    border-color: #ef4444;
  }

  .result-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .record-id {
    font-family: monospace;
    color: #374151;
    font-weight: 500;
  }

  .result-status {
    font-weight: 600;
  }

  .result-item.success .result-status {
    color: #166534;
  }

  .result-item.fail .result-status {
    color: #991b1b;
  }

  .error-detail {
    margin: 8px 0 0 0;
    font-size: 13px;
    color: #dc2626;
  }

  .records-section {
    background: white;
    border-radius: 8px;
    padding: 24px;
  }

  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
  }

  .section-header h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
    color: #111827;
  }

  .select-all {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    color: #374151;
    cursor: pointer;
  }

  .select-all input {
    width: 16px;
    height: 16px;
  }

  .loading,
  .empty-state {
    text-align: center;
    padding: 40px 20px;
    color: #9ca3af;
  }

  .records-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-height: calc(100vh - 400px);
    overflow-y: auto;
  }

  .record-card {
    display: flex;
    gap: 12px;
    padding: 16px;
    border: 2px solid #e5e7eb;
    border-radius: 8px;
    cursor: pointer;
    transition: all 0.2s;
  }

  .record-card:hover {
    border-color: #d1d5db;
  }

  .record-card.selected {
    border-color: #2563eb;
    background: #eff6ff;
  }

  .record-card.overdue {
    background: #fef2f2;
    border-color: #fecaca;
  }

  .record-card.overdue.selected {
    border-color: #dc2626;
    background: #fee2e2;
  }

  .record-checkbox {
    display: flex;
    align-items: flex-start;
    padding-top: 2px;
  }

  .record-checkbox input {
    width: 18px;
    height: 18px;
    cursor: pointer;
  }

  .record-info {
    flex: 1;
    cursor: pointer;
  }

  .record-main {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 8px;
    flex-wrap: wrap;
  }

  .record-id {
    font-family: monospace;
    color: #6b7280;
    font-size: 13px;
  }

  .patient-name {
    font-weight: 600;
    color: #111827;
  }

  .status-badge {
    display: inline-block;
    padding: 4px 12px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 500;
  }

  .status-pending {
    background: #fff7ed;
    color: #c2410c;
  }

  .overdue-tag {
    background: #fee2e2;
    color: #dc2626;
    padding: 2px 8px;
    border-radius: 10px;
    font-size: 10px;
    font-weight: 500;
  }

  .anomaly-tag {
    background: #fef3c7;
    color: #92400e;
    padding: 2px 8px;
    border-radius: 10px;
    font-size: 10px;
    font-weight: 500;
  }

  .record-details {
    display: flex;
    gap: 24px;
    font-size: 13px;
    color: #6b7280;
    flex-wrap: wrap;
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

  .btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-primary {
    background: #2563eb;
    color: white;
  }

  .btn-primary:hover:not(:disabled) {
    background: #1d4ed8;
  }

  @media (max-width: 1024px) {
    .process-container {
      grid-template-columns: 1fr;
    }
    
    .process-form {
      position: static;
    }
    
    .records-list {
      max-height: 400px;
    }
  }
</style>
