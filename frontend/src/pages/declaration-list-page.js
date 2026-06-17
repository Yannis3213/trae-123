import { LitElement, html, css } from 'lit';
import { api, getCurrentUser, formatDate, formatShortDate, statusClass, subStatusClass } from '../utils/api.js';

class DeclarationListPage extends LitElement {
  static properties = {
    list: { type: Array },
    loading: { type: Boolean },
    statusFilter: { type: String },
    keyword: { type: String },
    user: { type: Object },
    showCreateModal: { type: Boolean },
    showRejectModal: { type: Boolean },
    rejectTargetId: { type: Number },
    rejectTargetVersion: { type: Number },
    rejectReason: { type: String },
    formData: { type: Object }
  };

  constructor() {
    super();
    this.list = [];
    this.loading = true;
    this.statusFilter = 'all';
    this.keyword = '';
    this.user = getCurrentUser();
    this.showCreateModal = false;
    this.showRejectModal = false;
    this.rejectTargetId = null;
    this.rejectTargetVersion = null;
    this.rejectReason = '';
    this.formData = {
      customer_name: '',
      product_name: '',
      hs_code: '',
      amount: '',
      port: '',
      destination_country: '',
      deadline_at: '',
      materials: {
        commercial_invoice: false,
        packing_list: false,
        certificate_of_origin: false,
        bill_of_lading: false
      }
    };
  }

  static styles = css`
    .page { }
    .toolbar {
      background: #fff;
      padding: 16px 20px;
      border-radius: 8px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 2px 8px rgba(0,0,0,0.06);
      flex-wrap: wrap;
      gap: 12px;
    }
    .filters {
      display: flex;
      gap: 10px;
      align-items: center;
      flex-wrap: wrap;
    }
    .filter-select, .filter-input {
      padding: 7px 10px;
      border: 1px solid #ddd;
      border-radius: 5px;
      font-size: 13px;
      outline: none;
    }
    .filter-input {
      width: 200px;
    }
    .filter-select:focus, .filter-input:focus {
      border-color: #1890ff;
    }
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
    .btn-danger { background: #f5222d; color: #fff; }
    .btn-default { background: #fff; color: #555; border: 1px solid #ddd; }
    .btn-sm { padding: 4px 10px; font-size: 12px; }
    .btn:disabled { opacity: .5; cursor: not-allowed; }

    .group-section {
      margin-bottom: 18px;
    }
    .group-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 6px 6px 0 0;
      font-size: 14px;
      font-weight: 500;
    }
    .group-header.overdue { background: #fff1f0; color: #cf1322; }
    .group-header.approaching { background: #fff7e6; color: #d46b08; }
    .group-header.normal { background: #f6ffed; color: #389e0d; }
    .group-count {
      font-size: 12px;
      background: rgba(0,0,0,0.08);
      padding: 1px 8px;
      border-radius: 10px;
    }

    .table-container {
      background: #fff;
      border-radius: 0 0 8px 8px;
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

    .anomaly-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 500;
      white-space: nowrap;
    }
    .anomaly-badge.missing { background: #fff1f0; color: #cf1322; }
    .anomaly-badge.conflict { background: #f9f0ff; color: #722ed1; }
    .anomaly-badge.rejected { background: #fffbe6; color: #d48806; }
    .anomaly-badge.overdue { background: #fff1f0; color: #cf1322; }

    .attach-info {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      font-size: 12px;
      color: #666;
    }
    .attach-info.has { color: #52c41a; }
    .attach-info.no { color: #ff4d4f; }

    .quick-action {
      color: #1890ff;
      cursor: pointer;
      font-size: 12px;
      margin-left: 4px;
      padding: 1px 4px;
      border-radius: 3px;
      background: #e6f7ff;
    }
    .quick-action:hover {
      background: #bae7ff;
      text-decoration: none;
    }

    .missing-detail {
      font-size: 11px;
      color: #ff4d4f;
      margin-top: 2px;
    }

    .conflict-tip {
      font-size: 11px;
      color: #722ed1;
      margin-top: 2px;
    }

    .link {
      color: #1890ff;
      cursor: pointer;
      text-decoration: none;
    }
    .link:hover { text-decoration: underline; }
    .actions {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .empty {
      padding: 40px;
      text-align: center;
      color: #999;
    }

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
    .modal-title {
      font-size: 15px;
      font-weight: 500;
    }
    .modal-close {
      cursor: pointer;
      color: #999;
      font-size: 18px;
    }
    .modal-body {
      padding: 20px;
    }
    .modal-footer {
      padding: 12px 20px;
      border-top: 1px solid #f0f0f0;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-bottom: 14px;
    }
    .form-item { margin-bottom: 14px; }
    .form-item label {
      display: block;
      font-size: 13px;
      color: #555;
      margin-bottom: 5px;
    }
    .form-item input, .form-item select, .form-item textarea {
      width: 100%;
      padding: 7px 10px;
      border: 1px solid #ddd;
      border-radius: 5px;
      font-size: 13px;
      outline: none;
    }
    .form-item input:focus, .form-item select:focus, .form-item textarea:focus {
      border-color: #1890ff;
    }
    .materials-group {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .material-check {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      padding: 6px 10px;
      background: #f5f7fa;
      border-radius: 5px;
      cursor: pointer;
    }
    .material-check.checked {
      background: #e6f7ff;
      color: #1890ff;
    }
    .material-check input { width: auto; }
  `;

