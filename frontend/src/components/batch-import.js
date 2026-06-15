import { LitElement, html, css } from 'lit'
import { api } from '../api.js'

class BatchImport extends LitElement {
  static properties = {
    user: { type: Object },
    loading: { type: Boolean },
    result: { type: Object },
    selectedFile: { type: Object },
    isDragging: { type: Boolean },
    importHistory: { type: Array }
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
      padding: 16px;
      background: #f5f5f5;
      border-radius: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .file-details {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .file-icon {
      font-size: 32px;
    }
    .file-name {
      font-weight: 500;
      font-size: 14px;
      margin-bottom: 4px;
    }
    .file-size {
      font-size: 12px;
      color: #888;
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
    .btn-link {
      background: none;
      color: #667eea;
      padding: 6px 12px;
    }
    .btn:hover { opacity: 0.9; }
    .btn:disabled { opacity: 0.6; cursor: not-allowed; }
    
    .result-card {
      background: white;
      padding: 24px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      margin-bottom: 24px;
    }
    .result-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      padding-bottom: 16px;
      border-bottom: 1px solid #f0f0f0;
      flex-wrap: wrap;
      gap: 12px;
    }
    .result-title {
      font-size: 18px;
      font-weight: 600;
    }
    .result-actions {
      display: flex;
      gap: 8px;
    }
    .result-summary {
      display: flex;
      gap: 24px;
      margin-bottom: 20px;
      padding: 16px;
      background: #fafafa;
      border-radius: 8px;
    }
    .summary-item {
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .summary-label {
      font-size: 13px;
      color: #888;
      margin-bottom: 4px;
    }
    .summary-value {
      font-size: 28px;
      font-weight: 600;
    }
    .summary-value.total { color: #666; }
    .summary-value.success { color: #52c41a; }
    .summary-value.fail { color: #ff4d4f; }
    
    .filter-tabs {
      display: flex;
      gap: 4px;
      margin-bottom: 16px;
    }
    .filter-tab {
      padding: 6px 16px;
      border-radius: 16px;
      font-size: 13px;
      cursor: pointer;
      background: #f0f0f0;
      color: #666;
      border: none;
    }
    .filter-tab.active {
      background: #667eea;
      color: white;
    }
    
    .result-list {
      max-height: 450px;
      overflow-y: auto;
    }
    .result-item {
      padding: 14px;
      border-radius: 8px;
      margin-bottom: 8px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-left: 4px solid transparent;
    }
    .result-item.success {
      background: #f6ffed;
      border-left-color: #52c41a;
    }
    .result-item.fail {
      background: #fff2f0;
      border-left-color: #ff4d4f;
    }
    .result-item-info {
      flex: 1;
    }
    .result-item-no {
      font-weight: 600;
      margin-bottom: 6px;
      font-size: 14px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .result-item-msg {
      font-size: 13px;
      color: #555;
      line-height: 1.5;
    }
    .result-item-meta {
      margin-top: 8px;
      font-size: 12px;
      color: #888;
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
    }
    .result-item-meta span strong {
      color: #666;
    }
    .result-item-badge {
      padding: 6px 14px;
      border-radius: 14px;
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
    .conflict-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      background: #ffe7ba;
      color: #d46b08;
      margin-right: 6px;
    }
    .row-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      background: #e6f7ff;
      color: #1890ff;
    }
    .error-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      background: #fff1f0;
      color: #ff4d4f;
    }
    .template-section {
      background: #fafafa;
      padding: 16px;
      border-radius: 8px;
      margin-top: 20px;
    }
    .template-title {
      font-size: 14px;
      font-weight: 600;
      margin-bottom: 8px;
    }
    .template-desc {
      font-size: 13px;
      color: #666;
      margin-bottom: 12px;
      line-height: 1.6;
    }
    .columns-list {
      font-size: 12px;
      color: #888;
      line-height: 1.8;
    }
    .nav-card {
      background: white;
      padding: 20px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      text-align: center;
    }
    .batch-info-box {
      background: #e6f7ff;
      border: 1px solid #91d5ff;
      padding: 12px 16px;
      border-radius: 8px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .batch-info-label {
      font-size: 13px;
      color: #0050b3;
    }
    .batch-info-value {
      font-weight: 600;
      font-family: monospace;
      color: #0050b3;
    }
    .detail-btn {
      margin-top: 8px;
    }
  `

  constructor() {
    super()
    this.loading = false
    this.result = null
    this.selectedFile = null
    this.isDragging = false
    this.filterType = 'all'
    this.importHistory = []
  }

  handleFileSelect(e) {
    const file = e.target.files?.[0]
    if (file) {
      this.selectedFile = file
      this.result = null
    }
  }

  handleDrop(e) {
    e.preventDefault()
    this.isDragging = false
    const file = e.dataTransfer.files?.[0]
    if (file) {
      if (file.name.match(/\.(xlsx|xls|csv)$/i)) {
        this.selectedFile = file
        this.result = null
      } else {
        alert('仅支持 Excel (.xlsx, .xls) 或 CSV 格式文件')
      }
    }
  }

  handleDragOver(e) {
    e.preventDefault()
    this.isDragging = true
  }

  handleDragLeave(e) {
    e.preventDefault()
    this.isDragging = false
  }

  clearFile() {
    this.selectedFile = null
    this.result = null
    this.filterType = 'all'
  }

  async handleImport() {
    if (!this.selectedFile) {
      alert('请选择要导入的文件')
      return
    }

    this.loading = true
    this.result = null
    try {
      this.result = await api.batchImport(this.selectedFile)
      this.filterType = 'all'
      if (this.result.batch_no) {
        this.importHistory = [
          { batch_no: this.result.batch_no, time: new Date().toLocaleString(), ...this.result },
          ...this.importHistory
        ].slice(0, 10)
      }
    } catch (e) {
      this.result = {
        total: 0,
        success_count: 0,
        fail_count: 0,
        results: [{
          application_id: 0,
          success: false,
          message: e.message
        }]
      }
    } finally {
      this.loading = false
    }
  }

  downloadTemplate() {
    const headers = ['申请编号', '车架号', '车牌号', '车辆型号', '卖方姓名', '卖方身份证', '买方姓名', '买方身份证', '交易金额', '离线台账编号']
    const sampleData = [
      ['TF2025060007', 'LSVAM4183GC012351', '京G55555', '日产天籁2022款', '黄十五', '110101199001012233', '蓝十六', '110101199505054455', 195000, 'TX2025060007'],
      ['TF2025060008', 'LSVAM4183GC012352', '京H66666', '别克君威2021款', '万十七', '110101198808085566', '秦十八', '110101199202027788', 175000, 'TX2025060008'],
      ['TF2025060009', 'LSVAM4183GC012353', '京J77777', '现代索纳塔2023款', '许十九', '110101198707078899', '何二十', '110101199303039900', 205000, 'TX2025060009']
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

  navigate(page, params) {
    window.dispatchEvent(new CustomEvent('navigate', { detail: { page, params } }))
  }

  getConflictName(code) {
    const map = {
      'duplicate': '重复导入',
      'online_offline': '线上线下冲突',
      'overwrite_blocked': '覆盖请求被拦截'
    }
    return map[code] || code
  }

  getFilteredResults() {
    if (!this.result?.results) return []
    if (this.filterType === 'all') return this.result.results
    if (this.filterType === 'success') return this.result.results.filter(r => r.success)
    if (this.filterType === 'fail') return this.result.results.filter(r => !r.success)
    return this.result.results
  }

  setFilter(type) {
    this.filterType = type
    this.requestUpdate()
  }

  renderResultItem(item, index) {
    return html`
      <div class="result-item ${item.success ? 'success' : 'fail'}">
        <div class="result-item-info">
          <div class="result-item-no">
            ${item.application_no ? `📋 ${item.application_no}` : `📄 第 ${item.detail?.row || (index + 2)} 行`}
            ${item.detail?.conflict ? html`
              <span class="conflict-tag">${this.getConflictName(item.detail.conflict)}</span>
            ` : ''}
            ${item.detail?.error_code ? html`
              <span class="error-tag">错误 ${item.detail.error_code}</span>
            ` : ''}
            ${item.detail?.row ? html`
              <span class="row-tag">第 ${item.detail.row} 行</span>
            ` : ''}
          </div>
          <div class="result-item-msg">${item.message}</div>
          <div class="result-item-meta">
            ${item.detail?.offline_ledger_no ? html`
              <span><strong>离线台账:</strong> ${item.detail.offline_ledger_no}</span>
            ` : ''}
            ${item.detail?.existing_batch ? html`
              <span><strong>已有批次:</strong> ${item.detail.existing_batch}</span>
            ` : ''}
            ${item.success && this.result?.batch_no ? html`
              <span><strong>导入批次:</strong> ${this.result.batch_no}</span>
            ` : ''}
            ${!item.success && item.application_id && item.application_id > 0 ? html`
              <button 
                class="btn btn-link detail-btn" 
                @click="${() => this.navigate('detail', { id: item.application_id })}">
                查看申请详情 →
              </button>
            ` : ''}
          </div>
        </div>
        <span class="result-item-badge ${item.success ? 'badge-success' : 'badge-fail'}">
          ${item.success ? '✓ 成功' : '✗ 失败'}
        </span>
      </div>
    `
  }

  render() {
    const filteredResults = this.getFilteredResults()
    const failCount = this.result?.fail_count || 0
    const successCount = this.result?.success_count || 0

    return html`
      <h2 class="page-title">📥 批量导入过户申请</h2>

      <div class="import-card">
        <input 
          type="file" 
          id="file-input" 
          accept=".xlsx,.xls,.csv" 
          style="display: none;"
          @change="${this.handleFileSelect}">
        
        <div 
          class="upload-area ${this.isDragging ? 'dragover' : ''}"
          @click="${() => this.shadowRoot.getElementById('file-input').click()}"
          @drop="${this.handleDrop}"
          @dragover="${this.handleDragOver}"
          @dragleave="${this.handleDragLeave}">
          <div class="upload-icon">📥</div>
          <div class="upload-text">${this.isDragging ? '释放文件开始上传' : '点击或拖拽文件到此处上传'}</div>
          <div class="upload-hint">支持 Excel (.xlsx, .xls) 和 CSV 格式，最大 10MB</div>
        </div>

        ${this.selectedFile ? html`
          <div class="file-info">
            <div class="file-details">
              <span class="file-icon">📄</span>
              <div>
                <div class="file-name">${this.selectedFile.name}</div>
                <div class="file-size">
                  ${this.selectedFile.size < 1024 
                    ? this.selectedFile.size + ' B' 
                    : this.selectedFile.size < 1024 * 1024 
                      ? (this.selectedFile.size / 1024).toFixed(2) + ' KB'
                      : (this.selectedFile.size / 1024 / 1024).toFixed(2) + ' MB'}
                </div>
              </div>
            </div>
            <div style="display: flex; gap: 8px;">
              <button class="btn btn-secondary" @click="${this.clearFile}">清除</button>
              <button class="btn btn-primary" @click="${this.handleImport}" ?disabled="${this.loading}">
                ${this.loading ? '⏳ 导入中...' : '🚀 开始导入'}
              </button>
            </div>
          </div>
        ` : ''}

        <div class="template-section">
          <div class="template-title">📋 导入模板说明</div>
          <div class="template-desc">
            请按照以下列名准备导入文件，其中「申请编号」为<strong style="color:#ff4d4f;">必填项</strong>。<br>
            导入后将自动关联批次号，可在过户申请列表中按批次号或离线台账编号追溯来源。
          </div>
          <div class="columns-list">
            <strong>必填列:</strong> 申请编号*<br>
            <strong>可选列:</strong> 车架号、车牌号、车辆型号、卖方姓名、卖方身份证、买方姓名、买方身份证、交易金额、离线台账编号
          </div>
          <div style="margin-top: 12px;">
            <button class="btn btn-secondary" @click="${this.downloadTemplate}">⬇️ 下载导入模板（含样例）</button>
          </div>
        </div>
      </div>

      ${this.result ? html`
        <div class="result-card">
          ${this.result.batch_no ? html`
            <div class="batch-info-box">
              <span class="batch-info-label">✅ 导入批次号生成成功</span>
              <span class="batch-info-value">${this.result.batch_no}</span>
            </div>
          ` : ''}
          
          <div class="result-header">
            <div class="result-title">📊 导入结果明细</div>
            <div class="result-actions">
              <button 
                class="btn btn-secondary" 
                @click="${() => this.navigate('applications', { import_batch_no: this.result.batch_no })}">
                📋 查看过户申请列表
              </button>
              <button class="btn btn-secondary" @click="${this.clearFile}">🔄 重新导入</button>
            </div>
          </div>
          
          <div class="result-summary">
            <div class="summary-item">
              <span class="summary-label">总条数</span>
              <span class="summary-value total">${this.result.total}</span>
            </div>
            <div class="summary-item">
              <span class="summary-label">成功</span>
              <span class="summary-value success">${successCount}</span>
            </div>
            <div class="summary-item">
              <span class="summary-label">失败</span>
              <span class="summary-value fail">${failCount}</span>
            </div>
            ${this.result.total > 0 ? html`
              <div class="summary-item">
                <span class="summary-label">成功率</span>
                <span class="summary-value" style="color: ${successCount === this.result.total ? '#52c41a' : '#fa8c16'};">
                  ${Math.round(successCount / this.result.total * 100)}%
                </span>
              </div>
            ` : ''}
          </div>

          ${failCount > 0 ? html`
            <div class="nav-card" style="margin-bottom: 16px; text-align: left;">
              <div style="margin-bottom: 8px; font-weight: 500; color: #cf1322;">
                ⚠️ 检测到 ${failCount} 条失败记录，失败原因已逐条记录至异常原因表
              </div>
              <div style="font-size: 13px; color: #666; line-height: 1.8;">
                常见原因：
                <span class="conflict-tag">重复导入</span> 申请编号已存在导入记录 ·
                <span class="conflict-tag">线上线下冲突</span> 线上数据与离线台账不一致 ·
                <span class="conflict-tag">覆盖被拦截</span> 线上已创建禁止导入覆盖
              </div>
            </div>
          ` : ''}

          <div class="filter-tabs">
            <button 
              class="filter-tab ${this.filterType === 'all' ? 'active' : ''}"
              @click="${() => this.setFilter('all')}">
              全部 (${this.result.results?.length || 0})
            </button>
            <button 
              class="filter-tab ${this.filterType === 'success' ? 'active' : ''}"
              @click="${() => this.setFilter('success')}">
              成功 (${successCount})
            </button>
            <button 
              class="filter-tab ${this.filterType === 'fail' ? 'active' : ''}"
              @click="${() => this.setFilter('fail')}">
              失败 (${failCount})
            </button>
          </div>

          <div class="result-list">
            ${filteredResults.map((item, idx) => this.renderResultItem(item, idx))}
            ${filteredResults.length === 0 ? html`
              <div style="padding: 40px; text-align: center; color: #888;">该筛选条件下无记录</div>
            ` : ''}
          </div>
        </div>
      ` : ''}
    `
  }
}

customElements.define('batch-import', BatchImport)
