import { LitElement, html, css } from 'lit';
import { api, getUser } from '../api.js';

const ERROR_TYPE_MAP = {
  missing_evidence: { label: '缺证据', color: '#faad14' },
  unauthorized: { label: '越权', color: '#ff4d4f' },
  version_conflict: { label: '旧版本', color: '#1890ff' },
  status_conflict: { label: '状态冲突', color: '#722ed1' },
  conflict: { label: '冲突', color: '#fa8c16' },
  missing_field: { label: '字段缺失', color: '#faad14' },
  not_found: { label: '不存在', color: '#ff4d4f' },
  retry_success: { label: '重试成功', color: '#52c41a' },
  unknown: { label: '未知', color: '#999' }
};

class ImportPage extends LitElement {
  static styles = css`
    .page { display: flex; gap: 24px; height: calc(100vh - 104px); }
    .import-panel {
      width: 480px;
      background: #fff;
      border-radius: 6px;
      padding: 20px;
      flex-shrink: 0;
    }
    .records-panel {
      flex: 1;
      background: #fff;
      border-radius: 6px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .section-title {
      font-size: 15px;
      font-weight: 500;
      margin-bottom: 16px;
      padding-bottom: 8px;
      border-bottom: 1px solid #f0f0f0;
    }
    .upload-area {
      border: 2px dashed #d9d9d9;
      border-radius: 8px;
      padding: 40px 20px;
      text-align: center;
      margin-bottom: 20px;
      transition: border-color 0.2s;
      cursor: pointer;
    }
    .upload-area:hover, .upload-area.dragover {
      border-color: #1890ff;
      background: #e6f7ff;
    }
    .upload-icon { font-size: 36px; margin-bottom: 8px; }
    .upload-text { color: #666; font-size: 13px; }
    .upload-hint { color: #999; font-size: 12px; margin-top: 6px; }
    .btn {
      height: 32px;
      padding: 0 16px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
    }
    .btn-primary { background: #1890ff; color: #fff; border-color: #1890ff; }
    .btn-success { background: #52c41a; color: #fff; border-color: #52c41a; }
    .btn-sm { height: 26px; padding: 0 10px; font-size: 12px; }
    .data-preview {
      border: 1px solid #f0f0f0;
      border-radius: 4px;
      margin-bottom: 16px;
      max-height: 240px;
      overflow: auto;
    }
    .data-preview table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .data-preview th, .data-preview td {
      padding: 6px 8px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
    }
    .data-preview th { background: #fafafa; position: sticky; top: 0; }
    .data-preview input { width: 100%; padding: 4px 6px; border: 1px solid #d9d9d9; border-radius: 3px; font-size: 12px; box-sizing: border-box; }
    .data-preview select { padding: 4px 6px; border: 1px solid #d9d9d9; border-radius: 3px; font-size: 12px; }
    .action-area { display: flex; gap: 8px; justify-content: flex-end; }
    .hint-box {
      background: #e6f7ff;
      border: 1px solid #91d5ff;
      color: #0050b3;
      padding: 10px 12px;
      border-radius: 4px;
      font-size: 12px;
      margin-bottom: 16px;
      line-height: 1.6;
    }
    .result-box {
      padding: 12px;
      border-radius: 4px;
      margin-bottom: 16px;
      font-size: 13px;
    }
    .result-success { background: #f6ffed; border: 1px solid #b7eb8f; color: #389e0d; }
    .result-fail { background: #fff2f0; border: 1px solid #ffccc7; color: #cf1322; }
    .result-stats { display: flex; gap: 16px; margin-top: 6px; }
    .result-stats span { font-weight: 500; }

    .table-wrap { flex: 1; overflow: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 10px 8px; text-align: left; border-bottom: 1px solid #f0f0f0; }
    th { background: #fafafa; font-weight: 500; color: #666; position: sticky; top: 0; }
    tr:hover { background: #f5f5f5; cursor: pointer; }
    tr.selected { background: #e6f7ff; }
    .pagination { display: flex; justify-content: flex-end; gap: 8px; padding-top: 12px; border-top: 1px solid #f0f0f0; }
    .pagination button { min-width: 28px; height: 28px; padding: 0 8px; border: 1px solid #d9d9d9; background: #fff; border-radius: 4px; cursor: pointer; font-size: 12px; }
    .pagination button:disabled { color: #d9d9d9; cursor: not-allowed; }
    .pagination button.active { background: #1890ff; color: #fff; border-color: #1890ff; }
    .pagination .info { color: #999; font-size: 12px; line-height: 28px; }
    .empty { text-align: center; color: #999; padding: 40px 0; }

    .errors-panel {
      margin-top: 16px;
      border: 1px solid #f0f0f0;
      border-radius: 4px;
      padding: 12px;
      max-height: 300px;
      overflow-y: auto;
    }
    .error-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 0;
      border-bottom: 1px solid #f5f5f5;
      font-size: 12px;
    }
    .error-item:last-child { border-bottom: none; }
    .error-type-tag {
      padding: 2px 6px;
      border-radius: 3px;
      font-size: 11px;
      color: #fff;
    }
    .error-info { flex: 1; margin-left: 10px; }
    .error-no { color: #666; font-weight: 500; }
    .error-msg { color: #999; margin-top: 2px; }
    .retry-btn {
      color: #1890ff;
      cursor: pointer;
      font-size: 12px;
    }
    .retry-btn:hover { text-decoration: underline; }
    .retry-btn:disabled { color: #d9d9d9; cursor: not-allowed; }

    @media (max-width: 900px) {
      .page { flex-direction: column; }
      .import-panel { width: 100%; }
    }
  `;

