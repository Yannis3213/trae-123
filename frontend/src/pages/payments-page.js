import { LitElement, html, css } from 'lit';
import { api, getUser } from '../api.js';
import '../components/status-tag.js';

class PaymentsPage extends LitElement {
  static styles = css`
    .page { display: flex; gap: 24px; height: calc(100vh - 104px); }
    .list-panel {
      flex: 1;
      background: #fff;
      border-radius: 6px;
      padding: 16px;
      display: flex;
      flex-direction: column;
    }
    .detail-panel {
      width: 420px;
      background: #fff;
      border-radius: 6px;
      padding: 16px;
      overflow-y: auto;
      flex-shrink: 0;
    }
    .toolbar { display: flex; gap: 12px; margin-bottom: 16px; align-items: center; }
    .toolbar input, .toolbar select {
      height: 32px; padding: 0 10px;
      border: 1px solid #d9d9d9; border-radius: 4px; font-size: 13px;
    }
    .toolbar input { flex: 1; min-width: 150px; }
    .btn {
      height: 32px; padding: 0 16px;
      border: 1px solid #d9d9d9; background: #fff;
      border-radius: 4px; cursor: pointer; font-size: 13px;
    }
    .btn-primary { background: #1890ff; color: #fff; border-color: #1890ff; }
    .btn-success { background: #52c41a; color: #fff; border-color: #52c41a; }
    .table-wrap { flex: 1; overflow: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 10px 8px; text-align: left; border-bottom: 1px solid #f0f0f0; }
    th { background: #fafafa; font-weight: 500; color: #666; position: sticky; top: 0; }
    tr:hover { background: #f5f5f5; cursor: pointer; }
    tr.selected { background: #e6f7ff; }
    .pagination { display: flex; justify-content: flex-end; gap: 8px; padding-top: 12px; border-top: 1px solid #f0f0f0; }
    .pagination button { min-width: 28px; height: 28px; padding: 0 8px; border: 1px solid #d9d9d9; background: #fff; border-radius: 4px; cursor: pointer; font-size: 12px; }
    .pagination button:disabled { color: #d9d9d9; cursor: not-allowed; }
    .pagination button.active { background: #1890ff; color: #fff; border-color: #1890ff; }
    .pagination .info { color: #999; font-size: 12px; line-height: 28px; }
    .empty { text-align: center; color: #999; padding: 40px 0; }
    .section-title { font-size: 15px; font-weight: 500; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid #f0f0f0; }
    .detail-grid { display: grid; grid-template-columns: 100px 1fr; gap: 10px; font-size: 13px; margin-bottom: 16px; }
    .detail-grid .label { color: #999; }
    .detail-grid .value { word-break: break-all; }
    .action-bar { display: flex; gap: 8px; margin-bottom: 16px; }
    .close-detail { display: none; }
    @media (max-width: 900px) {
      .page { flex-direction: column; }
      .detail-panel { width: 100%; }
      .close-detail { display: inline-block; }
    }
  `;

  static properties = {
    list: { type: Array },
    total: { type: Number },
    page: { type: Number },
    pageSize: { type: Number },
    status: { type: String },
    keyword: { type: String },
    selectedId: { type: String },
    detail: { type: Object },
    user: { type: Object }
  };

  constructor() {
    super();
    this.list = [];
    this.total = 0;
    this.page = 1;
    this.pageSize = 10;
    this.status = 'all';
    this.keyword = '';
    this.selectedId = null;
    this.detail = null;
    this.user = getUser();
  }

  firstUpdated() {
    this.loadList();
  }

  updated(changedProperties) {
    if (changedProperties.has('selectedId') && this.selectedId) {
      this.loadDetail(this.selectedId);
    }
  }

  async loadList() {
    try {
      const result = await api.getPayments({
        status: this.status,
        keyword: this.keyword,
        page: this.page,
        pageSize: this.pageSize
      });
      this.list = result.list;
      this.total = result.total;
    } catch (e) {
      console.error(e);
    }
  }

  async loadDetail(id) {
    try {
      const result = await api.getPayment(id);
      this.detail = result;
    } catch (e) {
      console.error(e);
    }
  }

  handleRowClick(item) {
    this.selectedId = item.id;
  }

  closeDetail() {
    this.selectedId = null;
    this.detail = null;
  }

  changePage(p) {
    this.page = p;
    this.loadList();
  }

  canAudit() {
    return ['operations_manager', 'admin'].includes(this.user?.role);
  }

  canArchive() {
    return ['operations_manager', 'admin'].includes(this.user?.role);
  }

  async handleAudit() {
    try {
      await api.auditPayment(this.detail.id, { version: this.detail.version });
      this.loadDetail(this.detail.id);
      this.loadList();
    } catch (e) {
      alert(e.message);
    }
  }

