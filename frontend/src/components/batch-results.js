import { LitElement, html, css } from 'lit';
import { api, formatDateTime, STATUS_MAP, TRANSFER_TYPES, formatDate, ROLES, getHandlerName } from '../api.js';

export class BatchResults extends LitElement {
  static styles = css`
    :host { display: block; }
    .results-container {
      padding: 16px;
    }
    .section-title {
      font-size: 14px;
      font-weight: 600;
      color: #262626;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .batch-list {
      margin-bottom: 20px;
    }
    .batch-item {
      background: #fff;
      border: 1px solid #e8e8e8;
      border-radius: 8px;
      padding: 16px;
      margin-bottom: 12px;
      cursor: pointer;
      transition: all 0.2s;
    }
    .batch-item:hover {
      border-color: #1890ff;
      box-shadow: 0 2px 8px rgba(24, 144, 255, 0.1);
    }
    .batch-item.active {
      border-color: #1890ff;
      background: #e6f7ff;
    }
    .batch-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .batch-title {
      font-weight: 500;
      color: #262626;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .batch-meta {
      display: flex;
      gap: 16px;
      font-size: 12px;
      color: #8c8c8c;
      flex-wrap: wrap;
    }
    .batch-stats {
      display: flex;
      gap: 16px;
      margin-top: 8px;
    }
    .stat-item {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 13px;
    }
    .stat-success { color: #52c41a; }
    .stat-failed { color: #f5222d; }
    .stat-pending { color: #faad14; }
    .stat-total { color: #1890ff; }

    .results-detail {
      background: #fff;
      border: 1px solid #e8e8e8;
      border-radius: 8px;
      padding: 20px;
    }
    .results-summary {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
      margin-bottom: 20px;
    }
    @media (max-width: 768px) {
      .results-summary {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    .summary-card {
      padding: 16px;
      border-radius: 8px;
      text-align: center;
    }
    .summary-card.total { background: #e6f7ff; }
    .summary-card.success { background: #f6ffed; }
    .summary-card.failed { background: #fff1f0; }
    .summary-card.pending { background: #fffbe6; }
    .summary-number {
      font-size: 28px;
      font-weight: 600;
      margin-bottom: 4px;
    }
    .summary-number.total { color: #1890ff; }
    .summary-number.success { color: #52c41a; }
    .summary-number.failed { color: #f5222d; }
    .summary-number.pending { color: #faad14; }
    .summary-label {
      font-size: 13px;
      color: #595959;
    }

    .filter-bar {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
      flex-wrap: wrap;
    }
    .filter-btn {
      padding: 6px 14px;
      border-radius: 16px;
      border: 1px solid #d9d9d9;
      background: #fff;
      cursor: pointer;
      font-size: 13px;
      transition: all 0.2s;
    }
    .filter-btn:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .filter-btn.active {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }

    .results-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    .results-table th,
    .results-table td {
      padding: 10px 12px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
    }
    .results-table th {
      background: #fafafa;
      font-weight: 500;
      color: #262626;
    }
    .results-table tr:hover {
      background: #fafafa;
    }
    .row-failed {
      background: #fff1f0 !important;
    }
    .row-success {
      background: #f6ffed !important;
    }
    .row-pending {
      background: #fffbe6 !important;
    }

    .status-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 12px;
    }
    .status-pending { background: #e6f7ff; color: #1890ff; }
    .status-approved { background: #fffbe6; color: #faad14; }
    .status-synced { background: #f6ffed; color: #52c41a; }
    .status-returned { background: #fff1f0; color: #f5222d; }

    .result-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 12px;
    }
    .result-success { background: #f6ffed; color: #52c41a; }
    .result-failed { background: #fff1f0; color: #f5222d; }
    .result-pending { background: #fffbe6; color: #faad14; }

    .error-reason {
      color: #f5222d;
      font-size: 12px;
      max-width: 300px;
    }
    .success-reason {
      color: #52c41a;
      font-size: 12px;
    }

    .btn {
      padding: 6px 14px;
      border-radius: 4px;
      font-size: 12px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.2s;
    }
    .btn-primary {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }
    .btn-primary:hover { background: #40a9ff; }
    .btn-primary:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .btn-default {
      background: #fff;
      color: #595959;
      border-color: #d9d9d9;
    }
    .btn-default:hover {
      border-color: #1890ff;
      color: #1890ff;
    }

    .action-bar {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
      justify-content: space-between;
      flex-wrap: wrap;
    }
    .action-left,
    .action-right {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    .empty-state {
      text-align: center;
      padding: 60px 20px;
      color: #8c8c8c;
      font-size: 13px;
    }
    .loading {
      text-align: center;
      padding: 40px;
      color: #8c8c8c;
    }

    .checkbox {
      width: 16px;
      height: 16px;
      cursor: pointer;
    }

    .audit-section {
      margin-top: 20px;
      padding-top: 20px;
      border-top: 1px solid #f0f0f0;
    }
    .audit-item {
      padding: 12px;
      background: #fafafa;
      border-radius: 6px;
      margin-bottom: 8px;
      font-size: 13px;
    }
    .audit-header {
      display: flex;
      justify-content: space-between;
      margin-bottom: 6px;
      font-weight: 500;
    }
    .audit-time {
      color: #8c8c8c;
      font-size: 12px;
    }
    .show-audit-btn {
      background: none;
      border: none;
      color: #1890ff;
      cursor: pointer;
      font-size: 13px;
      padding: 0;
    }
    .show-audit-btn:hover {
      text-decoration: underline;
    }
  `;

