import { LitElement, html, css } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { api } from '../api';
import type { UserInfo, OrderListItem, StatisticsSummary, ProcessOrderRequest, SelectedOrderItem } from '../types';

@customElement('order-list')
export class OrderList extends LitElement {
  @property({ type: Object }) user!: UserInfo;
  @property({ type: Number }) refreshTrigger = 0;

  @state() loading = false;
  @state() orders: OrderListItem[] = [];
  @state() total = 0;
  @state() page = 1;
  @state() pageSize = 20;
  @state() stats: StatisticsSummary | null = null;
  @state() selectedIds = new Set<number>();
  @state() selectAll = false;

  @state() filterStatus = '';
  @state() filterPriority = '';
  @state() filterWorkType = '';
  @state() filterOverdue = '';
  @state() searchKeyword = '';

  static styles = css`
    :host { display: block; }
  `;

  async firstUpdated() {
    await this.loadData();
  }

  async updated(changedProps: Map<string, any>) {
    if (changedProps.has('refreshTrigger')) {
      await this.loadData();
    }
  }

  async loadData() {
    this.loading = true;
    try {
      const [listRes, statsRes] = await Promise.all([
        api.listOrders({
          page: this.page,
          page_size: this.pageSize,
          status: this.filterStatus || undefined,
          priority: this.filterPriority || undefined,
          work_type: this.filterWorkType || undefined,
          overdue_status: this.filterOverdue || undefined,
          keyword: this.searchKeyword || undefined,
        }),
        api.getStatistics(),
      ]);
      this.orders = listRes.items;
      this.total = listRes.total;
      this.stats = statsRes;
    } catch (err: any) {
      console.error('加载数据失败:', err);
    } finally {
      this.loading = false;
    }
  }

  getStatusText(status: string) {
    const map: Record<string, string> = {
      pending_dispatch: '待派发',
      processing: '处理中',
      closed: '已关闭',
      returned: '已退回',
    };
    return map[status] || status;
  }

  getPriorityText(priority: string) {
    const map: Record<string, string> = {
      high: '高',
      medium: '中',
      low: '低',
    };
    return map[priority] || priority;
  }

  getHandlerName(username?: string) {
    const map: Record<string, string> = {
      planner: '张三（生产计划员）',
      foreman: '李四（车间主任）',
      manager: '王五（厂务经理）',
    };
    return username ? (map[username] || username) : '-';
  }

  getWorkTypeText(type: string) {
    const map: Record<string, string> = {
      inspection: '设备点检',
      repair: '故障报修',
      acceptance: '维修验收',
    };
    return map[type] || type;
  }

  getOverdueText(status: string) {
    const map: Record<string, string> = {
      normal: '正常',
      urgent: '临期',
      overdue: '逾期',
    };
    return map[status] || status;
  }

  formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  formatDeadline(dateStr: string, overdueStatus: string, overdueDays: number) {
    const date = new Date(dateStr).toLocaleDateString('zh-CN');
    if (overdueStatus === 'overdue') {
      return `${date} (逾期${overdueDays}天)`;
    } else if (overdueStatus === 'urgent') {
      return `${date} (剩余${overdueDays}天)`;
    }
    return date;
  }

  handleSelectAll(e: any) {
    if (e.target.checked) {
      this.selectedIds = new Set(this.orders.map(o => o.base.id));
      this.selectAll = true;
    } else {
      this.selectedIds = new Set();
      this.selectAll = false;
    }
  }

  handleSelectOne(id: number, e: any) {
    const newSelected = new Set(this.selectedIds);
    if (e.target.checked) {
      newSelected.add(id);
    } else {
      newSelected.delete(id);
    }
    this.selectedIds = newSelected;
    this.selectAll = this.orders.length > 0 && newSelected.size === this.orders.length;
  }

  handleViewDetail(id: number) {
    this.dispatchEvent(new CustomEvent('view-detail', {
      detail: id,
      bubbles: true,
      composed: true,
    }));
  }

  handleBatch() {
    if (this.selectedIds.size === 0) {
      alert('请至少选择一条单据');
      return;
    }
    const selectedOrders: SelectedOrderItem[] = this.orders
      .filter(o => this.selectedIds.has(o.base.id))
      .map(o => ({
        id: o.base.id,
        order_no: o.base.order_no,
        title: o.base.title,
        status: o.base.status,
        current_version: o.base.current_version,
        current_handler: o.base.current_handler,
        overdue_status: o.overdue_status,
      }));
    this.dispatchEvent(new CustomEvent('batch-action', {
      detail: selectedOrders,
      bubbles: true,
      composed: true,
    }));
  }

