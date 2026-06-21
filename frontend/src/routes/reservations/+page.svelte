<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { currentUser } from '$lib/stores';
  import type { ExperimentReservation, BulkResult } from '$lib/types';
  import ReservationForm from '$lib/components/ReservationForm.svelte';

  $: user = $currentUser;

  let reservations: ExperimentReservation[] = [];
  let loading = false;
  let statusFilter = '';
  let dateFrom = '';
  let dateTo = '';
  let keyword = '';
  let selectedIds: Set<string> = new Set();
  let showBulkModal = false;
  let showBulkResultModal = false;
  let bulkResult: BulkResult | null = null;
  let bulkStatus = '';
  let bulkRemark = '';
  let showCreateModal = false;
  let createSubmitting = false;
  let createError = '';
  let createSuccess = '';
  let formRef: ReservationForm;

  $: allSelected = reservations.length > 0 && reservations.every((r) => selectedIds.has(r.id));
  $: someSelected = selectedIds.size > 0;

  async function loadData() {
    loading = true;
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);
      if (keyword) params.set('keyword', keyword);
      const res = await fetch(`/api/reservations?${params.toString()}`);
      reservations = await res.json();
      selectedIds.clear();
      selectedIds = new Set(selectedIds);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    loadData();
  });

  function toggleSelect(id: string) {
    if (selectedIds.has(id)) {
      selectedIds.delete(id);
    } else {
      selectedIds.add(id);
    }
    selectedIds = new Set(selectedIds);
  }

  function toggleSelectAll() {
    if (allSelected) {
      selectedIds = new Set();
    } else {
      selectedIds = new Set(reservations.map((r) => r.id));
    }
  }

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

  function openBulkModal(target: string) {
    bulkStatus = target;
    bulkRemark = '';
    showBulkModal = true;
  }

  async function executeBulk() {
    const selected = reservations.filter((r) => selectedIds.has(r.id));
    if (selected.length === 0) return;

    const req = {
      reservation_ids: selected.map((r) => r.id),
      versions: selected.map((r) => r.version),
      operator_id: user?.id || '',
      new_status: bulkStatus,
      remark: bulkRemark || undefined,
    };

    const res = await fetch('/api/reservations/bulk-transition', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    bulkResult = await res.json();
    showBulkModal = false;
    showBulkResultModal = true;
    await loadData();
  }

  async function doExport() {
    const req = {
      status_filter: statusFilter || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      keyword: keyword || undefined,
    };
    const res = await fetch('/api/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const ts = new Date().toISOString().slice(0, 10);
    a.download = `实验预约单导出_${ts}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function submitCreate() {
    const err = formRef.validate();
    if (err) {
      createError = err;
      return;
    }
    createError = '';
    createSuccess = '';
    createSubmitting = true;

    try {
      const payload = formRef.getPayload();
      const res = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const text = await res.text();
        try { createError = JSON.parse(text); } catch { createError = text.replace(/^"|"$/g, ''); }
        if (!createError) createError = '创建失败';
        return;
      }
      createSuccess = '实验预约单创建成功！';
      await loadData();
      setTimeout(() => {
        showCreateModal = false;
        createSuccess = '';
        createError = '';
      }, 1200);
    } catch (e) {
      createError = (e as Error).message;
    } finally {
      createSubmitting = false;
    }
  }

  $: bulkTargetStatus = (() => {
    if (!selectedIds.size) return '';
    const selected = reservations.filter((r) => selectedIds.has(r.id));
    if (selected.length === 0) return '';
    const firstStatus = selected[0].status;
    if (!selected.every((r) => r.status === firstStatus)) return '';
    return canTransitionTo(firstStatus);
  })();
</script>

<div class="card">
  <div class="card-header">
    <div class="card-title">📋 实验预约单列表</div>
    <div style="display:flex;gap:8px;">
      {#if user?.role === '实验助教'}
        <button class="btn btn-primary" on:click={() => { showCreateModal = true; createError = ''; createSuccess = ''; }}>
          + 新建预约单
        </button>
      {/if}
      <button class="btn" on:click={doExport}>📥 导出 CSV</button>
      <button class="btn" on:click={loadData}>🔄 刷新</button>
    </div>
  </div>

  <div class="filters">
    <div class="form-group">
      <label class="form-label">状态</label>
      <select class="form-select" bind:value={statusFilter}>
        <option value="">全部</option>
        <option value="待派发">待派发</option>
        <option value="处理中">处理中</option>
        <option value="已关闭">已关闭</option>
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">预约日期（起）</label>
      <input type="date" class="form-input" bind:value={dateFrom} />
    </div>
    <div class="form-group">
      <label class="form-label">预约日期（止）</label>
      <input type="date" class="form-input" bind:value={dateTo} />
    </div>
    <div class="form-group">
      <label class="form-label">关键词</label>
      <input type="text" class="form-input" placeholder="课程/实验/单号/班级" bind:value={keyword} />
    </div>
    <div class="actions">
      <button class="btn btn-primary" on:click={loadData}>查询</button>
      <button
        class="form-input"
        on:click={() => {
          statusFilter = '';
          dateFrom = '';
          dateTo = '';
          keyword = '';
          loadData();
        }}
      >重置</button>
    </div>
  </div>

  {#if someSelected}
    <div style="margin-bottom:16px;padding:10px 14px;background:#eff6ff;border-radius:8px;display:flex;justify-content:space-between;align-items:center;">
      <span>已选择 <b>{selectedIds.size}</b> 条实验预约单</span>
      <div style="display:flex;gap:8px;">
        {#if bulkTargetStatus}
          <button class="btn btn-primary btn-sm" on:click={() => openBulkModal(bulkTargetStatus)}>
            批量变更为「{bulkTargetStatus}」
          </button>
        {/if}
        <button class="btn btn-sm" on:click={() => (selectedIds = new Set())}>取消选择</button>
      </div>
    </div>
  {/if}

  {#if loading}
    <div class="alert alert-warning">加载中...</div>
  {:else if reservations.length === 0}
    <div class="empty-state">
      <div class="empty-state-icon">📭</div>
      <div>暂无实验预约单数据</div>
    </div>
  {:else}
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th class="select-row">
              <input type="checkbox" checked={allSelected} on:change={toggleSelectAll} />
            </th>
            <th>预约单号</th>
            <th>课程名称</th>
            <th>实验项目</th>
            <th>实验室</th>
            <th>班级</th>
            <th>学生数</th>
            <th>实验助教</th>
            <th>预约日期</th>
            <th>时间节次</th>
            <th>处理人</th>
            <th>状态</th>
            <th>版本</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {#each reservations as r}
            <tr>
              <td class="select-row">
                <input
                  type="checkbox"
                  checked={selectedIds.has(r.id)}
                  on:change={() => toggleSelect(r.id)}
                />
              </td>
              <td><a href="/reservations/{r.id}">{r.reservation_no}</a></td>
              <td>{r.course_name}</td>
              <td>{r.experiment_name}</td>
              <td>{r.lab_room}</td>
              <td>{r.class_name}</td>
              <td>{r.student_count}</td>
              <td>{r.ta_name}</td>
              <td>{r.scheduled_date}</td>
              <td>{r.scheduled_time_slot}</td>
              <td>{r.handler_name || '-'}</td>
              <td><span class={statusBadge(r.status)}>{r.status}</span></td>
              <td>v{r.version}</td>
              <td>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-sm" on:click={() => goto(`/reservations/${r.id}`)}>详情</button>
                  {#if canTransitionTo(r.status)}
                    <button
                      class="btn btn-primary btn-sm"
                      on:click={() => {
                        selectedIds = new Set([r.id]);
                        openBulkModal(canTransitionTo(r.status));
                      }}
                    >
                      变更为「{canTransitionTo(r.status)}」
                    </button>
                  {/if}
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

{#if showBulkModal}
  <div class="modal-backdrop" on:click={() => (showBulkModal = false)}>
    <div class="modal" on:click|stopPropagation>
      <div class="modal-header">
        <div class="modal-title">批量状态变更 - 共 {selectedIds.size} 条</div>
        <button class="modal-close" on:click={() => (showBulkModal = false)}>×</button>
      </div>
      <div class="modal-body">
        <div style="margin-bottom:12px;">
          将选中的 <b>{selectedIds.size}</b> 条实验预约单变更为
          <span class="badge badge-processing" style="margin:0 4px;">{bulkStatus}</span>
        </div>
        <div class="form-group">
          <label class="form-label">备注（审计轨迹记录）</label>
          <textarea class="form-textarea" bind:value={bulkRemark} placeholder="可选，填写变更原因或说明"></textarea>
        </div>
        {#if user?.role === '学院负责人' && bulkStatus === '已关闭'}
          <div class="alert alert-warning">
            注意：作为学院负责人，您正在复核并关闭这些实验预约单。关闭后将不可再补正。
          </div>
        {/if}
      </div>
      <div class="modal-footer">
        <button class="btn" on:click={() => (showBulkModal = false)}>取消</button>
        <button class="btn btn-primary" on:click={executeBulk}>确认变更</button>
      </div>
    </div>
  </div>
{/if}

{#if showBulkResultModal && bulkResult}
  <div class="modal-backdrop" on:click={() => (showBulkResultModal = false)}>
    <div class="modal" on:click|stopPropagation>
      <div class="modal-header">
        <div class="modal-title">批量操作结果</div>
        <button class="modal-close" on:click={() => (showBulkResultModal = false)}>×</button>
      </div>
      <div class="modal-body">
        <div style="display:flex;gap:16px;margin-bottom:16px;">
          <div style="flex:1;text-align:center;padding:12px;background:#d1fae5;border-radius:8px;">
            <div style="font-size:24px;font-weight:600;color:#065f46;">{bulkResult.success_count}</div>
            <div style="font-size:12px;color:#065f46;">成功</div>
          </div>
          <div style="flex:1;text-align:center;padding:12px;background:#fef2f2;border-radius:8px;">
            <div style="font-size:24px;font-weight:600;color:#991b1b;">{bulkResult.failure_count}</div>
            <div style="font-size:12px;color:#991b1b;">失败</div>
          </div>
          <div style="flex:1;text-align:center;padding:12px;background:#eff6ff;border-radius:8px;">
            <div style="font-size:24px;font-weight:600;color:#1e40af;">{bulkResult.total}</div>
            <div style="font-size:12px;color:#1e40af;">总计</div>
          </div>
        </div>
        <div style="max-height:300px;overflow:auto;">
          {#each bulkResult.results as item}
            <div class="bulk-result-item {item.success ? 'success' : 'failure'}">
              <span>{item.reservation_no}</span>
              <span>{item.success ? '✓ ' + item.message : '✗ ' + item.message}</span>
            </div>
          {/each}
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-primary" on:click={() => (showBulkResultModal = false)}>确定</button>
      </div>
    </div>
  </div>
{/if}

{#if showCreateModal && user}
  <div class="modal-backdrop" on:click={() => !createSubmitting && (showCreateModal = false)}>
    <div class="modal" style="max-width:880px;" on:click|stopPropagation>
      <div class="modal-header">
        <div class="modal-title">📝 新建实验预约单</div>
        <button class="modal-close" on:click={() => !createSubmitting && (showCreateModal = false)} disabled={createSubmitting}>×</button>
      </div>
      <div class="modal-body" style="max-height:70vh;overflow:auto;">
        {#if createSuccess}
          <div class="alert alert-success">{createSuccess}</div>
        {/if}
        <ReservationForm
          bind:this={formRef}
          mode="create"
          {user}
          submitting={createSubmitting}
          errorMsg={createError}
        />
      </div>
      <div class="modal-footer">
        <button class="btn" on:click={() => (showCreateModal = false)} disabled={createSubmitting}>取消</button>
        <button class="btn btn-primary" on:click={submitCreate} disabled={createSubmitting}>
          {createSubmitting ? '提交中...' : '✓ 提交创建'}
        </button>
      </div>
    </div>
  </div>
{/if}
