<script>
  import { goto, beforeNavigate } from '$app/navigation';
  import { user, toast, filterStore } from '$lib/stores';
  import { api, formatDate, formatDateTime, formatAmount } from '$lib/api';
  import { onMount } from 'svelte';

  let applications = [];
  let stats = {};
  let total = 0;
  let currentPage = 1;
  let pageSize = 20;
  let loading = false;

  let filters = {
    status: '',
    keyword: '',
    supplier_name: '',
    settlement_type: '',
    is_overdue: '',
  };

  let selectedIds = [];
  let showSupplementModal = false;
  let supplementApp = null;

  const statusOptions = [
    { value: '', label: '全部状态' },
    { value: 'pending', label: '待接单' },
    { value: 'accepted', label: '已接单' },
    { value: 'processed', label: '办理完成' },
    { value: 'material_missing', label: '缺材料' },
    { value: 'returned', label: '退回' },
    { value: 'approved', label: '验收通过' },
  ];

  const typeOptions = [
    { value: '', label: '全部类型' },
    { value: '地接费', label: '地接费' },
    { value: '住宿费', label: '住宿费' },
    { value: '餐饮费', label: '餐饮费' },
    { value: '交通费', label: '交通费' },
    { value: '门票费', label: '门票费' },
    { value: '导游服务费', label: '导游服务费' },
    { value: '综合服务费', label: '综合服务费' },
  ];

  onMount(() => {
    const saved = $filterStore;
    if (saved && Object.keys(saved).length > 0) {
      filters = { ...filters, ...saved };
    }
    loadData();
  });

  beforeNavigate(({ to }) => {
    if (to?.url.pathname !== '/applications') {
      filterStore.set({ ...filters });
    }
  });

  async function loadData() {
    loading = true;
    try {
      const params = new URLSearchParams({
        page: currentPage,
        page_size: pageSize,
        ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '' && v !== null && v !== undefined)),
      });
      const data = await api.get(`/applications?${params.toString()}`);
      applications = data.items;
      total = data.total;
      stats = data.stats;
    } catch (err) {
      toast.error(err.message || '加载失败');
    } finally {
      loading = false;
    }
  }

  function search() {
    currentPage = 1;
    filterStore.set({ ...filters });
    loadData();
  }

  function resetFilters() {
    filters = {
      status: '',
      keyword: '',
      supplier_name: '',
      settlement_type: '',
      is_overdue: '',
    };
    currentPage = 1;
    filterStore.set({ ...filters });
    loadData();
  }

  function goToDetail(id) {
    filterStore.set({ ...filters });
    goto(`/applications/${id}`);
  }

  function toggleSelect(id) {
    if (selectedIds.includes(id)) {
      selectedIds = selectedIds.filter(i => i !== id);
    } else {
      selectedIds = [...selectedIds, id];
    }
  }

  function toggleSelectAll() {
    if (selectedIds.length === applications.length) {
      selectedIds = [];
    } else {
      selectedIds = applications.map(a => a.id);
    }
  }

  async function batchAccept() {
    if (selectedIds.length === 0) {
      toast.warning('请先选择要操作的申请单');
      return;
    }
    if (!confirm(`确定要批量接单 ${selectedIds.length} 条申请单吗？`)) return;

    try {
      const result = await api.post('/applications/batch', {
        ids: selectedIds,
        action: 'accept',
        remark: '批量接单',
      });
      if (result.fail_count > 0) {
        const reasons = result.failed_items.map(i => {
          let line = `#${i.id} ${i.reason || i.error}`;
          if (i.missing_items?.length) line += `\n   缺失：${i.missing_items.join('、')}`;
          return line;
        }).join('\n');
        toast.warning(`成功 ${result.success_count} 条，失败 ${result.fail_count} 条\n${reasons}`);
      } else {
        toast.success(`成功 ${result.success_count} 条`);
      }
      selectedIds = [];
      loadData();
    } catch (err) {
      toast.error(err.message || '操作失败');
      loadData();
    }
  }

  async function batchProcessComplete() {
    if (selectedIds.length === 0) {
      toast.warning('请先选择要操作的申请单');
      return;
    }
    const remark = prompt('请输入办理完成说明（可选）：', '批量办理完成，材料齐全');
    if (remark === null) return;
    if (!confirm(`确定要批量办理完成 ${selectedIds.length} 条申请单吗？`)) return;

    try {
      const result = await api.post('/applications/batch', {
        ids: selectedIds,
        action: 'process_complete',
        remark: remark || '批量办理完成',
      });
      if (result.fail_count > 0) {
        const reasons = result.failed_items.map(i => {
          let line = `#${i.id} ${i.reason || i.error}`;
          if (i.missing_items?.length) line += `\n   缺失：${i.missing_items.join('、')}`;
          return line;
        }).join('\n');
        toast.warning(`成功 ${result.success_count} 条，失败 ${result.fail_count} 条\n${reasons}`);
      } else {
        toast.success(`成功 ${result.success_count} 条`);
      }
      selectedIds = [];
      loadData();
    } catch (err) {
      toast.error(err.message || '操作失败');
      loadData();
    }
  }

  async function batchApprove() {
    if (selectedIds.length === 0) {
      toast.warning('请先选择要操作的申请单');
      return;
    }
    if (!confirm(`确定要批量验收通过 ${selectedIds.length} 条申请单吗？`)) return;

    try {
      const result = await api.post('/applications/batch', {
        ids: selectedIds,
        action: 'approve',
        remark: '批量验收通过',
      });
      if (result.fail_count > 0) {
        const reasons = result.failed_items.map(i => {
          let line = `#${i.id} ${i.reason || i.error}`;
          if (i.missing_items?.length) line += `\n   缺失：${i.missing_items.join('、')}`;
          return line;
        }).join('\n');
        toast.warning(`成功 ${result.success_count} 条，失败 ${result.fail_count} 条\n${reasons}`);
      } else {
        toast.success(`成功 ${result.success_count} 条`);
      }
      selectedIds = [];
      loadData();
    } catch (err) {
      toast.error(err.message || '操作失败');
      loadData();
    }
  }

  function openSupplement(app) {
    supplementApp = app;
    showSupplementModal = true;
  }

  async function quickProcessComplete(app) {
    const remark = prompt(`办理完成 - ${app.application_no}\n请输入说明：`, '材料完整，办理结束，提交复核');
    if (remark === null) return;
    try {
      await api.put(`/applications/${app.id}/status`, {
        status: 'processed',
        remark,
        version: app.version,
      });
      toast.success('办理完成，已提交运营复核');
      loadData();
    } catch (err) {
      let detail = err.message || '操作失败';
      if (err.data?.missing_items?.length) {
        detail = `${detail}\n缺失项：${err.data.missing_items.join('、')}`;
      }
      if (err.data?.error) {
        detail = err.data.error + (err.data.missing_items?.length ? '\n缺失项：' + err.data.missing_items.join('、') : '');
      }
      toast.error(detail);
      loadData();
    }
  }

  function closeSupplement() {
    showSupplementModal = false;
    supplementApp = null;
  }

  function goToPage(p) {
    if (p < 1 || p > totalPages) return;
    currentPage = p;
    loadData();
  }

  $: totalPages = Math.ceil(total / pageSize);

  function getStatusClass(status) {
    return `badge badge-${status}`;
  }

  $: canGuideAction = $user?.role === 'guide_supervisor';
  $: canHeadAction = $user?.role === 'operation_head';
