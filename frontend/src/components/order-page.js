import { LitElement, html, css } from 'lit';
import { getStats, listMaintenanceOrders, getMaintenanceOrder } from '../utils/api.js';
import './order-detail.js';

export class OrderPage extends LitElement {
  static styles = css`
    .page-container {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .stats-row {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 16px;
    }

    .stat-card {
      background: #fff;
      border-radius: 8px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
      text-align: center;
      transition: transform 0.3s, box-shadow 0.3s;
      cursor: pointer;
    }

    .stat-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
    }

    .stat-card.active {
      border: 2px solid #1890ff;
    }

    .stat-number {
      font-size: 28px;
      font-weight: 600;
      margin-bottom: 8px;
    }

    .stat-label {
      font-size: 13px;
      color: #666;
    }

    .stat-pending .stat-number { color: #faad14; }
    .stat-progress .stat-number { color: #1890ff; }
    .stat-review .stat-number { color: #722ed1; }
    .stat-closed .stat-number { color: #52c41a; }
    .stat-returned .stat-number { color: #ff4d4f; }
    .stat-overdue .stat-number { color: #ff4d4f; }

    .main-section {
      display: flex;
      gap: 20px;
      align-items: flex-start;
    }

    .filter-panel {
      width: 280px;
      flex-shrink: 0;
      background: #fff;
      border-radius: 8px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    }

    .filter-section {
      margin-bottom: 20px;
    }

    .filter-section h4 {
      margin-bottom: 12px;
      font-size: 14px;
      color: #333;
      border-bottom: 1px solid #f0f0f0;
      padding-bottom: 8px;
    }

    .filter-option {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 0;
      cursor: pointer;
      font-size: 13px;
      color: #555;
    }

    .filter-option:hover {
      color: #1890ff;
    }

    .filter-option input {
      cursor: pointer;
    }

    .list-panel {
      flex: 1;
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
      overflow: hidden;
    }

    .list-header {
      padding: 16px 20px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .list-title {
      font-size: 16px;
      font-weight: 600;
    }

    .list-actions {
      display: flex;
      gap: 10px;
    }

    .search-box {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .search-box input {
      width: 240px;
    }

    .pagination {
      padding: 16px 20px;
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 10px;
      border-top: 1px solid #f0f0f0;
    }

    .page-btn {
      padding: 6px 12px;
      font-size: 13px;
      background: #fff;
      color: #333;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      cursor: pointer;
    }

    .page-btn:hover:not(:disabled) {
      border-color: #1890ff;
      color: #1890ff;
    }

    .page-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .page-info {
      font-size: 13px;
      color: #666;
    }

    .detail-container {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      width: 700px;
      max-width: 90vw;
      background: #fff;
      box-shadow: -4px 0 16px rgba(0, 0, 0, 0.1);
      z-index: 100;
      transform: translateX(100%);
      transition: transform 0.3s ease;
      display: flex;
      flex-direction: column;
    }

    .detail-container.open {
      transform: translateX(0);
    }

    .detail-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.3);
      z-index: 99;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.3s;
    }

    .detail-overlay.open {
      opacity: 1;
      pointer-events: auto;
    }

    .batch-actions {
      padding: 12px 20px;
      background: #e6f7ff;
      border-bottom: 1px solid #91d5ff;
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .batch-actions .count {
      font-size: 13px;
      color: #1890ff;
    }
  `;

  static properties = {
    stats: { type: Object },
    orders: { type: Array },
    total: { type: Number },
    page: { type: Number },
    pageSize: { type: Number },
    filters: { type: Object },
    selectedOrder: { type: Object },
    selectedOrders: { type: Set },
    currentUser: { type: Object },
    loading: { type: Boolean },
  };

  constructor() {
    super();
    this.stats = {};
    this.orders = [];
    this.total = 0;
    this.page = 1;
    this.pageSize = 10;
    this.filters = {
      status: '',
      phase: '',
      priority: '',
      keyword: '',
      is_overdue: '',
    };
    this.selectedOrder = null;
    this.selectedOrders = new Set();
    this.loading = false;
  }

