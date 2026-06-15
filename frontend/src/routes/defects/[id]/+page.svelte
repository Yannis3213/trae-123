<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { 
    getDefectDetail, 
    getCurrentUser, 
    submitReview,
    processDefect,
    archiveDefect,
    statusLabels, 
    severityLabels,
    warningLabels 
  } from '$lib/api';

  let user = null;
  let defect = null;
  let loading = true;

  let showCorrectionModal = false;
  let correctionRemark = '';
  let submitting = false;

  let showProcessModal = false;
  let processResult = 'pass';
  let processRemark = '';
  let processing = false;

  let showArchiveModal = false;
  let archiveResult = 'pass';
  let archiveRemark = '';
  let archiving = false;

  const operatorNameMap = {
    'zhujun': '朱骏（项目助理）',
    'chenggong': '程功（开发负责人）',
    'mengxiang': '孟翔（交付经理）'
  };

  function getOperatorDisplayName(op) {
    return operatorNameMap[op] || op;
  }

  onMount(() => {
    user = getCurrentUser();
    const id = $page.params.id;
    if (id) {
      loadDetail(id);
    }
  });

  async function loadDetail(id) {
    loading = true;
    try {
      const result = await getDefectDetail(id);
      if (result.success) {
        defect = result.data;
      }
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  function goBack() {
    goto('/defects');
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

  function canSubmitReview() {
    return user?.role === 'registrar' && defect?.status === 'pending_correction';
  }

  function canProcess() {
    return user?.role === 'auditor' && defect?.status === 'reviewing' && defect?.current_handler === 'chenggong';
  }

  function canArchive() {
    return user?.role === 'reviewer' && defect?.status === 'reviewing' && defect?.current_handler === 'mengxiang';
  }

  function isCompleted() {
    return defect?.status === 'completed';
  }

  function openSubmitModal() {
    correctionRemark = '';
    showCorrectionModal = true;
  }

  async function handleSubmitReview() {
    if (!user || !defect) return;
    
    submitting = true;
    try {
      const result = await submitReview(defect.id, user.username, correctionRemark);
      if (result.success) {
        showCorrectionModal = false;
        loadDetail(defect.id);
      }
    } catch (e) {
      alert(e.message);
    } finally {
      submitting = false;
    }
  }

  function openProcessModal() {
    processResult = 'pass';
    processRemark = '';
    showProcessModal = true;
  }

  async function handleProcess() {
    if (!user || !defect) return;
    
    processing = true;
    try {
      const result = await processDefect(defect.id, user.username, processResult, processRemark);
      if (result.success) {
        showProcessModal = false;
        loadDetail(defect.id);
      }
    } catch (e) {
      alert(e.message);
    } finally {
      processing = false;
    }
  }

  function openArchiveModal() {
    archiveResult = 'pass';
    archiveRemark = '';
    showArchiveModal = true;
  }

  async function handleArchive() {
    if (!user || !defect) return;
    
    archiving = true;
    try {
      const result = await archiveDefect(defect.id, user.username, archiveResult, archiveRemark);
      if (result.success) {
        showArchiveModal = false;
        loadDetail(defect.id);
      }
    } catch (e) {
      alert(e.message);
    } finally {
      archiving = false;
    }
  }

  function formatDate(dateStr) {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('zh-CN');
  }
</script>

<div class="detail-page">
  <div class="detail-header">
    <button class="back-btn" on:click={goBack}>← 返回列表</button>
    <div class="header-actions">
      {#if canSubmitReview()}
        <button class="btn btn-success" on:click={openSubmitModal}>补正完成，提交审核</button>
      {/if}
      {#if canProcess()}
        <button class="btn btn-primary" on:click={openProcessModal}>办理完成</button>
      {/if}
      {#if canArchive()}
        <button class="btn btn-success" on:click={openArchiveModal}>复核归档</button>
      {/if}
      {#if isCompleted()}
        <span class="completed-badge">已办结归档</span>
      {/if}
    </div>
  </div>

  {#if loading}
    <div class="loading">加载中...</div>
  {:else if !defect}
    <div class="empty">缺陷处理单不存在</div>
  {:else}
    <div class="detail-content">
      <div class="detail-card">
        <div class="card-header">
          <div class="defect-title">
            <span class="defect-no">{defect.defect_no}</span>
            <h2>{defect.title}</h2>
          </div>
          <div class="status-section">
            <span class="status-tag {getStatusClass(defect.status)}">
              {statusLabels[defect.status]}
            </span>
            <span class="version-badge">v{defect.version}</span>
          </div>
        </div>

        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">严重程度</span>
            <span class="severity-tag {getSeverityClass(defect.severity)}">
              {severityLabels[defect.severity]}
            </span>
          </div>
          <div class="info-item">
            <span class="info-label">所属模块</span>
            <span class="info-value">{defect.module || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">预警等级</span>
            <span class="warning-tag {getWarningClass(defect.warning_level)}">
              {warningLabels[defect.warning_level]}
            </span>
          </div>
          <div class="info-item">
            <span class="info-label">责任人</span>
            <span class="info-value">{defect.responsible_person || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">提交人</span>
            <span class="info-value">{defect.submitter}</span>
          </div>
          <div class="info-item">
            <span class="info-label">当前处理人</span>
            <span class="info-value">{defect.current_handler}</span>
          </div>
          <div class="info-item">
            <span class="info-label">提交时间</span>
            <span class="info-value">{formatDate(defect.submit_time)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">截止日期</span>
            <span class="info-value">{defect.due_date || '-'}</span>
          </div>
          {#if defect.archive_handler}
            <div class="info-item">
              <span class="info-label">归档处理人</span>
              <span class="info-value">{defect.archive_handler}</span>
            </div>
            <div class="info-item">
              <span class="info-label">归档时间</span>
              <span class="info-value">{formatDate(defect.archive_time)}</span>
            </div>
          {/if}
        </div>
      </div>

      <div class="detail-card">
        <h3 class="card-title">缺陷描述</h3>
        <div class="description-text">
          {defect.description || '暂无描述'}
        </div>
      </div>

      <div class="detail-card">
        <h3 class="card-title">审计备注</h3>
        <div class="audit-remark">
          {defect.audit_remark || '暂无备注'}
        </div>
      </div>

      <div class="detail-card">
        <h3 class="card-title">审计轨迹</h3>
        <div class="audit-trail">
          {#each defect.audits as audit, index}
            <div class="audit-item">
              <div class="audit-timeline">
                <div class="timeline-dot {index === defect.audits.length - 1 ? 'current' : ''}"></div>
                {#if index < defect.audits.length - 1}
                  <div class="timeline-line"></div>
                {/if}
              </div>
              <div class="audit-content">
                <div class="audit-header">
                  <span class="audit-action">{audit.action}</span>
                  <span class="audit-time">{formatDate(audit.created_at)}</span>
                </div>
                <div class="audit-meta">
                  <span class="audit-operator">操作人：{getOperatorDisplayName(audit.operator)}</span>
                  {#if audit.old_status && audit.new_status && audit.old_status !== audit.new_status}
                    <span class="status-transition">
                      {audit.old_status_label} → {audit.new_status_label}
                    </span>
                  {/if}
                  <span class="audit-version">版本 v{audit.version}</span>
                </div>
                {#if audit.remark}
                  <div class="audit-remark-text">{audit.remark}</div>
                {/if}
              </div>
            </div>
          {/each}
        </div>
      </div>
    </div>
  {/if}
</div>

{#if showCorrectionModal}
  <div class="modal-overlay" on:click={() => showCorrectionModal = false}>
    <div class="modal" on:click|stopPropagation>
      <div class="modal-header">
        <h3>补正完成，提交审核</h3>
        <button class="close-btn" on:click={() => showCorrectionModal = false}>×</button>
      </div>
      <div class="modal-body">
        <div class="form-item">
          <label>补正说明</label>
          <textarea 
            bind:value={correctionRemark} 
            rows="4"
            placeholder="请输入补正说明（选填）"
          ></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" on:click={() => showCorrectionModal = false}>取消</button>
        <button class="btn btn-success" disabled={submitting} on:click={handleSubmitReview}>
          {submitting ? '提交中...' : '提交审核'}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if showProcessModal}
  <div class="modal-overlay" on:click={() => showProcessModal = false}>
    <div class="modal" on:click|stopPropagation>
      <div class="modal-header">
        <h3>办理处理</h3>
        <button class="close-btn" on:click={() => showProcessModal = false}>×</button>
      </div>
      <div class="modal-body">
        <div class="form-item">
          <label>办理结果</label>
          <div class="radio-group">
            <label class="radio-item">
              <input type="radio" bind:group={processResult} value="pass" />
              <span>办理完成，提交复核归档</span>
            </label>
            <label class="radio-item">
              <input type="radio" bind:group={processResult} value="reject" />
              <span>驳回补正</span>
            </label>
          </div>
        </div>
        <div class="form-item">
          <label>办理说明</label>
          <textarea 
            bind:value={processRemark} 
            rows="4"
            placeholder="请输入办理说明"
          ></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" on:click={() => showProcessModal = false}>取消</button>
        <button 
          class="btn {processResult === 'pass' ? 'btn-primary' : 'btn-warning'}" 
          disabled={processing} 
          on:click={handleProcess}
        >
          {processing ? '处理中...' : '确认办理'}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if showArchiveModal}
  <div class="modal-overlay" on:click={() => showArchiveModal = false}>
    <div class="modal" on:click|stopPropagation>
      <div class="modal-header">
        <h3>复核归档</h3>
        <button class="close-btn" on:click={() => showArchiveModal = false}>×</button>
      </div>
      <div class="modal-body">
        <div class="form-item">
          <label>归档结果</label>
          <div class="radio-group">
            <label class="radio-item">
              <input type="radio" bind:group={archiveResult} value="pass" />
              <span>复核通过，完成归档</span>
            </label>
            <label class="radio-item">
              <input type="radio" bind:group={archiveResult} value="reject" />
              <span>打回重新办理</span>
            </label>
          </div>
        </div>
        <div class="form-item">
          <label>归档说明</label>
          <textarea 
            bind:value={archiveRemark} 
            rows="4"
            placeholder="请输入归档说明"
          ></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" on:click={() => showArchiveModal = false}>取消</button>
        <button 
          class="btn {archiveResult === 'pass' ? 'btn-success' : 'btn-warning'}" 
          disabled={archiving} 
          on:click={handleArchive}
        >
          {archiving ? '处理中...' : '确认归档'}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .detail-page {
    max-width: 900px;
    margin: 0 auto;
  }

  .detail-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;
  }

  .back-btn {
    background: none;
    border: none;
    color: #3182ce;
    cursor: pointer;
    font-size: 14px;
    padding: 8px 0;
  }

  .back-btn:hover {
    text-decoration: underline;
  }

  .header-actions {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  .btn {
    padding: 8px 16px;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 14px;
    transition: all 0.2s;
  }

  .btn-primary { background: #3182ce; color: white; }
  .btn-primary:hover { background: #2c5282; }
  .btn-success { background: #38a169; color: white; }
  .btn-success:hover { background: #2f855a; }
  .btn-secondary { background: #e2e8f0; color: #2d3748; }
  .btn-secondary:hover { background: #cbd5e0; }
  .btn-warning { background: #dd6b20; color: white; }
  .btn-warning:hover { background: #c05621; }
  .btn:disabled { opacity: 0.5; cursor: not-allowed; }

  .completed-badge {
    padding: 6px 14px;
    background: #dcfce7;
    color: #15803d;
    border-radius: 16px;
    font-size: 13px;
    font-weight: 500;
  }

  .loading, .empty {
    text-align: center;
    padding: 60px;
    color: #718096;
    background: white;
    border-radius: 8px;
  }

  .detail-content {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .detail-card {
    background: white;
    border-radius: 8px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    padding: 24px;
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 20px;
    padding-bottom: 16px;
    border-bottom: 1px solid #e2e8f0;
  }

  .defect-title {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .defect-no {
    font-size: 14px;
    color: #3182ce;
    font-weight: 500;
  }

  .defect-title h2 {
    margin: 0;
    font-size: 20px;
    color: #1a365d;
  }

  .status-section {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .version-badge {
    padding: 4px 10px;
    background: #edf2f7;
    color: #4a5568;
    border-radius: 12px;
    font-size: 12px;
  }

  .info-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
  }

  .info-item {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .info-label {
    font-size: 13px;
    color: #718096;
  }

  .info-value {
    font-size: 14px;
    color: #2d3748;
  }

  .card-title {
    margin: 0 0 12px 0;
    font-size: 16px;
    color: #1a365d;
    font-weight: 600;
  }

  .description-text {
    padding: 16px;
    background: #f7fafc;
    border-radius: 6px;
    color: #2d3748;
    font-size: 14px;
    line-height: 1.6;
    white-space: pre-wrap;
  }

  .audit-remark {
    padding: 12px 16px;
    background: #fefce8;
    border-left: 3px solid #eab308;
    border-radius: 4px;
    color: #713f12;
    font-size: 14px;
  }

  .severity-tag, .status-tag, .warning-tag {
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

  .audit-trail {
    position: relative;
  }

  .audit-item {
    display: flex;
    gap: 16px;
    position: relative;
  }

  .audit-timeline {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 20px;
  }

  .timeline-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #cbd5e0;
    flex-shrink: 0;
  }

  .timeline-dot.current {
    background: #3182ce;
    box-shadow: 0 0 0 4px rgba(49, 130, 206, 0.2);
  }

  .timeline-line {
    width: 2px;
    flex: 1;
    background: #e2e8f0;
    min-height: 20px;
  }

  .audit-content {
    flex: 1;
    padding-bottom: 20px;
  }

  .audit-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 6px;
  }

  .audit-action {
    font-weight: 600;
    color: #2d3748;
    font-size: 14px;
  }

  .audit-time {
    font-size: 12px;
    color: #a0aec0;
  }

  .audit-meta {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    font-size: 12px;
    color: #718096;
    margin-bottom: 8px;
  }

  .status-transition {
    padding: 2px 8px;
    background: #edf2f7;
    border-radius: 10px;
  }

  .audit-remark-text {
    padding: 10px 12px;
    background: #f7fafc;
    border-radius: 4px;
    font-size: 13px;
    color: #4a5568;
  }

  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 20px;
  }

  .modal {
    background: white;
    border-radius: 8px;
    width: 100%;
    max-width: 480px;
    max-height: 90vh;
    display: flex;
    flex-direction: column;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 20px;
    border-bottom: 1px solid #e2e8f0;
  }

  .modal-header h3 {
    margin: 0;
    font-size: 18px;
    color: #1a365d;
  }

  .close-btn {
    background: none;
    border: none;
    font-size: 24px;
    cursor: pointer;
    color: #718096;
    line-height: 1;
  }

  .modal-body {
    padding: 20px;
    overflow-y: auto;
    flex: 1;
  }

  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    padding: 16px 20px;
    border-top: 1px solid #e2e8f0;
  }

  .form-item {
    margin-bottom: 16px;
  }

  .form-item label {
    display: block;
    margin-bottom: 8px;
    font-size: 14px;
    color: #2d3748;
    font-weight: 500;
  }

  .form-item textarea {
    width: 100%;
    padding: 10px 12px;
    border: 1px solid #e2e8f0;
    border-radius: 4px;
    font-size: 14px;
    box-sizing: border-box;
    resize: vertical;
    font-family: inherit;
  }

  .radio-group {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .radio-item {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    padding: 10px 12px;
    background: #f7fafc;
    border: 1px solid #e2e8f0;
    border-radius: 4px;
  }

  .radio-item input {
    margin: 0;
  }
</style>
