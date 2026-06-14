import { LitElement, html, css } from 'lit';
import { api, STATUS_MAP, TRANSFER_TYPES, PRIORITY_MAP, formatDate, formatDateTime, getHandlerName } from '../api.js';

export class TransferList extends LitElement {
  static styles = css`
    :host { display: block; }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
      gap: 12px;
      flex-wrap: wrap;
    }
    .toolbar-left {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .toolbar-right {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .btn {
      padding: 6px 14px;
      border-radius: 4px;
      font-size: 13px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.2s;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .btn-primary {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }
    .btn-primary:hover { background: #40a9ff; }
    .btn-default {
      background: #fff;
      color: #595959;
      border-color: #d9d9d9;
    }
    .btn-default:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .btn-danger {
      background: #fff;
      color: #f5222d;
      border-color: #ffa39e;
    }
    .btn-danger:hover {
      background: #fff1f0;
    }
    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .batch-info {
      font-size: 13px;
      color: #595959;
    }
    .batch-info strong {
      color: #1890ff;
      font-weight: 500;
    }
    .table-container {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    thead {
      background: #fafafa;
    }
    th {
      padding: 10px 12px;
      text-align: left;
      font-weight: 500;
      color: #595959;
      border-bottom: 1px solid #f0f0f0;
      white-space: nowrap;
    }
    td {
      padding: 10px 12px;
      border-bottom: 1px solid #f0f0f0;
    }
    tbody tr {
      cursor: pointer;
      transition: background 0.15s;
    }
    tbody tr:hover {
      background: #f5f5f5;
    }
    tbody tr.selected {
      background: #e6f7ff;
    }
    .checkbox-col {
      width: 40px;
    }
    .status-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 12px;
      line-height: 1.5;
    }
    .status-pending { background: #e6f7ff; color: #1890ff; }
    .status-approved { background: #fffbe6; color: #faad14; }
    .status-synced { background: #f6ffed; color: #52c41a; }
    .status-returned { background: #fff1f0; color: #f5222d; }

    .priority-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
    }
    .priority-high { background: #fff1f0; color: #f5222d; }
    .priority-normal { background: #fffbe6; color: #faad14; }
    .priority-low { background: #f6ffed; color: #52c41a; }

    .exception-tags {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
    }
    .exception-tag {
      padding: 1px 6px;
      border-radius: 3px;
      font-size: 11px;
      background: #fff1f0;
      color: #f5222d;
    }
    .exception-tag.overdue { background: #fff7e6; color: #fa8c16; }
    .exception-tag.missing { background: #fff0f6; color: #eb2f96; }

    .transfer-type {
      color: #595959;
    }
    .handler-info {
      font-size: 12px;
      color: #8c8c8c;
    }
    .handler-name {
      color: #595959;
    }
    .deadline {
      white-space: nowrap;
    }
    .deadline.overdue {
      color: #f5222d;
      font-weight: 500;
    }
    .empty-state {
      text-align: center;
      padding: 60px 20px;
      color: #8c8c8c;
    }
    .pagination {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 16px;
      font-size: 13px;
      color: #595959;
    }
    .page-buttons {
      display: flex;
      gap: 4px;
    }
    .page-btn {
      padding: 4px 10px;
      border: 1px solid #d9d9d9;
      background: #fff;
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
    .page-btn.active {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }
    .loading {
      text-align: center;
      padding: 40px;
      color: #1890ff;
    }
  `;

  static properties = {
    currentUser: { type: Object },
    selectedId: { type: String },
    transfers: { type: Array },
    loading: { type: Boolean },
    pagination: { type: Object },
    filters: { type: Object },
    selectedIds: { type: Object },
  };

  constructor() {
    super();
    this.transfers = [];
    this.loading = false;
    this.pagination = { page: 1, pageSize: 10, total: 0 };
    this.filters = {};
    this.selectedIds = new Set();
  }

  firstUpdated() {
    this.loadTransfers();
  }

