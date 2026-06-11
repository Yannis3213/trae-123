import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { STATUS_LABELS, WARNING_LABELS } from '../types/inspection';
import type {
  Inspection,
  FilterParams,
  InspectionStatus,
  WarningStatus,
  PageResult,
} from '../types/inspection';
import './status-badge';
import './warning-badge';

interface ColumnConfig {
  key: string;
  label: string;
  width?: string;
  render?: (item: Inspection) => unknown;
}

@customElement('inspection-list')
export class InspectionList extends LitElement {
  @property({ type: Array })
  columns: ColumnConfig[] = [];

  @property({ type: Array })
  statusOptions: InspectionStatus[] = [];

  @property({ type: Boolean })
  showWarningFilter = false;

  @property({ type: Boolean })
  showDateFilter = true;

  @property({ type: Boolean })
  showBatchSelect = false;

  @property({ type: Boolean })
  showPigHouseFilter = true;

  @property({ type: String })
  emptyText = '暂无数据';

  @property({ type: Object })
  data: PageResult<Inspection> | null = null;

  @property({ type: Boolean })
  loading = false;

  @state()
  private filters: FilterParams = {};

  @state()
  private selectedIds: Set<string> = new Set();

  @state()
  private page = 1;

  @state()
  private pageSize = 10;

  @state()
  private pigHouseNo = '';

  @state()
  private startDate = '';

  @state()
  private endDate = '';

  @state()
  private selectedStatuses: InspectionStatus[] = [];

  @state()
  private selectedWarnings: WarningStatus[] = [];

  static override styles = css`
    .list-container {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .filter-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      padding: 16px;
      background: #f5f7fa;
      border-radius: 6px;
      align-items: center;
    }
    .filter-group {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .filter-label {
      font-size: 14px;
      color: #606266;
      white-space: nowrap;
    }
    .filter-input,
    .filter-select {
      padding: 6px 12px;
      border: 1px solid #dcdfe6;
      border-radius: 4px;
      font-size: 14px;
      outline: none;
      background: #fff;
    }
    .filter-input:focus,
    .filter-select:focus {
      border-color: #409eff;
    }
    .checkbox-group {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }
    .checkbox-item {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 14px;
      color: #606266;
      cursor: pointer;
    }
    .btn {
      padding: 6px 16px;
      border-radius: 4px;
      border: none;
      cursor: pointer;
      font-size: 14px;
      transition: all 0.3s;
    }
    .btn-primary {
      background: #409eff;
      color: #fff;
    }
    .btn-primary:hover {
      background: #66b1ff;
    }
    .btn-default {
      background: #fff;
      border: 1px solid #dcdfe6;
      color: #606266;
    }
    .btn-default:hover {
      border-color: #409eff;
      color: #409eff;
    }
    .batch-bar {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      background: #ecf5ff;
      border-radius: 6px;
    }
    .batch-info {
      font-size: 14px;
      color: #606266;
    }
    .batch-info strong {
      color: #409eff;
    }
    .table-wrapper {
      overflow-x: auto;
      border: 1px solid #ebeef5;
      border-radius: 6px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      background: #fff;
    }
    thead {
      background: #f5f7fa;
    }
    th {
      padding: 12px 16px;
      text-align: left;
      font-weight: 500;
      color: #606266;
      font-size: 14px;
      border-bottom: 1px solid #ebeef5;
      white-space: nowrap;
    }
    td {
      padding: 12px 16px;
      border-bottom: 1px solid #ebeef5;
      font-size: 14px;
      color: #303133;
    }
    tr:hover {
      background: #f5f7fa;
    }
    .checkbox-cell {
      width: 40px;
      text-align: center;
    }
    input[type="checkbox"] {
      cursor: pointer;
      width: 16px;
      height: 16px;
    }
    .link {
      color: #409eff;
      cursor: pointer;
      text-decoration: none;
    }
    .link:hover {
      text-decoration: underline;
    }
    .pagination {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 12px;
      padding: 16px 0;
    }
    .page-info {
      font-size: 14px;
      color: #606266;
    }
    .page-btn {
      padding: 6px 12px;
      border: 1px solid #dcdfe6;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 14px;
    }
    .page-btn:disabled {
      cursor: not-allowed;
      opacity: 0.6;
    }
    .page-btn:hover:not(:disabled) {
      border-color: #409eff;
      color: #409eff;
    }
    .empty-state {
      padding: 60px 0;
      text-align: center;
      color: #909399;
      font-size: 14px;
    }
    .loading {
      padding: 40px 0;
      text-align: center;
      color: #909399;
    }
    .spinner {
      display: inline-block;
      width: 32px;
      height: 32px;
      border: 3px solid #ebeef5;
      border-top-color: #409eff;
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `;

