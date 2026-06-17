import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { authStore } from '../context/auth-context';
import { importApi } from '../services/order-api';
import type { BatchImportResult } from '../types';
import { generateBatchNo } from '../utils/format';

@customElement('batch-import')
export class BatchImport extends LitElement {
  @state() private currentUser = authStore.getUser();

  @state() private source = 'batch_import';
  @state() private batchNo = '';
  @state() private selectedFile: File | null = null;
  @state() private importing = false;
  @state() private importResult: BatchImportResult | null = null;
  @state() private isDragging = false;

  private sources = [
    { value: 'batch_import', label: '系统批量导入' },
    { value: 'manual', label: '手工录入' },
    { value: 'third_party', label: '第三方对接' },
    { value: 'excel', label: 'Excel导入' },
  ];

  connectedCallback() {
    super.connectedCallback();
    this.batchNo = generateBatchNo();
  }

  static styles = css`
    :host { display: block; }
    .page-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; }
    .page-title { font-size: 20px; font-weight: 600; color: #1e293b; }
    .import-container { display: grid; grid-template-columns: 1fr 360px; gap: 20px; }
    .card { background: white; border-radius: 8px; box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05); overflow: hidden; }
    .card-header { padding: 16px 20px; border-bottom: 1px solid #f1f5f9; }
    .card-title { font-size: 15px; font-weight: 600; color: #1e293b; }
    .card-body { padding: 24px; }
    .upload-area {
      border: 2px dashed #e2e8f0;
      border-radius: 10px;
      padding: 48px 24px;
      text-align: center;
      cursor: pointer;
      transition: all 150ms ease;
      background: #f8fafc;
    }
    .upload-area:hover, .upload-area.dragging { border-color: #3b82f6; background: #eff6ff; }
    .upload-icon { font-size: 48px; margin-bottom: 16px; }
    .upload-title { font-size: 16px; font-weight: 500; color: #1e293b; margin-bottom: 8px; }
    .upload-desc { font-size: 13px; color: #64748b; margin-bottom: 16px; }
    .upload-hint { font-size: 12px; color: #94a3b8; }
    .file-info {
      display: flex; align-items: center; gap: 12px;
      padding: 16px; background: #f0fdf4;
      border: 1px solid #bbf7d0; border-radius: 8px;
      margin-bottom: 20px;
    }
    .file-icon { font-size: 32px; }
    .file-details { flex: 1; }
    .file-name { font-size: 14px; font-weight: 500; color: #065f46; margin-bottom: 2px; }
    .file-size { font-size: 12px; color: #22c55e; }
    .remove-btn { background: none; border: none; color: #991b1b; cursor: pointer; font-size: 12px; padding: 4px 8px; }
    .remove-btn:hover { text-decoration: underline; }
    .form-group { margin-bottom: 16px; }
    .form-label { display: block; margin-bottom: 6px; font-size: 13px; font-weight: 500; color: #374151; }
    .form-input, .form-select {
      width: 100%; padding: 8px 12px;
      border: 1px solid #e2e8f0; border-radius: 6px;
      font-size: 13px; box-sizing: border-box; background: white;
    }
    .form-input:focus, .form-select:focus { outline: none; border-color: #3b82f6; }
    .form-input:read-only { background: #f8fafc; color: #64748b; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 10px 20px; border-radius: 6px;
      font-size: 14px; font-weight: 500; cursor: pointer;
      border: 1px solid transparent; transition: all 150ms ease;
      width: 100%;
    }
    .btn-primary { background: #1e3a8a; color: white; }
    .btn-primary:hover { background: #1e40af; }
    .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-secondary { background: white; color: #1e293b; border-color: #e2e8f0; }
    .btn-secondary:hover { background: #f1f5f9; }
    .result-card {
      padding: 20px; background: linear-gradient(135deg, #eff6ff, #dbeafe);
      border-radius: 8px; margin-bottom: 20px;
    }
    .result-title { font-size: 14px; font-weight: 600; color: #1e40af; margin-bottom: 12px; }
    .result-stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
    .stat-item { background: white; padding: 12px; border-radius: 6px; text-align: center; }
    .stat-number { font-size: 20px; font-weight: 600; color: #1e3a8a; }
    .stat-number.success { color: #10b981; }
    .stat-number.duplicate { color: #f59e0b; }
    .stat-number.diff { color: #8b5cf6; }
    .stat-label { font-size: 12px; color: #64748b; margin-top: 4px; }
    .failures-list { margin-top: 16px; max-height: 200px; overflow-y: auto; }
    .failure-item {
      padding: 10px 12px; background: #fef2f2;
      border-left: 3px solid #ef4444;
      margin-bottom: 6px; border-radius: 0 4px 4px 0;
    }
    .failure-order { font-size: 12px; font-weight: 500; color: #991b1b; }
    .failure-reason { font-size: 12px; color: #7f1d1d; margin-top: 2px; }
    .sidebar-section { padding: 20px; border-bottom: 1px solid #f1f5f9; }
    .sidebar-section:last-child { border-bottom: none; }
    .sidebar-title {
      font-size: 14px; font-weight: 600; color: #1e293b;
      margin-bottom: 12px; display: flex; align-items: center; gap: 8px;
    }
    .sidebar-title::before {
      content: ''; width: 3px; height: 14px;
      background: #1e3a8a; border-radius: 2px;
    }
    .info-list { display: flex; flex-direction: column; gap: 10px; }
    .info-item { display: flex; justify-content: space-between; font-size: 13px; }
    .info-label { color: #64748b; }
    .info-value { color: #1e293b; font-weight: 500; }
    .template-download {
      display: flex; align-items: center; gap: 10px;
      padding: 12px; background: #f0fdf4;
      border: 1px solid #bbf7d0; border-radius: 6px;
      cursor: pointer; transition: all 150ms ease;
    }
    .template-download:hover { background: #dcfce7; }
    .template-icon { font-size: 24px; }
    .template-info { flex: 1; }
    .template-name { font-size: 13px; font-weight: 500; color: #065f46; }
    .template-desc { font-size: 12px; color: #22c55e; }
    .refresh-btn {
      font-size: 12px; color: #3b82f6;
      cursor: pointer; background: none; border: none; padding: 0;
    }
    .refresh-btn:hover { text-decoration: underline; }
    .guide-list { padding-left: 16px; font-size: 12px; color: #64748b; line-height: 1.8; }
    .guide-list li { margin-bottom: 4px; }
  `;

