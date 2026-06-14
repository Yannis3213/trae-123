import { LitElement, html, css } from 'lit'
import { request, getUserStore } from '../store/userStore.js'

class VerificationView extends LitElement {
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
    alert: { type: Object },
    batchResults: { type: Array },
    batchTotal: { type: Object },
    showAttachmentModal: { type: Boolean },
    showNoteModal: { type: Boolean },
    showResolveModal: { type: Boolean },
    attachmentInfo: { type: Object },
    attachmentCategories: { type: Array },
    selectedException: { type: Object },
  }

  constructor() {
    super()
    this.orders = []
    this.stats = {}
    this.total = 0
    this.page = 1
    this.pageSize = 10
    this.filters = { status: '', leaderName: '', period: '', city: '', warningLevel: '' }
    this.selectedIds = []
    this.showDetailModal = false
    this.selectedOrder = null
    this.showReturnModal = false
    this.showBatchModal = false
    this.batchAction = ''
    this.alert = null
    this.batchResults = []
    this.batchTotal = { total: 0, successCount: 0, failCount: 0 }
    this.showAttachmentModal = false
    this.showNoteModal = false
    this.showResolveModal = false
    this.attachmentInfo = { fileName: '', category: 'audit_voucher', fileType: 'application/pdf', fileSize: 102400, fileUrl: '', remark: '' }
    this.attachmentCategories = []
    this.selectedException = null
  }

  firstUpdated() {
    this.loadAttachmentCategories()
    this.loadData()
  }

  async loadAttachmentCategories() {
    try {
      const res = await request('/attachment-categories')
      if (res.success) {
        this.attachmentCategories = res.data
      }
    } catch (e) {
      console.warn('加载附件类别失败', e)
    }
  }

  static styles = css`
    :host { display: block; }
    .version-badge { display: inline-block; padding: 1px 6px; background: #e6f7ff; color: #1890ff; border-radius: 2px; font-size: 11px; margin-left: 4px; }
    .handler-badge { display: inline-block; padding: 1px 6px; background: #f0f5ff; color: #2f54eb; border-radius: 2px; font-size: 11px; margin-left: 4px; }
    .error-box { padding: 12px; background: #fff2f0; border: 1px solid #ffccc7; border-radius: 4px; margin-bottom: 16px; }
    .error-box .error-type { display: inline-block; padding: 2px 8px; background: #ff4d4f; color: #fff; border-radius: 2px; font-size: 12px; margin-right: 8px; }
    .result-type-tag { display: inline-block; padding: 1px 6px; border-radius: 2px; font-size: 11px; margin-right: 6px; }
    .result-type-tag.version_conflict { background: #fff7e6; color: #fa8c16; }
    .result-type-tag.handler_mismatch { background: #f9f0ff; color: #722ed1; }
    .result-type-tag.node_mismatch { background: #e6f7ff; color: #1890ff; }
    .result-type-tag.status_mismatch { background: #fff1f0; color: #f5222d; }
    .result-type-tag.overdue_blocked { background: #fff1f0; color: #cf1322; }
    .result-type-tag.evidence_missing { background: #fff2e8; color: #d46b08; }
    .result-type-tag.permission_denied { background: #f9f0ff; color: #9254de; }
  `

  async loadData() {
    try {
      const params = new URLSearchParams({
        page: this.page,
        pageSize: this.pageSize,
        ...this.filters,
      })
      const res = await request('/verification/orders?' + params.toString())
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
      const res = await request('/verification/orders/' + id)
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
      unresolved_exception: '存在未解决异常',
      transaction_error: '事务错误',
      invalid_action: '操作无效',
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

  async handleApprove(id) {
    if (!confirm('确定要审核通过吗？')) return
    const order = this.orders.find(o => o.id === id) || this.selectedOrder
    try {
      const res = await request('/verification/orders/' + id + '/approve', {
        method: 'POST',
        body: JSON.stringify({
          version: order.version,
          remark: '审核通过',
        }),
      })
      if (res.success) {
        this.showAlert('success', `审核通过（版本 v${res.data.version}）`)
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

    const order = this.orders.find(o => o.id === this.returnOrderId) || this.selectedOrder
    try {
      const res = await request('/verification/orders/' + this.returnOrderId + '/return', {
        method: 'POST',
        body: JSON.stringify({
          version: order?.version || 1,
          reason,
          remark,
        }),
      })
      if (res.success) {
        this.showAlert('success', `已退回补正（版本 v${res.data.version}）`)
        this.showReturnModal = false
        this.loadData()
        if (this.selectedOrder) {
          this.loadDetail(this.returnOrderId)
        }
      }
    } catch (e) {
      const errType = e.data?.type || ''
      this.showAlert('error', `${this.getErrorTypeLabel(errType)}：${e.message}`, errType)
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
      const res = await request('/verification/orders/batch', {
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
    if (hasSuccess || this.batchTotal.successCount > 0) {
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

  canApprove(order) {
    return order.status === '待审核' && order.currentNode === 'verification'
  }

  canReturn(order) {
    return order.status === '待审核' && order.currentNode === 'verification'
  }

  render() {
    return html`
      <div>
        ${this.alert ? html`
          <div class="alert alert-${this.alert.type}">
            ${this.alert.errType ? html`<span class="error-type">${this.getErrorTypeLabel(this.alert.errType)}</span>` : ''}
            ${this.alert.message}
          </div>
        ` : ''}

        <div class="stats-cards">
          <div class="stat-card stat-primary">
            <div class="stat-label">待我核验</div>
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
            <div class="stat-label">已通过</div>
            <div class="stat-value">${this.stats.approved || 0}</div>
          </div>
        </div>

        ${this.selectedIds.length > 0 ? html`
          <div class="batch-bar">
            <div class="batch-info">
              已选择 <strong>${this.selectedIds.length}</strong> 条结算单
            </div>
            <div class="batch-actions">
              <button class="btn btn-success btn-sm" @click=${() => this.openBatchModal('approve')}>批量通过</button>
              <button class="btn btn-danger btn-sm" @click=${() => this.openBatchModal('return')}>批量退回</button>
            </div>
          </div>
        ` : ''}

        <div class="page-card">
          <div class="page-title">
            <span>过程核验 - 团长结算单核验</span>
          </div>

          <div class="filter-bar">
            <div class="filter-item">
              <label>状态：</label>
              <select name="status" .value=${this.filters.status} @change=${this.handleFilterChange}>
                <option value="">全部</option>
                <option value="待审核">待审核</option>
                <option value="审核通过">审核通过</option>
                <option value="已退回">已退回</option>
              </select>
            </div>
            <div class="filter-item">
              <label>团长：</label>
              <input type="text" name="leaderName" .value=${this.filters.leaderName}
                     @input=${this.handleFilterChange} placeholder="输入团长姓名">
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
              <button class="btn btn-default btn-sm" @click=${() => { this.filters = { status: '', leaderName: '', period: '', city: '', warningLevel: '' }; this.page = 1; this.loadData() }}>重置</button>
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
                <th>当前处理人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${this.orders.length === 0 ? html`
                <tr><td colspan="11"><div class="empty-state">暂无待核验的结算单</div></td></tr>
              ` : this.orders.map(order => html`
                <tr>
                  <td>
                    <input type="checkbox" class="checkbox"
                           .checked=${this.selectedIds.includes(order.id)}
                           @change=${() => this.toggleSelect(order.id)}>
                  </td>
                  <td>
                    ${order.orderNo}
                    <span class="version-badge">v${order.version}</span>
                  </td>
                  <td>${order.leaderName}</td>
                  <td><span class="version-badge">v${order.version}</span></td>
                  <td>¥${order.totalAmount?.toFixed(2)}</td>
                  <td>¥${order.commission?.toFixed(2)}</td>
                  <td><span class="status-tag ${this.getStatusClass(order.status)}">${order.status}</span></td>
                  <td><span class="warning-tag ${this.getWarningClass(order.warningLevel)}">${this.getWarningText(order.warningLevel)}</span></td>
                  <td>${this.formatDate(order.dueDate)}</td>
                  <td><span class="handler-badge">${order.handlerName || '-'}</span></td>
                  <td>
                    <button class="link-btn" @click=${() => this.loadDetail(order.id)}>详情</button>
                    ${this.canApprove(order) ? html`
                      <button class="link-btn" style="color: #52c41a;" @click=${() => this.handleApprove(order.id)}>通过</button>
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
        ${this.showAttachmentModal ? this.renderAttachmentModal() : ''}
        ${this.showNoteModal ? this.renderNoteModal() : ''}
        ${this.showResolveModal && this.selectedException ? this.renderResolveModal() : ''}
      </div>
    `
  }

  renderDetailModal() {
    const order = this.selectedOrder
    const steps = [
      { key: 'registration', label: '登记', done: true },
      { key: 'verification', label: '核验', active: true, done: order.currentNode !== 'verification' || order.status === '审核通过' },
      { key: 'review', label: '复核', done: order.status === '已同步' || order.currentNode === 'archive' },
      { key: 'archive', label: '归档', done: order.status === '已同步' },
    ]

    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) { this.showDetailModal = false; this.selectedOrder = null; } }}>
        <div class="modal" style="max-width: 820px;">
          <div class="modal-header">
            <div class="modal-title">
              结算单详情 - ${order.orderNo}
              <span class="version-badge">版本 v${order.version}</span>
              <span class="handler-badge">当前处理人：${order.handlerName || '-'}</span>
            </div>
            <button class="modal-close" @click=${() => { this.showDetailModal = false; this.selectedOrder = null }}>×</button>
          </div>
          <div class="modal-body" style="max-height: 75vh; overflow-y: auto;">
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
                  <span class="detail-value"><span class="version-badge">v${order.version}</span></span>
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
                  <span class="detail-value" style="color: #2f54eb; font-weight: 500;">${order.handlerName || '-'}</span>
                </div>
              </div>
            </div>

            <div class="detail-section">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                <h4 style="margin: 0;">附件列表（${order.attachments?.length || 0}）</h4>
                <button class="btn btn-primary btn-sm" @click=${() => { this.showAttachmentModal = true }}>+ 上传附件</button>
              </div>
              ${order.attachments?.length === 0 ? html`
                <div class="empty-state" style="padding: 16px;">暂无附件</div>
              ` : html`
                <div style="margin-bottom: 12px;">
                  <small style="color: #666;">
                    必选附件核验：
                    <span style="margin-right: 12px;">${order.attachments?.some(a => a.category === 'sales_report') ? '✅' : '❌'} 销售明细报表</span>
                    <span style="margin-right: 12px;">${order.attachments?.some(a => a.category === 'commission_confirm') ? '✅' : '❌'} 团长佣金确认单</span>
                    <span>${order.attachments?.some(a => a.category === 'audit_voucher') ? '✅' : '❌'} 审核通过凭证</span>
                  </small>
                </div>
                <div class="attachment-list">
                  ${order.attachments.map(att => html`
                    <div class="attachment-item">
                      <span>📄</span>
                      <span class="att-category">${this.getCategoryLabel(att.category)}</span>
                      <span style="font-weight: 500;">${att.fileName}</span>
                      <small style="color: #999;">[${att.uploader}]</small>
                      <span style="flex: 1;"></span>
                      <span class="link-btn" style="color: #ff4d4f; cursor: pointer;" @click=${() => this.handleDeleteAttachment(att.id)}>删除</span>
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
                    <div style="display: flex; align-items: flex-start;">
                      <span style="margin-right: 6px;">${exc.isResolved ? '✅' : '❌'}</span>
                      <div style="flex: 1;">
                        <div style="font-weight: 500;">${exc.reason}</div>
                        <div style="font-size: 12px; color: #666; margin-top: 2px;">
                          类型：${exc.reasonType || '退回'} | 节点：${this.getNodeName(exc.node)} | 操作人：${exc.operator} | ${this.formatDateTime(exc.createdAt)}
                          ${exc.isResolved ? ` | 解决于：${this.formatDateTime(exc.resolvedAt)}${exc.resolveRemark ? ` - ${exc.resolveRemark}` : ''}` : ' | 【待解决】'}
                        </div>
                      </div>
                      ${!exc.isResolved ? html`
                        <button class="btn btn-sm btn-default" @click=${() => this.openResolveModal(exc)}>解决</button>
                      ` : ''}
                    </div>
                  </div>
                `)}
              </div>
            ` : ''}

            ${order.auditNotes?.length > 0 ? html`
              <div class="detail-section">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                  <h4 style="margin: 0;">审计备注（${order.auditNotes.length}）</h4>
                  <button class="btn btn-default btn-sm" @click=${() => { this.showNoteModal = true }}>+ 添加</button>
                </div>
                <div style="max-height: 200px; overflow-y: auto;">
                  ${order.auditNotes.map(note => html`
                    <div style="padding: 8px 12px; border-bottom: 1px solid #f0f0f0;">
                      <div style="font-size: 13px;">${note.content}</div>
                      <div style="font-size: 11px; color: #999; margin-top: 4px;">
                        ${note.operator} · ${this.formatDateTime(note.createdAt)} · ${note.noteType || '普通'}
                      </div>
                    </div>
                  `)}
                </div>
              </div>
            ` : html`
              <div class="detail-section">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                  <h4 style="margin: 0;">审计备注</h4>
                  <button class="btn btn-default btn-sm" @click=${() => { this.showNoteModal = true }}>+ 添加备注</button>
                </div>
                <div class="empty-state" style="padding: 12px;">暂无备注</div>
              </div>
            `}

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
              <button class="btn btn-danger" @click=${() => { this.showDetailModal = false; this.openReturnModal(order.id) }}>退回补正</button>
            ` : ''}
            ${this.canApprove(order) ? html`
              <button class="btn btn-success" @click=${() => this.handleApprove(order.id)}>审核通过</button>
            ` : ''}
          </div>
        </div>
      </div>
    `
  }

  renderReturnModal() {
    const order = this.orders.find(o => o.id === this.returnOrderId) || this.selectedOrder
    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) this.showReturnModal = false }}>
        <div class="modal" style="max-width: 500px;">
          <div class="modal-header">
            <div class="modal-title">
              退回补正
              ${order ? html`<span class="version-badge">当前版本 v${order.version}</span>` : ''}
            </div>
            <button class="modal-close" @click=${() => this.showReturnModal = false}>×</button>
          </div>
          <form @submit=${this.handleReturn}>
            <div class="modal-body">
              <div class="alert alert-warning">
                <strong>注意：</strong>退回后将流转回登记环节，当前版本 v${order?.version || '-'} 将递增。
              </div>
              <div class="form-group">
                <label>退回原因<span class="required">*</span></label>
                <select name="reason" required>
                  <option value="">请选择原因</option>
                  <option value="缺少销售明细报表">缺少销售明细报表</option>
                  <option value="缺少团长佣金确认单">缺少团长佣金确认单</option>
                  <option value="佣金金额有误">佣金金额有误</option>
                  <option value="销售数据不匹配">销售数据不匹配</option>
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
    const isApprove = this.batchAction === 'approve'
    const title = isApprove ? '批量审核通过' : '批量退回补正'
    const hasResults = this.batchResults.length > 0

    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget && !hasResults) this.closeBatchModal() }}>
        <div class="modal" style="max-width: 620px;">
          <div class="modal-header">
            <div class="modal-title">${title}（${this.selectedIds.length} 条）</div>
            <button class="modal-close" @click=${this.closeBatchModal}>×</button>
          </div>
          ${!hasResults ? html`
            <form @submit=${this.handleBatchSubmit}>
              <div class="modal-body">
                <div class="alert alert-info">
                  即将对 <strong>${this.selectedIds.length}</strong> 条结算单执行${isApprove ? '审核通过' : '退回补正'}操作。
                  <div style="margin-top: 6px; font-size: 12px; color: #555;">
                    系统将对每条结算单单独校验：版本号、当前处理人、节点、状态、必选附件、是否逾期。
                  </div>
                </div>
                <div class="form-group">
                  <label>将处理的结算单（含版本号）</label>
                  <div style="max-height: 160px; overflow-y: auto; border: 1px solid #eee; border-radius: 4px;">
                    ${this.orders.filter(o => this.selectedIds.includes(o.id)).map(o => html`
                      <div style="padding: 6px 10px; border-bottom: 1px solid #f0f0f0; display: flex; justify-content: space-between; align-items: center;">
                        <div>
                          <span>${o.orderNo}</span>
                          <span style="margin-left: 6px; color: #999;">${o.leaderName}</span>
                        </div>
                        <div style="display: flex; gap: 8px; align-items: center;">
                          <span class="handler-badge">${o.handlerName || '-'}</span>
                          <span class="version-badge">v${o.version}</span>
                          <span class="warning-tag ${this.getWarningClass(o.warningLevel)}">${this.getWarningText(o.warningLevel)}</span>
                        </div>
                      </div>
                    `)}
                  </div>
                </div>
                ${!isApprove ? html`
                  <div class="form-group">
                    <label>退回原因<span class="required">*</span></label>
                    <select name="reason" required>
                      <option value="">请选择原因</option>
                      <option value="缺少销售明细报表">缺少销售明细报表</option>
                      <option value="缺少团长佣金确认单">缺少团长佣金确认单</option>
                      <option value="材料不全">材料不全</option>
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
                <button type="submit" class="btn ${isApprove ? 'btn-success' : 'btn-danger'}">
                  确认${isApprove ? '通过' : '退回'}
                </button>
              </div>
            </form>
          ` : html`
            <div class="modal-body">
              <div class="alert ${this.batchTotal.failCount === 0 ? 'alert-success' : 'alert-warning'}">
                批量处理完成：共 ${this.batchTotal.total} 条，
                <span style="color: #52c41a; font-weight: 600;">成功 ${this.batchTotal.successCount} 条</span>，
                <span style="color: #ff4d4f; font-weight: 600;">失败 ${this.batchTotal.failCount} 条</span>
              </div>
              <div style="max-height: 340px; overflow-y: auto;">
                ${this.batchResults.map(result => html`
                  <div style="padding: 10px 12px; border-bottom: 1px solid #f0f0f0;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <div style="display: flex; align-items: center; gap: 8px;">
                        <span>${result.success ? '✅' : '❌'}</span>
                        <span style="font-weight: 500;">${result.orderNo || '#' + result.id}</span>
                      </div>
                      ${result.type && !result.success ? html`
                        <span class="result-type-tag ${result.type}">${this.getErrorTypeLabel(result.type)}</span>
                      ` : ''}
                    </div>
                    <div style="margin-top: 4px; font-size: 13px; color: ${result.success ? '#52c41a' : '#ff4d4f'};">
                      ${result.message}
                    </div>
                  </div>
                `)}
              </div>
              ${this.batchTotal.failCount > 0 ? html`
                <div class="alert alert-info" style="margin-top: 12px; font-size: 13px;">
                  <strong>💡 提示：</strong>失败的结算单不会影响成功条目。请根据每条错误类型（版本冲突、越权、逾期、缺证据等）到详情页单独处理后再操作。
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

  renderAttachmentModal() {
    const order = this.selectedOrder
    const cats = this.attachmentCategories.filter(c => c.node === 'verification' || c.node === 'any')
    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) this.showAttachmentModal = false }}>
        <div class="modal" style="max-width: 480px;">
          <div class="modal-header">
            <div class="modal-title">
              上传附件
              ${order ? html`<span class="version-badge">当前版本 v${order.version}</span>` : ''}
            </div>
            <button class="modal-close" @click=${() => this.showAttachmentModal = false}>×</button>
          </div>
          <form @submit=${this.handleUploadAttachment}>
            <div class="modal-body">
              <div class="form-group">
                <label>附件类别<span class="required">*</span></label>
                <select name="category" .value=${this.attachmentInfo.category} required>
                  ${cats.map(c => html`<option value=${c.key}>${c.label}${c.required ? '（必填）' : ''}</option>`)}
                </select>
              </div>
              <div class="form-group">
                <label>文件名<span class="required">*</span></label>
                <input type="text" name="fileName" .value=${this.attachmentInfo.fileName} placeholder="请输入文件名">
              </div>
              <div class="form-group">
                <label>文件地址</label>
                <input type="text" name="fileUrl" .value=${this.attachmentInfo.fileUrl} placeholder="演示环境请留空或填 #">
              </div>
              <div class="form-group">
                <label>备注</label>
                <textarea name="remark" rows="2" .value=${this.attachmentInfo.remark} placeholder="可选"></textarea>
              </div>
              <div class="alert alert-info" style="font-size: 12px;">
                <strong>💡 说明：</strong>演示环境使用模拟上传。上传成功后版本号自动 +1。
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-default" @click=${() => this.showAttachmentModal = false}>取消</button>
              <button type="submit" class="btn btn-primary">确认上传</button>
            </div>
          </form>
        </div>
      </div>
    `
  }

  renderNoteModal() {
    const order = this.selectedOrder
    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) this.showNoteModal = false }}>
        <div class="modal" style="max-width: 480px;">
          <div class="modal-header">
            <div class="modal-title">
              添加审计备注
              ${order ? html`<span class="version-badge">当前版本 v${order.version}</span>` : ''}
            </div>
            <button class="modal-close" @click=${() => this.showNoteModal = false}>×</button>
          </div>
          <form @submit=${this.handleAddNote}>
            <div class="modal-body">
              <div class="form-group">
                <label>备注类型</label>
                <select name="noteType">
                  <option value="general">普通备注</option>
                  <option value="important">重要提示</option>
                  <option value="question">疑问</option>
                </select>
              </div>
              <div class="form-group">
                <label>备注内容<span class="required">*</span></label>
                <textarea name="content" rows="3" placeholder="请输入备注内容" required></textarea>
              </div>
              <div class="alert alert-info" style="font-size: 12px;">
                <strong>💡 提示：</strong>添加备注后版本号自动 +1，将永久留痕。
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

  renderResolveModal() {
    const order = this.selectedOrder
    const exc = this.selectedException
    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) { this.showResolveModal = false; this.selectedException = null } }}>
        <div class="modal" style="max-width: 480px;">
          <div class="modal-header">
            <div class="modal-title">
              解决异常
              ${order ? html`<span class="version-badge">当前版本 v${order.version}</span>` : ''}
            </div>
            <button class="modal-close" @click=${() => { this.showResolveModal = false; this.selectedException = null }}>×</button>
          </div>
          <form @submit=${this.handleResolveException}>
            <div class="modal-body">
              <div class="alert alert-error">
                <strong>异常原因：</strong>${exc?.reason}
              </div>
              <div class="form-group">
                <label>解决说明</label>
                <textarea name="resolveRemark" rows="3" placeholder="请填写解决说明（可选）"></textarea>
              </div>
              <div class="alert alert-info" style="font-size: 12px;">
                <strong>💡 提示：</strong>解决异常后版本号自动 +1。
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-default" @click=${() => { this.showResolveModal = false; this.selectedException = null }}>取消</button>
              <button type="submit" class="btn btn-success">标记解决</button>
            </div>
          </form>
        </div>
      </div>
    `
  }

  getCategoryLabel(key) {
    const labels = {
      sales_report: '销售明细报表',
      commission_confirm: '团长佣金确认单',
      delivery_list: '配送签收清单',
      audit_voucher: '审核通过凭证',
      review_voucher: '复核归档凭证',
      other: '其他材料',
    }
    return labels[key] || key
  }

  async handleUploadAttachment(e) {
    e.preventDefault()
    const form = e.target
    const fd = new FormData(form)
    const data = {
      fileName: fd.get('fileName'),
      fileType: fd.get('fileType') || 'application/pdf',
      fileSize: parseInt(fd.get('fileSize')) || 102400,
      fileUrl: fd.get('fileUrl') || '#',
      category: fd.get('category'),
      remark: fd.get('remark'),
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
        this.attachmentInfo = { fileName: '', category: 'audit_voucher', fileType: 'application/pdf', fileSize: 102400, fileUrl: '', remark: '' }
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

  openResolveModal(exc) {
    this.selectedException = exc
    this.showResolveModal = true
  }

  async handleResolveException(e) {
    e.preventDefault()
    const form = e.target
    const fd = new FormData(form)
    const data = {
      resolveRemark: fd.get('resolveRemark'),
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
    const fd = new FormData(form)
    const data = {
      noteType: fd.get('noteType') || 'general',
      content: fd.get('content'),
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

  getNodeName(node) {
    const names = {
      registration: '登记',
      verification: '核验',
      review: '复核',
      archive: '归档',
    }
    return names[node] || node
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
      upload_attachment: '上传了附件',
      delete_attachment: '删除了附件',
      resolve_exception: '解决了异常',
      add_note: '添加了备注',
    }
    return texts[action] || action
  }
}

customElements.define('verification-view', VerificationView)
