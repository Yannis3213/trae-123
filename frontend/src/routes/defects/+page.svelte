<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { 
    getDefects, 
    getCurrentUser, 
    submitReview,
    batchSubmit,
    statusLabels, 
    severityLabels,
    warningLabels 
  } from '$lib/api';

  let user = null;
  let defects = [];
  let total = 0;
  let page = 1;
  let pageSize = 10;
  let loading = false;
  let selectedIds = [];
  let showCreateModal = false;
  let showBatchModal = false;
  let batchResult = null;

  let filterStatus = 'all';
  let filterSeverity = 'all';
  let keyword = '';

  let formData = {
    title: '',
    description: '',
    severity: 'medium',
    module: '',
    due_date: '',
    responsible_person: '程功'
  };
  let creating = false;
  let createError = '';

  const statusOptions = [
    { value: 'all', label: '全部状态' },
    { value: 'pending_correction', label: '待补正' },
    { value: 'reviewing', label: '复核中' },
    { value: 'completed', label: '办结' }
  ];

  const severityOptions = [
    { value: 'all', label: '全部严重程度' },
    { value: 'high', label: '高' },
    { value: 'medium', label: '中' },
    { value: 'low', label: '低' }
  ];

  onMount(() => {
    user = getCurrentUser();
    loadDefects();
  });

  async function loadDefects() {
    if (!user) return;
    
    loading = true;
    try {
      const params = {
        role: user.role,
        page,
        pageSize
      };
      if (filterStatus !== 'all') params.status = filterStatus;
      if (filterSeverity !== 'all') params.severity = filterSeverity;
      if (keyword) params.keyword = keyword;

      const result = await getDefects(params);
      if (result.success) {
        defects = result.data;
        total = result.total;
      }
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  function handleSearch() {
    page = 1;
    selectedIds = [];
    loadDefects();
  }

  function goToDetail(id) {
    goto(`/defects/${id}`);
  }

  function toggleSelect(id) {
    if (selectedIds.includes(id)) {
      selectedIds = selectedIds.filter(i => i !== id);
    } else {
      selectedIds = [...selectedIds, id];
    }
  }

  function toggleSelectAll() {
    if (selectedIds.length === defects.length) {
      selectedIds = [];
    } else {
      selectedIds = defects.map(d => d.id);
    }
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

  function canSubmit(defect) {
    return user?.role === 'registrar' && defect.status === 'pending_correction';
  }

  function canCreate() {
    return user?.role === 'registrar';
  }

  async function handleSubmitReview(id) {
    if (!user) return;
    try {
      const result = await submitReview(id, user.username);
      if (result.success) {
        loadDefects();
      }
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleBatchSubmit() {
    if (!user || selectedIds.length === 0) return;
    
    try {
      const result = await batchSubmit(selectedIds, user.username);
      if (result.success) {
        batchResult = result.data;
        showBatchModal = true;
        selectedIds = [];
        loadDefects();
      }
    } catch (e) {
      alert(e.message);
    }
  }

  function openCreateModal() {
    formData = {
      title: '',
      description: '',
      severity: 'medium',
      module: '',
      due_date: '',
      responsible_person: '程功'
    };
    createError = '';
    showCreateModal = true;
  }

  async function handleCreate() {
    if (!user) return;
    
    if (!formData.title) {
      createError = '请输入缺陷标题';
      return;
    }

    creating = true;
    createError = '';

    try {
      const result = await fetch('http://localhost:8006/api/defects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, submitter: user.username })
      });
      const data = await result.json();
      
      if (data.success) {
        showCreateModal = false;
        loadDefects();
      } else {
        createError = data.message;
      }
    } catch (e) {
      createError = e.message;
    } finally {
      creating = false;
    }
  }

  function totalPages() {
    return Math.ceil(total / pageSize);
  }

  function prevPage() {
    if (page > 1) {
      page--;
      loadDefects();
    }
  }

  function nextPage() {
    if (page < totalPages()) {
      page++;
      loadDefects();
    }
  }
</script>

<div class="page-container">
  <div class="page-header">
    <h2 class="page-title">缺陷处理单列表</h2>
    <div class="header-actions">
      {#if canCreate()}
        <button class="btn btn-primary" on:click={openCreateModal}>+ 新建缺陷处理单</button>
      {/if}
      {#if user?.role === 'registrar' && selectedIds.length > 0}
        <button class="btn btn-success" on:click={handleBatchSubmit}>
          批量提交审核 ({selectedIds.length})
        </button>
      {/if}
    </div>
  </div>

  <div class="filter-bar">
    <div class="filter-item">
      <label>状态：</label>
      <select bind:value={filterStatus} on:change={handleSearch}>
        {#each statusOptions as opt}
          <option value={opt.value}>{opt.label}</option>
        {/each}
      </select>
    </div>
    <div class="filter-item">
      <label>严重程度：</label>
      <select bind:value={filterSeverity} on:change={handleSearch}>
        {#each severityOptions as opt}
          <option value={opt.value}>{opt.label}</option>
        {/each}
      </select>
    </div>
    <div class="filter-item filter-search">
      <input 
        type="text" 
        bind:value={keyword}
        placeholder="搜索单号、标题、描述..."
        on:keydown={(e) => e.key === 'Enter' && handleSearch()}
      />
      <button class="btn btn-secondary" on:click={handleSearch}>搜索</button>
    </div>
  </div>

  <div class="table-container">
    {#if loading}
      <div class="loading">加载中...</div>
    {:else if defects.length === 0}
      <div class="empty">暂无缺陷处理单数据</div>
    {:else}
      <table class="data-table">
        <thead>
          <tr>
            <th style="width: 40px;">
              {#if user?.role === 'registrar'}
                <input 
                  type="checkbox" 
                  checked={selectedIds.length === defects.length && defects.length > 0}
                  on:change={toggleSelectAll}
                />
              {/if}
            </th>
            <th>缺陷单号</th>
            <th>标题</th>
            <th>模块</th>
            <th>严重程度</th>
            <th>状态</th>
            <th>预警等级</th>
            <th>截止日期</th>
            <th>责任人</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {#each defects as defect}
            <tr on:click={() => goToDetail(defect.id)} class="table-row">
              <td on:click|stopPropagation>
                {#if user?.role === 'registrar'}
                  <input 
                    type="checkbox" 
                    checked={selectedIds.includes(defect.id)}
                    on:change={() => toggleSelect(defect.id)}
                  />
                {/if}
              </td>
              <td class="defect-no">{defect.defect_no}</td>
              <td class="defect-title">{defect.title}</td>
              <td>{defect.module || '-'}</td>
              <td>
                <span class="severity-tag {getSeverityClass(defect.severity)}">
                  {severityLabels[defect.severity]}
                </span>
              </td>
              <td>
                <span class="status-tag {getStatusClass(defect.status)}">
                  {statusLabels[defect.status]}
                </span>
              </td>
              <td>
                <span class="warning-tag {getWarningClass(defect.warning_level)}">
                  {warningLabels[defect.warning_level]}
                </span>
              </td>
              <td>{defect.due_date || '-'}</td>
              <td>{defect.responsible_person || '-'}</td>
              <td on:click|stopPropagation class="action-cell">
                <button class="link-btn" on:click={() => goToDetail(defect.id)}>详情</button>
                {#if canSubmit(defect)}
                  <button class="link-btn link-success" on:click={() => handleSubmitReview(defect.id)}>
                    提交审核
                  </button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>

      <div class="pagination">
        <span class="total-info">共 {total} 条记录</span>
        <div class="page-buttons">
          <button class="page-btn" disabled={page <= 1} on:click={prevPage}>上一页</button>
          <span class="page-num">第 {page} / {totalPages()} 页</span>
          <button class="page-btn" disabled={page >= totalPages()} on:click={nextPage}>下一页</button>
        </div>
      </div>
    {/if}
  </div>
</div>

{#if showCreateModal}
  <div class="modal-overlay" on:click={() => showCreateModal = false}>
    <div class="modal modal-lg" on:click|stopPropagation>
      <div class="modal-header">
        <h3>新建缺陷处理单</h3>
        <button class="close-btn" on:click={() => showCreateModal = false}>×</button>
      </div>
      <div class="modal-body">
        <div class="form-row">
          <div class="form-item">
            <label>缺陷标题 <span class="required">*</span></label>
            <input type="text" bind:value={formData.title} placeholder="请输入缺陷标题" />
          </div>
          <div class="form-item">
            <label>所属模块</label>
            <input type="text" bind:value={formData.module} placeholder="请输入所属模块" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-item">
            <label>严重程度</label>
            <select bind:value={formData.severity}>
              <option value="high">高</option>
              <option value="medium">中</option>
              <option value="low">低</option>
            </select>
          </div>
          <div class="form-item">
            <label>责任人</label>
            <input type="text" bind:value={formData.responsible_person} placeholder="请输入责任人" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-item">
            <label>截止日期</label>
            <input type="date" bind:value={formData.due_date} />
          </div>
        </div>
        <div class="form-item">
          <label>缺陷描述</label>
          <textarea 
            bind:value={formData.description} 
            rows="4"
            placeholder="请详细描述缺陷情况"
          ></textarea>
        </div>
        {#if createError}
          <div class="error-message">{createError}</div>
        {/if}
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" on:click={() => showCreateModal = false}>取消</button>
        <button class="btn btn-primary" disabled={creating} on:click={handleCreate}>
          {creating ? '创建中...' : '创建'}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if showBatchModal && batchResult}
  <div class="modal-overlay" on:click={() => showBatchModal = false}>
    <div class="modal" on:click|stopPropagation>
      <div class="modal-header">
        <h3>批量提交结果</h3>
        <button class="close-btn" on:click={() => showBatchModal = false}>×</button>
      </div>
      <div class="modal-body">
        <div class="batch-summary">
          <div class="summary-item">
            <span class="label">总数</span>
            <span class="value">{batchResult.total}</span>
          </div>
          <div class="summary-item success">
            <span class="label">成功</span>
            <span class="value">{batchResult.success_count}</span>
          </div>
          <div class="summary-item fail">
            <span class="label">失败</span>
            <span class="value">{batchResult.fail_count}</span>
          </div>
        </div>
        {#if batchResult.fail_count > 0}
          <div class="batch-fail-list">
            <h4>失败列表</h4>
            <ul>
              {#each batchResult.results.filter(r => !r.success) as r}
                <li>{r.defect_no}：{r.reason}</li>
              {/each}
            </ul>
          </div>
        {/if}
      </div>
      <div class="modal-footer">
        <button class="btn btn-primary" on:click={() => showBatchModal = false}>确定</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .page-container {
    background: white;
    border-radius: 8px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    padding: 24px;
  }

  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;
  }

  .page-title {
    margin: 0;
    font-size: 20px;
    color: #1a365d;
  }

  .header-actions {
    display: flex;
    gap: 12px;
  }

  .btn {
    padding: 8px 16px;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 14px;
    transition: all 0.2s;
  }

  .btn-primary {
    background: #3182ce;
    color: white;
  }

  .btn-primary:hover {
    background: #2c5282;
  }

  .btn-success {
    background: #38a169;
    color: white;
  }

  .btn-success:hover {
    background: #2f855a;
  }

  .btn-secondary {
    background: #e2e8f0;
    color: #2d3748;
  }

  .btn-secondary:hover {
    background: #cbd5e0;
  }

  .btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .filter-bar {
    display: flex;
    gap: 16px;
    margin-bottom: 20px;
    padding: 16px;
    background: #f7fafc;
    border-radius: 6px;
    flex-wrap: wrap;
  }

  .filter-item {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .filter-item label {
    font-size: 14px;
    color: #4a5568;
    white-space: nowrap;
  }

  .filter-item select,
  .filter-item input {
    padding: 6px 10px;
    border: 1px solid #e2e8f0;
    border-radius: 4px;
    font-size: 14px;
    background: white;
  }

  .filter-search {
    flex: 1;
    min-width: 250px;
  }

  .filter-search input {
    flex: 1;
  }

  .table-container {
    overflow-x: auto;
  }

  .data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }

  .data-table th {
    background: #f7fafc;
    padding: 12px;
    text-align: left;
    font-weight: 600;
    color: #2d3748;
    border-bottom: 2px solid #e2e8f0;
  }

  .data-table td {
    padding: 12px;
    border-bottom: 1px solid #e2e8f0;
  }

  .table-row {
    cursor: pointer;
    transition: background 0.2s;
  }

  .table-row:hover {
    background: #f7fafc;
  }

  .defect-no {
    color: #3182ce;
    font-weight: 500;
  }

  .defect-title {
    max-width: 300px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .severity-tag,
  .status-tag,
  .warning-tag {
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

  .action-cell {
    display: flex;
    gap: 8px;
  }

  .link-btn {
    background: none;
    border: none;
    color: #3182ce;
    cursor: pointer;
    padding: 4px 8px;
    font-size: 13px;
  }

  .link-btn:hover {
    text-decoration: underline;
  }

  .link-success {
    color: #38a169;
  }

  .loading, .empty {
    text-align: center;
    padding: 40px;
    color: #718096;
  }

  .pagination {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 0 0 0;
    margin-top: 16px;
    border-top: 1px solid #e2e8f0;
  }

  .total-info {
    font-size: 14px;
    color: #4a5568;
  }

  .page-buttons {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .page-btn {
    padding: 6px 12px;
    border: 1px solid #e2e8f0;
    background: white;
    border-radius: 4px;
    cursor: pointer;
    font-size: 13px;
  }

  .page-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .page-num {
    font-size: 14px;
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
    max-width: 500px;
    max-height: 90vh;
    display: flex;
    flex-direction: column;
  }

  .modal-lg {
    max-width: 600px;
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

  .form-row {
    display: flex;
    gap: 16px;
    margin-bottom: 16px;
  }

  .form-item {
    flex: 1;
  }

  .form-item label {
    display: block;
    margin-bottom: 6px;
    font-size: 14px;
    color: #2d3748;
    font-weight: 500;
  }

  .form-item input,
  .form-item select,
  .form-item textarea {
    width: 100%;
    padding: 8px 12px;
    border: 1px solid #e2e8f0;
    border-radius: 4px;
    font-size: 14px;
    box-sizing: border-box;
  }

  .form-item textarea {
    resize: vertical;
    font-family: inherit;
  }

  .required {
    color: #e53e3e;
  }

  .error-message {
    padding: 10px 12px;
    background: #fff5f5;
    border: 1px solid #feb2b2;
    color: #c53030;
    border-radius: 4px;
    font-size: 13px;
    margin-top: 12px;
  }

  .batch-summary {
    display: flex;
    gap: 20px;
    margin-bottom: 20px;
  }

  .summary-item {
    flex: 1;
    padding: 16px;
    text-align: center;
    background: #f7fafc;
    border-radius: 6px;
  }

  .summary-item .label {
    display: block;
    font-size: 13px;
    color: #718096;
    margin-bottom: 8px;
  }

  .summary-item .value {
    font-size: 24px;
    font-weight: 600;
    color: #2d3748;
  }

  .summary-item.success .value {
    color: #38a169;
  }

  .summary-item.fail .value {
    color: #e53e3e;
  }

  .batch-fail-list h4 {
    margin: 0 0 8px 0;
    font-size: 14px;
    color: #c53030;
  }

  .batch-fail-list ul {
    margin: 0;
    padding-left: 20px;
    font-size: 13px;
    color: #4a5568;
  }

  .batch-fail-list li {
    margin-bottom: 4px;
  }
</style>
