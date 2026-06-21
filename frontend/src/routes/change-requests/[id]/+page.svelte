<script lang="ts">
  import { currentUser, isLoggedIn, metaInfo } from '$lib/stores';
  import { api } from '$lib/api';
  import { goto } from '$app/navigation';
  import { onMount, onDestroy } from 'svelte';
  import { browser } from '$app/environment';
  import type {
    ChangeRequest, DetailResponse, ChangeRequestStatus, ProcessAction, ProcessRecord,
    ExceptionType, Attachment, AuditNote, ExceptionRecord, UserRole
  } from '$lib/types';
  import { page } from '$app/stores';

  let loading = true;
  let error = '';
  let detail: DetailResponse | null = null;

  let editMode = false;
  let editing: any = {};
  let savingEdit = false;
  let editAuditNote = '';

  let actionType: ProcessAction | '' = '';
  let actionComment = '';
  let actionEvidence = '';
  let actionExceptionType: ExceptionType | '' = '';
  let actionExceptionReason = '';
  let actionAuditNote = '';
  let executingAction = false;

  let newAttachment = '';
  let addingAttachment = false;

  let auditNoteType: 'comment' | 'warning' | 'flag' | 'exception' = 'comment';
  let auditNoteContent = '';
  let addingAuditNote = false;

  let resolvingExceptionId = 0;
  let resolutionText = '';
  let resolving = false;

  function requestId(): number {
    return Number($page.params.id);
  }

  async function loadDetail() {
    loading = true;
    error = '';
    try {
      detail = await api.getRequest(requestId());
      if ($currentUser && detail) {
        try {
          await api.lockRequest(detail.request.id);
        } catch {}
      }
    } catch (e: any) {
      if (e?.status === 409 && e?.body?.lockedBy) {
        error = `该异动申请正被 ${e.body.lockedBy} 编辑，可查看但无法办理`;
        detail = await api.getRequest(requestId());
      } else {
        error = e?.body?.error ?? '加载详情失败';
      }
    } finally {
      loading = false;
    }
  }

  onMount(async () => {
    if (!$isLoggedIn) {
      goto('/login');
      return;
    }
    await loadDetail();
  });

  onDestroy(() => {
    if (detail && $currentUser) {
      api.unlockRequest(detail.request.id).catch(() => {});
    }
  });

  function statusLabel(s: ChangeRequestStatus) {
    return $metaInfo?.statuses?.[s]?.label ?? s;
  }

  function changeTypeLabel(t: string) {
    return ($metaInfo as any)?.changeTypes?.[t] ?? t;
  }

  function urgencyLabel(u: string) {
    return ($metaInfo as any)?.urgencies?.[u] ?? u;
  }

  function exceptionLabel(t: ExceptionType) {
    return ($metaInfo as any)?.exceptionTypes?.[t] ?? t;
  }

  function roleLabel(r: UserRole) {
    return ($metaInfo as any)?.roles?.[r] ?? r;
  }

  function actionLabel(a: ProcessAction) {
    const map: Record<ProcessAction, string> = {
      create: '创建异动申请',
      submit: '提交复核',
      transfer_salary_review_pass: '调岗调薪复核通过',
      transfer_salary_review_reject: '调岗调薪复核退回',
      budget_verify_pass: '预算校验通过',
      budget_verify_reject: '预算校验退回',
      effective_confirm_pass: '生效确认通过',
      effective_confirm_reject: '生效确认退回',
      correction_submit: '补正信息',
      return: '退回补正',
      archive: '归档',
    };
    return map[a] ?? a;
  }

  $: availableActions = (() => {
    if (!$currentUser || !detail) return [];
    const role = $currentUser.role;
    const status = detail.request.status;
    const actions: { value: ProcessAction; label: string; type: 'primary' | 'danger' | 'default' }[] = [];

    if (role === 'hr_specialist') {
      if (status === 'draft' || status === 'pending_correction') {
        actions.push({ value: 'submit', label: '提交复核', type: 'primary' });
      }
    }
    if (role === 'salary_supervisor') {
      if (status === 'pending_transfer_salary_review') {
        actions.push({ value: 'transfer_salary_review_pass', label: '调岗调薪复核通过', type: 'primary' });
        actions.push({ value: 'transfer_salary_review_reject', label: '调岗调薪复核退回', type: 'danger' });
        actions.push({ value: 'return', label: '退回补正', type: 'danger' });
      }
      if (status === 'pending_budget_verify') {
        actions.push({ value: 'budget_verify_pass', label: '预算校验通过', type: 'primary' });
        actions.push({ value: 'budget_verify_reject', label: '预算校验退回', type: 'danger' });
        actions.push({ value: 'return', label: '退回补正', type: 'danger' });
      }
    }
    if (role === 'hrbp_manager') {
      if (status === 'pending_effective_confirm') {
        actions.push({ value: 'effective_confirm_pass', label: '生效确认通过', type: 'primary' });
        actions.push({ value: 'effective_confirm_reject', label: '生效确认退回', type: 'danger' });
      }
      if (status === 'archived' || status === 'pending_effective_confirm') {
        actions.push({ value: 'archive', label: '归档', type: 'default' });
      }
    }
    return actions;
  })();

  $: canEdit = (() => {
    if (!$currentUser || !detail) return false;
    if ($currentUser.role !== 'hr_specialist') return false;
    return ['draft', 'pending_correction'].includes(detail.request.status);
  })();

  function startEdit() {
    if (!detail) return;
    const r = detail.request;
    editing = {
      employee_id: r.employee_id,
      employee_name: r.employee_name,
      employee_department: r.employee_department,
      current_position: r.current_position,
      current_salary: r.current_salary,
      change_type: r.change_type,
      target_department: r.target_department ?? '',
      target_position: r.target_position ?? '',
      target_salary: r.target_salary ?? '',
      effective_date: r.effective_date,
      urgency: r.urgency,
      due_date: r.due_date ?? '',
    };
    editMode = true;
  }

  async function saveEdit() {
    if (!detail) return;
    savingEdit = true;
    error = '';
    try {
      const payload: any = { ...editing };
      if (!payload.target_department) payload.target_department = null;
      if (!payload.target_position) payload.target_position = null;
      if (!payload.target_salary) payload.target_salary = null;
      if (!payload.due_date) payload.due_date = null;
      if (payload.current_salary) payload.current_salary = Number(payload.current_salary);
      if (payload.target_salary) payload.target_salary = Number(payload.target_salary);

      const res = await api.updateRequest(detail.request.id, payload);
      detail.request = res.request;

      if (editAuditNote.trim()) {
        await api.addAuditNote(detail.request.id, {
          note_type: 'comment',
          content: `[补正说明] ${editAuditNote.trim()}`,
        });
      }

      editMode = false;
      editAuditNote = '';
      await loadDetail();
    } catch (e: any) {
      if (e?.status === 409) {
        error = e?.body?.error ?? '并发冲突，请刷新后重试';
      } else {
        error = e?.body?.error ?? '保存失败';
      }
    } finally {
      savingEdit = false;
    }
  }

  function cancelEdit() {
    editMode = false;
  }

  async function executeAction() {
    if (!detail || !actionType) return;
    executingAction = true;
    error = '';
    try {
      const payload: any = {
        action: actionType,
        expected_version: detail.request.version,
      };
      if (actionComment.trim()) payload.comment = actionComment.trim();
      if (actionEvidence.trim()) payload.evidence = actionEvidence.trim();
      if (actionExceptionType) payload.exception_type = actionExceptionType;
      if (actionExceptionReason.trim()) payload.exception_reason = actionExceptionReason.trim();
      if (actionAuditNote.trim()) payload.audit_note = actionAuditNote.trim();

      const res = await api.actionRequest(detail.request.id, payload);
      detail.request = res.request;
      actionType = '';
      actionComment = '';
      actionEvidence = '';
      actionExceptionType = '';
      actionExceptionReason = '';
      actionAuditNote = '';
      await loadDetail();
    } catch (e: any) {
      if (e?.status === 409) {
        error = e?.body?.error ?? '并发冲突，请刷新后重试';
      } else {
        error = e?.body?.error ?? '操作失败';
      }
    } finally {
      executingAction = false;
    }
  }

  async function addAttachment() {
    if (!detail || !newAttachment.trim()) return;
    addingAttachment = true;
    try {
      const res = await api.addAttachment(detail.request.id, {
        file_name: newAttachment.trim(),
        file_type: 'application/pdf',
        file_size: Math.floor(Math.random() * 500000),
      });
      detail.attachments.unshift(res.attachment);
      newAttachment = '';
    } catch (e: any) {
      error = e?.body?.error ?? '添加附件失败';
    } finally {
      addingAttachment = false;
    }
  }

  async function removeAttachment(id: number) {
    if (!detail) return;
    try {
      await api.deleteAttachment(id);
      detail.attachments = detail.attachments.filter((a) => a.id !== id);
    } catch (e: any) {
      error = e?.body?.error ?? '删除失败';
    }
  }

  async function addAuditNote() {
    if (!detail || !auditNoteContent.trim()) return;
    addingAuditNote = true;
    try {
      const res = await api.addAuditNote(detail.request.id, {
        note_type: auditNoteType,
        content: auditNoteContent.trim(),
      });
      detail.auditNotes.unshift(res.note);
      auditNoteContent = '';
    } catch (e: any) {
      error = e?.body?.error ?? '添加备注失败';
    } finally {
      addingAuditNote = false;
    }
  }

  async function resolveException(id: number) {
    if (!resolutionText.trim()) return;
    resolving = true;
    try {
      const res = await api.resolveException(id, { resolution: resolutionText.trim() });
      if (detail) {
        const idx = detail.exceptions.findIndex((e) => e.id === id);
        if (idx >= 0) detail.exceptions[idx] = res.exception;
      }
      resolvingExceptionId = 0;
      resolutionText = '';
    } catch (e: any) {
      error = e?.body?.error ?? '处理失败';
    } finally {
      resolving = false;
    }
  }

  $: showTransfer = detail && (detail.request.change_type === 'transfer' || detail.request.change_type === 'transfer_and_salary');
  $: showSalary = detail && (detail.request.change_type === 'salary_adjust' || detail.request.change_type === 'transfer_and_salary');
  $: openExceptions = detail?.exceptions.filter((e) => e.status === 'open') ?? [];
  $: resolvedExceptions = detail?.exceptions.filter((e) => e.status === 'resolved') ?? [];
