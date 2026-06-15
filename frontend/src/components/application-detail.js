import { LitElement, html, css } from 'lit'
import { api } from '../api.js'

class ApplicationDetail extends LitElement {
  static properties = {
    applicationId: { type: Number },
    user: { type: Object },
    application: { type: Object },
    records: { type: Array },
    auditNotes: { type: Array },
    exceptions: { type: Array },
    loading: { type: Boolean },
    activeTab: { type: String },
    showActionModal: { type: Boolean },
    currentAction: { type: String },
    formData: { type: Object },
    actionError: { type: Object },
    actionLoading: { type: Boolean }
  }

  static styles = css`
    .back-link {
      color: #667eea;
      cursor: pointer;
      margin-bottom: 16px;
      display: inline-block;
    }
    .back-link:hover {
      text-decoration: underline;
    }
    .detail-header {
      background: white;
      padding: 24px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      margin-bottom: 16px;
    }
    .detail-title {
      font-size: 20px;
      font-weight: 600;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 16px;
    }
    .info-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .info-label {
      font-size: 12px;
      color: #888;
    }
    .info-value {
      font-size: 14px;
      color: #333;
    }
    .status-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
    }
    .status-pending { background: #fff7e6; color: #fa8c16; }
    .status-processing { background: #e6f7ff; color: #1890ff; }
    .status-closed { background: #f6ffed; color: #52c41a; }
    
    .module-status {
      display: flex;
      gap: 12px;
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid #f0f0f0;
    }
    .module-item {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 16px;
      font-size: 13px;
    }
    .module-done { background: #f6ffed; color: #52c41a; }
    .module-pending { background: #fff2f0; color: #ff4d4f; }
    
    .tabs {
      display: flex;
      gap: 4px;
      margin-bottom: 16px;
      background: white;
      padding: 4px;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
    }
    .tab {
      padding: 10px 20px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      transition: all 0.2s;
    }
    .tab.active {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
    }
    .tab:hover:not(.active) {
      background: #f5f5f5;
    }
    
    .tab-content {
      background: white;
      padding: 20px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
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
    .btn:hover { opacity: 0.9; }
    .btn:disabled { opacity: 0.6; cursor: not-allowed; }
    
    .action-buttons {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    
    .record-item, .note-item, .exception-item {
      padding: 12px;
      border-radius: 6px;
      margin-bottom: 8px;
      border-left: 3px solid #667eea;
      background: #fafafa;
    }
    .record-header, .note-header, .exception-header {
      display: flex;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .record-action { font-weight: 500; }
    .record-time, .note-time, .exception-time { font-size: 12px; color: #888; }
    .record-detail, .note-content, .exception-detail { font-size: 13px; color: #666; }
    
    .exception-item { border-left-color: #ff4d4f; }
    
    .modal-overlay {
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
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
      min-width: 500px;
      max-width: 600px;
    }
    .modal-title {
      font-size: 18px;
      font-weight: 600;
      margin-bottom: 20px;
    }
    .form-group {
      margin-bottom: 16px;
    }
    .form-label {
      display: block;
      margin-bottom: 6px;
      font-size: 13px;
      color: #666;
    }
    .form-input, .form-textarea {
      width: 100%;
      padding: 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 14px;
      box-sizing: border-box;
    }
    .form-textarea { min-height: 80px; resize: vertical; }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 24px;
    }
    .version-info {
      font-size: 12px;
      color: #888;
      margin-top: 8px;
    }
    .alert-box {
      padding: 12px;
      border-radius: 6px;
      margin-bottom: 16px;
    }
    .alert-error { background: #fff2f0; border: 1px solid #ffccc7; color: #cf1322; }
    .alert-warning { background: #fffbe6; border: 1px solid #ffe58f; color: #d48806; }
  `

  constructor() {
    super()
    this.application = null
    this.records = []
    this.auditNotes = []
    this.exceptions = []
    this.loading = true
    this.activeTab = 'info'
    this.showActionModal = false
    this.currentAction = ''
    this.formData = {}
    this.noteContent = ''
    this.actionError = null
    this.actionLoading = false
  }

  firstUpdated() {
    this.loadData()
  }

  updated(changedProperties) {
    if (changedProperties.has('applicationId') && this.applicationId) {
      this.loadData()
    }
  }

  async loadData() {
    if (!this.applicationId) return
    
    this.loading = true
    try {
      const [app, records, notes, exceptions] = await Promise.all([
        api.getApplication(this.applicationId),
        api.getProcessingRecords(this.applicationId),
        api.getAuditNotes(this.applicationId),
        api.getExceptions(this.applicationId)
      ])
      this.application = app
      this.records = records
      this.auditNotes = notes
      this.exceptions = exceptions
    } catch (e) {
      console.error('Failed to load detail:', e)
    } finally {
      this.loading = false
    }
  }

