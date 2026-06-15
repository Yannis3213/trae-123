<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { 
    getDefects, 
    getCurrentUser,
    batchSubmit,
    batchProcess,
    batchArchive,
    statusLabels, 
    severityLabels 
  } from '$lib/api';

  let user = null;
  let defects = [];
  let selectedIds = [];
  let loading = true;
  let activeTab = 'submit';

  let showBatchModal = false;
  let batchType = '';
  let batchResult = null;
  let batchRemark = '';
  let batchLoading = false;

  let batchActionResult = 'pass';

  const handlerNameMap = {
    'zhujun': '朱骏（项目助理）',
    'chenggong': '程功（开发负责人）',
    'mengxiang': '孟翔（交付经理）'
  };

  function getHandlerDisplayName(handler) {
    return handlerNameMap[handler] || handler || '-';
  }

  onMount(() => {
    user = getCurrentUser();
    if (user?.role === 'auditor') {
      activeTab = 'process';
    } else if (user?.role === 'reviewer') {
      activeTab = 'archive';
    }
    loadDefects();
  });

  async function loadDefects() {
    if (!user) return;
    
    loading = true;
    selectedIds = [];
    try {
      const params = {
        role: user.role,
        pageSize: 100
      };

      const result = await getDefects(params);
      if (result.success) {
        defects = result.data;
      }
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  function getFilteredDefects() {
    if (activeTab === 'submit') {
      return defects.filter(d => d.status === 'pending_correction');
    } else if (activeTab === 'process') {
      return defects.filter(d => d.status === 'reviewing' && d.current_handler === 'chenggong');
    } else if (activeTab === 'archive') {
      return defects.filter(d => d.status === 'reviewing' && d.current_handler === 'mengxiang');
    }
    return defects;
  }

  function toggleSelect(id) {
    if (selectedIds.includes(id)) {
      selectedIds = selectedIds.filter(i => i !== id);
    } else {
      selectedIds = [...selectedIds, id];
    }
  }

  function toggleSelectAll() {
    const filtered = getFilteredDefects();
    if (selectedIds.length === filtered.length && filtered.length > 0) {
      selectedIds = [];
    } else {
      selectedIds = filtered.map(d => d.id);
    }
  }

  function canShowSubmitTab() {
    return user?.role === 'registrar';
  }

  function canShowProcessTab() {
    return user?.role === 'auditor';
  }

  function canShowArchiveTab() {
    return user?.role === 'reviewer';
  }

  function goToDetail(id) {
    goto(`/defects/${id}`);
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

  function openBatchSubmit() {
    if (selectedIds.length === 0) {
      alert('请选择要提交的缺陷处理单');
      return;
    }
    batchType = 'submit';
    batchRemark = '';
    showBatchModal = true;
  }

  function openBatchProcess() {
    if (selectedIds.length === 0) {
      alert('请选择要办理的缺陷处理单');
      return;
    }
    batchType = 'process';
    batchActionResult = 'pass';
    batchRemark = '';
    showBatchModal = true;
  }

  function openBatchArchive() {
    if (selectedIds.length === 0) {
      alert('请选择要归档的缺陷处理单');
      return;
    }
    batchType = 'archive';
    batchActionResult = 'pass';
    batchRemark = '';
    showBatchModal = true;
  }

  async function handleBatchSubmit() {
    if (!user) return;
    
    batchLoading = true;
    try {
      const result = await batchSubmit(selectedIds, user.username);
      if (result.success) {
        batchResult = result.data;
        selectedIds = [];
        loadDefects();
      } else {
        alert(result.message || '批量操作失败');
      }
    } catch (e) {
      alert(e.message);
    } finally {
      batchLoading = false;
    }
  }

  async function handleBatchProcess() {
    if (!user) return;
    
    batchLoading = true;
    try {
      const result = await batchProcess(selectedIds, user.username, batchActionResult, batchRemark);
      if (result.success) {
        batchResult = result.data;
        selectedIds = [];
        loadDefects();
      } else {
        alert(result.message || '批量操作失败');
      }
    } catch (e) {
      alert(e.message);
    } finally {
      batchLoading = false;
    }
  }

  async function handleBatchArchive() {
    if (!user) return;
    
    batchLoading = true;
    try {
      const result = await batchArchive(selectedIds, user.username, batchActionResult, batchRemark);
      if (result.success) {
        batchResult = result.data;
        selectedIds = [];
        loadDefects();
      } else {
        alert(result.message || '批量操作失败');
      }
    } catch (e) {
      alert(e.message);
    } finally {
      batchLoading = false;
    }
  }

  function closeBatchModal() {
    showBatchModal = false;
    batchResult = null;
  }

  function getTabCount(tab) {
    if (tab === 'submit') {
      return defects.filter(d => d.status === 'pending_correction').length;
    } else if (tab === 'process') {
      return defects.filter(d => d.status === 'reviewing' && d.current_handler === 'chenggong').length;
    } else if (tab === 'archive') {
      return defects.filter(d => d.status === 'reviewing' && d.current_handler === 'mengxiang').length;
    }
    return 0;
  }

  $: filteredDefects = getFilteredDefects();
</script>

<div class="page-container">
  <div class="page-header">
    <h2 class="page-title">批量结果处理</h2>
  </div>

  <div class="tabs">
    {#if canShowSubmitTab()}
      <button class="tab-btn {activeTab === 'submit' ? 'active' : ''}" on:click={() => { activeTab = 'submit'; selectedIds = []; }}>
        批量提交审核
        <span class="tab-count">{getTabCount('submit')}</span>
      </button>
    {/if}
    {#if canShowProcessTab()}
      <button class="tab-btn {activeTab === 'process' ? 'active' : ''}" on:click={() => { activeTab = 'process'; selectedIds = []; }}>
        批量办理
        <span class="tab-count">{getTabCount('process')}</span>
      </button>
    {/if}
    {#if canShowArchiveTab()}
      <button class="tab-btn {activeTab === 'archive' ? 'active' : ''}" on:click={() => { activeTab = 'archive'; selectedIds = []; }}>
        批量复核归档
        <span class="tab-count">{getTabCount('archive')}</span>
      </button>
    {/if}
  </div>

  <div class="toolbar">
    <div class="select-info">
      {#if selectedIds.length > 0}
        已选择 <span class="selected-count">{selectedIds.length}</span> 条
      {/if}
    </div>
    <div class="toolbar-actions">
      {#if activeTab === 'submit' && canShowSubmitTab()}
        <button 
          class="btn btn-success" 
          disabled={selectedIds.length === 0}
          on:click={openBatchSubmit}
        >
          批量提交审核
        </button>
      {/if}
      {#if activeTab === 'process' && canShowProcessTab()}
        <button 
          class="btn btn-primary" 
          disabled={selectedIds.length === 0}
          on:click={openBatchProcess}
        >
          批量办理
        </button>
      {/if}
      {#if activeTab === 'archive' && canShowArchiveTab()}
        <button 
          class="btn btn-success" 
          disabled={selectedIds.length === 0}
          on:click={openBatchArchive}
        >
          批量复核归档
        </button>
      {/if}
    </div>
  </div>

  <div class="list-container">
    {#if loading}
      <div class="loading">加载中...</div>
    {:else if filteredDefects.length === 0}
      <div class="empty">暂无数据</div>
    {:else}
      <table class="data-table">
        <thead>
          <tr>
            <th style="width: 40px;">
              <input 
                type="checkbox" 
                checked={selectedIds.length === filteredDefects.length && filteredDefects.length > 0}
                on:change={toggleSelectAll}
              />
            </th>
            <th>缺陷单号</th>
            <th>标题</th>
            <th>模块</th>
            <th>严重程度</th>
            <th>状态</th>
            <th>当前处理人</th>
            <th>版本</th>
            <th>截止日期</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {#each filteredDefects as defect}
            <tr class="table-row">
              <td on:click|stopPropagation>
                <input 
                  type="checkbox" 
                  checked={selectedIds.includes(defect.id)}
                  on:change={() => toggleSelect(defect.id)}
                />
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
              <td>{getHandlerDisplayName(defect.current_handler)}</td>
              <td><span class="version-badge">v{defect.version}</span></td>
              <td>{defect.due_date || '-'}</td>
              <td>
                <button class="link-btn" on:click={() => goToDetail(defect.id)}>查看详情</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
</div>

{#if showBatchModal}
  <div class="modal-overlay" on:click={closeBatchModal}>
    <div class="modal" on:click|stopPropagation>
      {#if !batchResult}
        <div class="modal-header">
          <h3>
            {batchType === 'submit' ? '批量提交审核' : 
             batchType === 'process' ? '批量办理' : 
             '批量复核归档'}
          </h3>
          <button class="close-btn" on:click={closeBatchModal}>×</button>
        </div>
        <div class="modal-body">
          <div class="batch-info">
            <p>将对 <strong>{selectedIds.length}</strong> 条缺陷处理单进行批量操作</p>
          </div>
          
          {#if batchType !== 'submit'}
            <div class="form-item">
              <label>
                {batchType === 'process' ? '办理结果' : '归档结果'}
              </label>
              <div class="radio-group">
                <label class="radio-item">
                  <input type="radio" bind:group={batchActionResult} value="pass" />
                  <span>
                    {batchType === 'process' ? '办理完成，提交复核归档' : '复核通过，完成归档'}
                  </span>
                </label>
                <label class="radio-item">
                  <input type="radio" bind:group={batchActionResult} value="reject" />
                  <span>
                    {batchType === 'process' ? '驳回补正' : '打回重新办理'}
                  </span>
                </label>
              </div>
            </div>
          {/if}
          
          <div class="form-item">
            <label>
              {batchType === 'submit' ? '补正说明' : 
               batchType === 'process' ? '办理说明' : 
               '归档说明'}（选填）
            </label>
            <textarea 
              bind:value={batchRemark} 
              rows="4"
              placeholder="请输入说明"
            ></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" on:click={closeBatchModal}>取消</button>
          <button 
            class="btn {batchType === 'submit' ? 'btn-success' : 
                        (batchActionResult === 'pass' ? 
                          (batchType === 'process' ? 'btn-primary' : 'btn-success') : 
                          'btn-warning')}" 
            disabled={batchLoading}
            on:click={
              batchType === 'submit' ? handleBatchSubmit :
              batchType === 'process' ? handleBatchProcess :
              handleBatchArchive
            }
          >
            {batchLoading ? '处理中...' : '确认批量操作'}
          </button>
        </div>
      {:else}
        <div class="modal-header">
          <h3>批量操作结果</h3>
          <button class="close-btn" on:click={closeBatchModal}>×</button>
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
          <button class="btn btn-primary" on:click={closeBatchModal}>确定</button>
        </div>
      {/if}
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
    margin-bottom: 20px;
  }

  .page-title {
    margin: 0;
    font-size: 20px;
    color: #1a365d;
  }

  .tabs {
    display: flex;
    gap: 4px;
    border-bottom: 2px solid #e2e8f0;
    margin-bottom: 20px;
  }

  .tab-btn {
    padding: 12px 24px;
    background: none;
    border: none;
    cursor: pointer;
    font-size: 15px;
    color: #718096;
    border-bottom: 2px solid transparent;
    margin-bottom: -2px;
    display: flex;
    align-items: center;
    gap: 8px;
    transition: all 0.2s;
  }

  .tab-btn:hover {
    color: #4a5568;
  }

  .tab-btn.active {
    color: #3182ce;
    border-bottom-color: #3182ce;
    font-weight: 500;
  }

  .tab-count {
    padding: 2px 8px;
    background: #e2e8f0;
    border-radius: 10px;
    font-size: 12px;
    color: #4a5568;
  }

  .tab-btn.active .tab-count {
    background: #bee3f8;
    color: #2b6cb0;
  }

  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
    padding: 12px 16px;
    background: #f7fafc;
    border-radius: 6px;
  }

  .select-info {
    font-size: 14px;
    color: #4a5568;
  }

  .selected-count {
    font-weight: 600;
    color: #3182ce;
  }

  .toolbar-actions {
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

  .btn-primary { background: #3182ce; color: white; }
  .btn-primary:hover { background: #2c5282; }
  .btn-success { background: #38a169; color: white; }
  .btn-success:hover { background: #2f855a; }
  .btn-secondary { background: #e2e8f0; color: #2d3748; }
  .btn-secondary:hover { background: #cbd5e0; }
  .btn-warning { background: #dd6b20; color: white; }
  .btn-warning:hover { background: #c05621; }
  .btn:disabled { opacity: 0.5; cursor: not-allowed; }

  .list-container {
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

  .table-row:hover {
    background: #f7fafc;
  }

  .defect-no {
    color: #3182ce;
    font-weight: 500;
  }

  .defect-title {
    max-width: 350px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .severity-tag, .status-tag {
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

  .version-badge {
    padding: 3px 9px;
    background: #edf2f7;
    color: #4a5568;
    border-radius: 10px;
    font-size: 12px;
    font-weight: 500;
  }

  .loading, .empty {
    text-align: center;
    padding: 60px;
    color: #718096;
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
    max-width: 480px;
    max-height: 90vh;
    display: flex;
    flex-direction: column;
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

  .batch-info {
    padding: 16px;
    background: #f7fafc;
    border-radius: 6px;
    margin-bottom: 16px;
    font-size: 14px;
    color: #4a5568;
  }

  .batch-info strong {
    color: #3182ce;
    font-size: 18px;
  }

  .form-item {
    margin-bottom: 16px;
  }

  .form-item label {
    display: block;
    margin-bottom: 8px;
    font-size: 14px;
    color: #2d3748;
    font-weight: 500;
  }

  .form-item textarea {
    width: 100%;
    padding: 10px 12px;
    border: 1px solid #e2e8f0;
    border-radius: 4px;
    font-size: 14px;
    box-sizing: border-box;
    resize: vertical;
    font-family: inherit;
  }

  .radio-group {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .radio-item {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    padding: 10px 12px;
    background: #f7fafc;
    border: 1px solid #e2e8f0;
    border-radius: 4px;
  }

  .radio-item input {
    margin: 0;
  }

  .batch-summary {
    display: flex;
    gap: 16px;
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
