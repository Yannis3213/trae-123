import { LitElement, html, css } from 'lit';
import { api, statusMap, roleMap } from '../utils/api.js';
import './supplement-modal.js';
import './batch-import-modal.js';

class FormList extends LitElement {
  static properties = {
    viewMode: { type: String },
    forms: { type: Array },
    stats: { type: Object },
    loading: { type: Boolean },
    filters: { type: Object },
    pagination: { type: Object },
    showSupplementModal: { type: Boolean },
    selectedForm: { type: Object },
    showBatchModal: { type: Boolean },
    lastBatchResult: { type: Object }
  };

  constructor() {
    super();
    this.viewMode = 'list';
    this.forms = [];
    this.stats = null;
    this.loading = false;
    this.filters = { status: '', keyword: '', source: '' };
    this.pagination = { page: 1, pageSize: 10, total: 0 };
    this.showSupplementModal = false;
    this.selectedForm = null;
    this.showBatchModal = false;
    this.lastBatchResult = null;
  }

  connectedCallback() {
    super.connectedCallback();
    this.loadData();
  }

  updated(changedProps) {
    if (changedProps.has('viewMode')) {
      this.loadData();
    }
  }

  async loadData() {
    this.loading = true;
    try {
      const statusFilter = this.getStatusFilterByViewMode();
      const params = {
        ...this.filters,
        page: this.pagination.page,
        pageSize: this.pagination.pageSize
      };
      if (statusFilter) params.status = statusFilter;

      const [formData, statsData] = await Promise.all([
        api.getForms(params),
        api.getFormStats()
      ]);

      this.forms = formData.data;
      this.pagination.total = formData.total;
      this.stats = statsData;
    } catch (err) {
      console.error('加载数据失败:', err);
    } finally {
      this.loading = false;
    }
  }

  getStatusFilterByViewMode() {
    switch (this.viewMode) {
      case 'mortgage': return '';
      case 'valuation': return 'processing';
      case 'archiving': return 'processing';
      case 'exceptions': return 'processing';
      default: return this.filters.status;
    }
  }

  getPageTitle() {
    switch (this.viewMode) {
      case 'mortgage': return '📄 抵押资料';
      case 'valuation': return '💰 估值复核';
      case 'archiving': return '📦 归档确认';
      case 'exceptions': return '⚠️ 异常入口';
      default: return '📋 抵押资料单列表';
    }
  }

  handleFilterChange(key, value) {
    this.filters = { ...this.filters, [key]: value };
    this.pagination.page = 1;
    this.loadData();
  }

  handlePageChange(page) {
    this.pagination.page = page;
    this.loadData();
  }

  viewDetail(form) {
    this.dispatchEvent(new CustomEvent('view-detail', { detail: { id: form.id } }));
  }

  openSupplement(form) {
    this.selectedForm = form;
    this.showSupplementModal = true;
  }

  async handleSupplementSubmit(e) {
    const { remark, attachments } = e.detail;
    try {
      await api.submitSupplement(this.selectedForm.id, remark, attachments);
      this.showSupplementModal = false;
      this.selectedForm = null;
      this.loadData();
    } catch (err) {
      alert(err.message || '提交失败');
    }
  }

  canSupplement(form) {
    const user = api.user;
    if (user.role !== 'registrar') return false;
    return form.has_diff || form.status === 'processing';
  }

  canHandle(form) {
    const user = api.user;
    if (user.role === 'supervisor') return form.status === 'processing';
    if (user.role === 'reviewer') return form.status === 'processing';
    return false;
  }

  async handleAction(form, action) {
    const confirmed = confirm(`确定执行【${this.getActionLabel(action)}】操作吗？`);
    if (!confirmed) return;

    try {
      await api.changeFormStatus(form.id, action);
      this.loadData();
    } catch (err) {
      alert(err.message || '操作失败');
    }
  }

  getActionLabel(action) {
    const labels = {
      verify_pass: '审核通过',
      verify_fail: '审核不通过',
      valuation_pass: '估值复核通过',
      valuation_fail: '估值复核不通过',
      archive_pass: '归档确认',
      archive_fail: '归档不通过',
      request_supplement: '发起补正'
    };
    return labels[action] || action;
  }

