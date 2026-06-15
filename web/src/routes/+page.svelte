<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount, onDestroy } from 'svelte';
  import { userStore, warningStore } from '$lib/stores';
  import {
    listInspections,
    batchAction,
    submitForSupervisor
  } from '$lib/utils/api';
  import {
    statusDisplayNames,
    statusColors,
    roleDisplayNames
  } from '$lib/types';
  import type { MaterialInspection, Role, WarningType } from '$lib/types';

  let currentUser: typeof userStore;
  let warnings: typeof warningStore;
  let inspections: MaterialInspection[] = [];
  let total = 0;
  let page = 1;
  let pageSize = 10;
  let loading = false;
  let selectedIds: Set<string> = new Set();
  let showBatchResult = false;
  let batchResult: any = null;

  let activeModule: 'registration' | 'inspection' | 'supervision' = 'registration';
  let filterStatus = '';
  let filterWarning: WarningType = null;
  let searchKeyword = '';

  let refreshTimer: number | null = null;

  type ModuleKey = 'registration' | 'inspection' | 'supervision';

  interface ModuleConfig {
    key: ModuleKey;
    title: string;
    desc: string;
    icon: string;
    role: Role;
  }

  const moduleConfigs: ModuleConfig[] = [
    {
      key: 'registration',
      title: '材料报验单登记',
      desc: '创建、编辑和提交材料报验单',
      icon: '📝',
      role: 'registrar'
    },
    {
      key: 'inspection',
      title: '材料报验',
      desc: '审核材料报验单，通过或退回补正',
      icon: '✅',
      role: 'supervisor'
    },
    {
      key: 'supervision',
      title: '监理审核',
      desc: '复核归档材料报验单',
      icon: '📋',
      role: 'reviewer'
    }
  ];

  $: visibleModules = moduleConfigs.filter(m => {
    if (!$userStore) return false;
    return m.role === $userStore.role;
  });

  function getModuleConfig(key: ModuleKey): ModuleConfig {
    return moduleConfigs.find(m => m.key === key)!;
  }

  $: moduleRole = getModuleConfig(activeModule).role;

  function changeModule(key: ModuleKey) {
    activeModule = key;
    page = 1;
    selectedIds = new Set();
    filterStatus = '';
    loadData();
  }

  async function loadData() {
    loading = true;
    try {
      const res = await listInspections({
        status: filterStatus || undefined,
        keyword: searchKeyword || undefined,
        page,
        page_size: pageSize,
        warning_type: filterWarning || undefined
      });
      if (res.success && res.data) {
        inspections = res.data.items;
        total = res.data.total;
      }
    } finally {
      loading = false;
    }
  }

  function toggleSelect(id: string) {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    selectedIds = newSet;
  }

  function toggleSelectAll() {
    if (selectedIds.size === inspections.length) {
      selectedIds = new Set();
    } else {
      selectedIds = new Set(inspections.map((i) => i.id));
    }
  }

  async function handleBatchSubmit() {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    const res = await batchAction(ids, 'submit', '批量提交');
    if (res.success && res.data) {
      batchResult = res.data;
      showBatchResult = true;
      selectedIds = new Set();
      loadData();
      warningStore.load();
    }
  }

  async function handleBatchApprove() {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    const res = await batchAction(ids, 'approve', '批量审核通过');
    if (res.success && res.data) {
      batchResult = res.data;
      showBatchResult = true;
      selectedIds = new Set();
      loadData();
      warningStore.load();
    }
  }

  async function handleBatchReturn() {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    const res = await batchAction(ids, 'return', '批量退回补正');
    if (res.success && res.data) {
      batchResult = res.data;
      showBatchResult = true;
      selectedIds = new Set();
      loadData();
      warningStore.load();
    }
  }

  function goToDetail(id: string) {
    goto(`/inspections/${id}`);
  }

  function goToCreate() {
    goto('/inspections/new');
  }

  function getWarningType(deadline: string | null): WarningType {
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

  function getStatusName(status: string | null): string {
    if (!status) return '';
    return statusDisplayNames[status as keyof typeof statusDisplayNames] || status;
  }

  function changePage(p: number) {
    page = p;
    loadData();
  }

  onMount(async () => {
    currentUser = userStore;
    warnings = warningStore;
    const user = await userStore.load();
    if (!user) {
      goto('/login');
      return;
    }

    if (user.role === 'registrar') {
      activeModule = 'registration';
    } else if (user.role === 'supervisor') {
      activeModule = 'inspection';
    } else {
      activeModule = 'supervision';
    }

    warningStore.load();
    loadData();

    refreshTimer = window.setInterval(() => {
      loadData();
      warningStore.load();
    }, 30000);
  });

  onDestroy(() => {
    if (refreshTimer) {
      clearInterval(refreshTimer);
    }
  });
</script>

<div class="page-container">
  <div class="module-tabs">
    {#each visibleModules as config}
      <button
        class="module-tab"
        class:active={activeModule === config.key}
        on:click={() => changeModule(config.key)}
      >
        <span class="tab-icon">{config.icon}</span>
        <span class="tab-title">{config.title}</span>
      </button>
    {/each}
  </div>

  <div class="content-card">
    <div class="card-header">
      <div>
        <h2>{getModuleConfig(activeModule).title}</h2>
        <p class="card-desc">{getModuleConfig(activeModule).desc}</p>
      </div>
      {#if activeModule === 'registration' && $userStore?.role === 'registrar'}
        <button class="btn-primary" on:click={goToCreate}>
          + 新建报验单
        </button>
      {/if}
    </div>

    <div class="filter-bar">
      <div class="filter-left">
        <select
          class="filter-select"
          bind:value={filterStatus}
          on:change={() => {
            page = 1;
            loadData();
          }}
        >
          <option value="">全部状态</option>
          <option value="draft">草稿</option>
          <option value="pending_supervisor">待审核</option>
          <option value="returned_for_correction">退回补正</option>
          <option value="pending_review">待复核</option>
          <option value="archived">已归档</option>
        </select>

        <select
          class="filter-select"
          bind:value={filterWarning}
          on:change={() => {
            page = 1;
            loadData();
          }}
        >
          <option value={null}>全部预警</option>
          <option value="normal">正常</option>
          <option value="approaching">临期</option>
          <option value="overdue">逾期</option>
        </select>

        <div class="search-box">
          <input
            type="text"
            placeholder="搜索报验单号、材料名称、供应商..."
            bind:value={searchKeyword}
            on:keydown={(e) => {
              if (e.key === 'Enter') {
                page = 1;
                loadData();
              }
            }}
          />
          <button on:click={() => { page = 1; loadData(); }}>搜索</button>
        </div>
      </div>

      <div class="filter-right">
        {#if selectedIds.size > 0}
          <span class="selected-count">已选 {selectedIds.size} 项</span>
          {#if activeModule === 'registration' && $userStore?.role === 'registrar'}
            <button class="btn-batch btn-submit" on:click={handleBatchSubmit}>
              批量提交
            </button>
          {/if}
          {#if activeModule === 'inspection' && $userStore?.role === 'supervisor'}
            <button class="btn-batch btn-approve" on:click={handleBatchApprove}>
              批量通过
            </button>
            <button class="btn-batch btn-return" on:click={handleBatchReturn}>
              批量退回
            </button>
          {/if}
        {/if}
      </div>
    </div>

    {#if loading}
      <div class="loading">加载中...</div>
    {:else}
      <div class="table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 40px">
                <input
                  type="checkbox"
                  checked={selectedIds.size === inspections.length && inspections.length > 0}
                  on:change={toggleSelectAll}
                />
              </th>
              <th>报验单号</th>
              <th>材料名称</th>
              <th>规格型号</th>
              <th>数量</th>
              <th>供应商</th>
              <th>项目</th>
              <th>状态</th>
              <th>版本</th>
              <th>当前处理人</th>
              <th>截止日期</th>
              <th>预警</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {#each inspections as item}
              <tr class="table-row" on:click={() => goToDetail(item.id)}>
                <td on:click|stopPropagation>
                  <input
                    type="checkbox"
                    checked={selectedIds.has(item.id)}
                    on:change={() => toggleSelect(item.id)}
                  />
                </td>
                <td class="col-no">{item.inspection_no}</td>
                <td>{item.material_name}</td>
                <td>{item.material_spec}</td>
                <td>{item.quantity}</td>
                <td>{item.supplier}</td>
                <td>{item.project_name}</td>
                <td>
                  <span
                    class="status-tag"
                    style="background: {statusColors[item.status]}20; color: {statusColors[item.status]}"
                  >
                    {statusDisplayNames[item.status]}
                  </span>
                </td>
                <td>v{item.version}</td>
                <td>{item.current_handler_name || '-'}</td>
                <td>{item.deadline ? formatDate(item.deadline) : '-'}</td>
                <td>
                  {#if getWarningType(item.deadline) === 'overdue'}
                    <span class="warning-tag overdue">逾期</span>
                  {:else if getWarningType(item.deadline) === 'approaching'}
                    <span class="warning-tag approaching">临期</span>
                  {:else if getWarningType(item.deadline) === 'normal'}
                    <span class="warning-tag normal">正常</span>
                  {:else}
                    -
                  {/if}
                </td>
                <td>
                  <button class="btn-link" on:click|stopPropagation={() => goToDetail(item.id)}>
                    查看详情
                  </button>
                </td>
              </tr>
            {/each}
            {#if inspections.length === 0}
              <tr>
                <td colspan="13" class="empty-row">暂无数据</td>
              </tr>
            {/if}
          </tbody>
        </table>
      </div>

      <div class="pagination">
        <span class="total-count">共 {total} 条</span>
        <div class="page-buttons">
          <button
            disabled={page <= 1}
            on:click={() => changePage(page - 1)}
          >
            上一页
          </button>
          <span class="page-info">第 {page} 页</span>
          <button
            disabled={page * pageSize >= total}
            on:click={() => changePage(page + 1)}
          >
            下一页
          </button>
        </div>
      </div>
    {/if}
  </div>

  {#if showBatchResult && batchResult}
    <div class="modal-overlay" on:click={() => showBatchResult = false}>
      <div class="modal" on:click|stopPropagation>
        <div class="modal-header">
          <h3>批量操作结果</h3>
          <button class="close-btn" on:click={() => showBatchResult = false}>×</button>
        </div>
        <div class="modal-body">
          <div class="batch-summary">
            <span>总计: {batchResult.total} 条</span>
            <span class="success">成功: {batchResult.success_count} 条</span>
            <span class="failure">失败: {batchResult.failure_count} 条</span>
          </div>
          <div class="batch-results">
            {#each batchResult.results as result}
              <div class="batch-item" class:success={result.success} class:failure={!result.success}>
                <div class="batch-item-main">
                  <span class="item-no">{result.inspection_no || result.id.slice(0, 8)}</span>
                  <span class="item-status">{result.success ? '✓ 成功' : '✗ 失败'}</span>
                  <span class="item-msg">{result.message}</span>
                </div>
                {#if !result.success && (result.status || result.version || result.exception_reason)}
                  <div class="batch-item-detail">
                    {#if result.status}
                      <span class="detail-tag">状态: {getStatusName(result.status)}</span>
                    {/if}
                    {#if result.version}
                      <span class="detail-tag">版本: v{result.version}</span>
                    {/if}
                    {#if result.exception_reason}
                      <span class="detail-tag exception">异常: {result.exception_reason}</span>
                    {/if}
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-primary" on:click={() => showBatchResult = false}>确定</button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .page-container {
    max-width: 1400px;
    margin: 0 auto;
  }

  .module-tabs {
    display: flex;
    gap: 12px;
    margin-bottom: 20px;
  }

  .module-tab {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 16px 20px;
    background: white;
    border: 2px solid transparent;
    border-radius: 10px;
    cursor: pointer;
    transition: all 0.2s;
  }

  .module-tab:hover {
    border-color: #93c5fd;
    background: #f0f9ff;
  }

  .module-tab.active {
    border-color: #3b82f6;
    background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
  }

  .tab-icon {
    font-size: 28px;
  }

  .tab-title {
    font-size: 15px;
    font-weight: 600;
    color: #1f2937;
  }

  .content-card {
    background: white;
    border-radius: 12px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    overflow: hidden;
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 20px 24px;
    border-bottom: 1px solid #f3f4f6;
  }

  .card-header h2 {
    margin: 0 0 4px 0;
    font-size: 18px;
    color: #1f2937;
  }

  .card-desc {
    margin: 0;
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

  .btn-primary:hover {
    background: #2563eb;
  }

  .filter-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 24px;
    background: #fafafa;
    border-bottom: 1px solid #f3f4f6;
    flex-wrap: wrap;
    gap: 12px;
  }

  .filter-left {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .filter-select {
    padding: 6px 10px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 13px;
    background: white;
  }

  .search-box {
    display: flex;
    gap: 0;
  }

  .search-box input {
    padding: 6px 10px;
    border: 1px solid #d1d5db;
    border-right: none;
    border-radius: 6px 0 0 6px;
    font-size: 13px;
    width: 240px;
  }

  .search-box button {
    padding: 6px 14px;
    background: #3b82f6;
    color: white;
    border: 1px solid #3b82f6;
    border-radius: 0 6px 6px 0;
    cursor: pointer;
    font-size: 13px;
  }

  .filter-right {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .selected-count {
    font-size: 13px;
    color: #6b7280;
  }

  .btn-batch {
    padding: 6px 12px;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 13px;
    font-weight: 500;
  }

  .btn-submit { background: #3b82f6; color: white; }
  .btn-approve { background: #10b981; color: white; }
  .btn-return { background: #f59e0b; color: white; }

  .loading {
    text-align: center;
    padding: 40px;
    color: #9ca3af;
  }

  .table-container {
    overflow-x: auto;
  }

  .data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }

  .data-table th {
    text-align: left;
    padding: 12px 16px;
    background: #f9fafb;
    font-weight: 600;
    color: #374151;
    border-bottom: 1px solid #e5e7eb;
    white-space: nowrap;
  }

  .data-table td {
    padding: 12px 16px;
    border-bottom: 1px solid #f3f4f6;
  }

  .table-row {
    cursor: pointer;
    transition: background 0.15s;
  }

  .table-row:hover {
    background: #f9fafb;
  }

  .col-no {
    font-weight: 600;
    color: #1f2937;
    font-family: monospace;
  }

  .status-tag {
    display: inline-block;
    padding: 2px 10px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 500;
  }

  .warning-tag {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 500;
  }

  .warning-tag.normal {
    background: #d1fae5;
    color: #059669;
  }

  .warning-tag.approaching {
    background: #fef3c7;
    color: #d97706;
  }

  .warning-tag.overdue {
    background: #fee2e2;
    color: #dc2626;
  }

  .btn-link {
    background: none;
    border: none;
    color: #3b82f6;
    cursor: pointer;
    font-size: 13px;
    padding: 0;
  }

  .btn-link:hover {
    text-decoration: underline;
  }

  .empty-row {
    text-align: center;
    padding: 40px !important;
    color: #9ca3af;
  }

  .pagination {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 24px;
    border-top: 1px solid #f3f4f6;
  }

  .total-count {
    font-size: 13px;
    color: #6b7280;
  }

  .page-buttons {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .page-buttons button {
    padding: 6px 12px;
    border: 1px solid #d1d5db;
    background: white;
    border-radius: 6px;
    cursor: pointer;
    font-size: 13px;
  }

  .page-buttons button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .page-info {
    font-size: 13px;
    color: #6b7280;
  }

  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }

  .modal {
    background: white;
    border-radius: 12px;
    width: 90%;
    max-width: 500px;
    max-height: 80vh;
    overflow: hidden;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 20px;
    border-bottom: 1px solid #f3f4f6;
  }

  .modal-header h3 {
    margin: 0;
    font-size: 16px;
  }

  .close-btn {
    background: none;
    border: none;
    font-size: 24px;
    cursor: pointer;
    color: #9ca3af;
    line-height: 1;
  }

  .modal-body {
    padding: 20px;
    max-height: 50vh;
    overflow-y: auto;
  }

  .batch-summary {
    display: flex;
    gap: 20px;
    margin-bottom: 16px;
    padding: 12px;
    background: #f9fafb;
    border-radius: 8px;
    font-size: 14px;
  }

  .batch-summary .success { color: #10b981; font-weight: 600; }
  .batch-summary .failure { color: #ef4444; font-weight: 600; }

  .batch-results {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .batch-item {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    border-radius: 6px;
    font-size: 13px;
  }

  .batch-item-main {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  .batch-item-detail {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    padding-top: 6px;
    border-top: 1px dashed rgba(0, 0, 0, 0.1);
  }

  .detail-tag {
    font-size: 11px;
    padding: 2px 6px;
    background: rgba(0, 0, 0, 0.05);
    border-radius: 4px;
    color: #6b7280;
  }

  .detail-tag.exception {
    background: #fef2f2;
    color: #dc2626;
  }

  .batch-item.success {
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
  }

  .batch-item.failure {
    background: #fef2f2;
    border: 1px solid #fecaca;
  }

  .item-no {
    font-family: monospace;
    color: #374151;
    font-weight: 600;
    min-width: 100px;
  }

  .item-status {
    font-weight: 600;
    min-width: 60px;
  }

  .batch-item.success .item-status { color: #10b981; }
  .batch-item.failure .item-status { color: #ef4444; }

  .item-msg {
    flex: 1;
    color: #4b5563;
  }

  .modal-footer {
    padding: 16px 20px;
    border-top: 1px solid #f3f4f6;
    text-align: right;
  }
</style>