  async loadTransfers() {
    this.loading = true;
    try {
      const params = {
        page: this.pagination.page,
        pageSize: this.pagination.pageSize,
        ...this.filters,
      };
      const data = await api.listTransfers(params);
      this.transfers = data.items || [];
      this.pagination.total = data.total || 0;
    } catch (error) {
      console.error('加载列表失败:', error);
      this.transfers = [];
    } finally {
      this.loading = false;
    }
  }

  handleFilterChange(e) {
    this.filters = e.detail;
    this.pagination.page = 1;
    this.selectedIds.clear();
    this.loadTransfers();
  }

  handleRowClick(transfer) {
    this.dispatchEvent(new CustomEvent('select', {
      detail: transfer,
    }));
  }

  handleCheckbox(e, transferId) {
    e.stopPropagation();
    if (e.target.checked) {
      this.selectedIds.add(transferId);
    } else {
      this.selectedIds.delete(transferId);
    }
    this.requestUpdate();
  }

  handleSelectAll(e) {
    if (e.target.checked) {
      this.transfers.forEach((t) => this.selectedIds.add(t.id));
    } else {
      this.selectedIds.clear();
    }
    this.requestUpdate();
  }

  handleBatchProcess() {
    if (this.selectedIds.size === 0) return;
    this.dispatchEvent(new CustomEvent('batch-process', {
      detail: { ids: Array.from(this.selectedIds) },
    }));
  }

  handlePageChange(page) {
    this.pagination.page = page;
    this.selectedIds.clear();
    this.loadTransfers();
  }

  handleRefresh() {
    this.loadTransfers();
    this.dispatchEvent(new CustomEvent('refresh'));
  }

  getTotalPages() {
    return Math.ceil(this.pagination.total / this.pagination.pageSize);
  }

  canBatchProcess() {
    if (this.selectedIds.size === 0) return false;
    const role = this.currentUser?.role;
    const allowedStatuses = {
      personnel: ['pending', 'returned'],
      compensation: ['approved'],
      hrbp: ['approved'],
    };
    const allowed = allowedStatuses[role] || [];
    return this.transfers.some((t) =>
      this.selectedIds.has(t.id) && allowed.includes(t.status)
    );
  }

  getStatusBadge(status) {
    const s = STATUS_MAP[status] || { name: status };
    return html`<span class="status-badge status-${status}">${s.name}</span>`;
  }

  getPriorityBadge(priority) {
    const p = PRIORITY_MAP[priority] || { name: priority };
    return html`<span class="priority-tag priority-${priority}">${p.name}</span>`;
  }

  getExceptionTags(transfer) {
    const tags = [];
    if (transfer.isOverdue) {
      tags.push(html`<span class="exception-tag overdue">已逾期</span>`);
    }
    if (transfer.isMissingMaterials) {
      tags.push(html`<span class="exception-tag missing">缺材料</span>`);
    }
    if (transfer.exceptionTags) {
      const customTags = transfer.exceptionTags.split(',').filter((t) => t && t !== '已逾期' && t !== '缺材料');
      customTags.forEach((t) => tags.push(html`<span class="exception-tag">${t}</span>`));
    }
    return tags.length > 0 ? html`<div class="exception-tags">${tags}</div>` : '';
  }

  isOverdue(transfer) {
    if (!transfer.deadline || transfer.status === 'synced') return false;
    const deadline = new Date(transfer.deadline);
    const now = new Date();
    return now > deadline;
  }