  static properties = {
    currentUser: { type: Object },
    initialBatchId: { type: String },
    batches: { type: Array },
    selectedBatchId: { type: String },
    batchResults: { type: Object },
    batchAudit: { type: Array },
    batchAuditNotes: { type: Array },
    filter: { type: String },
    selectedItems: { type: Object },
    loading: { type: Boolean },
    showAudit: { type: Boolean },
    retrying: { type: Boolean },
  };

  constructor() {
    super();
    this.batches = [];
    this.selectedBatchId = '';
    this.batchResults = null;
    this.batchAudit = [];
    this.batchAuditNotes = [];
    this.filter = 'all';
    this.selectedItems = new Set();
    this.loading = false;
    this.showAudit = false;
    this.retrying = false;
  }

  firstUpdated() {
    this.loadBatches();
    if (this.initialBatchId) {
      this.selectedBatchId = this.initialBatchId;
      this.loadResults();
    }
  }

  updated(changedProps) {
    if (changedProps.has('initialBatchId') && this.initialBatchId && !this.selectedBatchId) {
      this.selectedBatchId = this.initialBatchId;
      this.loadResults();
    }
  }

  async loadBatches() {
    this.loading = true;
    try {
      const result = await api.listBatches();
      this.batches = result || [];
    } catch (error) {
      console.error('加载批次列表失败:', error);
    } finally {
      this.loading = false;
    }
  }

  async loadResults() {
    if (!this.selectedBatchId) return;
    this.loading = true;
    try {
      this.batchResults = await api.getBatchResults(this.selectedBatchId);
      this.selectedItems.clear();
      this.showAudit = false;
      this.batchAudit = [];
    } catch (error) {
      console.error('加载批次结果失败:', error);
    } finally {
      this.loading = false;
    }
  }

  async loadAudit() {
    if (!this.selectedBatchId) return;
    try {
      const result = await api.getBatchAudit(this.selectedBatchId);
      this.batchAudit = result?.processingRecords || [];
      this.batchAuditNotes = result?.auditNotes || [];
      this.showAudit = true;
    } catch (error) {
      console.error('加载批次审计失败:', error);
    }
  }

  selectBatch(batchId) {
    this.selectedBatchId = batchId;
    this.loadResults();
  }

  setFilter(filter) {
    this.filter = filter;
  }

  toggleSelectItem(itemId, checked) {
    if (checked) {
      this.selectedItems.add(itemId);
    } else {
      this.selectedItems.delete(itemId);
    }
    this.requestUpdate();
  }

  selectAllFailed() {
    const failedItems = (this.batchResults?.items || []).filter(
      (item) => item.status === 'failed' || item.transferStatus === 'returned'
    );
    failedItems.forEach((item) => this.selectedItems.add(item.id));
    this.requestUpdate();
  }

  clearSelection() {
    this.selectedItems.clear();
    this.requestUpdate();
  }

