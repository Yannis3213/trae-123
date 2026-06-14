import { LitElement, html, css } from 'lit';
import { api, formatDateTime, TRANSFER_TYPES, PRIORITY_MAP } from '../api.js';

export class BatchImport extends LitElement {
  static styles = css`
    :host { display: block; }
    .import-container {
      padding: 16px;
    }
    .section-title {
      font-size: 14px;
      font-weight: 600;
      color: #262626;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .import-card {
      background: #fafafa;
      border: 2px dashed #d9d9d9;
      border-radius: 8px;
      padding: 40px;
      text-align: center;
      cursor: pointer;
      transition: all 0.3s;
      margin-bottom: 20px;
    }
    .import-card:hover {
      border-color: #1890ff;
      background: #e6f7ff;
    }
    .import-card.dragover {
      border-color: #1890ff;
      background: #e6f7ff;
    }
    .import-icon {
      font-size: 48px;
      color: #8c8c8c;
      margin-bottom: 12px;
    }
    .import-hint {
      color: #8c8c8c;
      font-size: 13px;
      margin-top: 8px;
    }
    .btn {
      padding: 8px 20px;
      border-radius: 4px;
      font-size: 14px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.2s;
    }
    .btn-primary {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }
    .btn-primary:hover { background: #40a9ff; }
    .btn-primary:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .btn-default {
      background: #fff;
      color: #595959;
      border-color: #d9d9d9;
    }
    .btn-default:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .file-info {
      background: #f6ffed;
      border: 1px solid #b7eb8f;
      border-radius: 8px;
      padding: 16px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .file-name {
      font-weight: 500;
      color: #262626;
    }
    .file-size {
      color: #8c8c8c;
      font-size: 12px;
      margin-left: 8px;
    }
    .ledger-section {
      background: #fff;
      border: 1px solid #e8e8e8;
      border-radius: 8px;
      padding: 20px;
      margin-bottom: 20px;
    }
    .ledger-form {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
      margin-bottom: 16px;
    }
    @media (max-width: 768px) {
      .ledger-form {
        grid-template-columns: 1fr;
      }
    }
    .form-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .form-label {
      font-size: 13px;
      color: #595959;
    }
    .form-label.required::after {
      content: ' *';
      color: #f5222d;
    }
    .form-input,
    .form-select,
    .form-textarea {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 14px;
      font-family: inherit;
    }
    .form-input:focus,
    .form-select:focus,
    .form-textarea:focus {
      border-color: #1890ff;
      outline: none;
    }
    .preview-section {
      background: #fff;
      border: 1px solid #e8e8e8;
      border-radius: 8px;
      padding: 20px;
      margin-bottom: 20px;
    }
    .preview-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    .preview-table th,
    .preview-table td {
      padding: 8px 12px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
    }
    .preview-table th {
      background: #fafafa;
      font-weight: 500;
      color: #262626;
    }
    .preview-table tr:hover {
      background: #fafafa;
    }
    .row-error {
      background: #fff1f0 !important;
    }
    .error-text {
      color: #f5222d;
      font-size: 12px;
    }
    .action-bar {
      display: flex;
      gap: 12px;
      justify-content: flex-end;
    }
    .alert-box {
      padding: 12px 16px;
      border-radius: 4px;
      margin-bottom: 16px;
      font-size: 13px;
    }
    .alert-warning {
      background: #fffbe6;
      border: 1px solid #ffe58f;
      color: #d46b08;
    }
    .alert-error {
      background: #fff1f0;
      border: 1px solid #ffa39e;
      color: #cf1322;
    }
    .alert-success {
      background: #f6ffed;
      border: 1px solid #b7eb8f;
      color: #389e0d;
    }
    .loading {
      text-align: center;
      padding: 20px;
      color: #8c8c8c;
    }
    .ledger-diff {
      font-size: 12px;
      margin-top: 8px;
      padding: 8px;
      background: #fff7e6;
      border-radius: 4px;
    }
    .ledger-diff .diff-item {
      display: flex;
      justify-content: space-between;
      padding: 4px 0;
      border-bottom: 1px dashed #ffe7ba;
    }
    .ledger-diff .diff-item:last-child {
      border-bottom: none;
    }
    .diff-label {
      color: #8c8c8c;
    }
    .diff-value {
      color: #d46b08;
      font-weight: 500;
    }
  `;

