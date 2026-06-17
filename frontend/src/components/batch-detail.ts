import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { apiClient } from '../api-client';
import type { BatchImport, BatchAction, BatchImportItem, BatchImportResult, User, Priority } from '../types';

@customElement('batch-detail')
export class BatchDetail extends LitElement {
  @property({ type: Boolean })
  open = false;

  @property({ type: Object })
  batch: BatchImport | null = null;

  @property({ type: Object })
  currentUser: User | null = null;

  @property({ type: Array })
  allUsers: User[] = [];

  @state()
  detail: BatchImportResult | null = null;

  @state()
  retryingId: string | null = null;

  @state()
  retryingAll = false;

  @state()
  error: string | null = null;

  @state()
  loading = false;

  static styles = css`
    :host { display: contents; }

    .modal-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.5);
      display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 24px;
    }
    .modal {
      background: white; border-radius: 16px; box-shadow: 0 20px 40px rgba(0,0,0,0.2);
      width: 100%; max-width: 900px; max-height: 90vh; display: flex; flex-direction: column; overflow: hidden;
    }
    .modal-header { padding: 20px 24px; border-bottom: 1px solid #f1f5f9; display: flex; align-items: center; justify-content: space-between; }
    .modal-title { font-size: 18px; font-weight: 600; display: flex; align-items: center; gap: 10px; }
    .modal-close { background: none; border: none; cursor: pointer; padding: 4px; border-radius: 6px; color: #94a3b8; display: flex; }
    .modal-close:hover { background: #f1f5f9; color: #1e293b; }
    .modal-body { padding: 0; overflow-y: auto; flex: 1; }
    .modal-footer { padding: 16px 24px; border-top: 1px solid #f1f5f9; display: flex; justify-content: flex-end; gap: 12px; background: #f8fafc; }

    .content { padding: 24px; }

    .summary-section {
      background: #f8fafc; border-radius: 12px; padding: 20px; margin-bottom: 24px; border: 1px solid #e2e8f0;
    }
    .summary-header {
      display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; flex-wrap: wrap; gap: 12px;
    }
    .batch-no { font-size: 16px; font-weight: 700; color: #1e293b; font-family: ui-monospace, monospace; }
    .meta-row {
      display: flex; gap: 20px; flex-wrap: wrap; font-size: 13px; color: #64748b; margin-bottom: 16px;
    }
    .meta-item { display: flex; align-items: center; gap: 6px; }
    .meta-label { color: #94a3b8; }

    .stats-grid {
      display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px;
    }
    .stat-card {
      text-align: center; padding: 12px 8px; border-radius: 10px; background: white; border: 1px solid #e2e8f0;
    }
    .stat-card.total { background: #f0fdfa; border-color: #99f6e4; }
    .stat-card.new { background: #ecfdf5; border-color: #6ee7b7; }
    .stat-card.overwrite { background: #eff6ff; border-color: #93c5fd; }
    .stat-card.conflict { background: #fffbeb; border-color: #fcd34d; }
    .stat-card.fail { background: #fef2f2; border-color: #fca5a5; }
    .stat-num { font-size: 22px; font-weight: 700; line-height: 1.2; }
    .stat-card.total .stat-num { color: #0f766e; }
    .stat-card.new .stat-num { color: #059669; }
    .stat-card.overwrite .stat-num { color: #2563eb; }
    .stat-card.conflict .stat-num { color: #d97706; }
    .stat-card.fail .stat-num { color: #dc2626; }
    .stat-label { font-size: 11px; color: #64748b; margin-top: 2px; font-weight: 500; }

    .rate-badge {
      padding: 4px 12px; border-radius: 999px; font-weight: 700; font-size: 14px;
    }
    .rate-badge.high { background: #d1fae5; color: #065f46; }
    .rate-badge.medium { background: #fef3c7; color: #92400e; }
    .rate-badge.low { background: #fee2e2; color: #991b1b; }

    .action-group {
      margin-bottom: 24px;
    }
    .group-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 12px 16px; border-radius: 8px; font-size: 14px; font-weight: 600; margin-bottom: 0;
    }
    .group-header.new { background: #d1fae5; color: #065f46; }
    .group-header.overwrite { background: #bfdbfe; color: #1e40af; }
    .group-header.conflict { background: #fde68a; color: #854d0e; }
    .group-header.fail { background: #fecaca; color: #991b1b; }

    .result-table {
      width: 100%; border-collapse: collapse; font-size: 12px;
      border-left: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;
      border-bottom: 1px solid #e2e8f0; border-radius: 0 0 8px 8px; overflow: hidden;
    }
    .result-table th {
      padding: 10px 12px; text-align: left; background: #f8fafc;
      border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569; font-size: 11px;
    }
    .result-table td {
      padding: 10px 12px; border-bottom: 1px solid #f1f5f9; color: #334155;
    }
    .result-table tr:last-child td { border-bottom: none; }

    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 7px 14px; border: 1px solid transparent; border-radius: 8px;
      font-weight: 500; font-size: 13px; cursor: pointer; transition: all 0.15s ease; white-space: nowrap;
    }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-primary { background: #0d9488; color: white; }
    .btn-primary:hover:not(:disabled) { background: #0f766e; }
    .btn-secondary { background: white; color: #1e293b; border-color: #e2e8f0; }
    .btn-secondary:hover:not(:disabled) { background: #f8fafc; }
    .btn-sm { padding: 4px 10px; font-size: 11px; border-radius: 6px; }
    .btn-outline-danger { background: white; color: #dc2626; border-color: #fecaca; }
    .btn-outline-danger:hover:not(:disabled) { background: #fef2f2; }

    .retry-btn {
      background: white; border: 1px solid #e2e8f0; padding: 4px 10px;
      border-radius: 6px; cursor: pointer; font-size: 11px; color: #1e293b;
      display: inline-flex; align-items: center; gap: 4px; font-weight: 500;
    }
    .retry-btn:hover { border-color: #0d9488; color: #0d9488; background: #f0fdfa; }
    .retry-btn:disabled { opacity: 0.5; cursor: not-allowed; }

    .error-box {
      background: #fef2f2; color: #991b1b; padding: 12px 16px; border-radius: 8px;
      font-size: 13px; border: 1px solid #fecaca; margin-bottom: 16px;
    }

    .empty {
      padding: 40px 24px; text-align: center; color: #94a3b8;
    }
    .empty-icon { width: 48px; height: 48px; color: #cbd5e1; margin: 0 auto 12px; }

    .loading {
      padding: 40px 24px; text-align: center; color: #64748b; font-size: 13px;
    }
    .spinner {
      width: 24px; height: 24px; border: 2px solid #e2e8f0; border-top-color: #0d9488;
      border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 12px;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    .badge {
      display: inline-flex; align-items: center; padding: 2px 8px;
      border-radius: 999px; font-size: 10px; font-weight: 600; line-height: 1.6;
    }
  `;