  async handleRetry() {
    if (this.selectedItems.size === 0) {
      alert('请选择要重试的失败项');
      return;
    }

    if (!confirm(`确定要重试选中的 ${this.selectedItems.size} 条数据吗？`)) {
      return;
    }

    this.retrying = true;
    try {
      const result = await api.batchRetry({
        batchId: this.selectedBatchId,
        itemIds: Array.from(this.selectedItems),
      });

      alert(`重试完成！成功：${result.successCount} 条，失败：${result.failCount} 条`);
      this.loadResults();
      this.dispatchEvent(new CustomEvent('refresh'));
    } catch (error) {
      alert('重试失败：' + (error.message || '未知错误'));
    } finally {
      this.retrying = false;
    }
  }

  getFilteredItems() {
    const items = this.batchResults?.items || [];
    if (this.filter === 'all') return items;
    if (this.filter === 'success') {
      return items.filter((i) => i.status === 'success' || i.transferStatus === 'synced');
    }
    if (this.filter === 'failed') {
      return items.filter((i) => i.status === 'failed' || i.transferStatus === 'returned');
    }
    if (this.filter === 'pending') {
      return items.filter((i) => i.status === 'pending' || ['pending', 'approved'].includes(i.transferStatus));
    }
    return items;
  }

  getResultBadge(status) {
    if (status === 'success') return html`<span class="result-badge result-success">成功</span>`;
    if (status === 'failed') return html`<span class="result-badge result-failed">失败</span>`;
    return html`<span class="result-badge result-pending">处理中</span>`;
  }