</script>

<div class="page-header">
  <div>
    <h1>结算申请单</h1>
    <p style="color: var(--gray-500); font-size: 13px; margin-top: 4px;">
      旅行社批量导入后校验 · 补正 · 办理 · 复核
    </p>
  </div>
  <div style="display: flex; gap: 8px;">
    <button on:click={() => goto('/batch')}>📥 批量导入</button>
    <button on:click={() => goto('/audit')}>📊 审计日志</button>
  </div>
</div>

{#if stats?.material_missing > 0}
  <div class="supplement-banner">
    <span class="text">
      ⚠️ 有 <strong>{stats.material_missing}</strong> 条申请单材料不齐全，
      <a href="javascript:void(0)" on:click={() => { filters.status = 'material_missing'; search(); }}>点击查看补正入口</a>
    </span>
    <button class="warning" on:click={() => { filters.status = 'material_missing'; search(); }}>
      前往补正
    </button>
  </div>
{/if}

<div class="stats-grid">
  <div class="stat-card">
    <div class="number">{stats.total || 0}</div>
    <div class="label">全部</div>
  </div>
  <div class="stat-card" style="border-left: 4px solid #f59e0b;">
    <div class="number" style="color: #d97706;">{stats.pending || 0}</div>
    <div class="label">待接单</div>
  </div>
  <div class="stat-card" style="border-left: 4px solid #3b82f6;">
    <div class="number" style="color: #2563eb;">{stats.accepted || 0}</div>
    <div class="label">已接单</div>
  </div>
  <div class="stat-card" style="border-left: 4px solid #10b981;">
    <div class="number" style="color: #059669;">{stats.approved || 0}</div>
    <div class="label">验收通过</div>
  </div>
  <div class="stat-card" style="border-left: 4px solid #f97316;">
    <div class="number" style="color: #ea580c;">{stats.material_missing || 0}</div>
    <div class="label">缺材料</div>
  </div>
  <div class="stat-card" style="border-left: 4px solid #ec4899;">
    <div class="number" style="color: #db2777;">{stats.overdue || 0}</div>
    <div class="label">逾期</div>
  </div>
</div>

<div class="card">
  <div class="filter-bar">
    <div class="filter-item">
      <label>状态</label>
      <select bind:value={filters.status} on:change={search}>
        {#each statusOptions as opt}
          <option value={opt.value}>{opt.label}</option>
        {/each}
      </select>
    </div>
    <div class="filter-item">
      <label>结算类型</label>
      <select bind:value={filters.settlement_type} on:change={search}>
        {#each typeOptions as opt}
          <option value={opt.value}>{opt.label}</option>
        {/each}
      </select>
    </div>
    <div class="filter-item">
      <label>关键词</label>
      <input
        type="text"
        placeholder="申请单号/团号/供应商"
        bind:value={filters.keyword}
        on:keydown={(e) => e.key === 'Enter' && search()}
      />
    </div>
    <div class="filter-item">
      <label>供应商</label>
      <input
        type="text"
        placeholder="供应商名称"
        bind:value={filters.supplier_name}
        on:keydown={(e) => e.key === 'Enter' && search()}
      />
    </div>
    <div class="filter-item">
      <label>逾期</label>
      <select bind:value={filters.is_overdue} on:change={search}>
        <option value="">全部</option>
        <option value="true">已逾期</option>
        <option value="false">未逾期</option>
      </select>
    </div>
    <div style="display: flex; gap: 8px;">
      <button on:click={search}>搜索</button>
      <button on:click={resetFilters}>重置</button>
    </div>
  </div>

  <div class="batch-actions">
    <input
      type="checkbox"
      checked={selectedIds.length === applications.length && applications.length > 0}
      on:change={toggleSelectAll}
    />
    <span class="selected-info">
      已选 {selectedIds.length} 项
    </span>

    {#if canGuideAction}
      <button class="primary" on:click={batchAccept} disabled={selectedIds.length === 0}>
        批量接单
      </button>
      <button on:click={batchProcessComplete} disabled={selectedIds.length === 0} style="background: #7c3aed; color: white;">
        批量办理完成
      </button>
    {/if}
    {#if canHeadAction}
      <button class="success" on:click={batchApprove} disabled={selectedIds.length === 0}>
        批量验收通过
      </button>
    {/if}
  </div>

  {#if loading}
    <div style="text-align: center; padding: 40px; color: var(--gray-500);">加载中...</div>
  {:else}
    <table>
      <thead>
        <tr>
          <th style="width: 40px;"></th>
          <th>申请单号</th>
          <th>供应商</th>
          <th>团号</th>
          <th>结算类型</th>
          <th>金额</th>
          <th>状态</th>
          <th>到期日期</th>
          <th>操作人</th>
          <th>创建时间</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        {#each applications as app (app.id)}
          <tr>
            <td>
              <input
                type="checkbox"
                checked={selectedIds.includes(app.id)}
                on:change={() => toggleSelect(app.id)}
              />
            </td>
            <td>
              <a href="javascript:void(0)" on:click={() => goToDetail(app.id)}>
                <strong>{app.application_no}</strong>
              </a>
              {#if app.has_concurrency_conflict}
                <span class="badge badge-overdue" style="margin-left: 6px;">⚠️ 冲突</span>
              {/if}
            </td>
            <td>{app.supplier_name}</td>
            <td>{app.travel_group_no || '-'}</td>
            <td>{app.settlement_type}</td>
            <td>¥{formatAmount(app.total_amount)}</td>
            <td>
              <span class={getStatusClass(app.status)}>
                {app.status_display}
              </span>
              {#if app.is_overdue}
                <span class="badge badge-overdue" style="margin-left: 4px;">逾期</span>
              {/if}
            </td>
            <td>{formatDate(app.due_date)}</td>
            <td>{app.guide_supervisor || app.created_by || '-'}</td>
            <td>{formatDateTime(app.created_at)}</td>
            <td>
              <button style="padding: 4px 10px; font-size: 12px;" on:click={() => goToDetail(app.id)}>
                详情
              </button>
              {#if canGuideAction && app.status === 'accepted'}
                <button
                  style="padding: 4px 10px; font-size: 12px; margin-left: 4px; background: #7c3aed; color: white;"
                  on:click={() => quickProcessComplete(app)}
                >
                  办理完成
                </button>
              {/if}
              {#if app.status === 'material_missing'}
                <button
                  class="warning"
                  style="padding: 4px 10px; font-size: 12px; margin-left: 4px;"
                  on:click={() => openSupplement(app)}
                >
                  补正
                </button>
              {/if}
            </td>
          </tr>
        {/each}
        {#if applications.length === 0}
          <tr>
            <td colspan="11" style="text-align: center; padding: 40px; color: var(--gray-500);">
              暂无数据
            </td>
          </tr>
        {/if}
      </tbody>
    </table>

    <div class="pagination">
      <span>共 {total} 条</span>
      <button on:click={() => goToPage(1)} disabled={currentPage === 1}>首页</button>
      <button on:click={() => goToPage(currentPage - 1)} disabled={currentPage === 1}>上一页</button>
      <span>第 {currentPage} / {totalPages} 页</span>
      <button on:click={() => goToPage(currentPage + 1)} disabled={currentPage === totalPages}>下一页</button>
      <button on:click={() => goToPage(totalPages)} disabled={currentPage === totalPages}>末页</button>
    </div>
  {/if}
</div>

{#if showSupplementModal && supplementApp}
  <div class="modal-overlay" on:click|self={closeSupplement}>
    <div class="modal" style="max-width: 500px;">
      <div class="modal-header">
        <h3>补正材料入口</h3>
        <button class="close-btn" on:click={closeSupplement}>×</button>
      </div>
      <div class="modal-body">
        <div class="info-grid" style="margin-bottom: 16px;">
          <div class="info-item">
            <span class="label">申请单号</span>
            <span class="value">{supplementApp.application_no}</span>
          </div>
          <div class="info-item">
            <span class="label">供应商</span>
            <span class="value">{supplementApp.supplier_name}</span>
          </div>
          <div class="info-item">
            <span class="label">当前状态</span>
            <span class="value">
              <span class={getStatusClass(supplementApp.status)}>
                {supplementApp.status_display}
              </span>
            </span>
          </div>
          <div class="info-item">
            <span class="label">金额</span>
            <span class="value">¥{formatAmount(supplementApp.total_amount)}</span>
          </div>
        </div>
        <p style="color: var(--gray-600); margin-bottom: 12px;">
          进入详情页可进行材料补正、附件上传、办理、复核等操作。
        </p>
      </div>
      <div class="modal-footer">
        <button on:click={closeSupplement}>取消</button>
        <button class="primary" on:click={() => { closeSupplement(); goToDetail(supplementApp.id); }}>
          前往详情补正
        </button>
      </div>
    </div>
  </div>
{/if}
