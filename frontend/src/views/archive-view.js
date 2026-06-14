import { LitElement, html, css } from 'lit'
import { request } from '../store/userStore.js'

class ArchiveView extends LitElement {
  static properties = {
    orders: { type: Array },
    total: { type: Number },
    totalAmount: { type: Number },
    totalCommission: { type: Number },
    page: { type: Number },
    pageSize: { type: Number },
    filters: { type: Object },
    showDetailModal: { type: Boolean },
    selectedOrder: { type: Object },
    alert: { type: Object },
  }

  constructor() {
    super()
    this.orders = []
    this.total = 0
    this.totalAmount = 0
    this.totalCommission = 0
    this.page = 1
    this.pageSize = 10
    this.filters = { leaderName: '', period: '', city: '' }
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
      const params = new URLSearchParams({
        page: this.page,
        pageSize: this.pageSize,
        ...this.filters,
      })
      const res = await request('/review/archive?' + params.toString())
      if (res.success) {
        this.orders = res.data.list
        this.total = res.data.total
        this.totalAmount = res.data.totalAmount
        this.totalCommission = res.data.totalCommission
      }
    } catch (e) {
      this.showAlert('error', e.message)
    }
  }

  async loadDetail(id) {
    try {
      const res = await request('/review/orders/' + id)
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

  handlePageChange(newPage) {
    if (newPage < 1 || newPage > Math.ceil(this.total / this.pageSize)) return
    this.page = newPage
    this.loadData()
  }

  showAlert(type, message) {
    this.alert = { type, message }
    setTimeout(() => { this.alert = null }, 3000)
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

  render() {
    return html`
      <div>
        ${this.alert ? html`
          <div class="alert alert-${this.alert.type}">${this.alert.message}</div>
        ` : ''}

        <div class="stats-cards">
          <div class="stat-card stat-success">
            <div class="stat-label">已归档结算单</div>
            <div class="stat-value">${this.total || 0}</div>
          </div>
          <div class="stat-card stat-primary">
            <div class="stat-label">累计销售总额</div>
            <div class="stat-value" style="font-size: 20px;">¥${(this.totalAmount || 0).toFixed(2)}</div>
          </div>
          <div class="stat-card stat-warning">
            <div class="stat-label">累计佣金</div>
            <div class="stat-value" style="font-size: 20px;">¥${(this.totalCommission || 0).toFixed(2)}</div>
          </div>
        </div>

        <div class="page-card">
          <div class="page-title">
            <span>结算台账 - 已归档团长结算单</span>
          </div>

          <div class="filter-bar">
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
              <label>城市：</label>
              <select name="city" .value=${this.filters.city} @change=${this.handleFilterChange}>
                <option value="">全部</option>
                <option value="上海">上海</option>
                <option value="北京">北京</option>
              </select>
            </div>
            <div class="filter-item">
              <button class="btn btn-default btn-sm" @click=${() => { this.filters = { leaderName: '', period: '', city: '' }; this.page = 1; this.loadData() }}>重置</button>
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
                <th>登记人</th>
                <th>审核人</th>
                <th>复核人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${this.orders.length === 0 ? html`
                <tr><td colspan="12"><div class="empty-state">暂无归档数据</div></td></tr>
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
                  <td>${order.registrarName || '-'}</td>
                  <td>${order.auditorName || '-'}</td>
                  <td>${order.reviewerName || '-'}</td>
                  <td>
                    <button class="link-btn" @click=${() => this.loadDetail(order.id)}>详情</button>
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

        ${this.showDetailModal && this.selectedOrder ? this.renderDetailModal() : ''}
      </div>
    `
  }

  renderDetailModal() {
    const order = this.selectedOrder
    const steps = [
      { key: 'registration', label: '登记', done: true },
      { key: 'verification', label: '核验', done: true },
      { key: 'review', label: '复核', done: true },
      { key: 'archive', label: '归档', done: true, active: true },
    ]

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
                <div class="step-item ${step.active ? 'active' : ''} ${step.done ? 'done' : ''}">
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
              </div>
            </div>

            <div class="detail-section">
              <h4>处理人员</h4>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">登记人：</span>
                  <span class="detail-value">${order.registrarName || '-'}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">审核人：</span>
                  <span class="detail-value">${order.auditorName || '-'}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">复核人：</span>
                  <span class="detail-value">${order.reviewerName || '-'}</span>
                </div>
              </div>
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
}

customElements.define('archive-view', ArchiveView)
