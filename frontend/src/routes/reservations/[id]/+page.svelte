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
    SupplementalRecordRequest,
  } from '$lib/types';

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

  let showSupplementModal = false;
  let supplementContent = '';
  let supplementRemark = '';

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

  function canSupplement(): boolean {
    if (!user || !reservation) return false;
    if (reservation.status === '已关闭') return false;
    return user.role === '实验助教';
  }

  function openTransition(target: string) {
    transitionTo = target;
    transitionRemark = '';
    deanOpinion = '';
    closeReason = '';
    showTransitionModal = true;
  }

  async function doTransition() {
    if (!reservation || !user) return;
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
      const msg = await res.text();
      alert('操作失败：' + msg);
      return;
    }
    showTransitionModal = false;
    await loadAll();
  }

  async function doSupplement() {
    if (!reservation || !user) return;
    const data: Record<string, any> = {};
    try {
      data.content = JSON.parse(supplementContent);
    } catch {
      data.content = supplementContent;
    }
    const req: SupplementalRecordRequest = {
      reservation_id: reservation.id,
      operator_id: user.id,
      record_data: data,
      remark: supplementRemark || undefined,
    };
    const res = await fetch('/api/reservations/supplement', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) {
      const msg = await res.text();
      alert('提交失败：' + msg);
      return;
    }
    showSupplementModal = false;
    supplementContent = '';
    supplementRemark = '';
    await loadAll();
  }

  $: originalRecords = records.filter((r) => r.source === '原始记录');
  $: supplementalRecords = records.filter((r) => r.source === '补录记录');

  function formatData(data: Record<string, any>): string {
    if (typeof data.content === 'string') return data.content;
    return JSON.stringify(data, null, 2);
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
  <div style="display:flex;gap:8px;margin-bottom:16px;">
    <button class="btn" on:click={() => goto('/reservations')}>← 返回列表</button>
    <button class="btn" on:click={loadAll}>🔄 刷新</button>
    {#if reservation && canTransitionTo(reservation.status)}
      <button class="btn btn-primary" on:click={() => openTransition(canTransitionTo(reservation.status))}>
        变更为「{canTransitionTo(reservation.status)}」
      </button>
    {/if}
    {#if canSupplement()}
      <button class="btn btn-success" on:click={() => (showSupplementModal = true)}>
        ✏️ 补正 / 提交补录记录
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
        <div style="display:flex;align-items:center;gap:12px;">
          <span class="card-title">{reservation.reservation_no}</span>
          <span class={statusBadge(reservation.status)}>{reservation.status}</span>
          <span style="font-size:12px;color:var(--color-text-muted);">版本 v{reservation.version}</span>
        </div>
        <div style="font-size:12px;color:var(--color-text-muted);">
          创建时间：{formatTime(reservation.created_at)} · 更新时间：{formatTime(reservation.updated_at)}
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
        <div class="info-item"><span class="info-label">处理人：</span><span class="info-value">{reservation.handler_name || '暂无'}</span></div>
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
                      </span>
                    </div>
                    <div class="timeline-desc">
                      {#if log.previous_status}
                        状态：{log.previous_status} → <b>{log.new_status}</b>
                      {:else}
                        状态：<b>{log.new_status}</b>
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
  <div class="modal-backdrop" on:click={() => (showTransitionModal = false)}>
    <div class="modal" on:click|stopPropagation>
      <div class="modal-header">
        <div class="modal-title">
          状态变更：{reservation.status} → <span class="badge badge-processing">{transitionTo}</span>
        </div>
        <button class="modal-close" on:click={() => (showTransitionModal = false)}>×</button>
      </div>
      <div class="modal-body">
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
        <button class="btn" on:click={() => (showTransitionModal = false)}>取消</button>
        <button class="btn btn-primary" on:click={doTransition}>确认提交</button>
      </div>
    </div>
  </div>
{/if}

{#if showSupplementModal}
  <div class="modal-backdrop" on:click={() => (showSupplementModal = false)}>
    <div class="modal" on:click|stopPropagation>
      <div class="modal-header">
        <div class="modal-title">提交补录记录 / 补正</div>
        <button class="modal-close" on:click={() => (showSupplementModal = false)}>×</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">补录内容 <span class="required">*</span></label>
          <textarea
            class="form-textarea"
            bind:value={supplementContent}
            style="min-height:160px;"
            placeholder="请填写需要补录或补正的内容。支持 JSON 或纯文本。"
          ></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">备注</label>
          <input type="text" class="form-input" bind:value={supplementRemark} placeholder="说明补录原因" />
        </div>
        <div class="alert alert-warning">
          补录记录将以「补录记录」来源与「原始记录」分栏展示，包含来源、时间和提交人。
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" on:click={() => (showSupplementModal = false)}>取消</button>
        <button class="btn btn-success" on:click={doSupplement}>提交补录</button>
      </div>
    </div>
  </div>
{/if}
