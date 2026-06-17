import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { apiClient } from '../api-client';
import type { User, Priority, BatchImport, BatchAction, BatchImportItem, BatchImportRow } from '../types';

interface ImportRow {
  ticket_no: string;
  customer_name: string;
  customer_contact: string;
  service_type: string;
  priority: Priority;
  description: string;
  due_at: string;
  assigned_to: string | '';
  overwrite: boolean;
}

@customElement('batch-import')
export class BatchImportComp extends LitElement {
  @property({ type: Boolean })
  open = false;

  @property({ type: Object })
  currentUser: User | null = null;

  @property({ type: Array })
  allUsers: User[] = [];

  @state()
  step: 1 | 2 | 3 = 1;

  @state()
  rows: ImportRow[] = [];

  @state()
  jsonInput = '';

  @state()
  overwriteMode = false;

  @state()
  importing = false;

  @state()
  importError: string | null = null;

  @state()
  resultBatch: BatchImport | null = null;

  @state()
  resultItems: BatchImportItem[] = [];

  @state()
  retryingId: string | null = null;

  @state()
  retryingAll = false;

  static styles = css`
    :host { display: contents; }

    .modal-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.5);
      display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 24px;
    }
    .modal {
      background: white; border-radius: 16px; box-shadow: 0 20px 40px rgba(0,0,0,0.2);
      width: 100%; max-width: 1000px; max-height: 90vh; display: flex; flex-direction: column; overflow: hidden;
    }
    .modal-header { padding: 20px 24px; border-bottom: 1px solid #f1f5f9; display: flex; align-items: center; justify-content: space-between; }
    .modal-title { font-size: 18px; font-weight: 600; }
    .modal-close { background: none; border: none; cursor: pointer; padding: 4px; border-radius: 6px; color: #94a3b8; display: flex; }
    .modal-close:hover { background: #f1f5f9; color: #1e293b; }
    .modal-body { padding: 0; overflow-y: auto; flex: 1; }
    .modal-footer { padding: 16px 24px; border-top: 1px solid #f1f5f9; display: flex; justify-content: space-between; align-items: center; gap: 12px; background: #f8fafc; }

    .steps {
      display: flex; padding: 16px 24px; border-bottom: 1px solid #f1f5f9; background: #f8fafc;
      gap: 0;
    }
    .step-item {
      flex: 1; display: flex; align-items: center; gap: 8px; font-size: 13px; color: #64748b; font-weight: 500;
    }
    .step-number {
      width: 24px; height: 24px; border-radius: 50%; background: #e2e8f0; color: #64748b;
      display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; flex-shrink: 0;
    }
    .step-item.active { color: #0d9488; }
    .step-item.active .step-number { background: #0d9488; color: white; }
    .step-item.completed { color: #64748b; }
    .step-item.completed .step-number { background: #d1fae5; color: #065f46; }
    .step-divider { flex: 0 0 32px; height: 2px; background: #e2e8f0; align-self: center; }
    .step-item.completed + .step-divider { background: #d1fae5; }

    .content { padding: 24px; }

    .upload-zone {
      border: 2px dashed #cbd5e1; border-radius: 12px; padding: 32px 24px;
      text-align: center; margin-bottom: 20px; transition: all 0.15s ease; background: #fafafa;
    }
    .upload-zone:hover { border-color: #0d9488; background: #f0fdfa; }
    .upload-icon { width: 48px; height: 48px; color: #94a3b8; margin: 0 auto 12px; }
    .upload-title { font-size: 15px; font-weight: 600; color: #1e293b; margin-bottom: 6px; }
    .upload-desc { font-size: 13px; color: #64748b; margin-bottom: 16px; }

    .json-editor {
      width: 100%; min-height: 180px; padding: 12px; border: 1px solid #e2e8f0; border-radius: 8px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 1.5;
      resize: vertical; background: #0f172a; color: #e2e8f0;
    }
    .json-editor:focus { outline: none; border-color: #0d9488; box-shadow: 0 0 0 3px #ccfbf1; }

    .action-hint {
      display: flex; gap: 16px; justify-content: center; margin-top: 16px; flex-wrap: wrap;
    }
    .hint-btn {
      background: none; border: 1px solid #e2e8f0; padding: 6px 14px; border-radius: 6px;
      font-size: 12px; cursor: pointer; color: #64748b;
    }
    .hint-btn:hover { border-color: #0d9488; color: #0d9488; background: #f0fdfa; }

    .options-row {
      display: flex; align-items: center; gap: 12px; padding: 14px 20px;
      background: #f8fafc; border-radius: 8px; margin-bottom: 20px;
    }
    .switch {
      position: relative; width: 40px; height: 22px; background: #cbd5e1;
      border-radius: 999px; cursor: pointer; transition: background 0.15s ease; flex-shrink: 0;
    }
    .switch.on { background: #0d9488; }
    .switch-knob {
      position: absolute; top: 2px; left: 2px; width: 18px; height: 18px;
      background: white; border-radius: 50%; transition: transform 0.15s ease; box-shadow: 0 1px 3px rgba(0,0,0,0.2);
    }
    .switch.on .switch-knob { transform: translateX(18px); }
    .options-label { font-size: 13px; font-weight: 500; color: #1e293b; }
    .options-desc { font-size: 12px; color: #64748b; }

    .preview-table {
      width: 100%; border-collapse: collapse; font-size: 12px;
    }
    .preview-table th {
      padding: 10px 10px; text-align: left; background: #f8fafc; border: 1px solid #e2e8f0;
      font-weight: 600; color: #475569; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;
    }
    .preview-table td {
      padding: 8px 8px; border: 1px solid #e2e8f0; vertical-align: middle;
    }
    .preview-input {
      width: 100%; padding: 5px 8px; border: 1px solid transparent; border-radius: 4px;
      font-size: 12px; background: transparent; font-family: inherit;
    }
    .preview-input:hover { border-color: #e2e8f0; }
    .preview-input:focus { outline: none; border-color: #0d9488; background: white; box-shadow: 0 0 0 2px #ccfbf1; }
    select.preview-input { appearance: none; }
    .row-action {
      background: none; border: none; cursor: pointer; padding: 4px; border-radius: 4px;
      color: #94a3b8; display: flex;
    }
    .row-action:hover { background: #fee2e2; color: #dc2626; }

    .add-row-btn {
      margin-top: 12px; background: none; border: 1px dashed #cbd5e1; padding: 8px 16px;
      border-radius: 8px; cursor: pointer; color: #64748b; font-size: 12px;
      display: inline-flex; align-items: center; gap: 6px;
    }
    .add-row-btn:hover { border-color: #0d9488; color: #0d9488; background: #f0fdfa; }

    .toolbar {
      display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; gap: 12px; flex-wrap: wrap;
    }
    .row-count { font-size: 13px; color: #64748b; font-weight: 500; }
    .row-count strong { color: #0d9488; font-size: 16px; }

    .summary-bar {
      display: flex; gap: 12px; padding: 16px 20px; background: #f8fafc; border-radius: 10px; margin-bottom: 20px; flex-wrap: wrap;
    }
    .summary-item {
      flex: 1; min-width: 100px; text-align: center; padding: 10px; border-radius: 8px; background: white;
      border: 1px solid #e2e8f0;
    }
    .summary-item.total { background: #f0fdfa; border-color: #99f6e4; }
    .summary-item.new { background: #ecfdf5; border-color: #6ee7b7; }
    .summary-item.overwrite { background: #eff6ff; border-color: #93c5fd; }
    .summary-item.conflict { background: #fffbeb; border-color: #fcd34d; }
    .summary-item.fail { background: #fef2f2; border-color: #fca5a5; }
    .summary-num { font-size: 20px; font-weight: 700; line-height: 1.2; }
    .summary-item.total .summary-num { color: #0f766e; }
    .summary-item.new .summary-num { color: #059669; }
    .summary-item.overwrite .summary-num { color: #2563eb; }
    .summary-item.conflict .summary-num { color: #d97706; }
    .summary-item.fail .summary-num { color: #dc2626; }
    .summary-label { font-size: 11px; color: #64748b; margin-top: 2px; font-weight: 500; }

    .result-group {
      margin-bottom: 20px;
    }
    .result-group-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 10px 14px; border-radius: 8px 8px 0 0; font-size: 13px; font-weight: 600;
    }
    .result-group.new .result-group-header { background: #d1fae5; color: #065f46; }
    .result-group.overwrite .result-group-header { background: #bfdbfe; color: #1e40af; }
    .result-group.conflict .result-group-header { background: #fde68a; color: #854d0e; }
    .result-group.fail .result-group-header { background: #fecaca; color: #991b1b; }

    .result-table {
      width: 100%; border-collapse: collapse; font-size: 12px;
      border-left: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;
    }
    .result-table th {
      padding: 8px 10px; text-align: left; background: #f8fafc;
      border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569; font-size: 11px;
    }
    .result-table td {
      padding: 8px 10px; border-bottom: 1px solid #f1f5f9; color: #334155;
    }
    .result-table tr:last-child td { border-bottom: 1px solid #e2e8f0; }

    .error-message {
      background: #fef2f2; color: #991b1b; padding: 10px 14px; border-radius: 6px;
      font-size: 12px; margin-top: 6px; border: 1px solid #fecaca;
    }

    .retry-btn {
      background: white; border: 1px solid #e2e8f0; padding: 4px 10px;
      border-radius: 6px; cursor: pointer; font-size: 11px; color: #1e293b;
      display: inline-flex; align-items: center; gap: 4px; font-weight: 500;
    }
    .retry-btn:hover { border-color: #0d9488; color: #0d9488; background: #f0fdfa; }
    .retry-btn:disabled { opacity: 0.5; cursor: not-allowed; }

    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 8px 16px; border: 1px solid transparent; border-radius: 8px;
      font-weight: 500; font-size: 13px; cursor: pointer; transition: all 0.15s ease; white-space: nowrap;
    }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-primary { background: #0d9488; color: white; }
    .btn-primary:hover:not(:disabled) { background: #0f766e; }
    .btn-secondary { background: white; color: #1e293b; border-color: #e2e8f0; }
    .btn-secondary:hover:not(:disabled) { background: #f8fafc; }
    .btn-danger { background: #ef4444; color: white; }
    .btn-danger:hover:not(:disabled) { background: #dc2626; }
    .btn-success { background: #10b981; color: white; }
    .btn-success:hover:not(:disabled) { background: #059669; }
    .btn-sm { padding: 5px 12px; font-size: 12px; }

    .parse-error {
      margin-top: 10px; padding: 10px 14px; background: #fef2f2; color: #991b1b;
      border: 1px solid #fecaca; border-radius: 6px; font-size: 12px;
    }

    .success-rate {
      padding: 4px 10px; border-radius: 999px; font-weight: 700; font-size: 12px;
    }
    .success-rate.high { background: #d1fae5; color: #065f46; }
    .success-rate.medium { background: #fef3c7; color: #92400e; }
    .success-rate.low { background: #fee2e2; color: #991b1b; }
  `;