  static properties = {
    currentUser: { type: Object },
    selectedFile: { type: Object },
    previewData: { type: Array },
    ledgerCheckResult: { type: Object },
    formData: { type: Object },
    importing: { type: Boolean },
    checkingLedger: { type: Boolean },
    errorMessage: { type: String },
    isDragging: { type: Boolean },
  };

  constructor() {
    super();
    this.selectedFile = null;
    this.previewData = [];
    this.ledgerCheckResult = null;
    this.formData = {
      batchNo: '',
      source: 'offline_ledger',
      ledgerBatchNo: '',
      remark: '',
    };
    this.importing = false;
    this.checkingLedger = false;
    this.errorMessage = '';
    this.isDragging = false;
  }

  handleDragOver(e) {
    e.preventDefault();
    this.isDragging = true;
  }

  handleDragLeave() {
    this.isDragging = false;
  }

  handleDrop(e) {
    e.preventDefault();
    this.isDragging = false;
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      this.handleFileSelect(files[0]);
    }
  }

  handleFileInput(e) {
    const file = e.target.files?.[0];
    if (file) {
      this.handleFileSelect(file);
    }
  }

  async handleFileSelect(file) {
    this.selectedFile = file;
    this.errorMessage = '';
    this.ledgerCheckResult = null;
    this.previewData = [];

    try {
      const text = await file.text();
      const lines = text.split('\n').filter((l) => l.trim());
      
      if (lines.length < 2) {
        this.errorMessage = '文件内容为空或格式不正确';
        return;
      }

      const headers = lines[0].split(',').map((h) => h.trim());
      const data = [];

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map((v) => v.trim());
        const row = {};
        headers.forEach((h, idx) => {
          row[h] = values[idx] || '';
        });
        row._rowNum = i;
        row._error = this.validateRow(row);
        data.push(row);
      }

      this.previewData = data;

      if (this.formData.ledgerBatchNo) {
        await this.checkLedger();
      }
    } catch (error) {
      this.errorMessage = '文件解析失败：' + error.message;
    }
  }

  validateRow(row) {
    const errors = [];
    if (!row.employeeId) errors.push('缺少员工ID');
    if (!row.employeeName) errors.push('缺少员工姓名');
    if (!row.transferType) errors.push('缺少异动类型');
    if (!row.department) errors.push('缺少部门');
    if (!row.effectiveDate) errors.push('缺少生效日期');
    if (!row.responsiblePerson) errors.push('缺少责任人');
    return errors.join('、');
  }

  handleInput(e) {
    const { name, value } = e.target;
    this.formData = {
      ...this.formData,
      [name]: value,
    };
    this.errorMessage = '';
  }

  async checkLedger() {
    if (!this.formData.ledgerBatchNo) {
      this.errorMessage = '请先填写台账批次号';
      return;
    }

    this.checkingLedger = true;
    this.errorMessage = '';

    try {
      const employeeIds = this.previewData.map((r) => r.employeeId).filter(Boolean);
      const result = await api.checkLedger({
        ledgerBatchNo: this.formData.ledgerBatchNo,
        source: this.formData.source,
        employeeIds,
      });
      this.ledgerCheckResult = result;

      if (result.hasConflict) {
        this.errorMessage = '检测到台账冲突，请确认后再导入';
      }
    } catch (error) {
      this.errorMessage = error.message || '台账校验失败';
    } finally {
      this.checkingLedger = false;
    }
  }

  async handleImport() {
    if (!this.selectedFile) {
      this.errorMessage = '请先选择文件';
      return;
    }

    const invalidRows = this.previewData.filter((r) => r._error);
    if (invalidRows.length > 0) {
      this.errorMessage = `存在 ${invalidRows.length} 条数据校验不通过，请修正后再导入`;
      return;
    }

    if (this.formData.ledgerBatchNo && !this.ledgerCheckResult) {
      this.errorMessage = '请先进行台账校验';
      return;
    }

    this.importing = true;
    this.errorMessage = '';

    try {
      const items = this.previewData.map((r) => ({
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        department: r.department,
        transferType: r.transferType,
        oldPosition: r.oldPosition || '',
        newPosition: r.newPosition || '',
        oldSalary: r.oldSalary ? Number(r.oldSalary) : 0,
        newSalary: r.newSalary ? Number(r.newSalary) : 0,
        effectiveDate: r.effectiveDate,
        deadline: r.deadline || '',
        responsiblePerson: r.responsiblePerson,
        priority: r.priority || 'medium',
        remark: r.remark || '',
        sourceBatchNo: r.sourceBatchNo || '',
      }));

      const result = await api.batchImport({
        batchNo: this.formData.batchNo || `BATCH_${Date.now()}`,
        source: this.formData.source,
        ledgerBatchNo: this.formData.ledgerBatchNo,
        remark: this.formData.remark,
        items,
      });

      alert(`导入完成！成功：${result.successCount} 条，失败：${result.failedCount} 条`);
      
      this.dispatchEvent(new CustomEvent('import-success', {
        detail: result,
      }));

      if (result.failedCount > 0) {
        this.dispatchEvent(new CustomEvent('view-results', {
          detail: { batchId: result.batchId },
        }));
      }

      this.resetForm();
    } catch (error) {
      this.errorMessage = error.message || '导入失败，请重试';
    } finally {
      this.importing = false;
    }
  }

  resetForm() {
    this.selectedFile = null;
    this.previewData = [];
    this.ledgerCheckResult = null;
    this.formData = {
      batchNo: '',
      source: 'offline_ledger',
      ledgerBatchNo: '',
      remark: '',
    };
    const fileInput = this.shadowRoot?.querySelector('input[type="file"]');
    if (fileInput) fileInput.value = '';
  }

  generateSampleData() {
    const sample = [
      ['employeeId', 'employeeName', 'department', 'transferType', 'oldPosition', 'newPosition', 'oldSalary', 'newSalary', 'effectiveDate', 'deadline', 'responsiblePerson', 'priority', 'remark', 'sourceBatchNo'],
      ['E001', '张三', '技术部', 'transfer', '初级工程师', '高级工程师', '15000', '20000', '2024-03-01', '2024-02-28', '李四', 'high', '晋升调薪', 'LEDGER_2024_001'],
      ['E002', '王五', '市场部', 'salary', '', '', '12000', '14000', '2024-03-01', '2024-02-28', '赵六', 'medium', '年度调薪', 'LEDGER_2024_001'],
      ['E003', '孙七', '人事部', 'transfer', 'HR专员', 'HRBP', '10000', '13000', '2024-03-01', '2024-02-28', '周八', 'low', '岗位调整', 'LEDGER_2024_001'],
    ];

    const csv = sample.map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'transfer_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  render() {
    return html`
      <div class="import-container">
        <div class="section-title">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="17,8 12,3 7,8"></polyline>
            <line x1="12" y1="3" x2="12" y2="15"></line>
          </svg>
          批量导入异动申请
        </div>

        ${this.errorMessage
          ? html`<div class="alert-box alert-error">${this.errorMessage}</div>`
          : ''}

        ${this.ledgerCheckResult?.hasConflict
          ? html`
              <div class="alert-box alert-warning">
                <strong>⚠️ 台账冲突检测：</strong>
                <div>冲突数量：${this.ledgerCheckResult.conflicts?.length || 0} 条</div>
                ${this.ledgerCheckResult.conflicts?.map(
                  (c) => html`
                    <div style="margin-top:4px;">
                      - ${c.employeeId} ${c.employeeName}: ${c.conflictType} - ${c.message}
                    </div>
                  `
                )}
              </div>
            `
          : ''}

        ${this.ledgerCheckResult?.isDuplicateBatch
          ? html`
              <div class="alert-box alert-error">
                <strong>❌ 批次号重复：</strong>该台账批次号已存在，不允许重复导入
              </div>
            `
          : ''}

        ${this.ledgerCheckResult?.differences && this.ledgerCheckResult.differences.length > 0
          ? html`
              <div class="ledger-diff">
                <div style="font-weight:500;color:#d46b08;margin-bottom:8px;">📋 台账差异对比</div>
                ${this.ledgerCheckResult.differences.map(
                  (d) => html`
                    <div class="diff-item">
                      <span class="diff-label">${d.field}</span>
                      <span class="diff-value">${d.ledgerValue} → ${d.importValue}</span>
                    </div>
                  `
                )}
              </div>
            `
          : ''}

        ${!this.selectedFile
          ? html`
              <div
                class="import-card ${this.isDragging ? 'dragover' : ''}"
                @dragover=${this.handleDragOver}
                @dragleave=${this.handleDragLeave}
                @drop=${this.handleDrop}
                @click=${() => this.shadowRoot?.querySelector('input[type="file"]')?.click()}
              >
                <input
                  type="file"
                  accept=".csv,.txt"
                  style="display:none;"
                  @change=${this.handleFileInput}
                />
                <div class="import-icon">📁</div>
                <div style="font-size:16px;color:#262626;margin-bottom:4px;">点击或拖拽文件到此处上传</div>
                <div class="import-hint">支持 CSV、TXT 格式，</div>
                <div class="import-hint">
                  <a href="javascript:void(0)" @click=${(e) => { e.stopPropagation(); this.generateSampleData(); }} style="color:#1890ff;">
                    下载示例模板
                  </a>
                </div>
              </div>
            `
          : html`
              <div class="file-info">
                <div>
                  <span class="file-name">📄 ${this.selectedFile.name}</span>
                  <span class="file-size">(${(this.selectedFile.size / 1024).toFixed(1)} KB)</span>
                </div>
                <button class="btn btn-default" @click=${this.resetForm}>重新选择</button>
              </div>
            `}

        ${this.previewData.length > 0
          ? html`
              <div class="ledger-section">
                <div class="section-title" style="margin-bottom:16px;">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14,2 14,8 20,8"></polyline>
                  </svg>
                  台账校验信息
                </div>
                <div class="ledger-form">
                  <div class="form-group">
                    <label class="form-label">导入批次号</label>
                    <input
                      type="text"
                      class="form-input"
                      name="batchNo"
                      .value=${this.formData.batchNo}
                      @input=${this.handleInput}
                      placeholder="自动生成或自定义"
                    />
                  </div>
                  <div class="form-group">
                    <label class="form-label required">数据来源</label>
                    <select
                      class="form-select"
                      name="source"
                      .value=${this.formData.source}
                      @change=${this.handleInput}
                    >
                      <option value="offline_ledger">线下台账</option>
                      <option value="online_system">线上系统</option>
                      <option value="manual_entry">手工录入</option>
                      <option value="external_interface">外部接口</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label class="form-label required">台账批次号</label>
                    <input
                      type="text"
                      class="form-input"
                      name="ledgerBatchNo"
                      .value=${this.formData.ledgerBatchNo}
                      @input=${this.handleInput}
                      placeholder="用于校验重复导入和线上线下冲突"
                    />
                  </div>
                  <div class="form-group">
                    <label class="form-label">备注</label>
                    <input
                      type="text"
                      class="form-input"
                      name="remark"
                      .value=${this.formData.remark}
                      @input=${this.handleInput}
                      placeholder="批量导入说明"
                    />
                  </div>
                </div>
                <div style="display:flex;gap:8px;justify-content:flex-end;">
                  <button
                    class="btn btn-default"
                    @click=${this.checkLedger}
                    ?disabled=${this.checkingLedger || !this.formData.ledgerBatchNo}
                  >
                    ${this.checkingLedger ? '校验中...' : '校验台账'}
                  </button>
                </div>
              </div>

              <div class="preview-section">
                <div class="section-title" style="margin-bottom:16px;">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                    <line x1="3" y1="9" x2="21" y2="9"></line>
                    <line x1="9" y1="21" x2="9" y2="9"></line>
                  </svg>
                  数据预览 (${this.previewData.length} 条)
                </div>
                <div style="overflow-x:auto;">
                  <table class="preview-table">
                    <thead>
                      <tr>
                        <th>行号</th>
                        <th>员工ID</th>
                        <th>姓名</th>
                        <th>部门</th>
                        <th>异动类型</th>
                        <th>生效日期</th>
                        <th>责任人</th>
                        <th>优先级</th>
                        <th>状态</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${this.previewData.map(
                        (row) => html`
                          <tr class="${row._error ? 'row-error' : ''}">
                            <td>${row._rowNum}</td>
                            <td>${row.employeeId}</td>
                            <td>${row.employeeName}</td>
                            <td>${row.department}</td>
                            <td>${TRANSFER_TYPES[row.transferType] || row.transferType}</td>
                            <td>${row.effectiveDate}</td>
                            <td>${row.responsiblePerson}</td>
                            <td>${PRIORITY_MAP[row.priority]?.name || row.priority}</td>
                            <td>
                              ${row._error
                                ? html`<span class="error-text">❌ ${row._error}</span>`
                                : html`<span style="color:#52c41a;">✓ 校验通过</span>`}
                            </td>
                          </tr>
                        `
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div class="action-bar">
                <button class="btn btn-default" @click=${this.resetForm}>取消</button>
                <button
                  class="btn btn-primary"
                  @click=${this.handleImport}
                  ?disabled=${this.importing}
                >
                  ${this.importing ? '导入中...' : '确认导入'}
                </button>
              </div>
            `
          : ''}
      </div>
    `;
  }
}

customElements.define('batch-import', BatchImport);
