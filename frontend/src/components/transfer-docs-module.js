import { LitElement, html, css } from 'lit'
import { api } from '../api.js'

class TransferDocsModule extends LitElement {
  static properties = {
    user: { type: Object },
    applications: { type: Array },
    loading: { type: Boolean },
    selectedItems: { type: Object },
    showBatchModal: { type: Boolean },
    batchEvidence: { type: String }
  }

  static styles = css`
    .page-title {
      font-size: 24px;
      font-weight: 600;
      margin-bottom: 24px;
      color: #333;
    }
    .module-desc {
      background: #e6f7ff;
      border-left: 4px solid #1890ff;
      padding: 12px 16px;
      border-radius: 4px;
      margin-bottom: 20px;
      font-size: 14px;
      color: #0050b3;
    }
    .batch-actions {
      display: flex;
      gap: 12px;
      align-items: center;
      margin-bottom: 16px;
    }
    .batch-info {
      color: #888;
      font-size: 14px;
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
    .checkbox {
      width: 16px;
      height: 16px;
      cursor: pointer;
    }
    .status-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
    }
    .status-processing { background: #e6f7ff; color: #1890ff; }
    
    .doc-status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 12px;
    }
    .doc-done { background: #f6ffed; color: #52c41a; }
    .doc-pending { background: #fff2f0; color: #ff4d4f; }
    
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
    .view-link:hover {
      text-decoration: underline;
    }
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
      min-width: 450px;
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
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 24px;
    }
    .result-item {
      padding: 10px;
      border-radius: 6px;
      margin-bottom: 6px;
      font-size: 13px;
      display: flex;
      justify-content: space-between;
    }
    .result-success { background: #f6ffed; color: #389e0d; }
    .result-fail { background: #fff2f0; color: #cf1322; }
  `

  constructor() {
    super()
    this.applications = []
    this.loading = false
    this.selectedItems = {}
    this.showBatchModal = false
    this.batchEvidence = ''
    this.batchRemark = ''
    this.batchResult = null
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
        !app.has_transfer_documents &&
        (app.current_handler === this.user.username || this.user.role === 'admin')
      )
    } catch (e) {
      console.error('Failed to load:', e)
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

  navigate(page, params) {
    window.dispatchEvent(new CustomEvent('navigate', { detail: { page, params } }))
  }

  openBatchModal() {
    if (Object.keys(this.selectedItems).length === 0) {
      alert('请选择要批量处理的申请')
      return
    }
    this.showBatchModal = true
    this.batchEvidence = ''
    this.batchRemark = ''
    this.batchResult = null
  }

  closeBatchModal() {
    this.showBatchModal = false
    this.batchResult = null
  }

  async handleBatchSubmit() {
    if (!this.batchEvidence.trim()) {
      alert('请输入证据编号')
      return
    }

    this.loading = true
    try {
      const items = Object.values(this.selectedItems).map(item => ({
        application_id: item.id,
        version: item.version,
        data: {
          evidence: this.batchEvidence,
          remark: this.batchRemark
        }
      }))

      this.batchResult = await api.batchTransferDocs(items)
      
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
      <h2 class="page-title">📄 过户资料</h2>
      
      <div class="module-desc">
        本模块负责审核和提交过户基础资料，包括购车发票、行驶证、买卖双方身份证明等。<br>
        <strong>注意：</strong>仅显示状态为「处理中」且当前处理人为您、尚未提交过户资料的申请。
      </div>

      <div class="batch-actions">
        ${selectedCount > 0 ? html`
          <span class="batch-info">已选择 ${selectedCount} 项</span>
          <button class="btn btn-primary" @click="${this.openBatchModal}">批量提交过户资料</button>
        ` : ''}
        <button class="btn btn-secondary" @click="${this.loadData}">刷新列表</button>
      </div>

      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th style="width: 40px;">
                <input type="checkbox" class="checkbox" @change="${(e) => {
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
              <th>卖方</th>
              <th>买方</th>
              <th>状态</th>
              <th>过户资料</th>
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
                    class="checkbox"
                    ?checked="${!!this.selectedItems[app.id]}"
                    @change="${() => this.toggleSelect(app.id)}">
                </td>
                <td>
                  ${app.application_no}
                  ${app.is_overdue ? html`<span class="overdue-badge">逾期</span>` : ''}
                </td>
                <td>${app.car_plate || '-'}</td>
                <td>${app.car_model || '-'}</td>
                <td>${app.seller_name || '-'}</td>
                <td>${app.buyer_name || '-'}</td>
                <td><span class="status-badge status-processing">${app.status}</span></td>
                <td><span class="doc-status doc-pending">○ 待提交</span></td>
                <td>v${app.version}</td>
                <td>
                  <span class="view-link" @click="${() => this.navigate('detail', { id: app.id })}">查看详情</span>
                </td>
              </tr>
            `)}
          </tbody>
        </table>
        ${this.applications.length === 0 ? html`
          <div style="padding: 40px; text-align: center; color: #888;">暂无待处理的过户资料申请</div>
        ` : ''}
      </div>

      ${this.showBatchModal ? html`
        <div class="modal-overlay" @click="${(e) => e.target === e.currentTarget && this.closeBatchModal()}">
          <div class="modal">
            <div class="modal-title">批量提交过户资料</div>
            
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
                <label class="form-label">备注</label>
                <textarea 
                  class="form-input" 
                  placeholder="可选备注信息"
                  .value="${this.batchRemark}"
                  @input="${(e) => this.batchRemark = e.target.value}"></textarea>
              </div>
            ` : html`
              <div style="margin-bottom: 16px;">
                <div style="margin-bottom: 12px; font-weight: 500;">
                  处理结果: 成功 ${this.batchResult.success_count} 项，失败 ${this.batchResult.fail_count} 项
                </div>
                <div style="max-height: 200px; overflow-y: auto;">
                  ${this.batchResult.results.map(item => html`
                    <div class="result-item ${item.success ? 'result-success' : 'result-fail'}">
                      <span>${item.application_no} - ${item.message}</span>
                      <span>${item.success ? '✓' : '✗'}</span>
                    </div>
                  `)}
                </div>
              </div>
            `}
            
            <div class="modal-actions">
              ${this.batchResult ? html`
                <button class="btn btn-primary" @click="${this.closeBatchModal}">关闭</button>
              ` : html`
                <button class="btn btn-secondary" @click="${this.closeBatchModal}">取消</button>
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

customElements.define('transfer-docs-module', TransferDocsModule)
