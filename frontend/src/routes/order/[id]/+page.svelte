<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { currentUser, apiGet, apiPut, apiPost, apiDelete } from '$lib/store.js';

  let order = null;
  let loading = true;
  let activeTab = 'info';
  let showActionModal = false;
  let actionType = '';
  let actionRemark = '';
  let auditNote = '';
  let errorMsg = '';

  let uploadType = 'inspection';
  let uploadName = '';
  let uploadUrl = '';
  let uploadError = '';

  let editTitle = '';
  let editDescription = '';
  let editPriority = 'medium';
  let editDeadline = '';
  let editFacilityName = '';
  let showEditForm = false;

  $: user = $currentUser;
  $: orderId = $page.params.id;

  async function loadDetail() {
    loading = true;
    errorMsg = '';
    try {
      const res = await apiGet(`/orders/${orderId}`);
      if (res.code === 0) {
        order = res.data;
        if (showEditForm && order) {
          editTitle = order.title;
          editDescription = order.description || '';
          editPriority = order.priority;
          editDeadline = order.deadline || '';
          editFacilityName = order.facility_name || '';
        }
      } else {
        errorMsg = res.message;
      }
    } catch (e) {
      errorMsg = '加载失败';
    }
    loading = false;
  }

  onMount(() => {
    loadDetail();
  });

  $: if (orderId) {
    loadDetail();
  }

  function openAction(type) {
    actionType = type;
    actionRemark = '';
    errorMsg = '';
    showActionModal = true;
  }

  async function submitAction() {
    if (!user) return;

    let url = '';
    let body = { userId: user.id, version: order.version, remark: actionRemark };

    if (actionType === 'submit') {
      url = `/orders/${orderId}/submit`;
      body = { userId: user.id, version: order.version };
    } else if (actionType === 'pass') {
      url = `/orders/${orderId}/review`;
      body = { ...body, action: 'pass' };
    } else if (actionType === 'return') {
      url = `/orders/${orderId}/review`;
      body = { ...body, action: 'return' };
    } else if (actionType === 'confirm') {
      url = `/orders/${orderId}/manager-confirm`;
      body = { userId: user.id, version: order.version, action: 'confirm', remark: actionRemark };
    } else if (actionType === 'reject') {
      url = `/orders/${orderId}/manager-confirm`;
      body = { userId: user.id, version: order.version, action: 'reject', remark: actionRemark };
    }

    const res = await apiPut(url, body);

    if (res.code === 0) {
      showActionModal = false;
      loadDetail();
    } else {
      errorMsg = res.message;
    }
  }

  async function addAuditNote() {
    if (!auditNote.trim() || !user) return;

    const res = await apiPost(`/orders/${orderId}/audit-notes`, {
      content: auditNote,
      userId: user.id
    });

    if (res.code === 0) {
      auditNote = '';
      loadDetail();
    }
  }

  async function uploadAttachment() {
    if (!uploadName.trim() || !user) return;
    uploadError = '';

    const res = await apiPost(`/orders/${orderId}/attachments`, {
      type: uploadType,
      name: uploadName,
      url: uploadUrl,
      uploadedBy: user.id,
      orderVersion: order.version
    });

    if (res.code === 0) {
      uploadName = '';
      uploadUrl = '';
      loadDetail();
    } else {
      uploadError = res.message;
    }
  }

  async function deleteAttachment(att) {
    if (!confirm(`确定要删除附件「${att.name}」吗？`)) return;
    uploadError = '';

    const res = await apiDelete(`/attachments/${att.id}?userId=${user.id}&orderVersion=${order.version}`);

    if (res.code === 0) {
      loadDetail();
    } else {
      uploadError = res.message;
    }
  }

  function openEditForm() {
    if (!order) return;
    editTitle = order.title;
    editDescription = order.description || '';
    editPriority = order.priority;
    editDeadline = order.deadline || '';
    editFacilityName = order.facility_name || '';
    showEditForm = true;
  }

  async function submitCorrectSave() {
    if (!user) return;

    const res = await apiPut(`/orders/${orderId}/correct-save`, {
      userId: user.id,
      version: order.version,
      title: editTitle,
      facilityName: editFacilityName,
      description: editDescription,
      priority: editPriority,
      deadline: editDeadline
    });

    if (res.code === 0) {
      showEditForm = false;
      loadDetail();
    } else {
      errorMsg = res.message;
    }
  }

  function getStatusTagClass(status) {
    if (status === 'draft') return 'tag-draft';
    if (status === 'pending_review') return 'tag-pending';
    if (status === 'pending_confirm') return 'tag-confirm';
    if (status === 'archived') return 'tag-archived';
    return '';
  }

  function getDeadlineTagClass(level) {
    if (level === 'overdue') return 'tag-overdue';
    if (level === 'urgent') return 'tag-urgent';
    return 'tag-normal';
  }

  function getPriorityTagClass(priority) {
    if (priority === 'high') return 'tag-high';
    if (priority === 'low') return 'tag-low';
    return 'tag-medium';
  }

  function canSubmit() {
    return user?.role === 'ticket_clerk' && order?.status === 'draft' && order?.current_handler === user.id;
  }

  function canReview() {
    return user?.role === 'site_dispatcher' && order?.status === 'pending_review' && order?.current_handler === user.id;
  }

  function canConfirm() {
    return user?.role === 'scenic_manager' && order?.status === 'pending_confirm' && order?.current_handler === user.id;
  }

  function canCorrect() {
    return user?.role === 'ticket_clerk' && order?.status === 'draft' && order?.correction_count > 0 && order?.current_handler === user.id;
  }

  function canEditEvidence() {
    return user?.role === 'ticket_clerk' && order?.status === 'draft' && order?.current_handler === user.id;
  }

  function getExceptionTypeLabel(type) {
    const map = {
      'missing_evidence': '资料缺失',
      'return_for_correction': '退回补正',
      'batch_return_for_correction': '批量退回补正',
      'batch_missing_evidence': '批量资料缺失',
      'status_conflict': '状态冲突',
      'version_conflict': '版本冲突',
      'handler_mismatch': '处理人不匹配',
      'unauthorized': '越权操作',
      'batch_overdue': '批量逾期',
      'batch_status_conflict': '批量状态冲突',
      'batch_handler_mismatch': '批量处理人不匹配',
      'batch_version_conflict': '批量版本冲突',
      'manager_reject': '经理退回复核'
    };
    return map[type] || type;
  }

  function getAttachmentTypeName(type) {
    const map = {
      inspection: '设施巡检',
      hazard: '隐患上报',
      rectification: '整改复查'
    };
    return map[type] || type;
  }

  function getAttachmentTypeClass(type) {
    const map = {
      inspection: 'tag-draft',
      hazard: 'tag-pending',
      rectification: 'tag-archived'
    };
    return map[type] || '';
  }

  function goBack() {
    goto('/');
  }