  navigate(page, params) {
    window.dispatchEvent(new CustomEvent('navigate', { detail: { page, params } }))
  }

  openActionModal(action) {
    this.currentAction = action
    this.formData = {}
    this.actionError = null
    this.showActionModal = true
  }

  closeActionModal() {
    this.showActionModal = false
    this.currentAction = ''
    this.formData = {}
    this.actionError = null
  }

  updateForm(key, value) {
    this.formData = { ...this.formData, [key]: value }
  }

  async handleActionSubmit() {
    this.actionLoading = true
    this.actionError = null
    try {
      const version = this.application.version
      
      switch(this.currentAction) {
        case 'transfer-docs':
          await api.submitTransferDocs({
            application_id: this.applicationId,
            version,
            evidence: this.formData.evidence,
            remark: this.formData.remark
          })
          break
        case 'correction':
          await api.submitCorrection({
            application_id: this.applicationId,
            version,
            evidence: this.formData.evidence,
            correction_content: this.formData.correction_content,
            remark: this.formData.remark
          })
          break
        case 'completion':
          await api.submitCompletion({
            application_id: this.applicationId,
            version,
            evidence: this.formData.evidence,
            transfer_certificate_no: this.formData.transfer_certificate_no,
            remark: this.formData.remark
          })
          break
        case 'return':
          await api.returnApplication(this.applicationId, {
            version,
            exception_reason: this.formData.exception_reason,
            has_transfer_documents: this.formData.reset_transfer ? false : undefined,
            has_material_correction: this.formData.reset_correction ? false : undefined
          })
          break
        case 'assign':
          await api.assignApplication(this.applicationId, {
            application_id: this.applicationId,
            version,
            handler_username: this.formData.handler_username
          })
          break
      }
      
      this.closeActionModal()
      this.loadData()
    } catch (e) {
      let parsedDetail = null
      try {
        parsedDetail = JSON.parse(e.message)
      } catch {
        parsedDetail = null
      }
      this.actionError = {
        message: parsedDetail?.message || e.message,
        exception_code: parsedDetail?.exception_code,
        missing_items: parsedDetail?.missing_items,
        current_version: parsedDetail?.current_version,
        current_status: parsedDetail?.current_status
      }
      this.loadData()
    } finally {
      this.actionLoading = false
    }
  }

  async addNote() {
    if (!this.noteContent.trim()) return
    
    try {
      await api.createAuditNote({
        application_id: this.applicationId,
        note_type: '备注',
        content: this.noteContent
      })
      this.noteContent = ''
      this.loadData()
    } catch (e) {
      alert(e.message)
    }
  }

  canPerformAction(action) {
    if (!this.application || !this.user) return false
    if (this.application.status === '已关闭') return false
    
    const role = this.user.role
    const isHandler = this.application.current_handler === this.user.username || role === 'admin'
    
    switch(action) {
      case 'assign':
        return ['admin', '门店经理'].includes(role)
      case 'transfer-docs':
        return ['admin', '车源顾问'].includes(role) && isHandler && !this.application.has_transfer_documents
      case 'correction':
        return ['admin', '评估师'].includes(role) && isHandler && this.application.has_transfer_documents && !this.application.has_material_correction
      case 'completion':
        return ['admin', '门店经理'].includes(role) && isHandler && this.application.has_transfer_documents && this.application.has_material_correction && !this.application.has_completion_writeback
      case 'return':
        return ['admin', '评估师', '门店经理'].includes(role) && isHandler
      default:
        return false
    }
  }

  renderStatusBadge(status) {
    const classMap = {
      '待派发': 'status-pending',
      '处理中': 'status-processing',
      '已关闭': 'status-closed'
    }
    return html`<span class="status-badge ${classMap[status] || ''}">${status}</span>`
  }

  renderModuleStatus(app) {
    return html`
      <div class="module-status">
        <span class="module-item ${app.has_transfer_documents ? 'module-done' : 'module-pending'}">
          ${app.has_transfer_documents ? '✓' : '○'} 过户资料
        </span>
        <span class="module-item ${app.has_material_correction ? 'module-done' : 'module-pending'}">
          ${app.has_material_correction ? '✓' : '○'} 材料补正
        </span>
        <span class="module-item ${app.has_completion_writeback ? 'module-done' : 'module-pending'}">
          ${app.has_completion_writeback ? '✓' : '○'} 办结回写
        </span>
      </div>
    `
  }

