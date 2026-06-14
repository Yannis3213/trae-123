import { LitElement, html, css } from 'lit'
import { request, getUserStore } from '../store/userStore.js'

class WarningView extends LitElement {
  static properties = {
    groups: { type: Object },
    stats: { type: Object },
    activeTab: { type: String },
    showDetailModal: { type: Boolean },
    selectedOrder: { type: Object },
    alert: { type: Object },
  }

  constructor() {
    super()
    this.groups = { normal: [], neardue: [], overdue: [] }
    this.stats = { normal: 0, nearDue: 0, overdue: 0 }
    this.activeTab = 'all'
    this.showDetailModal = false
    this.selectedOrder = null
    this.alert = null
  }

  firstUpdated() {
    this.loadData()
  }

  static styles = css`
    :host { display: block; }
  `

  async loadData() {
    try {
      const user = getUserStore().getState().currentUser
      let endpoint = ''
      if (user?.role === 'registrar' || user?.role === 'auditor' || user?.role === 'reviewer') {
        endpoint = '/' + (user.role === 'registrar' ? 'registration' : user.role === 'auditor' ? 'verification' : 'review') + '/warnings'
      }
      const level = this.activeTab === 'all' ? '' : this.activeTab
      const res = await request(endpoint + '?level=' + level)
      if (res.success) {
        this.groups = res.data.groups
        this.stats = res.data.stats
      }
    } catch (e) {
      this.showAlert('error', e.message)
    }
  }

  async loadDetail(id) {
    try {
      const user = getUserStore().getState().currentUser
      let endpoint = ''
      if (user?.role === 'registrar') endpoint = '/registration'
      else if (user?.role === 'auditor') endpoint = '/verification'
      else if (user?.role === 'reviewer') endpoint = '/review'

      const res = await request(endpoint + '/orders/' + id)
      if (res.success) {
        this.selectedOrder = res.data
        this.showDetailModal = true
      }
    } catch (e) {
      this.showAlert('error', e.message)
    }
  }

  showAlert(type, message) {
    this.alert = { type, message }
    setTimeout(() => { this.alert = null }, 3000)
  }