  connectedCallback() {
    super.connectedCallback();
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    if (params.get('status')) this.statusFilter = params.get('status');
    this.loadList();
  }

  async loadList() {
    this.loading = true;
    const res = await api.getDeclarations({ status: this.statusFilter, keyword: this.keyword });
    if (res.code === 0) {
      this.list = res.data || [];
    }
    this.loading = false;
  }

  get groupedList() {
    const groups = { overdue: [], approaching: [], normal: [] };
    for (const item of this.list) {
      if (item.overdue) groups.overdue.push(item);
      else if (item.approaching) groups.approaching.push(item);
      else groups.normal.push(item);
    }
    return groups;
  }

  onStatusChange(e) {
    this.statusFilter = e.target.value;
    this.loadList();
  }

  onKeywordChange(e) {
    this.keyword = e.target.value;
  }

  search() {
    this.loadList();
  }

  handleKeydown(e) {
    if (e.key === 'Enter') this.search();
  }

  openCreate() {
    this.formData = {
      customer_name: '',
      product_name: '',
      hs_code: '',
      amount: '',
      port: '',
      destination_country: '',
      deadline_at: '',
      materials: {
        commercial_invoice: false,
        packing_list: false,
        certificate_of_origin: false,
        bill_of_lading: false
      }
    };
    this.showCreateModal = true;
  }

  closeCreate() {
    this.showCreateModal = false;
  }

  onFormInput(e, field) {
    this.formData = { ...this.formData, [field]: e.target.value };
  }

  toggleMaterial(key) {
    this.formData = {
      ...this.formData,
      materials: { ...this.formData.materials, [key]: !this.formData.materials[key] }
    };
    this.requestUpdate();
  }

  async submitCreate() {
    if (!this.formData.customer_name || !this.formData.product_name) {
      alert('客户名称和产品名称不能为空');
      return;
    }
    const data = {
      ...this.formData,
      amount: parseFloat(this.formData.amount) || 0
    };
    const res = await api.createDeclaration(data);
    if (res.code === 0) {
      this.showCreateModal = false;
      this.loadList();
      alert('创建成功');
    } else {
      alert(res.message || '创建失败');
    }
  }

  async handleApprove(item) {
    if (!confirm(`确认对 ${item.declaration_no} 执行报关校验？`)) return;
    const res = await api.approveDeclaration(item.id, { version: item.version });
    if (res.code === 0) {
      this.loadList();
      alert('报关校验通过');
    } else {
      if (res.code === 409) this.loadList();
      alert(res.message || '操作失败');
    }
  }