</script>

<div class="detail-page">
  <div class="page-header">
    <button class="btn btn-default" on:click={goBack}>← 返回列表</button>
    {#if order}
      <h1>{order.title}</h1>
      <span class="tag {getStatusTagClass(order.status)}">{order.status_label}</span>
    {/if}
  </div>

  {#if loading}
    <div class="card">
      <div class="loading">加载中...</div>
    </div>
  {:else if errorMsg && !order}
    <div class="card">
      <div class="alert alert-error">{errorMsg}</div>
    </div>
  {:else if order}
    <div class="detail-content">
      <div class="main-section">
        <div class="card mb-16">
          <div class="info-header">
            <div class="order-basic">
              <span class="order-no">{order.order_no}</span>
              <span class="tag {getPriorityTagClass(order.priority)}">优先级：{order.priority_label}</span>
              <span class="tag {getDeadlineTagClass(order.deadline_level)}">
                {order.deadline_label} · 截止 {order.deadline}
              </span>
            </div>
            <div class="order-handlers">
              <div class="handler-item">
                <span class="label">创建人：</span>
                <span class="value">{order.created_by_name}</span>
              </div>
              <div class="handler-item">
                <span class="label">当前处理人：</span>
                <span class="value fw-500">{order.current_handler_name}</span>
              </div>
            </div>
          </div>
        </div>

        {#if order.timeout_responsible}
          <div class="alert alert-timeout mb-16">
            <strong>⏰ 超时责任：</strong>{order.timeout_reason || '该工单已超时，请关注处理进度'}
          </div>
        {/if}

        {#if !order.evidence_complete}
          <div class="alert alert-error mb-16">
            <strong>⚠️ 资料缺失：</strong>{order.evidence_message}
            {#if order.status === 'pending_review' && order.hazard_evidence_count > 0 && order.rectification_evidence_count === 0}
              <br />
              <span style="margin-left: 24px">存在隐患记录，必须上传整改复查证据后方可归档</span>
            {/if}
          </div>
        {/if}

        {#if order.deadline_level === 'overdue'}
          <div class="alert alert-error mb-16">
            <strong>🔴 已逾期：</strong>该巡检单已超过截止日期，请尽快处理
          </div>
        {:else if order.deadline_level === 'urgent'}
          <div class="alert alert-warning mb-16">
            <strong>🟡 临期：</strong>该巡检单即将到期，请及时处理
          </div>
        {/if}

        {#if canCorrect() && !showEditForm}
          <div class="alert alert-warning mb-16">
            <strong>📝 需要补正：</strong>该工单被退回补正 {order.correction_count} 次，请修改后重新提交
            <button class="btn btn-warning btn-sm mt-8" on:click={openEditForm}>开始补正编辑</button>
          </div>
        {/if}

        {#if showEditForm}
          <div class="card mb-16 edit-form-card">
            <h3>补正编辑</h3>
            <div class="form-item">
              <label class="form-label">工单标题</label>
              <input class="w-full" type="text" bind:value={editTitle} />
            </div>
            <div class="form-item">
              <label class="form-label">设施名称</label>
              <input class="w-full" type="text" bind:value={editFacilityName} />
            </div>
            <div class="form-item">
              <label class="form-label">巡检描述</label>
              <textarea class="w-full" rows="3" bind:value={editDescription}></textarea>
            </div>
            <div class="form-row">
              <div class="form-item form-item-half">
                <label class="form-label">优先级</label>
                <select class="w-full" bind:value={editPriority}>
                  <option value="high">高</option>
                  <option value="medium">中</option>
                  <option value="low">低</option>
                </select>
              </div>
              <div class="form-item form-item-half">
                <label class="form-label">截止日期</label>
                <input class="w-full" type="date" bind:value={editDeadline} />
              </div>
            </div>
            <div class="edit-form-actions">
              <button class="btn btn-default" on:click={() => showEditForm = false}>取消</button>
              <button class="btn btn-primary" on:click={submitCorrectSave}>保存补正</button>
            </div>
          </div>
        {/if}

        <div class="tabs">
          <div class="tab-item" class:active={activeTab === 'info'} on:click={() => activeTab = 'info'}>基本信息</div>
          <div class="tab-item" class:active={activeTab === 'evidence'} on:click={() => activeTab = 'evidence'}>
            证据附件 ({order.inspection_evidence_count + order.hazard_evidence_count + order.rectification_evidence_count})
          </div>
          <div class="tab-item" class:active={activeTab === 'records'} on:click={() => activeTab = 'records'}>
            处理记录 ({order.processing_records?.length || 0})
          </div>
          <div class="tab-item" class:active={activeTab === 'notes'} on:click={() => activeTab = 'notes'}>
            审计备注 ({order.audit_notes?.length || 0})
          </div>
          {#if order.exception_logs?.length > 0}
            <div class="tab-item" class:active={activeTab === 'exceptions'} on:click={() => activeTab = 'exceptions'}>
              异常记录 ({order.exception_logs?.length})
            </div>
          {/if}
        </div>

        {#if activeTab === 'info'}
          <div class="card">
            <div class="info-section">
              <div class="info-row">
                <div class="info-label">设施名称</div>
                <div class="info-value">{order.facility_name}</div>
              </div>
              <div class="info-row">
                <div class="info-label">设施位置</div>
                <div class="info-value">{order.facility_location}</div>
              </div>
              <div class="info-row">
                <div class="info-label">巡检描述</div>
                <div class="info-value">{order.description || '无'}</div>
              </div>
              <div class="info-row">
                <div class="info-label">创建时间</div>
                <div class="info-value">{order.created_at}</div>
              </div>
              <div class="info-row">
                <div class="info-label">更新时间</div>
                <div class="info-value">{order.updated_at}</div>
              </div>
              <div class="info-row">
                <div class="info-label">当前版本</div>
                <div class="info-value">v{order.version}</div>
              </div>
            </div>

            <div class="evidence-summary-section">
              <h3>证据摘要</h3>
              <div class="evidence-cards">
                <div class="evidence-card">
                  <div class="evi-icon">📋</div>
                  <div class="evi-info">
                    <div class="evi-count">{order.inspection_evidence_count}</div>
                    <div class="evi-label">设施巡检证据</div>
                  </div>
                  {#if order.inspection_evidence_count === 0}
                    <span class="tag tag-overdue">缺失</span>
                  {:else}
                    <span class="tag tag-normal">完整</span>
                  {/if}
                </div>
                <div class="evidence-card">
                  <div class="evi-icon">⚠️</div>
                  <div class="evi-info">
                    <div class="evi-count">{order.hazard_evidence_count}</div>
                    <div class="evi-label">隐患上报证据</div>
                  </div>
                  {#if order.hazard_evidence_count === 0}
                    <span class="tag tag-normal">无隐患</span>
                  {:else}
                    <span class="tag tag-pending">有隐患</span>
                  {/if}
                </div>
                <div class="evidence-card">
                  <div class="evi-icon">✅</div>
                  <div class="evi-info">
                    <div class="evi-count">{order.rectification_evidence_count}</div>
                    <div class="evi-label">整改复查证据</div>
                  </div>
                  {#if order.hazard_evidence_count > 0 && order.rectification_evidence_count === 0}
                    <span class="tag tag-overdue">缺失</span>
                  {:else}
                    <span class="tag tag-normal">完整</span>
                  {/if}
                </div>
              </div>
            </div>
          </div>
        {/if}

        {#if activeTab === 'evidence'}
          <div class="card">
            {#if canEditEvidence()}
              <div class="upload-form">
                <h3>上传证据</h3>
                {#if uploadError}
                  <div class="alert alert-error mb-12">
                    <strong>操作失败：</strong>{uploadError}
                  </div>
                {/if}
                <div class="form-row">
                  <div class="form-item form-item-third">
                    <label class="form-label">证据类型</label>
                    <select class="w-full" bind:value={uploadType}>
                      <option value="inspection">设施巡检</option>
                      <option value="hazard">隐患上报</option>
                      <option value="rectification">整改复查</option>
                    </select>
                  </div>
                  <div class="form-item form-item-third">
                    <label class="form-label">证据名称</label>
                    <input class="w-full" type="text" bind:value={uploadName} placeholder="输入证据名称" />
                  </div>
                  <div class="form-item form-item-third">
                    <label class="form-label">证据链接</label>
                    <input class="w-full" type="text" bind:value={uploadUrl} placeholder="输入URL（可选）" />
                  </div>
                </div>
                <div class="upload-actions">
                  <button class="btn btn-primary btn-sm" on:click={uploadAttachment} disabled={!uploadName.trim()}>
                    📤 上传证据
                  </button>
                </div>
              </div>
            {/if}

            <div class="evidence-groups">
              <div class="evidence-group">
                <h3>📋 设施巡检证据 ({order.inspection_evidence_count})</h3>
                {#if order.attachments?.filter(a => a.type === 'inspection').length === 0}
                  <div class="empty-evidence">暂无设施巡检证据</div>
                {:else}
                  <div class="attachment-list">
                    {#each order.attachments.filter(a => a.type === 'inspection') as att}
                      <div class="attachment-item">
                        <span class="att-icon">📄</span>
                        <span class="att-name">{att.name}</span>
                        <span class="att-time text-muted fs-12">{att.uploaded_at} · {att.uploaded_by_name || ''}</span>
                        {#if canEditEvidence()}
                          <button class="btn-delete" on:click={() => deleteAttachment(att)} title="删除">🗑️</button>
                        {/if}
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>

              <div class="evidence-group">
                <h3>⚠️ 隐患上报证据 ({order.hazard_evidence_count})</h3>
                {#if order.attachments?.filter(a => a.type === 'hazard').length === 0}
                  <div class="empty-evidence">暂无隐患上报</div>
                {:else}
                  <div class="attachment-list">
                    {#each order.attachments.filter(a => a.type === 'hazard') as att}
                      <div class="attachment-item">
                        <span class="att-icon">📄</span>
                        <span class="att-name">{att.name}</span>
                        <span class="att-time text-muted fs-12">{att.uploaded_at} · {att.uploaded_by_name || ''}</span>
                        {#if canEditEvidence()}
                          <button class="btn-delete" on:click={() => deleteAttachment(att)} title="删除">🗑️</button>
                        {/if}
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>

              <div class="evidence-group">
                <h3>✅ 整改复查证据 ({order.rectification_evidence_count})</h3>
                {#if order.attachments?.filter(a => a.type === 'rectification').length === 0}
                  <div class="empty-evidence">
                    {order.hazard_evidence_count > 0 ? '⚠️ 存在隐患，缺少整改复查证据' : '暂无整改记录'}
                  </div>
                {:else}
                  <div class="attachment-list">
                    {#each order.attachments.filter(a => a.type === 'rectification') as att}
                      <div class="attachment-item">
                        <span class="att-icon">📄</span>
                        <span class="att-name">{att.name}</span>
                        <span class="att-time text-muted fs-12">{att.uploaded_at} · {att.uploaded_by_name || ''}</span>
                        {#if canEditEvidence()}
                          <button class="btn-delete" on:click={() => deleteAttachment(att)} title="删除">🗑️</button>
                        {/if}
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>
            </div>
          </div>
        {/if}

        {#if activeTab === 'records'}
          <div class="card">
            <div class="timeline">
              {#each order.processing_records || [] as record}
                <div class="timeline-item">
                  <div class="timeline-dot"></div>
                  <div class="timeline-content">
                    <div class="timeline-header">
                      <span class="action-text">
                        {record.action === 'create' && '创建'}
                        {record.action === 'submit' && '提交'}
                        {record.action === 'review_pass' && '复核通过'}
                        {record.action === 'review' && '复核'}
                        {record.action === 'reject' && '退回'}
                        {record.action === 'return' && '退回补正'}
                        {record.action === 'batch_review_pass' && '批量复核通过'}
                        {record.action === 'batch_return' && '批量退回'}
                        {record.action === 'correct_save' && '补正保存'}
                        {record.action === 'manager_confirm' && '经理确认归档'}
                        {record.action === 'manager_reject' && '经理退回复核'}
                      </span>
                      <span class="tag {getStatusTagClass(record.to_status)}">{record.to_status_label}</span>
                    </div>
                    <div class="timeline-meta">
                      <span>{record.operator_name} ({record.operator_role_label})</span>
                      <span class="text-muted">·</span>
                      <span class="text-muted">{record.created_at}</span>
                    </div>
                    {#if record.handler_name}
                      <div class="timeline-handler">
                        补正责任人：{record.handler_name}
                      </div>
                    {/if}
                    {#if record.reason}
                      <div class="timeline-reason">
                        退回原因：{record.reason}
                      </div>
                    {/if}
                    {#if record.remark && !record.reason}
                      <div class="timeline-remark">{record.remark}</div>
                    {/if}
                    <div class="timeline-status">
                      <span class="text-muted fs-12">
                        {record.from_status === 'none' ? '无' : record.from_status_label} → {record.to_status_label}
                      </span>
                    </div>
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {/if}

        {#if activeTab === 'notes'}
          <div class="card">
            <div class="add-note">
              <textarea class="w-full" rows="3" bind:value={auditNote} placeholder="添加审计备注..."></textarea>
              <div class="note-actions">
                <button class="btn btn-primary btn-sm" on:click={addAuditNote} disabled={!auditNote.trim()}>
                  添加备注
                </button>
              </div>
            </div>

            <div class="notes-list">
              {#if order.audit_notes?.length === 0}
                <div class="empty">暂无审计备注</div>
              {:else}
                {#each order.audit_notes as note}
                  <div class="note-item">
                    <div class="note-header">
                      <span class="note-author">{note.operator_name}</span>
                      <span class="note-time text-muted fs-12">{note.created_at}</span>
                    </div>
                    <div class="note-content">{note.content}</div>
                  </div>
                {/each}
              {/if}
            </div>
          </div>
        {/if}

        {#if activeTab === 'exceptions'}
          <div class="card">
            <div class="exceptions-list">
              {#if order.exception_logs?.length === 0}
                <div class="empty">暂无异常记录</div>
              {:else}
                {#each order.exception_logs as ex}
                  <div class="exception-item">
                    <div class="ex-icon">❌</div>
                    <div class="ex-content">
                      <div class="ex-type">{getExceptionTypeLabel(ex.type)}</div>
                      <div class="ex-reason">{ex.reason}</div>
                      <div class="ex-meta text-muted fs-12">
                        {#if ex.operator_name}操作人：{ex.operator_name}
                        <span class="text-muted">·</span>
                        {/if}
                        {#if ex.timeout_handler_name}
                          责任人：{ex.timeout_handler_name}
                          <span class="text-muted">·</span>
                        {/if}
                        {ex.created_at}
                      </div>
                    </div>
                  </div>
                {/each}
              {/if}
            </div>
          </div>
        {/if}
      </div>

      <div class="side-section">
        <div class="card action-card">
          <h3>办理操作</h3>

          {#if canSubmit() && !showEditForm}
            <button class="btn btn-primary w-full mb-12" on:click={() => openAction('submit')}>
              📤 提交巡检单
            </button>
            <div class="text-muted fs-12">
              提交后将进入「待复核」状态，由现场调度处理
            </div>
          {:else if canCorrect() && !showEditForm}
            <div class="alert alert-warning mb-12">
              需要补正后才能提交
            </div>
          {:else if canReview()}
            <button class="btn btn-success w-full mb-12" on:click={() => openAction('pass')}>
              ✅ 复核通过并归档
            </button>
            <button class="btn btn-warning w-full mb-12" on:click={() => openAction('return')}>
              ↩️ 退回补正
            </button>
            <div class="text-muted fs-12">
              复核通过后将进入「待确认」状态，由景区经理确认
              <br />
              退回后返回票务专员处修改
            </div>
          {:else if canConfirm()}
            <button class="btn btn-success w-full mb-12" on:click={() => openAction('confirm')}>
              ✅ 确认归档
            </button>
            <button class="btn btn-warning w-full mb-12" on:click={() => openAction('reject')}>
              ↩️ 退回复核
            </button>
            <div class="text-muted fs-12">
              确认归档后工单将正式归档
              <br />
              退回复核后将返回现场调度处
            </div>
          {:else if order.status === 'archived'}
            <div class="alert alert-success">
              ✅ 该巡检单已归档
            </div>
          {:else}
            <div class="alert alert-info">
              当前处理人为：{order.current_handler_name}
              <br />
              请等待对应角色处理
            </div>
          {/if}
        </div>

        <div class="card mt-16">
          <h3>版本信息</h3>
          <div class="version-info">
            <div class="info-row">
              <span class="label">当前版本</span>
              <span class="value">v{order.version}</span>
            </div>
            <div class="info-row">
              <span class="label">最后更新</span>
              <span class="value fs-12">{order.updated_at}</span>
            </div>
          </div>
          <div class="text-muted fs-12 mt-8">
            系统使用乐观锁机制，提交时会校验版本号，避免并发冲突
          </div>
        </div>

        <div class="card mt-16">
          <h3>权限校验</h3>
          <div class="check-list">
            <div class="check-item">
              <span>{user?.role === 'ticket_clerk' ? '✅' : '⭕'}</span>
              <span>票务专员权限</span>
            </div>
            <div class="check-item">
              <span>{user?.role === 'site_dispatcher' ? '✅' : '⭕'}</span>
              <span>现场调度权限</span>
            </div>
            <div class="check-item">
              <span>{user?.role === 'scenic_manager' ? '✅' : '⭕'}</span>
              <span>景区经理权限</span>
            </div>
            <div class="check-item">
              <span>{order?.current_handler === user?.id ? '✅' : '❌'}</span>
              <span>是否为当前处理人</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  {/if}

  {#if showActionModal}
    <div class="modal-mask" on:click={() => showActionModal = false}>
      <div class="modal" on:click|stopPropagation>
        <div class="modal-header">
          <span>
            {actionType === 'submit' && '提交巡检单'}
            {actionType === 'pass' && '复核通过'}
            {actionType === 'return' && '退回补正'}
            {actionType === 'confirm' && '确认归档'}
            {actionType === 'reject' && '退回复核'}
          </span>
          <button class="close-btn" on:click={() => showActionModal = false}>×</button>
        </div>
        <div class="modal-body">
          {#if errorMsg}
            <div class="alert alert-error mb-16">
              <strong>操作失败：</strong>{errorMsg}
            </div>
          {/if}

          {#if actionType === 'submit'}
            <p>确定要提交该巡检单吗？提交后状态将变为「待复核」，由现场调度处理。</p>
            <div class="alert alert-warning mt-12">
              <strong>注意：</strong>提交前请确保已上传必要的设施巡检证据
            </div>
          {:else if actionType === 'pass'}
            <p>确定要复核通过该巡检单吗？复核后将进入「待确认」状态，由景区经理确认。</p>
            {#if order?.hazard_evidence_count > 0 && order?.rectification_evidence_count === 0}
              <div class="alert alert-error mt-12">
                <strong>⚠️ 资料缺失：</strong>存在隐患记录但缺少整改复查证据，无法归档
              </div>
            {/if}
          {:else if actionType === 'return'}
            <p>确定要将该巡检单退回补正吗？退回后将返回票务专员处。</p>
            <div class="form-item mt-12">
              <label class="form-label">退回原因</label>
              <textarea class="w-full" rows="3" bind:value={actionRemark} placeholder="请输入退回原因..."></textarea>
            </div>
          {:else if actionType === 'confirm'}
            <p>确定要确认归档该巡检单吗？归档后将不可修改。</p>
            <div class="form-item mt-12">
              <label class="form-label">备注（可选）</label>
              <textarea class="w-full" rows="3" bind:value={actionRemark} placeholder="输入备注..."></textarea>
            </div>
          {:else if actionType === 'reject'}
            <p>确定要将该巡检单退回复核吗？退回后将返回现场调度处。</p>
            <div class="form-item mt-12">
              <label class="form-label">退回原因</label>
              <textarea class="w-full" rows="3" bind:value={actionRemark} placeholder="请输入退回原因..."></textarea>
            </div>
          {/if}
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" on:click={() => showActionModal = false}>取消</button>
          <button class="btn {actionType === 'return' || actionType === 'reject' ? 'btn-warning' : 'btn-primary'}" on:click={submitAction}>
            确认
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .detail-page {
    max-width: 1200px;
    margin: 0 auto;
  }

  .page-header {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 20px;
  }

  .page-header h1 {
    font-size: 20px;
    flex: 1;
  }

  .detail-content {
    display: grid;
    grid-template-columns: 1fr 280px;
    gap: 20px;
  }

  .info-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 16px;
  }

  .order-basic {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .order-no {
    font-family: monospace;
    font-size: 16px;
    font-weight: 500;
    color: #1890ff;
  }

  .order-handlers {
    display: flex;
    gap: 24px;
  }

  .handler-item .label {
    color: #999;
    font-size: 13px;
  }

  .handler-item .value {
    margin-left: 4px;
  }

  .tabs {
    display: flex;
    border-bottom: 2px solid #f0f0f0;
    margin-bottom: 20px;
    background: white;
    padding: 0 20px;
    border-radius: 8px 8px 0 0;
  }

  .tab-item {
    padding: 14px 20px;
    cursor: pointer;
    position: relative;
    color: #666;
    transition: color 0.3s;
    font-size: 14px;
  }

  .tab-item.active {
    color: #1890ff;
    font-weight: 500;
  }

  .tab-item.active::after {
    content: '';
    position: absolute;
    bottom: -2px;
    left: 0;
    right: 0;
    height: 2px;
    background: #1890ff;
  }

  .info-section {
    margin-bottom: 24px;
  }

  .info-row {
    display: flex;
    padding: 10px 0;
    border-bottom: 1px solid #f5f5f5;
  }

  .info-row:last-child {
    border-bottom: none;
  }

  .info-label {
    width: 100px;
    color: #999;
    flex-shrink: 0;
  }

  .info-value {
    flex: 1;
    color: #333;
  }

  .evidence-summary-section h3 {
    font-size: 15px;
    margin-bottom: 16px;
    color: #333;
  }

  .evidence-cards {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
  }

  .evidence-card {
    padding: 16px;
    border: 1px solid #f0f0f0;
    border-radius: 8px;
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .evi-icon {
    font-size: 32px;
  }

  .evi-info {
    flex: 1;
  }

  .evi-count {
    font-size: 24px;
    font-weight: bold;
    color: #333;
  }

  .evi-label {
    font-size: 13px;
    color: #666;
    margin-top: 2px;
  }

  .evidence-group {
    margin-bottom: 24px;
  }

  .evidence-group:last-child {
    margin-bottom: 0;
  }

  .evidence-group h3 {
    font-size: 15px;
    margin-bottom: 12px;
    color: #333;
  }

  .empty-evidence {
    padding: 20px;
    text-align: center;
    color: #999;
    background: #fafafa;
    border-radius: 6px;
    font-size: 13px;
  }

  .attachment-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .attachment-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    background: #fafafa;
    border-radius: 6px;
    border: 1px solid #f0f0f0;
  }

  .att-icon {
    font-size: 18px;
  }

  .att-name {
    flex: 1;
    font-size: 13px;
  }

  .btn-delete {
    background: none;
    border: none;
    cursor: pointer;
    font-size: 16px;
    padding: 2px 6px;
    border-radius: 4px;
    transition: background 0.2s;
  }

  .btn-delete:hover {
    background: #fff1f0;
  }

  .upload-form {
    margin-bottom: 24px;
    padding-bottom: 20px;
    border-bottom: 1px solid #f0f0f0;
  }

  .upload-form h3 {
    font-size: 15px;
    margin-bottom: 12px;
    color: #333;
  }

  .upload-actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 8px;
  }

  .form-row {
    display: flex;
    gap: 12px;
  }

  .form-item-third {
    flex: 1;
  }

  .form-item-half {
    flex: 1;
  }

  .form-item {
    margin-bottom: 12px;
  }

  .form-label {
    display: block;
    font-size: 13px;
    color: #666;
    margin-bottom: 4px;
  }

  .edit-form-card {
    border: 2px solid #faad14;
  }

  .edit-form-card h3 {
    font-size: 15px;
    margin-bottom: 16px;
    color: #faad14;
  }

  .edit-form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
  }

  .alert-timeout {
    background: #fff7e6;
    border: 1px solid #ffd591;
    color: #d46b08;
  }

  .tag-confirm {
    background: #e6f7ff;
    color: #1890ff;
    border: 1px solid #91d5ff;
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

  .timeline-dot {
    position: absolute;
    left: -24px;
    top: 4px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #1890ff;
    border: 2px solid white;
    box-shadow: 0 0 0 2px #1890ff;
  }

  .timeline-item::before {
    content: '';
    position: absolute;
    left: -19px;
    top: 16px;
    bottom: 0;
    width: 2px;
    background: #f0f0f0;
  }

  .timeline-item:last-child::before {
    display: none;
  }

  .timeline-content {
    background: #fafafa;
    padding: 12px 16px;
    border-radius: 6px;
  }

  .timeline-header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 6px;
  }

  .action-text {
    font-weight: 500;
    color: #333;
  }

  .timeline-meta {
    font-size: 12px;
    color: #666;
    display: flex;
    gap: 8px;
    margin-bottom: 8px;
  }

  .timeline-remark {
    padding: 8px 12px;
    background: white;
    border-radius: 4px;
    border-left: 3px solid #faad14;
    font-size: 13px;
    margin-bottom: 8px;
  }

  .timeline-handler {
    padding: 4px 12px;
    background: #fff7e6;
    border-radius: 4px;
    border-left: 3px solid #fa8c16;
    font-size: 12px;
    color: #d46b08;
    margin-bottom: 4px;
  }

  .timeline-reason {
    padding: 4px 12px;
    background: #fff1f0;
    border-radius: 4px;
    border-left: 3px solid #ff4d4f;
    font-size: 12px;
    color: #cf1322;
    margin-bottom: 4px;
  }

  .timeline-status {
    font-size: 12px;
  }

  .add-note {
    margin-bottom: 20px;
    padding-bottom: 20px;
    border-bottom: 1px solid #f0f0f0;
  }

  .note-actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 8px;
  }

  .notes-list {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .note-item {
    padding: 12px;
    background: #fafafa;
    border-radius: 6px;
  }

  .note-header {
    display: flex;
    justify-content: space-between;
    margin-bottom: 8px;
  }

  .note-author {
    font-weight: 500;
  }

  .note-content {
    color: #333;
    line-height: 1.6;
  }

  .exceptions-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .exception-item {
    display: flex;
    gap: 12px;
    padding: 12px;
    background: #fff1f0;
    border-radius: 6px;
    border: 1px solid #ffa39e;
  }

  .ex-icon {
    font-size: 20px;
  }

  .ex-type {
    font-weight: 500;
    color: #ff4d4f;
    margin-bottom: 4px;
  }

  .ex-reason {
    font-size: 13px;
    margin-bottom: 4px;
  }

  .action-card h3 {
    font-size: 15px;
    margin-bottom: 16px;
    color: #333;
  }

  .version-info .info-row {
    display: flex;
    justify-content: space-between;
    padding: 8px 0;
    border-bottom: 1px solid #f5f5f5;
  }

  .version-info .info-row:last-child {
    border-bottom: none;
  }

  .version-info .label {
    color: #999;
    font-size: 13px;
  }

  .version-info .value {
    font-weight: 500;
  }

  .check-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .check-item {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
  }

  .loading, .empty {
    text-align: center;
    padding: 40px;
    color: #999;
  }

  .mt-8 {
    margin-top: 8px;
  }

  .mt-12 {
    margin-top: 12px;
  }

  .mt-16 {
    margin-top: 16px;
  }

  .mb-12 {
    margin-bottom: 12px;
  }

  .mb-16 {
    margin-bottom: 16px;
  }

  .fs-12 {
    font-size: 12px;
  }

  .fw-500 {
    font-weight: 500;
  }

  .w-full {
    width: 100%;
  }

  .text-muted {
    color: #999;
  }
</style>
