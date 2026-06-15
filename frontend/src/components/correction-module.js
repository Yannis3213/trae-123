import { LitElement, html, css } from 'lit'
import { api } from '../api.js'

class CorrectionModule extends LitElement {
  static properties = {
    user: { type: Object },
    applications: { type: Array },
    loading: { type: Boolean },
    selectedItems: { type: Object },
    showModal: { type: Boolean },
    currentApp: { type: Object },
    formData: { type: Object }
  }

  static styles = css`
    .page-title {
      font-size: 24px;
      font-weight: 600;
      margin-bottom: 24px;
      color: #333;
    }
    .module-desc {
      background: #fff7e6;
      border-left: 4px solid #fa8c16;
      padding: 12px 16px;
      border-radius: 4px;
      margin-bottom: 20px;
      font-size: 14px;
      color: #d46b08;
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
      min-width: 500px;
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
    .form-textarea { min-height: 100px; resize: vertical; }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 24px;
    }
    .exception-tag {
      background: #fff2f0;
      color: #cf1322;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 12px;
    }
    .prev-module-indicator {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }
    .batch-info {
      color: #888;
      font-size: 14px;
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
    this.batchResult = null
    this.showBatchModal = false
    this.batchEvidence = ''
    this.batchCorrection = ''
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
        !app.has_material_correction &&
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

  openCorrectionModal(app) {
    this.currentApp = app
    this.formData = {
      evidence: '',
      correction_content: app.exception_reason || '',
      remark: ''
    }
    this.showModal = true
    this.batchResult = null
  }

  closeModal() {
    this.showModal = false
    this.currentApp = null
    this.showBatchModal = false
    this.batchResult = null
  }

  updateForm(key, value) {
    this.formData = { ...this.formData, [key]: value }
  }

  async handleSubmit() {
    if (!this.formData.evidence?.trim()) {
      alert('请输入证据编号')
      return
    }
    if (!this.formData.correction_content?.trim()) {
      alert('请输入补正内容')
      return
    }

    this.loading = true
    try {
      await api.submitCorrection({
        application_id: this.currentApp.id,
        version: this.currentApp.version,
        evidence: this.formData.evidence,
        correction_content: this.formData.correction_content,
        remark: this.formData.remark
      })
      alert('材料补正提交成功')
      this.closeModal()
      this.loadData()
    } catch (e) {
      alert(e.message)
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
    this.batchCorrection = ''
    this.batchResult = null
  }

  async handleBatchSubmit() {
    if (!this.batchEvidence.trim()) {
      alert('请输入证据编号')
      return
    }
    if (!this.batchCorrection.trim()) {
      alert('请输入补正内容')
      return
    }

    this.loading = true
    try {
      const items = Object.values(this.selectedItems).map(item => ({
        application_id: item.id,
        version: item.version,
        evidence: this.batchEvidence,
        correction_content: this.batchCorrection
      }))

      const results = []
      for (const item of items) {
        try {
          await api.submitCorrection(item)
          results.push({ ...item, success: true, message: '成功' })
        } catch (e) {
          results.push({ ...item, success: false, message: e.message })
        }
      }

      this.batchResult = {
        total: items.length,
        success_count: results.filter(r => r.success).length,
        fail_count: results.filter(r => !r.success).length,
        results
      }

      if (this.batchResult.success_count > 0) {
        this.selectedItems = {}
        this.loadData()
      }
    } catch (e) {
      alert(e.message)
    } finally {
      this.loading = false
    }
  }

  render() {
    const selectedCount = Object.keys(this.selectedItems).length

    return html`
      <h2 class="page-title">✏️ 材料补正</h2>
      
      <div class="module-desc">
        本模块负责处理材料补正，对缺失或有误的证明文件进行补充和修正。<br>
        <strong>注意：</strong>仅显示状态为「处理中」、已完成过户资料、当前处理人为您、尚未提交材料补正的申请。
      </div>

