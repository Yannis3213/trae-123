import { LitElement, html, css } from 'lit'
import { request, getUserStore } from '../store/userStore.js'

class ReviewView extends LitElement {
  static properties = {
    orders: { type: Array },
    stats: { type: Object },
    total: { type: Number },
    page: { type: Number },
    pageSize: { type: Number },
    filters: { type: Object },
    selectedIds: { type: Array },
    showDetailModal: { type: Boolean },
    selectedOrder: { type: Object },
    showReturnModal: { type: Boolean },
    showBatchModal: { type: Boolean },
    batchAction: { type: String },
    batchResults: { type: Array },
    alert: { type: Object },
    batchTotal: { type: Object },
  }

  constructor() {
    super()
    this.orders = []
    this.stats = {}
    this.total = 0
    this.page = 1
    this.pageSize = 10
    this.filters = { status: '', leaderName: '', period: '', city: '' }
    this.selectedIds = []
    this.showDetailModal = false
    this.selectedOrder = null
    this.showReturnModal = false
    this.showBatchModal = false
    this.batchAction = ''
    this.batchResults = []
    this.alert = null
    this.batchTotal = { total: 0, successCount: 0, failCount: 0 }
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
      const res = await request('/review/orders?' + params.toString())
      if (res.success) {
        this.orders = res.data.list
        this.stats = res.data.stats
        this.total = res.data.total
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
    this.selectedIds = []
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

  toggleSelect(id) {
    if (this.selectedIds.includes(id)) {
      this.selectedIds = this.selectedIds.filter(i => i !== id)
    } else {
      this.selectedIds = [...this.selectedIds, id]
    }
    this.requestUpdate()
  }

  toggleSelectAll() {
    if (this.selectedIds.length === this.orders.length) {
      this.selectedIds = []
    } else {
      this.selectedIds = this.orders.map(o => o.id)
    }
    this.requestUpdate()
  }

  async handleReview(id) {
    if (!confirm('确定要复核通过并同步归档吗？')) return
    const order = this.orders.find(o => o.id === id) || this.selectedOrder
    try {
      const res = await request('/review/orders/' + id + '/review', {
        method: 'POST',
        body: JSON.stringify({
          version: order.version,
          remark: '复核通过',
        }),
      })
      if (res.success) {
        this.showAlert('success', `复核通过（版本 v${res.data.version}）`)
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

  openReturnModal(id) {
    this.returnOrderId = id
    this.showReturnModal = true
  }

  async handleReturn(e) {
    e.preventDefault()
    const form = e.target
    const reason = form.reason.value
    const remark = form.remark.value

    if (!reason) {
      this.showAlert('error', '请填写退回原因')
      return
    }

    try {
      const order = this.orders.find(o => o.id === this.returnOrderId)
      const res = await request('/review/orders/' + this.returnOrderId + '/return', {
        method: 'POST',
        body: JSON.stringify({
          version: order?.version || 1,
          reason,
          remark,
        }),
      })
      if (res.success) {
        this.showAlert('success', '已退回核验环节')
        this.showReturnModal = false
        this.loadData()
      }
    } catch (e) {
      this.showAlert('error', e.message)
    }
  }

  openBatchModal(action) {
    if (this.selectedIds.length === 0) {
      this.showAlert('warning', '请先选择要处理的结算单')
      return
    }
    this.batchAction = action
    this.showBatchModal = true
    this.batchResults = []
    this.batchTotal = { total: 0, successCount: 0, failCount: 0 }
  }

  async handleBatchSubmit(e) {
    e.preventDefault()
    const form = e.target
    const remark = form.remark?.value || ''
    const reason = form.reason?.value || ''

    const items = this.orders
      .filter(o => this.selectedIds.includes(o.id))
      .map(o => ({ id: o.id, version: o.version }))

    try {
      const res = await request('/review/orders/batch', {
        method: 'POST',
        body: JSON.stringify({
          items,
          action: this.batchAction,
          remark,
          reason,
        }),
      })
      if (res.success) {
        this.batchResults = res.data.results
        this.batchTotal = {
          total: res.data.total,
          successCount: res.data.successCount,
          failCount: res.data.failCount,
        }
        if (res.data.failCount === 0) {
          this.showAlert('success', `批量处理完成：${res.data.successCount} 条成功`)
        }
      }
    } catch (e) {
      this.showAlert('error', e.message)
    }
  }

  closeBatchModal() {
    this.showBatchModal = false
    const hasSuccess = this.batchResults.some(r => r.success)
    this.batchResults = []
    if (hasSuccess || this.batchTotal?.successCount > 0) {
      this.selectedIds = []
      this.loadData()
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

  canReview(order) {
    return order.status === '审核通过' && order.currentNode === 'review'
  }

  canReturn(order) {
    return order.status === '审核通过' && order.currentNode === 'review'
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
            <div class="stat-label">待我复核</div>
            <div class="stat-value">${this.stats.total || 0}</div>
          </div>
          <div class="stat-card stat-warning">
            <div class="stat-label">临期</div>
            <div class="stat-value">${this.stats.nearDue || 0}</div>
          </div>
          <div class="stat-card stat-danger">
            <div class="stat-label">逾期</div>
            <div class="stat-value">${this.stats.overdue || 0}</div>
          </div>
          <div class="stat-card stat-success">
            <div class="stat-label">已归档</div>
            <div class="stat-value">${this.stats.synced || 0}</div>
          </div>
        </div>

        ${this.selectedIds.length > 0 ? html`
          <div class="batch-bar">
            <div class="batch-info">
              已选择 <strong>${this.selectedIds.length}</strong> 条结算单
            </div>
            <div class="batch-actions">
              <button class="btn btn-success btn-sm" @click=${() => this.openBatchModal('review')}>批量复核归档</button>
              <button class="btn btn-danger btn-sm" @click=${() => this.openBatchModal('return')}>批量退回</button>
            </div>
          </div>
        ` : ''}

        <div class="page-card">
          <div class="page-title">
            <span>复核归档 - 团长结算单复核</span>
          </div>

          <div class="filter-bar">
            <div class="filter-item">
              <label>状态：</label>
              <select name="status" .value=${this.filters.status} @change=${this.handleFilterChange}>
                <option value="">全部</option>
                <option value="审核通过">待复核</option>
                <option value="已同步">已归档</option>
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
              <button class="btn btn-default btn-sm" @click=${() => { this.filters = { status: '', leaderName: '', period: '', city: '' }; this.page = 1; this.loadData() }}>重置</button>
            </div>
          </div>

          <table class="data-table">
            <thead>
              <tr>
                <th style="width: 40px;">
                  <input type="checkbox" class="checkbox"
                         .checked=${this.selectedIds.length === this.orders.length && this.orders.length > 0}
                         @change=${this.toggleSelectAll}>
                </th>
                <th>结算单号</th>
                <th>团长</th>
                <th>版本</th>
                <th>销售总额</th>
                <th>佣金</th>
                <th>状态</th>
                <th>预警</th>
                <th>到期日期</th>
                <th>处理人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${this.orders.length === 0 ? html`
                <tr><td colspan="11"><div class="empty-state">暂无待复核的结算单</div></td></tr>
              ` : this.orders.map(order => html`
                <tr>
                  <td>
                    <input type="checkbox" class="checkbox"
                           .checked=${this.selectedIds.includes(order.id)}
                           @change=${() => this.toggleSelect(order.id)}>
                  </td>
                  <td>${order.orderNo}</td>
                  <td>${order.leaderName}</td>
                  <td><span style="display:inline-block;padding:1px 6px;background:#e6f7ff;color:#1890ff;border-radius:2px;font-size:11px;">v${order.version}</span></td>
                  <td>¥${order.totalAmount?.toFixed(2)}</td>
                  <td>¥${order.commission?.toFixed(2)}</td>
                  <td><span class="status-tag ${this.getStatusClass(order.status)}">${order.status}</span></td>
                  <td><span class="warning-tag ${this.getWarningClass(order.warningLevel)}">${this.getWarningText(order.warningLevel)}</span></td>
                  <td>${this.formatDate(order.dueDate)}</td>
                  <td><span style="display:inline-block;padding:1px 6px;background:#f0f5ff;color:#2f54eb;border-radius:2px;font-size:11px;">${order.handlerName || '-'}</span></td>
                  <td>
                    <button class="link-btn" @click=${() => this.loadDetail(order.id)}>详情</button>
                    ${this.canReview(order) ? html`
                      <button class="link-btn" style="color: #52c41a;" @click=${() => this.handleReview(order.id)}>复核通过</button>
                    ` : ''}
                    ${this.canReturn(order) ? html`
                      <button class="link-btn" style="color: #ff4d4f;" @click=${() => this.openReturnModal(order.id)}>退回</button>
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

        ${this.showDetailModal && this.selectedOrder ? this.renderDetailModal() : ''}
        ${this.showReturnModal ? this.renderReturnModal() : ''}
        ${this.showBatchModal ? this.renderBatchModal() : ''}
      </div>
    `
  }

  renderDetailModal() {
    const order = this.selectedOrder
    const steps = [
      { key: 'registration', label: '登记', done: true },
      { key: 'verification', label: '核验', done: true },
      { key: 'review', label: '复核', active: true, done: order.status === '已同步' },
      { key: 'archive', label: '归档', done: order.status === '已同步' },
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
                <div class="detail-item">
                  <span class="detail-label">登记人：</span>
                  <span class="detail-value">${order.registrarName || '-'}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">审核人：</span>
                  <span class="detail-value">${order.auditorName || '-'}</span>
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
                      <small style="color: #999;">[${att.category}]</small>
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
            ${this.canReturn(order) ? html`
              <button class="btn btn-danger" @click=${() => { this.showDetailModal = false; this.openReturnModal(order.id) }}>退回核验</button>
            ` : ''}
            ${this.canReview(order) ? html`
              <button class="btn btn-success" @click=${() => this.handleReview(order.id)}>复核通过并归档</button>
            ` : ''}
          </div>
        </div>
      </div>
    `
  }

  renderReturnModal() {
    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) this.showReturnModal = false }}>
        <div class="modal" style="max-width: 500px;">
          <div class="modal-header">
            <div class="modal-title">退回核验环节</div>
            <button class="modal-close" @click=${() => this.showReturnModal = false}>×</button>
          </div>
          <form @submit=${this.handleReturn}>
            <div class="modal-body">
              <div class="form-group">
                <label>退回原因<span class="required">*</span></label>
                <select name="reason" required>
                  <option value="">请选择原因</option>
                  <option value="审核流程有误">审核流程有误</option>
                  <option value="材料不齐全">材料不齐全</option>
                  <option value="数据有异议">数据有异议</option>
                  <option value="其他原因">其他原因</option>
                </select>
              </div>
              <div class="form-group">
                <label>详细说明</label>
                <textarea name="remark" rows="3" placeholder="请输入详细说明"></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-default" @click=${() => this.showReturnModal = false}>取消</button>
              <button type="submit" class="btn btn-danger">确认退回</button>
            </div>
          </form>
        </div>
      </div>
    `
  }

  renderBatchModal() {
    const isReview = this.batchAction === 'review'
    const title = isReview ? '批量复核归档' : '批量退回核验'

    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget && this.batchResults.length === 0) this.closeBatchModal() }}>
        <div class="modal" style="max-width: 550px;">
          <div class="modal-header">
            <div class="modal-title">${title}（${this.selectedIds.length} 条）</div>
            <button class="modal-close" @click=${this.closeBatchModal}>×</button>
          </div>
          ${this.batchResults.length === 0 ? html`
            <form @submit=${this.handleBatchSubmit}>
              <div class="modal-body">
                <div class="alert alert-info">
                  即将对 <strong>${this.selectedIds.length}</strong> 条结算单执行${isReview ? '复核归档' : '退回核验'}操作。
                </div>
                ${!isReview ? html`
                  <div class="form-group">
                    <label>退回原因<span class="required">*</span></label>
                    <select name="reason" required>
                      <option value="">请选择原因</option>
                      <option value="审核流程有误">审核流程有误</option>
                      <option value="材料不齐全">材料不齐全</option>
                      <option value="其他原因">其他原因</option>
                    </select>
                  </div>
                ` : ''}
                <div class="form-group">
                  <label>备注</label>
                  <textarea name="remark" rows="2" placeholder="请输入备注"></textarea>
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-default" @click=${this.closeBatchModal}>取消</button>
                <button type="submit" class="btn ${isReview ? 'btn-success' : 'btn-danger'}">
                  确认${isReview ? '归档' : '退回'}
                </button>
              </div>
            </form>
          ` : html`
            <div class="modal-body">
              <div class="alert ${this.batchTotal?.failCount === 0 ? 'alert-success' : 'alert-warning'}">
                批量处理完成：共 ${this.batchTotal?.total || this.batchResults.length} 条，
                成功 ${this.batchTotal?.successCount || this.batchResults.filter(r => r.success).length} 条，
                失败 ${this.batchTotal?.failCount || this.batchResults.filter(r => !r.success).length} 条
              </div>
              <div style="max-height: 300px; overflow-y: auto;">
                ${this.batchResults.map(result => html`
                  <div style="padding: 10px 12px; border-bottom: 1px solid #f0f0f0;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <div style="display: flex; align-items: center; gap: 8px;">
                        <span>${result.success ? '✅' : '❌'}</span>
                        <span style="font-weight: 500;">${result.orderNo || '#' + result.id}</span>
                      </div>
                      ${result.type && !result.success ? html`
                        <span style="display:inline-block;padding:1px 6px;background:#fff7e6;color:#fa8c16;border-radius:2px;font-size:11px;margin-right:6px;">${this.getErrorTypeLabel(result.type)}</span>
                      ` : ''}
                    </div>
                    <div style="margin-top: 4px; font-size: 13px; color: ${result.success ? '#52c41a' : '#ff4d4f'};">
                      ${result.message}
                    </div>
                  </div>
                `)}
              </div>
              ${(this.batchTotal?.failCount || this.batchResults.filter(r => !r.success).length) > 0 ? html`
                <div class="alert alert-info" style="margin-top: 12px; font-size: 13px;">
                  💡 请根据错误类型到详情页处理后再操作。
                </div>
              ` : ''}
            </div>
            <div class="modal-footer">
              <button class="btn btn-primary" @click=${this.closeBatchModal}>完成</button>
            </div>
          `}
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

customElements.define('review-view', ReviewView)
