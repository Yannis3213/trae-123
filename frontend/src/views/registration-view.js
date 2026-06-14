import { LitElement, html, css } from 'lit'
import { request, getUserStore } from '../store/userStore.js'

class RegistrationView extends LitElement {
  static properties = {
    orders: { type: Array },
    stats: { type: Object },
    total: { type: Number },
    page: { type: Number },
    pageSize: { type: Number },
    filters: { type: Object },
    showCreateModal: { type: Boolean },
    showDetailModal: { type: Boolean },
    showCorrectModal: { type: Boolean },
    showAttachmentModal: { type: Boolean },
    showResolveModal: { type: Boolean },
    showNoteModal: { type: Boolean },
    selectedOrder: { type: Object },
    selectedException: { type: Object },
    attachmentInfo: { type: Object },
    attachmentCategories: { type: Array },
    leaders: { type: Array },
    alert: { type: Object },
  }

  constructor() {
    super()
    this.orders = []
    this.stats = {}
    this.total = 0
    this.page = 1
    this.pageSize = 10
    this.filters = { status: '', leaderName: '', period: '', city: '', warningLevel: '' }
    this.showCreateModal = false
    this.showDetailModal = false
    this.showCorrectModal = false
    this.showAttachmentModal = false
    this.showResolveModal = false
    this.showNoteModal = false
    this.selectedOrder = null
    this.selectedException = null
    this.attachmentInfo = { fileName: '', category: 'sales_report', fileType: 'application/pdf', fileSize: 102400, fileUrl: '', remark: '' }
    this.attachmentCategories = []
    this.leaders = []
    this.alert = null
  }

  firstUpdated() {
    this.loadData()
    this.loadLeaders()
    this.loadAttachmentCategories()
  }

  static styles = css`
    :host { display: block; }
    .attachment-list { display: flex; flex-direction: column; gap: 8px; }
    .attachment-item { display: flex; align-items: center; gap: 8px; padding: 8px 12px; background: #f5f5f5; border-radius: 4px; }
    .attachment-item .att-category { padding: 2px 8px; background: #e6f7ff; color: #1890ff; border-radius: 2px; font-size: 12px; }
    .attachment-item .att-delete { margin-left: auto; color: #ff4d4f; cursor: pointer; font-size: 13px; }
    .correct-form { display: flex; flex-direction: column; gap: 16px; }
    .badge-required { display: inline-block; padding: 1px 6px; background: #ff4d4f; color: #fff; font-size: 11px; border-radius: 2px; margin-left: 6px; }
    .exception-item { padding: 12px; background: #fff2f0; border: 1px solid #ffccc7; border-radius: 4px; margin-bottom: 8px; }
    .exception-item.resolved { background: #f6ffed; border-color: #b7eb8f; }
    .exception-item .exc-actions { margin-top: 8px; }
    .note-list { display: flex; flex-direction: column; gap: 8px; }
    .note-item { padding: 10px 12px; background: #fafafa; border-radius: 4px; }
    .detail-tabs { display: flex; border-bottom: 1px solid #e8e8e8; margin-bottom: 16px; }
    .detail-tab { padding: 10px 16px; cursor: pointer; border-bottom: 2px solid transparent; font-size: 14px; }
    .detail-tab.active { border-bottom-color: #1890ff; color: #1890ff; font-weight: 500; }
  `

  async loadAttachmentCategories() {
    try {
      const res = await request('/attachment-categories')
      if (res.success) {
        this.attachmentCategories = res.data
      }
    } catch (e) { console.error(e) }
  }

  async loadData() {
    try {
      const params = new URLSearchParams({
        page: this.page,
        pageSize: this.pageSize,
        ...this.filters,
      })
      const res = await request('/registration/orders?' + params.toString())
      if (res.success) {
        this.orders = res.data.list
        this.stats = res.data.stats
        this.total = res.data.total
      }
    } catch (e) {
      this.showAlert('error', e.message)
    }
  }

  async loadLeaders() {
    try {
      const res = await request('/registration/leaders')
      if (res.success) {
        this.leaders = res.data
      }
    } catch (e) {
      console.error(e)
    }
  }

  async loadDetail(id) {
    try {
      const res = await request('/registration/orders/' + id)
      if (res.success) {
        this.selectedOrder = res.data
        this.showDetailModal = true
      }
    } catch (e) {
      this.showAlert('error', e.message)
    }
  }

