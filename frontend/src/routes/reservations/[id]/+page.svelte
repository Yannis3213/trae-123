<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { currentUser } from '$lib/stores';
  import type {
    ExperimentReservation,
    ReservationRecord,
    AuditLog,
    StatusTransitionRequest,
  } from '$lib/types';
  import ReservationForm from '$lib/components/ReservationForm.svelte';

  $: user = $currentUser;
  $: reservationId = $page.params.id;

  let reservation: ExperimentReservation | null = null;
  let records: ReservationRecord[] = [];
  let auditLogs: AuditLog[] = [];
  let activeTab = 'basic';
  let loading = true;
  let error = '';

  let showTransitionModal = false;
  let transitionTo = '';
  let transitionRemark = '';
  let deanOpinion = '';
  let closeReason = '';
  let transitionSubmitting = false;
  let transitionError = '';

  let showEditModal = false;
  let editSubmitting = false;
  let editError = '';
  let editSuccess = '';
  let editFormRef: ReservationForm;

  let showSupplementModal = false;
  let supplementContent = '';
  let supplementRemark = '';
  let supplementSubmitting = false;
  let supplementError = '';

  async function loadAll() {
    loading = true;
    error = '';
    try {
      const [rRes, recRes, aRes] = await Promise.all([
        fetch(`/api/reservations/${reservationId}`),
        fetch(`/api/reservations/${reservationId}/records`),
        fetch(`/api/reservations/${reservationId}/audit`),
      ]);
      if (!rRes.ok) throw new Error('预约单不存在');
      reservation = await rRes.json();
      records = await recRes.json();
      auditLogs = await aRes.json();
    } catch (e) {
      error = '加载失败：' + (e as Error).message;
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    loadAll();
  });

  function statusBadge(status: string) {
    if (status === '待派发') return 'badge badge-pending';
    if (status === '处理中') return 'badge badge-processing';
    return 'badge badge-closed';
  }

  function canTransitionTo(status: string): string {
    if (!user) return '';
    if (user.role === '实验室管理员' && status === '待派发') return '处理中';
    if (user.role === '学院负责人' && status === '处理中') return '已关闭';
    return '';
  }

  function canEdit(): boolean {
    if (!user || !reservation) return false;
    if (reservation.status === '已关闭') return false;
    if (user.role !== '实验助教') return false;
    if (reservation.ta_id !== user.id) return false;
    return true;
  }

  function canSupplement(): boolean {
    if (!user || !reservation) return false;
    if (reservation.status === '已关闭') return false;
    if (user.role !== '实验助教') return false;
    if (reservation.ta_id !== user.id) return false;
    return true;
  }

  function parseApiError(text: string): string {
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed === 'string') return parsed;
      return text;
    } catch {
      return text.replace(/^"|"$/g, '');
    }
  }

  function openTransition(target: string) {
    transitionTo = target;
    transitionRemark = '';
    deanOpinion = '';
    closeReason = '';
    transitionError = '';
    transitionSubmitting = false;
    showTransitionModal = true;
  }

  async function doTransition() {
    if (!reservation || !user) return;
    transitionSubmitting = true;
    transitionError = '';
    try {
      const req: StatusTransitionRequest = {
        reservation_id: reservation.id,
        version: reservation.version,
        operator_id: user.id,
        new_status: transitionTo,
        remark: transitionRemark || undefined,
        dean_opinion: deanOpinion || undefined,
        close_reason: closeReason || undefined,
      };
      const res = await fetch('/api/reservations/transition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
      });
      if (!res.ok) {
        transitionError = parseApiError(await res.text());
        await loadAll();
        return;
      }
      showTransitionModal = false;
      await loadAll();
    } catch (e) {
      transitionError = (e as Error).message;
    } finally {
      transitionSubmitting = false;
    }
  }

  function openEdit() {
    showEditModal = true;
    editError = '';
    editSuccess = '';
    editSubmitting = false;
  }

  async function doEdit() {
    if (!reservation || !user) return;
    const err = editFormRef.validate();
    if (err) {
      editError = err;
      return;
    }
    editSubmitting = true;
    editError = '';
    try {
      const payload = editFormRef.getPayload();
      const res = await fetch('/api/reservations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        editError = parseApiError(await res.text());
        await loadAll();
        return;
      }
      editSuccess = '补正成功，版本号已递增，正在刷新...';
      setTimeout(async () => {
        showEditModal = false;
        await loadAll();
      }, 900);
    } catch (e) {
      editError = (e as Error).message;
    } finally {
      editSubmitting = false;
    }
  }

  async function doSupplement() {
    if (!reservation || !user) return;
    if (!supplementContent.trim()) {
      supplementError = '请填写补录内容';
      return;
    }
    supplementSubmitting = true;
    supplementError = '';
    try {
      let data: any;
      try {
        data = { content: JSON.parse(supplementContent) };
      } catch {
        data = { content: supplementContent };
      }
      const res = await fetch('/api/reservations/supplement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservation_id: reservation.id,
          operator_id: user.id,
          record_data: data,
          remark: supplementRemark || undefined,
        }),
      });
      if (!res.ok) {
        supplementError = parseApiError(await res.text());
        await loadAll();
        return;
      }
      showSupplementModal = false;
      supplementContent = '';
      supplementRemark = '';
      await loadAll();
    } catch (e) {
      supplementError = (e as Error).message;
    } finally {
      supplementSubmitting = false;
    }
  }

  $: originalRecords = records.filter((r) => r.source === '原始记录');
  $: supplementalRecords = records.filter((r) => r.source === '补录记录');

  function formatData(data: Record<string, any>): string {
    if (typeof data.content === 'string') return data.content;
    if (data.content !== undefined) {
      try {
        return JSON.stringify(data.content, null, 2);
      } catch {
        return String(data.content);
      }
    }
    try {
      return JSON.stringify(data, null, 2);
    } catch {
      return String(data);
    }
  }

  function formatTime(t: string): string {
    try {
      return new Date(t).toLocaleString('zh-CN');
    } catch {
      return t;
    }
  }