  handleCreate() {
    if (this.user.role !== 'planner') {
      alert('只有生产计划员可以创建设备点检单');
      return;
    }
    this.dispatchEvent(new CustomEvent('create-action', {
      bubbles: true,
      composed: true,
    }));
  }

  async handleSearch() {
    this.page = 1;
    await this.loadData();
  }

  async handleReset() {
    this.filterStatus = '';
    this.filterPriority = '';
    this.filterWorkType = '';
    this.filterOverdue = '';
    this.searchKeyword = '';
    this.page = 1;
    await this.loadData();
  }

  async changePage(newPage: number) {
    this.page = newPage;
    await this.loadData();
  }

  canProcess(order: OrderListItem): boolean {
    if (order.base.status === 'closed') return false;
    const { role, username } = this.user;
    const handler = order.base.current_handler;
    
    if (role === 'planner') {
      return (order.base.status === 'pending_dispatch' || order.base.status === 'returned') && handler === username;
    }
    if (role === 'foreman') {
      return order.base.status === 'processing' && handler === username;
    }
    if (role === 'manager') {
      return order.base.status === 'processing' && handler === username;
    }
    return false;
  }

  renderStats() {
    if (!this.stats) return '';
    return html`
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-value" style="color: #d97706;">${this.stats.pending_dispatch}</div>
          <div class="stat-label">待派发</div>
        </div>
        <div class="stat-card">
          <div class="stat-value" style="color: #2563eb;">${this.stats.processing}</div>
          <div class="stat-label">处理中</div>
        </div>
        <div class="stat-card">
          <div class="stat-value" style="color: #16a34a;">${this.stats.closed}</div>
          <div class="stat-label">已关闭</div>
        </div>
        <div class="stat-card">
          <div class="stat-value" style="color: #dc2626;">${this.stats.overdue}</div>
          <div class="stat-label">逾期</div>
        </div>
        <div class="stat-card">
          <div class="stat-value" style="color: #d97706;">${this.stats.urgent}</div>
          <div class="stat-label">临期</div>
        </div>
        <div class="stat-card">
          <div class="stat-value" style="color: #6b7280;">${this.stats.total}</div>
          <div class="stat-label">总计</div>
        </div>
      </div>
    `;
  }

  renderFilterBar() {
    return html`
      <div class="filter-bar">
        <div class="filter-item">
          <label class="form-label">状态</label>
          <select
            class="form-select"
            .value=${this.filterStatus}
            @change=${(e: any) => (this.filterStatus = e.target.value)}
          >
            <option value="">全部</option>
            <option value="pending_dispatch">待派发</option>
            <option value="processing">处理中</option>
            <option value="closed">已关闭</option>
            <option value="returned">已退回</option>
          </select>
        </div>
        <div class="filter-item">
          <label class="form-label">优先级</label>
          <select
            class="form-select"
            .value=${this.filterPriority}
            @change=${(e: any) => (this.filterPriority = e.target.value)}
          >
            <option value="">全部</option>
            <option value="high">高</option>
            <option value="medium">中</option>
            <option value="low">低</option>
          </select>
        </div>
        <div class="filter-item">
          <label class="form-label">类型</label>
          <select
            class="form-select"
            .value=${this.filterWorkType}
            @change=${(e: any) => (this.filterWorkType = e.target.value)}
          >
            <option value="">全部</option>
            <option value="inspection">设备点检</option>
            <option value="repair">故障报修</option>
            <option value="acceptance">维修验收</option>
          </select>
        </div>
        <div class="filter-item">
          <label class="form-label">到期状态</label>
          <select
            class="form-select"
            .value=${this.filterOverdue}
            @change=${(e: any) => (this.filterOverdue = e.target.value)}
          >
            <option value="">全部</option>
            <option value="normal">正常</option>
            <option value="urgent">临期</option>
            <option value="overdue">逾期</option>
          </select>
        </div>
        <div class="filter-item">
          <label class="form-label">关键词</label>
          <input
            type="text"
            class="form-input"
            placeholder="单号/标题/设备名"
            .value=${this.searchKeyword}
            @input=${(e: any) => (this.searchKeyword = e.target.value)}
            @keydown=${(e: KeyboardEvent) => e.key === 'Enter' && this.handleSearch()}
          />
        </div>
        <div class="filter-actions">
          <button class="btn btn-primary" @click=${this.handleSearch}>查询</button>
          <button class="btn btn-secondary" @click=${this.handleReset}>重置</button>
        </div>
      </div>
    `;
  }

