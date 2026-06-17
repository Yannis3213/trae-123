import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { authStore } from '../context/auth-context';
import { ledgerApi } from '../services/order-api';
import type { OfflineLedger, BatchDetailResponse, ServiceOrder, ImportDiff, ImportDuplicate } from '../types';
import { formatDateTime } from '../utils/format';

@customElement('offline-ledger')
export class OfflineLedgerPage extends LitElement {
  @state() private authUser = authStore.getUser();

  @state() private ledgers: OfflineLedger[] = [];
  @state() private total = 0;
  @state() private page = 1;
  @state() private pageSize = 10;
  @state() private loading = false;
  @state() private searchBatchNo = '';
  @state() private filterSource = '';

  @state() private showDetail = false;
  @state() private detailLoading = false;
  @state() private detailData: BatchDetailResponse | null = null;

  @state() private detailTab: 'orders' | 'diffs' | 'duplicates' = 'orders';

  private sources = [
    { value: '', label: '全部来源' },
    { value: 'batch_import', label: '系统批量导入' },
    { value: 'manual', label: '手工录入' },
    { value: 'third_party', label: '第三方对接' },
    { value: 'excel', label: 'Excel导入' },
  ];

  private fieldLabels: Record<string, string> = {
    plate_number: '车牌号',
    owner_name: '车主姓名',
    owner_phone: '联系电话',
    vehicle_model: '车型',
    mileage: '里程数',
    service_type: '保养类型',
    package_name: '套餐名称',
    service_date: '服务日期',
  };

  connectedCallback() {
    super.connectedCallback();
    this.loadLedgers();
  }

