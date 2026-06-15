import { LitElement, html, css } from 'lit'
import { api } from '../api.js'

class BatchImport extends LitElement {
  static properties = {
    user: { type: Object },
    loading: { type: Boolean },
    result: { type: Object },
    selectedFile: { type: Object }
  }

  static styles = css`
    .page-title {
      font-size: 24px;
      font-weight: 600;
      margin-bottom: 24px;
      color: #333;
    }
    .import-card {
      background: white;
      padding: 32px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      margin-bottom: 24px;
    }
    .upload-area {
      border: 2px dashed #ddd;
      border-radius: 10px;
      padding: 48px;
      text-align: center;
      cursor: pointer;
      transition: all 0.2s;
    }
    .upload-area:hover, .upload-area.dragover {
      border-color: #667eea;
      background: #f9f5ff;
    }
    .upload-icon {
      font-size: 48px;
      margin-bottom: 16px;
    }
    .upload-text {
      font-size: 16px;
      color: #333;
      margin-bottom: 8px;
    }
    .upload-hint {
      font-size: 13px;
      color: #888;
    }
    .file-info {
      margin-top: 16px;
      padding: 12px;
      background: #f5f5f5;
      border-radius: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .btn {
      padding: 10px 24px;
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
    
    .result-card {
      background: white;
      padding: 24px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
    }
    .result-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      padding-bottom: 16px;
      border-bottom: 1px solid #f0f0f0;
    }
    .result-title {
      font-size: 18px;
      font-weight: 600;
    }
    .result-summary {
      display: flex;
      gap: 32px;
      margin-bottom: 20px;
    }
    .summary-item {
      display: flex;
      flex-direction: column;
    }
    .summary-label {
      font-size: 13px;
      color: #888;
    }
    .summary-value {
      font-size: 24px;
      font-weight: 600;
    }
    .summary-value.success { color: #52c41a; }
    .summary-value.fail { color: #ff4d4f; }
    
    .result-list {
      max-height: 400px;
      overflow-y: auto;
    }
    .result-item {
      padding: 12px;
      border-radius: 6px;
      margin-bottom: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .result-item.success {
      background: #f6ffed;
      border-left: 3px solid #52c41a;
    }
    .result-item.fail {
      background: #fff2f0;
      border-left: 3px solid #ff4d4f;
    }
    .result-item-info {
      flex: 1;
    }
    .result-item-no {
      font-weight: 500;
      margin-bottom: 4px;
    }
    .result-item-msg {
      font-size: 13px;
      color: #666;
    }
    .result-item-badge {
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
    }
    .badge-success {
      background: #d9f7be;
      color: #389e0d;
    }
    .badge-fail {
      background: #ffccc7;
      color: #cf1322;
    }
    .template-section {
      background: #fafafa;
      padding: 16px;
      border-radius: 8px;
      margin-top: 16px;
    }
    .template-title {
      font-size: 14px;
      font-weight: 500;
      margin-bottom: 8px;
    }
    .template-desc {
      font-size: 13px;
      color: #666;
      margin-bottom: 12px;
    }
    .columns-list {
      font-size: 12px;
      color: #888;
    }
  `

  constructor() {
    super()
    this.loading = false
    this.result = null
    this.selectedFile = null
  }

  handleFileSelect(e) {
    const file = e.target.files?.[0]
    if (file) {
      this.selectedFile = file
    }
  }