      <div class="actions">
        ${selectedCount > 0 ? html`
          <span class="batch-info">已选择 ${selectedCount} 项</span>
          <button class="btn btn-primary" @click="${this.openBatchModal}">批量提交材料补正</button>
        ` : ''}
        <button class="btn btn-secondary" @click="${this.loadData}">刷新列表</button>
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
              <th>过户资料</th>
              <th>异常原因</th>
              <th>状态</th>
              <th>材料补正</th>
              <th>版本</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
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
                <td><span class="module-status module-done">✓ 已提交</span></td>
                <td>
                  ${app.exception_reason ? 
                    html`<span class="exception-tag">${app.exception_reason}</span>` : 
                    '-'}
                </td>
                <td><span class="status-badge status-processing">${app.status}</span></td>
                <td><span class="module-status module-pending">○ 待提交</span></td>
                <td>v${app.version}</td>
                <td>
                  <span class="view-link" @click="${() => this.navigate('detail', { id: app.id })}">详情</span>
                  <span class="view-link" @click="${() => this.openCorrectionModal(app)}">补正</span>
                </td>
              </tr>
            `)}
          </tbody>
        </table>
        ${this.applications.length === 0 ? html`
          <div style="padding: 40px; text-align: center; color: #888;">暂无待处理的材料补正申请</div>
        ` : ''}
      </div>

      ${this.showModal ? html`
        <div class="modal-overlay" @click="${(e) => e.target === e.currentTarget && this.closeModal()}">
          <div class="modal">
            <div class="modal-title">提交材料补正 - ${this.currentApp?.application_no}</div>
            
            <div class="form-group">
              <label class="form-label">证据编号 *</label>
              <input 
                class="form-input" 
                placeholder="请输入证据编号"
                .value="${this.formData.evidence}"
                @input="${(e) => this.updateForm('evidence', e.target.value)}">
            </div>
            
            <div class="form-group">
              <label class="form-label">补正内容 *</label>
              <textarea 
                class="form-textarea" 
                placeholder="请详细描述补正内容"
                .value="${this.formData.correction_content}"
                @input="${(e) => this.updateForm('correction_content', e.target.value)}"></textarea>
            </div>
            
            <div class="form-group">
              <label class="form-label">备注</label>
              <textarea 
                class="form-textarea" 
                placeholder="可选备注信息"
                .value="${this.formData.remark}"
                @input="${(e) => this.updateForm('remark', e.target.value)}"></textarea>
            </div>
            
            <div style="font-size: 12px; color: #888; margin-top: 8px;">
              当前版本: v${this.currentApp?.version}
            </div>
            
            <div class="modal-actions">
              <button class="btn btn-secondary" @click="${this.closeModal}">取消</button>
              <button class="btn btn-primary" @click="${this.handleSubmit}" ?disabled="${this.loading}">
                ${this.loading ? '提交中...' : '确认提交'}
              </button>
            </div>
          </div>
        </div>
      ` : ''}

      ${this.showBatchModal ? html`
        <div class="modal-overlay" @click="${(e) => e.target === e.currentTarget && this.closeModal()}">
          <div class="modal">
            <div class="modal-title">批量提交材料补正</div>
            
            ${!this.batchResult ? html`
              <div style="margin-bottom: 16px; font-size: 14px; color: #666;">
                已选择 ${selectedCount} 项申请进行批量处理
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
                <label class="form-label">补正内容 *</label>
                <textarea 
                  class="form-textarea" 
                  placeholder="请输入统一的补正内容"
                  .value="${this.batchCorrection}"
                  @input="${(e) => this.batchCorrection = e.target.value}"></textarea>
              </div>
            ` : html`
              <div style="margin-bottom: 16px;">
                <div style="margin-bottom: 12px; font-weight: 500;">
                  处理结果: 成功 ${this.batchResult.success_count} 项，失败 ${this.batchResult.fail_count} 项
                </div>
                <div style="max-height: 200px; overflow-y: auto;">
                  ${this.batchResult.results.map(item => html`
                    <div style="padding: 8px; border-radius: 4px; margin-bottom: 4px; font-size: 13px; display: flex; justify-content: space-between; background: ${item.success ? '#f6ffed' : '#fff2f0'}; color: ${item.success ? '#389e0d' : '#cf1322'}">
                      <span>${item.application_no} - ${item.message}</span>
                      <span>${item.success ? '✓' : '✗'}</span>
                    </div>
                  `)}
                </div>
              </div>
            `}
            
            <div class="modal-actions">
              ${this.batchResult ? html`
                <button class="btn btn-primary" @click="${this.closeModal}">关闭</button>
              ` : html`
                <button class="btn btn-secondary" @click="${this.closeModal}">取消</button>
                <button class="btn btn-primary" @click="${this.handleBatchSubmit}" ?disabled="${this.loading}">
                  ${this.loading ? '提交中...' : '确认提交'}
                </button>
              `}
            </div>
          </div>
        </div>
      ` : ''}
    `
  }
}

customElements.define('correction-module', CorrectionModule)
