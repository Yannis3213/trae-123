import { LitElement, html, css } from 'lit'
import { api } from '../api.js'

class CompletionModule extends LitElement {
  static properties = {
    user: { type: Object },
    applications: { type: Array },
    loading: { type: Boolean },
    selectedItems: { type: Object },
    showModal: { type: Boolean },
    currentApp: { type: Object },
    formData: { type: Object },
    showBatchModal: { type: Boolean },
    batchResult: { type: Object },
    singleResult: { type: Object }
  }

  static styles = css`
    .page-title {
      font-size: 24px;
      font-weight: 600;
      margin-bottom: 24px;
      color: #333;
    }
    .module-desc {
      background: #f6ffed;
      border-left: 4px solid #52c41a;
      padding: 12px 16px;
      border-radius: 4px;
      margin-bottom: 20px;
      font-size: 14px;
      color: #389e0d;
    }
    .warning-box {
      background: #fff2f0;
      border-left: 4px solid #ff4d4f;
      padding: 12px 16px;
      border-radius: 4px;
      margin-bottom: 20px;
      font-size: 14px;
      color: #cf1322;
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
    .btn-link {
      background: none;
      color: #667eea;
      padding: 4px 8px;
    }
    .btn:hover { opacity: 0.9; }
    .btn:disabled { opacity: 0.6; cursor: not-allowed; }
    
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
    tr:hover { background: #fafafa; }
    
    .status-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
    }
    .status-processing { background: #e6f7ff; color: #1890ff; }
    .status-closed { background: #f6ffed; color: #52c41a; }
    
    .module-status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 12px;
    }
    .module-done { background: #f6ffed; color: #52c41a; }
    .module-pending { background: #fff2f0; color: #ff4d4f; }
    
    .overdue-badge {
      background: #fff2f0;
      color: #ff4d4f;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      margin-left: 6px;
    }
    .view-link {
      color: #667eea;
      cursor: pointer;
      margin-right: 12px;
    }
    .view-link:hover { text-decoration: underline; }
    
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
      min-width: 550px;
      max-width: 700px;
      max-height: 85vh;
      overflow-y: auto;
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
    .actions {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }
    .batch-info {
      color: #888;
      font-size: 14px;
      margin-right: auto;
      display: flex;
      align-items: center;
    }
    .checklist {
      background: #fafafa;
      padding: 12px;
      border-radius: 6px;
      margin-bottom: 16px;
    }
    .checklist-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 0;
      font-size: 13px;
    }
    .check-icon {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
    }
    .check-ok {
      background: #52c41a;
      color: white;
    }
    .check-no {
      background: #ff4d4f;
      color: white;
    }
    .result-box {
      padding: 12px;
      border-radius: 6px;
      margin-bottom: 16px;
    }
    .result-box.success {
      background: #f6ffed;
      border: 1px solid #b7eb8f;
      color: #389e0d;
    }
    .result-box.fail {
      background: #fff2f0;
      border: 1px solid #ffccc7;
      color: #cf1322;
    }
    .result-box-title {
      font-weight: 600;
      margin-bottom: 6px;
    }
    .result-item {
      padding: 10px;
      border-radius: 6px;
      margin-bottom: 6px;
      font-size: 13px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .result-item-detail {
      flex: 1;
    }
    .result-item-no {
      font-weight: 500;
      margin-bottom: 4px;
    }
    .result-item-msg {
      font-size: 12px;
      opacity: 0.9;
    }
    .result-success { background: #f6ffed; color: #389e0d; }
    .result-fail { background: #fff2f0; color: #ff4d4f; }
    .progress-bar {
      display: flex;
      gap: 8px;
      margin-bottom: 12px;
    }
    .progress-dot {
      flex: 1;
      height: 4px;
      border-radius: 2px;
    }
    .progress-dot.done {
      background: #52c41a;
    }
    .progress-dot.pending {
      background: #d9d9d9;
    }
    .info-line {
      font-size: 13px;
      color: #666;
      margin-bottom: 6px;
    }
    .info-line strong {
      color: #333;
    }
    .view-all-link {
      margin-top: 12px;
      text-align: right;
    }
    .error-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      background: #fff1f0;
      color: #ff4d4f;
      font-weight: 500;
    }
    .result-badge {
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
      white-space: nowrap;
    }
    .badge-success {
      background: #d9f7be;
      color: #389e0d;
    }
    .badge-fail {
      background: #ffccc7;
      color: #cf1322;
    }
  `

