import { html, css, LitElement } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { reportsApi } from '../services/api';
import { authStore } from '../store/auth';
import { formatDate, getStatusText, getStatusClass } from '../utils/format';
import type { ProgressReport, PaginatedResponse } from '../types';
import '../styles/global.css';

@customElement('report-list')
export class ReportList extends LitElement {
  @property({ type: String })
  businessLine: string = 'registration';

  @state()
  private reports: ProgressReport[] = [];

  @state()
  private total = 0;

  @state()
  private page = 1;

  @state()
  private pageSize = 20;

  @state()
  private loading = false;

  @state()
  private error = '';

  @state()
  private statusFilter = '';

  @state()
  private keyword = '';

  @state()
  private selectedIds: Set<number> = new Set();

  @state()
  private batchLoading = false;

  static styles = css`
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
    }

    .page-title {
      font-size: 20px;
      font-weight: 600;
      color: #1a1a1a;
    }

    .toolbar {
      display: flex;
      gap: 12px;
      margin-bottom: 16px;
      flex-wrap: wrap;
      align-items: center;
    }

    .search-input {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 14px;
      width: 240px;
    }

    .status-select {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 14px;
      background: #fff;
    }

    .btn {
      padding: 8px 16px;
      font-size: 14px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      cursor: pointer;
      background: #fff;
    }

    .btn-primary {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }

    .btn-primary:hover {
      background: #40a9ff;
    }

    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .table-container {
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
      overflow: hidden;
    }

    .table {
      width: 100%;
      border-collapse: collapse;
    }

    .table th,
    .table td {
      padding: 12px 16px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
      font-size: 14px;
    }

    .table th {
      background: #fafafa;
      font-weight: 600;
      color: #333;
    }

    .table tbody tr:hover {
      background: #f5f5f5;
    }

    .status-tag {
      display: inline-block;
      padding: 2px 8px;
      font-size: 12px;
      border-radius: 4px;
      font-weight: 500;
    }

    .status-pending {
      background: #e6f7ff;
      color: #1890ff;
    }

    .status-reviewed {
      background: #f6ffed;
      color: #52c41a;
    }

    .status-archived {
      background: #f0f0f0;
      color: #666;
    }

    .status-synced {
      background: #e6fffb;
      color: #13c2c2;
    }

    .status-correction {
      background: #fff7e6;
      color: #fa8c16;
    }

    .overdue-badge {
      display: inline-block;
      padding: 2px 6px;
      font-size: 11px;
      border-radius: 3px;
      background: #fff1f0;
      color: #ff4d4f;
      margin-left: 6px;
    }

    .action-link {
      color: #1890ff;
      cursor: pointer;
      margin-right: 12px;
      font-size: 13px;
    }

    .action-link:hover {
      text-decoration: underline;
    }

    .pagination {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 8px;
      margin-top: 16px;
      padding: 0 16px;
    }

    .pagination button {
      padding: 4px 12px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
    }

    .pagination button:hover:not(:disabled) {
      color: #1890ff;
      border-color: #1890ff;
    }

    .pagination button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .pagination-info {
      color: #666;
      font-size: 14px;
    }

    .loading,
    .empty {
      text-align: center;
      padding: 48px;
      color: #999;
    }

    .error {
      background: #fff2f0;
      border: 1px solid #ffccc7;
      color: #cf1322;
      padding: 12px 16px;
      border-radius: 4px;
      margin-bottom: 16px;
    }

    .checkbox-cell {
      width: 40px;
    }

    .batch-bar {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      background: #e6f7ff;
      border-bottom: 1px solid #91d5ff;
    }

    .batch-info {
      font-size: 14px;
      color: #0050b3;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    this.loadReports();
  }

  updated(changedProperties: Map<string, unknown>) {
    if (changedProperties.has('businessLine')) {
      this.page = 1;
      this.selectedIds = new Set();
      this.loadReports();
    }
  }

  private async loadReports() {
    this.loading = true;
    this.error = '';
    try {
      const params: Record<string, string | number | undefined> = {
        page: this.page,
        page_size: this.pageSize,
      };
      if (this.statusFilter) {
        params.status = this.statusFilter;
      }
      if (this.businessLine && this.businessLine !== 'all') {
        params.business_line = this.businessLine;
      }
      if (this.keyword) {
        params.keyword = this.keyword;
      }
      const response: PaginatedResponse<ProgressReport> = await reportsApi.list(params);
      this.reports = response.items;
      this.total = response.total;
    } catch (err) {
      this.error = err instanceof Error ? err.message : '加载失败';
    } finally {
      this.loading = false;
    }
  }

  private handleSearch(e: Event) {
    const target = e.target as HTMLInputElement;
    this.keyword = target.value;
    this.page = 1;
    this.loadReports();
  }

  private handleStatusChange(e: Event) {
    const target = e.target as HTMLSelectElement;
    this.statusFilter = target.value;
    this.page = 1;
    this.loadReports();
  }

  private handleViewDetail(id: number) {
    this.dispatchEvent(new CustomEvent('view-detail', { detail: { id } }));
  }

  private handleEdit(id: number) {
    this.dispatchEvent(new CustomEvent('edit-report', { detail: { id } }));
  }

  private handleCreate() {
    this.dispatchEvent(new CustomEvent('create-report'));
  }

  private toggleSelectAll() {
    if (this.selectedIds.size === this.reports.length) {
      this.selectedIds = new Set();
    } else {
      this.selectedIds = new Set(this.reports.map((r) => r.id));
    }
    this.requestUpdate();
  }

  private toggleSelect(id: number, e: Event) {
    e.stopPropagation();
    const newSet = new Set(this.selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    this.selectedIds = newSet;
    this.requestUpdate();
  }

  private async handleBatchArchive() {
    if (this.selectedIds.size === 0) return;
    this.batchLoading = true;
    try {
      const ids = Array.from(this.selectedIds);
      await reportsApi.batchArchive(ids, '批量归档');
      alert(`成功归档 ${ids.length} 份报告`);
      this.selectedIds = new Set();
      this.loadReports();
    } catch (err) {
      alert(err instanceof Error ? err.message : '批量归档失败');
    } finally {
      this.batchLoading = false;
    }
  }

  private changePage(delta: number) {
    this.page += delta;
    this.loadReports();
  }

  private get canCreate(): boolean {
    return authStore.canCreateReport() && this.businessLine === 'registration';
  }

  private get canBatchArchive(): boolean {
    return (
      authStore.getRole() === 'review_chief' &&
      (this.businessLine === 'archiving' || this.businessLine === 'all')
    );
  }

  render() {
    const totalPages = Math.ceil(this.total / this.pageSize);

    return html`
      <div class="page-header">
        <h2 class="page-title">进度报告列表</h2>
        ${this.canCreate
          ? html`
              <button class="btn btn-primary" @click=${this.handleCreate}>
                + 新建报告
              </button>
            `
          : ''}
      </div>