  emptyRow(): ImportRow {
    const consultants = this.allUsers.filter(u => u.role === 'consultant');
    return {
      ticket_no: '',
      customer_name: '',
      customer_contact: '',
      service_type: '咨询服务',
      priority: 'medium',
      description: '',
      due_at: '',
      assigned_to: consultants.length > 0 ? consultants[0].id : '',
      overwrite: false,
    };
  }

  firstUpdated() {
    this.rows = [this.emptyRow(), this.emptyRow(), this.emptyRow()];
  }

  update(changedProps: Map<string, unknown>) {
    if (changedProps.has('open') && this.open) {
      this.reset();
    }
    super.update(changedProps);
  }

  reset() {
    this.step = 1;
    this.rows = [this.emptyRow(), this.emptyRow(), this.emptyRow()];
    this.jsonInput = '';
    this.overwriteMode = false;
    this.resultBatch = null;
    this.resultItems = [];
    this.importError = null;
    this.importing = false;
  }

  parseJSON() {
    if (!this.jsonInput.trim()) {
      this.rows = [this.emptyRow(), this.emptyRow(), this.emptyRow()];
      return;
    }
    try {
      const data = JSON.parse(this.jsonInput);
      if (!Array.isArray(data)) {
        throw new Error('必须是数组格式');
      }
      this.rows = data.map((item: Record<string, unknown>) => ({
        ticket_no: String(item.ticket_no || ''),
        customer_name: String(item.customer_name || ''),
        customer_contact: String(item.customer_contact || item.customer_phone || ''),
        service_type: String(item.service_type || '咨询服务'),
        priority: (['low', 'medium', 'high', 'urgent'].includes(String(item.priority)) ? item.priority : 'medium') as Priority,
        description: String(item.description || ''),
        due_at: String(item.due_at || ''),
        assigned_to: item.assigned_to ? String(item.assigned_to) : (item.consultant_id ? String(item.consultant_id) : ''),
        overwrite: item.overwrite === true,
      }));
      this.importError = null;
    } catch (e) {
      this.importError = 'JSON 解析失败: ' + (e instanceof Error ? e.message : '格式错误');
    }
  }