  constructor() {
    super()
    this.applications = []
    this.loading = false
    this.selectedItems = {}
    this.showModal = false
    this.currentApp = null
    this.formData = {}
    this.showBatchModal = false
    this.batchEvidence = ''
    this.batchCertNo = ''
    this.batchResult = null
    this.singleResult = null
  }

  firstUpdated() {
    this.loadData()
  }

  async loadData() {
    this.loading = true
    try {
      const result = await api.getApplications({
        status: '处理中',
        handler: this.user.username
      })
      this.applications = result.items.filter(app => 
        app.status === '处理中' && 
        app.has_transfer_documents &&
        app.has_material_correction &&
        !app.has_completion_writeback &&
        (app.current_handler === this.user.username || this.user.role === 'admin')
      )
    } catch (e) {
      console.error('Failed to load:', e)
    } finally {
      this.loading = false
    }
  }

  navigate(page, params) {
    window.dispatchEvent(new CustomEvent('navigate', { detail: { page, params } }))
  }

  checkPrerequisites(app) {
    return {
      docs: app.has_transfer_documents,
      correction: app.has_material_correction,
      completion: app.has_completion_writeback
    }
  }

  openCompletionModal(app) {
    this.currentApp = app
    this.formData = {
      evidence: '',
      transfer_certificate_no: '',
      remark: ''
    }
    this.showModal = true
    this.singleResult = null
    this.batchResult = null
  }

  closeModal() {
    this.showModal = false
    this.currentApp = null
    this.showBatchModal = false
    this.batchResult = null
    this.singleResult = null
  }

  updateForm(key, value) {
    this.formData = { ...this.formData, [key]: value }
  }