      <div class="toolbar">
        <input
          type="text"
          class="search-input"
          placeholder="搜索项目名称或报告编号..."
          .value=${this.keyword}
          @input=${this.handleSearch}
        />
        <select
          class="status-select"
          .value=${this.statusFilter}
          @change=${this.handleStatusChange}
        >
          <option value="">全部状态</option>
          <option value="pending_review">待审核</option>
          <option value="reviewed">审核通过</option>
          <option value="archived">已归档</option>
          <option value="synced">已同步</option>
          <option value="correction_required">需补正</option>
        </select>
      </div>

      ${this.error ? html`<div class="error">${this.error}</div>` : ''}

      ${this.canBatchArchive && this.selectedIds.size > 0
        ? html`
            <div class="batch-bar">
              <span class="batch-info">已选择 ${this.selectedIds.size} 项</span>
              <button
                class="btn btn-primary btn-sm"
                @click=${this.handleBatchArchive}
                ?disabled=${this.batchLoading}
              >
                ${this.batchLoading ? '归档中...' : '批量归档'}
              </button>
            </div>
          `
        : ''}

      <div class="table-container">
        ${this.loading
          ? html`<div class="loading">加载中...</div>`
          : this.reports.length === 0
          ? html`<div class="empty">暂无数据</div>`
          : html`
              <table class="table">
                <thead>
                  <tr>
                    ${this.canBatchArchive
                      ? html`
                          <th class="checkbox-cell">
                            <input
                              type="checkbox"
                              ?checked=${this.selectedIds.size ===
                                this.reports.length && this.reports.length > 0}
                              @change=${this.toggleSelectAll}
                            />
                          </th>
                        `
                      : ''}
                    <th>报告编号</th>
                    <th>项目名称</th>
                    <th>报告期</th>
                    <th>状态</th>
                    <th>创建时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  ${this.reports.map(
                    (report) => html`
                      <tr @click=${() => this.handleViewDetail(report.id)}>
                        ${this.canBatchArchive
                          ? html`
                              <td class="checkbox-cell" @click=${(e: Event) =>
                                e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  ?checked=${this.selectedIds.has(report.id)}
                                  @change=${(e: Event) =>
                                    this.toggleSelect(report.id, e)}
                                />
                              </td>
                            `
                          : ''}
                        <td>
                          ${report.report_no}
                          ${report.is_overdue
                            ? html`<span class="overdue-badge">逾期</span>`
                            : ''}
                        </td>
                        <td>${report.project_name}</td>
                        <td>${report.report_period}</td>
                        <td>
                          <span
                            class="status-tag ${getStatusClass(report.status)}"
                          >
                            ${getStatusText(report.status)}
                          </span>
                        </td>
                        <td>${formatDate(report.created_at)}</td>
                        <td @click=${(e: Event) => e.stopPropagation()}>
                          <span
                            class="action-link"
                            @click=${() => this.handleViewDetail(report.id)}
                          >
                            查看
                          </span>
                          ${authStore.canEditReport(report.status) &&
                          report.business_line === 'registration'
                            ? html`
                                <span
                                  class="action-link"
                                  @click=${() => this.handleEdit(report.id)}
                                >
                                  编辑
                                </span>
                              `
                            : ''}
                        </td>
                      </tr>
                    `
                  )}
                </tbody>
              </table>

              <div class="pagination">
                <span class="pagination-info">
                  共 ${this.total} 条
                </span>
                <button
                  @click=${() => this.changePage(-1)}
                  ?disabled=${this.page <= 1}
                >
                  上一页
                </button>
                <span class="pagination-info">
                  ${this.page} / ${totalPages || 1}
                </span>
                <button
                  @click=${() => this.changePage(1)}
                  ?disabled=${this.page >= totalPages}
                >
                  下一页
                </button>
              </div>
            `}
      </div>
    `;
  }
}