  fillSampleJSON() {
    const consultants = this.allUsers.filter(u => u.role === 'consultant');
    const defaultConsultant = consultants.length > 0 ? consultants[0].id : '';
    const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16);
    const sample = [
      {
        ticket_no: 'SC100',
        customer_name: '张三',
        customer_contact: '13800138000',
        service_type: '咨询服务',
        priority: 'medium',
        description: '咨询产品功能使用方法',
        due_at: dueDate,
        assigned_to: defaultConsultant,
        overwrite: false,
      },
      {
        ticket_no: 'SC101',
        customer_name: '李四',
        customer_contact: '13900139000',
        service_type: '技术支持',
        priority: 'high',
        description: '系统无法登录，报500错误',
        due_at: dueDate,
        overwrite: false,
      },
      {
        ticket_no: 'SC001',
        customer_name: '王五（覆盖测试）',
        customer_contact: '13700137000',
        service_type: '投诉建议',
        priority: 'urgent',
        description: '强烈建议增加导出功能',
        due_at: dueDate,
        assigned_to: defaultConsultant,
        overwrite: true,
      },
    ];
    this.jsonInput = JSON.stringify(sample, null, 2);
    this.parseJSON();
  }

  updateRow(index: number, field: keyof ImportRow, value: unknown) {
    this.rows = this.rows.map((row, i) =>
      i === index ? { ...row, [field]: value } : row
    );
  }

  addRow() {
    this.rows = [...this.rows, this.emptyRow()];
  }

  removeRow(index: number) {
    if (this.rows.length <= 1) return;
    this.rows = this.rows.filter((_, i) => i !== index);
  }

  clearRows() {
    this.rows = [this.emptyRow(), this.emptyRow(), this.emptyRow()];
  }

  getValidRows(): ImportRow[] {
    return this.rows.filter(r =>
      r.ticket_no.trim() &&
      r.customer_name.trim() &&
      r.customer_contact.trim() &&
      r.description.trim() &&
      r.due_at.trim()
    );
  }

  goToStep(step: 1 | 2 | 3) {
    if (step === 2) {
      const valid = this.getValidRows();
      if (valid.length === 0) {
        this.importError = '请至少填写一行有效数据（工单号、客户名称、联系方式、截止时间、问题描述不能为空）';
        return;
      }
      this.rows = valid;
    }
    this.importError = null;
    this.step = step;
  }

  async handleImport() {
    const valid = this.getValidRows();
    if (valid.length === 0) {
      this.importError = '没有有效数据可导入';
      return;
    }
    if (!this.currentUser) {
      this.importError = '用户未登录';
      return;
    }
    this.importing = true;
    this.importError = null;
    try {
      const rowsData: BatchImportRow[] = valid.map(r => ({
        ticket_no: r.ticket_no,
        customer_name: r.customer_name,
        customer_contact: r.customer_contact,
        service_type: r.service_type,
        priority: r.priority,
        description: r.description,
        due_at: r.due_at,
        assigned_to: r.assigned_to || undefined,
        overwrite: r.overwrite,
      }));
      const res = await apiClient.batchImport({
        file_name: `manual_import_${Date.now()}.json`,
        imported_by: this.currentUser.id,
        overwrite: this.overwriteMode,
        rows: rowsData,
      });
      this.resultBatch = res.batch;
      this.resultItems = res.items;
      this.step = 3;
    } catch (e) {
      this.importError = e instanceof Error ? e.message : '导入失败';
    } finally {
      this.importing = false;
    }
  }

  async handleRetryItem(itemId: string) {
    if (!this.resultBatch || !this.currentUser) return;
    this.retryingId = itemId;
    try {
      const res = await apiClient.retryBatchItem(this.resultBatch.id, itemId, {
        overwrite: this.overwriteMode,
        operator_id: this.currentUser.id,
      });
      this.resultBatch = res.batch;
      this.resultItems = res.items;
    } catch (e) {
      this.importError = e instanceof Error ? e.message : '重试失败';
    } finally {
      this.retryingId = null;
    }
  }

  async handleRetryAll() {
    if (!this.resultBatch || !this.currentUser) return;
    this.retryingAll = true;
    try {
      const res = await apiClient.retryBatchAll(this.resultBatch.id, {
        overwrite: this.overwriteMode,
        operator_id: this.currentUser.id,
      });
      this.resultBatch = res.batch;
      this.resultItems = res.items;
    } catch (e) {
      this.importError = e instanceof Error ? e.message : '重试失败';
    } finally {
      this.retryingAll = false;
    }
  }

  getItemsByAction(action: BatchAction): BatchImportItem[] {
    return this.resultItems.filter(i => i.action === action);
  }

  parseRawData(item: BatchImportItem): Record<string, unknown> {
    try {
      return JSON.parse(item.raw_data || '{}');
    } catch {
      return {};
    }
  }

  getActionLabel(action: BatchAction): string {
    const labels: Record<BatchAction, string> = {
      new: '新建成功',
      overwrite: '覆盖成功',
      conflict: '冲突跳过',
      fail: '导入失败',
    };
    return labels[action];
  }

  close() {
    this.dispatchEvent(new CustomEvent('close'));
  }

  finish() {
    this.dispatchEvent(new CustomEvent('imported'));
  }

  getSuccessRateClass(rate: number): string {
    if (rate >= 90) return 'high';
    if (rate >= 60) return 'medium';
    return 'low';
  }

  calcSuccessRate(): number {
    if (!this.resultBatch || this.resultBatch.total_count === 0) return 0;
    return (this.resultBatch.success_count / this.resultBatch.total_count) * 100;
  }

  renderStepIndicator() {
    return html`
      <div class="steps">
        <div class="step-item ${this.step >= 1 ? (this.step > 1 ? 'completed' : 'active') : ''}">
          <div class="step-number">${this.step > 1 ? '✓' : '1'}</div>
          <span>上传数据</span>
        </div>
        <div class="step-divider"></div>
        <div class="step-item ${this.step >= 2 ? (this.step > 2 ? 'completed' : 'active') : ''}">
          <div class="step-number">${this.step > 2 ? '✓' : '2'}</div>
          <span>预览确认</span>
        </div>
        <div class="step-divider"></div>
        <div class="step-item ${this.step === 3 ? 'active' : ''}">
          <div class="step-number">3</div>
          <span>查看结果</span>
        </div>
      </div>
    `;
  }

  renderStep1() {
    return html`
      <div class="content">
        <div class="upload-zone">
          <svg class="upload-icon icon" viewBox="0 0 24 24"><path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg>
          <div class="upload-title">批量导入工单数据</div>
          <div class="upload-desc">粘贴 JSON 格式数据，或在下一步手动编辑</div>
          <textarea
            class="json-editor"
            placeholder='[&#10;  { "customer_name": "张三", "service_type": "咨询服务", "priority": "medium", "description": "..." }&#10;]'
            .value=${this.jsonInput}
            @input=${(e: Event) => { this.jsonInput = (e.target as HTMLTextAreaElement).value; }}
            @change=${() => this.parseJSON()}
          ></textarea>
          <div class="action-hint">
            <button class="hint-btn" type="button" @click=${this.fillSampleJSON}>
              <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
              填入示例数据
            </button>
            <button class="hint-btn" type="button" @click=${() => this.parseJSON()}>
              <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
              解析 JSON
            </button>
          </div>
        </div>

        ${this.importError ? html`<div class="parse-error">${this.importError}</div>` : nothing}

        <div style="display: flex; justify-content: flex-end;">
          <button class="btn btn-primary" @click=${() => this.goToStep(2)}>
            下一步：预览数据
            <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M13 5l7 7-7 7M5 5l7 7-7 7"></path></svg>
          </button>
        </div>
      </div>
    `;
  }

  renderStep2() {
    const consultants = this.allUsers.filter(u => u.role === 'consultant');
    return html`
      <div class="content">
        <div class="options-row">
          <div class="switch ${this.overwriteMode ? 'on' : ''}" @click=${() => this.overwriteMode = !this.overwriteMode}>
            <div class="switch-knob"></div>
          </div>
          <div>
            <div class="options-label">覆盖模式 ${this.overwriteMode ? '已开启' : '已关闭'}</div>
            <div class="options-desc">开启后，存在相同工单号时将覆盖原有数据；关闭时则标记为冲突</div>
          </div>
        </div>

        <div class="toolbar">
          <div class="row-count">
            共 <strong>${this.rows.length}</strong> 行数据，有效行 ${this.getValidRows().length} 行
          </div>
          <div style="display: flex; gap: 8px;">
            <button class="btn btn-secondary btn-sm" @click=${this.clearRows}>
              <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
              清空
            </button>
            <button class="btn btn-secondary btn-sm" @click=${this.addRow}>
              <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4"></path></svg>
              添加行
            </button>
          </div>
        </div>

        <div style="overflow-x: auto;">
          <table class="preview-table">
            <thead>
              <tr>
                <th style="width: 36px;">#</th>
                <th>工单号 *</th>
                <th>客户名称 *</th>
                <th>联系方式 *</th>
                <th>服务类型</th>
                <th style="width: 80px;">优先级</th>
                <th>问题描述 *</th>
                <th>截止时间 *</th>
                <th>指派顾问</th>
                <th style="width: 60px; text-align: center;">覆盖</th>
                <th style="width: 36px;"></th>
              </tr>
            </thead>
            <tbody>
              ${this.rows.map((row, index) => html`
                <tr>
                  <td style="text-align: center; color: #94a3b8; font-weight: 600;">${index + 1}</td>
                  <td>
                    <input class="preview-input" placeholder="必填" .value=${row.ticket_no}
                      @input=${(e: Event) => this.updateRow(index, 'ticket_no', (e.target as HTMLInputElement).value)} />
                  </td>
                  <td>
                    <input class="preview-input" placeholder="必填" .value=${row.customer_name}
                      @input=${(e: Event) => this.updateRow(index, 'customer_name', (e.target as HTMLInputElement).value)} />
                  </td>
                  <td>
                    <input class="preview-input" placeholder="必填" .value=${row.customer_contact}
                      @input=${(e: Event) => this.updateRow(index, 'customer_contact', (e.target as HTMLInputElement).value)} />
                  </td>
                  <td>
                    <select class="preview-input" .value=${row.service_type}
                      @change=${(e: Event) => this.updateRow(index, 'service_type', (e.target as HTMLSelectElement).value)}>
                      <option>咨询服务</option>
                      <option>技术支持</option>
                      <option>投诉建议</option>
                      <option>安装调试</option>
                      <option>其他</option>
                    </select>
                  </td>
                  <td>
                    <select class="preview-input" .value=${row.priority}
                      @change=${(e: Event) => this.updateRow(index, 'priority', (e.target as HTMLSelectElement).value as Priority)}>
                      <option value="low">低</option>
                      <option value="medium">中</option>
                      <option value="high">高</option>
                      <option value="urgent">紧急</option>
                    </select>
                  </td>
                  <td>
                    <input class="preview-input" placeholder="必填" .value=${row.description}
                      @input=${(e: Event) => this.updateRow(index, 'description', (e.target as HTMLInputElement).value)} />
                  </td>
                  <td>
                    <input type="datetime-local" class="preview-input" .value=${row.due_at}
                      @input=${(e: Event) => this.updateRow(index, 'due_at', (e.target as HTMLInputElement).value)} />
                  </td>
                  <td>
                    <select class="preview-input" .value=${row.assigned_to}
                      @change=${(e: Event) => this.updateRow(index, 'assigned_to', (e.target as HTMLSelectElement).value)}>
                      <option value="">不指定</option>
                      ${consultants.map(u => html`<option value=${u.id}>${u.display_name}</option>`)}
                    </select>
                  </td>
                  <td style="text-align: center;">
                    <input type="checkbox" ?checked=${row.overwrite}
                      @change=${(e: Event) => this.updateRow(index, 'overwrite', (e.target as HTMLInputElement).checked)} />
                  </td>
                  <td>
                    <button class="row-action" @click=${() => this.removeRow(index)} title="删除行">
                      <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    </button>
                  </td>
                </tr>
              `)}
            </tbody>
          </table>
        </div>

        <button class="add-row-btn" @click=${this.addRow}>
          <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4"></path></svg>
          添加一行
        </button>

        ${this.importError ? html`<div class="parse-error" style="margin-top: 12px;">${this.importError}</div>` : nothing}

        <div style="display: flex; justify-content: space-between; margin-top: 24px;">
          <button class="btn btn-secondary" @click=${() => this.goToStep(1)}>
            <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M11 17l-5-5m0 0l5-5m-5 5h12"></path></svg>
            返回修改
          </button>
          <button class="btn btn-success" ?disabled=${this.importing} @click=${this.handleImport}>
            ${this.importing ? '导入中...' : html`<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
              执行导入（${this.getValidRows().length} 条）`}
          </button>
        </div>
      </div>
    `;
  }

  renderResultItems(action: BatchAction) {
    const items = this.getItemsByAction(action);
    if (items.length === 0) return nothing;

    return html`
      <div class="result-group ${action}">
        <div class="result-group-header">
          <span>${this.getActionLabel(action)} (${items.length})</span>
          ${action === 'fail' && items.length > 0
            ? html`<button class="retry-btn" ?disabled=${this.retryingAll} @click=${this.handleRetryAll}>
                ${this.retryingAll ? '重试中...' : html`<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg> 全部重试`}
              </button>`
            : nothing}
        </div>
        <table class="result-table">
          <thead>
            <tr>
              <th style="width: 48px;">#</th>
              <th>工单号</th>
              <th>客户名称</th>
              <th>联系方式</th>
              <th>指派顾问</th>
              <th style="width: 60px; text-align: center;">覆盖</th>
              <th>服务类型</th>
              <th style="width: 72px; text-align: center;">重试次数</th>
              <th style="width: 150px;">最近重试时间</th>
              ${action === 'fail' ? html`<th style="width: 180px;">错误信息</th>` : nothing}
              ${action === 'fail' ? html`<th style="width: 80px;">操作</th>` : nothing}
            </tr>
          </thead>
          <tbody>
            ${items.map(item => {
              const raw = this.parseRawData(item);
              const isOverwrite = raw.overwrite === true;
              const isRetried = item.status === 'retried';
              const retryCount = item.retry_count || 0;
              const lastRetry = item.last_retry_at
                ? new Date(item.last_retry_at.replace(' ', 'T')).toLocaleString('zh-CN', { hour12: false, minute: '2-digit', second: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit' })
                : '-';
              return html`
              <tr>
                <td style="color: #94a3b8;">${item.row_index + 1}</td>
                <td style="font-family: ui-monospace, monospace;">
                  ${isRetried ? html`<span style="display:inline-block;padding:1px 6px;border-radius:4px;background:#fef3c7;color:#92400e;font-size:10px;font-weight:600;margin-right:4px;vertical-align:middle;">重试</span>` : nothing}
                  ${item.ticket_no || (raw.ticket_no as string) || '-'}
                </td>
                <td>${(raw.customer_name as string) || '-'}</td>
                <td>${(raw.customer_contact as string) || '-'}</td>
                <td>${raw.assigned_to ? (this.allUsers.find(u => u.id === raw.assigned_to)?.display_name || raw.assigned_to as string) : '-'}</td>
                <td style="text-align: center;">
                  ${isOverwrite
                    ? html`<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#dbeafe;color:#1e40af;font-size:10px;font-weight:600;">是</span>`
                    : html`<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#f1f5f9;color:#64748b;font-size:10px;font-weight:600;">否</span>`}
                </td>
                <td>${(raw.service_type as string) || '-'}</td>
                <td style="text-align: center;">
                  ${retryCount > 0
                    ? html`<span style="font-weight:600;color:${retryCount >= 2 ? '#991b1b' : '#0d9488'};">${retryCount}</span>`
                    : html`<span style="color:#cbd5e1;">0</span>`}
                </td>
                <td style="color: #64748b; font-size: 12px;">${lastRetry}</td>
                ${action === 'fail' ? html`<td style="color: #991b1b;">${item.error_message || '未知错误'}</td>` : nothing}
                ${action === 'fail'
                  ? html`<td>
                      <button class="retry-btn" ?disabled=${this.retryingId === item.id} @click=${() => this.handleRetryItem(item.id)}>
                        ${this.retryingId === item.id ? '...' : html`<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg> 重试`}
                      </button>
                    </td>`
                  : nothing}
              </tr>
            `})}
          </tbody>
        </table>
      </div>
    `;
  }

  renderStep3() {
    if (!this.resultBatch) return nothing;
    const r = this.resultBatch;
    const successRate = this.calcSuccessRate();

    return html`
      <div class="content">
        <div class="summary-bar">
          <div class="summary-item total">
            <div class="summary-num">${r.total_count}</div>
            <div class="summary-label">总数</div>
          </div>
          <div class="summary-item new">
            <div class="summary-num">${r.new_count}</div>
            <div class="summary-label">新建</div>
          </div>
          <div class="summary-item overwrite">
            <div class="summary-num">${r.overwrite_count}</div>
            <div class="summary-label">覆盖</div>
          </div>
          <div class="summary-item conflict">
            <div class="summary-num">${r.conflict_count}</div>
            <div class="summary-label">冲突</div>
          </div>
          <div class="summary-item fail">
            <div class="summary-num">${r.fail_count}</div>
            <div class="summary-label">失败</div>
          </div>
          <div class="summary-item" style="background: #f0fdfa; border-color: #99f6e4;">
            <div class="success-rate ${this.getSuccessRateClass(successRate)}">${successRate.toFixed(1)}%</div>
            <div class="summary-label">成功率</div>
          </div>
        </div>

        ${this.renderResultItems('new')}
        ${this.renderResultItems('overwrite')}
        ${this.renderResultItems('conflict')}
        ${this.renderResultItems('fail')}

        ${this.importError ? html`<div class="parse-error" style="margin-top: 12px;">${this.importError}</div>` : nothing}

        <div style="display: flex; justify-content: flex-end; margin-top: 24px; gap: 12px;">
          <button class="btn btn-secondary" @click=${() => { this.reset(); this.step = 1; this.requestUpdate(); }}>
            <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4"></path></svg>
            继续导入
          </button>
          <button class="btn btn-primary" @click=${this.finish}>
            <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"></path></svg>
            完成
          </button>
        </div>
      </div>
    `;
  }

  render() {
    if (!this.open) return nothing;

    return html`
      <div class="modal-overlay" @click=${(e: MouseEvent) => { if (e.target === e.currentTarget) this.close(); }}>
        <div class="modal">
          <div class="modal-header">
            <div class="modal-title">
              <svg class="icon icon-md" style="vertical-align: middle; margin-right: 8px; color: #0d9488;" viewBox="0 0 24 24"><path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
              批量导入工单
            </div>
            <button class="modal-close" @click=${this.close}>
              <svg class="icon icon-md" viewBox="0 0 24 24"><path d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
          </div>
          ${this.renderStepIndicator()}
          <div class="modal-body">
            ${this.step === 1 ? this.renderStep1() : nothing}
            ${this.step === 2 ? this.renderStep2() : nothing}
            ${this.step === 3 ? this.renderStep3() : nothing}
          </div>
        </div>
      </div>
    `;
  }
}