</script>

{#if loading}
  <div class="text-muted text-center mt-4">加载中...</div>
{:else if !detail}
  <div class="alert alert-error">加载失败</div>
{:else}
  <div class="flex-between mb-3">
    <div>
      <a href="/" on:click|preventDefault={() => goto('/')}>← 返回异动申请列表</a>
    </div>
    <div class="flex gap-2">
      <button class="btn" on:click={loadDetail}>刷新</button>
      {#if canEdit && !editMode}
        <button class="btn btn-primary" on:click={startEdit}>
          {detail.request.status === 'pending_correction' ? '补正信息' : '编辑异动申请'}
        </button>
      {/if}
    </div>
  </div>

  {#if error}
    <div class="alert alert-error">{error}</div>
  {/if}

  <div class="card mb-4">
    <div class="card-header">
      <div class="flex gap-3" style="align-items: center;">
        <h3 class="card-title">{detail.request.request_no} - {detail.request.employee_name}</h3>
        {#if detail.request.is_overdue}
          <span class="badge-overdue">已逾期</span>
        {:else if detail.request.is_near_due}
          <span class="badge-near-due">临期</span>
        {/if}
        {#if detail.request.status === 'archived'}
          <span class="tag tag-success">{statusLabel(detail.request.status)}</span>
        {:else if detail.request.status === 'pending_correction'}
          <span class="tag tag-warning">{statusLabel(detail.request.status)}</span>
        {:else if detail.request.status === 'draft'}
          <span class="tag">{statusLabel(detail.request.status)}</span>
        {:else}
          <span class="tag tag-info">{statusLabel(detail.request.status)}</span>
        {/if}
        {#if detail.request.urgency === 'high'}
          <span class="tag tag-danger">{urgencyLabel(detail.request.urgency)}</span>
        {/if}
      </div>
    </div>
    <div class="card-body">
      {#if editMode}
        <div class="alert alert-info">编辑异动申请信息，保存后将记录到审计轨迹中。</div>

        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">员工工号</label>
            <input class="form-input" bind:value={editing.employee_id} />
          </div>
          <div class="form-group">
            <label class="form-label">员工姓名</label>
            <input class="form-input" bind:value={editing.employee_name} />
          </div>
          <div class="form-group">
            <label class="form-label">所属部门</label>
            <input class="form-input" bind:value={editing.employee_department} />
          </div>
        </div>

        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">当前岗位</label>
            <input class="form-input" bind:value={editing.current_position} />
          </div>
          <div class="form-group">
            <label class="form-label">当前薪酬</label>
            <input class="form-input" type="number" bind:value={editing.current_salary} />
          </div>
          <div class="form-group">
            <label class="form-label">异动类型</label>
            <select class="form-select" bind:value={editing.change_type}>
              <option value="transfer">调岗</option>
              <option value="salary_adjust">调薪</option>
              <option value="transfer_and_salary">调岗调薪</option>
            </select>
          </div>
        </div>

        {#if editing.change_type === 'transfer' || editing.change_type === 'transfer_and_salary'}
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">目标部门</label>
              <input class="form-input" bind:value={editing.target_department} />
            </div>
            <div class="form-group">
              <label class="form-label">目标岗位</label>
              <input class="form-input" bind:value={editing.target_position} />
            </div>
          </div>
        {/if}

        {#if editing.change_type === 'salary_adjust' || editing.change_type === 'transfer_and_salary'}
          <div class="form-group">
            <label class="form-label">目标薪酬</label>
            <input class="form-input" type="number" bind:value={editing.target_salary} />
          </div>
        {/if}

        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">生效日期</label>
            <input class="form-input" type="date" bind:value={editing.effective_date} />
          </div>
          <div class="form-group">
            <label class="form-label">截止日期</label>
            <input class="form-input" type="date" bind:value={editing.due_date} />
          </div>
          <div class="form-group">
            <label class="form-label">紧急度</label>
            <select class="form-select" bind:value={editing.urgency}>
              <option value="low">低</option>
              <option value="normal">普通</option>
              <option value="high">紧急</option>
            </select>
          </div>
        </div>

        <div class="divider mt-4"></div>
        <div class="form-group">
          <label class="form-label">补正说明（审计备注，保存后自动写入审计轨迹）</label>
          <textarea class="form-textarea" rows="2" placeholder="说明本次补正修改的内容和原因，例如：修正目标岗位名称" bind:value={editAuditNote}></textarea>
        </div>

        <div class="mt-3 flex gap-2">
          <button class="btn btn-primary" on:click={saveEdit} disabled={savingEdit}>
            {savingEdit ? '保存中...' : '保存异动申请'}
          </button>
          <button class="btn" on:click={cancelEdit}>取消</button>
        </div>
      {:else}
        <div class="grid-3">
          <div>
            <div class="text-sm text-muted">员工工号</div>
            <div><strong>{detail.request.employee_id}</strong></div>
          </div>
          <div>
            <div class="text-sm text-muted">员工姓名</div>
            <div><strong>{detail.request.employee_name}</strong></div>
          </div>
          <div>
            <div class="text-sm text-muted">所属部门</div>
            <div><strong>{detail.request.employee_department}</strong></div>
          </div>
        </div>

        <div class="divider"></div>

        <div class="grid-3">
          <div>
            <div class="text-sm text-muted">当前岗位</div>
            <div>{detail.request.current_position}</div>
          </div>
          <div>
            <div class="text-sm text-muted">当前薪酬</div>
            <div>¥{detail.request.current_salary.toLocaleString()}</div>
          </div>
          <div>
            <div class="text-sm text-muted">异动类型</div>
            <div><span class="tag tag-primary">{changeTypeLabel(detail.request.change_type)}</span></div>
          </div>
        </div>

        {#if showTransfer}
          <div class="divider"></div>
          <div class="grid-2">
            <div>
              <div class="text-sm text-muted">目标部门</div>
              <div><strong>{detail.request.target_department || '-'}</strong></div>
            </div>
            <div>
              <div class="text-sm text-muted">目标岗位</div>
              <div><strong>{detail.request.target_position || '-'}</strong></div>
            </div>
          </div>
        {/if}

        {#if showSalary}
          <div class="divider"></div>
          <div class="grid-2">
            <div>
              <div class="text-sm text-muted">目标薪酬</div>
              <div><strong>¥{(detail.request.target_salary ?? 0).toLocaleString()}</strong></div>
            </div>
            <div>
              <div class="text-sm text-muted">预算影响</div>
              <div class={detail.request.budget_impact > 0 ? 'text-danger' : ''}>
                <strong>{detail.request.budget_impact > 0 ? '+' : ''}¥{detail.request.budget_impact.toLocaleString()}</strong>
              </div>
            </div>
          </div>
        {/if}

        <div class="divider"></div>

        <div class="grid-3">
          <div>
            <div class="text-sm text-muted">生效日期</div>
            <div>{detail.request.effective_date}</div>
          </div>
          <div>
            <div class="text-sm text-muted">截止日期</div>
            <div>
              {detail.request.due_date || '-'}
              {#if detail.request.is_overdue}
                <span class="badge-overdue ml-2">已逾期</span>
              {:else if detail.request.is_near_due}
                <span class="badge-near-due ml-2">临期</span>
              {/if}
            </div>
          </div>
          <div>
            <div class="text-sm text-muted">登记人</div>
            <div>{detail.request.created_by}</div>
          </div>
        </div>

        <div class="divider"></div>
        <div class="text-sm text-muted">
          创建时间：{detail.request.created_at} ｜ 更新时间：{detail.request.updated_at} ｜ 版本：v{detail.request.version}
        </div>
      {/if}
    </div>
  </div>

  {#if availableActions.length > 0}
    <div class="card mb-4">
      <div class="card-header">
        <h3 class="card-title">办理异动申请</h3>
      </div>
      <div class="card-body">
        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">操作</label>
            <select class="form-select" bind:value={actionType}>
              <option value="">请选择操作</option>
              {#each availableActions as act}
                <option value={act.value}>{act.label}</option>
              {/each}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">办理证据</label>
            <input class="form-input" placeholder="例如：部门负责人签字扫描件" bind:value={actionEvidence} />
          </div>
        </div>

        {#if actionType.includes('reject') || actionType === 'return'}
          <div class="alert alert-warning mt-2">
            退回时需要登记异常原因，异常将同步写入异动申请的异常记录。
          </div>
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">异常类型</label>
              <select class="form-select" bind:value={actionExceptionType}>
                <option value="">请选择</option>
                <option value="missing_materials">缺材料</option>
                <option value="returned">退回</option>
                <option value="overdue">逾期</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">异常原因</label>
              <input class="form-input" placeholder="详细描述退回原因" bind:value={actionExceptionReason} />
            </div>
          </div>
        {/if}

        <div class="form-group">
          <label class="form-label">办理备注</label>
          <textarea class="form-textarea" rows="2" placeholder="办理意见或备注（可选）" bind:value={actionComment}></textarea>
        </div>

        <div class="form-group">
          <label class="form-label">审计备注（可选，提交后自动写入审计轨迹）</label>
          <textarea class="form-textarea" rows="2" placeholder="审计追踪备注，例如：复核时核对了薪酬制度第3条" bind:value={actionAuditNote}></textarea>
        </div>

        <div class="text-sm text-muted mb-3">
          办理证据、异常原因和审计备注将分别写入处理记录、异常记录和审计备注表
        </div>

        <button
          class="btn btn-primary"
          on:click={executeAction}
          disabled={!actionType || executingAction}
        >
          {executingAction ? '处理中...' : '确认办理'}
        </button>
      </div>
    </div>
  {/if}

  <div class="card mb-4">
    <div class="card-header">
      <h3 class="card-title">附件材料</h3>
    </div>
    <div class="card-body">
      {#if $currentUser?.role === 'hr_specialist' && detail.request.status !== 'archived'}
        <div class="flex gap-2 mb-3">
          <input class="form-input" placeholder="输入文件名模拟上传附件（例如：调岗审批单.pdf）" bind:value={newAttachment} />
          <button class="btn btn-primary" on:click={addAttachment} disabled={addingAttachment}>
            {addingAttachment ? '添加中...' : '添加附件'}
          </button>
        </div>
      {/if}

      {#if detail.attachments.length === 0}
        <div class="text-muted text-sm">暂无附件</div>
      {:else}
        <table class="data-table">
          <thead>
            <tr>
              <th>文件名</th>
              <th>类型</th>
              <th>大小</th>
              <th>上传人</th>
              <th>上传时间</th>
              {#if $currentUser?.role === 'hr_specialist' || $currentUser?.role === 'hrbp_manager'}
                <th>操作</th>
              {/if}
            </tr>
          </thead>
          <tbody>
            {#each detail.attachments as att (att.id)}
              <tr>
                <td>📎 {att.file_name}</td>
                <td>{att.file_type || '-'}</td>
                <td>{att.file_size ? (att.file_size / 1024).toFixed(1) + ' KB' : '-'}</td>
                <td>{att.uploaded_by}</td>
                <td>{att.uploaded_at}</td>
                {#if ($currentUser?.role === 'hr_specialist' && att.uploaded_by === $currentUser?.username) || $currentUser?.role === 'hrbp_manager'}
                  <td>
                    <button class="btn btn-sm btn-danger" on:click={() => removeAttachment(att.id)}>删除</button>
                  </td>
                {:else if $currentUser?.role}
                  <td>-</td>
                {/if}
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </div>
  </div>

  <div class="card mb-4">
    <div class="card-header">
      <h3 class="card-title">异常记录</h3>
    </div>
    <div class="card-body">
      {#if openExceptions.length > 0}
        <div class="mb-3">
          <h4 style="margin: 0 0 8px 0; font-size: 13px; color: var(--color-danger);">待处理异常</h4>
          {#each openExceptions as ex (ex.id)}
            <div class="alert alert-error mb-2" style="margin-bottom: 10px;">
              <div class="flex-between">
                <div>
                  <strong>{exceptionLabel(ex.exception_type)}</strong>
                  <span class="text-sm ml-2">登记人：{ex.operator || 'system'} ｜ {ex.created_at}</span>
                </div>
              </div>
              <div class="mt-2">{ex.exception_reason}</div>
              {#if resolvingExceptionId === ex.id}
                <div class="mt-2">
                  <div class="form-group">
                    <label class="form-label">处理说明</label>
                    <textarea class="form-textarea" rows="2" bind:value={resolutionText} placeholder="请填写处理说明"></textarea>
                  </div>
                  <div class="flex gap-2">
                    <button class="btn btn-sm btn-primary" on:click={() => resolveException(ex.id)} disabled={resolving}>
                      {resolving ? '处理中...' : '标记已处理'}
                    </button>
                    <button class="btn btn-sm" on:click={() => { resolvingExceptionId = 0; resolutionText = ''; }}>取消</button>
                  </div>
                </div>
              {:else}
                <div class="mt-2">
                  <button class="btn btn-sm" on:click={() => { resolvingExceptionId = ex.id; }}>处理此异常</button>
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}

      {#if resolvedExceptions.length > 0}
        <h4 style="margin: 0 0 8px 0; font-size: 13px; color: var(--color-text-muted);">已处理异常</h4>
        {#each resolvedExceptions as ex (ex.id)}
          <div class="alert alert-success mb-2" style="margin-bottom: 10px;">
            <div class="flex-between">
              <div>
                <strong>{exceptionLabel(ex.exception_type)}</strong>
                <span class="text-sm ml-2">{ex.created_at} → {ex.resolved_at}</span>
              </div>
              <span class="tag tag-success">已处理</span>
            </div>
            <div class="mt-1 text-sm"><strong>异常原因：</strong>{ex.exception_reason}</div>
            {#if ex.resolution}
              <div class="text-sm mt-1"><strong>处理说明：</strong>{ex.resolution}</div>
            {/if}
          </div>
        {/each}
      {/if}

      {#if detail.exceptions.length === 0}
        <div class="text-muted text-sm">暂无异常记录</div>
      {/if}
    </div>
  </div>

  <div class="card mb-4">
    <div class="card-header">
      <h3 class="card-title">异动申请处理记录（审计轨迹）</h3>
    </div>
    <div class="card-body">
      {#if detail.processRecords.length === 0}
        <div class="text-muted text-sm">暂无处理记录</div>
      {:else}
        <div class="timeline">
          {#each detail.processRecords as pr (pr.id)}
            <div class="timeline-item">
              <div class="flex-between">
                <div>
                  <strong>{actionLabel(pr.action)}</strong>
                  <span class="text-sm ml-2">
                    {pr.from_status ? statusLabel(pr.from_status as ChangeRequestStatus) + ' → ' : ''}
                    <span style="color: var(--color-primary)">{statusLabel(pr.to_status)}</span>
                  </span>
                </div>
                <div class="text-sm text-muted">
                  {roleLabel(pr.operator_role)} · {pr.operator} · {pr.created_at}
                </div>
              </div>
              {#if pr.evidence}
                <div class="text-sm mt-1"><strong>办理证据：</strong>{pr.evidence}</div>
              {/if}
              {#if pr.comment}
                <div class="text-sm mt-1"><strong>办理备注：</strong>{pr.comment}</div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>

  <div class="card mb-4">
    <div class="card-header">
      <h3 class="card-title">审计备注</h3>
    </div>
    <div class="card-body">
      <div class="flex gap-2 mb-3">
        <select class="form-select" style="width: 140px;" bind:value={auditNoteType}>
          <option value="comment">备注</option>
          <option value="warning">提醒</option>
          <option value="flag">标记</option>
          <option value="exception">异常提示</option>
        </select>
        <input class="form-input" placeholder="添加审计备注..." bind:value={auditNoteContent} />
        <button class="btn btn-primary" on:click={addAuditNote} disabled={addingAuditNote}>
          {addingAuditNote ? '添加中...' : '添加备注'}
        </button>
      </div>

      {#if detail.auditNotes.length === 0}
        <div class="text-muted text-sm">暂无审计备注</div>
      {:else}
        {#each detail.auditNotes as note (note.id)}
          <div class="mb-2" style="padding: 10px; background: #f8fafc; border-radius: 6px;">
            <div class="flex-between">
              <div>
                {#if note.note_type === 'comment'}
                  <span class="tag">备注</span>
                {:else if note.note_type === 'warning'}
                  <span class="tag tag-warning">提醒</span>
                {:else if note.note_type === 'flag'}
                  <span class="tag tag-info">标记</span>
                {:else if note.note_type === 'exception'}
                  <span class="tag tag-danger">异常</span>
                {/if}
                <span class="text-sm ml-2">{roleLabel(note.operator_role)} · {note.operator}</span>
              </div>
              <div class="text-sm text-muted">{note.created_at}</div>
            </div>
            <div class="mt-1">{note.content}</div>
          </div>
        {/each}
      {/if}
    </div>
  </div>
{/if}