  static properties = {
    importData: { type: Array },
    records: { type: Array },
    totalRecords: { type: Number },
    page: { type: Number },
    pageSize: { type: Number },
    selectedRecordId: { type: String },
    errors: { type: Array },
    result: { type: Object },
    user: { type: Object },
    dragOver: { type: Boolean }
  };

  constructor() {
    super();
    this.importData = [];
    this.records = [];
    this.totalRecords = 0;
    this.page = 1;
    this.pageSize = 10;
    this.selectedRecordId = null;
    this.errors = [];
    this.result = null;
    this.user = getUser();
    this.dragOver = false;
  }

  firstUpdated() {
    this.loadRecords();
  }

  async loadRecords() {
    try {
      const result = await api.getImportRecords({
        page: this.page,
        pageSize: this.pageSize
      });
      this.records = result.list;
      this.totalRecords = result.total;
    } catch (e) {
      console.error(e);
    }
  }

  async loadErrors(recordId) {
    try {
      this.errors = await api.getImportErrors(recordId);
    } catch (e) {
      console.error(e);
    }
  }

  handleSelectRecord(record) {
    this.selectedRecordId = record.id;
    this.loadErrors(record.id);
  }

  handleFileInput(e) {
    const file = e.target.files[0];
    if (file) {
      this.parseFile(file);
    }
  }

  handleDrop(e) {
    e.preventDefault();
    this.dragOver = false;
    const file = e.dataTransfer.files[0];
    if (file) {
      this.parseFile(file);
    }
  }

