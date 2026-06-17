import { LitElement, html, css } from 'lit';
import { api, getCurrentUser, formatShortDate, statusClass, subStatusClass } from '../utils/api.js';

class BatchPage extends LitElement {
  static properties = {
    list: { type: Array },
    selected: { type: Array },
    loading: { type: Boolean },
    user: { type: Object },
    batchType: { type: String },
    result: { type: Object },
    showResult: { type: Boolean },
    statusFilter: { type: String }
  };

  constructor() {
    super();
    this.list = [];
    this.selected = [];
    this.loading = true;
    this.user = getCurrentUser();
    this.batchType = 'approve';
    this.result = null;
    this.showResult = false;
    this.statusFilter = '待审核';
  }

  static styles = css`
    .page { }
    .page-header {
      background: #fff;
      padding: 16px 20px;
      border-radius: 8px;
      margin-bottom: 16px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.06);
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
    }
    .batch-tabs {
      display: flex;
      gap: 4px;
      background: #f5f7fa;
      padding: 4px;
      border-radius: 6px;
    }
    .batch-tab {
      padding: 6px 14px;
      cursor: pointer;
      font-size: 13px;
      border-radius: 4px;
      color: #666;
    }
    .batch-tab.active {
      background: #fff;
      color: #1890ff;
      font-weight: 500;
      box-shadow: 0 1px 2px rgba(0,0,0,0.05);
    }
    .filters {
      display: flex;
      gap: 10px;
      align-items: center;
    }
    .filter-select {
      padding: 6px 10px;
      border: 1px solid #ddd;
      border-radius: 5px;
      font-size: 13px;
      outline: none;
    }
    .filter-select:focus { border-color: #1890ff; }

    .btn {
      padding: 7px 14px;
      border: none;
      border-radius: 5px;
      cursor: pointer;
      font-size: 13px;
      transition: opacity .2s;
    }
    .btn:hover { opacity: .85; }
    .btn-primary { background: #1890ff; color: #fff; }
    .btn-success { background: #52c41a; color: #fff; }
    .btn-warning { background: #fa8c16; color: #fff; }
    .btn-default { background: #fff; color: #555; border: 1px solid #ddd; }
    .btn:disabled { opacity: .5; cursor: not-allowed; }
    .btn-sm { padding: 4px 10px; font-size: 12px; }

    .selected-bar {
      background: #e6f7ff;
      padding: 10px 16px;
      border-radius: 6px;
      margin-bottom: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 13px;
      color: #1890ff;
    }

    .table-container {
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.06);
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    th, td {
      padding: 10px 12px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
    }
    th {
      background: #fafafa;
      font-weight: 500;
      color: #555;
    }
    tr:hover { background: #fafafa; }
    .row-overdue { background: #fff1f0 !important; }
    .row-overdue:hover { background: #ffeceb !important; }
    .row-approaching { background: #fff7e6 !important; }
    .row-approaching:hover { background: #fff1d9 !important; }

    .check-cell { width: 40px; text-align: center; }
    input[type="checkbox"] { cursor: pointer; }

    .status-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 12px;
    }
    .status-pending { background: #fff7e6; color: #fa8c16; }
    .status-approved { background: #e6f7ff; color: #1890ff; }
    .status-synced { background: #f6ffed; color: #52c41a; }

    .sub-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      margin-left: 4px;
    }
    .sub-normal { background: #f0f5ff; color: #597ef7; }
    .sub-missing { background: #fff1f0; color: #f5222d; }
    .sub-overdue { background: #fff1f0; color: #cf1322; }
    .sub-rejected { background: #fffbe6; color: #faad14; }
    .sub-conflict { background: #f9f0ff; color: #722ed1; }

    .link { color: #1890ff; cursor: pointer; }
    .link:hover { text-decoration: underline; }

    .empty { padding: 40px; text-align: center; color: #999; }

    .modal-mask {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .modal {
      background: #fff;
      border-radius: 8px;
      width: 90%;
      max-width: 560px;
      max-height: 80vh;
      overflow-y: auto;
    }
    .modal-header {
      padding: 16px 20px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .modal-title { font-size: 15px; font-weight: 500; }
    .modal-close { cursor: pointer; color: #999; font-size: 18px; }
    .modal-body { padding: 20px; }
    .modal-footer {
      padding: 12px 20px;
      border-top: 1px solid #f0f0f0;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }

    .result-stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 18px;
    }
    .stat-item {
      padding: 14px;
      border-radius: 6px;
      text-align: center;
    }
    .stat-item.total { background: #f0f5ff; }
    .stat-item.success { background: #f6ffed; }
    .stat-item.failure { background: #fff1f0; }
    .stat-num {
      font-size: 24px;
      font-weight: 600;
      margin-bottom: 4px;
    }
    .stat-item.total .stat-num { color: #1890ff; }
    .stat-item.success .stat-num { color: #52c41a; }
    .stat-item.failure .stat-num { color: #f5222d; }
    .stat-label { font-size: 13px; color: #666; }

    .result-section { margin-bottom: 16px; }
    .result-title {
      font-size: 14px;
      font-weight: 500;
      margin-bottom: 8px;
      padding-left: 8px;
      border-left: 3px solid #1890ff;
    }
    .result-title.success { border-left-color: #52c41a; color: #389e0d; }
    .result-title.failure { border-left-color: #f5222d; color: #cf1322; }

    .result-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .result-item {
      padding: 8px 12px;
      background: #fafafa;
      border-radius: 5px;
      font-size: 13px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
    }
    .result-item.success { background: #f6ffed; border-left: 3px solid #52c41a; }
    .result-item.failure { background: #fff1f0; border-left: 3px solid #f5222d; }
    .result-no { font-weight: 500; }
    .result-reason { color: #888; font-size: 12px; text-align: right; }

    .confirm-text {
      font-size: 14px;
      color: #333;
      line-height: 1.6;
      margin-bottom: 12px;
    }
    .confirm-warning {
      padding: 10px 14px;
      background: #fffbe6;
      border-radius: 6px;
      font-size: 13px;
      color: #d48806;
    }

    .failure-group {
      margin-bottom: 12px;
      border: 1px solid #f0f0f0;
      border-radius: 6px;
      overflow: hidden;
    }
    .failure-group-header {
      padding: 8px 12px;
      font-size: 13px;
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .failure-group-header.missing { background: #fff1f0; color: #cf1322; }
    .failure-group-header.overdue { background: #fff1f0; color: #cf1322; }
    .failure-group-header.rejected { background: #fffbe6; color: #d48806; }
    .failure-group-header.conflict { background: #f9f0ff; color: #722ed1; }
    .failure-group-header.status { background: #e6f7ff; color: #1890ff; }
    .failure-group-header.system { background: #f5f5f5; color: #666; }
    .failure-group-count {
      margin-left: auto;
      padding: 1px 8px;
      background: rgba(255,255,255,.6);
      border-radius: 10px;
      font-size: 11px;
      font-weight: normal;
    }
    .failure-group-body {
      padding: 6px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      background: #fafafa;
    }
    .group-result-item {
      padding: 6px 10px;
      background: #fff;
      border-radius: 4px;
      font-size: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .group-result-no { font-weight: 500; color: #333; }
    .group-result-link {
      color: #1890ff;
      cursor: pointer;
      margin-left: 6px;
      font-size: 11px;
    }
    .group-result-link:hover { text-decoration: underline; }
    .group-result-reason { color: #888; max-width: 55%; text-align: right; }
  `;