  static styles = css`
    :host { display: block; }
    .page-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; }
    .page-title { font-size: 20px; font-weight: 600; color: #1e293b; }
    .toolbar { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
    .search-input {
      flex: 1; min-width: 200px; max-width: 300px;
      padding: 8px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 6px; font-size: 13px;
    }
    .search-input:focus { outline: none; border-color: #3b82f6; }
    .form-select {
      padding: 8px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      font-size: 13px;
      background: white;
    }
    .form-select:focus { outline: none; border-color: #3b82f6; }
    .table-container {
      background: white; border-radius: 8px; box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05); overflow: hidden; }
    table { width: 100%; border-collapse: collapse; }
    th {
      text-align: left; padding: 12px 16px;
      font-size: 12px; font-weight: 600; color: #64748b;
      text-transform: uppercase; letter-spacing: 0.5px;
      border-bottom: 2px solid #e2e8f0; background: #f8fafc;
    }
    td { padding: 12px 16px; font-size: 13px; border-bottom: 1px solid #f1f5f9; }
    tr:hover td { background: #f8fafc; }
    .batch-no { font-weight: 500; color: #1e3a8a; font-family: monospace; cursor: pointer; }
    .batch-no:hover { text-decoration: underline; }
    .stat-pill {
      display: inline-flex; align-items: center;
      padding: 2px 8px; border-radius: 9999px;
      font-size: 11px; font-weight: 500;
    }
    .stat-success { background: #d1fae5; color: #065f46; }
    .stat-warning { background: #fef3c7; color: #92400e; }
    .stat-danger { background: #fee2e2; color: #991b1b; }
    .stat-info { background: #dbeafe; color: #1e40af; }
    .source-tag {
      display: inline-block; padding: 2px 8px; border-radius: 4px;
      font-size: 11px; font-weight: 500; background: #f1f5f9; color: #475569;
    }
    .pagination {
      display: flex; align-items: center; justify-content: space-between;
      padding: 16px; border-top: 1px solid #f1f5f9;
    }
    .pagination-info { font-size: 13px; color: #64748b; }
    .pagination-buttons { display: flex; gap: 8px; }
    .page-btn {
      padding: 6px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      background: white;
      font-size: 12px;
      cursor: pointer;
    }
    .page-btn:hover { background: #f1f5f9; }
    .page-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .empty-state { text-align: center; padding: 48px; color: #94a3b8; }
    .empty-icon { font-size: 48px; margin-bottom: 12px; opacity: 0.5; }
    .view-btn {
      padding: 4px 10px;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
      background: white;
      font-size: 12px;
      cursor: pointer;
      color: #3b82f6;
    }
    .view-btn:hover { background: #eff6ff; border-color: #bfdbfe; }

    .drawer-mask {
      position: fixed; inset: 0; background: rgba(0,0,0,0.3);
      z-index: 999; opacity: 0; pointer-events: none;
      transition: opacity 200ms ease;
    }
    .drawer-mask.open { opacity: 1; pointer-events: auto; }

    .detail-drawer {
      position: fixed; top: 0; right: 0; width: 560px; height: 100vh;
      background: white; box-shadow: -4px 0 20px rgba(0,0,0,0.1);
      z-index: 1000; transform: translateX(100%); transition: transform 200ms ease;
      display: flex; flex-direction: column;
    }
    .detail-drawer.open { transform: translateX(0); }
    .drawer-header {
      padding: 16px 20px; border-bottom: 1px solid #f1f5f9;
      display: flex; align-items: center; justify-content: space-between;
      flex-shrink: 0;
    }
    .drawer-title { font-size: 16px; font-weight: 600; color: #1e293b; }
    .drawer-close {
      background: none; border: none; font-size: 20px; cursor: pointer;
      color: #64748b; padding: 4px; line-height: 1;
    }
    .drawer-body { flex: 1; padding: 20px; overflow-y: auto; }
    .section-title {
      font-size: 14px; font-weight: 600; color: #1e293b;
      margin-bottom: 12px; margin-top: 20px;
      display: flex; align-items: center; gap: 8px;
    }
    .section-title::before {
      content: ''; width: 3px; height: 14px; background: #1e3a8a; border-radius: 2px;
    }
    .section-title:first-child { margin-top: 0; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .info-item { display: flex; flex-direction: column; gap: 4px; }
    .info-label { font-size: 12px; color: #94a3b8; }
    .info-value { font-size: 13px; color: #1e293b; font-weight: 500; }

    .tabs { display: flex; gap: 4px; border-bottom: 2px solid #e2e8f0; margin: 16px 0; }
    .tab-item {
      padding: 8px 16px; font-size: 13px; font-weight: 500;
      color: #64748b; cursor: pointer; border-bottom: 2px solid transparent;
      margin-bottom: -2px;
    }
    .tab-item.active { color: #1e3a8a; border-bottom-color: #1e3a8a; }
    .tab-item:hover { color: #1e3a8a; }

    .diff-item, .duplicate-item, .order-item {
      padding: 12px; background: #f8fafc; border-radius: 6px; margin-bottom: 8px;
      font-size: 12px; border: 1px solid #e2e8f0;
    }
    .diff-head, .dup-head, .order-head {
      display: flex; justify-content: space-between; align-items: center;
      margin-bottom: 8px;
    }
    .diff-order, .dup-order, .order-no {
      font-weight: 600; color: #1e293b; font-family: monospace;
    }
    .diff-field { font-weight: 500; color: #8b5cf6; margin-bottom: 4px; }
    .diff-values { color: #64748b; }
    .diff-old { color: #ef4444; text-decoration: line-through; }
    .diff-new { color: #10b981; font-weight: 500; }
    .dup-reason { color: #dc2626; background: #fef2f2; padding: 4px 8px; border-radius: 4px; }
    .order-plate { color: #3b82f6; }
    .order-owner { color: #64748b; margin-left: 8px; }
    .loading { display: flex; align-items: center; justify-content: center; padding: 48px; color: #94a3b8; }

    .stats-row { display: flex; gap: 12px; flex-wrap: wrap; }
    .stat-card {
      flex: 1; min-width: 80px;
      padding: 12px; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0;
      text-align: center;
    }
    .stat-card-num { font-size: 20px; font-weight: 700; color: #1e293b; }
    .stat-card-label { font-size: 11px; color: #64748b; margin-top: 2px; }
    .sc-success .stat-card-num { color: #059669; }
    .sc-diff .stat-card-num { color: #7c3aed; }
    .sc-dup .stat-card-num { color: #d97706; }
    .sc-total .stat-card-num { color: #2563eb; }
  `;

  private async loadLedgers() {
    this.loading = true;
    try {
      const response = await ledgerApi.getList({
        page: this.page,
        page_size: this.pageSize,
        batch_no: this.searchBatchNo || undefined,
        source: this.filterSource || undefined,
      });
      this.ledgers = response.list;
      this.total = response.total;
    } catch (err) {
      console.error('Failed to load ledgers:', err);
    } finally {
      this.loading = false;
    }
  }

  private handleSearch = (e: Event) => {
    this.searchBatchNo = (e.target as HTMLInputElement).value;
  };

  private handleSourceChange(e: Event) {
    this.filterSource = (e.target as HTMLSelectElement).value;
    this.page = 1;
    this.loadLedgers();
  }