  switchTab(tab) {
    this.activeTab = tab
    this.loadData()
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

  getDaysLeft(dueDateStr) {
    if (!dueDateStr) return 0
    const due = new Date(dueDateStr)
    const now = new Date()
    const diff = Math.ceil((due - now) / (1000 * 60 * 60 * 24))
    return diff
  }

  render() {
    const tabs = [
      { key: 'all', label: '全部', count: (this.stats.normal || 0) + (this.stats.nearDue || 0) + (this.stats.overdue || 0) },
      { key: 'normal', label: '正常', count: this.stats.normal || 0 },
      { key: 'neardue', label: '临期', count: this.stats.nearDue || 0 },
      { key: 'overdue', label: '逾期', count: this.stats.overdue || 0 },
    ]

    return html`
      <div>
        ${this.alert ? html`
          <div class="alert alert-${this.alert.type}">${this.alert.message}</div>
        ` : ''}

        <div class="stats-cards">
          <div class="stat-card">
            <div class="stat-label">待处理总计</div>
            <div class="stat-value">${(this.stats.normal || 0) + (this.stats.nearDue || 0) + (this.stats.overdue || 0)}</div>
          </div>
          <div class="stat-card stat-success">
            <div class="stat-label">正常</div>
            <div class="stat-value">${this.stats.normal || 0}</div>
          </div>
          <div class="stat-card stat-warning">
            <div class="stat-label">临期（3天内）</div>
            <div class="stat-value">${this.stats.nearDue || 0}</div>
          </div>
          <div class="stat-card stat-danger">
            <div class="stat-label">已逾期</div>
            <div class="stat-value">${this.stats.overdue || 0}</div>
          </div>
        </div>

        <div class="page-card">
          <div class="page-title">
            <span>到期预警</span>
            <button class="btn btn-default btn-sm" @click=${() => this.loadData()}>
              🔄 刷新
            </button>
          </div>

          <div class="tabs">
            ${tabs.map(tab => html`
              <div class="tab-item ${this.activeTab === tab.key ? 'active' : ''}"
                   @click=${() => this.switchTab(tab.key)}>
                ${tab.label} (${tab.count})
              </div>
            `)}
          </div>

          ${this.activeTab === 'all' || this.activeTab === 'overdue' ? this.renderGroup('overdue', '逾期', 'alert-danger') : ''}
          ${this.activeTab === 'all' || this.activeTab === 'neardue' ? this.renderGroup('neardue', '临期', 'alert-warning') : ''}
          ${this.activeTab === 'all' || this.activeTab === 'normal' ? this.renderGroup('normal', '正常', 'alert-info') : ''}
        </div>

        ${this.showDetailModal && this.selectedOrder ? this.renderDetailModal() : ''}
      </div>
    `
  }

  renderGroup(level, label, alertClass) {
    const orders = this.groups[level] || []
    if (orders.length === 0 && this.activeTab !== 'all') {
      return html`<div class="empty-state">暂无${label}数据</div>`
    }
    if (orders.length === 0) return ''

    return html`
      <div class="alert ${alertClass}" style="margin-bottom: 12px;">
        <strong>${label}（${orders.length} 条）</strong>
      </div>
      <table class="data-table" style="margin-bottom: 24px;">
        <thead>
          <tr>
            <th>结算单号</th>
            <th>团长</th>
            <th>社区</th>
            <th>账期</th>
            <th>销售总额</th>
            <th>佣金</th>
            <th>状态</th>
            <th>到期日期</th>
            <th>剩余天数</th>
            <th>当前处理人</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${orders.map(order => html`
            <tr>
              <td>${order.orderNo}</td>
              <td>${order.leaderName}</td>
              <td>${order.communityName}</td>
              <td>${order.period}</td>
              <td>¥${order.totalAmount?.toFixed(2)}</td>
              <td>¥${order.commission?.toFixed(2)}</td>
              <td><span class="status-tag ${this.getStatusClass(order.status)}">${order.status}</span></td>
              <td>${this.formatDate(order.dueDate)}</td>
              <td>
                <span style="color: ${level === 'overdue' ? '#ff4d4f' : level === 'neardue' ? '#fa8c16' : '#52c41a'}; font-weight: 600;">
                  ${this.getDaysLeft(order.dueDate)} 天
                </span>
              </td>
              <td>${order.handlerName || '-'}</td>
              <td>
                <button class="link-btn" @click=${() => this.loadDetail(order.id)}>详情</button>
              </td>
            </tr>
          `)}
        </tbody>
      </table>
    `
  }

  renderDetailModal() {
    const order = this.selectedOrder
    const steps = [
      { key: 'registration', label: '登记', done: true },
      { key: 'verification', label: '核验', done: order.currentNode !== 'verification' && order.status !== '待审核' },
      { key: 'review', label: '复核', done: order.status === '已同步' || order.currentNode === 'archive' },
      { key: 'archive', label: '归档', done: order.status === '已同步' },
    ]

    const daysLeft = this.getDaysLeft(order.dueDate)
    const overdueDays = Math.abs(daysLeft)

    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) { this.showDetailModal = false; this.selectedOrder = null; } }}>
        <div class="modal" style="max-width: 800px;">
          <div class="modal-header">
            <div class="modal-title">结算单详情 - ${order.orderNo}</div>
            <button class="modal-close" @click=${() => { this.showDetailModal = false; this.selectedOrder = null }}>×</button>
          </div>
          <div class="modal-body">
            ${order.warningLevel === 'overdue' ? html`
              <div class="alert alert-error">
                ⚠️ 该结算单已逾期 <strong>${overdueDays}</strong> 天，请尽快处理！
              </div>
            ` : order.warningLevel === 'neardue' ? html`
              <div class="alert alert-warning">
                ⏰ 该结算单将于 <strong>${daysLeft}</strong> 天后到期，请及时处理！
              </div>
            ` : ''}

            <div class="node-steps">
              ${steps.map((step, idx) => html`
                <div class="step-item ${order.currentNode === step.key ? 'active' : ''} ${step.done ? 'done' : ''}">
                  <div class="step-line"></div>
                  <div class="step-dot">${idx + 1}</div>
                  <div class="step-label">${step.label}</div>
                </div>
              `)}
            </div>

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
                  <span class="detail-label">当前节点：</span>
                  <span class="detail-value">${this.getNodeName(order.currentNode)}</span>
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
                    </div>
                  </div>
                `)}
              </div>
            ` : ''}

            <div class="detail-section">
              <h4>处理记录</h4>
              <ul class="timeline">
                ${(order.processRecords || []).map(record => html`
                  <li class="timeline-item">
                    <div class="timeline-time">${this.formatDateTime(record.createdAt)}</div>
                    <div class="timeline-content">
                      <span class="timeline-operator">${record.operator}</span>
                      （${this.getRoleName(record.operatorRole)}）
                      ${this.getActionText(record.action)}
                      ${record.remark ? ` - ${record.remark}` : ''}
                    </div>
                  </li>
                `)}
              </ul>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" @click=${() => { this.showDetailModal = false; this.selectedOrder = null }}>关闭</button>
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

  getActionText(action) {
    const texts = {
      create: '创建了结算单',
      submit: '提交审核',
      approve: '审核通过',
      return: '退回补正',
      correct: '补正了结算单',
      review: '复核通过，同步归档',
      batch_approve: '批量审核通过',
      batch_return: '批量退回',
      batch_review: '批量复核归档',
    }
    return texts[action] || action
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

customElements.define('warning-view', WarningView)