  render() {
    const allSelected = this.transfers.length > 0 && this.transfers.every((t) => this.selectedIds.has(t.id));
    const totalPages = this.getTotalPages();

    return html`
      <filter-panel
        .filters=${this.filters}
        @filter-change=${this.handleFilterChange}
      ></filter-panel>

      <div class="toolbar">
        <div class="toolbar-left">
          <button class="btn btn-default" @click=${this.handleRefresh}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="23 4 23 10 17 10"></polyline>
              <polyline points="1 20 1 14 7 14"></polyline>
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
            </svg>
            刷新
          </button>
          ${this.canBatchProcess()
            ? html`
                <button class="btn btn-primary" @click=${this.handleBatchProcess}>
                  批量处理 (${this.selectedIds.size})
                </button>
              `
            : ''}
        </div>
        <div class="toolbar-right">
          <div class="batch-info">
            共 <strong>${this.pagination.total}</strong> 条记录
          </div>
        </div>
      </div>

      ${this.loading
        ? html`<div class="loading">加载中...</div>`
        : this.transfers.length === 0
        ? html`<div class="empty-state">暂无数据</div>`
        : html`
            <div class="table-container">
              <table>
                <thead>
                  <tr>
                    <th class="checkbox-col">
                      <input
                        type="checkbox"
                        ?checked=${allSelected}
                        @change=${this.handleSelectAll}
                        @click=${(e) => e.stopPropagation()}
                      />
                    </th>
                    <th>员工信息</th>
                    <th>异动类型</th>
                    <th>部门</th>
                    <th>优先级</th>
                    <th>状态</th>
                    <th>责任人</th>
                    <th>当前处理人</th>
                    <th>截止时间</th>
                    <th>异常标签</th>
                    <th>创建时间</th>
                  </tr>
                </thead>
                <tbody>
                  ${this.transfers.map(
                    (t) => html`
                      <tr
                        class=${this.selectedId === t.id ? 'selected' : ''}
                        @click=${() => this.handleRowClick(t)}
                      >
                        <td class="checkbox-col" @click=${(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            ?checked=${this.selectedIds.has(t.id)}
                            @change=${(e) => this.handleCheckbox(e, t.id)}
                          />
                        </td>
                        <td>
                          <div><strong>${t.employeeName}</strong></div>
                          <div style="font-size:12px;color:#8c8c8c;">${t.employeeId}</div>
                        </td>
                        <td class="transfer-type">${TRANSFER_TYPES[t.transferType] || t.transferType}</td>
                        <td>${t.department}</td>
                        <td>${this.getPriorityBadge(t.priority)}</td>
                        <td>${this.getStatusBadge(t.status)}</td>
                        <td>${t.responsiblePerson || '-'}</td>
                        <td>
                          <div class="handler-name">${getHandlerName(t.currentHandler)}</div>
                        </td>
                        <td class="deadline ${this.isOverdue(t) ? 'overdue' : ''}">
                          ${t.deadline ? formatDate(t.deadline) : '-'}
                        </td>
                        <td>${this.getExceptionTags(t)}</td>
                        <td style="white-space:nowrap;">${formatDate(t.createdAt)}</td>
                      </tr>
                    `
                  )}
                </tbody>
              </table>
            </div>

            ${totalPages > 1
              ? html`
                  <div class="pagination">
                    <div>
                      第 ${this.pagination.page} / ${totalPages} 页
                    </div>
                    <div class="page-buttons">
                      <button
                        class="page-btn"
                        ?disabled=${this.pagination.page === 1}
                        @click=${() => this.handlePageChange(1)}
                      >
                        首页
                      </button>
                      <button
                        class="page-btn"
                        ?disabled=${this.pagination.page === 1}
                        @click=${() => this.handlePageChange(this.pagination.page - 1)}
                      >
                        上一页
                      </button>
                      ${Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                        let page;
                        if (totalPages <= 5) {
                          page = i + 1;
                        } else if (this.pagination.page <= 3) {
                          page = i + 1;
                        } else if (this.pagination.page >= totalPages - 2) {
                          page = totalPages - 4 + i;
                        } else {
                          page = this.pagination.page - 2 + i;
                        }
                        return html`
                          <button
                            class="page-btn ${page === this.pagination.page ? 'active' : ''}"
                            @click=${() => this.handlePageChange(page)}
                          >
                            ${page}
                          </button>
                        `;
                      })}
                      <button
                        class="page-btn"
                        ?disabled=${this.pagination.page === totalPages}
                        @click=${() => this.handlePageChange(this.pagination.page + 1)}
                      >
                        下一页
                      </button>
                      <button
                        class="page-btn"
                        ?disabled=${this.pagination.page === totalPages}
                        @click=${() => this.handlePageChange(totalPages)}
                      >
                        末页
                      </button>
                    </div>
                  </div>
                `
              : ''}
          `}
    `;
  }
}

customElements.define('transfer-list', TransferList);