  firstUpdated() {
    this._loadStats();
    this._loadOrders();
  }

  updated(changedProperties) {
    if (changedProperties.has('currentUser')) {
      this._loadStats();
      this._loadOrders();
    }
  }

  async _loadStats() {
    try {
      const result = await getStats();
      this.stats = result;
    } catch (err) {
      console.error('Failed to load stats:', err);
    }
  }

  async _loadOrders() {
    this.loading = true;
    try {
      const params = {
        ...this.filters,
        page: this.page,
        page_size: this.pageSize,
      };
      const result = await listMaintenanceOrders(params);
      this.orders = result.orders || [];
      this.total = result.total || 0;
    } catch (err) {
      console.error('Failed to load orders:', err);
      alert('加载失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  refresh() {
    this._loadStats();
    this._loadOrders();
  }

  _filterByStatus(status) {
    this.filters = { ...this.filters, status };
    this.page = 1;
    this._loadOrders();
    this.requestUpdate();
  }

  _handleFilterChange(e, key) {
    this.filters = { ...this.filters, [key]: e.target.value };
    this.page = 1;
    this._loadOrders();
  }

  _handleSearch(e) {
    this.filters = { ...this.filters, keyword: e.target.value };
    this.page = 1;
    clearTimeout(this._searchTimeout);
    this._searchTimeout = setTimeout(() => {
      this._loadOrders();
    }, 300);
  }

  _handlePageChange(delta) {
    this.page += delta;
    this._loadOrders();
  }

  _viewOrder(order) {
    this.selectedOrder = order;
    this.requestUpdate();
  }

  _closeDetail() {
    this.selectedOrder = null;
    this.requestUpdate();
  }

  _handleOrderUpdated() {
    this._loadStats();
    this._loadOrders();
    if (this.selectedOrder) {
      const id = this.selectedOrder.id;
      setTimeout(async () => {
        try {
          const { getMaintenanceOrder } = await import('../utils/api.js');
          const result = await getMaintenanceOrder(id);
          this.selectedOrder = result.order;
        } catch (err) {
          console.error('Failed to refresh order:', err);
        }
      }, 100);
    }
    this.dispatchEvent(new CustomEvent('order-updated'));
  }

  _toggleSelectOrder(e, orderId) {
    e.stopPropagation();
    const newSelected = new Set(this.selectedOrders);
    if (newSelected.has(orderId)) {
      newSelected.delete(orderId);
    } else {
      newSelected.add(orderId);
    }
    this.selectedOrders = newSelected;
    this.requestUpdate();
  }

  _toggleSelectAll() {
    if (this.selectedOrders.size === this.orders.length) {
      this.selectedOrders = new Set();
    } else {
      this.selectedOrders = new Set(this.orders.map(o => o.id));
    }
    this.requestUpdate();
  }

  _clearSelection() {
    this.selectedOrders = new Set();
    this.requestUpdate();
  }

  _getStatusLabel(status) {
    const labels = {
      pending_assignment: '待派发',
      in_progress: '处理中',
      under_review: '复核中',
      closed: '已关闭',
      returned: '已退回',
    };
    return labels[status] || status;
  }

  _getStatusClass(status) {
    const classes = {
      pending_assignment: 'tag-warning',
      in_progress: 'tag-processing',
      under_review: 'tag-default',
      closed: 'tag-success',
      returned: 'tag-error',
    };
    return classes[status] || '';
  }

  _getPhaseLabel(phase) {
    const labels = {
      instrument_maintenance: '仪器维护',
      calibration_verify: '校准确认',
      decommission_release: '停用解除',
    };
    return labels[phase] || phase;
  }

  _formatDate(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('zh-CN');
  }

  render() {
    return html`
      <div class="page-container">
        <div class="stats-row">
          <div class="stat-card stat-pending ${this.filters.status === 'pending_assignment' ? 'active' : ''}"
               @click=${() => this._filterByStatus(this.filters.status === 'pending_assignment' ? '' : 'pending_assignment')}>
            <div class="stat-number">${this.stats.pending || 0}</div>
            <div class="stat-label">待派发</div>
          </div>
          <div class="stat-card stat-progress ${this.filters.status === 'in_progress' ? 'active' : ''}"
               @click=${() => this._filterByStatus(this.filters.status === 'in_progress' ? '' : 'in_progress')}>
            <div class="stat-number">${this.stats.in_progress || 0}</div>
            <div class="stat-label">处理中</div>
          </div>
          <div class="stat-card stat-review ${this.filters.status === 'under_review' ? 'active' : ''}"
               @click=${() => this._filterByStatus(this.filters.status === 'under_review' ? '' : 'under_review')}>
            <div class="stat-number">${this.stats.under_review || 0}</div>
            <div class="stat-label">复核中</div>
          </div>
          <div class="stat-card stat-returned ${this.filters.status === 'returned' ? 'active' : ''}"
               @click=${() => this._filterByStatus(this.filters.status === 'returned' ? '' : 'returned')}>
            <div class="stat-number">${this.stats.returned || 0}</div>
            <div class="stat-label">已退回</div>
          </div>
          <div class="stat-card stat-closed ${this.filters.status === 'closed' ? 'active' : ''}"
               @click=${() => this._filterByStatus(this.filters.status === 'closed' ? '' : 'closed')}>
            <div class="stat-number">${this.stats.closed || 0}</div>
            <div class="stat-label">已关闭</div>
          </div>
          <div class="stat-card stat-overdue ${this.filters.is_overdue === 'true' ? 'active' : ''}"
               @click=${() => {
                 this.filters = { ...this.filters, is_overdue: this.filters.is_overdue === 'true' ? '' : 'true' };
                 this.page = 1;
                 this._loadOrders();
                 this.requestUpdate();
               }}>
            <div class="stat-number">${this.stats.overdue || 0}</div>
            <div class="stat-label">逾期</div>
          </div>
        </div>

        <div class="main-section">
          <div class="filter-panel">
            <div class="filter-section">
              <h4>状态筛选</h4>
              ${['', 'pending_assignment', 'in_progress', 'under_review', 'returned', 'closed'].map(status => html`
                <div class="filter-option">
                  <input type="radio" name="status" 
                         ?checked=${this.filters.status === status}
                         @change=${(e) => this._handleFilterChange(e, 'status')}
                         value=${status}>
                  <span>${status === '' ? '全部' : this._getStatusLabel(status)}</span>
                </div>
              `)}
            </div>

            <div class="filter-section">
              <h4>阶段筛选</h4>
              ${['', 'instrument_maintenance', 'calibration_verify', 'decommission_release'].map(phase => html`
                <div class="filter-option">
                  <input type="radio" name="phase" 
                         ?checked=${this.filters.phase === phase}
                         @change=${(e) => this._handleFilterChange(e, 'phase')}
                         value=${phase}>
                  <span>${phase === '' ? '全部' : this._getPhaseLabel(phase)}</span>
                </div>
              `)}
            </div>

            <div class="filter-section">
              <h4>优先级</h4>
              ${['', 'high', 'normal', 'low'].map(priority => html`
                <div class="filter-option">
                  <input type="radio" name="priority" 
                         ?checked=${this.filters.priority === priority}
                         @change=${(e) => this._handleFilterChange(e, 'priority')}
                         value=${priority}>
                  <span>${priority === '' ? '全部' : priority === 'high' ? '高' : priority === 'normal' ? '中' : '低'}</span>
                </div>
              `)}
            </div>

            <div class="filter-section">
              <h4>来源</h4>
              ${['', 'manual', 'import', 'offline_ledger'].map(source => html`
                <div class="filter-option">
                  <input type="radio" name="source" 
                         ?checked=${this.filters.source === source}
                         @change=${(e) => this._handleFilterChange(e, 'source')}
                         value=${source}>
                  <span>${source === '' ? '全部' : source === 'manual' ? '手动创建' : source === 'import' ? '批量导入' : '离线台账'}</span>
                </div>
              `)}
            </div>
          </div>

          <div class="list-panel">
            <div class="list-header">
              <div class="list-title">维护单列表</div>
              <div class="list-actions">
                <div class="search-box">
                  <input type="text" placeholder="搜索单号、标题..." 
                         .value=${this.filters.keyword}
                         @input=${this._handleSearch}>
                </div>
              </div>
            </div>

            ${this.selectedOrders.size > 0 ? html`
              <div class="batch-actions">
                <span class="count">已选择 ${this.selectedOrders.size} 项</span>
                <button class="secondary" @click=${this._clearSelection}>清除选择</button>
              </div>
            ` : ''}

            <table>
              <thead>
                <tr>
                  <th style="width: 40px;">
                    <input type="checkbox" 
                           ?checked=${this.selectedOrders.size === this.orders.length && this.orders.length > 0}
                           @change=${this._toggleSelectAll}>
                  </th>
                  <th>维护单号</th>
                  <th>标题</th>
                  <th>仪器</th>
                  <th>状态</th>
                  <th>当前阶段</th>
                  <th>优先级</th>
                  <th>处理人</th>
                  <th>到期日期</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                ${this.loading ? html`
                  <tr><td colspan="10" style="text-align: center; padding: 40px; color: #999;">加载中...</td></tr>
                ` : this.orders.length === 0 ? html`
                  <tr><td colspan="10" style="text-align: center; padding: 40px; color: #999;">暂无数据</td></tr>
                ` : this.orders.map(order => html`
                  <tr @click=${() => this._viewOrder(order)} style="cursor: pointer;">
                    <td @click=${(e) => this._toggleSelectOrder(e, order.id)}>
                      <input type="checkbox" 
                             ?checked=${this.selectedOrders.has(order.id)}
                             @change=${(e) => this._toggleSelectOrder(e, order.id)}>
                    </td>
                    <td><span class="text-primary">${order.order_no}</span></td>
                    <td>${order.title}</td>
                    <td>${order.instrument?.name || '-'}</td>
                    <td>
                      <span class="tag ${this._getStatusClass(order.status)}">
                        ${this._getStatusLabel(order.status)}
                      </span>
                    </td>
                    <td>${this._getPhaseLabel(order.current_phase)}</td>
                    <td>
                      ${order.priority === 'high' ? html`<span class="tag tag-error">高</span>` : 
                        order.priority === 'low' ? html`<span class="tag tag-default">低</span>` : 
                        html`<span class="tag">中</span>`}
                    </td>
                    <td>${order.assignee?.name || '-'}</td>
                    <td class="${order.due_date && new Date(order.due_date) < new Date() && order.status !== 'closed' ? 'text-error' : ''}">
                      ${this._formatDate(order.due_date)}
                    </td>
                    <td>
                      <button class="secondary" style="padding: 4px 12px; font-size: 12px;">
                        详情
                      </button>
                    </td>
                  </tr>
                `)}
              </tbody>
            </table>

            <div class="pagination">
              <span class="page-info">共 ${this.total} 条</span>
              <button class="page-btn" ?disabled=${this.page === 1} @click=${() => this._handlePageChange(-1)}>
                上一页
              </button>
              <span class="page-info">第 ${this.page} 页</span>
              <button class="page-btn" ?disabled=${this.page * this.pageSize >= this.total} 
                      @click=${() => this._handlePageChange(1)}>
                下一页
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="detail-overlay ${this.selectedOrder ? 'open' : ''}" @click=${this._closeDetail}></div>
      <div class="detail-container ${this.selectedOrder ? 'open' : ''}">
        ${this.selectedOrder ? html`
          <order-detail .order=${this.selectedOrder} 
                        .currentUser=${this.currentUser}
                        @close=${this._closeDetail}
                        @updated=${this._handleOrderUpdated}></order-detail>
        ` : ''}
      </div>
    `;
  }
}

customElements.define('order-page', OrderPage);
