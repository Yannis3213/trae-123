import { LitElement, html, css } from 'lit'
import { api } from '../api.js'

class ApplicationList extends LitElement {
  static properties = {
    user: { type: Object },
    pageParams: { type: Object },
    applications: { type: Array },
    total: { type: Number },
    loading: { type: Boolean },
    filters: { type: Object },
    selectedItems: { type: Object },
    showAssignModal: { type: Boolean },
    assignTargetId: { type: Number }
  }

  static styles = css`
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
    }
    .page-title {
      font-size: 24px;
      font-weight: 600;
      color: #333;
    }
    .filters {
      background: white;
      padding: 16px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      margin-bottom: 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }
    .filter-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .filter-label {
      font-size: 12px;
      color: #888;
    }
    .filter-input, .filter-select {
      padding: 8px 12px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 14px;
      min-width: 140px;
    }
    .btn {
      padding: 8px 16px;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      transition: all 0.2s;
    }
    .btn-primary {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
    }
    .btn-secondary {
      background: #f0f0f0;
      color: #333;
    }
    .btn-danger {
      background: #ff4d4f;
      color: white;
    }
    .btn:hover {
      opacity: 0.9;
    }
    .btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .table-container {
      background: white;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      overflow: hidden;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th, td {
      padding: 12px 16px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
    }
    th {
      background: #fafafa;
      font-weight: 600;
      font-size: 13px;
      color: #666;
    }
    tr:hover {
      background: #fafafa;
    }
    .status-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
    }
    .status-pending {
      background: #fff7e6;
      color: #fa8c16;
    }
    .status-processing {
      background: #e6f7ff;
      color: #1890ff;
    }
    .status-closed {
      background: #f6ffed;
      color: #52c41a;
    }
    .module-indicator {
      display: flex;
      gap: 4px;
    }
    .module-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #d9d9d9;
    }
    .module-dot.done {
      background: #52c41a;
    }
    .overdue-badge {
      background: #fff2f0;
      color: #ff4d4f;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
    }
    .view-link {
      color: #667eea;
      cursor: pointer;
      margin-right: 12px;
    }
    .view-link:hover {
      text-decoration: underline;
    }
    .checkbox {
      width: 16px;
      height: 16px;
      cursor: pointer;
    }
    .batch-actions {
      display: flex;
      gap: 8px;
      margin-bottom: 12px;
      align-items: center;
    }
    .batch-info {
      color: #888;
      font-size: 13px;
    }
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .modal {
      background: white;
      padding: 24px;
      border-radius: 10px;
      min-width: 400px;
    }
    .modal-title {
      font-size: 18px;
      font-weight: 600;
      margin-bottom: 20px;
    }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 24px;
    }
    .handler-select {
      width: 100%;
      padding: 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 14px;
    }
    .pagination {
      display: flex;
      justify-content: center;
      gap: 8px;
      padding: 16px;
    }
  `

  constructor() {
    super()
    this.applications = []
    this.total = 0
    this.loading = false
    this.filters = {
      status: '',
      handler: '',
      overdue: '',
      missing_docs: '',
      search: '',
      import_batch_no: '',
      offline_ledger_no: ''
    }
    this.selectedItems = {}
    this.showAssignModal = false
    this.assignHandler = ''
    this.assignTargetIds = []
  }

  firstUpdated() {
    if (this.pageParams?.import_batch_no) {
      this.filters.import_batch_no = this.pageParams.import_batch_no
    }
    if (this.pageParams?.offline_ledger_no) {
      this.filters.offline_ledger_no = this.pageParams.offline_ledger_no
    }
    this.loadData()
  }

  async loadData() {
    this.loading = true
    try {
      const params = {
        ...this.filters,
        skip: 0,
        limit: 50
      }
      const result = await api.getApplications(params)
      this.applications = result.items
      this.total = result.total
    } catch (e) {
      console.error('Failed to load applications:', e)
    } finally {
      this.loading = false
    }
  }

  updateFilter(key, value) {
    this.filters = { ...this.filters, [key]: value }
  }

  handleSearch() {
    this.loadData()
  }

  resetFilters() {
    this.filters = {
      status: '',
      handler: '',
      overdue: '',
      missing_docs: '',
      search: '',
      import_batch_no: '',
      offline_ledger_no: ''
    }
    this.loadData()
  }