  private handlePageChange(delta: number) {
    this.page += delta;
    this.loadLedgers();
  }

  private getSourceLabel(source: string): string {
    const s = this.sources.find(s => s.value === source);
    return s?.label || source;
  }

  private async viewDetail(ledger: OfflineLedger) {
    this.showDetail = true;
    this.detailLoading = true;
    this.detailTab = 'orders';
    this.detailData = null;
    try {
      const data = await ledgerApi.getBatchDetail(ledger.batch_no);
      this.detailData = data;
    } catch (err) {
      console.error('Failed to load batch detail:', err);
    } finally {
      this.detailLoading = false;
    }
  }

  private closeDetail() {
    this.showDetail = false;
    this.detailData = null;
  }

  private getFieldLabel(field: string): string {
    return this.fieldLabels[field] || field;
  }

  private formatSize(sizeStr: string): string {
    const n = parseInt(sizeStr) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(2)} MB`;
  }

  render() {
    return html`
      <div class="drawer-mask ${this.showDetail ? 'open' : ''}" @click=${this.closeDetail}></div>
      <div class="detail-drawer ${this.showDetail ? 'open' : ''}">
        <div class="drawer-header">
          <span class="drawer-title">批次详情</span>
          <button class="drawer-close" @click=${this.closeDetail}>×</button>
        </div>
        <div class="drawer-body">
          ${this.detailLoading
            ? html`<div class="loading">加载中...</div>`
            : this.detailData
              ? this.renderDetailContent()
              : html`<div class="loading">暂无数据</div>`
          }
        </div>
      </div>

      <div class="page-header">
        <h1 class="page-title">线下台账</h1>
      </div>