  async update(changedProps: Map<string, unknown>) {
    if ((changedProps.has('open') || changedProps.has('batch')) && this.open && this.batch) {
      this.loadDetail();
    }
    super.update(changedProps);
  }

  async loadDetail() {
    if (!this.batch) return;
    this.loading = true;
    this.error = null;
    try {
      this.detail = await apiClient.getBatchImport(this.batch.id);
    } catch (e) {
      this.error = e instanceof Error ? e.message : '加载详情失败';
      this.detail = null;
    } finally {
      this.loading = false;
    }
  }

  getRateClass(rate: number): string {
    if (rate >= 90) return 'high';
    if (rate >= 60) return 'medium';
    return 'low';
  }

  calcSuccessRate(b: BatchImport): number {
    return b.total_count > 0 ? (b.success_count / b.total_count) * 100 : 0;
  }

  getUserName(userId: string | null): string {
    if (!userId) return '';
    const user = this.allUsers.find(u => u.id === userId);
    return user?.display_name || '';
  }

  getActionLabel(action: BatchAction): string {
    const labels: Record<BatchAction, string> = {
      new: '新建成功',
      overwrite: '覆盖成功',
      conflict: '冲突跳过',
      fail: '导入失败',
    };
    return labels[action];
  }

  formatDateTime(dateStr?: string | null): string {
    if (!dateStr) return '';
    try {
      return new Date(dateStr).toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return '';
    }
  }

  parseRawData(item: BatchImportItem): Record<string, unknown> {
    try {
      return JSON.parse(item.raw_data || '{}');
    } catch {
      return {};
    }
  }

  getPriorityBadge(p: unknown) {
    const priority = p as Priority;
    if (priority === 'urgent') return html`<span class="badge" style="background:#fee2e2;color:#991b1b;">紧急</span>`;
    if (priority === 'high') return html`<span class="badge" style="background:#fef3c7;color:#92400e;">高</span>`;
    if (priority === 'medium') return html`<span class="badge" style="background:#ccfbf1;color:#0f766e;">中</span>`;
    if (priority === 'low') return html`<span class="badge" style="background:#f1f5f9;color:#475569;">低</span>`;
    return '-';
  }

  getItemsByAction(action: BatchAction): BatchImportItem[] {
    if (!this.detail) return [];
    return this.detail.items.filter(i => i.action === action);
  }

  close() {
    this.dispatchEvent(new CustomEvent('close'));
  }

