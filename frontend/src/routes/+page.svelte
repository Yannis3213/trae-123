<script>
  import { onMount, onDestroy } from 'svelte';
  import { goto } from '$app/navigation';
  import { currentUser, apiGet, apiPost, apiPut } from '$lib/store.js';

  let orders = [];
  let stats = {};
  let loading = false;
  let filters = {
    status: '',
    deadline_level: '',
    priority: '',
    keyword: ''
  };
  let activeTab = 'all';
  let selectedOrders = new Set();
  let showBatchModal = false;
  let batchResult = null;
  let showCreateModal = false;
  let newOrder = {
    title: '',
    facilityName: '',
    facilityLocation: '',
    description: '',
    priority: 'normal',
    deadline: ''
  };

  $: user = $currentUser;

  async function loadOrders() {
    loading = true;
    try {
      let params = [];
      if (filters.status) params.push(`status=${filters.status}`);
      if (filters.deadline_level) params.push(`deadline_level=${filters.deadline_level}`);
      if (filters.priority) params.push(`priority=${filters.priority}`);
      if (filters.keyword) params.push(`keyword=${encodeURIComponent(filters.keyword)}`);
      if (user?.id) params.push(`currentUserId=${user.id}`);

      const url = '/orders' + (params.length > 0 ? '?' + params.join('&') : '');
      const res = await apiGet(url);
      if (res.code === 0) {
        orders = res.data;
        stats = res.stats;
        selectedOrders.clear();
      }
    } catch (e) {
      console.error(e);
    }
    loading = false;
  }

  onMount(() => {
    loadOrders();
  });

  $: if (user) {
    loadOrders();
  }

  function handleTabChange(tab) {
    activeTab = tab;
    if (tab === 'all') {
      filters.status = '';
      filters.deadline_level = '';
    } else if (tab === 'draft') {
      filters.status = 'draft';
      filters.deadline_level = '';
    } else if (tab === 'pending') {
      filters.status = 'pending_review';
      filters.deadline_level = '';
    } else if (tab === 'confirm') {
      filters.status = 'pending_confirm';
      filters.deadline_level = '';
    } else if (tab === 'archived') {
      filters.status = 'archived';
      filters.deadline_level = '';
    } else if (tab === 'overdue') {
      filters.status = '';
      filters.deadline_level = 'overdue';
    } else if (tab === 'urgent') {
      filters.status = '';
      filters.deadline_level = 'urgent';
    } else if (tab === 'normal') {
      filters.status = '';
      filters.deadline_level = 'normal';
    }
    loadOrders();
  }

  function toggleSelect(orderId) {
    if (selectedOrders.has(orderId)) {
      selectedOrders.delete(orderId);
    } else {
      selectedOrders.add(orderId);
    }
    selectedOrders = new Set(selectedOrders);
  }

  function toggleSelectAll() {
    if (selectedOrders.size === orders.length) {
      selectedOrders.clear();
    } else {
      selectedOrders = new Set(orders.map(o => o.id));
    }
    selectedOrders = new Set(selectedOrders);
  }

  function openDetail(orderId) {
    goto(`/order/${orderId}`);
  }

  async function handleBatch(action) {
    if (selectedOrders.size === 0) return;

    let versions = {};
    for (let o of orders) {
      if (selectedOrders.has(o.id)) {
        versions[o.id] = o.version;
      }
    }

    const res = await apiPost('/orders/batch-review', {
      orderIds: Array.from(selectedOrders),
      action: action,
      userId: user.id,
      versions
    });

    batchResult = res.data;
    if (res.code === 0) {
      setTimeout(() => {
        loadOrders();
      }, 500);
    }
  }

  function closeBatchModal() {
    showBatchModal = false;
    batchResult = null;
    loadOrders();
  }

  async function createOrder() {
    if (!newOrder.title || !newOrder.facilityName || !newOrder.deadline) {
      alert('请填写必填项');
      return;
    }

    const res = await apiPost('/orders', {
      ...newOrder,
      createdBy: user.id
    });

    if (res.code === 0) {
      showCreateModal = false;
      newOrder = { title: '', facilityName: '', facilityLocation: '', description: '', priority: 'normal', deadline: '' };
      loadOrders();
    } else {
      alert(res.message);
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
</script>

<div class="page">
  <div class="page-header">
    <h1>设施巡检单管理</h1>
    <div class="header-actions">
      {#if user?.role === 'ticket_clerk'}
        <button class="btn btn-primary" on:click={() => showCreateModal = true}>
          + 新建巡检单
        </button>
      {/if}
      {#if user?.role === 'site_dispatcher' && selectedOrders.size > 0}
        <button class="btn btn-warning" on:click={() => showBatchModal = true}>
          批量处理 ({selectedOrders.size})
        </button>
      {/if}
    </div>
  </div>

  <div class="stats-row">
    <div class="stat-card" class:active={activeTab === 'all'} on:click={() => handleTabChange('all')}>
      <div class="number text-primary">{stats?.total || 0}</div>
      <div class="label">全部单据</div>
    </div>
    <div class="stat-card" class:active={activeTab === 'draft'} on:click={() => handleTabChange('draft')}>
      <div class="number" style="color: #1890ff">{stats?.draft || 0}</div>
      <div class="label">草稿</div>
    </div>
    <div class="stat-card" class:active={activeTab === 'pending'} on:click={() => handleTabChange('pending')}>
      <div class="number" style="color: #fa8c16">{stats?.pending_review || 0}</div>
      <div class="label">待复核</div>
    </div>
    <div class="stat-card" class:active={activeTab === 'confirm'} on:click={() => handleTabChange('confirm')}>
      <div class="number" style="color: #722ed1">{stats?.pending_confirm || 0}</div>
      <div class="label">待确认</div>
    </div>
    <div class="stat-card" class:active={activeTab === 'archived'} on:click={() => handleTabChange('archived')}>
      <div class="number" style="color: #52c41a">{stats?.archived || 0}</div>
      <div class="label">已归档</div>
    </div>
    <div class="stat-card" class:active={activeTab === 'overdue'} on:click={() => handleTabChange('overdue')}>
      <div class="number" style="color: #ff4d4f">{stats?.overdue || 0}</div>
      <div class="label">已逾期 ⚠️</div>
    </div>
    <div class="stat-card" class:active={activeTab === 'urgent'} on:click={() => handleTabChange('urgent')}>
      <div class="number" style="color: #faad14">{stats?.urgent || 0}</div>
      <div class="label">临期</div>
    </div>
  </div>

  <div class="content-wrapper">
    <div class="main-content">
      <div class="filter-bar">
        <div class="filter-item">
          <input type="text" placeholder="搜索单号/标题/设施名..." bind:value={filters.keyword} on:input={loadOrders} style="width: 240px" />
        </div>
        <div class="filter-item">
          <select bind:value={filters.priority} on:change={loadOrders}>
            <option value="">全部优先级</option>
            <option value="high">高</option>
            <option value="normal">中</option>
            <option value="low">低</option>
          </select>
        </div>
        <div class="filter-item">
          <button class="btn btn-default btn-sm" on:click={loadOrders}>🔍 搜索</button>
        </div>
      </div>

      <div class="card table-card">
        {#if loading}
          <div class="loading">加载中...</div>
        {:else if orders.length === 0}
          <div class="empty">暂无数据</div>
        {:else}
          <table>
            <thead>
              <tr>
                <th style="width: 40px">
                  {#if user?.role === 'site_dispatcher'}
                    <input type="checkbox" checked={selectedOrders.size === orders.length && orders.length > 0} on:change={toggleSelectAll} />
                  {/if}
                </th>
                <th>单号</th>
                <th>标题</th>
                <th>设施名称</th>
                <th>状态</th>
                <th>优先级</th>
                <th>截止日期</th>
                <th>当前处理人</th>
                <th>证据摘要</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {#each orders as order}
                <tr on:dblclick={() => openDetail(order.id)}>
                  <td>
                    {#if user?.role === 'site_dispatcher' && (order.status === 'pending_review' || order.status === 'pending_confirm')}
                      <input type="checkbox" checked={selectedOrders.has(order.id)} on:click={(e) => e.stopPropagation()} on:change={() => toggleSelect(order.id)} />
                    {/if}
                  </td>
                  <td class="order-no">{order.order_no}</td>
                  <td class="order-title">{order.title}</td>
                  <td>{order.facility_name}</td>
                  <td>
                    <span class="tag {getStatusTagClass(order.status)}">{order.status_label}</span>
                  </td>
                  <td>
                    <span class="tag {getPriorityTagClass(order.priority)}">{order.priority_label}</span>
                  </td>
                  <td>
                    <span class="tag {getDeadlineTagClass(order.deadline_level)}">
                      {order.deadline_label} · {order.deadline}
                    </span>
                    {#if order.timeout_responsible}
                      <div class="timeout-indicator">🔴 已超时</div>
                    {/if}
                  </td>
                  <td>
                    {order.current_handler_name}
                    {#if order.latest_exception && order.status === 'draft'}
                      <div class="exception-badge" title="{order.latest_exception.reason}">
                        ⚠️ 需补正 · {order.latest_exception.timeout_handler_name}
                      </div>
                    {/if}
                  </td>
                  <td>
                    <div class="evidence-summary">
                      <span class="evi-item" title="设施巡检证据">
                        📋 {order.inspection_evidence_count}
                      </span>
                      <span class="evi-item" title="隐患上报证据">
                        ⚠️ {order.hazard_evidence_count}
                      </span>
                      <span class="evi-item" title="整改复查证据">
                        ✅ {order.rectification_evidence_count}
                      </span>
                    </div>
                    {#if !order.evidence_complete}
                      <div class="evidence-warning text-danger fs-12 mt-4">
                        ⚠️ {order.evidence_message}
                      </div>
                    {/if}
                  </td>
                  <td>
                    <button class="btn btn-primary btn-sm" on:click={() => openDetail(order.id)}>
                      详情
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      </div>
    </div>

    <div class="side-panel">
      <div class="card">
        <h3 class="panel-title">📊 月底到期预警</h3>
        <div class="warning-list">
          <div class="warning-item overdue">
            <div class="warning-icon">🔴</div>
            <div class="warning-info">
              <div class="warning-count">{stats?.overdue || 0}</div>
              <div class="warning-label">已逾期</div>
            </div>
          </div>
          <div class="warning-item urgent">
            <div class="warning-icon">🟡</div>
            <div class="warning-info">
              <div class="warning-count">{stats?.urgent || 0}</div>
              <div class="warning-label">临期（24小时内）</div>
            </div>
          </div>
          <div class="warning-item normal">
            <div class="warning-icon">🟢</div>
            <div class="warning-info">
              <div class="warning-count">{stats?.normal || 0}</div>
              <div class="warning-label">正常</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card mt-16">
        <h3 class="panel-title">👤 当前角色</h3>
        <div class="role-info">
          <div class="role-avatar">{user?.name?.charAt(0) || '?'}</div>
          <div class="role-detail">
            <div class="role-name">{user?.name || '未登录'}</div>
            <div class="role-tag tag tag-{user?.role}">{user?.role_label || ''}</div>
          </div>
        </div>
        <div class="role-tips text-muted fs-12 mt-12">
          {#if user?.role === 'ticket_clerk'}
            票务专员：负责创建巡检单、维护入口数据、上传证据
          {:else if user?.role === 'site_dispatcher'}
            现场调度：负责核对过程、复核巡检单、批量处理
          {:else if user?.role === 'scenic_manager'}
            景区经理：负责确认结果、查看归档、监督进度
          {/if}
        </div>
      </div>

      <div class="card mt-16">
        <h3 class="panel-title">📝 图例说明</h3>
        <div class="legend-list">
          <div class="legend-item">
            <span class="tag tag-draft">草稿</span>
            <span class="text-muted">票务专员编辑中</span>
          </div>
          <div class="legend-item">
            <span class="tag tag-pending">待复核</span>
            <span class="text-muted">现场调度处理中</span>
          </div>
          <div class="legend-item">
            <span class="tag tag-confirm">待确认</span>
            <span class="text-muted">景区经理确认中</span>
          </div>
          <div class="legend-item">
            <span class="tag tag-archived">已归档</span>
            <span class="text-muted">经理确认归档</span>
          </div>
        </div>
      </div>
    </div>
  </div>

  {#if showBatchModal}
    <div class="modal-mask" on:click={closeBatchModal}>
      <div class="modal" on:click|stopPropagation>
        <div class="modal-header">
          <span>批量处理巡检单</span>
          <button class="close-btn" on:click={closeBatchModal}>×</button>
        </div>
        <div class="modal-body">
          {#if !batchResult}
            <p>已选择 <strong>{selectedOrders.size}</strong> 条待复核巡检单</p>
            <div class="batch-actions mt-16">
              <button class="btn btn-success" on:click={() => handleBatch('pass')}>
                ✅ 批量通过归档
              </button>
              <button class="btn btn-warning" on:click={() => handleBatch('reject')}>
                ↩️ 批量退回补正
              </button>
            </div>
            <div class="alert alert-warning mt-16">
              <strong>注意：</strong>系统会自动校验每条单据的状态、证据完整性和处理权限，不符合条件的将被拦截并说明原因。
            </div>
          {:else}
            <div class="batch-result">
              <div class="result-summary">
                <div class="summary-item success">
                  <span class="number">{batchResult.success}</span>
                  <span class="label">成功</span>
                </div>
                <div class="summary-item failed">
                  <span class="number">{batchResult.failed}</span>
                  <span class="label">失败</span>
                </div>
              </div>
              <div class="result-list">
                {#each batchResult.results as result}
                  <div class="result-item" class:success={result.success} class:failed={!result.success}>
                    <div class="result-icon">{result.success ? '✅' : '❌'}</div>
                    <div class="result-info">
                      <div class="result-title">{result.orderNo || result.orderId} - {result.title}</div>
                      <div class="result-reason">{result.reason}</div>
                    </div>
                  </div>
                {/each}
              </div>
            </div>
          {/if}
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" on:click={closeBatchModal}>
            {batchResult ? '关闭' : '取消'}
          </button>
        </div>
      </div>
    </div>
  {/if}

  {#if showCreateModal}
    <div class="modal-mask" on:click={() => showCreateModal = false}>
      <div class="modal" on:click|stopPropagation>
        <div class="modal-header">
          <span>新建设施巡检单</span>
          <button class="close-btn" on:click={() => showCreateModal = false}>×</button>
        </div>
        <div class="modal-body">
          <div class="form-item">
            <label class="form-label"><span class="required">*</span>标题</label>
            <input type="text" class="w-full" bind:value={newOrder.title} placeholder="请输入巡检单标题" />
          </div>
          <div class="form-item">
            <label class="form-label"><span class="required">*</span>设施名称</label>
            <input type="text" class="w-full" bind:value={newOrder.facilityName} placeholder="请输入设施名称" />
          </div>
          <div class="form-item">
            <label class="form-label">设施位置</label>
            <input type="text" class="w-full" bind:value={newOrder.facilityLocation} placeholder="请输入设施位置" />
          </div>
          <div class="form-item">
            <label class="form-label">巡检描述</label>
            <textarea class="w-full" rows="3" bind:value={newOrder.description} placeholder="请输入巡检描述"></textarea>
          </div>
          <div class="form-row">
            <div class="form-item">
              <label class="form-label">优先级</label>
              <select bind:value={newOrder.priority}>
                <option value="low">低</option>
                <option value="normal">中</option>
                <option value="high">高</option>
              </select>
            </div>
            <div class="form-item">
              <label class="form-label"><span class="required">*</span>截止日期</label>
              <input type="date" bind:value={newOrder.deadline} />
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" on:click={() => showCreateModal = false}>取消</button>
          <button class="btn btn-primary" on:click={createOrder}>创建</button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .page {
    max-width: 1400px;
    margin: 0 auto;
  }

  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;
  }

  .page-header h1 {
    font-size: 22px;
    color: #333;
  }

  .header-actions {
    display: flex;
    gap: 12px;
  }

  .stats-row {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 16px;
    margin-bottom: 20px;
  }

  .stat-card {
    background: white;
    border-radius: 8px;
    padding: 20px;
    text-align: center;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
    cursor: pointer;
    transition: all 0.3s;
    border: 2px solid transparent;
  }

  .stat-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
  }

  .stat-card.active {
    border-color: #1890ff;
    background: #f0f8ff;
  }

  .stat-card .number {
    font-size: 28px;
    font-weight: bold;
    margin-bottom: 6px;
  }

  .stat-card .label {
    color: #666;
    font-size: 13px;
  }

  .content-wrapper {
    display: grid;
    grid-template-columns: 1fr 320px;
    gap: 20px;
  }

  .filter-bar {
    display: flex;
    gap: 12px;
    margin-bottom: 16px;
    align-items: center;
  }

  .filter-item {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .table-card {
    padding: 0;
    overflow: hidden;
  }

  .order-no {
    font-family: monospace;
    color: #1890ff;
    font-weight: 500;
  }

  .order-title {
    font-weight: 500;
    color: #333;
  }

  .evidence-summary {
    display: flex;
    gap: 12px;
    font-size: 13px;
  }

  .evi-item {
    display: flex;
    align-items: center;
    gap: 4px;
    color: #666;
  }

  .mt-4 {
    margin-top: 4px;
  }

  .evidence-warning {
    margin-top: 6px;
  }

  .timeout-indicator {
    font-size: 11px;
    color: #ff4d4f;
    margin-top: 4px;
    line-height: 1;
  }

  .exception-badge {
    font-size: 11px;
    color: #d46b08;
    background: #fff7e6;
    border: 1px solid #ffe58f;
    border-radius: 3px;
    padding: 1px 6px;
    margin-top: 4px;
    display: inline-block;
    line-height: 1.4;
    max-width: 160px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .panel-title {
    font-size: 15px;
    margin-bottom: 16px;
    color: #333;
    border-bottom: 2px solid #f0f0f0;
    padding-bottom: 10px;
  }

  .warning-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .warning-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px;
    border-radius: 6px;
  }

  .warning-item.overdue {
    background: #fff1f0;
    border: 1px solid #ffa39e;
  }

  .warning-item.urgent {
    background: #fff7e6;
    border: 1px solid #ffd591;
  }

  .warning-item.normal {
    background: #f6ffed;
    border: 1px solid #b7eb8f;
  }

  .warning-icon {
    font-size: 24px;
  }

  .warning-count {
    font-size: 20px;
    font-weight: bold;
  }

  .warning-label {
    font-size: 12px;
    color: #666;
  }

  .role-info {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .role-avatar {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: linear-gradient(135deg, #1890ff, #096dd9);
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 20px;
    font-weight: 500;
  }

  .role-name {
    font-size: 16px;
    font-weight: 500;
    margin-bottom: 4px;
  }

  .mt-12 {
    margin-top: 12px;
  }

  .mt-16 {
    margin-top: 16px;
  }

  .legend-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .legend-item {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
  }

  .loading, .empty {
    text-align: center;
    padding: 40px;
    color: #999;
  }

  .batch-actions {
    display: flex;
    gap: 12px;
    justify-content: center;
  }

  .result-summary {
    display: flex;
    gap: 24px;
    margin-bottom: 20px;
    justify-content: center;
  }

  .summary-item {
    text-align: center;
    padding: 16px 32px;
    border-radius: 8px;
  }

  .summary-item.success {
    background: #f6ffed;
    border: 1px solid #b7eb8f;
  }

  .summary-item.failed {
    background: #fff1f0;
    border: 1px solid #ffa39e;
  }

  .summary-item .number {
    font-size: 32px;
    font-weight: bold;
    display: block;
  }

  .summary-item.success .number {
    color: #52c41a;
  }

  .summary-item.failed .number {
    color: #ff4d4f;
  }

  .result-list {
    max-height: 300px;
    overflow-y: auto;
    border: 1px solid #f0f0f0;
    border-radius: 6px;
  }

  .result-item {
    display: flex;
    gap: 12px;
    padding: 12px;
    border-bottom: 1px solid #f0f0f0;
  }

  .result-item:last-child {
    border-bottom: none;
  }

  .result-icon {
    font-size: 18px;
  }

  .result-title {
    font-weight: 500;
    margin-bottom: 4px;
  }

  .result-reason {
    font-size: 12px;
    color: #666;
  }

  .result-item.failed .result-reason {
    color: #ff4d4f;
  }

  .form-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }

  .tag-ticket_clerk {
    background: #e6f7ff;
    color: #1890ff;
    border: 1px solid #91d5ff;
  }

  .tag-site_dispatcher {
    background: #fff7e6;
    color: #fa8c16;
    border: 1px solid #ffd591;
  }

  .tag-scenic_manager {
    background: #f6ffed;
    color: #52c41a;
    border: 1px solid #b7eb8f;
  }

  .tag-confirm {
    background: #f9f0ff;
    color: #722ed1;
    border: 1px solid #d3adf7;
  }
</style>