  private handleDragOver(e: DragEvent) {
    e.preventDefault();
    this.isDragging = true;
  }

  private handleDragLeave() {
    this.isDragging = false;
  }

  private handleDrop(e: DragEvent) {
    e.preventDefault();
    this.isDragging = false;
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      this.selectedFile = files[0];
    }
  }

  private handleFileSelect(e: Event) {
    const input = e.target as HTMLInputElement;
    const files = input.files;
    if (files && files.length > 0) {
      this.selectedFile = files[0];
    }
  }

  private removeFile() {
    this.selectedFile = null;
  }

  private refreshBatchNo() {
    this.batchNo = generateBatchNo();
  }

  private async handleImport() {
    if (!this.selectedFile) {
      alert('请先选择文件');
      return;
    }
    this.importing = true;
    this.importResult = null;
    try {
      const result = await importApi.batchImport(this.selectedFile, this.source, this.batchNo);
      this.importResult = result;
    } catch (err) {
      alert('导入失败：' + (err as Error).message);
    } finally {
      this.importing = false;
    }
  }

  private formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  private downloadTemplate() {
    const content = '服务单号,车牌号,车主姓名,联系电话,车型,里程数,保养类型,套餐名称,服务日期\nBY202401010001,京A12345,张三,13800138000,大众帕萨特,15000,小保养,基础保养套餐,2024-01-15\n';
    const blob = new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '保养服务单导入模板.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  render() {
    return html`
      <div class="page-header">
        <h1 class="page-title">批量导入保养服务单</h1>
      </div>

      <div class="import-container">
        <div class="card">
          <div class="card-header">
            <div class="card-title">导入设置</div>
          </div>
          <div class="card-body">
            ${this.importResult
              ? html`
                  <div class="result-card">
                    <div class="result-title">🎉 导入完成 - 批次号：${this.importResult.batch_no}</div>
                    <div class="result-stats">
                      <div class="stat-item">
                        <div class="stat-number">${this.importResult.total}</div>
                        <div class="stat-label">总条数</div>
                      </div>
                      <div class="stat-item">
                        <div class="stat-number success">${this.importResult.success}</div>
                        <div class="stat-label">成功导入</div>
                      </div>
                      <div class="stat-item">
                        <div class="stat-number duplicate">${this.importResult.duplicate}</div>
                        <div class="stat-label">重复拦截</div>
                      </div>
                      <div class="stat-item">
                        <div class="stat-number diff">${this.importResult.diff}</div>
                        <div class="stat-label">差异记录</div>
                      </div>
                    </div>
                    ${this.importResult.failures.length > 0
                      ? html`
                          <div class="failures-list">
                            <div style="font-size: 13px; font-weight: 500; color: #991b1b; margin-bottom: 8px;">
                              失败记录 (${this.importResult.failures.length})
                            </div>
                            ${this.importResult.failures.map(
                              (f) => html`
                                <div class="failure-item">
                                  <div class="failure-order">${f.order_no || '未知单号'}</div>
                                  <div class="failure-reason">${f.reason}</div>
                                </div>
                              `
                            )}
                          </div>
                        `
                      : ''}
                  </div>
                  <button class="btn btn-secondary" @click=${() => {
                    this.importResult = null;
                    this.selectedFile = null;
                    this.batchNo = generateBatchNo();
                  }}>
                    继续导入
                  </button>
                `
              : html`
                  ${this.selectedFile
                    ? html`
                        <div class="file-info">
                          <span class="file-icon">📄</span>
                          <div class="file-details">
                            <div class="file-name">${this.selectedFile.name}</div>
                            <div class="file-size">${this.formatFileSize(this.selectedFile.size)}</div>
                          </div>
                          <button class="remove-btn" @click=${this.removeFile}>移除</button>
                        </div>
                      `
                    : html`
                        <div
                          class="upload-area ${this.isDragging ? 'dragging' : ''}"
                          @dragover=${this.handleDragOver}
                          @dragleave=${this.handleDragLeave}
                          @drop=${this.handleDrop}
                          @click=${() => this.renderRoot.querySelector('#file-input')?.click()}
                        >
                          <input
                            type="file"
                            id="file-input"
                            style="display: none;"
                            accept=".csv,.xlsx,.xls"
                            @change=${this.handleFileSelect}
                          />
                          <div class="upload-icon">📥</div>
                          <div class="upload-title">拖拽文件到此处或点击上传</div>
                          <div class="upload-desc">支持 Excel (.xlsx, .xls) 和 CSV 格式</div>
                          <div class="upload-hint">单次最多导入 500 条记录</div>
                        </div>
                      `}

                  <div style="margin-top: 24px;">
                    <div class="form-group">
                      <label class="form-label">
                        批次编号
                        <button class="refresh-btn" style="margin-left: 8px;" @click=${this.refreshBatchNo}>
                          🔄 重新生成
                        </button>
                      </label>
                      <input
                        type="text"
                        class="form-input"
                        .value=${this.batchNo}
                        @input=${(e: Event) => (this.batchNo = (e.target as HTMLInputElement).value)}
                        readonly
                      />
                    </div>

                    <div class="form-group">
                      <label class="form-label">数据来源</label>
                      <select
                        class="form-select"
                        .value=${this.source}
                        @change=${(e: Event) => (this.source = (e.target as HTMLSelectElement).value)}
                      >
                        ${this.sources.map(
                          (s) => html`<option value=${s.value}>${s.label}</option>`
                        )}
                      </select>
                    </div>

                    <button
                      class="btn btn-primary"
                      ?disabled=${!this.selectedFile || this.importing}
                      @click=${this.handleImport}
                    >
                      ${this.importing ? '导入中...' : '开始导入'}
                    </button>
                  </div>
                `}
          </div>
        </div>

        <div class="card">
          <div class="sidebar-section">
            <div class="sidebar-title">导入模板</div>
            <div class="template-download" @click=${this.downloadTemplate}>
              <span class="template-icon">📊</span>
              <div class="template-info">
                <div class="template-name">保养服务单导入模板</div>
                <div class="template-desc">点击下载标准模板</div>
              </div>
            </div>
          </div>

          <div class="sidebar-section">
            <div class="sidebar-title">导入说明</div>
            <ul class="guide-list">
              <li>请使用标准模板填写数据</li>
              <li>服务单号为唯一标识</li>
              <li>重复单号会被自动拦截</li>
              <li>已有数据导入会生成差异记录</li>
              <li>导入记录会保存在线下台账</li>
            </ul>
          </div>

          <div class="sidebar-section">
            <div class="sidebar-title">字段说明</div>
            <div class="info-list">
              <div class="info-item">
                <span class="info-label">服务单号</span>
                <span class="info-value">必填，唯一</span>
              </div>
              <div class="info-item">
                <span class="info-label">车牌号</span>
                <span class="info-value">必填</span>
              </div>
              <div class="info-item">
                <span class="info-label">车主姓名</span>
                <span class="info-value">必填</span>
              </div>
              <div class="info-item">
                <span class="info-label">联系电话</span>
                <span class="info-value">必填</span>
              </div>
              <div class="info-item">
                <span class="info-label">车型</span>
                <span class="info-value">选填</span>
              </div>
              <div class="info-item">
                <span class="info-label">保养类型</span>
                <span class="info-value">选填</span>
              </div>
              <div class="info-item">
                <span class="info-label">套餐名称</span>
                <span class="info-value">选填</span>
              </div>
              <div class="info-item">
                <span class="info-label">服务日期</span>
                <span class="info-value">必填</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}