  parseFile(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (lines.length < 2) {
        alert('文件格式不正确，至少需要表头和一行数据');
        return;
      }

      const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
      const data = [];

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',');
        const row = {};
        headers.forEach((h, idx) => {
          row[h] = values[idx]?.trim() || '';
        });
        data.push(row);
      }

      this.importData = data;
      this.result = null;
    };
    reader.readAsText(file);
  }

  addRow() {
    this.importData = [...this.importData, {
      settlement_no: '',
      carrier: '',
      vehicle_no: '',
      driver: '',
      total_amount: '',
      evidence: '',
      action: 'new'
    }];
  }

  removeRow(index) {
    this.importData = this.importData.filter((_, i) => i !== index);
  }

  updateRow(index, field, value) {
    const newData = [...this.importData];
    newData[index] = { ...newData[index], [field]: value };
    this.importData = newData;
  }

  async handleImport() {
    if (this.importData.length === 0) {
      alert('请先添加或上传数据');
      return;
    }

    const hasEmpty = this.importData.some(r => !r.settlement_no || !r.carrier || !r.vehicle_no || !r.driver || !r.total_amount);
    if (hasEmpty) {
      if (!confirm('部分行缺少必填字段，将导入失败。是否继续？')) return;
    }

    try {
      const result = await api.importSettlements(this.importData, 'manual_import.csv');
      this.result = result;
      this.loadRecords();
    } catch (e) {
      alert(e.message);
    }
  }

  async handleRetry(errorId) {
    try {
      await api.retryImportError(errorId);
      this.loadErrors(this.selectedRecordId);
      this.loadRecords();
    } catch (e) {
      alert(e.message);
    }
  }

  changePage(p) {
    this.page = p;
    this.loadRecords();
  }

  getErrorStyle(type) {
    return ERROR_TYPE_MAP[type] || ERROR_TYPE_MAP.unknown;
  }

  render() {
    const totalPages = Math.ceil(this.totalRecords / this.pageSize);

    return html`
      <div class="page">
        <div class="import-panel">
          <div class="section-title">批量导入运费结算单</div>

          <div class="hint-box">
            <strong>导入说明：</strong><br>
            • 支持 CSV 格式文件，表头包含：settlement_no, carrier, vehicle_no, driver, total_amount, evidence, action<br>
            • action 可选：new（新增）、override（覆盖），不填默认新增<br>
            • 导入时区分新增、覆盖和冲突，失败项会记录原因<br>
            • 失败后支持单条重试，重试记录保留
          </div>

          <div
            class="upload-area ${this.dragOver ? 'dragover' : ''}"
            @dragover=${e => { e.preventDefault(); this.dragOver = true; }}
            @dragleave=${() => this.dragOver = false}
            @drop=${this.handleDrop}
            @click=${() => this.shadowRoot.getElementById('fileInput').click()}
          >
            <div class="upload-icon">📥</div>
            <div class="upload-text">点击或拖拽 CSV 文件到这里</div>
            <div class="upload-hint">支持 settlement_no, carrier, vehicle_no, driver, total_amount 等字段</div>
            <input type="file" id="fileInput" accept=".csv" style="display:none" @change=${this.handleFileInput}>
          </div>

          <div style="display:flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <span style="font-size:13px; color:#666;">待导入数据 (${this.importData.length} 条)</span>
            <button class="btn btn-sm" @click=${this.addRow}>+ 添加行</button>
          </div>

          <div class="data-preview">
            <table>
              <thead>
                <tr>
                  <th>结算单号</th>
                  <th>承运商</th>
                  <th>金额</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                ${this.importData.map((row, idx) => html`
                  <tr>
                    <td><input type="text" .value=${row.settlement_no || ''} @input=${e => this.updateRow(idx, 'settlement_no', e.target.value)} placeholder="单号"></td>
                    <td><input type="text" .value=${row.carrier || ''} @input=${e => this.updateRow(idx, 'carrier', e.target.value)} placeholder="承运商"></td>
                    <td><input type="number" .value=${row.total_amount || ''} @input=${e => this.updateRow(idx, 'total_amount', e.target.value)} placeholder="金额"></td>
                    <td>
                      <select .value=${row.action || 'new'} @change=${e => this.updateRow(idx, 'action', e.target.value)}>
                        <option value="new">新增</option>
                        <option value="override">覆盖</option>
                      </select>
                    </td>
                  </tr>
                `)}
                ${this.importData.length === 0 ? html`
                  <tr><td colspan="4" style="text-align:center;color:#999;padding:20px;">暂无数据，请上传文件或手动添加</td></tr>
                ` : ''}
              </tbody>
            </table>
          </div>

          ${this.result ? html`
            <div class="result-box ${this.result.failCount > 0 ? 'result-fail' : 'result-success'}">
              <div>导入完成 - ${this.result.batchNo}</div>
              <div class="result-stats">
                <span>总计：${this.result.total}</span>
                <span style="color:#52c41a;">成功：${this.result.successCount}</span>
                <span style="color:#ff4d4f;">失败：${this.result.failCount}</span>
              </div>
            </div>
          ` : ''}

          <div class="action-area">
            <button class="btn" @click=${() => { this.importData = []; this.result = null; }}>清空</button>
            <button class="btn btn-primary" @click=${this.handleImport}>开始导入</button>
          </div>
        </div>

        <div class="records-panel">
          <div class="section-title">导入记录</div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>批次号</th>
                  <th>文件名</th>
                  <th>总数</th>
                  <th>成功</th>
                  <th>失败</th>
                  <th>状态</th>
                  <th>导入人</th>
                  <th>时间</th>
                </tr>
              </thead>
              <tbody>
                ${this.records.map(r => html`
                  <tr class="${this.selectedRecordId == r.id ? 'selected' : ''}" @click=${() => this.handleSelectRecord(r)}>
                    <td>${r.batch_no}</td>
                    <td>${r.filename}</td>
                    <td>${r.total_count}</td>
                    <td style="color:#52c41a;">${r.success_count}</td>
                    <td style="color:#ff4d4f;">${r.fail_count}</td>
                    <td>${r.status === 'completed' ? '已完成' : r.status}</td>
                    <td>${r.importer_name}</td>
                    <td>${r.created_at}</td>
                  </tr>
                `)}
                ${this.records.length === 0 ? html`
                  <tr><td colspan="8"><div class="empty">暂无导入记录</div></td></tr>
                ` : ''}
              </tbody>
            </table>
          </div>
          <div class="pagination">
            <span class="info">共 ${this.totalRecords} 条</span>
            <button ?disabled=${this.page <= 1} @click=${() => this.changePage(this.page - 1)}>上一页</button>
            ${Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
              let p;
              if (totalPages <= 5) p = i + 1;
              else if (this.page <= 3) p = i + 1;
              else if (this.page >= totalPages - 2) p = totalPages - 4 + i;
              else p = this.page - 2 + i;
              return html`<button class="${p === this.page ? 'active' : ''}" @click=${() => this.changePage(p)}>${p}</button>`;
            })}
            <button ?disabled=${this.page >= totalPages} @click=${() => this.changePage(this.page + 1)}>下一页</button>
          </div>

          ${this.errors.length > 0 ? html`
            <div class="errors-panel">
              <div style="font-size:14px; font-weight:500; margin-bottom:10px;">错误详情 (${this.errors.length} 条)</div>
              ${this.errors.map(err => html`
                <div class="error-item">
                  <span class="error-type-tag" style="background:${this.getErrorStyle(err.error_type).color};">
                    ${this.getErrorStyle(err.error_type).label}
                  </span>
                  <div class="error-info">
                    <div class="error-no">第 ${err.row_no} 行 ${err.settlement_no || ''}</div>
                    <div class="error-msg">${err.error_message}</div>
                  </div>
                  ${err.is_retried ? html`
                    <span style="color:#52c41a; font-size:12px;">已重试</span>
                  ` : html`
                    <span class="retry-btn" @click=${() => this.handleRetry(err.id)}>重试</span>
                  `}
                </div>
              `)}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }
}

customElements.define('import-page', ImportPage);