  handleDrop(e) {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file) {
      this.selectedFile = file
    }
  }

  handleDragOver(e) {
    e.preventDefault()
  }

  clearFile() {
    this.selectedFile = null
    this.result = null
  }

  async handleImport() {
    if (!this.selectedFile) {
      alert('请选择要导入的文件')
      return
    }

    this.loading = true
    try {
      this.result = await api.batchImport(this.selectedFile)
    } catch (e) {
      alert(e.message)
    } finally {
      this.loading = false
    }
  }

  downloadTemplate() {
    const headers = ['申请编号', '车架号', '车牌号', '车辆型号', '卖方姓名', '卖方身份证', '买方姓名', '买方身份证', '交易金额', '离线台账编号']
    const sampleData = [
      ['TF2025060007', 'LSVAM4183GC012351', '京G55555', '日产天籁2022款', '黄十五', '110101199001012233', '蓝十六', '110101199505054455', 195000, 'TX2025060007'],
      ['TF2025060008', 'LSVAM4183GC012352', '京H66666', '别克君威2021款', '万十七', '110101198808085566', '秦十八', '110101199202027788', 175000, 'TX2025060008']
    ]
    
    let csvContent = headers.join(',') + '\n'
    sampleData.forEach(row => {
      csvContent += row.map(cell => `"${cell}"`).join(',') + '\n'
    })
    
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = '过户申请导入模板.csv'
    link.click()
  }

  render() {
    return html`
      <h2 class="page-title">批量导入</h2>

      <div class="import-card">
        <input 
          type="file" 
          id="file-input" 
          accept=".xlsx,.xls,.csv" 
          style="display: none;"
          @change="${this.handleFileSelect}">
        
        <div 
          class="upload-area"
          @click="${() => this.shadowRoot.getElementById('file-input').click()}"
          @drop="${this.handleDrop}"
          @dragover="${this.handleDragOver}">
          <div class="upload-icon">📥</div>
          <div class="upload-text">点击或拖拽文件到此处上传</div>
          <div class="upload-hint">支持 Excel (.xlsx, .xls) 和 CSV 格式</div>
        </div>

        ${this.selectedFile ? html`
          <div class="file-info">
            <span>已选择: ${this.selectedFile.name} (${(this.selectedFile.size / 1024).toFixed(2)} KB)</span>
            <div style="display: flex; gap: 8px;">
              <button class="btn btn-secondary" @click="${this.clearFile}">清除</button>
              <button class="btn btn-primary" @click="${this.handleImport}" ?disabled="${this.loading}">
                ${this.loading ? '导入中...' : '开始导入'}
              </button>
            </div>
          </div>
        ` : ''}

        <div class="template-section">
          <div class="template-title">📋 导入模板说明</div>
          <div class="template-desc">
            请按照以下列名准备导入文件，其中「申请编号」为必填项。
          </div>
          <div class="columns-list">
            支持列名: 申请编号*, 车架号, 车牌号, 车辆型号, 卖方姓名, 卖方身份证, 买方姓名, 买方身份证, 交易金额, 离线台账编号
          </div>
          <div style="margin-top: 12px;">
            <button class="btn btn-secondary" @click="${this.downloadTemplate}">下载模板</button>
          </div>
        </div>
      </div>

      ${this.result ? html`
        <div class="result-card">
          <div class="result-header">
            <div class="result-title">导入结果 - 批次号: ${this.result.batch_no}</div>
            <button class="btn btn-secondary" @click="${this.clearFile}">重新导入</button>
          </div>
          
          <div class="result-summary">
            <div class="summary-item">
              <span class="summary-label">总条数</span>
              <span class="summary-value">${this.result.total}</span>
            </div>
            <div class="summary-item">
              <span class="summary-label">成功</span>
              <span class="summary-value success">${this.result.success_count}</span>
            </div>
            <div class="summary-item">
              <span class="summary-label">失败</span>
              <span class="summary-value fail">${this.result.fail_count}</span>
            </div>
          </div>

          <div class="result-list">
            ${this.result.results.map((item, index) => html`
              <div class="result-item ${item.success ? 'success' : 'fail'}">
                <div class="result-item-info">
                  <div class="result-item-no">
                    ${item.application_no ? `申请编号: ${item.application_no}` : `第 ${item.detail?.row || index + 2} 行`}
                  </div>
                  <div class="result-item-msg">${item.message}</div>
                </div>
                <span class="result-item-badge ${item.success ? 'badge-success' : 'badge-fail'}">
                  ${item.success ? '成功' : '失败'}
                </span>
              </div>
            `)}
          </div>
        </div>
      ` : ''}
    `
  }
}

customElements.define('batch-import', BatchImport)