  handleFilterChange(e) {
    const { name, value } = e.target
    this.filters = { ...this.filters, [name]: value }
    this.page = 1
    this.loadData()
  }

  handleSearch() {
    this.page = 1
    this.loadData()
  }

  handleReset() {
    this.filters = { status: '', leaderName: '', period: '', city: '', warningLevel: '' }
    this.page = 1
    this.loadData()
  }

  handlePageChange(newPage) {
    if (newPage < 1 || newPage > Math.ceil(this.total / this.pageSize)) return
    this.page = newPage
    this.loadData()
  }

  showAlert(type, message, errType = '') {
    this.alert = { type, message, errType }
    setTimeout(() => { this.alert = null }, 4500)
  }

  getErrorTypeLabel(type) {
    const labels = {
      version_conflict: '版本冲突',
      handler_mismatch: '处理人不匹配',
      node_mismatch: '节点不匹配',
      status_mismatch: '状态不匹配',
      overdue_blocked: '逾期被拦截',
      evidence_missing: '缺少证据',
      permission_denied: '权限不足',
      transaction_error: '事务错误',
    }
    return labels[type] || type || '操作失败'
  }

  async handleSubmit(e) {
    e.preventDefault()
    const form = e.target
    const formData = new FormData(form)

    const leaderId = parseInt(formData.get('leaderId'))
    const leader = this.leaders.find(l => l.id === leaderId)

    const data = {
      leaderId,
      leaderName: leader?.leaderName || '',
      leaderPhone: leader?.leaderPhone || '',
      communityName: leader?.communityName || '',
      city: leader?.city || '',
      period: formData.get('period'),
      totalAmount: parseFloat(formData.get('totalAmount')) || 0,
      commission: parseFloat(formData.get('commission')) || 0,
      remark: formData.get('remark'),
      attachments: [],
    }

    try {
      const res = await request('/registration/orders', {
        method: 'POST',
        body: JSON.stringify(data),
      })
      if (res.success) {
        this.showAlert('success', '创建成功')
        this.showCreateModal = false
        this.loadData()
      }
    } catch (e) {
      this.showAlert('error', e.message)
    }
  }

  async handleSubmitForAudit(id) {
    if (!confirm('确定要提交审核吗？提交后将流转至核验环节')) return
    const order = this.orders.find(o => o.id === id) || this.selectedOrder
    try {
      const res = await request('/registration/orders/' + id + '/submit', {
        method: 'POST',
        body: JSON.stringify({ version: order.version }),
      })
      if (res.success) {
        this.showAlert('success', `提交成功（版本 v${res.data.version}）`)
        this.loadData()
        if (this.selectedOrder) {
          this.loadDetail(id)
        }
      }
    } catch (e) {
      const errType = e.data?.type || ''
      this.showAlert('error', `${this.getErrorTypeLabel(errType)}：${e.message}`, errType)
    }
  }

  async handleCorrect(e) {
    e.preventDefault()
    const form = e.target
    const formData = new FormData(form)

    const data = {
      totalAmount: parseFloat(formData.get('totalAmount')) || 0,
      commission: parseFloat(formData.get('commission')) || 0,
      remark: formData.get('remark'),
      attachments: [],
      version: this.selectedOrder.version,
    }

    try {
      const res = await request('/registration/orders/' + this.selectedOrder.id + '/correct', {
        method: 'PUT',
        body: JSON.stringify(data),
      })
      if (res.success) {
        this.showAlert('success', '补正成功')
        this.showCorrectModal = false
        this.loadData()
        this.loadDetail(this.selectedOrder.id)
      }
    } catch (e) {
      const errType = e.data?.type || ''
      this.showAlert('error', `${this.getErrorTypeLabel(errType)}：${e.message}`, errType)
    }
  }

  async handleUploadAttachment(e) {
    e.preventDefault()
    const form = e.target
    const formData = new FormData(form)

    const data = {
      fileName: formData.get('fileName'),
      fileType: formData.get('fileType') || 'application/pdf',
      fileSize: parseInt(formData.get('fileSize')) || 102400,
      fileUrl: formData.get('fileUrl') || '#',
      category: formData.get('category'),
      remark: formData.get('remark'),
      version: this.selectedOrder.version,
    }

    if (!data.fileName) {
      this.showAlert('error', '请填写文件名')
      return
    }

    try {
      const res = await request('/orders/' + this.selectedOrder.id + '/attachments', {
        method: 'POST',
        body: JSON.stringify(data),
      })
      if (res.success) {
        this.showAlert('success', `附件上传成功（版本 v${res.data.version}）`)
        this.showAttachmentModal = false
        this.attachmentInfo = { fileName: '', category: 'sales_report', fileType: 'application/pdf', fileSize: 102400, fileUrl: '', remark: '' }
        this.loadDetail(this.selectedOrder.id)
      }
    } catch (e) {
      const errType = e.data?.type || ''
      this.showAlert('error', e.message, errType)
    }
  }

