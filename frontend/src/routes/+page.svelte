<script lang="ts">
  import { currentUser, isLoggedIn, metaInfo } from '$lib/stores';
  import { api } from '$lib/api';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import type { ChangeRequest, ChangeRequestStatus, ExceptionType, ListResponse, ProcessAction, UserRole } from '$lib/types';

  onMount(() => {
    if (!$isLoggedIn) goto('/login');
  });

  let listData: ListResponse | null = null;
  let loading = true;
  let error = '';
  let filters = {
    status: '',
    assignee_role: '',
    keyword: '',
    exception_type: '',
  };
  let selectedIds = new Set<number>();
  let showBatchModal = false;
  let batchAction: ProcessAction | '' = '';
  let batchComment = '';
  let batchEvidence = '';
  let batchExceptionType = '';
  let batchExceptionReason = '';
  let batchAuditNote = '';
  let batchResults: { id: number; success: boolean; error?: string }[] = [];
  let showBatchResults = false;

  async function loadList() {
    loading = true;
    error = '';
    try {
      const params: Record<string, string> = {};
      if (filters.status) params.status = filters.status;
      if (filters.assignee_role) params.assignee_role = filters.assignee_role;
      if (filters.keyword) params.keyword = filters.keyword;
      if (filters.exception_type) params.exception_type = filters.exception_type;
      listData = await api.listRequests(params);
      selectedIds = new Set();
    } catch (e: any) {
      error = e?.body?.error ?? '加载异动申请列表失败';
    } finally {
      loading = false;
    }
  }

  onMount(loadList);

  $: availableBatchActions = (() => {
    if (!$currentUser) return [];
    const role = $currentUser.role;
    const actions: { value: ProcessAction; label: string }[] = [];
    if (role === 'hr_specialist') {
      actions.push({ value: 'submit', label: '提交复核' });
    }
    if (role === 'salary_supervisor') {
      actions.push({ value: 'transfer_salary_review_pass', label: '调岗调薪复核通过' });
      actions.push({ value: 'transfer_salary_review_reject', label: '调岗调薪复核退回' });
      actions.push({ value: 'budget_verify_pass', label: '预算校验通过' });
      actions.push({ value: 'budget_verify_reject', label: '预算校验退回' });
      actions.push({ value: 'return', label: '退回补正' });
    }
    if (role === 'hrbp_manager') {
      actions.push({ value: 'effective_confirm_pass', label: '生效确认通过' });
      actions.push({ value: 'effective_confirm_reject', label: '生效确认退回' });
      actions.push({ value: 'archive', label: '归档' });
    }
    return actions;
  })();

  function toggleSelect(id: number) {
    if (selectedIds.has(id)) selectedIds.delete(id);
    else selectedIds.add(id);
    selectedIds = new Set(selectedIds);
  }

  function toggleSelectAll() {
    if (!listData) return;
    if (selectedIds.size === listData.list.length) {
      selectedIds = new Set();
    } else {
      selectedIds = new Set(listData.list.map((r) => r.id));
    }
  }

  async function executeBatch() {
    if (!batchAction || selectedIds.size === 0) return;
    try {
      const payload: any = {
        ids: Array.from(selectedIds),
        action: batchAction as ProcessAction,
      };
      if (batchComment.trim()) payload.comment = batchComment.trim();
      if (batchEvidence.trim()) payload.evidence = batchEvidence.trim();
      if (batchExceptionType) payload.exception_type = batchExceptionType as any;
      if (batchExceptionReason.trim()) payload.exception_reason = batchExceptionReason.trim();
      if (batchAuditNote.trim()) payload.audit_note = batchAuditNote.trim();

      const res = await api.batchAction(payload);
      batchResults = res.results;
      showBatchResults = true;
    } catch (e: any) {
      error = e?.body?.error ?? '批量操作失败';
    }
  }

  function closeBatchResults() {
    showBatchResults = false;
    showBatchModal = false;
    batchAction = '';
    batchComment = '';
    batchEvidence = '';
    batchExceptionType = '';
    batchExceptionReason = '';
    batchAuditNote = '';
    loadList();
  }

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

  $: groupedRequests = (() => {
    if (!listData) return { overdue: [], near_due: [], normal: [] };
    return listData.groups;
  })();

  $: allStats = (() => {
    if (!listData) return { total: 0, draft: 0, pending: 0, archived: 0, correction: 0, exceptions: 0 };
    const list = listData.list;
    return {
      total: list.length,
      draft: list.filter((r) => r.status === 'draft').length,
      pending: list.filter((r) => ['pending_transfer_salary_review', 'pending_budget_verify', 'pending_effective_confirm'].includes(r.status)).length,
      correction: list.filter((r) => r.status === 'pending_correction').length,
      archived: list.filter((r) => r.status === 'archived').length,
      overdue: list.filter((r) => r.is_overdue).length,
    };
  })();

  $: myQueue = (() => {
    if (!$currentUser || !listData) return [];
    return listData.list.filter((r) => r.assignee_role === $currentUser?.role && r.status !== 'archived');
  })();

  function goDetail(id: number) {
    goto(`/change-requests/${id}`);
  }