  async handleArchive() {
    if (!confirm('确定要归档吗？归档后将不能再修改。')) return;
    try {
      await api.archivePayment(this.detail.id, { version: this.detail.version });
      this.loadDetail(this.detail.id);
      this.loadList();
    } catch (e) {
      alert(e.message);
    }
  }

  render() {
    const totalPages = Math.ceil(this.total / this.pageSize);

    return html`
      <div class="page">
        <div class="list-panel">
          <div class="toolbar">
            <select .value=${this.status} @change=${e => { this.status = e.target.value; this.page = 1; this.loadList(); }}>
              <option value="all">全部状态</option>
              <option value="pending_audit">待审核</option>
              <option value="audited">审核通过</option>
              <option value="synced">已同步</option>
              <option value="archived">已归档</option>
            </select>
            <input type="text" placeholder="搜索付款单号/结算单号/承运商" .value=${this.keyword} @input=${e => this.keyword = e.target.value} @keydown=${e => e.key === 'Enter' && this.loadList()}>
            <button class="btn" @click=${() => { this.page = 1; this.loadList(); }}>搜索</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>付款单号</th>
                  <th>结算单号</th>
                  <th>承运商</th>
                  <th>金额</th>
                  <th>状态</th>
                  <th>对账状态</th>
                  <th>申请人</th>
                </tr>
              </thead>
              <tbody>
                ${this.list.map(item => html`
                  <tr class="${this.selectedId == item.id ? 'selected' : ''}" @click=${() => this.handleRowClick(item)}>
                    <td>${item.payment_no}</td>
                    <td>${item.settlement_no}</td>
                    <td>${item.carrier}</td>
                    <td>¥${item.total_amount?.toFixed(2)}</td>
                    <td><status-tag status=${item.status}></status-tag></td>
                    <td>${item.reconciliation_status ? html`<status-tag status=${item.reconciliation_status}></status-tag>` : '-'}</td>
                    <td>${item.applier_name || '-'}</td>
                  </tr>
                `)}
                ${this.list.length === 0 ? html`
                  <tr><td colspan="7"><div class="empty">暂无数据</div></td></tr>
                ` : ''}
              </tbody>
            </table>
          </div>
          <div class="pagination">
            <span class="info">共 ${this.total} 条</span>
            <button ?disabled=${this.page <= 1} @click=${() => this.changePage(this.page - 1)}>上一页</button>
            ${Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
              let p;
              if (totalPages <= 5) p = i + 1;
              else if (this.page <= 3) p = i + 1;
              else if (this.page >= totalPages - 2) p = totalPages - 4 + i;
              else p = this.page - 2 + i;
              return html`<button class="${p === this.page ? 'active' : ''}" @click=${() => this.changePage(p)}>${p}</button>`;
            })}
            <button ?disabled=${this.page >= totalPages} @click=${() => this.changePage(this.page + 1)}>下一页</button>
          </div>
        </div>

        ${this.detail ? html`
          <div class="detail-panel">
            <button class="btn close-detail" @click=${this.closeDetail}>← 返回列表</button>
            <div class="section-title">付款申请详情</div>
            <div class="detail-grid">
              <div class="label">付款单号</div><div class="value">${this.detail.payment_no}</div>
              <div class="label">状态</div><div class="value"><status-tag status=${this.detail.status}></status-tag></div>
              <div class="label">关联结算单</div><div class="value">${this.detail.settlement_no}</div>
              <div class="label">关联对账单</div><div class="value">${this.detail.reconciliation_no || '-'}</div>
              <div class="label">承运商</div><div class="value">${this.detail.carrier}</div>
              <div class="label">金额</div><div class="value">¥${this.detail.total_amount?.toFixed(2)}</div>
              <div class="label">凭证</div><div class="value">${this.detail.evidence || '无'}</div>
              <div class="label">版本</div><div class="value">v${this.detail.version}</div>
              <div class="label">申请人</div><div class="value">${this.detail.applier_name || '-'}</div>
              <div class="label">申请时间</div><div class="value">${this.detail.applied_at || '-'}</div>
              <div class="label">归档人</div><div class="value">${this.detail.archiver_name || '-'}</div>
              <div class="label">归档时间</div><div class="value">${this.detail.archived_at || '-'}</div>
            </div>

            <div class="action-bar">
              ${this.canAudit() && this.detail.status === 'pending_audit' ? html`
                <button class="btn btn-success" @click=${this.handleAudit}>审核通过</button>
              ` : ''}
              ${this.canArchive() && this.detail.status === 'audited' ? html`
                <button class="btn btn-primary" @click=${this.handleArchive}>归档</button>
              ` : ''}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }
}

customElements.define('payments-page', PaymentsPage);
