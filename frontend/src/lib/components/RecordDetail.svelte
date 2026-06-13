<script>
  import { onMount, onDestroy } from 'svelte';
  import { records } from '../stores/records';
  import { auth } from '../stores/auth';
  import { RECORD_STATUS, STATUS_LABELS, ROLE_LABELS } from '../utils/role';
  import { formatDate, getDueStatus, DUE_STATUS_LABELS } from '../utils/date';
  import ProcessForm from './ProcessForm.svelte';
  import AuditTrail from './AuditTrail.svelte';

  export let recordId;

  let loading = true;
  let detail = null;
  let activeTab = 'info';
  let showProcessForm = false;
  let currentAction = '';
  let error = '';
  let message = '';

  const TABS = [
    { key: 'info', label: '基本信息' },
    { key: 'attachments', label: '附件证据' },
    { key: 'processing', label: '处理记录' },
    { key: 'audit', label: '审计轨迹' }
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

  const getNextExpectedRole = () => {
    if (!detail) return null;
    const status = detail.status;
    if (status === RECORD_STATUS.DRAFT) return 'optometrist';
    if (status === RECORD_STATUS.PENDING_REVIEW) {
      const history = detail.processingHistory || [];
      const lastProcessing = history.length > 0 ? history[history.length - 1] : null;
      if (lastProcessing && lastProcessing.operator_role === 'ophthalmologist' && lastProcessing.to_status === 'pending_review') {
        return 'operation_supervisor';
      }
      return 'ophthalmologist';
    }
    return null;
  };

  const canPerformAction = (action) => {
    if (!detail || !$auth.user) return false;
    const userRole = $auth.user.role;
    const status = detail.status;
    const expectedRole = getNextExpectedRole();

    if (action === 'submit') {
      return status === RECORD_STATUS.DRAFT && userRole === 'optometrist';
    }
    if (action === 'verify' || action === 'reject') {
      return status === RECORD_STATUS.PENDING_REVIEW && userRole === expectedRole && expectedRole === 'ophthalmologist';
    }
    if (action === 'archive' || action === 'return') {
      return status === RECORD_STATUS.PENDING_REVIEW && userRole === expectedRole && expectedRole === 'operation_supervisor';
    }
    return false;
  };

  const getAvailableActions = () => {
    const actions = [];
    if (canPerformAction('submit')) actions.push('submit');
    if (canPerformAction('verify')) actions.push('verify');
    if (canPerformAction('reject')) actions.push('reject');
    if (canPerformAction('archive')) actions.push('archive');
    if (canPerformAction('return')) actions.push('return');
    return actions;
  };

  const handleAction = (action) => {
    currentAction = action;
    showProcessForm = true;
  };

  const handleProcessSuccess = async () => {
    showProcessForm = false;
    message = '操作成功';
    setTimeout(() => { message = ''; }, 3000);
    await loadDetail();
    await records.fetchRecords();
    await records.fetchQueue();
  };

  const loadDetail = async () => {
    loading = true;
    error = '';
    try {
      const response = await records.fetchRecordDetail(recordId);
      detail = response.data || response;
    } catch (err) {
      error = err.message || '加载失败';
    } finally {
      loading = false;
    }
  };

  onMount(() => {
    loadDetail();
  });
</script>

{#if loading}
  <div class="loading">加载中...</div>
{:else if error}
  <div class="error-state">
    <p>{error}</p>
    <button class="btn btn-primary" on:click={loadDetail}>重新加载</button>
  </div>
{:else if detail}
  <div class="record-detail">
    <div class="detail-header">
      <div class="header-left">
        <h2 class="record-title">
          {detail.record_no} - {detail.patient_name}
        </h2>
        <div class="record-meta">
          <span class="status-badge" class:status-draft={detail.status === 'draft'} class:status-pending={detail.status === 'pending_review'} class:status-archived={detail.status === 'archived'}>{STATUS_LABELS[detail.status]}</span>
          {#if detail.is_overdue}
            <span class="status-badge overdue">已逾期</span>
          {/if}
          {#if detail.anomaly_reason}
            <span class="anomaly-tag">异常: {detail.anomaly_reason}</span>
          {/if}
        </div>
      </div>
      <div class="header-right">
        <span class="version-tag">版本 v{detail.version}</span>
        {#if getNextExpectedRole()}
          <span class="expected-role">
            下一步: {ROLE_LABELS[getNextExpectedRole()]}处理
          </span>
        {/if}
      </div>
    </div>

    {#if message}
      <div class="message-success">{message}</div>
    {/if}

    {#if detail.anomaly_reason}
      <div class="anomaly-alert">
        <div class="anomaly-title">⚠️ 异常提醒</div>
        <div class="anomaly-content">
          <div><strong>异常原因：</strong>{detail.anomaly_reason}</div>
          {#if detail.anomaly_handler_role}
            <div><strong>需要补正：</strong>{ROLE_LABELS[detail.anomaly_handler_role]}</div>
          {/if}
        </div>
      </div>
    {/if}

    <div class="action-bar">
      {#each getAvailableActions() as action}
        {#if action === 'submit'}
          <button class="btn btn-primary" on:click={() => handleAction(action)}>
            {getActionLabel(action)}
          </button>
        {:else if action === 'verify'}
          <button class="btn btn-success" on:click={() => handleAction(action)}>
            {getActionLabel(action)}
          </button>
        {:else if action === 'archive'}
          <button class="btn btn-secondary" on:click={() => handleAction(action)}>
            {getActionLabel(action)}
          </button>
        {:else if action === 'reject' || action === 'return'}
          <button class="btn btn-danger" on:click={() => handleAction(action)}>
            {getActionLabel(action)}
          </button>
        {/if}
      {/each}
      {#if getAvailableActions().length === 0 && detail.status !== RECORD_STATUS.ARCHIVED}
        <span class="no-action-hint">当前角色无需处理</span>
      {/if}
    </div>

    <div class="tabs">
      {#each TABS as tab}
        <button 
          class="tab-btn {activeTab === tab.key ? 'active' : ''}"
          on:click={() => activeTab = tab.key}
        >
          {tab.label}
        </button>
      {/each}
    </div>

    <div class="tab-content">
      {#if activeTab === 'info'}
        <div class="info-section">
          <div class="info-grid">
            <div class="info-item">
              <label>患者姓名</label>
              <span>{detail.patient_name}</span>
            </div>
            <div class="info-item">
              <label>身份证号</label>
              <span>{detail.patient_id_card}</span>
            </div>
            <div class="info-item">
              <label>检查类型</label>
              <span>{detail.examination_type}</span>
            </div>
            <div class="info-item">
              <label>当前状态</label>
              <span class="status-badge" class:status-draft={detail.status === 'draft'} class:status-pending={detail.status === 'pending_review'} class:status-archived={detail.status === 'archived'}>{STATUS_LABELS[detail.status]}</span>
            </div>
            <div class="info-item">
              <label>当前处理人</label>
              <span>{detail.handler_name || '-'}</span>
            </div>
            <div class="info-item">
              <label>创建人</label>
              <span>{detail.created_by_name || '-'}</span>
            </div>
            <div class="info-item">
              <label>截止日期</label>
              <span class:due-warning={getDueStatus(detail.deadline) === 'warning'} class:due-overdue={getDueStatus(detail.deadline) === 'overdue'}>
                {formatDate(detail.deadline)}
                {#if getDueStatus(detail.deadline) !== 'normal'}
                  <span class="due-tag">({DUE_STATUS_LABELS[getDueStatus(detail.deadline)]})</span>
                {/if}
              </span>
            </div>
            <div class="info-item">
              <label>创建时间</label>
              <span>{formatDate(detail.created_at)}</span>
            </div>
          </div>
        </div>
      {:else if activeTab === 'attachments'}
        <div class="attachments-section">
          {#if detail.attachments && detail.attachments.length > 0}
            <div class="attachment-list">
              {#each detail.attachments as file}
                <div class="attachment-item">
                  <span class="file-icon">{file.file_type?.startsWith('image/') ? '🖼️' : '📄'}</span>
                  <div class="file-info">
                    <span class="file-name">{file.file_name}</span>
                    <span class="file-meta">
                      {file.evidence_type === 'registration' ? '登记材料' : 
                       file.evidence_type === 'verification' ? '核验材料' : '复核材料'}
                      · {file.uploader_name} · {formatDate(file.created_at)}
                    </span>
                  </div>
                </div>
              {/each}
            </div>
          {:else}
            <div class="empty-state">暂无附件</div>
          {/if}
        </div>
      {:else if activeTab === 'processing'}
        <div class="processing-section">
          {#if detail.processingHistory && detail.processingHistory.length > 0}
            <div class="timeline">
              {#each detail.processingHistory as record}
                <div class="timeline-item">
                  <div class="timeline-dot"></div>
                  <div class="timeline-content">
                    <div class="timeline-header">
                      <span class="timeline-action">{getActionLabel(record.action)}</span>
                      <span class="timeline-status">
                        {STATUS_LABELS[record.from_status]} → {STATUS_LABELS[record.to_status]}
                      </span>
                    </div>
                    <div class="timeline-meta">
                      <span>{record.operator_name}</span>
                      <span>({ROLE_LABELS[record.operator_role]})</span>
                      <span>· {formatDate(record.created_at)}</span>
                    </div>
                    {#if record.remark}
                      <div class="timeline-remark">备注: {record.remark}</div>
                    {/if}
                    {#if record.anomaly_reason}
                      <div class="timeline-anomaly">异常: {record.anomaly_reason}</div>
                    {/if}
                  </div>
                </div>
              {/each}
            </div>
          {:else}
            <div class="empty-state">暂无处理记录</div>
          {/if}
        </div>
      {:else if activeTab === 'audit'}
        <AuditTrail recordId={detail.id} />
      {/if}
    </div>

    <ProcessForm 
      recordId={detail.id}
      action={currentAction}
      record={detail}
      show={showProcessForm}
      on:close={() => { showProcessForm = false; }}
      on:success={handleProcessSuccess}
    />
  </div>
{/if}

<style>
  .loading {
    text-align: center;
    padding: 40px;
    color: #6b7280;
  }

  .error-state {
    text-align: center;
    padding: 40px;
    color: #dc2626;
  }

  .record-detail {
    background: white;
    border-radius: 12px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  .detail-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 24px;
    border-bottom: 1px solid #e5e7eb;
  }

  .header-left {
    flex: 1;
  }

  .record-title {
    margin: 0 0 12px 0;
    font-size: 22px;
    font-weight: 600;
    color: #111827;
  }

  .record-meta {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .status-badge {
    display: inline-block;
    padding: 4px 12px;
    border-radius: 20px;
    font-size: 13px;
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

  .status-badge.overdue {
    background: #fee2e2;
    color: #991b1b;
  }

  .anomaly-tag {
    background: #fef2f2;
    color: #dc2626;
    padding: 4px 12px;
    border-radius: 20px;
    font-size: 13px;
  }

  .header-right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
  }

  .version-tag {
    background: #f3f4f6;
    color: #6b7280;
    padding: 4px 10px;
    border-radius: 4px;
    font-size: 12px;
  }

  .expected-role {
    color: #2563eb;
    font-size: 13px;
    font-weight: 500;
  }

  .message-success {
    margin: 0 24px;
    padding: 12px 16px;
    background: #d1fae5;
    color: #065f46;
    border-radius: 6px;
    margin-bottom: 16px;
  }

  .anomaly-alert {
    margin: 0 24px 16px;
    padding: 16px;
    background: #fff7ed;
    border: 1px solid #fed7aa;
    border-radius: 8px;
  }

  .anomaly-title {
    font-weight: 600;
    color: #9a3412;
    margin-bottom: 8px;
  }

  .anomaly-content {
    color: #78350f;
    font-size: 14px;
    line-height: 1.6;
  }

  .action-bar {
    padding: 16px 24px;
    border-bottom: 1px solid #e5e7eb;
    display: flex;
    gap: 12px;
    align-items: center;
    flex-wrap: wrap;
  }

  .no-action-hint {
    color: #9ca3af;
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

  .btn-success {
    background: #059669;
    color: white;
  }

  .btn-success:hover {
    background: #047857;
  }

  .btn-secondary {
    background: #4b5563;
    color: white;
  }

  .btn-secondary:hover {
    background: #374151;
  }

  .btn-danger {
    background: #dc2626;
    color: white;
  }

  .btn-danger:hover {
    background: #b91c1c;
  }

  .tabs {
    display: flex;
    border-bottom: 1px solid #e5e7eb;
    padding: 0 24px;
  }

  .tab-btn {
    padding: 14px 20px;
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

  .tab-content {
    padding: 24px;
  }

  .info-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 20px;
  }

  .info-item {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .info-item label {
    font-size: 13px;
    color: #6b7280;
    font-weight: 500;
  }

  .info-item span {
    font-size: 15px;
    color: #111827;
  }

  .due-warning {
    color: #d97706 !important;
  }

  .due-overdue {
    color: #dc2626 !important;
  }

  .due-tag {
    font-size: 12px;
    margin-left: 4px;
  }

  .attachment-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .attachment-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    background: #f9fafb;
    border-radius: 8px;
  }

  .file-icon {
    font-size: 24px;
  }

  .file-info {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
  }

  .file-name {
    font-size: 14px;
    color: #111827;
    font-weight: 500;
  }

  .file-meta {
    font-size: 12px;
    color: #6b7280;
  }

  .empty-state {
    text-align: center;
    padding: 40px;
    color: #9ca3af;
  }

  .timeline {
    position: relative;
    padding-left: 24px;
  }

  .timeline::before {
    content: '';
    position: absolute;
    left: 7px;
    top: 8px;
    bottom: 8px;
    width: 2px;
    background: #e5e7eb;
  }

  .timeline-item {
    position: relative;
    padding-bottom: 24px;
  }

  .timeline-item:last-child {
    padding-bottom: 0;
  }

  .timeline-dot {
    position: absolute;
    left: -24px;
    top: 6px;
    width: 16px;
    height: 16px;
    background: #2563eb;
    border: 3px solid white;
    border-radius: 50%;
    box-shadow: 0 0 0 1px #2563eb;
  }

  .timeline-content {
    background: #f9fafb;
    padding: 12px 16px;
    border-radius: 8px;
  }

  .timeline-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
  }

  .timeline-action {
    font-weight: 600;
    color: #111827;
    font-size: 14px;
  }

  .timeline-status {
    font-size: 12px;
    color: #6b7280;
  }

  .timeline-meta {
    font-size: 12px;
    color: #6b7280;
    display: flex;
    gap: 4px;
  }

  .timeline-remark {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid #e5e7eb;
    font-size: 13px;
    color: #4b5563;
  }

  .timeline-anomaly {
    margin-top: 8px;
    font-size: 13px;
    color: #dc2626;
  }
</style>