  render() {
    const filteredItems = this.getFilteredItems();

    return html`
      <div class="results-container">
        <div class="section-title">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14,2 14,8 20,8"></polyline>
            <line x1="16" y1="13" x2="8" y2="13"></line>
            <line x1="16" y1="17" x2="8" y2="17"></line>
          </svg>
          批量处理结果
        </div>

        ${this.loading && !this.batchResults
          ? html`<div class="loading">加载中...</div>`
          : ''}

        <div class="batch-list">
          <div style="font-size:13px;color:#595959;margin-bottom:8px;">历史批次 (${this.batches.length})</div>
          ${this.batches.length === 0
            ? html`<div style="padding:20px;text-align:center;color:#8c8c8c;">暂无批量导入记录</div>`
            : this.batches.map(
                (batch) => html`
                  <div
                    class="batch-item ${this.selectedBatchId === batch.id ? 'active' : ''}"
                    @click=${() => this.selectBatch(batch.id)}
                  >
                    <div class="batch-header">
                      <div class="batch-title">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                          <polyline points="14,2 14,8 20,8"></polyline>
                        </svg>
                        ${batch.batchNo || batch.id}
                        ${batch.source ? html`<span style="font-size:12px;color:#8c8c8c;">(${batch.source})</span>` : ''}
                      </div>
                      <span style="font-size:12px;color:#8c8c8c;">${formatDateTime(batch.importedAt)}</span>
                    </div>
                    <div class="batch-meta">
                      <span>来源：${batch.source || '未知'}</span>
                      <span>导入人：${batch.importedBy || '系统'}</span>
                    </div>
                    <div class="batch-stats">
                      <span class="stat-item stat-total">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                          <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                        </svg>
                        共 ${batch.totalCount} 条
                      </span>
                      <span class="stat-item stat-success">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                          <polyline points="20,6 9,17 4,12"></polyline>
                        </svg>
                        成功 ${batch.successCount}
                      </span>
                      <span class="stat-item stat-failed">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                          <circle cx="12" cy="12" r="10"></circle>
                          <line x1="15" y1="9" x2="9" y2="15"></line>
                          <line x1="9" y1="9" x2="15" y2="15"></line>
                        </svg>
                        失败 ${batch.failCount}
                      </span>
                    </div>
                  </div>
                `
              )}
        </div>

        ${this.batchResults
          ? html`
              <div class="results-detail">
                <div class="section-title" style="margin-bottom:16px;">
                  批次详情：${this.selectedBatchId}
                  ${this.batchResults.remark ? html`<span style="font-size:12px;color:#8c8c8c;font-weight:normal;">- ${this.batchResults.remark}</span>` : ''}
                </div>

                <div class="results-summary">
                  <div class="summary-card total">
                    <div class="summary-number total">${this.batchResults.totalCount || 0}</div>
                    <div class="summary-label">总计</div>
                  </div>
                  <div class="summary-card success">
                    <div class="summary-number success">${this.batchResults.successCount || 0}</div>
                    <div class="summary-label">成功</div>
                  </div>
                  <div class="summary-card failed">
                    <div class="summary-number failed">${this.batchResults.failCount || 0}</div>
                    <div class="summary-label">失败</div>
                  </div>
                  <div class="summary-card pending">
                    <div class="summary-number pending">${this.batchResults.pendingCount || 0}</div>
                    <div class="summary-label">处理中</div>
                  </div>
                </div>

                <div class="action-bar">
                  <div class="action-left">
                    <div class="filter-bar">
                      <button
                        class="filter-btn ${this.filter === 'all' ? 'active' : ''}"
                        @click=${() => this.setFilter('all')}
                      >
                        全部 (${this.batchResults.items?.length || 0})
                      </button>
                      <button
                        class="filter-btn ${this.filter === 'success' ? 'active' : ''}"
                        @click=${() => this.setFilter('success')}
                      >
                        成功 (${this.batchResults.items?.filter((i) => i.status === 'success' || i.transferStatus === 'synced').length || 0})
                      </button>
                      <button
                        class="filter-btn ${this.filter === 'failed' ? 'active' : ''}"
                        @click=${() => this.setFilter('failed')}
                      >
                        失败 (${this.batchResults.items?.filter((i) => i.status === 'failed' || i.transferStatus === 'returned').length || 0})
                      </button>
                      <button
                        class="filter-btn ${this.filter === 'pending' ? 'active' : ''}"
                        @click=${() => this.setFilter('pending')}
                      >
                        处理中 (${this.batchResults.items?.filter((i) => i.status === 'pending' || ['pending', 'approved'].includes(i.transferStatus)).length || 0})
                      </button>
                    </div>
                  </div>
                  <div class="action-right">
                    <button
                      class="btn btn-default"
                      @click=${this.selectAllFailed}
                    >
                      全选失败项
                    </button>
                    <button
                      class="btn btn-default"
                      @click=${this.clearSelection}
                    >
                      清空选择
                    </button>
                    <button
                      class="btn btn-primary"
                      @click=${this.handleRetry}
                      ?disabled=${this.selectedItems.size === 0 || this.retrying}
                    >
                      ${this.retrying ? '重试中...' : `重试选中 (${this.selectedItems.size})`}
                    </button>
                    <button
                      class="show-audit-btn"
                      @click=${this.showAudit ? () => (this.showAudit = false) : this.loadAudit}
                    >
                      ${this.showAudit ? '收起审计' : '查看批量审计'}
                    </button>
                  </div>
                </div>

                <div style="overflow-x:auto;">
                  <table class="results-table">
                    <thead>
                      <tr>
                        <th style="width:40px;">
                          <input
                            type="checkbox"
                            class="checkbox"
                            .checked=${this.selectedItems.size === filteredItems.filter((i) => i.status === 'failed' || i.transferStatus === 'returned').length && filteredItems.length > 0}
                            @change=${(e) => {
                              if (e.target.checked) {
                                filteredItems
                                  .filter((i) => i.status === 'failed' || i.transferStatus === 'returned')
                                  .forEach((i) => this.selectedItems.add(i.id));
                              } else {
                                filteredItems.forEach((i) => this.selectedItems.delete(i.id));
                              }
                              this.requestUpdate();
                            }}
                          />
                        </th>
                        <th>员工ID</th>
                        <th>姓名</th>
                        <th>部门</th>
                        <th>异动类型</th>
                        <th>生效日期</th>
                        <th>处理状态</th>
                        <th>异动ID</th>
                        <th>结果说明</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${filteredItems.length === 0
                        ? html`
                            <tr>
                              <td colspan="9" style="text-align:center;padding:40px;color:#8c8c8c;">
                                暂无数据
                              </td>
                            </tr>
                          `
                        : filteredItems.map(
                            (item) => {
                              let rowData = {};
                              try { rowData = JSON.parse(item.rowData || '{}'); } catch(e) {}
                              return html`
                              <tr
                                class="${item.status === 'failed' || item.transferStatus === 'returned'
                                  ? 'row-failed'
                                  : item.status === 'success' || item.transferStatus === 'synced'
                                  ? 'row-success'
                                  : 'row-pending'}"
                              >
                                <td>
                                  ${(item.status === 'failed' || item.transferStatus === 'returned')
                                    ? html`
                                        <input
                                          type="checkbox"
                                          class="checkbox"
                                          .checked=${this.selectedItems.has(item.id)}
                                          @change=${(e) => this.toggleSelectItem(item.id, e.target.checked)}
                                        />
                                      `
                                    : ''}
                                </td>
                                <td>${rowData.employeeId || '-'}</td>
                                <td>${rowData.employeeName || '-'}</td>
                                <td>${rowData.department || '-'}</td>
                                <td>${TRANSFER_TYPES[rowData.transferType] || rowData.transferType || '-'}</td>
                                <td>${rowData.effectiveDate || '-'}</td>
                                <td>${this.getResultBadge(item.status)}</td>
                                <td>
                                  ${item.transferId
                                    ? html`<a href="javascript:void(0)" style="color:#1890ff;" @click=${() => {
                                        this.dispatchEvent(new CustomEvent('select-transfer', { detail: { id: item.transferId } }));
                                      }}>${item.transferId}</a>`
                                    : '-'}
                                </td>
                                <td>
                                  ${item.status === 'success'
                                    ? html`<span class="success-reason">✓ ${item.successReason || '处理成功'}${item.nextHandlerName ? html`<span style="color:#8c8c8c;font-size:11px;"> → ${item.nextHandlerName}</span>` : ''}</span>`
                                    : item.status === 'failed'
                                    ? html`<span class="error-reason">✗ ${item.errorReason || '未知错误'}</span>`
                                    : html`<span style="color:#faad14;">处理中</span>`}
                                </td>
                              </tr>
                            `;
                            }
                          )}
                    </tbody>
                  </table>
                </div>

                ${this.showAudit
                  ? html`
                      <div class="audit-section">
                        <div class="section-title" style="margin-bottom:12px;">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"></path>
                            <polyline points="12,6 12,12 16,14"></polyline>
                          </svg>
                          批量审计记录 (处理 ${this.batchAudit.length} | 备注 ${this.batchAuditNotes.length})
                        </div>
                        ${this.batchAudit.length === 0 && this.batchAuditNotes.length === 0
                          ? html`<div style="padding:20px;text-align:center;color:#8c8c8c;">暂无审计记录</div>`
                          : ''}
                        ${this.batchAudit.map(
                              (audit) => html`
                                <div class="audit-item">
                                  <div class="audit-header">
                                    <span>${audit.action} ${audit.toStatus ? STATUS_MAP[audit.toStatus]?.name || audit.toStatus : ''}</span>
                                    <span class="audit-time">${formatDateTime(audit.createdAt)}</span>
                                  </div>
                                  <div style="color:#595959;">
                                    ${audit.handlerName || audit.handlerId} (${ROLES[audit.handlerRole]?.name || audit.handlerRole || ''})
                                    ${audit.result ? ` - ${audit.result}` : ''}
                                    ${audit.remark ? html`<div style="font-size:12px;color:#8c8c8c;margin-top:4px;">备注: ${audit.remark}</div>` : ''}
                                  </div>
                                </div>
                              `
                            )}
                        ${this.batchAuditNotes.map(
                              (note) => html`
                                <div class="audit-item" style="border-left:3px solid #faad14;">
                                  <div class="audit-header">
                                    <span>${note.noteType || '审计备注'}</span>
                                    <span class="audit-time">${formatDateTime(note.createdAt)}</span>
                                  </div>
                                  <div style="color:#595959;">
                                    ${note.content}
                                    ${note.createdBy ? html`<span style="color:#8c8c8c;"> - ${note.createdBy}</span>` : ''}
                                  </div>
                                </div>
                              `
                            )}
                      </div>
                    `
                  : ''}
              </div>
            `
          : html`
              <div class="empty-state">
                <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" style="opacity:0.3;margin-bottom:16px;">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                  <polyline points="14,2 14,8 20,8"></polyline>
                  <line x1="16" y1="13" x2="8" y2="13"></line>
                  <line x1="16" y1="17" x2="8" y2="17"></line>
                </svg>
                <p>请从左侧选择一个批次查看处理结果</p>
              </div>
            `}
      </div>
    `;
  }
}

customElements.define('batch-results', BatchResults);