  override render() {
    return html`
      <div class="list-container">
        <div class="filter-bar">
          ${this.renderFilters()}
          <button class="btn btn-primary" @click="${this.handleSearch}">
            搜索
          </button>
          <button class="btn btn-default" @click="${this.handleReset}">
            重置
          </button>
        </div>

        ${this.showBatchSelect && this.selectedIds.size > 0
          ? html`
              <div class="batch-bar">
                <span class="batch-info">
                  已选择 <strong>${this.selectedIds.size}</strong> 项
                </span>
                <slot name="batch-actions"></slot>
                <button class="btn btn-default" @click="${this.clearSelection}">
                  取消选择
                </button>
              </div>
            `
          : ''}

        <div class="table-wrapper">
          ${this.loading
            ? html`
                <div class="loading">
                  <div class="spinner"></div>
                  <div>加载中...</div>
                </div>
              `
            : this.data && this.data.list.length > 0
            ? html`
                <table>
                  <thead>
                    <tr>
                      ${this.showBatchSelect
                        ? html`
                            <th class="checkbox-cell">
                              <input
                                type="checkbox"
                                .checked="${this.isAllSelected()}"
                                @change="${this.handleSelectAll}"
                              />
                            </th>
                          `
                        : ''}
                      ${this.columns.map(
                        (col) => html`
                          <th style="${col.width ? `width: ${col.width}` : ''}">
                            ${col.label}
                          </th>
                        `
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    ${this.data.list.map(
                      (item) => html`
                        <tr>
                          ${this.showBatchSelect
                            ? html`
                                <td class="checkbox-cell">
                                  <input
                                    type="checkbox"
                                    .checked="${this.selectedIds.has(item.id)}"
                                    @change="${(e: Event) =>
                                      this.handleSelectItem(e, item.id)}"
                                  />
                                </td>
                              `
                            : ''}
                          ${this.columns.map((col) =>
                            this.renderCell(item, col)
                          )}
                        </tr>
                      `
                    )}
                  </tbody>
                </table>
              `
            : html`
                <div class="empty-state">${this.emptyText}</div>
              `}
        </div>

        ${this.data && this.data.total > 0
          ? html`
              <div class="pagination">
                <span class="page-info">
                  共 ${this.data.total} 条，第 ${this.page} /
                  ${Math.ceil(this.data.total / this.pageSize)} 页
                </span>
                <button
                  class="page-btn"
                  .disabled="${this.page <= 1}"
                  @click="${() => this.handlePageChange(this.page - 1)}"
                >
                  上一页
                </button>
                <button
                  class="page-btn"
                  .disabled="${this.page >=
                  Math.ceil(this.data.total / this.pageSize)}"
                  @click="${() => this.handlePageChange(this.page + 1)}"
                >
                  下一页
                </button>
              </div>
            `
          : ''}
      </div>
    `;
  }

