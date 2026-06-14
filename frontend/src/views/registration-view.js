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
    selectedOrder: { type: Object },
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
    this.selectedOrder = null
    this.leaders = []
    this.alert = null
  }

  firstUpdated() {
    this.loadData()
    this.loadLeaders()
  }

  static styles = css`
    :host { display: block; }
  `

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

  showAlert(type, message) {
    this.alert = { type, message }
    setTimeout(() => { this.alert = null }, 3000)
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
    if (!confirm('确定要提交审核吗？')) return
    try {
      const res = await request('/registration/orders/' + id + '/submit', { method: 'POST' })
      if (res.success) {
        this.showAlert('success', '提交成功')
        this.loadData()
        if (this.selectedOrder) {
          this.loadDetail(id)
        }
      }
    } catch (e) {
      this.showAlert('error', e.message)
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

  render() {
    return html`
      <div>
        ${this.alert ? html`
          <div class="alert alert-${this.alert.type}">${this.alert.message}</div>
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
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${this.orders.length === 0 ? html`
                <tr><td colspan="11"><div class="empty-state">暂无数据</div></td></tr>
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
                <label>附件上传</label>
                <div class="empty-state" style="padding: 20px; background: #fafafa; border-radius: 4px;">
                  <small>演示环境：创建后可在详情页补充附件</small>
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

    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) { this.showDetailModal = false; this.selectedOrder = null; } }}>
        <div class="modal" style="max-width: 800px;">
          <div class="modal-header">
            <div class="modal-title">结算单详情 - ${order.orderNo}</div>
            <button class="modal-close" @click=${() => { this.showDetailModal = false; this.selectedOrder = null }}>×</button>
          </div>
          <div class="modal-body">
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
                <strong>⚠️ 存在未处理的异常：</strong>
                ${(order.exceptionReasons || []).filter(e => !e.isResolved).map(e => html`
                  <div>• ${e.reason}（${e.operator}，${this.formatDateTime(e.createdAt)}）</div>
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
                  <span class="detail-value">${order.handlerName || '-'}</span>
                </div>
              </div>
            </div>

            <div class="detail-section">
              <h4>附件列表（${order.attachments?.length || 0}）</h4>
              ${order.attachments?.length === 0 ? html`
                <div class="empty-state" style="padding: 16px;">暂无附件</div>
              ` : html`
                <div class="attachment-list">
                  ${order.attachments.map(att => html`
                    <div class="attachment-item">
                      <span>📄</span>
                      <span>${att.fileName}</span>
                      <small style="color: #999;">(${(att.fileSize / 1024).toFixed(1)}KB)</small>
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
                      ${record.remark ? ` - ${record.remark}` : ''}
                    </div>
                  </li>
                `)}
              </ul>
            </div>

            ${order.exceptionReasons?.length > 0 ? html`
              <div class="detail-section">
                <h4>异常原因</h4>
                ${order.exceptionReasons.map(exc => html`
                  <div class="exception-item ${exc.isResolved ? 'resolved' : ''}">
                    <div class="exception-reason">
                      ${exc.isResolved ? '✅' : '❌'} ${exc.reason}
                    </div>
                    <div class="exception-meta">
                      节点：${this.getNodeName(exc.node)} | 操作人：${exc.operator} | ${this.formatDateTime(exc.createdAt)}
                      ${exc.isResolved ? ` | 解决时间：${this.formatDateTime(exc.resolvedAt)}` : ''}
                    </div>
                  </div>
                `)}
              </div>
            ` : ''}
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" @click=${() => { this.showDetailModal = false; this.selectedOrder = null }}>关闭</button>
            ${this.canCorrect(order) ? html`
              <button class="btn btn-warning">补正</button>
            ` : ''}
            ${this.canSubmit(order) ? html`
              <button class="btn btn-primary" @click=${() => this.handleSubmitForAudit(order.id)}>提交审核</button>
            ` : ''}
          </div>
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