  connectedCallback() {
    super.connectedCallback();
    this.loadList();
  }

  async loadList() {
    this.loading = true;
    const res = await api.getDeclarations({ status: this.statusFilter });
    if (res.code === 0) {
      this.list = res.data || [];
      this.selected = [];
    }
    this.loading = false;
  }

  switchBatch(type) {
    this.batchType = type;
    if (type === 'approve') this.statusFilter = '待审核';
    if (type === 'release') this.statusFilter = '审核通过';
    this.loadList();
  }

  onStatusFilter(e) {
    this.statusFilter = e.target.value;
    this.loadList();
  }

  toggleAll(e) {
    if (e.target.checked) {
      this.selected = this.list.map(i => i.id);
    } else {
      this.selected = [];
    }
  }

  toggleItem(id, e) {
    e.stopPropagation();
    if (this.selected.includes(id)) {
      this.selected = this.selected.filter(x => x !== id);
    } else {
      this.selected = [...this.selected, id];
    }
  }

  isAllSelected() {
    return this.list.length > 0 && this.selected.length === this.list.length;
  }

  isIndeterminate() {
    return this.selected.length > 0 && this.selected.length < this.list.length;
  }

  canBatch() {
    if (this.selected.length === 0) return false;
    if (this.batchType === 'approve' && this.user.role !== '单证主管') return false;
    if (this.batchType === 'release' && this.user.role !== '业务经理') return false;
    return true;
  }