  renderTable() {
    if (this.loading) {
      return html`<div class="card" style="padding: 40px; text-align: center;">加载中...</div>`;
    }

    if (this.orders.length === 0) {
      return html`
        <div class="card">
          <div class="empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <div>暂无设备点检单数据</div>
          </div>
        </div>
      `;
    }

    return html`
      <div class="card">
        <table class="table">
          <thead>
            <tr>
              <th class="checkbox-cell">
                <input
                  type="checkbox"
                  ?checked=${this.selectAll}
                  @change=${this.handleSelectAll}
                />
              </th>
              <th>单号</th>
              <th>标题</th>
              <th>设备</th>
              <th>类型</th>
              <th>优先级</th>
              <th>状态</th>
              <th>责任人</th>
              <th>当前处理人</th>
              <th>截止时间</th>
              <th>到期状态</th>
              <th>异常标签</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${this.orders.map((order) => html`
              <tr class=${this.canProcess(order) ? 'cursor-pointer' : ''}>
                <td class="checkbox-cell" @click=${(e: Event) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    ?checked=${this.selectedIds.has(order.base.id)}
                    ?disabled=${order.base.status === 'closed' || order.overdue_status === 'overdue'}
                    @change=${(e: any) => this.handleSelectOne(order.base.id, e)}
                  />
                </td>
                <td class="font-medium">${order.base.order_no}</td>
                <td>
                  <div class="truncate" style="max-width: 200px;" title=${order.base.title}>
                    ${order.base.title}
                  </div>
                </td>
                <td>${order.base.equipment_name}</td>
                <td>
                  <span class="work-type-badge work-type-${order.base.work_type}">
                    ${this.getWorkTypeText(order.base.work_type)}
                  </span>
                </td>
                <td>
                  <span class="badge badge-priority-${order.base.priority}">
                    ${this.getPriorityText(order.base.priority)}
                  </span>
                </td>
                <td>
                  <span class="badge status-${order.base.status}">
                    ${this.getStatusText(order.base.status)}
                  </span>
                </td>
                <td>${order.base.responsible_person}</td>
                <td>${this.getHandlerName(order.base.current_handler)}</td>
                <td>${this.formatDeadline(order.base.deadline, order.overdue_status, order.overdue_days)}</td>
                <td>
                  <span class="badge overdue-${order.overdue_status}">
                    ${this.getOverdueText(order.overdue_status)}
                  </span>
                </td>
                <td>
                  ${order.abnormal_tag_list.map(tag => html`
                    <span class="abnormal-tag">${tag}</span>
                  `)}
                </td>
                <td>
                  <div class="flex gap-2">
                    <button
                      class="btn btn-sm btn-primary"
                      @click=${() => this.handleViewDetail(order.base.id)}
                    >
                      详情
                    </button>
                  </div>
                </td>
              </tr>
            `)}
          </tbody>
        </table>
      </div>
    `;
  }

  renderPagination() {
    const totalPages = Math.ceil(this.total / this.pageSize);
    if (totalPages <= 1) return '';

    const pages: number[] = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= this.page - 2 && i <= this.page + 2)) {
        pages.push(i);
      } else if (pages[pages.length - 1] !== -1) {
        pages.push(-1);
      }
    }

    return html`
      <div class="pagination">
        <button
          class="page-btn"
          ?disabled=${this.page === 1}
          @click=${() => this.changePage(this.page - 1)}
        >
          上一页
        </button>
        ${pages.map(p => p === -1
          ? html`<span style="padding: 0 4px;">...</span>`
          : html`
              <button
                class=${'page-btn' + (p === this.page ? ' active' : '')}
                @click=${() => this.changePage(p)}
              >
                ${p}
              </button>
            `
        )}
        <button
          class="page-btn"
          ?disabled=${this.page === totalPages}
          @click=${() => this.changePage(this.page + 1)}
        >
          下一页
        </button>
        <span class="text-muted" style="margin-left: 16px;">
          共 ${this.total} 条，第 ${this.page}/${totalPages} 页
        </span>
      </div>
    `;
  }

  render() {
    return html`
      ${this.renderStats()}

      <div class="toolbar">
        <h2 style="font-size: 18px; font-weight: 600;">设备点检单列表</h2>
        <div class="toolbar-actions">
          <button
            class="btn btn-success"
            ?disabled=${this.selectedIds.size === 0}
            @click=${this.handleBatch}
          >
            批量处理 (${this.selectedIds.size})
          </button>
          <button
            class="btn btn-primary"
            ?disabled=${this.user.role !== 'planner'}
            @click=${this.handleCreate}
          >
            + 新建点检单
          </button>
        </div>
      </div>

      ${this.renderFilterBar()}
      ${this.renderTable()}
      ${this.renderPagination()}
    `;
  }
}