  async handleDeleteAttachment(attId) {
    if (!confirm('确定删除该附件吗？')) return
    try {
      const res = await request('/orders/' + this.selectedOrder.id + '/attachments/' + attId, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: this.selectedOrder.version }),
      })
      if (res.success) {
        this.showAlert('success', `附件已删除（版本 v${res.data.version}）`)
        this.loadDetail(this.selectedOrder.id)
      }
    } catch (e) {
      const errType = e.data?.type || ''
      this.showAlert('error', e.message, errType)
    }
  }

  async handleResolveException(e) {
    e.preventDefault()
    const form = e.target
    const formData = new FormData(form)

    const data = {
      resolveRemark: formData.get('resolveRemark'),
      version: this.selectedOrder.version,
    }

    try {
      const res = await request('/orders/' + this.selectedOrder.id + '/exceptions/' + this.selectedException.id + '/resolve', {
        method: 'POST',
        body: JSON.stringify(data),
      })
      if (res.success) {
        this.showAlert('success', `异常已解决（版本 v${res.data.version}）`)
        this.showResolveModal = false
        this.selectedException = null
        this.loadDetail(this.selectedOrder.id)
      }
    } catch (e) {
      const errType = e.data?.type || ''
      this.showAlert('error', e.message, errType)
    }
  }

  async handleAddNote(e) {
    e.preventDefault()
    const form = e.target
    const formData = new FormData(form)

    const data = {
      noteType: formData.get('noteType') || 'general',
      content: formData.get('content'),
      version: this.selectedOrder.version,
    }

    if (!data.content) {
      this.showAlert('error', '请输入备注内容')
      return
    }

    try {
      const res = await request('/orders/' + this.selectedOrder.id + '/notes', {
        method: 'POST',
        body: JSON.stringify(data),
      })
      if (res.success) {
        this.showAlert('success', `备注添加成功（版本 v${res.data.version}）`)
        this.showNoteModal = false
        this.loadDetail(this.selectedOrder.id)
      }
    } catch (e) {
      const errType = e.data?.type || ''
      this.showAlert('error', e.message, errType)
    }
  }

  getStatusClass(status) {
    switch (status) {
      case '待审核': return 'status-pending'
      case '审核通过': return 'status-approved'
      case '已同步': return 'status-synced'
      case '已退回': return 'status-returned'
      default: return ''
    }
  }

  getWarningClass(level) {
    switch (level) {
      case 'normal': return 'warning-normal'
      case 'neardue': return 'warning-neardue'
      case 'overdue': return 'warning-overdue'
      default: return ''
    }
  }

  getWarningText(level) {
    switch (level) {
      case 'normal': return '正常'
      case 'neardue': return '临期'
      case 'overdue': return '逾期'
      default: return ''
    }
  }

  getCategoryLabel(key) {
    const cat = this.attachmentCategories.find(c => c.key === key)
    return cat ? cat.label : key
  }

  formatDate(dateStr) {
    if (!dateStr) return '-'
    const d = new Date(dateStr)
    return d.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
  }

  formatDateTime(dateStr) {
    if (!dateStr) return '-'
    const d = new Date(dateStr)
    return d.toLocaleString('zh-CN')
  }

  canSubmit(order) {
    return (order.status === '待审核' || order.status === '已退回') && order.currentNode === 'registration'
  }

  canCorrect(order) {
    return order.currentNode === 'registration'
  }

  canManageAttachment(order) {
    const user = getUserStore().getState().currentUser
    return order.currentNode === 'registration' || order.handlerId === user.userId || order.registrarId === user.userId
  }

  render() {
    return html`
      <div>
        ${this.alert ? html`
          <div class="alert alert-${this.alert.type}">
            ${this.alert.errType ? html`<span style="display:inline-block;padding:2px 8px;background:#ff4d4f;color:#fff;border-radius:2px;font-size:12px;margin-right:8px;">${this.getErrorTypeLabel(this.alert.errType)}</span>` : ''}
            ${this.alert.message}
          </div>
        ` : ''}

        <div class="stats-cards">
          <div class="stat-card stat-primary">
            <div class="stat-label">全部结算单</div>
            <div class="stat-value">${this.stats.total || 0}</div>
          </div>
          <div class="stat-card stat-warning">
            <div class="stat-label">待审核</div>
            <div class="stat-value">${this.stats.pending || 0}</div>
          </div>
          <div class="stat-card stat-success">
            <div class="stat-label">审核通过</div>
            <div class="stat-value">${this.stats.approved || 0}</div>
          </div>
          <div class="stat-card stat-danger">
            <div class="stat-label">已退回</div>
            <div class="stat-value">${this.stats.returned || 0}</div>
          </div>
        </div>

        <div class="page-card">
          <div class="page-title">
            <span>团长结算单登记</span>
            <button class="btn btn-primary" @click=${() => this.showCreateModal = true}>
              + 新建结算单
            </button>
          </div>

          <div class="filter-bar">
            <div class="filter-item">
              <label>状态：</label>
              <select name="status" .value=${this.filters.status} @change=${this.handleFilterChange}>
                <option value="">全部</option>
                <option value="待审核">待审核</option>
                <option value="审核通过">审核通过</option>
                <option value="已同步">已同步</option>
                <option value="已退回">已退回</option>
              </select>
            </div>
            <div class="filter-item">
              <label>团长：</label>
              <input type="text" name="leaderName" .value=${this.filters.leaderName}
                     @input=${this.handleFilterChange} placeholder="输入团长姓名">
            </div>
            <div class="filter-item">
              <label>账期：</label>
              <input type="text" name="period" .value=${this.filters.period}
                     @input=${this.handleFilterChange} placeholder="如：2024-06">
            </div>
            <div class="filter-item">
              <label>预警：</label>
              <select name="warningLevel" .value=${this.filters.warningLevel} @change=${this.handleFilterChange}>
                <option value="">全部</option>
                <option value="normal">正常</option>
                <option value="neardue">临期</option>
                <option value="overdue">逾期</option>
              </select>
            </div>
            <div class="filter-item">
              <button class="btn btn-default btn-sm" @click=${this.handleReset}>重置</button>
            </div>
          </div>

          <table class="data-table">
            <thead>
              <tr>
                <th>结算单号</th>
                <th>团长</th>
                <th>社区</th>
                <th>城市</th>
                <th>账期</th>
                <th>销售总额</th>
                <th>佣金</th>
                <th>状态</th>
                <th>预警</th>
                <th>到期日期</th>
                <th>当前处理人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${this.orders.length === 0 ? html`
                <tr><td colspan="12"><div class="empty-state">暂无数据</div></td></tr>
              ` : this.orders.map(order => html`
                <tr>
                  <td>${order.orderNo}</td>
                  <td>${order.leaderName}</td>
                  <td>${order.communityName}</td>
                  <td>${order.city}</td>
                  <td>${order.period}</td>
                  <td>¥${order.totalAmount?.toFixed(2)}</td>
                  <td>¥${order.commission?.toFixed(2)}</td>
                  <td><span class="status-tag ${this.getStatusClass(order.status)}">${order.status}</span></td>
                  <td><span class="warning-tag ${this.getWarningClass(order.warningLevel)}">${this.getWarningText(order.warningLevel)}</span></td>
                  <td>${this.formatDate(order.dueDate)}</td>
                  <td>${order.handlerName || '-'}</td>
                  <td>
                    <button class="link-btn" @click=${() => this.loadDetail(order.id)}>详情</button>
                    ${this.canSubmit(order) ? html`
                      <button class="link-btn" @click=${() => this.handleSubmitForAudit(order.id)}>提交审核</button>
                    ` : ''}
                  </td>
                </tr>
              `)}
            </tbody>
          </table>

          <div class="pagination">
            <button class="pagination-btn" ?disabled=${this.page <= 1} @click=${() => this.handlePageChange(this.page - 1)}>上一页</button>
            <span class="pagination-info">第 ${this.page} 页 / 共 ${Math.ceil(this.total / this.pageSize)} 页</span>
            <button class="pagination-btn" ?disabled=${this.page >= Math.ceil(this.total / this.pageSize)} @click=${() => this.handlePageChange(this.page + 1)}>下一页</button>
          </div>
        </div>

        ${this.showCreateModal ? this.renderCreateModal() : ''}
        ${this.showDetailModal && this.selectedOrder ? this.renderDetailModal() : ''}
        ${this.showCorrectModal && this.selectedOrder ? this.renderCorrectModal() : ''}
        ${this.showAttachmentModal && this.selectedOrder ? this.renderAttachmentModal() : ''}
        ${this.showResolveModal && this.selectedException ? this.renderResolveModal() : ''}
        ${this.showNoteModal && this.selectedOrder ? this.renderNoteModal() : ''}
      </div>
    `
  }

  renderCreateModal() {
    const currentPeriod = new Date().toISOString().slice(0, 7)

    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) this.showCreateModal = false }}>
        <div class="modal">
          <div class="modal-header">
            <div class="modal-title">新建团长结算单</div>
            <button class="modal-close" @click=${() => this.showCreateModal = false}>×</button>
          </div>
          <form @submit=${this.handleSubmit}>
            <div class="modal-body">
              <div class="form-row">
                <div class="form-group">
                  <label>团长<span class="required">*</span></label>
                  <select name="leaderId" required>
                    <option value="">请选择团长</option>
                    ${this.leaders.map(l => html`
                      <option value="${l.id}">${l.leaderName} - ${l.communityName}</option>
                    `)}
                  </select>
                </div>
                <div class="form-group">
                  <label>账期<span class="required">*</span></label>
                  <input type="text" name="period" .value=${currentPeriod} required placeholder="如：2024-06">
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>销售总额（元）<span class="required">*</span></label>
                  <input type="number" name="totalAmount" step="0.01" required>
                </div>
                <div class="form-group">
                  <label>佣金（元）<span class="required">*</span></label>
                  <input type="number" name="commission" step="0.01" required>
                </div>
              </div>
              <div class="form-group">
                <label>备注</label>
                <textarea name="remark" rows="3" placeholder="请输入备注信息"></textarea>
              </div>
              <div class="form-group">
                <label>附件</label>
                <div class="empty-state" style="padding: 20px; background: #fafafa; border-radius: 4px;">
                  <small>创建后可在详情页补充附件（销售明细报表、团长佣金确认单为必填）</small>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-default" @click=${() => this.showCreateModal = false}>取消</button>
              <button type="submit" class="btn btn-primary">创建</button>
            </div>
          </form>
        </div>
      </div>
    `
  }

  renderDetailModal() {
    const order = this.selectedOrder
    const steps = [
      { key: 'registration', label: '登记', done: true },
      { key: 'verification', label: '核验', done: order.currentNode !== 'registration' && order.status !== '已退回' },
      { key: 'review', label: '复核', done: order.status === '已同步' || order.currentNode === 'archive' },
      { key: 'archive', label: '归档', done: order.status === '已同步' },
    ]

    const hasUnresolvedException = (order.exceptionReasons || []).some(e => !e.isResolved)
    const unresolvedCount = (order.exceptionReasons || []).filter(e => !e.isResolved).length

    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) { this.showDetailModal = false; this.selectedOrder = null; } }}>
        <div class="modal" style="max-width: 900px; max-height: 90vh; display: flex; flex-direction: column;">
          <div class="modal-header">
            <div class="modal-title">
              结算单详情 - ${order.orderNo}
              ${hasUnresolvedException ? html`<span class="badge-required">${unresolvedCount}个待解决</span>` : ''}
            </div>
            <button class="modal-close" @click=${() => { this.showDetailModal = false; this.selectedOrder = null }}>×</button>
          </div>
          <div class="modal-body" style="overflow-y: auto;">
            <div class="node-steps">
              ${steps.map((step, idx) => html`
                <div class="step-item ${order.currentNode === step.key ? 'active' : ''} ${step.done ? 'done' : ''}">
                  <div class="step-line"></div>
                  <div class="step-dot">${idx + 1}</div>
                  <div class="step-label">${step.label}</div>
                </div>
              `)}
            </div>

            ${hasUnresolvedException ? html`
              <div class="alert alert-error">
                <strong>⚠️ 存在未解决的异常，请优先处理：</strong>
                ${(order.exceptionReasons || []).filter(e => !e.isResolved).map(e => html`
                  <div style="margin-top: 4px;">• ${e.reason}（${e.operator}，${this.formatDateTime(e.createdAt)}）</div>
                `)}
              </div>
            ` : ''}

            <div class="detail-section">
              <h4>基本信息</h4>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">结算单号：</span>
                  <span class="detail-value">${order.orderNo}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">状态：</span>
                  <span class="detail-value"><span class="status-tag ${this.getStatusClass(order.status)}">${order.status}</span></span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">团长姓名：</span>
                  <span class="detail-value">${order.leaderName}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">联系电话：</span>
                  <span class="detail-value">${order.leaderPhone}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">所属社区：</span>
                  <span class="detail-value">${order.communityName}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">城市：</span>
                  <span class="detail-value">${order.city}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">账期：</span>
                  <span class="detail-value">${order.period}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">版本号：</span>
                  <span class="detail-value">v${order.version}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">销售总额：</span>
                  <span class="detail-value" style="color: #fa8c16; font-weight: 600;">¥${order.totalAmount?.toFixed(2)}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">佣金金额：</span>
                  <span class="detail-value" style="color: #52c41a; font-weight: 600;">¥${order.commission?.toFixed(2)}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">到期日期：</span>
                  <span class="detail-value">
                    ${this.formatDate(order.dueDate)}
                    <span class="warning-tag ${this.getWarningClass(order.warningLevel)}" style="margin-left: 8px;">${this.getWarningText(order.warningLevel)}</span>
                  </span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">当前处理人：</span>
                  <span class="detail-value" style="color: #1890ff; font-weight: 500;">${order.handlerName || '-'}</span>
                </div>
              </div>
              ${order.remark ? html`
                <div class="detail-item" style="margin-top: 8px;">
                  <span class="detail-label">登记备注：</span>
                  <span class="detail-value">${order.remark}</span>
                </div>
              ` : ''}
            </div>

            <div class="detail-section">
              <h4 style="display: flex; align-items: center; justify-content: space-between;">
                <span>附件列表（${order.attachments?.length || 0}）</span>
                ${this.canManageAttachment(order) ? html`
                  <button class="btn btn-primary btn-sm" @click=${() => this.showAttachmentModal = true}>+ 上传附件</button>
                ` : ''}
              </h4>
              ${order.attachments?.length === 0 ? html`
                <div class="empty-state" style="padding: 16px; background: #fff2f0; color: #cf1322;">
                  暂无附件。至少需要上传「销售明细报表」和「团长佣金确认单」才能提交审核。
                </div>
              ` : html`
                <div style="margin-bottom: 12px;">
                  <small style="color: #666;">
                    必选附件：
                    ${this.attachmentCategories.filter(c => c.required && c.node === 'registration').map(c => html`
                      <span style="margin-right: 12px;">
                        ${order.attachments?.some(a => a.category === c.key) ? '✅' : '❌'} ${c.label}
                      </span>
                    `)}
                  </small>
                </div>
                <div class="attachment-list">
                  ${order.attachments.map(att => html`
                    <div class="attachment-item">
                      <span>📄</span>
                      <span class="att-category">${this.getCategoryLabel(att.category)}</span>
                      <span style="font-weight: 500;">${att.fileName}</span>
                      <small style="color: #999;">(${(att.fileSize / 1024).toFixed(1)}KB)</small>
                      <small style="color: #999; margin-left: auto;">${att.uploader}，${this.formatDateTime(att.createdAt)}</small>
                      ${this.canManageAttachment(order) ? html`
                        <span class="att-delete" @click=${() => this.handleDeleteAttachment(att.id)}>删除</span>
                      ` : ''}
                    </div>
                  `)}
                </div>
              `}
            </div>

            ${order.exceptionReasons?.length > 0 ? html`
              <div class="detail-section">
                <h4>异常原因记录</h4>
                ${order.exceptionReasons.map(exc => html`
                  <div class="exception-item ${exc.isResolved ? 'resolved' : ''}">
                    <div style="display: flex; align-items: flex-start; justify-content: space-between;">
                      <div>
                        <div style="font-weight: 500;">${exc.isResolved ? '✅ 已解决' : '❌ 待解决'}：${exc.reason}</div>
                        <div style="font-size: 12px; color: #666; margin-top: 4px;">
                          节点：${this.getNodeName(exc.node)} | 操作人：${exc.operator} | 时间：${this.formatDateTime(exc.createdAt)}
                          ${exc.isResolved ? ` | 解决时间：${this.formatDateTime(exc.resolvedAt)}` : ''}
                        </div>
                      </div>
                      ${!exc.isResolved && this.canManageAttachment(order) ? html`
                        <button class="btn btn-sm btn-warning" @click=${() => { this.selectedException = exc; this.showResolveModal = true }}>
                          标记已解决
                        </button>
                      ` : ''}
                    </div>
                  </div>
                `)}
              </div>
            ` : ''}

            <div class="detail-section">
              <h4 style="display: flex; align-items: center; justify-content: space-between;">
                <span>审计备注（${order.auditNotes?.length || 0}）</span>
                <button class="btn btn-sm btn-default" @click=${() => this.showNoteModal = true}>+ 添加备注</button>
              </h4>
              ${order.auditNotes?.length === 0 ? html`
                <div class="empty-state" style="padding: 12px;">暂无备注</div>
              ` : html`
                <div class="note-list">
                  ${order.auditNotes.map(note => html`
                    <div class="note-item">
                      <div style="display: flex; justify-content: space-between;">
                        <span style="font-weight: 500;">${note.operator}</span>
                        <small style="color: #999;">${this.formatDateTime(note.createdAt)}</small>
                      </div>
                      <div style="margin-top: 4px; color: #333;">${note.content}</div>
                    </div>
                  `)}
                </div>
              `}
            </div>

            <div class="detail-section">
              <h4>处理记录</h4>
              <ul class="timeline">
                ${(order.processRecords || []).map(record => html`
                  <li class="timeline-item">
                    <div class="timeline-time">${this.formatDateTime(record.createdAt)}</div>
                    <div class="timeline-content">
                      <span class="timeline-operator">${record.operator}</span>
                      （${this.getRoleName(record.operatorRole)}）
                      ${record.action === 'create' ? '创建了结算单' : ''}
                      ${record.action === 'submit' ? '提交审核' : ''}
                      ${record.action === 'approve' ? '审核通过' : ''}
                      ${record.action === 'return' ? '退回补正' : ''}
                      ${record.action === 'correct' ? '补正了结算单' : ''}
                      ${record.action === 'review' ? '复核通过，同步归档' : ''}
                      ${record.action === 'batch_approve' ? '批量审核通过' : ''}
                      ${record.action === 'batch_return' ? '批量退回' : ''}
                      ${record.action === 'batch_review' ? '批量复核归档' : ''}
                      ${record.action === 'upload_attachment' ? '上传了附件' : ''}
                      ${record.action === 'delete_attachment' ? '删除了附件' : ''}
                      ${record.action === 'resolve_exception' ? '解决了异常' : ''}
                      ${record.action === 'add_note' ? '添加了备注' : ''}
                      ${record.remark ? ` - ${record.remark}` : ''}
                    </div>
                  </li>
                `)}
              </ul>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" @click=${() => { this.showDetailModal = false; this.selectedOrder = null }}>关闭</button>
            ${this.canCorrect(order) ? html`
              <button class="btn btn-warning" @click=${() => this.showCorrectModal = true}>补正结算单</button>
            ` : ''}
            ${this.canSubmit(order) ? html`
              <button class="btn btn-primary" @click=${() => this.handleSubmitForAudit(order.id)}>提交审核</button>
            ` : ''}
          </div>
        </div>
      </div>
    `
  }

  renderCorrectModal() {
    const order = this.selectedOrder
    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) this.showCorrectModal = false }}>
        <div class="modal">
          <div class="modal-header">
            <div class="modal-title">补正结算单 - ${order.orderNo}</div>
            <button class="modal-close" @click=${() => this.showCorrectModal = false}>×</button>
          </div>
          <form @submit=${this.handleCorrect}>
            <div class="modal-body">
              <div class="correct-form">
                <div class="alert alert-warning">
                  <strong>补正须知：</strong>修改后版本号将从 v${order.version} 更新到 v${order.version + 1}，请确认信息无误后提交。
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label>团长姓名</label>
                    <input type="text" .value=${order.leaderName} disabled style="background: #f5f5f5;">
                  </div>
                  <div class="form-group">
                    <label>账期</label>
                    <input type="text" .value=${order.period} disabled style="background: #f5f5f5;">
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-group">
                    <label>销售总额（元）<span class="required">*</span></label>
                    <input type="number" name="totalAmount" step="0.01" .value=${order.totalAmount} required>
                  </div>
                  <div class="form-group">
                    <label>佣金（元）<span class="required">*</span></label>
                    <input type="number" name="commission" step="0.01" .value=${order.commission} required>
                  </div>
                </div>
                <div class="form-group">
                  <label>补正说明（必填，请说明修改原因）</label>
                  <textarea name="remark" rows="3" required placeholder="请详细说明补正原因..."></textarea>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-default" @click=${() => this.showCorrectModal = false}>取消</button>
              <button type="submit" class="btn btn-warning">确认补正</button>
            </div>
          </form>
        </div>
      </div>
    `
  }

  renderAttachmentModal() {
    const registrationCats = this.attachmentCategories.filter(c => c.node === 'registration' || c.node === 'any')
    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) this.showAttachmentModal = false }}>
        <div class="modal">
          <div class="modal-header">
            <div class="modal-title">上传附件</div>
            <button class="modal-close" @click=${() => this.showAttachmentModal = false}>×</button>
          </div>
          <form @submit=${this.handleUploadAttachment}>
            <div class="modal-body">
              <div class="form-group">
                <label>附件类别<span class="required">*</span></label>
                <select name="category" .value=${this.attachmentInfo.category} required>
                  ${registrationCats.map(c => html`
                    <option value="${c.key}">${c.label}${c.required ? '（必填）' : ''}</option>
                  `)}
                </select>
              </div>
              <div class="form-group">
                <label>文件名<span class="required">*</span></label>
                <input type="text" name="fileName" placeholder="如：2024年6月团长销售明细.xlsx" required>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>文件类型</label>
                  <input type="text" name="fileType" placeholder="如：application/pdf" .value="application/pdf">
                </div>
                <div class="form-group">
                  <label>文件大小（字节）</label>
                  <input type="number" name="fileSize" .value="102400">
                </div>
              </div>
              <div class="form-group">
                <label>文件链接</label>
                <input type="text" name="fileUrl" placeholder="演示环境可留空">
              </div>
              <div class="form-group">
                <label>备注说明</label>
                <textarea name="remark" rows="2" placeholder="可选"></textarea>
              </div>
              <div class="alert alert-info" style="font-size: 13px;">
                <strong>💡 说明：</strong>演示环境使用模拟数据上传。生产环境请接入真实文件存储服务。
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-default" @click=${() => this.showAttachmentModal = false}>取消</button>
              <button type="submit" class="btn btn-primary">上传</button>
            </div>
          </form>
        </div>
      </div>
    `
  }

  renderResolveModal() {
    const exc = this.selectedException
    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) this.showResolveModal = false }}>
        <div class="modal">
          <div class="modal-header">
            <div class="modal-title">解决异常</div>
            <button class="modal-close" @click=${() => this.showResolveModal = false}>×</button>
          </div>
          <form @submit=${this.handleResolveException}>
            <div class="modal-body">
              <div class="alert alert-error">
                <strong>异常原因：</strong>${exc.reason}
                <div style="font-size: 12px; margin-top: 4px; opacity: 0.8;">
                  节点：${this.getNodeName(exc.node)} | 操作人：${exc.operator} | ${this.formatDateTime(exc.createdAt)}
                </div>
              </div>
              <div class="form-group">
                <label>解决说明<span class="required">*</span></label>
                <textarea name="resolveRemark" rows="3" required placeholder="请说明已如何解决该异常..."></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-default" @click=${() => this.showResolveModal = false}>取消</button>
              <button type="submit" class="btn btn-primary">标记已解决</button>
            </div>
          </form>
        </div>
      </div>
    `
  }

  renderNoteModal() {
    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) this.showNoteModal = false }}>
        <div class="modal">
          <div class="modal-header">
            <div class="modal-title">添加审计备注</div>
            <button class="modal-close" @click=${() => this.showNoteModal = false}>×</button>
          </div>
          <form @submit=${this.handleAddNote}>
            <div class="modal-body">
              <div class="form-group">
                <label>备注类型</label>
                <select name="noteType">
                  <option value="general">一般备注</option>
                  <option value="coordination">协调说明</option>
                  <option value="evidence">证据补充</option>
                  <option value="other">其他</option>
                </select>
              </div>
              <div class="form-group">
                <label>备注内容<span class="required">*</span></label>
                <textarea name="content" rows="4" required placeholder="请输入备注内容..."></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-default" @click=${() => this.showNoteModal = false}>取消</button>
              <button type="submit" class="btn btn-primary">添加</button>
            </div>
          </form>
        </div>
      </div>
    `
  }

  getRoleName(role) {
    const names = {
      registrar: '登记员',
      auditor: '审核主管',
      reviewer: '复核负责人',
    }
    return names[role] || role
  }

  getNodeName(node) {
    const names = {
      registration: '登记',
      verification: '核验',
      review: '复核',
      archive: '归档',
    }
    return names[node] || node
  }
}

customElements.define('registration-view', RegistrationView)