      <div class="toolbar">
        <input
          type="text"
          class="search-input"
          placeholder="搜索批次号..."
          .value=${this.searchBatchNo}
          @input=${this.handleSearch}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key === 'Enter') {
              this.page = 1;
              this.loadLedgers();
            }
          }}
        />
        <select class="form-select" .value=${this.filterSource} @change=${this.handleSourceChange}>
          ${this.sources.map((s) => html`<option value=${s.value}>${s.label}</option>`)}
        </select>
        <div style="flex: 1;"></div>
        <span style="font-size: 13px; color: #64748b;">共 ${this.total} 条记录</span>
      </div>

      <div class="table-container">
        <table>
          <thead>
          <tr>
          <th>批次号</th>
          <th>来源</th>
          <th>总数</th>
          <th>成功</th>
          <th>差异</th>
          <th>重复</th>
          <th>操作人</th>
          <th>导入时间</th>
          <th>操作</th>
          </tr>
          </thead>
          <tbody>
          ${this.loading
            ? html`<tr><td colspan="9"><div class="loading">加载中...</div></td></tr>`
            : this.ledgers.length === 0
            ? html`<tr><td colspan="9">
                <div class="empty-state">
                  <div class="empty-icon">📊</div>
                  <div>暂无台账记录</div>
                </div>
              </td></tr>`
            : this.ledgers.map(
                (ledger) => html`
                  <tr>
                    <td><span class="batch-no" @click=${() => this.viewDetail(ledger)}>${ledger.batch_no}</span></td>
                    <td><span class="source-tag">${this.getSourceLabel(ledger.source)}</span></td>
                    <td>${ledger.total_count}</td>
                    <td><span class="stat-pill stat-success">${ledger.success_count}</span></td>
                    <td><span class="stat-pill stat-info">${ledger.diff_count}</span></td>
                    <td><span class="stat-pill stat-warning">${ledger.duplicate_count}</span></td>
                    <td>${ledger.operator}</td>
                    <td>${formatDateTime(ledger.created_at)}</td>
                    <td>
                      <button class="view-btn" @click=${() => this.viewDetail(ledger)}>
                        查看详情
                      </button>
                    </td>
                  </tr>
                `
              )}
          </tbody>
        </table>

        <div class="pagination">
          <div class="pagination-info">
            第 ${this.page} / ${Math.ceil(this.total / this.pageSize) || 1} 页
          </div>
          <div class="pagination-buttons">
            <button class="page-btn" ?disabled=${this.page <= 1} @click=${() => this.handlePageChange(-1)}>
              上一页
            </button>
            <button
              class="page-btn"
              ?disabled=${this.page >= Math.ceil(this.total / this.pageSize)}
              @click=${() => this.handlePageChange(1)}
            >
              下一页
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderDetailContent() {
    const d = this.detailData!;
    const b = d.batch_info;

    return html`
      <div class="section-title">批次信息</div>
      <div class="info-grid">
        <div class="info-item">
          <span class="info-label">批次号</span>
          <span class="info-value" style="font-family: monospace;">${b.batch_no}</span>
        </div>
        <div class="info-item">
          <span class="info-label">来源</span>
          <span class="info-value">${this.getSourceLabel(b.source)}</span>
        </div>
        <div class="info-item">
          <span class="info-label">操作人</span>
          <span class="info-value">${b.operator}</span>
        </div>
        <div class="info-item">
          <span class="info-label">导入时间</span>
          <span class="info-value">${formatDateTime(b.created_at)}</span>
        </div>
      </div>

      <div class="section-title">导入统计</div>
      <div class="stats-row">
        <div class="stat-card sc-total">
          <div class="stat-card-num">${b.total_count}</div>
          <div class="stat-card-label">总条数</div>
        </div>
        <div class="stat-card sc-success">
          <div class="stat-card-num">${b.success_count}</div>
          <div class="stat-card-label">成功导入</div>
        </div>
        <div class="stat-card sc-diff">
          <div class="stat-card-num">${b.diff_count}</div>
          <div class="stat-card-label">差异记录</div>
        </div>
        <div class="stat-card sc-dup">
          <div class="stat-card-num">${b.duplicate_count}</div>
          <div class="stat-card-label">重复拦截</div>
        </div>
      </div>

      <div class="tabs">
        <div class="tab-item ${this.detailTab === 'orders' ? 'active' : ''}"
             @click=${() => this.detailTab = 'orders'}>
          成功单据 (${d.orders?.length || 0})
        </div>
        <div class="tab-item ${this.detailTab === 'diffs' ? 'active' : ''}"
             @click=${() => this.detailTab = 'diffs'}>
          差异明细 (${d.diffs?.length || 0})
        </div>
        <div class="tab-item ${this.detailTab === 'duplicates' ? 'active' : ''}"
             @click=${() => this.detailTab = 'duplicates'}>
          重复拦截 (${d.duplicates?.length || 0})
        </div>
      </div>

      ${this.detailTab === 'orders' ? this.renderOrders(d.orders) : ''}
      ${this.detailTab === 'diffs' ? this.renderDiffs(d.diffs) : ''}
      ${this.detailTab === 'duplicates' ? this.renderDuplicates(d.duplicates) : ''}
    `;
  }

  private renderOrders(orders: ServiceOrder[]) {
    if (!orders || orders.length === 0) {
      return html`<div class="empty-state"><div>暂无成功导入的单据</div></div>`;
    }
    return orders.map(o => html`
      <div class="order-item">
        <div class="order-head">
          <span class="order-no">${o.order_no}</span>
          <span style="color: #64748b; font-size: 11px;">${formatDateTime(o.created_at)}</span>
        </div>
        <div style="margin-top: 4px;">
          <span class="order-plate">${o.plate_number}</span>
          <span class="order-owner">${o.owner_name}</span>
          <span class="order-owner">· ${o.vehicle_model}</span>
        </div>
        <div style="margin-top: 4px; color: #64748b;">
          ${o.service_type} ${o.package_name ? '· ' + o.package_name : ''}
        </div>
      </div>
    `);
  }

  private renderDiffs(diffs: ImportDiff[]) {
    if (!diffs || diffs.length === 0) {
      return html`<div class="empty-state"><div>暂无差异记录</div></div>`;
    }
    return diffs.map(d => html`
      <div class="diff-item">
        <div class="diff-head">
          <span class="diff-order">${d.order_no}</span>
        </div>
        <div class="diff-field">字段: ${this.getFieldLabel(d.field_name)}</div>
        <div class="diff-values">
          <span class="diff-old">原值: ${d.old_value || '(空)'}</span>
          <span style="margin: 0 8px;">→</span>
          <span class="diff-new">新值: ${d.new_value || '(空)'}</span>
        </div>
      </div>
    `);
  }

  private renderDuplicates(dups: ImportDuplicate[]) {
    if (!dups || dups.length === 0) {
      return html`<div class="empty-state"><div>暂无重复拦截记录</div></div>`;
    }
    return dups.map(d => html`
      <div class="duplicate-item">
        <div class="dup-head">
          <span class="dup-order">${d.order_no}</span>
          <span class="dup-reason">${d.duplicate_reason}</span>
        </div>
      </div>
    `);
  }
}