  openReject(item) {
    this.rejectTargetId = item.id;
    this.rejectTargetVersion = item.version;
    this.rejectReason = '';
    this.showRejectModal = true;
  }

  closeReject() {
    this.showRejectModal = false;
    this.rejectTargetId = null;
    this.rejectTargetVersion = null;
  }

  async submitReject() {
    if (!this.rejectReason.trim()) {
      alert('请填写退回原因');
      return;
    }
    const res = await api.rejectDeclaration(this.rejectTargetId, this.rejectReason.trim(), { version: this.rejectTargetVersion });
    if (res.code === 0) {
      this.showRejectModal = false;
      this.loadList();
      alert('已退回补正');
    } else {
      if (res.code === 409) this.loadList();
      alert(res.message || '操作失败');
    }
  }

  async handleRelease(item) {
    if (!confirm(`确认对 ${item.declaration_no} 执行放行回写？`)) return;
    const res = await api.releaseDeclaration(item.id, { version: item.version });
    if (res.code === 0) {
      this.loadList();
      alert('放行回写成功');
    } else {
      if (res.code === 409) this.loadList();
      alert(res.message || '操作失败');
    }
  }

  canApprove(item) {
    return this.user.role === '单证主管' && item.status === '待审核' && item.sub_status !== '逾期' && !item.overdue;
  }
  canReject(item) {
    return this.user.role === '单证主管' && item.status === '待审核';
  }
  canRelease(item) {
    return this.user.role === '业务经理' && item.status === '审核通过' && !item.overdue;
  }
  canCreate() {
    return this.user.role === '外贸业务员';
  }

