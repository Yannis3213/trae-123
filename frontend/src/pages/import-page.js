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

const ROLE_NAMES = {
  dispatch_supervisor: '调度主管',
  operations_manager: '运营经理',
  customer_service: '客服专员',
  admin: '管理员'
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
    .data-preview tr.row-success { background: #f6ffed; }
    .data-preview tr.row-error { background: #fff2f0; }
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
    .retry-idempotent-btn { color: #d46b08; font-weight: 500; }
    .retry-idempotent-btn:hover { background: #fff7e6; }
    .error-main { display: flex; align-items: center; width: 100%; }
    .error-editing { background: #f0f7ff; border-radius: 4px; padding: 8px; margin: 4px 0; }
    .retry-edit-form { margin-top: 10px; padding: 10px; background: #fff; border: 1px solid #d9d9d9; border-radius: 4px; }
    .retry-idempotent-form { border-color: #faad14; background: #fffbe6; }
    .idempotent-header { display: flex; align-items: flex-start; gap: 10px; padding: 8px 10px; margin-bottom: 10px; background: #fff7e6; border: 1px dashed #faad14; border-radius: 4px; }
    .idempotent-icon { font-size: 20px; }
    .idempotent-title { font-size: 13px; font-weight: 600; color: #d46b08; margin-bottom: 2px; }
    .idempotent-desc { font-size: 12px; color: #8c6d00; }
    .btn-warning { background: #faad14; border-color: #faad14; color: #fff; }
    .btn-warning:hover { background: #d48806; }
    .retry-history-noop { background: #fffbe6; }
    .form-row { display: flex; align-items: center; margin-bottom: 8px; }
    .form-row label { width: 110px; font-size: 12px; color: #666; flex-shrink: 0; }
    .form-row input, .form-row select {
      flex: 1; padding: 5px 8px; border: 1px solid #d9d9d9; border-radius: 3px; font-size: 12px;
    }
    .form-actions { display: flex; justify-content: flex-end; gap: 6px; margin-top: 8px; }
    .retry-history { margin-top: 10px; padding: 8px 10px; background: #fafafa; border-left: 3px solid #1890ff; border-radius: 0 4px 4px 0; }
    .retry-history-title { font-size: 12px; font-weight: 500; color: #1890ff; margin-bottom: 6px; }
    .retry-history-item { padding: 6px 0; border-bottom: 1px dashed #f0f0f0; }
    .retry-history-item:last-child { border-bottom: none; }
    .retry-result-tag { display: inline-block; padding: 1px 6px; border-radius: 3px; font-size: 11px; color: #fff; }
    .retry-info { font-size: 12px; color: #333; margin: 4px 0 2px; }
    .retry-meta { font-size: 11px; color: #999; }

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
    dragOver: { type: Boolean },
    editingErrorId: { type: Number },
    editingForm: { type: Object },
    editingMode: { type: String }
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
    this.editingErrorId = null;
    this.editingForm = {};
    this.editingMode = null; // 'edit' | 'idempotent'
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
      version: '',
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

  async handleRetry(errorId, isIdempotent = false) {
    const err = this.errors.find(e => e.id === errorId);
    if (!err) return;

    let rawData = {};
    try { rawData = JSON.parse(err.raw_data || '{}'); } catch (e) {}

    this.editingErrorId = errorId;
    this.editingMode = isIdempotent ? 'idempotent' : 'edit';
    this.editingForm = {
      evidence: rawData.evidence || '',
      version: rawData.version || '',
      action: rawData.action || 'override',
      note: ''
    };
  }

  cancelRetry() {
    this.editingErrorId = null;
    this.editingForm = {};
    this.editingMode = null;
  }

  canRetryAudit() {
    if (!this.user) return false;
    return ['operations_manager', 'admin'].includes(this.user.role);
  }

  getEditingDisableReason(err) {
    if (!err) return null;
    if (this.editingMode === 'idempotent') {
      return '幂等模式：仅保留审计痕迹，不会修改结算单状态、版本号或操作日志';
    }
    if (err.is_retried) return '该错误已成功重试过，再次提交不会变更计数（幂等）';
    if (this.editingForm.action === 'audit' && !this.canRetryAudit()) {
      return `越权：当前账号是${ROLE_NAMES[this.user?.role] || this.user?.role}，无审核权限，请切换 action 为覆盖`;
    }
    return null;
  }

  updateEditingField(field, value) {
    this.editingForm = { ...this.editingForm, [field]: value };
  }

  async submitRetry() {
    try {
      const result = await api.retryImportError(this.editingErrorId, this.editingForm);
      if (result.noop) {
        alert(`⚡ 幂等提交成功\n\n此操作不会修改结算单状态、版本号或操作日志，\n仅在数据库中保留审计痕迹。\n\nAction: ${result.action}, 版本: v${result.version}`);
      } else if (result.idempotent) {
        alert(`重试成功（幂等，计数未重复累加）\nAction: ${result.action}, 版本: v${result.version}`);
      } else {
        alert(`重试成功！Action: ${result.action}, 版本: v${result.version}`);
      }
      this.cancelRetry();
      this.loadErrors(this.selectedRecordId);
      this.loadRecords();
    } catch (e) {
      alert(`重试失败：${e.message}\n（已记录到重试历史）`);
      this.loadErrors(this.selectedRecordId);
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
            • 支持 CSV 格式文件，表头包含：settlement_no, carrier, vehicle_no, driver, total_amount, evidence, version, action<br>
            • action 可选：new（新增）、override（覆盖）、audit（审核），不填默认新增<br>
            • 导入校验：缺证据、越权、旧版本、状态冲突，按行返回处理结果<br>
            • 保留部分成功结果，失败项记录原因，支持单条重试且重试记录不丢失<br>
            • 每次覆盖、补正、审核、同步都会记录版本号并写入操作日志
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
                  <th>车牌号</th>
                  <th>司机</th>
                  <th>金额</th>
                  <th>凭证</th>
                  <th>版本</th>
                  <th>操作</th>
                  ${this.result ? html`<th>处理结果</th>` : ''}
                </tr>
              </thead>
              <tbody>
                ${this.importData.map((row, idx) => {
                  const res = this.result?.results?.[idx];
                  return html`
                    <tr class=${res && !res.success ? 'row-error' : res && res.success ? 'row-success' : ''}>
                      <td><input type="text" .value=${row.settlement_no || ''} @input=${e => this.updateRow(idx, 'settlement_no', e.target.value)} placeholder="单号"></td>
                      <td><input type="text" .value=${row.carrier || ''} @input=${e => this.updateRow(idx, 'carrier', e.target.value)} placeholder="承运商"></td>
                      <td><input type="text" .value=${row.vehicle_no || ''} @input=${e => this.updateRow(idx, 'vehicle_no', e.target.value)} placeholder="车牌"></td>
                      <td><input type="text" .value=${row.driver || ''} @input=${e => this.updateRow(idx, 'driver', e.target.value)} placeholder="司机"></td>
                      <td><input type="number" .value=${row.total_amount || ''} @input=${e => this.updateRow(idx, 'total_amount', e.target.value)} placeholder="金额"></td>
                      <td><input type="text" .value=${row.evidence || ''} @input=${e => this.updateRow(idx, 'evidence', e.target.value)} placeholder="凭证"></td>
                      <td><input type="text" .value=${row.version || ''} @input=${e => this.updateRow(idx, 'version', e.target.value)} placeholder="版本" style="width:60px;"></td>
                      <td>
                        <select .value=${row.action || 'new'} @change=${e => this.updateRow(idx, 'action', e.target.value)}>
                          <option value="new">新增</option>
                          <option value="override">覆盖</option>
                          <option value="audit">审核</option>
                        </select>
                      </td>
                      ${this.result ? html`
                        <td>
                          ${res ? html`
                            ${res.success ? html`
                              <span style="color:#52c41a;font-size:12px;">
                                ✓ ${res.action === 'new' ? '新增成功' : res.action === 'override' ? '覆盖成功(v' + res.version + ')' : res.action === 'audit' ? '审核成功(v' + res.version + ')' : res.action === 'audit_new' ? '新增+审核成功(v' + res.version + ')' : '成功(v' + res.version + ')'}
                              </span>
                            ` : html`
                              <span style="color:#ff4d4f;font-size:12px;">
                                ✗ ${res.error_message}
                                <div style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:3px;font-size:11px;background:${this.getErrorStyle(res.error_type).color};color:#fff;">
                                  ${this.getErrorStyle(res.error_type).label}
                                </div>
                              </span>
                            `}
                          ` : ''}
                        </td>
                      ` : ''}
                    </tr>
                  `;
                })}
                ${this.importData.length === 0 ? html`
                  <tr><td colspan=${this.result ? 9 : 8} style="text-align:center;color:#999;padding:20px;">暂无数据，请上传文件或手动添加</td></tr>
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
                <div class="error-item ${this.editingErrorId === err.id ? 'error-editing' : ''}">
                  <div class="error-main">
                    <span class="error-type-tag" style="background:${this.getErrorStyle(err.error_type).color};">
                      ${this.getErrorStyle(err.error_type).label}
                    </span>
                    <div class="error-info">
                      <div class="error-no">第 ${err.row_no} 行 ${err.settlement_no || ''}</div>
                      <div class="error-msg">${err.error_message}</div>
                    </div>
                    ${err.is_retried ? html`
                      <span style="display:flex;align-items:center;gap:6px;">
                        <span style="color:#52c41a; font-size:12px;">✓ 已成功重试</span>
                        <span class="retry-btn retry-idempotent-btn" @click=${() => this.handleRetry(err.id, true)}>幂等提交</span>
                      </span>
                    ` : html`
                      <span class="retry-btn" @click=${() => this.handleRetry(err.id, false)}>编辑重试</span>
                    `}
                  </div>

                  ${this.editingErrorId === err.id ? html`
                    <div class="retry-edit-form ${this.editingMode === 'idempotent' ? 'retry-idempotent-form' : ''}">
                      ${this.editingMode === 'idempotent' ? html`
                        <div class="idempotent-header">
                          <span class="idempotent-icon">⚡</span>
                          <div>
                            <div class="idempotent-title">幂等提交入口</div>
                            <div class="idempotent-desc">此错误已成功重试过，再次提交<strong style="color:#d46b08;">不会执行任何实际办理</strong>，仅在数据库保留审计痕迹</div>
                          </div>
                        </div>
                      ` : ''}
                      <div class="form-row">
                        <label>当前账号</label>
                        <span style="font-size:12px; color:#666;">
                          ${this.user?.name || ''} (${ROLE_NAMES[this.user?.role] || this.user?.role})
                          ${!this.canRetryAudit() ? html`<span style="color:#ff4d4f;margin-left:6px;">（无审核权限）</span>` : ''}
                        </span>
                      </div>
                      <div class="form-row">
                        <label>凭证(evidence)</label>
                        <input type="text" .value=${this.editingForm.evidence || ''} @input=${e => this.updateEditingField('evidence', e.target.value)} placeholder="上传凭证链接" ?readonly=${this.editingMode === 'idempotent'}>
                      </div>
                      <div class="form-row">
                        <label>版本号(version)</label>
                        <input type="text" .value=${this.editingForm.version || ''} @input=${e => this.updateEditingField('version', e.target.value)} placeholder="当前版本号" ?readonly=${this.editingMode === 'idempotent'}>
                      </div>
                      <div class="form-row">
                        <label>操作类型(action)</label>
                        <select .value=${this.editingForm.action || 'override'} @change=${e => this.updateEditingField('action', e.target.value)} ?disabled=${this.editingMode === 'idempotent'}>
                          <option value="override">覆盖</option>
                          <option value="audit" ?disabled=${!this.canRetryAudit()}>审核${!this.canRetryAudit() ? '（无权限）' : ''}</option>
                          <option value="new">新增</option>
                        </select>
                      </div>
                      <div class="form-row">
                        <label>审计备注</label>
                        <input type="text" .value=${this.editingForm.note || ''} @input=${e => this.updateEditingField('note', e.target.value)} placeholder="可选，记录补正说明">
                      </div>
                      ${this.getEditingDisableReason(err) ? html`
                        <div class="disable-hint" style="padding:6px 10px;background:${this.editingMode === 'idempotent' ? '#fff7e6' : '#fff1f0'};color:${this.editingMode === 'idempotent' ? '#d46b08' : '#ff4d4f'};border-radius:4px;font-size:12px;margin-bottom:8px;">
                          ${this.editingMode === 'idempotent' ? '⚡ ' : err.is_retried ? '⚠ ' : '✗ '}${this.getEditingDisableReason(err)}
                        </div>
                      ` : ''}
                      <div class="form-actions">
                        <button class="btn btn-sm" @click=${this.cancelRetry}>取消</button>
                        <button class="btn btn-sm ${this.editingMode === 'idempotent' ? 'btn-warning' : 'btn-primary'}" @click=${this.submitRetry}>
                          ${this.editingMode === 'idempotent' ? '确认幂等提交' : '提交重试'}
                        </button>
                      </div>
                    </div>
                  ` : ''}

                  ${err.retry_history && err.retry_history.length > 0 ? html`
                    <div class="retry-history">
                      <div class="retry-history-title">重试历史 (${err.retry_history.length} 次)</div>
                      ${err.retry_history.map(h => {
                        const isNoop = h.error_type === 'retry_success' && h.error_message && h.error_message.includes('幂等');
                        const isFirst = h.error_message && h.error_message.includes('首次');
                        return html`
                        <div class="retry-history-item ${isNoop ? 'retry-history-noop' : ''}">
                          <span class="retry-result-tag" style="background:${h.retry_result === 'success' ? '#52c41a' : '#ff4d4f'};">
                            ${h.retry_result === 'success' ? '成功' : '失败'}
                          </span>
                          ${isFirst ? html`<span style="background:#1890ff;color:#fff;padding:1px 6px;border-radius:3px;font-size:11px;margin-left:6px;">首次</span>` : ''}
                          ${isNoop ? html`<span style="background:#faad14;color:#fff;padding:1px 6px;border-radius:3px;font-size:11px;margin-left:6px;">⚡ 幂等</span>` : ''}
                          <span class="error-type-tag" style="background:${this.getErrorStyle(h.error_type).color};margin-left:6px;">
                            ${this.getErrorStyle(h.error_type).label}
                          </span>
                          <div class="retry-info">
                            <span>${h.error_message}</span>
                            ${h.retry_note ? html`<span style="color:#666;margin-left:8px;">备注：${h.retry_note}</span>` : ''}
                          </div>
                          <div class="retry-meta">
                            ${h.retry_operator_name || '未知'} · ${h.retried_at || h.created_at}
                          </div>
                        </div>
                      `})}
                    </div>
                  ` : ''}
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