  renderActionModal() {
    if (!this.showActionModal || !this.application) return ''

    const actionTitles = {
      'transfer-docs': '提交过户资料',
      'correction': '提交材料补正',
      'completion': '办结回写',
      'return': '退回补正',
      'assign': '派发任务'
    }

    return html`
      <div class="modal-overlay" @click="${(e) => e.target === e.currentTarget && this.closeActionModal()}">
        <div class="modal">
          <div class="modal-title">${actionTitles[this.currentAction]}</div>
          
          ${this.currentAction === 'assign' ? html`
            <div class="form-group">
              <label class="form-label">处理人</label>
              <select class="form-input" @change="${(e) => this.updateForm('handler_username', e.target.value)}">
                <option value="">请选择</option>
                <option value="consultant">张顾问 (车源顾问)</option>
                <option value="appraiser">李评估师 (评估师)</option>
                <option value="manager">王经理 (门店经理)</option>
              </select>
            </div>
          ` : ''}
          
          ${['transfer-docs', 'correction', 'completion'].includes(this.currentAction) ? html`
            <div class="form-group">
              <label class="form-label">证据编号 *</label>
              <input class="form-input" placeholder="请输入证据编号" @input="${(e) => this.updateForm('evidence', e.target.value)}">
            </div>
          ` : ''}
          
          ${this.currentAction === 'correction' ? html`
            <div class="form-group">
              <label class="form-label">补正内容 *</label>
              <textarea class="form-textarea" placeholder="请描述补正内容" @input="${(e) => this.updateForm('correction_content', e.target.value)}"></textarea>
            </div>
          ` : ''}
          
          ${this.currentAction === 'completion' ? html`
            <div class="form-group">
              <label class="form-label">过户证书编号 *</label>
              <input class="form-input" placeholder="请输入过户证书编号" @input="${(e) => this.updateForm('transfer_certificate_no', e.target.value)}">
            </div>
          ` : ''}
          
          ${this.currentAction === 'return' ? html`
            <div class="form-group">
              <label class="form-label">退回原因 *</label>
              <textarea class="form-textarea" placeholder="请描述退回原因" @input="${(e) => this.updateForm('exception_reason', e.target.value)}"></textarea>
            </div>
            <div class="form-group">
              <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                <input type="checkbox" @change="${(e) => this.updateForm('reset_transfer', e.target.checked)}">
                重置过户资料状态
              </label>
            </div>
            <div class="form-group">
              <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                <input type="checkbox" @change="${(e) => this.updateForm('reset_correction', e.target.checked)}">
                重置材料补正状态
              </label>
            </div>
          ` : ''}
          
          ${['transfer-docs', 'correction', 'completion', 'return'].includes(this.currentAction) ? html`
            <div class="form-group">
              <label class="form-label">备注</label>
              <textarea class="form-textarea" placeholder="可选备注信息" @input="${(e) => this.updateForm('remark', e.target.value)}"></textarea>
            </div>
          ` : ''}
          
          <div class="version-info">当前版本: v${this.application.version}</div>
          
          ${this.actionError ? html`
            <div class="alert-box alert-error" style="margin-top: 16px;">
              <div><strong>操作失败:</strong> ${this.actionError.message}</div>
              ${this.actionError.exception_code ? html`
                <div style="margin-top: 4px; font-size: 13px;">
                  <span style="background: #fff1f0; padding: 2px 8px; border-radius: 10px; color: #ff4d4f; font-size: 11px;">异常码: ${this.actionError.exception_code}</span>
                </div>
              ` : ''}
              ${this.actionError.missing_items && this.actionError.missing_items.length > 0 ? html`
                <div style="margin-top: 6px; font-size: 13px;">
                  <strong style="color: #cf1322;">缺少前置模块:</strong>
                  <ul style="margin: 4px 0 0 20px; padding: 0; color: #cf1322;">
                    ${this.actionError.missing_items.map(m => html`<li>${m}</li>`)}
                  </ul>
                </div>
              ` : ''}
              ${this.actionError.current_version ? html`
                <div style="margin-top: 4px; font-size: 12px; color: #888;">
                  当前版本: v${this.actionError.current_version} | 状态: ${this.actionError.current_status || '-'}
                </div>
              ` : ''}
            </div>
          ` : ''}

          <div class="modal-actions">
            <button class="btn btn-secondary" @click="${this.closeActionModal}">取消</button>
            <button class="btn btn-primary" @click="${this.handleActionSubmit}" ?disabled="${this.actionLoading}">
              ${this.actionLoading ? '提交中...' : '确认提交'}
            </button>
          </div>
        </div>
      </div>
    `
  }