  renderGroup(title, items, type) {
    if (items.length === 0) return '';
    return html`
      <div class="group-section">
        <div class="group-header ${type}">
          <span>${title}</span>
          <span class="group-count">${items.length} 条</span>
        </div>
        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th>单证编号</th>
                <th>客户/产品</th>
                <th>截止日期</th>
                <th>状态</th>
                <th>异常/附件</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(item => html`
                <tr class="${item.overdue ? 'row-overdue' : item.approaching ? 'row-approaching' : ''}">
                  <td>
                    <a class="link" @click=${() => location.hash = '#/detail/' + item.id}>${item.declaration_no}</a>
                    <div style="font-size:11px;color:#999;margin-top:2px">
                      v${item.version} · ${formatShortDate(item.created_at)}
                    </div>
                  </td>
                  <td>
                    <div style="font-weight:500;color:#333">${item.customer_name}</div>
                    <div style="font-size:12px;color:#888;margin-top:2px">${item.product_name}</div>
                    <div style="font-size:11px;color:#aaa;margin-top:1px">
                      $${item.amount?.toLocaleString() ?? '-'} · ${item.destination_country || '-'}
                    </div>
                  </td>
                  <td>
                    <div style="${item.overdue ? 'color:#cf1322;font-weight:500' : item.approaching ? 'color:#d46b08' : ''}">
                      ${formatShortDate(item.deadline_at)}
                    </div>
                  </td>
                  <td>
                    <div>
                      <span class="status-tag ${statusClass(item.status)}">${item.status}</span>
                      <span class="sub-tag ${subStatusClass(item.sub_status)}">${item.sub_status}</span>
                    </div>
                  </td>
                  <td>
                    <div>
                      ${item.sub_status === '缺材料' ? html`
                        <span class="anomaly-badge missing">⚠ 缺材料</span>
                        <div class="missing-detail">
                          缺：${(item.missing_materials || []).slice(0, 2).join('、')}${(item.missing_materials || []).length > 2 ? '等' : ''}
                          <span class="quick-action" @click=${() => location.hash = '#/detail/' + item.id}>补正</span>
                        </div>
                      ` : ''}
                      ${item.sub_status === '状态冲突' ? html`
                        <span class="anomaly-badge conflict">⚡ 状态冲突</span>
                        <div class="conflict-tip">
                          版本不一致<span class="quick-action" @click=${() => location.hash = '#/detail/' + item.id}>刷新</span>
                        </div>
                      ` : ''}
                      ${item.sub_status === '退回补正' ? html`
                        <span class="anomaly-badge rejected">↩ 退回补正</span>
                        <div class="missing-detail">
                          单证主管退回<span class="quick-action" @click=${() => location.hash = '#/detail/' + item.id}>查看</span>
                        </div>
                      ` : ''}
                      ${item.sub_status === '逾期' ? html`
                        <span class="anomaly-badge overdue">⏰ 逾期</span>
                      ` : ''}
                      ${item.sub_status === '正常' ? html`
                        <span class="anomaly-badge" style="background:#f6ffed;color:#389e0d">✓ 正常</span>
                      ` : ''}
                    </div>
                    <div class="attach-info ${(item.attachment_count || 0) > 0 ? 'has' : 'no'}" style="margin-top:4px">
                      📎 附件 ${item.attachment_count || 0} 份
                      ${(item.attachment_count || 0) === 0 && item.status === '待审核' ? html`
                        <span class="quick-action" @click=${() => location.hash = '#/detail/' + item.id}>上传</span>
                      ` : ''}
                    </div>
                  </td>
                  <td>
                    <div class="actions">
                      <a class="link" @click=${() => location.hash = '#/detail/' + item.id}>详情</a>
                      ${this.canApprove(item) ? html`
                        <button class="btn btn-success btn-sm" @click=${() => this.handleApprove(item)}>校验通过</button>
                      ` : ''}
                      ${this.canReject(item) ? html`
                        <button class="btn btn-warning btn-sm" @click=${() => this.openReject(item)}>退回补正</button>
                      ` : ''}
                      ${this.canRelease(item) ? html`
                        <button class="btn btn-primary btn-sm" @click=${() => this.handleRelease(item)}>放行回写</button>
                      ` : ''}
                    </div>
                  </td>
                </tr>
              `)}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  render() {
    const groups = this.groupedList;
    return html`
      <div class="page">
        <div class="toolbar">
          <div class="filters">
            <select class="filter-select" .value=${this.statusFilter} @change=${this.onStatusChange}>
              <option value="all">全部状态</option>
              <option value="待审核">待审核</option>
              <option value="审核通过">审核通过</option>
              <option value="已同步">已同步</option>
            </select>
            <input class="filter-input" type="text" placeholder="搜索编号/客户/产品"
                   .value=${this.keyword}
                   @input=${this.onKeywordChange}
                   @keydown=${this.handleKeydown} />
            <button class="btn btn-default" @click=${this.search}>搜索</button>
          </div>
          <div>
            <button class="btn btn-primary" @click=${this.goBatch}>月底集中处理</button>
            ${this.canCreate() ? html`
              <button class="btn btn-success" style="margin-left:8px" @click=${this.openCreate}>+ 新建报关单证单</button>
            ` : ''}
          </div>
        </div>

        ${this.loading ? html`<div class="empty">加载中...</div>` : ''}

        ${!this.loading && this.list.length === 0 ? html`<div class="empty">暂无数据</div>` : ''}

        ${this.renderGroup('🔴 逾期单据', groups.overdue, 'overdue')}
        ${this.renderGroup('🟠 临期单据（3天内）', groups.approaching, 'approaching')}
        ${this.renderGroup('🟢 正常单据', groups.normal, 'normal')}

        ${this.showCreateModal ? html`
          <div class="modal-mask" @click=${e => { if (e.target === e.currentTarget) this.closeCreate(); }}>
            <div class="modal">
              <div class="modal-header">
                <span class="modal-title">新建报关单证单</span>
                <span class="modal-close" @click=${this.closeCreate}>×</span>
              </div>
              <div class="modal-body">
                <div class="form-row">
                  <div class="form-item">
                    <label>客户名称 *</label>
                    <input type="text" .value=${this.formData.customer_name}
                           @input=${e => this.onFormInput(e, 'customer_name')}
                           placeholder="请输入客户名称" />
                  </div>
                  <div class="form-item">
                    <label>产品名称 *</label>
                    <input type="text" .value=${this.formData.product_name}
                           @input=${e => this.onFormInput(e, 'product_name')}
                           placeholder="请输入产品名称" />
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-item">
                    <label>HS编码</label>
                    <input type="text" .value=${this.formData.hs_code}
                           @input=${e => this.onFormInput(e, 'hs_code')}
                           placeholder="请输入HS编码" />
                  </div>
                  <div class="form-item">
                    <label>金额(USD)</label>
                    <input type="number" .value=${this.formData.amount}
                           @input=${e => this.onFormInput(e, 'amount')}
                           placeholder="请输入金额" />
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-item">
                    <label>口岸</label>
                    <input type="text" .value=${this.formData.port}
                           @input=${e => this.onFormInput(e, 'port')}
                           placeholder="如：上海港" />
                  </div>
                  <div class="form-item">
                    <label>目的国</label>
                    <input type="text" .value=${this.formData.destination_country}
                           @input=${e => this.onFormInput(e, 'destination_country')}
                           placeholder="如：美国" />
                  </div>
                </div>
                <div class="form-item">
                  <label>报关截止日期</label>
                  <input type="date" .value=${this.formData.deadline_at}
                         @input=${e => this.onFormInput(e, 'deadline_at')} />
                </div>
                <div class="form-item">
                  <label>材料清单</label>
                  <div class="materials-group">
                    <div class="material-check ${this.formData.materials.commercial_invoice ? 'checked' : ''}"
                         @click=${() => this.toggleMaterial('commercial_invoice')}>
                      <input type="checkbox" .checked=${this.formData.materials.commercial_invoice} />
                      <span>商业发票</span>
                    </div>
                    <div class="material-check ${this.formData.materials.packing_list ? 'checked' : ''}"
                         @click=${() => this.toggleMaterial('packing_list')}>
                      <input type="checkbox" .checked=${this.formData.materials.packing_list} />
                      <span>装箱单</span>
                    </div>
                    <div class="material-check ${this.formData.materials.certificate_of_origin ? 'checked' : ''}"
                         @click=${() => this.toggleMaterial('certificate_of_origin')}>
                      <input type="checkbox" .checked=${this.formData.materials.certificate_of_origin} />
                      <span>原产地证明</span>
                    </div>
                    <div class="material-check ${this.formData.materials.bill_of_lading ? 'checked' : ''}"
                         @click=${() => this.toggleMaterial('bill_of_lading')}>
                      <input type="checkbox" .checked=${this.formData.materials.bill_of_lading} />
                      <span>提单</span>
                    </div>
                  </div>
                </div>
              </div>
              <div class="modal-footer">
                <button class="btn btn-default" @click=${this.closeCreate}>取消</button>
                <button class="btn btn-primary" @click=${this.submitCreate}>创建</button>
              </div>
            </div>
          </div>
        ` : ''}

        ${this.showRejectModal ? html`
          <div class="modal-mask" @click=${e => { if (e.target === e.currentTarget) this.closeReject(); }}>
            <div class="modal" style="max-width:420px">
              <div class="modal-header">
                <span class="modal-title">退回补正</span>
                <span class="modal-close" @click=${this.closeReject}>×</span>
              </div>
              <div class="modal-body">
                <div class="form-item">
                  <label>退回原因 *</label>
                  <textarea rows="4" .value=${this.rejectReason}
                            @input=${e => this.rejectReason = e.target.value}
                            placeholder="请详细描述退回原因，以便业务员补正"></textarea>
                </div>
              </div>
              <div class="modal-footer">
                <button class="btn btn-default" @click=${this.closeReject}>取消</button>
                <button class="btn btn-warning" @click=${this.submitReject}>确认退回</button>
              </div>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  goBatch() {
    location.hash = '#/batch';
  }
}

customElements.define('declaration-list-page', DeclarationListPage);