  toggleSelect(id) {
    const newSelected = { ...this.selectedItems }
    if (newSelected[id]) {
      delete newSelected[id]
    } else {
      const app = this.applications.find(a => a.id === id)
      if (app) {
        newSelected[id] = { id, version: app.version, application_no: app.application_no }
      }
    }
    this.selectedItems = newSelected
  }

  getSelectedCount() {
    return Object.keys(this.selectedItems).length
  }

  navigate(page, params) {
    window.dispatchEvent(new CustomEvent('navigate', { detail: { page, params } }))
  }

  openAssignModal(singleId = null) {
    this.assignTargetIds = singleId ? [singleId] : Object.keys(this.selectedItems).map(Number)
    this.showAssignModal = true
  }

  closeAssignModal() {
    this.showAssignModal = false
    this.assignHandler = ''
    this.assignTargetIds = []
  }

  async handleAssign() {
    if (!this.assignHandler) {
      alert('请选择处理人')
      return
    }

    try {
      for (const id of this.assignTargetIds) {
        const item = this.selectedItems[id] || this.applications.find(a => a.id === id)
        await api.assignApplication(id, {
          application_id: id,
          version: item?.version || 1,
          handler_username: this.assignHandler
        })
      }
      alert('派发成功')
      this.closeAssignModal()
      this.selectedItems = {}
      this.loadData()
    } catch (e) {
      alert(e.message)
    }
  }

  canAssign() {
    if (!this.user) return false
    return ['admin', '门店经理'].includes(this.user.role)
  }

  renderStatusBadge(status) {
    const classMap = {
      '待派发': 'status-pending',
      '处理中': 'status-processing',
      '已关闭': 'status-closed'
    }
    return html`<span class="status-badge ${classMap[status] || ''}">${status}</span>`
  }

  renderModuleIndicators(app) {
    return html`
      <div class="module-indicator" title="过户资料 / 材料补正 / 办结回写">
        <div class="module-dot ${app.has_transfer_documents ? 'done' : ''}" title="过户资料"></div>
        <div class="module-dot ${app.has_material_correction ? 'done' : ''}" title="材料补正"></div>
        <div class="module-dot ${app.has_completion_writeback ? 'done' : ''}" title="办结回写"></div>
      </div>
    `
  }