  async handleSubmit() {
    if (!this.formData.evidence?.trim()) {
      this.singleResult = { success: false, message: '请输入证据编号' }
      return
    }
    if (!this.formData.transfer_certificate_no?.trim()) {
      this.singleResult = { success: false, message: '请输入过户证书编号' }
      return
    }

    this.loading = true
    this.singleResult = null
    try {
      const result = await api.submitCompletion({
        application_id: this.currentApp.id,
        version: this.currentApp.version,
        evidence: this.formData.evidence,
        transfer_certificate_no: this.formData.transfer_certificate_no,
        remark: this.formData.remark
      })
      this.singleResult = {
        success: true,
        application_no: result.application_no,
        message: result.message,
        new_status: result.new_status,
        new_version: result.new_version,
        detail: result.application
      }
      this.loadData()
    } catch (e) {
      let parsedDetail = null
      try {
        parsedDetail = JSON.parse(e.message)
      } catch {
        parsedDetail = null
      }
      this.singleResult = {
        success: false,
        application_no: this.currentApp?.application_no,
        message: parsedDetail?.message || e.message,
        detail: parsedDetail ? {
          exception_code: parsedDetail.exception_code,
          missing_items: parsedDetail.missing_items,
          current_version: parsedDetail.current_version,
          current_status: parsedDetail.current_status
        } : null
      }
      this.loadData()
    } finally {
      this.loading = false
    }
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

  openBatchModal() {
    if (Object.keys(this.selectedItems).length === 0) {
      alert('请选择要批量处理的申请')
      return
    }
    this.showBatchModal = true
    this.batchEvidence = ''
    this.batchCertNo = ''
    this.batchResult = null
    this.singleResult = null
  }

  async handleBatchSubmit() {
    if (!this.batchEvidence.trim()) {
      this.batchResult = {
        success_count: 0,
        fail_count: Object.keys(this.selectedItems).length,
        results: Object.values(this.selectedItems).map(item => ({
          application_id: item.id,
          application_no: item.application_no,
          success: false,
          message: '请输入证据编号'
        }))
      }
      return
    }

    this.loading = true
    this.batchResult = null
    try {
      const items = Object.values(this.selectedItems).map(item => ({
        application_id: item.id,
        version: item.version,
        data: {
          evidence: this.batchEvidence,
          transfer_certificate_no: this.batchCertNo
        }
      }))

      this.batchResult = await api.batchCompletion(items)
      
      this.selectedItems = {}
      this.loadData()
    } catch (e) {
      this.batchResult = {
        success_count: 0,
        fail_count: Object.keys(this.selectedItems).length,
        results: Object.values(this.selectedItems).map(item => ({
          application_id: item.id,
          application_no: item.application_no,
          success: false,
          message: e.message
        }))
      }
      this.selectedItems = {}
      this.loadData()
    } finally {
      this.loading = false
    }
  }

  renderProgressBar(app) {
    const prereq = this.checkPrerequisites(app)
    return html`
      <div class="progress-bar">
        <div class="progress-dot ${prereq.docs ? 'done' : 'pending'}"></div>
        <div class="progress-dot ${prereq.correction ? 'done' : 'pending'}"></div>
        <div class="progress-dot ${prereq.completion ? 'done' : 'pending'}"></div>
      </div>
    `
  }

  renderChecklist(app) {
    const prereq = this.checkPrerequisites(app)
    return html`
      <div class="checklist">
      <div style="font-size: 13px;
      font-weight: 500;
      margin-bottom: 8px;">前置条件检查:</div>
      <div class="checklist-item">
        <span class="check-icon ${prereq.docs ? 'check-ok' : 'check-no'}">${prereq.docs ? '✓' : '✗'}</span>
        <span>过户资料${prereq.docs ? '已完成' : '未完成'}</span>
      </div>
      <div class="checklist-item">
        <span class="check-icon ${prereq.correction ? 'check-ok' : 'check-no'}">${prereq.correction ? '✓' : '✗'}</span>
        <span>材料补正${prereq.correction ? '已完成' : '未完成'}</span>
      </div>
      <div class="checklist-item">
        <span class="check-icon ${prereq.completion ? 'check-ok' : 'check-no'}">${prereq.completion ? '✓' : '✗'}</span>
        <span>办结回写${prereq.completion ? '已完成' : '待提交（本次）'}</span>
      </div>
    </div>
    `
  }

  renderResultDetail(item) {
    return html`
      <div class="result-item ${item.success ? 'result-success' : 'result-fail'}">
        <div class="result-item-detail">
          <div class="result-item-no">
            ${item.application_no || ('申请ID: ' + item.application_id)}
          </div>
          <div class="result-item-msg">${item.message}</div>
          ${item.detail?.exception_code ? html`
            <div class="result-item-msg" style="margin-top: 4px;">
              <span class="error-tag">异常码: ${item.detail.exception_code}</span>
            </div>
          ` : ''}
          ${item.detail?.error_code ? html`
            <div class="result-item-msg" style="margin-top: 4px;">
              HTTP 状态码: ${item.detail.error_code}
            </div>
          ` : ''}
          ${item.detail?.missing_items && item.detail.missing_items.length > 0 ? html`
            <div class="result-item-msg" style="margin-top: 8px;">
              <strong style="color: #cf1322;">缺少前置模块:</strong>
              <ul style="margin: 4px 0 0 20px; padding: 0; color: #cf1322;">
                ${item.detail.missing_items.map(m => html`<li>${m}</li>`)}
              </ul>
            </div>
          ` : ''}
          ${item.detail?.new_version && item.success ? html`
            <div class="result-item-msg" style="margin-top: 4px;">
              新版本: v${item.detail.new_version} | 状态: ${item.detail.new_status || '不变'}
            </div>
          ` : ''}
          ${!item.success && item.application_id > 0 ? html`
            <div style="margin-top: 8px;">
              <button class="btn btn-link" @click="${() => this.navigate('detail', { id: item.application_id })}">
                查看申请详情 →
              </button>
            </div>
          ` : ''}
        </div>
        <span class="result-badge ${item.success ? 'badge-success' : 'badge-fail'}">
          ${item.success ? '✓ 成功' : '✗ 失败'}
        </span>
      </div>
    `
  }

  render() {
    const selectedCount = Object.keys(this.selectedItems).length

    return html`
      <h2 class="page-title">✅ 办结回写</h2>
      
      <div class="module-desc">
        本模块负责最终审核和办结回写，录入过户证书编号并归档。完成后申请状态将变为「已关闭」。<br>
        <strong>注意：</strong>必须先完成过户资料和材料补正才能进行办结回写。
      </div>

      <div class="warning-box">
        ⚠️ <strong>重要提示：</strong>办结回写缺记录时，过户申请不能被悄悄放行！必须确保过户资料、材料补正、办结回写三项齐全才能关闭申请。
      </div>

      <div class="actions">
        ${selectedCount > 0 ? html`
          <span class="batch-info">已选择 ${selectedCount} 项</span>
          <button class="btn btn-primary" @click="${this.openBatchModal}">批量办结回写</button>
        ` : ''}
        <button class="btn btn-secondary" @click="${this.loadData}">🔄 刷新列表</button>
      </div>

      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th style="width: 40px;">
                <input type="checkbox" style="width: 16px; height: 16px; cursor: pointer;" @change="${(e) => {
                  if (e.target.checked) {
                    const newSelected = {}
                    this.applications.forEach(a => {
                      newSelected[a.id] = { id: a.id, version: a.version, application_no: a.application_no }
                    })
                    this.selectedItems = newSelected
                  } else {
                    this.selectedItems = {}
                  }
                }}">
              </th>
              <th>申请编号</th>
              <th>车牌号</th>
              <th>车辆型号</th>
              <th>进度</th>
              <th>状态</th>
              <th>办结回写</th>
              <th>版本</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${this.loading ? html`
              <tr>
                <td colspan="9" style="padding: 40px; text-align: center; color: #888;">加载中...</td>
              </tr>
            ` : ''}
            ${this.applications.map(app => html`
              <tr>
                <td>
                  <input 
                    type="checkbox" 
                    style="width: 16px; height: 16px; cursor: pointer;"
                    ?checked="${!!this.selectedItems[app.id]}"
                    @change="${() => this.toggleSelect(app.id)}">
                </td>
                <td>
                  ${app.application_no}
                  ${app.is_overdue ? html`<span class="overdue-badge">逾期</span>` : ''}
                </td>
                <td>${app.car_plate || '-'}</td>
                <td>${app.car_model || '-'}</td>
                <td>${this.renderProgressBar(app)}</td>
                <td><span class="status-badge status-processing">${app.status}</span></td>
                <td><span class="module-status module-pending">○ 待提交</span></td>
                <td>v${app.version}</td>
                <td>
                  <span class="view-link" @click="${() => this.navigate('detail', { id: app.id })}">详情</span>
                  <button class="btn btn-link" @click="${() => this.openCompletionModal(app)}">办结</button>
                </td>
              </tr>
            `)}
          </tbody>
        </table>
        ${!this.loading && this.applications.length === 0 ? html`
          <div style="padding: 40px; text-align: center; color: #888;">暂无待处理的办结回写申请</div>
        ` : ''}
      </div>

      ${this.showModal ? html`
        <div class="modal-overlay" @click="${(e) => e.target === e.currentTarget && this.closeModal()}">
          <div class="modal">
            <div class="modal-title">办结回写 - ${this.currentApp?.application_no}</div>
            
            <div class="info-line"><strong>车牌号:</strong> ${this.currentApp?.car_plate || '-'}</div>
            <div class="info-line"><strong>当前处理人:</strong> ${this.currentApp?.current_handler || '-'}</div>
            <div class="info-line"><strong>当前版本:</strong> v${this.currentApp?.version}</div>
            
            ${this.renderChecklist(this.currentApp)}

            ${this.singleResult ? html`
              <div class="result-box ${this.singleResult.success ? 'success' : 'fail'}">
                <div class="result-box-title">
                  ${this.singleResult.success ? '✓ 办结成功' : '✗ 办结失败'}
                </div>
                ${this.singleResult.success && this.singleResult.detail ? html`
                  <div class="info-line">
                    新版本: v${this.singleResult.new_version} | 
                    新状态: <strong>${this.singleResult.new_status}</strong>
                  </div>
                ` : ''}
                ${!this.singleResult.success && this.singleResult.detail ? html`
                  <div style="margin-bottom: 8px;">
                    ${this.singleResult.detail.exception_code ? html`
                      <div style="margin-bottom: 4px;"><span class="error-tag">异常码: ${this.singleResult.detail.exception_code}</span></div>
                    ` : ''}
                    ${this.singleResult.detail.current_version ? html`
                      <div class="info-line">当前版本: v${this.singleResult.detail.current_version} | 状态: ${this.singleResult.detail.current_status || '-'}</div>
                    ` : ''}
                    ${this.singleResult.detail.missing_items && this.singleResult.detail.missing_items.length > 0 ? html`
                      <div style="margin-top: 6px;">
                        <strong style="color: #cf1322;">缺少前置模块:</strong>
                        <ul style="margin: 4px 0 0 20px; padding: 0; color: #cf1322; font-size: 13px;">
                          ${this.singleResult.detail.missing_items.map(m => html`<li>${m}</li>`)}
                        </ul>
                      </div>
                    ` : ''}
                  </div>
                ` : ''}
                <div>${this.singleResult.message}</div>
                <div class="view-all-link">
                  <button class="btn btn-link" @click="${() => this.navigate('detail', { id: this.currentApp?.id })}">
                    查看详情 →
                  </button>
                </div>
              </div>
            ` : ''}

            ${!this.singleResult || !this.singleResult.success ? html`
              <div class="form-group">
                <label class="form-label">证据编号 *</label>
                <input 
                  class="form-input" 
                  placeholder="请输入证据编号（如 COMP_2025XXXX）"
                  .value="${this.formData.evidence}"
                  @input="${(e) => this.updateForm('evidence', e.target.value)}">
              </div>
              
              <div class="form-group">
                <label class="form-label">过户证书编号 *</label>
                <input 
                  class="form-input" 
                  placeholder="请输入车管所出具的过户证书编号"
                  .value="${this.formData.transfer_certificate_no}"
                  @input="${(e) => this.updateForm('transfer_certificate_no', e.target.value)}">
              </div>
              
              <div class="form-group">
                <label class="form-label">备注</label>
                <textarea 
                  class="form-textarea" 
                  placeholder="可选备注信息"
                  .value="${this.formData.remark}"
                  @input="${(e) => this.updateForm('remark', e.target.value)}"></textarea>
              </div>
            ` : ''}
            
            <div class="modal-actions">
              ${this.singleResult?.success ? html`
                <button class="btn btn-secondary" @click="${this.closeModal}">关闭</button>
                <button class="btn btn-primary" @click="${() => this.navigate('detail', { id: this.currentApp?.id })}">
                  查看详情
                </button>
              ` : html`
                <button class="btn btn-secondary" @click="${this.closeModal}">取消</button>
                <button class="btn btn-primary" @click="${this.handleSubmit}" ?disabled="${this.loading}">
                  ${this.loading ? '提交中...' : '确认办结'}
                </button>
              `}
            </div>
          </div>
        </div>
      ` : ''}

      ${this.showBatchModal ? html`
        <div class="modal-overlay" @click="${(e) => e.target === e.currentTarget && this.closeModal()}">
          <div class="modal">
            <div class="modal-title">批量办结回写</div>
            
            ${!this.batchResult ? html`
              <div style="margin-bottom: 16px;">
                <div style="margin-bottom: 16px; font-size: 14px; color: #666;">
                  已选择 <strong>${selectedCount}</strong> 项申请进行批量处理，处理结果将逐条返回。
                </div>
                
                <div class="warning-box" style="margin-bottom: 16px;">
                  ⚠️ 提交后将逐条校验：若某项缺过户资料或材料补正，将单独标记失败，不影响其他项。
                </div>
                
                <div class="form-group">
                  <label class="form-label">证据编号 *</label>
                  <input 
                    class="form-input" 
                    placeholder="请输入统一的证据编号"
                    .value="${this.batchEvidence}"
                    @input="${(e) => this.batchEvidence = e.target.value}">
                </div>
                
                <div class="form-group">
                  <label class="form-label">过户证书编号（可选，统一填写）</label>
                  <input 
                    class="form-input" 
                    placeholder="请输入过户证书编号（可留空）"
                    .value="${this.batchCertNo}"
                    @input="${(e) => this.batchCertNo = e.target.value}">
                </div>
              </div>
            ` : html`
              <div style="margin-bottom: 16px;">
                <div style="margin-bottom: 12px; display: flex; gap: 24px; padding-bottom: 12px; border-bottom: 1px solid #f0f0f0;">
                  <div>
                    <div style="font-size: 13px; color: #888;">总条数</div>
                    <div style="font-size: 22px; font-weight: 600;">${this.batchResult.total}</div>
                  </div>
                  <div>
                    <div style="font-size: 13px; color: #888;">成功</div>
                    <div style="font-size: 22px; font-weight: 600; color: #52c41a;">${this.batchResult.success_count}</div>
                  </div>
                  <div>
                    <div style="font-size: 13px; color: #888;">失败</div>
                    <div style="font-size: 22px; font-weight: 600; color: #ff4d4f;">${this.batchResult.fail_count}</div>
                  </div>
                </div>
                <div style="max-height: 350px; overflow-y: auto;">
                  ${this.batchResult.results.map(item => this.renderResultDetail(item))}
                </div>
                ${this.batchResult.batch_no ? html`
                  <div style="margin-top: 12px; font-size: 12px; color: #888;">
                    批次号: ${this.batchResult.batch_no}
                  </div>
                ` : ''}
              </div>
            `}
            
            <div class="modal-actions">
              ${this.batchResult ? html`
                <button class="btn btn-secondary" @click="${() => { this.batchResult = null; this.batchEvidence = ''; this.batchCertNo = ''; }}">重试</button>
                <button class="btn btn-primary" @click="${this.closeModal}">关闭</button>
              ` : html`
                <button class="btn btn-secondary" @click="${this.closeModal}">取消</button>
                <button class="btn btn-primary" @click="${this.handleBatchSubmit}" ?disabled="${this.loading}">
                  ${this.loading ? '提交中...' : '确认办结'}
                </button>
              `}
            </div>
          </div>
        </div>
      ` : ''}
    `
  }
}

customElements.define('completion-module', CompletionModule)