  getAvailableActions(form) {
    const user = api.user;
    const actions = [];

    if (user.role === 'supervisor' && form.status === 'processing') {
      if (this.viewMode === 'mortgage' || this.viewMode === 'list') {
        actions.push('verify_pass', 'verify_fail', 'request_supplement');
      }
      if (this.viewMode === 'valuation' || this.viewMode === 'list') {
        actions.push('valuation_pass', 'valuation_fail');
      }
    }

    if (user.role === 'reviewer' && form.status === 'processing') {
      if (this.viewMode === 'archiving' || this.viewMode === 'list') {
        actions.push('archive_pass', 'archive_fail');
      }
    }

    return actions;
  }

  handleBatchImport(e) {
    this.lastBatchResult = e.detail;
    this.showBatchModal = false;
    this.loadData();
  }

  viewBatchResult() {
    if (this.lastBatchResult) {
      this.dispatchEvent(new CustomEvent('view-batch', { detail: { batchId: this.lastBatchResult.batch_id } }));
    }
  }

  getTotalPages() {
    return Math.ceil(this.pagination.total / this.pagination.pageSize);
  }

  renderPagination() {
    const totalPages = this.getTotalPages();
    if (totalPages <= 1) return '';

    return html`
      <div class="pagination">
        <span>共 ${this.pagination.total} 条</span>
        <button
          class="btn btn-default"
          ?disabled=${this.pagination.page <= 1}
          @click=${() => this.handlePageChange(this.pagination.page - 1)}
        >上一页</button>
        <span class="page-info">第 ${this.pagination.page} / ${totalPages} 页</span>
        <button
          class="btn btn-default"
          ?disabled=${this.pagination.page >= totalPages}
          @click=${() => this.handlePageChange(this.pagination.page + 1)}
        >下一页</button>
      </div>
    `;
  }