  render() {
    const selectedCount = this.getSelectedCount()

    return html`
      <div class="page-header">
        <h2 class="page-title">过户申请列表</h2>
      </div>

      <div class="filters">
        <div class="filter-item">
          <span class="filter-label">状态</span>
          <select class="filter-select" .value="${this.filters.status}" @change="${(e) => this.updateFilter('status', e.target.value)}">
            <option value="">全部</option>
            <option value="待派发">待派发</option>
            <option value="处理中">处理中</option>
            <option value="已关闭">已关闭</option>
          </select>
        </div>
        <div class="filter-item">
          <span class="filter-label">处理人</span>
          <input class="filter-input" placeholder="处理人用户名" .value="${this.filters.handler}" @input="${(e) => this.updateFilter('handler', e.target.value)}">
        </div>
        <div class="filter-item">
          <span class="filter-label">逾期</span>
          <select class="filter-select" .value="${this.filters.overdue}" @change="${(e) => this.updateFilter('overdue', e.target.value)}">
            <option value="">全部</option>
            <option value="true">是</option>
            <option value="false">否</option>
          </select>
        </div>
        <div class="filter-item">
          <span class="filter-label">缺少材料</span>
          <select class="filter-select" .value="${this.filters.missing_docs}" @change="${(e) => this.updateFilter('missing_docs', e.target.value)}">
            <option value="">全部</option>
            <option value="true">是</option>
          </select>
        </div>
        <div class="filter-item">
          <span class="filter-label">搜索</span>
          <input class="filter-input" placeholder="申请编号/车牌号/VIN/买卖方" .value="${this.filters.search}" @input="${(e) => this.updateFilter('search', e.target.value)}">
        </div>
        <div class="filter-item">
          <span class="filter-label">导入批次号</span>
          <input class="filter-input" placeholder="精确匹配批次号" .value="${this.filters.import_batch_no}" @input="${(e) => this.updateFilter('import_batch_no', e.target.value)}">
        </div>
        <div class="filter-item">
          <span class="filter-label">离线台账</span>
          <input class="filter-input" placeholder="模糊匹配离线台账号" .value="${this.filters.offline_ledger_no}" @input="${(e) => this.updateFilter('offline_ledger_no', e.target.value)}">
        </div>
        <div style="display: flex; gap: 8px; align-items: flex-end;">
          <button class="btn btn-primary" @click="${this.handleSearch}">查询</button>
          <button class="btn btn-secondary" @click="${this.resetFilters}">重置</button>
        </div>
      </div>

      ${this.canAssign() ? html`
        <div class="batch-actions">
          ${selectedCount > 0 ? html`
            <span class="batch-info">已选择 ${selectedCount} 项</span>
            <button class="btn btn-primary" @click="${() => this.openAssignModal()}">批量派发</button>
          ` : ''}
        </div>
      ` : ''}

      <div class="table-container">
        <table>
          <thead>
            <tr>
              ${this.canAssign() ? html`<th style="width: 40px;"><input type="checkbox" class="checkbox" @change="${(e) => {
                if (e.target.checked) {
                  const newSelected = {}
                  this.applications.forEach(a => {
                    if (a.status !== '已关闭') {
                      newSelected[a.id] = { id: a.id, version: a.version, application_no: a.application_no }
                    }
                  })
                  this.selectedItems = newSelected
                } else {
                  this.selectedItems = {}
                }
              }}"></th>` : ''}
              <th>申请编号</th>
              <th>车牌号</th>
              <th>车辆型号</th>
              <th>卖方</th>
              <th>买方</th>
              <th>状态</th>
              <th>处理人</th>
              <th>三模块进度</th>
              <th>导入批次</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${this.applications.map(app => html`
              <tr>
                ${this.canAssign() ? html`<td>
                  <input 
                    type="checkbox" 
                    class="checkbox" 
                    ?checked="${!!this.selectedItems[app.id]}"
                    ?disabled="${app.status === '已关闭'}"
                    @change="${() => this.toggleSelect(app.id)}">
                </td>` : ''}
                <td>
                  ${app.application_no}
                  ${app.is_overdue ? html`<span class="overdue-badge">逾期</span>` : ''}
                  ${app.exception_reason ? html`<span class="overdue-badge">异常</span>` : ''}
                </td>
                <td>${app.car_plate || '-'}</td>
                <td>${app.car_model || '-'}</td>
                <td>${app.seller_name || '-'}</td>
                <td>${app.buyer_name || '-'}</td>
                <td>${this.renderStatusBadge(app.status)}</td>
                <td>${app.current_handler || '-'}</td>
                <td>${this.renderModuleIndicators(app)}</td>
                <td>${app.import_batch_no ? app.import_batch_no.slice(-6) : '-'}</td>
                <td>
                  <span class="view-link" @click="${() => this.navigate('detail', { id: app.id })}">详情</span>
                  ${this.canAssign() && app.status !== '已关闭' ? html`
                    <span class="view-link" @click="${() => this.openAssignModal(app.id)}">派发</span>
                  ` : ''}
                </td>
              </tr>
            `)}
          </tbody>
        </table>
        ${this.applications.length === 0 ? html`
          <div style="padding: 40px; text-align: center; color: #888;">暂无数据</div>
        ` : ''}
      </div>

      <div class="pagination">
        <span style="color: #888;">共 ${this.total} 条记录</span>
      </div>

      ${this.showAssignModal ? html`
        <div class="modal-overlay" @click="${(e) => e.target === e.currentTarget && this.closeAssignModal()}">
          <div class="modal">
            <div class="modal-title">派发任务</div>
            <div style="margin-bottom: 16px;">
              <div style="margin-bottom: 8px; font-size: 14px; color: #666;">选择处理人</div>
              <select class="handler-select" .value="${this.assignHandler}" @change="${(e) => this.assignHandler = e.target.value}">
                <option value="">请选择</option>
                <option value="consultant">张顾问 (车源顾问)</option>
                <option value="appraiser">李评估师 (评估师)</option>
                <option value="manager">王经理 (门店经理)</option>
              </select>
            </div>
            <div style="font-size: 13px; color: #888;">
              已选择 ${this.assignTargetIds.length} 项进行派发
            </div>
            <div class="modal-actions">
              <button class="btn btn-secondary" @click="${this.closeAssignModal}">取消</button>
              <button class="btn btn-primary" @click="${this.handleAssign}">确认派发</button>
            </div>
          </div>
        </div>
      ` : ''}
    `
  }
}

customElements.define('application-list', ApplicationList)