  async doBatch() {
    if (!confirm(`确认对 ${this.selected.length} 条报关单证单执行${this.batchType === 'approve' ? '批量报关校验' : '批量放行回写'}？`)) return;

    const missingVersionIds = [];
    const items = this.selected.map(id => {
      const item = this.list.find(x => x.id === id);
      if (!item || item.version === undefined || item.version === null) {
        missingVersionIds.push(id);
      }
      return { id, version: item ? item.version : null };
    });

    if (missingVersionIds.length > 0) {
      alert(`检测到 ${missingVersionIds.length} 条报关单证单缺少 version 信息，请刷新页面后重新选择再批量操作`);
      this.loadList();
      return;
    }

    this.loading = true;
    const res = await api.batchProcess(items, this.batchType);
    this.loading = false;
    if (res.code === 0) {
      this.result = res.data;
      this.showResult = true;
      this.loadList();
    } else {
      alert(res.message || '操作失败');
      this.loadList();
    }
  }

  closeResult() {
    this.showResult = false;
    this.result = null;
  }

  render() {
    const actionName = this.batchType === 'approve' ? '批量报关校验' : '批量放行回写';

    return html`
      <div class="page">
        <div class="page-header">
          <div class="batch-tabs">
            <div class="batch-tab ${this.batchType === 'approve' ? 'active' : ''}"
                 @click=${() => this.switchBatch('approve')}>
              批量报关校验
            </div>
            <div class="batch-tab ${this.batchType === 'release' ? 'active' : ''}"
                 @click=${() => this.switchBatch('release')}>
              批量放行回写
            </div>
          </div>
          <div class="filters">
            <select class="filter-select" .value=${this.statusFilter} @change=${this.onStatusFilter}>
              <option value="待审核">待审核</option>
              <option value="审核通过">审核通过</option>
              <option value="all">全部</option>
            </select>
            <button class="btn ${this.batchType === 'approve' ? 'btn-success' : 'btn-primary'}"
                    @click=${this.doBatch}
                    ?disabled=${!this.canBatch()}>
              ${actionName} (${this.selected.length})
            </button>
          </div>
        </div>

        ${this.selected.length > 0 ? html`
          <div class="selected-bar">
            <span>已选择 ${this.selected.length} 条报关单证单</span>
            <a class="link" @click=${() => this.selected = []}>取消选择</a>
          </div>
        ` : ''}

        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th class="check-cell">
                  <input type="checkbox"
                         .checked=${this.isAllSelected()}
                         .indeterminate=${this.isIndeterminate()}
                         @change=${this.toggleAll} />
                </th>
                <th>单证编号</th>
                <th>客户名称</th>
                <th>产品名称</th>
                <th>金额(USD)</th>
                <th>目的国</th>
                <th>截止日期</th>
                <th>状态</th>
                <th>子状态</th>
              </tr>
            </thead>
            <tbody>
              ${this.loading ? html`<tr><td colspan="9" class="empty">加载中...</td></tr>` : ''}
              ${!this.loading && this.list.length === 0 ? html`
                <tr><td colspan="9" class="empty">暂无数据</td></tr>
              ` : ''}
              ${!this.loading ? this.list.map(item => html`
                <tr class="${item.overdue ? 'row-overdue' : item.approaching ? 'row-approaching' : ''}">
                  <td class="check-cell">
                    <input type="checkbox"
                           .checked=${this.selected.includes(item.id)}
                           @change=${e => this.toggleItem(item.id, e)} />
                  </td>
                  <td><a class="link" @click=${() => {
                    const w = window.open('', '_blank');
                    w.location.hash = '#/detail/' + item.id;
                  }}>${item.declaration_no}</a></td>
                  <td>${item.customer_name}</td>
                  <td>${item.product_name}</td>
                  <td>$${item.amount?.toLocaleString() ?? '-'}</td>
                  <td>${item.destination_country || '-'}</td>
                  <td>${formatShortDate(item.deadline_at)}</td>
                  <td><span class="status-tag ${statusClass(item.status)}">${item.status}</span></td>
                  <td><span class="sub-tag ${subStatusClass(item.sub_status)}">${item.sub_status}</span></td>
                </tr>
              `) : ''}
            </tbody>
          </table>
        </div>

        ${this.showResult && this.result ? html`
          <div class="modal-mask" @click=${e => { if (e.target === e.currentTarget) this.closeResult(); }}>
            <div class="modal">
              <div class="modal-header">
                <span class="modal-title">批量处理结果</span>
                <span class="modal-close" @click=${this.closeResult}>×</span>
              </div>
              <div class="modal-body">
                <div class="result-stats">
                  <div class="stat-item total">
                    <div class="stat-num">${this.result.stats.total}</div>
                    <div class="stat-label">总数量</div>
                  </div>
                  <div class="stat-item success">
                    <div class="stat-num">${this.result.stats.successCount}</div>
                    <div class="stat-label">成功</div>
                  </div>
                  <div class="stat-item failure">
                    <div class="stat-num">${this.result.stats.failureCount}</div>
                    <div class="stat-label">失败</div>
                  </div>
                </div>

                ${this.result.successes.length > 0 ? html`
                  <div class="result-section">
                    <div class="result-title success">成功列表</div>
                    <div class="result-list">
                      ${this.result.successes.map(s => html`
                        <div class="result-item success">
                          <span class="result-no">${s.declaration_no}</span>
                          <span class="result-reason">${s.status}</span>
                        </div>
                      `)}
                    </div>
                  </div>
                ` : ''}

                ${this.result.failures.length > 0 ? html`
                  <div class="result-section">
                    <div class="result-title failure">失败列表（按异常类型分组）</div>
                    ${(() => {
                      const groups = {};
                      const causeOrder = ['缺材料', '逾期', '退回补正', '状态冲突', '状态不匹配', '系统错误'];
                      const causeClass = {
                        '缺材料': 'missing', '逾期': 'overdue', '退回补正': 'rejected',
                        '状态冲突': 'conflict', '状态不匹配': 'status', '系统错误': 'system'
                      };
                      const causeIcon = {
                        '缺材料': '⚠️', '逾期': '⏰', '退回补正': '↩️',
                        '状态冲突': '⚡', '状态不匹配': '🔄', '系统错误': '❌'
                      };
                      this.result.failures.forEach(f => {
                        const ct = f.cause_type || '系统错误';
                        if (!groups[ct]) groups[ct] = [];
                        groups[ct].push(f);
                      });
                      const sortedKeys = causeOrder.filter(k => groups[k]).concat(
                        Object.keys(groups).filter(k => !causeOrder.includes(k))
                      );
                      return sortedKeys.map(ct => html`
                        <div class="failure-group">
                          <div class="failure-group-header ${causeClass[ct] || 'system'}">
                            <span>${causeIcon[ct] || '❗'}</span>
                            <span>${ct}</span>
                            <span class="failure-group-count">${groups[ct].length} 条</span>
                          </div>
                          <div class="failure-group-body">
                            ${groups[ct].map(f => html`
                              <div class="group-result-item">
                                <span>
                                  <span class="group-result-no">${f.declaration_no}</span>
                                  <span class="group-result-link" @click=${() => {
                                    const w = window.open('', '_blank');
                                    w.location.hash = '#/detail/' + f.id;
                                  }}>查看详情</span>
                                </span>
                                <span class="group-result-reason" title=${f.reason}>${f.reason}</span>
                              </div>
                            `)}
                          </div>
                        </div>
                      `);
                    })()}
                  </div>
                ` : ''}
              </div>
              <div class="modal-footer">
                <button class="btn btn-primary" @click=${this.closeResult}>确定</button>
              </div>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }
}

customElements.define('batch-page', BatchPage);
