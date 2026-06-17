import { LitElement, html, css } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { api, formatDate } from '../utils/api';
import type { SpecialServiceOrder, Statistics, User, BatchResult, ActionPhase, BatchOperationRecord } from '../utils/types';
import {
  STATUS_LABELS, SERVICE_TYPE_LABELS, PRIORITY_LABELS,
  ACTION_PHASE_LABELS, ROLE_LABELS, canDoOrderAction, getAllowedActionsForRole
} from '../utils/types';

@customElement('order-list-page')
export class OrderListPage extends LitElement {
  @property({ type: Object }) currentUser!: User;

  @state() orders: SpecialServiceOrder[] = [];
  @state() statistics: Statistics = { total: 0, pending: 0, failed: 0, completed: 0 };
  @state() loading: boolean = false;
  @state() selectedIds: Set<string> = new Set();
  @state() batchResult: BatchResult | null = null;
  @state() showBatchResult: boolean = false;

  @state() activeTab: 'orders' | 'batch' = 'orders';
  @state() batchRecords: BatchOperationRecord[] = [];
  @state() batchLoading: boolean = false;
  @state() selectedBatchId: string | null = null;
  @state() selectedBatchDetail: BatchOperationRecord | null = null;
  @state() showBatchDetail: boolean = false;

  @state() filterStatus: string = '';
  @state() filterServiceType: string = '';
  @state() filterPriority: string = '';
  @state() filterKeyword: string = '';
  @state() currentPage: number = 1;
  @state() totalPages: number = 1;
  @state() totalCount: number = 0;
  pageSize = 10;

  static styles = css`
    :host { display: block; }
    .checkbox-cell { width: 40px; }
    .action-cell { width: 140px; }
    .batch-bar {
      background: #eff6ff;
      padding: 12px 20px;
      border-radius: 8px;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .batch-result-detail {
      padding: 8px 12px;
      margin-top: 6px;
      background: #f9fafb;
      border-radius: 4px;
      font-size: 12px;
      line-height: 1.7;
    }
    .batch-result-detail .label {
      color: #6b7280;
      display: inline-block;
      width: 72px;
    }
    .diff-tags {
      display: inline-flex;
      gap: 4px;
      flex-wrap: wrap;
    }
    .diff-tag {
      background: #fef3c7;
      color: #92400e;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 11px;
    }
    .btn-xs {
      padding: 2px 6px;
      font-size: 11px;
      line-height: 1.4;
    }
    .page-tabs {
      display: flex;
      gap: 8px;
      margin-bottom: 20px;
      border-bottom: 1px solid #e5e7eb;
    }
    .page-tab {
      padding: 10px 18px;
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      cursor: pointer;
      font-size: 14px;
      color: #6b7280;
      margin-bottom: -1px;
    }
    .page-tab.active {
      color: #2563eb;
      border-bottom-color: #2563eb;
      font-weight: 600;
    }
    .batch-history-card {
      background: #fff;
      border-radius: 8px;
      padding: 16px 20px;
      margin-bottom: 12px;
      border: 1px solid #e5e7eb;
      cursor: pointer;
      transition: all 0.15s;
    }
    .batch-history-card:hover {
      border-color: #2563eb;
      box-shadow: 0 2px 8px rgba(37, 99, 235, 0.08);
    }
    .phase-tag-correction { background: #fef3c7; color: #92400e; }
    .phase-tag-processing { background: #dbeafe; color: #1e40af; }
    .phase-tag-review { background: #d1fae5; color: #065f46; }
    .phase-tag-reject { background: #fee2e2; color: #991b1b; }
    .phase-tag {
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 500;
    }
  `;

  async firstUpdated() {
    await Promise.all([
      this.loadStatistics(),
      this.loadOrders(),
      this.loadBatchHistory(),
    ]);
  }

  async loadBatchHistory() {
    try {
      this.batchLoading = true;
      const result = await api.getBatchOperations({ page: 1, page_size: 50 });
      this.batchRecords = result.list;
    } catch (e) {
      console.error('Failed to load batch history', e);
    } finally {
      this.batchLoading = false;
    }
  }

