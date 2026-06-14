<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount, onDestroy } from 'svelte';
  import { userStore } from '$lib/stores';
  import {
    getInspectionDetail,
    submitForSupervisor,
    supervisorReview,
    reviewerArchive,
    updateInspection,
    addAttachment,
    addAuditNote
  } from '$lib/utils/api';
  import {
    statusDisplayNames,
    statusColors,
    roleDisplayNames
  } from '$lib/types';
  import type {
    InspectionDetail,
    MaterialInspection,
    Role
  } from '$lib/types';

  let currentUser: typeof userStore;
  let detail: InspectionDetail | null = null;
  let loading = true;
  let error = '';
  let showEditForm = false;
  let showAuditForm = false;
  let showAttachmentForm = false;

  let editForm = {
    material_name: '',
    material_spec: '',
    quantity: 0,
    supplier: '',
    project_name: '',
    remarks: '',
    deadline: ''
  };

  let auditForm = {
    content: '',
    note_type: 'manual'
  };

  let attachmentForm = {
    file_name: '',
    file_type: '',
    file_size: 0,
    evidence_type: ''
  };

  let opinionInput = '';
  let processing = false;
  let refreshTimer: number | null = null;

  $: id = $page.params.id;

  async function loadDetail() {
    loading = true;
    error = '';
    try {
      if (!id) {
        error = '无效的报验单ID';
        return;
      }
      const res = await getInspectionDetail(id);
      if (res.success && res.data) {
        detail = res.data;
        editForm = {
          material_name: detail.inspection.material_name,
          material_spec: detail.inspection.material_spec,
          quantity: detail.inspection.quantity,
          supplier: detail.inspection.supplier,
          project_name: detail.inspection.project_name,
          remarks: detail.inspection.remarks || '',
          deadline: detail.inspection.deadline
            ? new Date(detail.inspection.deadline).toISOString().slice(0, 16)
            : ''
        };
      } else {
        error = res.message;
      }
    } catch (e) {
      error = '加载失败，请检查网络';
    } finally {
      loading = false;
    }
  }

  function canEdit(): boolean {
    if (!detail || !$userStore) return false;
    const status = detail.inspection.status;
    const role = $userStore.role;
    return (
      (status === 'draft' || status === 'returned_for_correction') &&
      role === 'registrar' &&
      (detail.inspection.created_by === $userStore.id ||
        detail.inspection.current_handler_id === $userStore.id)
    );
  }

  function canSubmit(): boolean {
    if (!detail || !$userStore) return false;
    const status = detail.inspection.status;
    const role = $userStore.role;
    return (
      (status === 'draft' || status === 'returned_for_correction') &&
      role === 'registrar' &&
      (detail.inspection.created_by === $userStore.id ||
        detail.inspection.current_handler_id === $userStore.id)
    );
  }

  function canReview(): boolean {
    if (!detail || !$userStore) return false;
    return (
      detail.inspection.status === 'pending_supervisor' &&
      $userStore.role === 'supervisor' &&
      detail.inspection.current_handler_id === $userStore.id
    );
  }

  function canArchive(): boolean {
    if (!detail || !$userStore) return false;
    return (
      detail.inspection.status === 'pending_review' &&
      $userStore.role === 'reviewer' &&
      detail.inspection.current_handler_id === $userStore.id
    );
  }

  function canAddAttachment(): boolean {
    if (!detail || !$userStore) return false;
    const status = detail.inspection.status;
    const role = $userStore.role;
    if (role === 'registrar') {
      return status === 'draft' || status === 'returned_for_correction';
    }
    if (role === 'supervisor') {
      return status === 'pending_supervisor';
    }
    return false;
  }

  async function handleSubmit() {
    if (!detail || processing) return;
    processing = true;
    try {
      const res = await submitForSupervisor(
        detail.inspection.id,
        detail.inspection.version,
        opinionInput || '提交审核'
      );
      if (res.success && res.data) {
        opinionInput = '';
        await loadDetail();
      } else {
        alert(res.message);
      }
    } finally {
      processing = false;
    }
  }

  async function handleApprove() {
    if (!detail || processing) return;
    if (!opinionInput.trim()) {
      alert('请填写审核意见');
      return;
    }
    processing = true;
    try {
      const res = await supervisorReview(
        detail.inspection.id,
        detail.inspection.version,
        true,
        opinionInput
      );
      if (res.success && res.data) {
        opinionInput = '';
        await loadDetail();
      } else {
        alert(res.message);
      }
    } finally {
      processing = false;
    }
  }

  async function handleReturn() {
    if (!detail || processing) return;
    if (!opinionInput.trim()) {
      alert('请填写退回原因');
      return;
    }
    processing = true;
    try {
      const res = await supervisorReview(
        detail.inspection.id,
        detail.inspection.version,
        false,
        opinionInput
      );
      if (res.success && res.data) {
        opinionInput = '';
        await loadDetail();
      } else {
        alert(res.message);
      }
    } finally {
      processing = false;
    }
  }

  async function handleArchive() {
    if (!detail || processing) return;
    if (!opinionInput.trim()) {
      alert('请填写复核意见');
      return;
    }
    processing = true;
    try {
      const res = await reviewerArchive(
        detail.inspection.id,
        detail.inspection.version,
        opinionInput
      );
      if (res.success && res.data) {
        opinionInput = '';
        await loadDetail();
      } else {
        alert(res.message);
      }
    } finally {
      processing = false;
    }
  }

  async function handleSaveEdit() {
    if (!detail || processing) return;
    processing = true;
    try {
      const res = await updateInspection(detail.inspection.id, {
        ...editForm,
        quantity: Number(editForm.quantity),
        deadline: editForm.deadline || undefined,
        version: detail.inspection.version
      });
      if (res.success && res.data) {
        showEditForm = false;
        await loadDetail();
      } else {
        alert(res.message);
      }
    } finally {
      processing = false;
    }
  }

  async function handleAddAttachment() {
    if (!detail || processing) return;
    if (!attachmentForm.file_name.trim()) {
      alert('请填写文件名');
      return;
    }
    processing = true;
    try {
      const res = await addAttachment(detail.inspection.id, {
        ...attachmentForm,
        file_size: Number(attachmentForm.file_size),
        evidence_type: attachmentForm.evidence_type || undefined
      });
      if (res.success && res.data) {
        attachmentForm = {
          file_name: '',
          file_type: '',
          file_size: 0,
          evidence_type: ''
        };
        showAttachmentForm = false;
        await loadDetail();
      } else {
        alert(res.message);
      }
    } finally {
      processing = false;
    }
  }

  async function handleAddAuditNote() {
    if (!detail || processing) return;
    if (!auditForm.content.trim()) {
      alert('请填写备注内容');
      return;
    }
    processing = true;
    try {
      const res = await addAuditNote(detail.inspection.id, auditForm);
      if (res.success) {
        auditForm = { content: '', note_type: 'manual' };
        showAuditForm = false;
        await loadDetail();
      } else {
        alert(res.message);
      }
    } finally {
      processing = false;
    }
  }

  function getWarningType(deadline: string | null): 'normal' | 'approaching' | 'overdue' | null {
    if (!deadline) return null;
    const now = new Date();
    const dl = new Date(deadline);
    const diffHours = (dl.getTime() - now.getTime()) / (1000 * 60 * 60);
    if (diffHours < 0) return 'overdue';
    if (diffHours < 24) return 'approaching';
    return 'normal';
  }

  function formatDate(dateStr: string) {
    const d = new Date(dateStr);
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatFileSize(bytes: number) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  onMount(async () => {
    currentUser = userStore;
    const user = await userStore.load();
    if (!user) {
      goto('/login');
      return;
    }
    await loadDetail();

    refreshTimer = window.setInterval(() => {
      loadDetail();
    }, 30000);
  });

  onDestroy(() => {
    if (refreshTimer) {
      clearInterval(refreshTimer);
    }
  });
</script>

<div class="detail-page">
  <div class="page-header">
    <button class="btn-back" on:click={() => goto('/')}>← 返回列表</button>
    <div class="header-title">
      {#if detail}
        <h2>{detail.inspection.inspection_no}</h2>
        <span
          class="status-badge"
          style="background: {statusColors[detail.inspection.status]}20; color: {statusColors[detail.inspection.status]}"
        >
          {statusDisplayNames[detail.inspection.status]}
        </span>
        {#if getWarningType(detail.inspection.deadline) === 'overdue'}
          <span class="warning-badge overdue">逾期</span>
        {:else if getWarningType(detail.inspection.deadline) === 'approaching'}
          <span class="warning-badge approaching">临期</span>
        {/if}
      {/if}
    </div>
  </div>

  {#if loading}
    <div class="loading">加载中...</div>
  {:else if error}
    <div class="error-box">{error}</div>
  {:else if detail}
    <div class="detail-grid">
      <div class="main-section">
        <div class="info-card">
          <div class="card-title">
            <h3>基本信息</h3>
            <div class="card-actions">
              <span class="version-info">版本: v{detail.inspection.version}</span>
              {#if canEdit()}
                <button class="btn-outline" on:click={() => showEditForm = !showEditForm}>
                  {showEditForm ? '取消编辑' : '编辑'}
                </button>
              {/if}
            </div>
          </div>

          {#if detail.exceptions.filter(e => !e.resolved).length > 0}
            <div class="exception-alert">
              <span class="ex-alert-icon">⚠️</span>
              <div class="ex-alert-content">
                <strong>未解决异常 ({detail.exceptions.filter(e => !e.resolved).length})</strong>
                <p>{detail.exceptions.filter(e => !e.resolved)[0].description}</p>
              </div>
            </div>
          {/if}

          {#if showEditForm && canEdit()}
            <div class="edit-form">
              <div class="form-row">
                <div class="form-group">
                  <label>材料名称 *</label>
                  <input type="text" bind:value={editForm.material_name} />
                </div>
                <div class="form-group">
                  <label>规格型号 *</label>
                  <input type="text" bind:value={editForm.material_spec} />
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>数量 *</label>
                  <input type="number" bind:value={editForm.quantity} />
                </div>
                <div class="form-group">
                  <label>供应商 *</label>
                  <input type="text" bind:value={editForm.supplier} />
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>项目名称 *</label>
                  <input type="text" bind:value={editForm.project_name} />
                </div>
                <div class="form-group">
                  <label>截止日期</label>
                  <input type="datetime-local" bind:value={editForm.deadline} />
                </div>
              </div>
              <div class="form-group">
                <label>备注</label>
                <textarea rows="2" bind:value={editForm.remarks}></textarea>
              </div>
              <div class="form-actions">
                <button class="btn-cancel" on:click={() => showEditForm = false}>取消</button>
                <button class="btn-primary" on:click={handleSaveEdit} disabled={processing}>
                  保存
                </button>
              </div>
            </div>
          {:else}
            <div class="info-grid">
              <div class="info-item">
                <span class="info-label">材料名称</span>
                <span class="info-value">{detail.inspection.material_name}</span>
              </div>
              <div class="info-item">
                <span class="info-label">规格型号</span>
                <span class="info-value">{detail.inspection.material_spec}</span>
              </div>
              <div class="info-item">
                <span class="info-label">数量</span>
                <span class="info-value">{detail.inspection.quantity}</span>
              </div>
              <div class="info-item">
                <span class="info-label">供应商</span>
                <span class="info-value">{detail.inspection.supplier}</span>
              </div>
              <div class="info-item">
                <span class="info-label">项目名称</span>
                <span class="info-value">{detail.inspection.project_name}</span>
              </div>
              <div class="info-item">
                <span class="info-label">当前处理人</span>
                <span class="info-value">{detail.inspection.current_handler_name || '-'}</span>
              </div>
              <div class="info-item">
                <span class="info-label">创建人</span>
                <span class="info-value">{detail.inspection.created_by_name}</span>
              </div>
              <div class="info-item">
                <span class="info-label">截止日期</span>
                <span class="info-value">
                  {detail.inspection.deadline ? formatDate(detail.inspection.deadline) : '-'}
                </span>
              </div>
              <div class="info-item full">
                <span class="info-label">备注</span>
                <span class="info-value">{detail.inspection.remarks || '-'}</span>
              </div>
            </div>
          {/if}
        </div>

        <div class="timeline-card">
          <div class="card-title">
            <h3>处理流程</h3>
          </div>
          <div class="timeline">
            {#each detail.processing_records as record, i}
              <div class="timeline-item" class:last={i === detail.processing_records.length - 1}>
                <div class="timeline-dot" style="background: {statusColors[record.to_status]}"></div>
                <div class="timeline-content">
                  <div class="timeline-header">
                    <span class="timeline-action">{record.action}</span>
                    <span class="timeline-time">{formatDate(record.created_at)}</span>
                  </div>
                  <div class="timeline-meta">
                    <span>{record.handler_name}</span>
                    <span class="separator">·</span>
                    <span>{roleDisplayNames[record.handler_role]}</span>
                    {#if record.from_status !== record.to_status}
                      <span class="separator">·</span>
                      <span>
                        {statusDisplayNames[record.from_status]} → {statusDisplayNames[record.to_status]}
                      </span>
                    {/if}
                  </div>
                  {#if record.opinion}
                    <div class="timeline-opinion">
                      <strong>意见：</strong>{record.opinion}
                    </div>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        </div>

        <div class="action-card">
          <div class="card-title">
            <h3>办理操作</h3>
          </div>
          {#if canSubmit()}
            <div class="action-section">
              <p class="action-tip">提交后，报验单将进入待审核状态，由审核主管处理。</p>
              <div class="form-group">
                <label>提交意见</label>
                <textarea rows="2" bind:value={opinionInput} placeholder="可选：填写提交说明"></textarea>
              </div>
              <button class="btn-primary" on:click={handleSubmit} disabled={processing}>
                提交审核
              </button>
            </div>
          {:else if canReview()}
            <div class="action-section">
              <p class="action-tip">审核通过后，报验单将进入待复核状态；退回报验单需要填写退回原因。</p>
              <div class="form-group">
                <label>审核意见 *</label>
                <textarea rows="3" bind:value={opinionInput} placeholder="请填写审核意见"></textarea>
              </div>
              <div class="action-buttons">
                <button class="btn-approve" on:click={handleApprove} disabled={processing}>
                  ✓ 审核通过
                </button>
                <button class="btn-return" on:click={handleReturn} disabled={processing}>
                  ↩ 退回补正
                </button>
              </div>
            </div>
          {:else if canArchive()}
            <div class="action-section">
              <p class="action-tip">复核通过后，报验单将归档，状态变为已归档。</p>
              <div class="form-group">
                <label>复核意见 *</label>
                <textarea rows="3" bind:value={opinionInput} placeholder="请填写复核意见"></textarea>
              </div>
              <button class="btn-archive" on:click={handleArchive} disabled={processing}>
                📦 复核归档
              </button>
            </div>
          {:else if detail.inspection.status === 'archived'}
            <div class="action-section">
              <div class="archived-notice">
                <span class="archived-icon">✓</span>
                <p>该材料报验单已归档，不能再进行修改。</p>
              </div>
            </div>
          {:else}
            <div class="action-section">
              <p class="action-tip text-muted">
                当前状态下，您没有可用的操作权限。
              </p>
            </div>
          {/if}
        </div>
      </div>

      <div class="side-section">
        <div class="side-card">
          <div class="card-title">
            <h3>附件清单</h3>
            {#if canAddAttachment()}
              <button class="btn-link" on:click={() => showAttachmentForm = !showAttachmentForm}>
                {showAttachmentForm ? '取消' : '+ 添加'}
              </button>
            {/if}
          </div>

          {#if showAttachmentForm && canAddAttachment()}
            <div class="mini-form">
              <div class="form-group">
                <label>文件名 *</label>
                <input type="text" bind:value={attachmentForm.file_name} placeholder="如：出厂合格证.pdf" />
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>文件类型</label>
                  <input type="text" bind:value={attachmentForm.file_type} placeholder="pdf" />
                </div>
                <div class="form-group">
                  <label>大小(字节)</label>
                  <input type="number" bind:value={attachmentForm.file_size} placeholder="1024" />
                </div>
              </div>
              <div class="form-group">
                <label>证据类型</label>
                <select bind:value={attachmentForm.evidence_type}>
                  <option value="">请选择</option>
                  <option value="certificate">出厂合格证（必填证据）</option>
                  <option value="quality_report">质量检验报告（必填证据）</option>
                  <option value="inspection_report">进场验收单（必填证据）</option>
                  <option value="delivery_note">送货单</option>
                  <option value="other">其他</option>
                </select>
              </div>
              <button class="btn-primary btn-sm" on:click={handleAddAttachment} disabled={processing}>
                添加附件
              </button>
            </div>
          {/if}

          {#if detail.attachments.length > 0}
            <div class="attachment-list">
              {#each detail.attachments as att}
                <div class="attachment-item">
                  <span class="att-icon">📄</span>
                  <div class="att-info">
                    <span class="att-name">{att.file_name}</span>
                    <span class="att-meta">
                      {formatFileSize(att.file_size)} · {att.uploaded_by_name}
                    </span>
                  </div>
                  {#if att.evidence_type}
                    <span class="att-tag">{att.evidence_type}</span>
                  {/if}
                </div>
              {/each}
            </div>
          {:else}
            <p class="empty-text">暂无附件</p>
          {/if}
        </div>

        <div class="side-card">
          <div class="card-title">
            <h3>审计备注</h3>
            <button class="btn-link" on:click={() => showAuditForm = !showAuditForm}>
              {showAuditForm ? '取消' : '+ 添加'}
            </button>
          </div>

          {#if showAuditForm}
            <div class="mini-form">
              <div class="form-group">
                <label>备注类型</label>
                <select bind:value={auditForm.note_type}>
                  <option value="manual">人工备注</option>
                  <option value="correction">补正记录</option>
                  <option value="exception">异常记录</option>
                </select>
              </div>
              <div class="form-group">
                <label>备注内容 *</label>
                <textarea rows="3" bind:value={auditForm.content} placeholder="请输入备注内容"></textarea>
              </div>
              <button class="btn-primary btn-sm" on:click={handleAddAuditNote} disabled={processing}>
                添加备注
              </button>
            </div>
          {/if}

          {#if detail.audit_notes.length > 0}
            <div class="audit-list">
              {#each detail.audit_notes as note}
                <div class="audit-item">
                  <div class="audit-header">
                    <span class="audit-type">{note.note_type}</span>
                    <span class="audit-time">{formatDate(note.created_at)}</span>
                  </div>
                  <p class="audit-content">{note.content}</p>
                  <div class="audit-operator">
                    {note.operator_name} · {roleDisplayNames[note.operator_role]}
                  </div>
                </div>
              {/each}
            </div>
          {:else}
            <p class="empty-text">暂无审计备注</p>
          {/if}
        </div>

        <div class="side-card">
          <div class="card-title">
            <h3>异常原因</h3>
          </div>
          {#if detail.exceptions.length > 0}
            <div class="exception-list">
              {#each detail.exceptions as ex}
                <div class="exception-item" class:resolved={ex.resolved}>
                  <div class="ex-header">
                    <span class="ex-type">{ex.exception_type}</span>
                    {#if ex.resolved}
                      <span class="ex-resolved">已解决</span>
                    {:else}
                      <span class="ex-unresolved">未解决</span>
                    {/if}
                  </div>
                  <p class="ex-desc">{ex.description}</p>
                  <div class="ex-meta">
                    报告人：{ex.reported_by_name}
                  </div>
                </div>
              {/each}
            </div>
          {:else}
            <p class="empty-text">暂无异常记录</p>
          {/if}
        </div>

        {#if detail.last_opinion || detail.last_audit_note || detail.last_attachments?.length > 0}
          <div class="side-card highlight">
            <div class="card-title">
              <h3>上一处理人信息</h3>
            </div>
            {#if detail.last_opinion}
              <div class="last-info">
                <span class="last-label">上次意见：</span>
                <p class="last-content">{detail.last_opinion}</p>
              </div>
            {/if}
            {#if detail.last_audit_note}
              <div class="last-info">
                <span class="last-label">上次备注：</span>
                <p class="last-content">{detail.last_audit_note}</p>
              </div>
            {/if}
            {#if detail.last_attachments?.length > 0}
              <div class="last-info">
                <span class="last-label">上传附件：</span>
                <div class="last-attachments">
                  {#each detail.last_attachments as att}
                    <div class="last-att-item">
                      <span class="att-icon">📄</span>
                      <span class="att-name">{att.file_name}</span>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .detail-page {
    max-width: 1400px;
    margin: 0 auto;
  }

  .page-header {
    display: flex;
    align-items: center;
    gap: 20px;
    margin-bottom: 20px;
  }

  .btn-back {
    background: none;
    border: none;
    color: #6b7280;
    cursor: pointer;
    font-size: 14px;
    padding: 8px 0;
  }

  .btn-back:hover {
    color: #3b82f6;
  }

  .header-title {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .header-title h2 {
    margin: 0;
    font-size: 22px;
    color: #1f2937;
  }

  .status-badge {
    padding: 4px 12px;
    border-radius: 14px;
    font-size: 13px;
    font-weight: 500;
  }

  .warning-badge {
    padding: 3px 10px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 600;
  }

  .warning-badge.overdue {
    background: #fee2e2;
    color: #dc2626;
  }

  .warning-badge.approaching {
    background: #fef3c7;
    color: #d97706;
  }

  .exception-alert {
    background: #fef2f2;
    border: 1px solid #fecaca;
    border-radius: 8px;
    padding: 12px 16px;
    margin-bottom: 20px;
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }

  .ex-alert-icon {
    font-size: 20px;
    line-height: 1.4;
  }

  .ex-alert-content {
    flex: 1;
  }

  .ex-alert-content strong {
    color: #dc2626;
    font-size: 14px;
  }

  .ex-alert-content p {
    margin: 4px 0 0 0;
    font-size: 13px;
    color: #991b1b;
    line-height: 1.5;
  }

  .loading,
  .error-box {
    text-align: center;
    padding: 40px;
  }

  .error-box {
    color: #dc2626;
    background: #fef2f2;
    border-radius: 8px;
  }

  .detail-grid {
    display: grid;
    grid-template-columns: 1fr 360px;
    gap: 20px;
  }

  .main-section {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .side-section {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .info-card,
  .timeline-card,
  .action-card,
  .side-card {
    background: white;
    border-radius: 10px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    padding: 20px;
  }

  .side-card.highlight {
    background: #fefce8;
    border: 1px solid #fde047;
  }

  .card-title {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid #f3f4f6;
  }

  .card-title h3 {
    margin: 0;
    font-size: 16px;
    color: #1f2937;
  }

  .card-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .version-info {
    font-size: 12px;
    color: #9ca3af;
    font-family: monospace;
  }

  .btn-outline {
    padding: 6px 12px;
    border: 1px solid #d1d5db;
    background: white;
    border-radius: 6px;
    cursor: pointer;
    font-size: 13px;
    color: #374151;
  }

  .btn-outline:hover {
    background: #f9fafb;
  }

  .btn-link {
    background: none;
    border: none;
    color: #3b82f6;
    cursor: pointer;
    font-size: 13px;
    padding: 0;
  }

  .info-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
  }

  .info-item.full {
    grid-column: 1 / -1;
  }

  .info-label {
    display: block;
    font-size: 12px;
    color: #9ca3af;
    margin-bottom: 4px;
  }

  .info-value {
    font-size: 14px;
    color: #1f2937;
    font-weight: 500;
  }

  .edit-form,
  .mini-form {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .form-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .form-group label {
    font-size: 12px;
    color: #6b7280;
    font-weight: 500;
  }

  .form-group input,
  .form-group select,
  .form-group textarea {
    padding: 8px 10px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 13px;
    font-family: inherit;
  }

  .form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 8px;
  }

  .btn-cancel {
    padding: 8px 16px;
    border: 1px solid #d1d5db;
    background: white;
    border-radius: 6px;
    cursor: pointer;
    font-size: 13px;
    color: #6b7280;
  }

  .btn-primary {
    padding: 8px 16px;
    background: #3b82f6;
    color: white;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
  }

  .btn-primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-sm {
    padding: 6px 12px;
    font-size: 13px;
  }

  .timeline {
    position: relative;
    padding-left: 24px;
  }

  .timeline-item {
    position: relative;
    padding-bottom: 20px;
  }

  .timeline-item:last-child {
    padding-bottom: 0;
  }

  .timeline-item::before {
    content: '';
    position: absolute;
    left: -16px;
    top: 6px;
    bottom: -14px;
    width: 2px;
    background: #e5e7eb;
  }

  .timeline-item:last-child::before {
    display: none;
  }

  .timeline-dot {
    position: absolute;
    left: -20px;
    top: 2px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: 2px solid white;
    box-shadow: 0 0 0 2px #e5e7eb;
  }

  .timeline-content {
    background: #f9fafb;
    padding: 12px 14px;
    border-radius: 8px;
  }

  .timeline-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 6px;
  }

  .timeline-action {
    font-weight: 600;
    color: #1f2937;
    font-size: 14px;
  }

  .timeline-time {
    font-size: 12px;
    color: #9ca3af;
  }

  .timeline-meta {
    font-size: 12px;
    color: #6b7280;
  }

  .timeline-meta .separator {
    margin: 0 6px;
    color: #d1d5db;
  }

  .timeline-opinion {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px dashed #e5e7eb;
    font-size: 13px;
    color: #4b5563;
  }

  .action-section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .action-tip {
    font-size: 13px;
    color: #6b7280;
    margin: 0;
  }

  .action-tip.text-muted {
    color: #9ca3af;
  }

  .action-buttons {
    display: flex;
    gap: 12px;
  }

  .btn-approve,
  .btn-return,
  .btn-archive {
    flex: 1;
    padding: 10px 16px;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
  }

  .btn-approve {
    background: #10b981;
    color: white;
  }

  .btn-return {
    background: #f59e0b;
    color: white;
  }

  .btn-archive {
    background: #8b5cf6;
    color: white;
  }

  .btn-approve:disabled,
  .btn-return:disabled,
  .btn-archive:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .archived-notice {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 16px;
    background: #ecfdf5;
    border-radius: 8px;
  }

  .archived-icon {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: #10b981;
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
  }

  .archived-notice p {
    margin: 0;
    font-size: 14px;
    color: #065f46;
  }

  .attachment-list,
  .audit-list,
  .exception-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .attachment-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px;
    background: #f9fafb;
    border-radius: 6px;
  }

  .att-icon {
    font-size: 20px;
  }

  .att-info {
    flex: 1;
    min-width: 0;
  }

  .att-name {
    display: block;
    font-size: 13px;
    color: #1f2937;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .att-meta {
    font-size: 11px;
    color: #9ca3af;
  }

  .att-tag {
    font-size: 11px;
    padding: 2px 6px;
    background: #e0e7ff;
    color: #4f46e5;
    border-radius: 4px;
  }

  .audit-item {
    padding: 10px;
    background: #f9fafb;
    border-radius: 6px;
  }

  .audit-header {
    display: flex;
    justify-content: space-between;
    margin-bottom: 6px;
  }

  .audit-type {
    font-size: 11px;
    padding: 2px 6px;
    background: #dbeafe;
    color: #2563eb;
    border-radius: 4px;
    font-weight: 500;
  }

  .audit-time {
    font-size: 11px;
    color: #9ca3af;
  }

  .audit-content {
    margin: 0 0 6px 0;
    font-size: 13px;
    color: #374151;
    line-height: 1.5;
  }

  .audit-operator {
    font-size: 11px;
    color: #6b7280;
  }

  .exception-item {
    padding: 10px;
    background: #fef2f2;
    border-radius: 6px;
    border-left: 3px solid #ef4444;
  }

  .exception-item.resolved {
    background: #f0fdf4;
    border-left-color: #10b981;
  }

  .ex-header {
    display: flex;
    justify-content: space-between;
    margin-bottom: 6px;
  }

  .ex-type {
    font-size: 12px;
    font-weight: 600;
    color: #dc2626;
  }

  .exception-item.resolved .ex-type {
    color: #059669;
  }

  .ex-resolved,
  .ex-unresolved {
    font-size: 11px;
    font-weight: 500;
  }

  .ex-resolved {
    color: #10b981;
  }

  .ex-unresolved {
    color: #ef4444;
  }

  .ex-desc {
    margin: 0 0 6px 0;
    font-size: 13px;
    color: #4b5563;
    line-height: 1.5;
  }

  .ex-meta {
    font-size: 11px;
    color: #6b7280;
  }

  .empty-text {
    text-align: center;
    color: #9ca3af;
    font-size: 13px;
    padding: 12px 0;
    margin: 0;
  }

  .last-info {
    margin-bottom: 10px;
  }

  .last-info:last-child {
    margin-bottom: 0;
  }

  .last-label {
    font-size: 12px;
    color: #92400e;
    font-weight: 500;
  }

  .last-content {
    margin: 4px 0 0 0;
    font-size: 13px;
    color: #78350f;
    line-height: 1.5;
  }

  .last-attachments {
    margin-top: 6px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .last-att-item {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: #78350f;
  }

  .last-att-item .att-icon {
    font-size: 14px;
  }
</style>