  render() {
    if (this.loading) {
      return html`<div style="padding: 40px; text-align: center;">加载中...</div>`
    }

    if (!this.application) {
      return html`<div style="padding: 40px; text-align: center;">申请不存在</div>`
    }

    const app = this.application

    return html`
      <div>
        <span class="back-link" @click="${() => this.navigate('applications')}">← 返回列表</span>

        <div class="detail-header">
          <div class="detail-title">
            <span>过户申请详情 - ${app.application_no}</span>
            ${this.renderStatusBadge(app.status)}
          </div>
          
          ${app.is_overdue ? html`
            <div class="alert-box alert-error">
              ⚠️ 此申请已逾期，请尽快处理
            </div>
          ` : ''}
          
          ${app.exception_reason ? html`
            <div class="alert-box alert-warning">
              <div><strong>❗ 异常原因:</strong> ${app.exception_reason}</div>
              ${app.exception_reason.includes('ERR_COMPLETE_001') || app.exception_reason.includes('ERR_BATCH_COMP_001') ? html`
                <div style="margin-top: 6px; font-size: 13px;">
                  <strong>说明:</strong> 该申请在办结回写环节因缺少前置模块被拦截，需先完成对应模块后再重试。
                  ${!app.has_transfer_documents ? html`<span style="color: #cf1322; margin-left: 8px;">⚠ 缺少过户资料</span>` : ''}
                  ${!app.has_material_correction ? html`<span style="color: #cf1322; margin-left: 8px;">⚠ 缺少材料补正</span>` : ''}
                </div>
              ` : ''}
            </div>
          ` : ''}
          
          <div class="info-grid">
            <div class="info-item">
              <span class="info-label">车牌号</span>
              <span class="info-value">${app.car_plate || '-'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">车架号(VIN)</span>
              <span class="info-value">${app.car_vin || '-'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">车辆型号</span>
              <span class="info-value">${app.car_model || '-'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">卖方姓名</span>
              <span class="info-value">${app.seller_name || '-'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">卖方身份证</span>
              <span class="info-value">${app.seller_id_card || '-'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">买方姓名</span>
              <span class="info-value">${app.buyer_name || '-'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">买方身份证</span>
              <span class="info-value">${app.buyer_id_card || '-'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">交易金额</span>
              <span class="info-value">${app.transaction_amount ? '¥' + app.transaction_amount.toLocaleString() : '-'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">当前处理人</span>
              <span class="info-value">${app.current_handler || '未派发'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">处理人角色</span>
              <span class="info-value">${app.current_handler_role || '-'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">导入批次</span>
              <span class="info-value">${app.import_batch_no || '-'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">离线台账编号</span>
              <span class="info-value">${app.offline_ledger_no || '-'}</span>
            </div>
            <div class="info-item">
              <span class="info-label">版本号</span>
              <span class="info-value">v${app.version}</span>
            </div>
            <div class="info-item">
              <span class="info-label">创建时间</span>
              <span class="info-value">${new Date(app.created_at).toLocaleString()}</span>
            </div>
            <div class="info-item">
              <span class="info-label">更新时间</span>
              <span class="info-value">${app.updated_at ? new Date(app.updated_at).toLocaleString() : '-'}</span>
            </div>
            ${app.deadline ? html`
              <div class="info-item">
                <span class="info-label">截止期限</span>
                <span class="info-value">${new Date(app.deadline).toLocaleString()}</span>
              </div>
            ` : ''}
          </div>
          
          ${this.renderModuleStatus(app)}
          
          <div class="action-buttons" style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #f0f0f0;">
            ${this.canPerformAction('assign') ? html`
              <button class="btn btn-primary" @click="${() => this.openActionModal('assign')}">派发任务</button>
            ` : ''}
            ${this.canPerformAction('transfer-docs') ? html`
              <button class="btn btn-primary" @click="${() => this.openActionModal('transfer-docs')}">提交过户资料</button>
            ` : ''}
            ${this.canPerformAction('correction') ? html`
              <button class="btn btn-primary" @click="${() => this.openActionModal('correction')}">提交材料补正</button>
            ` : ''}
            ${this.canPerformAction('completion') ? html`
              <button class="btn btn-primary" @click="${() => this.openActionModal('completion')}">办结回写</button>
            ` : ''}
            ${this.canPerformAction('return') ? html`
              <button class="btn btn-danger" @click="${() => this.openActionModal('return')}">退回补正</button>
            ` : ''}
          </div>
        </div>

        <div class="tabs">
          <div class="tab ${this.activeTab === 'info' ? 'active' : ''}" @click="${() => this.activeTab = 'info'}">三模块详情</div>
          <div class="tab ${this.activeTab === 'records' ? 'active' : ''}" @click="${() => this.activeTab = 'records'}">处理记录</div>
          <div class="tab ${this.activeTab === 'notes' ? 'active' : ''}" @click="${() => this.activeTab = 'notes'}">审计备注</div>
          <div class="tab ${this.activeTab === 'exceptions' ? 'active' : ''}" @click="${() => this.activeTab = 'exceptions'}">异常记录</div>
        </div>

        <div class="tab-content">
          ${this.activeTab === 'info' ? html`
            <div class="info-grid">
              <div class="info-item">
                <span class="info-label">过户资料状态</span>
                <span class="info-value">${app.has_transfer_documents ? '✓ 已提交' : '○ 待提交'}</span>
              </div>
              <div class="info-item">
                <span class="info-label">过户资料证据</span>
                <span class="info-value">${app.transfer_docs_evidence || '-'}</span>
              </div>
              <div class="info-item">
                <span class="info-label">材料补正状态</span>
                <span class="info-value">${app.has_material_correction ? '✓ 已提交' : '○ 待提交'}</span>
              </div>
              <div class="info-item">
                <span class="info-label">材料补正证据</span>
                <span class="info-value">${app.correction_evidence || '-'}</span>
              </div>
              <div class="info-item">
                <span class="info-label">办结回写状态</span>
                <span class="info-value">${app.has_completion_writeback ? '✓ 已提交' : '○ 待提交'}</span>
              </div>
              <div class="info-item">
                <span class="info-label">办结回写证据</span>
                <span class="info-value">${app.completion_evidence || '-'}</span>
              </div>
            </div>
          ` : ''}
          
          ${this.activeTab === 'records' ? html`
            ${this.records.length === 0 ? html`
              <div style="color: #888; text-align: center; padding: 20px;">暂无处理记录</div>
            ` : this.records.map(record => html`
              <div class="record-item">
                <div class="record-header">
                  <span class="record-action">${record.action}</span>
                  <span class="record-time">${new Date(record.created_at).toLocaleString()}</span>
                </div>
                <div class="record-detail">
                  ${record.operator_name ? `操作人: ${record.operator_name} (${record.operator_role})` : ''}
                  ${record.from_status && record.to_status ? ` | 状态: ${record.from_status} → ${record.to_status}` : ''}
                  ${record.version_before && record.version_after ? ` | 版本: v${record.version_before} → v${record.version_after}` : ''}
                  ${record.module ? ` | 模块: ${record.module}` : ''}
                </div>
                ${record.remark ? html`<div class="record-detail" style="margin-top: 4px;">备注: ${record.remark}</div>` : ''}
              </div>
            `)}
          ` : ''}
          
          ${this.activeTab === 'notes' ? html`
            <div style="margin-bottom: 16px; display: flex; gap: 8px;">
              <input class="form-input" style="flex: 1;" placeholder="添加备注..." .value="${this.noteContent}" @input="${(e) => this.noteContent = e.target.value}">
              <button class="btn btn-primary" @click="${this.addNote}">添加</button>
            </div>
            ${this.auditNotes.length === 0 ? html`
              <div style="color: #888; text-align: center; padding: 20px;">暂无备注</div>
            ` : this.auditNotes.map(note => html`
              <div class="note-item">
                <div class="note-header">
                  <span>${note.operator_name} - ${note.note_type}</span>
                  <span class="note-time">${new Date(note.created_at).toLocaleString()}</span>
                </div>
                <div class="note-content">${note.content}</div>
              </div>
            `)}
          ` : ''}
          
          ${this.activeTab === 'exceptions' ? html`
            ${this.exceptions.length === 0 ? html`
              <div style="color: #888; text-align: center; padding: 20px;">暂无异常记录</div>
            ` : this.exceptions.map(exc => html`
              <div class="exception-item">
                <div class="exception-header">
                  <span>${exc.exception_type} ${exc.exception_code ? `(${exc.exception_code})` : ''}</span>
                  <span class="exception-time">${new Date(exc.created_at).toLocaleString()}</span>
                </div>
                <div class="exception-detail">${exc.message}</div>
                ${exc.detail ? html`<div class="exception-detail" style="margin-top: 4px;">详情: ${exc.detail}</div>` : ''}
              </div>
            `)}
          ` : ''}
        </div>

        ${this.renderActionModal()}
      </div>
    `
  }
}

customElements.define('application-detail', ApplicationDetail)