  async loadStatistics() {
    try {
      this.statistics = await api.getStatistics();
    } catch (e) {
      console.error('Failed to load statistics', e);
    }
  }

  async loadOrders() {
    try {
      this.loading = true;
      const params: Record<string, any> = {
        page: this.currentPage,
        page_size: this.pageSize,
      };
      if (this.filterStatus) params.status = this.filterStatus;
      if (this.filterServiceType) params.service_type = this.filterServiceType;
      if (this.filterPriority) params.priority = this.filterPriority;
      if (this.filterKeyword) params.keyword = this.filterKeyword;

      const result = await api.getOrders(params);
      this.orders = result.list;
      this.totalCount = result.total;
      this.totalPages = Math.ceil(result.total / this.pageSize);
    } catch (e) {
      console.error('Failed to load orders', e);
    } finally {
      this.loading = false;
    }
  }

  handleFilterChange(key: string, value: string) {
    if (key === 'status') this.filterStatus = value;
    if (key === 'serviceType') this.filterServiceType = value;
    if (key === 'priority') this.filterPriority = value;
    if (key === 'keyword') this.filterKeyword = value;
    this.currentPage = 1;
    this.selectedIds.clear();
    this.loadOrders();
  }

  handlePageChange(page: number) {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
    this.loadOrders();
  }