  private renderFilters() {
    return html`
      ${this.statusOptions.length > 0
        ? html`
            <div class="filter-group">
              <span class="filter-label">状态：</span>
              <div class="checkbox-group">
                ${this.statusOptions.map(
                  (status) => html`
                    <label class="checkbox-item">
                      <input
                        type="checkbox"
                        .checked="${this.selectedStatuses.includes(status)}"
                        @change="${(e: Event) =>
                          this.handleStatusChange(e, status)}"
                      />
                      ${STATUS_LABELS[status]}
                    </label>
                  `
                )}
              </div>
            </div>
          `
        : ''}

      ${this.showWarningFilter
        ? html`
            <div class="filter-group">
              <span class="filter-label">预警：</span>
              <div class="checkbox-group">
                ${(['正常', '临期', '逾期'] as WarningStatus[]).map(
                  (type) => html`
                    <label class="checkbox-item">
                      <input
                        type="checkbox"
                        .checked="${this.selectedWarnings.includes(type)}"
                        @change="${(e: Event) =>
                          this.handleWarningChange(e, type)}"
                      />
                      ${WARNING_LABELS[type]}
                    </label>
                  `
                )}
              </div>
            </div>
          `
        : ''}

      ${this.showPigHouseFilter
        ? html`
            <div class="filter-group">
              <span class="filter-label">猪舍编号：</span>
              <input
                type="text"
                class="filter-input"
                placeholder="请输入猪舍编号"
                .value="${this.pigHouseNo}"
                @input="${(e: Event) => {
                  const target = e.target as HTMLInputElement;
                  this.pigHouseNo = target.value;
                }}"
              />
            </div>
          `
        : ''}

      ${this.showDateFilter
        ? html`
            <div class="filter-group">
              <span class="filter-label">日期范围：</span>
              <input
                type="date"
                class="filter-input"
                .value="${this.startDate}"
                @input="${(e: Event) => {
                  const target = e.target as HTMLInputElement;
                  this.startDate = target.value;
                }}"
              />
              <span>至</span>
              <input
                type="date"
                class="filter-input"
                .value="${this.endDate}"
                @input="${(e: Event) => {
                  const target = e.target as HTMLInputElement;
                  this.endDate = target.value;
                }}"
              />
            </div>
          `
        : ''}
    `;
  }

  private renderCell(item: Inspection, col: ColumnConfig) {
    if (col.key === 'status') {
      return html`<td><status-badge status="${item.status}"></status-badge></td>`;
    }
    if (col.key === 'warningStatus') {
      return html`<td><warning-badge type="${item.warningStatus}"></warning-badge></td>`;
    }
    if (col.key === 'inspectionNo') {
      return html`
        <td>
          <a class="link" @click="${() => this.handleViewDetail(item.id)}">
            ${item.inspectionNo}
          </a>
        </td>
      `;
    }
    if (col.render) {
      return html`<td>${col.render(item)}</td>`;
    }
    const value = (item as Record<string, unknown>)[col.key];
    return html`<td>${value ?? '-'}</td>`;
  }

  private isAllSelected() {
    if (!this.data || this.data.list.length === 0) return false;
    return this.data.list.every((item) => this.selectedIds.has(item.id));
  }

  private handleSelectAll(e: Event) {
    const target = e.target as HTMLInputElement;
    if (!this.data) return;

    if (target.checked) {
      this.data.list.forEach((item) => this.selectedIds.add(item.id));
    } else {
      this.data.list.forEach((item) => this.selectedIds.delete(item.id));
    }
    this.selectedIds = new Set(this.selectedIds);
    this.emitSelectionChange();
  }

  private handleSelectItem(e: Event, id: string) {
    const target = e.target as HTMLInputElement;
    if (target.checked) {
      this.selectedIds.add(id);
    } else {
      this.selectedIds.delete(id);
    }
    this.selectedIds = new Set(this.selectedIds);
    this.emitSelectionChange();
  }

  private handleStatusChange(e: Event, status: InspectionStatus) {
    const target = e.target as HTMLInputElement;
    if (target.checked) {
      this.selectedStatuses = [...this.selectedStatuses, status];
    } else {
      this.selectedStatuses = this.selectedStatuses.filter((s) => s !== status);
    }
  }

  private handleWarningChange(e: Event, type: WarningStatus) {
    const target = e.target as HTMLInputElement;
    if (target.checked) {
      this.selectedWarnings = [...this.selectedWarnings, type];
    } else {
      this.selectedWarnings = this.selectedWarnings.filter((w) => w !== type);
    }
  }

  private handleSearch() {
    this.filters = {
      status: this.selectedStatuses.length > 0 ? this.selectedStatuses : undefined,
      warningStatus: this.selectedWarnings.length > 0 ? this.selectedWarnings : undefined,
      barnNo: this.pigHouseNo || undefined,
      pigHouseNo: this.pigHouseNo || undefined,
      startDate: this.startDate || undefined,
      endDate: this.endDate || undefined,
    };
    this.page = 1;
    this.dispatchEvent(
      new CustomEvent('search', {
        detail: { filters: this.filters, page: this.page, pageSize: this.pageSize },
      })
    );
  }

  private handleReset() {
    this.selectedStatuses = [];
    this.selectedWarnings = [];
    this.pigHouseNo = '';
    this.startDate = '';
    this.endDate = '';
    this.filters = {};
    this.page = 1;
    this.dispatchEvent(
      new CustomEvent('search', {
        detail: { filters: {}, page: this.page, pageSize: this.pageSize },
      })
    );
  }

  private handlePageChange(newPage: number) {
    this.page = newPage;
    this.dispatchEvent(
      new CustomEvent('search', {
        detail: { filters: this.filters, page: this.page, pageSize: this.pageSize },
      })
    );
  }

  private handleViewDetail(id: string) {
    this.dispatchEvent(new CustomEvent('view-detail', { detail: { id } }));
  }

  private clearSelection() {
    this.selectedIds = new Set();
    this.emitSelectionChange();
  }

  private emitSelectionChange() {
    this.dispatchEvent(
      new CustomEvent('selection-change', {
        detail: { ids: Array.from(this.selectedIds) },
      })
    );
  }

  public clearSelectedIds() {
    this.selectedIds = new Set();
  }

  public refresh() {
    this.dispatchEvent(
      new CustomEvent('search', {
        detail: { filters: this.filters, page: this.page, pageSize: this.pageSize },
      })
    );
  }
}
