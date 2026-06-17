import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { authStore } from '../context/auth-context';
import { ledgerApi } from '../services/order-api';
import type { OfflineLedger } from '../types';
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

  private sources = [
    { value: '', label: '全部来源' },
    { value: 'batch_import', label: '系统批量导入' },
    { value: 'manual', label: '手工录入' },
    { value: 'third_party', label: '第三方对接' },
    { value: 'excel', label: 'Excel导入' },
  ];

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
    .batch-no { font-weight: 500; color: #1e3a8a; font-family: monospace; }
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
    .detail-drawer {
      position: fixed; top: 0; right: 0; width: 480px; height: 100vh;
      background: white; box-shadow: -4px 0 20px rgba(0,0,0,0.1);
      z-index: 1000; transform: translateX(100%); transition: transform 200ms ease;
      display: flex; flex-direction: column;
    }
    .detail-drawer.open { transform: translateX(0); }
    .drawer-header {
      padding: 16px 20px; border-bottom: 1px solid #f1f5f9;
      display: flex; align-items: center; justify-content: space-between;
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
    .diff-item, .duplicate-item {
      padding: 10px 12px; background: #f8fafc; border-radius: 6px; margin-bottom: 8px;
      font-size: 12px;
    }
    .diff-field { font-weight: 500; color: #8b5cf6; margin-bottom: 4px; }
    .diff-values { color: #64748b; }
    .diff-old { color: #ef4444; text-decoration: line-through; }
    .diff-new { color: #10b981; font-weight: 500; }
    .loading { display: flex; align-items: center; justify-content: center; padding: 48px; color: #94a3b8; }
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

  private viewDetail(ledger: OfflineLedger) {
    // For demo: show detail in alert for now
    alert(`批次详情：${ledger.batch_no}\n成功：${ledger.success_count}/${ledger.total_count}`);
  }

  render() {
    return html`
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
                    <td><span class="batch-no">${ledger.batch_no}</span></td>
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
}