  toggleSelect(id: string) {
    const newSet = new Set(this.selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    this.selectedIds = newSet;
  }

  toggleSelectAll() {
    if (this.selectedIds.size === this.orders.length) {
      this.selectedIds = new Set();
    } else {
      this.selectedIds = new Set(this.orders.map(o => o.id));
    }
  }

  handleViewDetail(orderId: string) {
    this.dispatchEvent(new CustomEvent('view-detail', {
      detail: { orderId },
      bubbles: true,
      composed: true,
    }));
  }

  canDoAction(action: ActionPhase): boolean {
    const role = this.currentUser?.role;
    if (!role) return false;
    const selectedOrders = this.orders.filter(o => this.selectedIds.has(o.id));
    if (selectedOrders.length === 0) {
      return getAllowedActionsForRole(role).includes(action);
    }
    return selectedOrders.some(o =>
      canDoOrderAction(role, o.status, o.current_handler_role, action)
    );
  }

  canDoItemAction(order: SpecialServiceOrder, action: ActionPhase): boolean {
    return canDoOrderAction(this.currentUser?.role, order.status, order.current_handler_role, action);
  }

  async handleBatchAction(actionType: string) {
    if (this.selectedIds.size === 0) return;

    try {
      const result = await api.batchExecuteAction(
        Array.from(this.selectedIds),
        actionType,
        {
          remark: `批量${ACTION_PHASE_LABELS[actionType as keyof typeof ACTION_PHASE_LABELS] || ''}`
        }
      );
      this.batchResult = result;
      this.showBatchResult = true;
      this.selectedIds.clear();
      await Promise.all([
        this.loadStatistics(),
        this.loadOrders(),
        this.loadBatchHistory(),
      ]);
    } catch (e) {
      console.error('Batch action failed', e);
      alert((e as Error).message || '批量操作失败');
    }
  }

  closeBatchResult() {
    this.showBatchResult = false;
    this.batchResult = null;
  }

  async handleSingleAction(order: SpecialServiceOrder, action: ActionPhase) {
    if (!confirm(`确定对单据 ${order.order_no} 执行【${ACTION_PHASE_LABELS[action]}】？`)) return;
    try {
      const data: any = { remark: `执行${ACTION_PHASE_LABELS[action]}` };
      if (action === 'reject') {
        const reason = prompt('请输入退回原因（必填）：');
        if (!reason) return alert('退回原因为必填');
        data.reject_reason = reason;
      }
      if (action === 'review' || action === 'processing') {
        const result = prompt('请输入办理/复核结果（可选）：');
        if (result) data.result = result;
      }
      await api.executeAction(order.id, {
        action_type: action,
        ...data
      });
      alert('操作成功');
      this.selectedIds.clear();
      await Promise.all([this.loadStatistics(), this.loadOrders()]);
    } catch (e) {
      console.error('Action failed', e);
      alert((e as Error).message || '操作失败');
    }
  }

  getStatusClass(status: string) {
    const map: Record<string, string> = {
      pending_verification: 'tag-pending',
      verification_failed: 'tag-failed',
      verification_completed: 'tag-completed',
    };
    return map[status] || '';
  }

  getPriorityClass(priority: string) {
    const map: Record<string, string> = {
      high: 'tag-high',
      medium: 'tag-medium',
      low: 'tag-low',
    };
    return map[priority] || '';
  }

  getItemStatusClass(status: string) {
    return status === 'success' ? 'tag-completed' : 'tag-failed';
  }

  getItemStatusLabel(status: string) {
    return status === 'success' ? '成功' : '失败';
  }

  renderStats() {
    return html`
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-value">${this.statistics.total}</div>
          <div class="stat-label">全部单据</div>
        </div>
        <div class="stat-card stat-pending">
          <div class="stat-value">${this.statistics.pending}</div>
          <div class="stat-label">待核验</div>
        </div>
        <div class="stat-card stat-failed">
          <div class="stat-value">${this.statistics.failed}</div>
          <div class="stat-label">核验失败</div>
        </div>
        <div class="stat-card stat-completed">
          <div class="stat-value">${this.statistics.completed}</div>
          <div class="stat-label">核验完成</div>
        </div>
      </div>
    `;
  }

  renderFilters() {
    return html`
      <div class="filter-bar">
        <select
          .value=${this.filterStatus}
          @change=${(e: Event) => this.handleFilterChange('status', (e.target as HTMLSelectElement).value)}
        >
          <option value="">全部状态</option>
          <option value="pending_verification">待核验</option>
          <option value="verification_failed">核验失败</option>
          <option value="verification_completed">核验完成</option>
        </select>

        <select
          .value=${this.filterServiceType}
          @change=${(e: Event) => this.handleFilterChange('serviceType', (e.target as HTMLSelectElement).value)}
        >
          <option value="">全部服务类型</option>
          <option value="special_passenger">特殊旅客</option>
          <option value="service_reservation">服务预约</option>
          <option value="arrival_transfer">到达交接</option>
        </select>

        <select
          .value=${this.filterPriority}
          @change=${(e: Event) => this.handleFilterChange('priority', (e.target as HTMLSelectElement).value)}
        >
          <option value="">全部优先级</option>
          <option value="high">高</option>
          <option value="medium">中</option>
          <option value="low">低</option>
        </select>

        <input
          type="text"
          placeholder="搜索单号/旅客/航班..."
          .value=${this.filterKeyword}
          @input=${(e: Event) => this.handleFilterChange('keyword', (e.target as HTMLInputElement).value)}
          style="width: 200px;"
        />

        <div style="flex: 1;"></div>

        <span class="text-muted text-sm">共 ${this.totalCount} 条</span>
      </div>
    `;
  }

  renderBatchBar() {
    if (this.selectedIds.size === 0) return html``;

    const canCorrect = this.canDoAction('correction');
    const canProcess = this.canDoAction('processing');
    const canReview = this.canDoAction('review');
    const canReject = this.canDoAction('reject');

    return html`
      <div class="batch-bar">
        <span>
          已选择 <strong>${this.selectedIds.size}</strong> 条单据
        </span>
        <div class="flex gap-2">
          ${canCorrect ? html`
            <button class="btn btn-warning btn-sm" @click=${() => this.handleBatchAction('correction')}>
              批量补正
            </button>
          ` : ''}
          ${canProcess ? html`
            <button class="btn btn-primary btn-sm" @click=${() => this.handleBatchAction('processing')}>
              批量办理
            </button>
          ` : ''}
          ${canReview ? html`
            <button class="btn btn-success btn-sm" @click=${() => this.handleBatchAction('review')}>
              批量复核通过
            </button>
          ` : ''}
          ${canReject ? html`
            <button class="btn btn-danger btn-sm" @click=${() => this.handleBatchAction('reject')}>
              批量退回
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  renderTable() {
    return html`
      <div class="card">
        <table>
          <thead>
            <tr>
              <th class="checkbox-cell">
                <input
                  type="checkbox"
                  .checked=${this.selectedIds.size === this.orders.length && this.orders.length > 0}
                  @change=${this.toggleSelectAll}
                />
              </th>
              <th>单据编号</th>
              <th>旅客姓名</th>
              <th>服务类型</th>
              <th>航班信息</th>
              <th>优先级</th>
              <th>状态</th>
              <th>责任人</th>
              <th>当前处理人</th>
              <th>截止时间</th>
              <th>异常标签</th>
              <th class="action-cell">操作</th>
            </tr>
          </thead>
          <tbody>
            ${this.loading
              ? html`<tr><td colspan="12" style="text-align: center; padding: 40px; color: #6b7280;">加载中...</td></tr>`
              : this.orders.length === 0
                ? html`<tr><td colspan="12" style="text-align: center; padding: 40px; color: #6b7280;">暂无数据</td></tr>`
                : this.orders.map(order => html`
                  <tr>
                    <td>
                      <input
                        type="checkbox"
                        .checked=${this.selectedIds.has(order.id)}
                        @change=${() => this.toggleSelect(order.id)}
                      />
                    </td>
                    <td><strong>${order.order_no}</strong></td>
                    <td>${order.passenger_name}</td>
                    <td>${SERVICE_TYPE_LABELS[order.service_type]}</td>
                    <td>${order.flight_no}<br><span class="text-sm text-muted">${order.flight_date}</span></td>
                    <td><span class="tag ${this.getPriorityClass(order.priority)}">${PRIORITY_LABELS[order.priority]}</span></td>
                    <td><span class="tag ${this.getStatusClass(order.status)}">${STATUS_LABELS[order.status]}</span></td>
                    <td>${order.responsible_person}</td>
                    <td>${order.current_handler}
                      ${order.current_handler_role ? html`<br><span class="text-sm text-muted">${ROLE_LABELS[order.current_handler_role as keyof typeof ROLE_LABELS] || order.current_handler_role}</span>` : ''}
                    </td>
                    <td>${formatDate(order.deadline)}</td>
                    <td>
                      ${order.abnormal_tags.map(tag => html`
                        <span class="tag tag-abnormal">${tag}</span>
                      `)}
                    </td>
                    <td>
                      <div class="flex flex-col gap-1">
                        <button class="btn btn-secondary btn-sm" @click=${() => this.handleViewDetail(order.id)}>
                          详情
                        </button>
                        <div class="flex gap-1 flex-wrap">
                          ${this.canDoItemAction(order, 'correction') ? html`
                            <button class="btn btn-warning btn-xs" @click=${() => this.handleSingleAction(order, 'correction')}>
                              补正
                            </button>
                          ` : ''}
                          ${this.canDoItemAction(order, 'processing') ? html`
                            <button class="btn btn-primary btn-xs" @click=${() => this.handleSingleAction(order, 'processing')}>
                              办理
                            </button>
                          ` : ''}
                          ${this.canDoItemAction(order, 'review') ? html`
                            <button class="btn btn-success btn-xs" @click=${() => this.handleSingleAction(order, 'review')}>
                              复核
                            </button>
                          ` : ''}
                          ${this.canDoItemAction(order, 'reject') ? html`
                            <button class="btn btn-danger btn-xs" @click=${() => this.handleSingleAction(order, 'reject')}>
                              退回
                            </button>
                          ` : ''}
                        </div>
                      </div>
                    </td>
                  </tr>
                `)
            }
          </tbody>
        </table>

        ${this.renderPagination()}
      </div>
    `;
  }

  renderPagination() {
    if (this.totalPages <= 1) return html``;

    const pages: number[] = [];
    const maxVisible = 5;
    let start = Math.max(1, this.currentPage - Math.floor(maxVisible / 2));
    let end = Math.min(this.totalPages, start + maxVisible - 1);
    start = Math.max(1, end - maxVisible + 1);

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }

    return html`
      <div class="pagination">
        <button ?disabled=${this.currentPage === 1} @click=${() => this.handlePageChange(1)}>首页</button>
        <button ?disabled=${this.currentPage === 1} @click=${() => this.handlePageChange(this.currentPage - 1)}>上一页</button>
        ${pages.map(p => html`
          <button class=${p === this.currentPage ? 'active' : ''} @click=${() => this.handlePageChange(p)}>${p}</button>
        `)}
        <button ?disabled=${this.currentPage === this.totalPages} @click=${() => this.handlePageChange(this.currentPage + 1)}>下一页</button>
        <button ?disabled=${this.currentPage === this.totalPages} @click=${() => this.handlePageChange(this.totalPages)}>末页</button>
      </div>
    `;
  }

  renderBatchResultModal() {
    if (!this.showBatchResult || !this.batchResult) return html``;

    return html`
      <div class="modal-overlay" @click=${this.closeBatchResult}>
        <div class="modal" style="max-width: 760px;" @click=${(e: Event) => e.stopPropagation()}>
          <div class="modal-header">
            <h3 class="modal-title">批量操作结果 - ${ACTION_PHASE_LABELS[this.batchResult.action_phase as keyof typeof ACTION_PHASE_LABELS] || this.batchResult.action_phase}</h3>
            <span class="modal-close" @click=${this.closeBatchResult}>×</span>
          </div>
          <div style="margin-bottom: 16px;">
            <div style="font-size: 13px; color: #6b7280; margin-bottom: 12px;">
              操作人: <strong style="color: #111827;">${this.batchResult.operator}</strong>
              (${ROLE_LABELS[this.batchResult.operator_role as keyof typeof ROLE_LABELS] || this.batchResult.operator_role})
              · 时间: ${formatDate(this.batchResult.created_at)}
              · 批次号: <code style="background:#f3f4f6;padding:2px 6px;border-radius:3px;">${this.batchResult.batch_no}</code>
            </div>
            <div style="display: flex; gap: 16px; margin-bottom: 16px;">
              <div style="flex: 1; text-align: center; padding: 12px; background: #f3f4f6; border-radius: 6px;">
                <div style="font-size: 24px; font-weight: 700;">${this.batchResult.total}</div>
                <div class="text-sm text-muted">总计</div>
              </div>
              <div style="flex: 1; text-align: center; padding: 12px; background: #dcfce7; border-radius: 6px;">
                <div style="font-size: 24px; font-weight: 700; color: #16a34a;">${this.batchResult.success}</div>
                <div class="text-sm" style="color: #166534;">成功</div>
              </div>
              <div style="flex: 1; text-align: center; padding: 12px; background: #fee2e2; border-radius: 6px;">
                <div style="font-size: 24px; font-weight: 700; color: #dc2626;">${this.batchResult.failed}</div>
                <div class="text-sm" style="color: #991b1b;">失败</div>
              </div>
            </div>
          </div>
          <div style="max-height: 400px; overflow-y: auto;">
            ${this.batchResult.items.map(item => html`
              <div class="batch-result-item ${item.status}" style="padding: 10px 12px;">
                <div style="display: flex; align-items: center; gap: 10px;">
                  <span class="tag ${this.getItemStatusClass(item.status)}">${this.getItemStatusLabel(item.status)}</span>
                  <strong>${item.order_no}</strong>
                  <span class="text-sm text-muted">${item.message}</span>
                </div>
                <div class="batch-result-detail">
                  ${item.reject_reason ? html`<div><span class="label">退回原因:</span>${item.reject_reason}</div>` : ''}
                  ${item.process_result ? html`<div><span class="label">办理结果:</span>${item.process_result}</div>` : ''}
                  ${item.difference_fields && item.difference_fields.length > 0 ? html`
                    <div>
                      <span class="label">差异字段:</span>
                      <span class="diff-tags">
                        ${item.difference_fields.map(f => html`<span class="diff-tag">${f}</span>`)}
                      </span>
                    </div>
                  ` : ''}
                  <div>
                    <span class="label">真实审计人:</span>
                    ${item.operator} (${ROLE_LABELS[item.operator_role as keyof typeof ROLE_LABELS] || item.operator_role})
                    · ${ACTION_PHASE_LABELS[item.action_phase as keyof typeof ACTION_PHASE_LABELS] || item.action_phase}
                  </div>
                </div>
              </div>
            `)}
          </div>
          <div class="modal-footer">
            <button class="btn btn-primary" @click=${this.closeBatchResult}>确定</button>
          </div>
        </div>
      </div>
    `;
  }

  render() {
    return html`
      <div class="page-header">
        <h1 class="page-title">特殊服务单管理</h1>
        <div class="text-sm text-muted">
          导入来源: 批量导入 / 线上申请 | 当前身份: ${this.currentUser?.display_name}
        </div>
      </div>

      <div class="page-tabs">
        <button class="page-tab ${this.activeTab === 'orders' ? 'active' : ''}" @click=${() => this.switchTab('orders')}>
          单据列表
        </button>
        <button class="page-tab ${this.activeTab === 'batch' ? 'active' : ''}" @click=${() => this.switchTab('batch')}>
          批量操作历史
        </button>
      </div>

      ${this.activeTab === 'orders' ? html`
        ${this.renderStats()}
        ${this.renderFilters()}
        ${this.renderBatchBar()}
        ${this.renderTable()}
      ` : html`
        ${this.renderBatchHistory()}
      `}

      ${this.renderBatchResultModal()}
      ${this.renderBatchDetailModal()}
    `;
  }

  switchTab(tab: 'orders' | 'batch') {
    this.activeTab = tab;
    if (tab === 'batch') this.loadBatchHistory();
  }

  getPhaseTagClass(phase: string) {
    const map: Record<string, string> = {
      correction: 'phase-tag-correction',
      processing: 'phase-tag-processing',
      review: 'phase-tag-review',
      reject: 'phase-tag-reject',
    };
    return map[phase] || '';
  }

  renderBatchHistory() {
    return html`
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">批量操作历史记录</h3>
          <button class="btn btn-secondary btn-sm" @click=${this.loadBatchHistory}>
            刷新
          </button>
        </div>

        ${this.batchLoading
          ? html`<div style="text-align: center; padding: 40px; color: #6b7280;">加载中...</div>`
          : this.batchRecords.length === 0
            ? html`<div style="text-align: center; padding: 40px; color: #6b7280;">暂无批量操作记录</div>`
            : this.batchRecords.map(record => html`
              <div class="batch-history-card" @click=${() => this.openBatchDetail(record.id)}>
                <div class="flex justify-between items-start">
                  <div>
                    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
                      <strong>${record.batch_no}</strong>
                      <span class="phase-tag ${this.getPhaseTagClass(record.action_phase)}">
                        ${ACTION_PHASE_LABELS[record.action_phase as keyof typeof ACTION_PHASE_LABELS] || record.action_phase}
                      </span>
                    </div>
                    <div style="color: #6b7280; font-size: 13px; line-height: 1.7;">
                      <div>操作人: ${record.operator}
                        ${record.operator_role ? html`(${ROLE_LABELS[record.operator_role as keyof typeof ROLE_LABELS] || record.operator_role})` : ''}
                      </div>
                      <div>操作时间: ${formatDate(record.created_at)}</div>
                      ${record.remark ? html`<div>备注: ${record.remark}</div>` : ''}
                    </div>
                  </div>
                  <div style="text-align: right;">
                    <div style="font-size: 22px; font-weight: 600; color: #059669;">
                      ${record.success_count}<span style="font-size: 14px; color: #6b7280;">/${record.total_count}</span>
                    </div>
                    ${record.failed_count > 0 ? html`
                      <div style="font-size: 13px; color: #dc2626;">
                        失败 ${record.failed_count}
                      </div>
                    ` : ''}
                  </div>
                </div>
              </div>
            `)
        }
      </div>
    `;
  }

  async openBatchDetail(id: string) {
    try {
      this.selectedBatchDetail = await api.getBatchOperation(id);
      this.showBatchDetail = true;
    } catch (e) {
      alert('加载详情失败');
    }
  }

  closeBatchDetail() {
    this.showBatchDetail = false;
    this.selectedBatchDetail = null;
  }

  parseDiffFields(raw: string | null): string[] {
    if (!raw) return [];
    try { return JSON.parse(raw) || []; } catch { return []; }
  }

  renderBatchDetailModal() {
    if (!this.showBatchDetail || !this.selectedBatchDetail) return html``;
    const rec = this.selectedBatchDetail;
    return html`
      <div class="modal-overlay" @click=${this.closeBatchDetail}>
        <div class="modal" style="max-width: 820px;" @click=${(e: Event) => e.stopPropagation()}>
          <div class="modal-header">
            <h3 class="modal-title">批量操作详情 - ${rec.batch_no}</h3>
            <span class="modal-close" @click=${this.closeBatchDetail}>×</span>
          </div>

          <div class="modal-body">
            <div class="flex gap-4 mb-4 p-3 rounded" style="background: #f9fafb;">
              <div>
                <div style="color: #6b7280; font-size: 12px;">操作人</div>
                <div style="font-weight: 600;">${rec.operator}
                  ${rec.operator_role ? html`(${ROLE_LABELS[rec.operator_role as keyof typeof ROLE_LABELS] || rec.operator_role})` : ''}
                </div>
              </div>
              <div>
                <div style="color: #6b7280; font-size: 12px;">动作类型</div>
                <span class="phase-tag ${this.getPhaseTagClass(rec.action_phase)}">
                  ${ACTION_PHASE_LABELS[rec.action_phase as keyof typeof ACTION_PHASE_LABELS] || rec.action_phase}
                </span>
              </div>
              <div>
                <div style="color: #6b7280; font-size: 12px;">成功/总数</div>
                <div style="font-weight: 600; color: #059669;">
                  ${rec.success_count} / ${rec.total_count}
                  ${rec.failed_count > 0 ? html`<span style="color: #dc2626; margin-left: 8px;">失败 ${rec.failed_count}</span>` : ''}
                </div>
              </div>
              <div>
                <div style="color: #6b7280; font-size: 12px;">操作时间</div>
                <div style="font-weight: 600;">${formatDate(rec.created_at)}</div>
              </div>
              ${rec.remark ? html`
              <div style="flex: 1;">
                <div style="color: #6b7280; font-size: 12px;">备注</div>
                <div>${rec.remark}</div>
              </div>` : ''}
            </div>

            <h4 style="margin: 0 0 12px; font-size: 14px;">单据明细 (${rec.items.length} 条)</h4>
            <div style="max-height: 52vh; overflow-y: auto;">
              <table>
                <thead>
                  <tr>
                    <th>单据号</th>
                    <th>状态</th>
                    <th>操作人</th>
                    <th>差异</th>
                    <th>退回/办理/信息</th>
                  </tr>
                </thead>
                <tbody>
                  ${rec.items.map(item => html`
                    <tr>
                      <td><strong>${item.order_no}</strong></td>
                      <td>
                        <span class="tag ${item.status === 'success' ? 'tag-completed' : 'tag-failed'}">
                          ${item.status === 'success' ? '成功' : '失败'}
                        </span>
                      </td>
                      <td style="font-size: 12px;">
                        ${item.operator}<br>
                        <span style="color: #6b7280;">
                          ${ROLE_LABELS[item.operator_role as keyof typeof ROLE_LABELS] || item.operator_role}
                        </span>
                      </td>
                      <td>
                        ${this.parseDiffFields(item.difference_fields).map(f => html`
                          <span class="diff-tag">${f}</span>
                        `)}
                      </td>
                      <td style="font-size: 12px; line-height: 1.7; max-width: 220px;">
                        ${item.reject_reason ? html`<div style="color: #b91c1c;">退回: ${item.reject_reason}</div>` : ''}
                        ${item.process_result ? html`<div style="color: #065f46;">结果: ${item.process_result}</div>` : ''}
                        ${item.status === 'failed' && !item.reject_reason ? html`
                          <div style="color: #991b1b;">${item.message}</div>
                        ` : ''}
                        ${!item.reject_reason && !item.process_result && item.status === 'success' ? html`
                          <div style="color: #6b7280;">${item.message}</div>
                        ` : ''}
                      </td>
                    </tr>
                  `)}
                </tbody>
              </table>
            </div>
          </div>

          <div class="modal-footer">
            <button class="btn btn-secondary" @click=${this.closeBatchDetail}>关闭</button>
          </div>
        </div>
      </div>
    `;
  }
}