</script>

{#if loading && !listData}
  <div class="text-muted text-center mt-4">加载中...</div>
{:else}
  <h2 style="margin-top: 0;">异动申请列表</h2>

  {#if error}
    <div class="alert alert-error">{error}</div>
  {/if}

  <div class="grid-3 mb-4">
    <div class="stat-card">
      <div class="stat-value">{allStats.total}</div>
      <div class="stat-label">异动申请总数</div>
    </div>
    <div class="stat-card">
      <div class="stat-value" style="color: var(--color-info)">{allStats.pending}</div>
      <div class="stat-label">待复核（我的队列：{myQueue.length}）</div>
    </div>
    <div class="stat-card">
      <div class="stat-value" style="color: var(--color-danger)">{allStats.overdue}</div>
      <div class="stat-label">逾期 / {allStats.correction} 待补正</div>
    </div>
  </div>

  <div class="card mb-4">
    <div class="card-body">
      <div class="flex gap-3" style="flex-wrap: wrap;">
        <div class="form-group" style="margin-bottom: 0; min-width: 180px;">
          <label class="form-label">状态筛选</label>
          <select class="form-select" bind:value={filters.status}>
            <option value="">全部</option>
            <option value="draft">草稿</option>
            <option value="pending_review">待复核（汇总）</option>
            <option value="pending_transfer_salary_review">调岗调薪待复核</option>
            <option value="pending_budget_verify">预算校验待复核</option>
            <option value="pending_effective_confirm">生效确认待复核</option>
            <option value="pending_correction">待补正</option>
            <option value="archived">已归档</option>
          </select>
        </div>

        {#if $currentUser?.role}
          <div class="form-group" style="margin-bottom: 0; min-width: 180px;">
            <label class="form-label">处理队列</label>
            <select class="form-select" bind:value={filters.assignee_role}>
              <option value="">全部角色</option>
              {#if $currentUser?.role === 'hr_specialist'}
                <option value="hr_specialist">我的队列（人事专员）</option>
              {/if}
              {#if $currentUser?.role === 'salary_supervisor'}
                <option value="salary_supervisor">我的队列（薪酬主管）</option>
              {/if}
              {#if $currentUser?.role === 'hrbp_manager'}
                <option value="hrbp_manager">我的队列（HRBP负责人）</option>
              {/if}
            </select>
          </div>
        {/if}

        <div class="form-group" style="margin-bottom: 0; min-width: 180px;">
          <label class="form-label">异常类型</label>
          <select class="form-select" bind:value={filters.exception_type}>
            <option value="">全部</option>
            <option value="missing_materials">缺材料</option>
            <option value="overdue">逾期</option>
            <option value="returned">退回</option>
            <option value="concurrent_conflict">并发冲突</option>
          </select>
        </div>

        <div class="form-group" style="margin-bottom: 0; min-width: 220px; flex: 1;">
          <label class="form-label">搜索</label>
          <input class="form-input" placeholder="员工姓名/工号/申请编号" bind:value={filters.keyword} />
        </div>

        <div style="align-self: flex-end;">
          <button class="btn btn-primary" on:click={loadList}>查询</button>
          <button class="btn ml-2" on:click={() => { filters = { status: '', assignee_role: '', keyword: '', exception_type: '' }; loadList(); }}>重置</button>
        </div>
      </div>
    </div>
  </div>

  {#if selectedIds.size > 0}
    <div class="card mb-4">
      <div class="card-body flex-between">
        <div>已选择 <strong>{selectedIds.size}</strong> 条异动申请</div>
        <div class="flex gap-2">
          <button class="btn" on:click={() => { selectedIds = new Set(); }}>取消选择</button>
          <button class="btn btn-primary" on:click={() => { showBatchModal = true; }}>批量处理</button>
        </div>
      </div>
    </div>
  {/if}

  {#each Object.entries(groupedRequests) as [group, items] (group)}
    {#if items.length > 0}
      <div class="group-section">
        <div class="group-section-title">
          {#if group === 'overdue'}
            <span class="badge-overdue">已逾期</span>
            <span>{items.length} 条异动申请</span>
          {:else if group === 'near_due'}
            <span class="badge-near-due">临期</span>
            <span>{items.length} 条异动申请</span>
          {:else}
            <span style="color: var(--color-text-muted)">●</span>
            <span>正常 ({items.length} 条)</span>
          {/if}
        </div>

        <div class="card">
          <table class="data-table">
            <thead>
              <tr>
                <th class="checkbox-col">
                  <input type="checkbox"
                    checked={selectedIds.size === items.length && items.length > 0}
                    on:change={toggleSelectAll} />
                </th>
                <th>申请编号</th>
                <th>员工</th>
                <th>异动类型</th>
                <th>调岗调薪/预算/生效</th>
                <th>生效日期</th>
                <th>预算影响</th>
                <th>紧急度</th>
                <th>截止日期</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {#each items as req (req.id)}
                <tr>
                  <td class="checkbox-col">
                    <input type="checkbox" checked={selectedIds.has(req.id)} on:change={() => toggleSelect(req.id)} />
                  </td>
                  <td>
                    <a href={`/change-requests/${req.id}`} on:click|preventDefault={() => goDetail(req.id)}>
                      {req.request_no}
                    </a>
                  </td>
                  <td>
                    <div><strong>{req.employee_name}</strong></div>
                    <div class="text-sm text-muted">{req.employee_id} · {req.employee_department}</div>
                  </td>
                  <td>
                    <span class="tag tag-primary">{changeTypeLabel(req.change_type)}</span>
                  </td>
                  <td>
                    {#if req.target_position || req.target_department}
                      <div>{req.current_position} <span class="text-muted">→</span> {req.target_position || req.current_position}</div>
                    {:else}
                      <div>{req.current_position}</div>
                    {/if}
                    {#if req.target_salary}
                      <div class="text-sm text-muted">¥{req.current_salary} → ¥{req.target_salary}</div>
                    {/if}
                  </td>
                  <td>{req.effective_date}</td>
                  <td class={req.budget_impact > 0 ? 'text-danger' : ''}>
                    {req.budget_impact > 0 ? '+' : ''}¥{req.budget_impact.toLocaleString()}
                  </td>
                  <td>
                    {#if req.urgency === 'high'}
                      <span class="tag tag-danger">{urgencyLabel(req.urgency)}</span>
                    {:else if req.urgency === 'normal'}
                      <span class="tag tag-info">{urgencyLabel(req.urgency)}</span>
                    {:else}
                      <span class="tag">{urgencyLabel(req.urgency)}</span>
                    {/if}
                  </td>
                  <td>
                    {req.due_date || '-'}
                    {#if req.is_overdue}
                      <div><span class="badge-overdue">逾期</span></div>
                    {:else if req.is_near_due}
                      <div><span class="badge-near-due">临期</span></div>
                    {/if}
                  </td>
                  <td>
                    {#if req.status === 'archived'}
                      <span class="tag tag-success">{statusLabel(req.status)}</span>
                    {:else if req.status === 'pending_correction'}
                      <span class="tag tag-warning">{statusLabel(req.status)}</span>
                    {:else if req.status === 'draft'}
                      <span class="tag">{statusLabel(req.status)}</span>
                    {:else}
                      <span class="tag tag-info">{statusLabel(req.status)}</span>
                    {/if}
                  </td>
                  <td>
                    <button class="btn btn-sm btn-primary" on:click={() => goDetail(req.id)}>查看/办理</button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    {/if}
  {/each}

  {#if listData && listData.list.length === 0}
    <div class="card">
      <div class="empty-state">暂无异动申请数据</div>
    </div>
  {/if}

  {#if showBatchModal}
    <div class="modal-overlay" on:click={() => { showBatchModal = false; }}>
      <div class="modal" on:click|stopPropagation>
        <div class="modal-header">
          <strong>批量处理异动申请（{selectedIds.size} 条）</strong>
          <button class="btn btn-sm" on:click={() => { showBatchModal = false; }}>×</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">操作</label>
            <select class="form-select" bind:value={batchAction}>
              <option value="">请选择操作</option>
              {#each availableBatchActions as act}
                <option value={act.value}>{act.label}</option>
              {/each}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">办理证据</label>
            <input class="form-input" placeholder="例如：审批签字扫描件、预算校验报告" bind:value={batchEvidence} />
          </div>
          <div class="form-group">
            <label class="form-label">备注</label>
            <textarea class="form-textarea" rows="3" placeholder="操作备注" bind:value={batchComment}></textarea>
          </div>
          <div class="divider"></div>
          <div class="form-group">
            <label class="form-label">异常类型（可选）</label>
            <select class="form-select" bind:value={batchExceptionType}>
              <option value="">无异常</option>
              <option value="missing_materials">缺材料</option>
              <option value="overdue">逾期</option>
              <option value="returned">退回</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">异常原因（选择异常类型后必填）</label>
            <textarea class="form-textarea" rows="2" placeholder="描述异常原因，例如：缺失调岗审批单、已超过截止日期" bind:value={batchExceptionReason}></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">审计备注（可选，提交后自动写入审计轨迹）</label>
            <textarea class="form-textarea" rows="2" placeholder="审计追踪备注，如：批量复核时发现部分申请材料不全" bind:value={batchAuditNote}></textarea>
          </div>
          <div class="text-sm text-muted">
            批量操作时，证据、异常原因和审计备注将同步写入每条异动申请的对应表中
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" on:click={() => { showBatchModal = false; }}>取消</button>
          <button class="btn btn-primary" on:click={executeBatch} disabled={!batchAction}>确认批量处理</button>
        </div>
      </div>
    </div>
  {/if}

  {#if showBatchResults}
    <div class="modal-overlay" on:click={closeBatchResults}>
      <div class="modal" on:click|stopPropagation>
        <div class="modal-header">
          <strong>批量处理结果</strong>
        </div>
        <div class="modal-body">
          <table class="data-table">
            <thead>
              <tr>
                <th>申请ID</th>
                <th>结果</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              {#each batchResults as r (r.id)}
                <tr>
                  <td>#{r.id}</td>
                  <td>
                    {#if r.success}
                      <span class="tag tag-success">成功</span>
                    {:else}
                      <span class="tag tag-danger">失败</span>
                    {/if}
                  </td>
                  <td>{r.error || '-'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div class="modal-footer">
          <button class="btn btn-primary" on:click={closeBatchResults}>确定</button>
        </div>
      </div>
    </div>
  {/if}
{/if}