  render() {
    const user = api.user;
    const isRegistrar = user?.role === 'registrar';
    const isSupervisor = user?.role === 'supervisor';
    const isReviewer = user?.role === 'reviewer';

    return html`
      <div class="page-header">
        <h2>${this.getPageTitle()}</h2>
        <div class="header-actions">
          ${isRegistrar && (this.viewMode === 'list' || this.viewMode === 'mortgage') ? html`
            <button class="btn btn-primary" @click=${() => this.showBatchModal = true}>
              📥 批量导入
            </button>
          ` : ''}
          ${this.lastBatchResult ? html`
            <button class="btn btn-default" @click=${() => this.showBatchModal = true}>
              📋 查看批次结果
            </button>
          ` : ''}
        </div>
      </div>

      ${this.stats ? html`
        <div class="stat-cards">
          <div class="stat-card">
            <div class="label">全部</div>
            <div class="value">${this.stats.total || 0}</div>
          </div>
          <div class="stat-card">
            <div class="label">待派发</div>
            <div class="value" style="color: #1890ff">${this.stats.pending_assign || 0}</div>
          </div>
          <div class="stat-card">
            <div class="label">处理中</div>
            <div class="value" style="color: #fa8c16">${this.stats.processing || 0}</div>
          </div>
          <div class="stat-card">
            <div class="label">已关闭</div>
            <div class="value" style="color: #52c41a">${this.stats.closed || 0}</div>
          </div>
          <div class="stat-card">
            <div class="label">数据差异</div>
            <div class="value" style="color: #f5222d">${this.stats.has_diff || 0}</div>
          </div>
          <div class="stat-card">
            <div class="label">待处理异常</div>
            <div class="value" style="color: #faad14">${this.stats.exceptions || 0}</div>
          </div>
        </div>
      ` : ''}

      ${this.viewMode === 'list' ? html`
        <div class="filter-bar card">
          <div class="filter-item">
            <label>状态：</label>
            <select .value=${this.filters.status} @change=${(e) => this.handleFilterChange('status', e.target.value)}>
              <option value="">全部</option>
              <option value="pending_assign">待派发</option>
              <option value="processing">处理中</option>
              <option value="closed">已关闭</option>
            </select>
          </div>
          <div class="filter-item">
            <label>来源：</label>
            <select .value=${this.filters.source} @change=${(e) => this.handleFilterChange('source', e.target.value)}>
              <option value="">全部</option>
              <option value="online">线上录入</option>
              <option value="import">批量导入</option>
            </select>
          </div>
          <div class="filter-item search">
            <label>搜索：</label>
            <input
              type="text"
              placeholder="单据号/借款人/房产地址"
              .value=${this.filters.keyword}
              @input=${(e) => this.handleFilterChange('keyword', e.target.value)}
            />
          </div>
          <button class="btn btn-default" @click=${() => {
            this.filters = { status: '', keyword: '', source: '' };
            this.pagination.page = 1;
            this.loadData();
          }}>重置</button>
        </div>
      ` : ''}

      <div class="card">
        ${this.loading ? html`
          <div class="empty-state">加载中...</div>
        ` : this.forms.length === 0 ? html`
          <div class="empty-state">
            <div style="font-size: 48px; margin-bottom: 16px;">📭</div>
            <div>暂无抵押资料单数据</div>
          </div>
        ` : html`
          <table class="table">
            <thead>
              <tr>
                <th>单据号</th>
                <th>借款人</th>
                <th>房产地址</th>
                <th>贷款金额</th>
                <th>估值金额</th>
                <th>来源</th>
                <th>状态</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${this.forms.map(form => html`
                <tr>
                  <td>
                    <a href="javascript:void(0)" @click=${() => this.viewDetail(form)} class="link">
                      ${form.form_no}
                    </a>
                    ${form.has_diff ? html`
                      <span class="badge" style="margin-left: 4px;">异</span>
                    ` : ''}
                  </td>
                  <td>${form.borrower_name}</td>
                  <td>${form.property_address}</td>
                  <td>¥${Number(form.loan_amount).toLocaleString()}</td>
                  <td>¥${Number(form.valuation_amount || 0).toLocaleString()}</td>
                  <td>${form.source === 'import' ? '批量导入' : '线上录入'}</td>
                  <td>
                    <span class="tag tag-${form.status}">${form.status_label}</span>
                  </td>
                  <td>${new Date(form.created_at).toLocaleString('zh-CN')}</td>
                  <td>
                    <div class="action-buttons">
                      <button class="btn btn-default btn-sm" @click=${() => this.viewDetail(form)}>
                        详情
                      </button>
                      ${this.canSupplement(form) ? html`
                        <button class="btn btn-warning btn-sm" @click=${() => this.openSupplement(form)}>
                          补正
                        </button>
                      ` : ''}
                      ${this.getAvailableActions(form).map(action => html`
                        <button
                          class="btn ${action.includes('fail') ? 'btn-danger' : 'btn-success'} btn-sm"
                          @click=${() => this.handleAction(form, action)}
                        >
                          ${this.getActionLabel(action)}
                        </button>
                      `)}
                    </div>
                  </td>
                </tr>
              `)}
            </tbody>
          </table>
          ${this.renderPagination()}
        `}
      </div>

      ${this.showBatchModal ? html`
        <batch-import-modal
          .lastResult=${this.lastBatchResult}
          @close=${() => this.showBatchModal = false}
          @import-success=${this.handleBatchImport}
          @view-detail=${(e) => this.dispatchEvent(new CustomEvent('view-detail', e))}
          @view-batch=${(e) => this.dispatchEvent(new CustomEvent('view-batch', e))}
        ></batch-import-modal>
      ` : ''}

      ${this.showSupplementModal && this.selectedForm ? html`
        <supplement-modal
          .formId=${this.selectedForm.id}
          .formNo=${this.selectedForm.form_no}
          @close=${() => this.showSupplementModal = false}
          @submit=${this.handleSupplementSubmit}
        ></supplement-modal>
      ` : ''}
    `;
  }

  static styles = css`
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
    }

    .page-header h2 {
      margin: 0;
      font-size: 20px;
    }

    .header-actions {
      display: flex;
      gap: 8px;
    }

    .filter-bar {
      display: flex;
      gap: 16px;
      align-items: center;
      margin-bottom: 20px;
      flex-wrap: wrap;
    }

    .filter-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .filter-item.search {
      flex: 1;
      min-width: 200px;
    }

    .filter-item.search input {
      flex: 1;
    }

    .filter-item label {
      white-space: nowrap;
      font-size: 14px;
    }

    .filter-item select,
    .filter-item input {
      padding: 6px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 14px;
    }

    .link {
      color: #1890ff;
      text-decoration: none;
      cursor: pointer;
    }

    .link:hover {
      color: #40a9ff;
    }

    .action-buttons {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
    }

    .btn-sm {
      padding: 4px 12px;
      font-size: 12px;
    }

    .btn-warning {
      background: #faad14;
      color: white;
    }

    .btn-warning:hover {
      background: #ffc53d;
    }

    .pagination {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 12px;
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid #eee;
    }

    .page-info {
      color: #666;
      font-size: 14px;
    }
  `;
}

customElements.define('form-list', FormList);