</script>

<div>
  <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;">
    <button class="btn" on:click={() => goto('/reservations')}>← 返回列表</button>
    <button class="btn" on:click={loadAll}>🔄 刷新</button>
    {#if reservation && canTransitionTo(reservation.status)}
      <button class="btn btn-primary" on:click={() => openTransition(canTransitionTo(reservation.status))}>
        变更为「{canTransitionTo(reservation.status)}」
      </button>
    {/if}
    {#if canEdit()}
      <button class="btn btn-success" on:click={openEdit}>
        ✏️ 补正（编辑三模块信息）
      </button>
    {/if}
    {#if canSupplement()}
      <button class="btn" on:click={() => { showSupplementModal = true; supplementError = ''; }}>
        📎 提交补录记录
      </button>
    {/if}
  </div>

  {#if loading}
    <div class="alert alert-warning">加载中...</div>
  {:else if error}
    <div class="alert alert-error">{error}</div>
  {:else if reservation}
    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <span class="card-title">{reservation.reservation_no}</span>
          <span class={statusBadge(reservation.status)}>{reservation.status}</span>
          <span style="font-size:12px;color:var(--color-text-muted);">版本 v{reservation.version}</span>
          {#if reservation.handler_name}
            <span style="font-size:12px;color:var(--color-text-muted);">处理人：{reservation.handler_name}</span>
          {/if}
        </div>
        <div style="font-size:12px;color:var(--color-text-muted);">
          创建：{formatTime(reservation.created_at)} · 更新：{formatTime(reservation.updated_at)}
        </div>
      </div>
      <div class="info-grid">
        <div class="info-item"><span class="info-label">课程名称：</span><span class="info-value">{reservation.course_name}</span></div>
        <div class="info-item"><span class="info-label">实验项目：</span><span class="info-value">{reservation.experiment_name}</span></div>
        <div class="info-item"><span class="info-label">实验室：</span><span class="info-value">{reservation.lab_room}</span></div>
        <div class="info-item"><span class="info-label">班级：</span><span class="info-value">{reservation.class_name}</span></div>
        <div class="info-item"><span class="info-label">学生人数：</span><span class="info-value">{reservation.student_count} 人</span></div>
        <div class="info-item"><span class="info-label">实验助教：</span><span class="info-value">{reservation.ta_name}</span></div>
        <div class="info-item"><span class="info-label">预约日期：</span><span class="info-value">{reservation.scheduled_date}</span></div>
        <div class="info-item"><span class="info-label">时间节次：</span><span class="info-value">{reservation.scheduled_time_slot}</span></div>
        <div class="info-item"><span class="info-label">处理人：</span><span class="info-value">{reservation.handler_name || '-'}</span></div>
        {#if reservation.dean_opinion}
          <div class="info-item" style="grid-column: 1 / -1;"><span class="info-label">学院负责人意见：</span><span class="info-value">{reservation.dean_opinion}</span></div>
        {/if}
        {#if reservation.close_reason}
          <div class="info-item" style="grid-column: 1 / -1;"><span class="info-label">关闭原因：</span><span class="info-value">{reservation.close_reason}</span></div>
        {/if}
        {#if reservation.audit_remark}
          <div class="info-item" style="grid-column: 1 / -1;"><span class="info-label">审计备注：</span><span class="info-value">{reservation.audit_remark}</span></div>
        {/if}
      </div>
    </div>

    <div class="tabs-container">
      <div class="tabs-header">
        <button class="tab-btn {activeTab === 'basic' ? 'active' : ''}" on:click={() => (activeTab = 'basic')}>实验预约</button>
        <button class="tab-btn {activeTab === 'materials' ? 'active' : ''}" on:click={() => (activeTab = 'materials')}>耗材申领</button>
        <button class="tab-btn {activeTab === 'safety' ? 'active' : ''}" on:click={() => (activeTab = 'safety')}>安全确认</button>
        <button class="tab-btn {activeTab === 'records' ? 'active' : ''}" on:click={() => (activeTab = 'records')}>原始/补录记录</button>
        <button class="tab-btn {activeTab === 'audit' ? 'active' : ''}" on:click={() => (activeTab = 'audit')}>审计轨迹</button>
      </div>

      <div class="tab-content">
        {#if activeTab === 'basic'}
          <div>
            <div class="section-title">实验目的</div>
            <p style="margin-bottom:20px;line-height:1.8;">{reservation.experiment_purpose}</p>
            <div class="section-title">实验内容</div>
            <p style="line-height:1.8;white-space:pre-wrap;">{reservation.experiment_content}</p>
          </div>
        {:else if activeTab === 'materials'}
          <div>
            <div class="section-title">耗材申领清单</div>
            <table class="material-table">
              <thead>
                <tr>
                  <th style="width:50px;">序号</th>
                  <th>耗材名称</th>
                  <th>规格型号</th>
                  <th style="width:120px;">申领数量</th>
                  <th style="width:80px;">单位</th>
                </tr>
              </thead>
              <tbody>
                {#each reservation.materials as m, i}
                  <tr>
                    <td style="text-align:center;">{i + 1}</td>
                    <td>{m.name}</td>
                    <td>{m.spec}</td>
                    <td style="text-align:center;">{m.quantity}</td>
                    <td style="text-align:center;">{m.unit}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else if activeTab === 'safety'}
          <div>
            <div class="section-title">安全确认项</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;">
              <div style="padding:12px;border:1px solid var(--color-border);border-radius:8px;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span>安全培训与交底</span>
                  <span class="badge {reservation.safety.safety_briefing ? 'badge-closed' : 'badge-pending'}">
                    {reservation.safety.safety_briefing ? '已完成' : '未完成'}
                  </span>
                </div>
              </div>
              <div style="padding:12px;border:1px solid var(--color-border);border-radius:8px;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span>仪器设备检查</span>
                  <span class="badge {reservation.safety.equipment_check ? 'badge-closed' : 'badge-pending'}">
                    {reservation.safety.equipment_check ? '已完成' : '未完成'}
                  </span>
                </div>
              </div>
              <div style="padding:12px;border:1px solid var(--color-border);border-radius:8px;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span>应急药箱检查</span>
                  <span class="badge {reservation.safety.emergency_kit_check ? 'badge-closed' : 'badge-pending'}">
                    {reservation.safety.emergency_kit_check ? '已完成' : '未完成'}
                  </span>
                </div>
              </div>
            </div>
            <div style="margin-top:16px;padding:12px;background:#f9fafb;border-radius:8px;">
              <div style="color:var(--color-text-muted);font-size:13px;">
                确认人：<b>{reservation.safety.operator_name}</b>（工号 {reservation.safety.operator_id}）
                {#if reservation.safety.confirmed_at}
                  · 确认时间：{formatTime(reservation.safety.confirmed_at)}
                {/if}
              </div>
            </div>
          </div>
        {:else if activeTab === 'records'}
          <div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;">
              <div>
                <div class="section-title" style="border-left-color:var(--color-primary);">📝 原始记录</div>
                {#if originalRecords.length === 0}
                  <div class="empty-state" style="padding:24px;">暂无原始记录</div>
                {:else}
                  {#each originalRecords as rec}
                    <div class="record-card original">
                      <div class="record-header">
                        <span class="record-source-tag original">原始记录</span>
                        <span class="record-meta">
                          {rec.submitted_by} · {formatTime(rec.submitted_at)}
                        </span>
                      </div>
                      <div class="record-content">{formatData(rec.record_data)}</div>
                      {#if rec.remark}
                        <div style="margin-top:6px;padding:6px 10px;background:#eff6ff;border-radius:4px;font-size:12px;color:#1e40af;">
                          备注：{rec.remark}
                        </div>
                      {/if}
                    </div>
                  {/each}
                {/if}
              </div>
              <div>
                <div class="section-title" style="border-left-color:var(--color-warning);">✏️ 补录记录</div>
                {#if supplementalRecords.length === 0}
                  <div class="empty-state" style="padding:24px;">暂无补录记录</div>
                {:else}
                  {#each supplementalRecords as rec}
                    <div class="record-card supplemental">
                      <div class="record-header">
                        <span class="record-source-tag supplemental">补录记录</span>
                        <span class="record-meta">
                          {rec.submitted_by} · {formatTime(rec.submitted_at)}
                        </span>
                      </div>
                      <div class="record-content">{formatData(rec.record_data)}</div>
                      {#if rec.remark}
                        <div style="margin-top:6px;padding:6px 10px;background:#fef3c7;border-radius:4px;font-size:12px;color:#92400e;">
                          备注：{rec.remark}
                        </div>
                      {/if}
                    </div>
                  {/each}
                {/if}
              </div>
            </div>
          </div>
        {:else if activeTab === 'audit'}
          <div>
            <div class="section-title">审计轨迹</div>
            {#if auditLogs.length === 0}
              <div class="empty-state" style="padding:24px;">暂无审计记录</div>
            {:else}
              <div class="timeline">
                {#each auditLogs as log}
                  <div class="timeline-item {log.failure_reason ? 'failed' : ''}">
                    <div class="timeline-time">{formatTime(log.created_at)}</div>
                    <div class="timeline-title">
                      {log.action}
                      <span style="font-weight:400;font-size:12px;color:var(--color-text-muted);margin-left:8px;">
                        {log.operator_name}（{log.operator_role}）
                        <span style="opacity:0.7;">· 工号 {log.operator_id}</span>
                      </span>
                      {#if log.failure_reason}
                        <span class="badge badge-failed" style="margin-left:8px;">失败</span>
                      {/if}
                    </div>
                    <div class="timeline-desc">
                      {#if log.previous_status || log.new_status}
                        {#if log.previous_status}
                          状态：{log.previous_status} → <b>{log.new_status}</b>
                        {:else}
                          状态：<b>{log.new_status || '—'}</b>
                        {/if}
                      {:else}
                        状态：<b>—</b>
                      {/if}
                      {#if log.remark}
                        · {log.remark}
                      {/if}
                    </div>
                    {#if log.failure_reason}
                      <div class="timeline-failure">⚠️ 失败原因：{log.failure_reason}</div>
                    {/if}
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

{#if showTransitionModal && reservation}
  <div class="modal-backdrop" on:click={() => !transitionSubmitting && (showTransitionModal = false)}>
    <div class="modal" on:click|stopPropagation>
      <div class="modal-header">
        <div class="modal-title">
          状态变更：{reservation.status} → <span class="badge badge-processing">{transitionTo}</span>
        </div>
        <button class="modal-close" on:click={() => !transitionSubmitting && (showTransitionModal = false)} disabled={transitionSubmitting}>×</button>
      </div>
      <div class="modal-body">
        {#if transitionError}
          <div class="alert alert-error">{transitionError}</div>
        {/if}
        <div class="form-group">
          <label class="form-label">操作备注（审计轨迹记录）</label>
          <textarea class="form-textarea" bind:value={transitionRemark} placeholder="请填写变更说明"></textarea>
        </div>
        {#if user?.role === '学院负责人' && transitionTo === '已关闭'}
          <div class="form-group">
            <label class="form-label">学院负责人复核意见</label>
            <textarea class="form-textarea" bind:value={deanOpinion} placeholder="请填写复核意见"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">关闭原因</label>
            <input type="text" class="form-input" bind:value={closeReason} placeholder="如：复核通过/取消预约等" />
          </div>
          <div class="alert alert-warning">
            注意：关闭后该实验预约单将无法再进行补正或状态变更，请确认。
          </div>
        {/if}
      </div>
      <div class="modal-footer">
        <button class="btn" on:click={() => (showTransitionModal = false)} disabled={transitionSubmitting}>取消</button>
        <button class="btn btn-primary" on:click={doTransition} disabled={transitionSubmitting}>
          {transitionSubmitting ? '提交中...' : '确认提交'}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if showEditModal && reservation && user}
  <div class="modal-backdrop" on:click={() => !editSubmitting && (showEditModal = false)}>
    <div class="modal" style="max-width:880px;" on:click|stopPropagation>
      <div class="modal-header">
        <div class="modal-title">✏️ 补正实验预约单（v{reservation.version} → v{reservation.version + 1}）</div>
        <button class="modal-close" on:click={() => !editSubmitting && (showEditModal = false)} disabled={editSubmitting}>×</button>
      </div>
      <div class="modal-body" style="max-height:70vh;overflow:auto;">
        {#if editSuccess}
          <div class="alert alert-success">{editSuccess}</div>
        {/if}
        <div class="alert alert-warning" style="margin-bottom:16px;">
          当前版本 v{reservation.version}，提交后版本号自动递增并写入审计轨迹（含补正备注）。
        </div>
        <ReservationForm
          bind:this={editFormRef}
          mode="edit"
          {user}
          existing={reservation}
          submitting={editSubmitting}
          errorMsg={editError}
        />
      </div>
      <div class="modal-footer">
        <button class="btn" on:click={() => (showEditModal = false)} disabled={editSubmitting}>取消</button>
        <button class="btn btn-success" on:click={doEdit} disabled={editSubmitting}>
          {editSubmitting ? '提交中...' : '✓ 提交补正'}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if showSupplementModal}
  <div class="modal-backdrop" on:click={() => !supplementSubmitting && (showSupplementModal = false)}>
    <div class="modal" on:click|stopPropagation>
      <div class="modal-header">
        <div class="modal-title">📎 提交补录记录</div>
        <button class="modal-close" on:click={() => !supplementSubmitting && (showSupplementModal = false)} disabled={supplementSubmitting}>×</button>
      </div>
      <div class="modal-body">
        {#if supplementError}
          <div class="alert alert-error">{supplementError}</div>
        {/if}
        <div class="form-group">
          <label class="form-label">补录内容 <span class="required">*</span></label>
          <textarea
            class="form-textarea"
            style="min-height:160px;"
            bind:value={supplementContent}
            placeholder="请填写需要补录的内容。支持 JSON 或纯文本。"
          ></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">备注</label>
          <input type="text" class="form-input" bind:value={supplementRemark} placeholder="说明补录原因" />
        </div>
        <div class="alert alert-warning">
          补录记录将与原始记录分栏展示，包含来源、时间和提交人。
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" on:click={() => (showSupplementModal = false)} disabled={supplementSubmitting}>取消</button>
        <button class="btn btn-success" on:click={doSupplement} disabled={supplementSubmitting}>
          {supplementSubmitting ? '提交中...' : '提交补录'}
        </button>
      </div>
    </div>
  </div>
{/if}