  async handleRetryItem(itemId: string) {
    if (!this.detail || !this.currentUser) return;
    this.retryingId = itemId;
    this.error = null;
    try {
      this.detail = await apiClient.retryBatchItem(this.detail.batch.id, itemId, {
        operator_id: this.currentUser.id,
      });
      this.dispatchEvent(new CustomEvent('refreshed'));
    } catch (e) {
      this.error = e instanceof Error ? e.message : '重试失败';
    } finally {
      this.retryingId = null;
    }
  }

  async handleRetryAll() {
    if (!this.detail || !this.currentUser) return;
    this.retryingAll = true;
    this.error = null;
    try {
      this.detail = await apiClient.retryBatchAll(this.detail.batch.id, {
        operator_id: this.currentUser.id,
      });
      this.dispatchEvent(new CustomEvent('refreshed'));
    } catch (e) {
      this.error = e instanceof Error ? e.message : '重试失败';
    } finally {
      this.retryingAll = false;
    }
  }

  renderItemsGroup(action: BatchAction) {
    const items = this.getItemsByAction(action);
    if (items.length === 0) return nothing;

    return html`
      <div class="action-group">
        <div class="group-header ${action}">
          <span>${this.getActionLabel(action)} (${items.length})</span>
          ${action === 'fail'
            ? html`<button class="retry-btn" ?disabled=${this.retryingAll} @click=${this.handleRetryAll}>
                ${this.retryingAll ? '重试中...' : html`<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg> 重试全部`}
              </button>`
            : nothing}
        </div>
        <table class="result-table">
          <thead>
            <tr>
              <th style="width: 50px;">序号</th>
              <th>工单号</th>
              <th>客户名称</th>
              <th>联系方式</th>
              <th>服务类型</th>
              <th>优先级</th>
              <th>指派顾问</th>
              <th style="width: 60px; text-align: center;">覆盖</th>
              <th style="width: 72px; text-align: center;">重试次数</th>
              <th style="width: 150px;">最近重试时间</th>
              ${action === 'fail' ? html`<th style="width: 220px;">错误信息</th>` : nothing}
              ${action === 'fail' ? html`<th style="width: 80px;">操作</th>` : nothing}
            </tr>
          </thead>
          <tbody>
            ${items.map(item => {
              const raw = this.parseRawData(item);
              const assignedId = (raw.assigned_to as string) || (raw.consultant_id as string) || '';
              const consultantName = assignedId ? this.getUserName(assignedId) : '';
              const isOverwrite = raw.overwrite === true;
              const isRetried = item.status === 'retried';
              const retryCount = item.retry_count || 0;
              const lastRetry = item.last_retry_at
                ? new Date(item.last_retry_at.replace(' ', 'T')).toLocaleString('zh-CN', { hour12: false, minute: '2-digit', second: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit' })
                : '-';
              return html`
              <tr>
                <td style="color: #94a3b8;">${item.row_index + 1}</td>
                <td style="font-family: ui-monospace, monospace; color: #0d9488; font-weight: 500;">
                  ${isRetried ? html`<span style="display:inline-block;padding:1px 6px;border-radius:4px;background:#fef3c7;color:#92400e;font-size:10px;font-weight:600;margin-right:4px;vertical-align:middle;">重试</span>` : nothing}
                  ${item.ticket_no || (raw.ticket_no as string) || (item.ticket_id ? '#' + item.ticket_id : '-')}
                </td>
                <td>${(raw.customer_name as string) || '-'}</td>
                <td>${(raw.customer_contact as string) || '-'}</td>
                <td>${(raw.service_type as string) || '-'}</td>
                <td>${this.getPriorityBadge(raw.priority)}</td>
                <td>${consultantName || (assignedId ? 'ID: ' + assignedId : '-')}</td>
                <td style="text-align: center;">
                  ${isOverwrite
                    ? html`<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#dbeafe;color:#1e40af;font-size:10px;font-weight:600;">是</span>`
                    : html`<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#f1f5f9;color:#64748b;font-size:10px;font-weight:600;">否</span>`}
                </td>
                <td style="text-align: center;">
                  ${retryCount > 0
                    ? html`<span style="font-weight:600;color:${retryCount >= 2 ? '#991b1b' : '#0d9488'};">${retryCount}</span>`
                    : html`<span style="color:#cbd5e1;">0</span>`}
                </td>
                <td style="color: #64748b; font-size: 12px;">${lastRetry}</td>
                ${action === 'fail' ? html`<td style="color: #991b1b;">${item.error_message || '未知错误'}</td>` : nothing}
                ${action === 'fail'
                  ? html`<td>
                      <button class="retry-btn" ?disabled=${this.retryingId === item.id} @click=${() => this.handleRetryItem(item.id)}>
                        ${this.retryingId === item.id ? '...' : html`<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg> 重试`}
                      </button>
                    </td>`
                  : nothing}
              </tr>
            `})}
          </tbody>
        </table>
      </div>
    `;
  }

