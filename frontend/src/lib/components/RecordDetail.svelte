<script>
  import { onMount } from 'svelte';
  import { records } from '../stores/records';
  import { auth } from '../stores/auth';
  import { STATUS_LABELS, RECORD_STATUS, canEditDraft, canSubmitForReview, canReview, canArchive, ROLE_LABELS } from '../utils/role';
  import { formatDate, getDueStatus } from '../utils/date';
  import ProcessForm from './ProcessForm.svelte';
  import AuditTrail from './AuditTrail.svelte';
  import { goto } from '$app/navigation';

  export let recordId;

  let showProcessForm = false;
  let currentAction = '';
  let activeTab = 'info';

  const tabs = [
    { key: 'info', label: '基本信息' },
    { key: 'attachments', label: '附件证据' },
    { key: 'process', label: '处理记录' },
    { key: 'audit', label: '审计轨迹' }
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

  const openProcessForm = (action) => {
    currentAction = action;
    showProcessForm = true;
  };

  const handleProcessSuccess = () => {
    showProcessForm = false;
    records.fetchRecordDetail(recordId);
    records.fetchRecords();
  };

  const handleProcessClose = () => {
    showProcessForm = false;
  };

  const goBack = () => {
    goto('/records');
  };

  const getActionLabel = (action) => {
    const labels = {
      'create': '创建',
      'submit': '提交复核',
      'verify': '核验通过',
      'reject': '退回补正',
      'archive': '归档',
      'return': '退回补正',
      'anomaly_mark': '标记异常'
    };
    return labels[action] || action;
  };

  const getEvidenceTypeLabel = (type) => {
    const labels = {
      'registration': '登记材料',
      'verification': '核验材料',
      'review': '复核材料'
    };
    return labels[type] || type;
  };

  onMount(() => {
    if (recordId) {
      records.fetchRecordDetail(recordId);
    }
  });

  $: record = $records.detail;
  $: loading = $records.loading;
  $: error = $records.error;
  $: currentUser = $auth.user;
</script>

<div class="record-detail">
  <div class="detail-header">
    <button class="back-btn" on:click={goBack}>
      ← 返回列表
    </button>
    {#if record}
      <div class="header-actions">
        {#if currentUser && canEditDraft(currentUser.role, record.status)}
          <button class="btn btn-primary" on:click={() => goto(`/records/${record.id}/edit`)}>
            编辑
          </button>
        {/if}
        {#if currentUser && canSubmitForReview(currentUser.role, record.status)}
          <button class="btn btn-warning" on:click={() => openProcessForm('submit')}>
            提交复核
          </button>
        {/if}
        {#if currentUser && canReview(currentUser.role, record.status)}
          <button class="btn btn-success" on:click={() => openProcessForm('verify')}>
            核验通过
          </button>
          <button class="btn btn-danger" on:click={() => openProcessForm('reject')}>
            退回补正
          </button>
        {/if}
        {#if currentUser && canArchive(currentUser.role, record.status)}
          <button class="btn btn-success" on:click={() => openProcessForm('archive')}>
            归档
          </button>
          <button class="btn btn-warning" on:click={() => openProcessForm('return')}>
            退回补正
          </button>
        {/if}
      </div>
    {/if}
  </div>

  {#if error}
    <div class="error-message">{error}</div>
  {/if}

  {#if loading}
    <div class="loading">加载中...</div>
  {:else if !record}
    <div class="empty-state">记录不存在</div>
  {:else}
    <div class="detail-content">
      <div class="detail-summary">
        <div class="summary-row">
          <div class="summary-item">
            <span class="label">记录号</span>
            <span class="value">{record.record_no}</span>
          </div>
          <div class="summary-item">
            <span class="label">状态</span>
            <span class="status-badge {statusClass(record.status)}">
              {STATUS_LABELS[record.status] || record.status}
            </span>
            {#if record.is_overdue}
              <span class="overdue-badge">已逾期</span>
            {/if}
            {#if record.anomaly_reason}
              <span class="anomaly-badge">异常</span>
            {/if}
          </div>
          <div class="summary-item">
            <span class="label">版本</span>
            <span class="value">v{record.version}</span>
          </div>
          <div class="summary-item">
            <span class="label">创建时间</span>
            <span class="value">{formatDate(record.created_at)}</span>
          </div>
        </div>
        {#if record.anomaly_reason}
          <div class="anomaly-alert">
            <span class="anomaly-icon">⚠</span>
            <div>
              <p class="anomaly-title">存在异常，需要补正</p>
              <p class="anomaly-reason">异常原因：{record.anomaly_reason}</p>
              {#if record.anomaly_handler_role}
                <p class="anomaly-handler">处理责任人：{ROLE_LABELS[record.anomaly_handler_role] || record.anomaly_handler_role}</p>
              {/if}
            </div>
          </div>
        {/if}
      </div>

      <div class="tabs">
        {#each tabs as tab}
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
              <div class="info-card">
                <h4>患者信息</h4>
                <div class="info-row">
                  <span class="label">患者姓名</span>
                  <span class="value">{record.patient_name || '-'}</span>
                </div>
                <div class="info-row">
                  <span class="label">身份证号</span>
                  <span class="value">{record.patient_id_card || '-'}</span>
                </div>
              </div>

              <div class="info-card">
                <h4>检查信息</h4>
                <div class="info-row">
                  <span class="label">检查类型</span>
                  <span class="value">{record.examination_type || '-'}</span>
                </div>
                <div class="info-row">
                  <span class="label">创建人</span>
                  <span class="value">{record.created_by_name || '-'}</span>
                </div>
                <div class="info-row">
                  <span class="label">当前处理人</span>
                  <span class="value">{record.handler_name || '-'}</span>
                </div>
                <div class="info-row">
                  <span class="label">截止日期</span>
                  <span class="value {dueStatusClass(record.deadline)}">
                    {formatDate(record.deadline, 'YYYY-MM-DD')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        {/if}

        {#if activeTab === 'attachments'}
          <div class="attachments-section">
            {#if record.attachments && record.attachments.length > 0}
              <div class="attachments-grid">
                {#each record.attachments as attachment (attachment.id)}
                  <div class="attachment-card">
                    <div class="attachment-icon">
                      {attachment.file_type?.startsWith('image/') ? '🖼️' : '📄'}
                    </div>
                    <div class="attachment-info">
                      <span class="attachment-name">{attachment.file_name}</span>
                      <span class="attachment-type">
                        {getEvidenceTypeLabel(attachment.evidence_type)}
                      </span>
                      <span class="attachment-meta">
                        上传者: {attachment.uploader_name || '-'} · {formatDate(attachment.uploaded_at, 'MM-DD HH:mm')}
                      </span>
                    </div>
                  </div>
                {/each}
              </div>
            {:else}
              <div class="empty-state">暂无附件证据</div>
            {/if}
          </div>
        {/if}

        {#if activeTab === 'process'}
          <div class="process-section">
            {#if record.processingHistory && record.processingHistory.length > 0}
              <div class="process-timeline">
                {#each record.processingHistory as process (process.id)}
                  <div class="process-item">
                    <div class="process-dot"></div>
                    <div class="process-content">
                      <div class="process-header">
                        <span class="process-action">{getActionLabel(process.action)}</span>
                        <span class="process-time">{formatDate(process.created_at)}</span>
                      </div>
                      <div class="process-body">
                        <p>处理人: {process.operator_name} ({ROLE_LABELS[process.operator_role] || process.operator_role})</p>
                        {#if process.remark}
                          <p>备注: {process.remark}</p>
                        {/if}
                        {#if process.anomaly_reason}
                          <p class="anomaly">异常原因: {process.anomaly_reason}</p>
                        {/if}
                        {#if process.from_status !== process.to_status}
                          <p class="status-change">
                            状态变更: {STATUS_LABELS[process.from_status] || process.from_status} → {STATUS_LABELS[process.to_status] || process.to_status}
                          </p>
                        {/if}
                      </div>
                    </div>
                  </div>
                {/each}
              </div>
            {:else}
              <div class="empty-state">暂无处理记录</div>
            {/if}
          </div>
        {/if}

        {#if activeTab === 'audit'}
          <AuditTrail recordId={recordId} />
        {/if}
      </div>
    </div>
  {/if}

  <ProcessForm
    recordId={recordId}
    action={currentAction}
    record={record}
    show={showProcessForm}
    on:success={handleProcessSuccess}
    on:close={handleProcessClose}
  />
</div>

<style>
  .record-detail {
    padding: 20px;
  }

  .detail-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 24px;
  }

  .back-btn {
    background: none;
    border: none;
    color: #2563eb;
    font-size: 14px;
    cursor: pointer;
    padding: 8px 12px;
    border-radius: 6px;
    transition: background 0.2s;
  }

  .back-btn:hover {
    background: #eff6ff;
  }

  .header-actions {
    display: flex;
    gap: 12px;
  }

  .error-message {
    background: #fef2f2;
    color: #dc2626;
    padding: 12px 16px;
    border-radius: 6px;
    margin-bottom: 16px;
  }

  .loading,
  .empty-state {
    text-align: center;
    padding: 60px 20px;
    color: #9ca3af;
  }

  .detail-summary {
    background: white;
    border-radius: 8px;
    padding: 20px;
    margin-bottom: 20px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }

  .summary-row {
    display: flex;
    gap: 40px;
    flex-wrap: wrap;
  }

  .summary-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .summary-item .label {
    font-size: 12px;
    color: #6b7280;
  }

  .summary-item .value {
    font-size: 18px;
    font-weight: 600;
    color: #111827;
  }

  .status-badge {
    display: inline-block;
    padding: 6px 16px;
    border-radius: 16px;
    font-size: 14px;
    font-weight: 500;
    margin-right: 6px;
  }

  .overdue-badge {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 10px;
    font-size: 12px;
    font-weight: 500;
    background: #fee2e2;
    color: #dc2626;
    margin-right: 6px;
  }

  .anomaly-badge {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 10px;
    font-size: 12px;
    font-weight: 500;
    background: #fef3c7;
    color: #92400e;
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

  .anomaly-alert {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    background: #fef3c7;
    border: 1px solid #fde68a;
    padding: 16px;
    border-radius: 8px;
    margin-top: 16px;
  }

  .anomaly-icon {
    font-size: 24px;
    color: #d97706;
  }

  .anomaly-title {
    margin: 0 0 4px 0;
    font-weight: 600;
    color: #92400e;
  }

  .anomaly-reason,
  .anomaly-handler {
    margin: 2px 0;
    font-size: 14px;
    color: #78350f;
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
    transition: all 0.2s;
  }

  .tab-btn:hover {
    color: #374151;
  }

  .tab-btn.active {
    color: #2563eb;
    border-bottom-color: #2563eb;
  }

  .info-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 20px;
  }

  .info-card {
    background: white;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }

  .info-card h4 {
    margin: 0 0 16px 0;
    font-size: 16px;
    font-weight: 600;
    color: #111827;
    padding-bottom: 8px;
    border-bottom: 1px solid #e5e7eb;
  }

  .info-row {
    display: flex;
    justify-content: space-between;
    margin-bottom: 12px;
    font-size: 14px;
  }

  .info-row:last-child {
    margin-bottom: 0;
  }

  .info-row .label {
    color: #6b7280;
  }

  .info-row .value {
    color: #374151;
    font-weight: 500;
  }

  .info-row .value.due-warning {
    color: #ca8a04;
  }

  .info-row .value.due-overdue {
    color: #dc2626;
  }

  .attachments-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 16px;
  }

  .attachment-card {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 16px;
    background: white;
    border-radius: 8px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }

  .attachment-icon {
    font-size: 32px;
    width: 48px;
    height: 48px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f9fafb;
    border-radius: 8px;
  }

  .attachment-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .attachment-name {
    font-size: 14px;
    color: #111827;
    font-weight: 500;
  }

  .attachment-type {
    font-size: 12px;
    color: #2563eb;
    background: #eff6ff;
    padding: 2px 8px;
    border-radius: 4px;
    width: fit-content;
  }

  .attachment-meta {
    font-size: 12px;
    color: #6b7280;
  }

  .process-timeline {
    position: relative;
    padding-left: 24px;
  }

  .process-timeline::before {
    content: '';
    position: absolute;
    left: 8px;
    top: 8px;
    bottom: 8px;
    width: 2px;
    background: #e5e7eb;
  }

  .process-item {
    position: relative;
    margin-bottom: 20px;
  }

  .process-item:last-child {
    margin-bottom: 0;
  }

  .process-dot {
    position: absolute;
    left: -24px;
    top: 4px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #2563eb;
    border: 2px solid white;
    box-shadow: 0 0 0 2px #2563eb;
  }

  .process-content {
    background: white;
    border-radius: 8px;
    padding: 16px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }

  .process-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .process-action {
    font-weight: 600;
    color: #2563eb;
    font-size: 14px;
  }

  .process-time {
    font-size: 12px;
    color: #6b7280;
  }

  .process-body p {
    margin: 4px 0;
    font-size: 14px;
    color: #374151;
  }

  .process-body .anomaly {
    color: #dc2626;
    background: #fef2f2;
    padding: 8px 12px;
    border-radius: 4px;
    margin-top: 8px !important;
  }

  .process-body .status-change {
    color: #6b7280;
    font-size: 13px;
    margin-top: 8px;
  }

  .btn {
    padding: 8px 16px;
    border: none;
    border-radius: 6px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn:hover {
    opacity: 0.8;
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

  @media (max-width: 768px) {
    .summary-row {
      flex-direction: column;
      gap: 16px;
    }
    
    .info-grid {
      grid-template-columns: 1fr;
    }
    
    .header-actions {
      flex-wrap: wrap;
    }
  }
</style>