  render() {
    if (!this.open) return nothing;

    if (!this.batch) {
      return html`
        <div class="modal-overlay" @click=${(e: MouseEvent) => { if (e.target === e.currentTarget) this.close(); }}>
          <div class="modal">
            <div class="modal-body">
              <div class="empty">
                <svg class="empty-icon icon" viewBox="0 0 24 24"><path d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"></path></svg>
                <div>无批次数据</div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (this.loading && !this.detail) {
      return html`
        <div class="modal-overlay" @click=${(e: MouseEvent) => { if (e.target === e.currentTarget) this.close(); }}>
          <div class="modal">
            <div class="modal-header">
              <div class="modal-title">
                <svg class="icon icon-md" style="color: #0d9488;" viewBox="0 0 24 24"><path d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"></path></svg>
                批次导入详情
              </div>
              <button class="modal-close" @click=${this.close}>
                <svg class="icon icon-md" viewBox="0 0 24 24"><path d="M6 18L18 6M6 6l12 12"></path></svg>
              </button>
            </div>
            <div class="modal-body">
              <div class="loading">
                <div class="spinner"></div>
                加载中...
              </div>
            </div>
          </div>
        </div>
      `;
    }

    const b = this.detail?.batch || this.batch;
    const successRate = this.calcSuccessRate(b);
    const importedByName = this.getUserName(b.imported_by);

    return html`
      <div class="modal-overlay" @click=${(e: MouseEvent) => { if (e.target === e.currentTarget) this.close(); }}>
        <div class="modal">
          <div class="modal-header">
            <div class="modal-title">
              <svg class="icon icon-md" style="color: #0d9488;" viewBox="0 0 24 24"><path d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"></path></svg>
              批次导入详情
            </div>
            <button class="modal-close" @click=${this.close}>
              <svg class="icon icon-md" viewBox="0 0 24 24"><path d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
          </div>
          <div class="modal-body">
            <div class="content">
              ${this.error ? html`<div class="error-box">${this.error}</div>` : nothing}

              <div class="summary-section">
                <div class="summary-header">
                  <span class="batch-no">${b.batch_no}</span>
                  <span class="rate-badge ${this.getRateClass(successRate)}">${successRate.toFixed(1)}% 成功率</span>
                </div>
                <div class="meta-row">
                  <span class="meta-item">
                    <span class="meta-label">导入人:</span>
                    <span style="color: #1e293b; font-weight: 500;">${importedByName || (b.imported_by ? 'ID: ' + b.imported_by : '-')}</span>
                  </span>
                  <span class="meta-item">
                    <span class="meta-label">导入时间:</span>
                    <span style="color: #1e293b; font-weight: 500;">${this.formatDateTime(b.imported_at)}</span>
                  </span>
                  <span class="meta-item">
                    <span class="meta-label">文件名:</span>
                    <span style="color: #1e293b; font-weight: 500; font-family: ui-monospace, monospace;">${b.file_name || '-'}</span>
                  </span>
                </div>
                <div class="stats-grid">
                  <div class="stat-card total">
                    <div class="stat-num">${b.total_count}</div>
                    <div class="stat-label">总条数</div>
                  </div>
                  <div class="stat-card new">
                    <div class="stat-num">${b.new_count}</div>
                    <div class="stat-label">新建</div>
                  </div>
                  <div class="stat-card overwrite">
                    <div class="stat-num">${b.overwrite_count}</div>
                    <div class="stat-label">覆盖</div>
                  </div>
                  <div class="stat-card conflict">
                    <div class="stat-num">${b.conflict_count}</div>
                    <div class="stat-label">冲突</div>
                  </div>
                  <div class="stat-card fail">
                    <div class="stat-num">${b.fail_count}</div>
                    <div class="stat-label">失败</div>
                  </div>
                  <div class="stat-card" style="background: #f0fdfa; border-color: #99f6e4;">
                    <div class="stat-num" style="color: #0f766e;">${b.new_count + b.overwrite_count}</div>
                    <div class="stat-label">成功合计</div>
                  </div>
                </div>
              </div>

              ${this.renderItemsGroup('new')}
              ${this.renderItemsGroup('overwrite')}
              ${this.renderItemsGroup('conflict')}
              ${this.renderItemsGroup('fail')}
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" @click=${this.close}>关闭</button>
          </div>
        </div>
      </div>
    `;
  }
}
