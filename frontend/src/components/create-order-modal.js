import { LitElement, html, css } from 'lit';
import { createMaintenanceOrder, listInstruments, listUsers } from '../utils/api.js';

export class CreateOrderModal extends LitElement {
  static styles = css`
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }

    .modal-content {
      background: #fff;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
      width: 640px;
      max-width: 90vw;
      max-height: 90vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .modal-header {
      padding: 20px 24px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .modal-title {
      font-size: 18px;
      font-weight: 600;
      color: #333;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .close-btn {
      background: none;
      border: none;
      font-size: 24px;
      color: #999;
      cursor: pointer;
      padding: 0;
      width: 32px;
      height: 32px;
      line-height: 1;
      border-radius: 6px;
    }

    .close-btn:hover {
      background: #f5f5f5;
      color: #333;
    }

    .modal-body {
      flex: 1;
      overflow-y: auto;
      padding: 24px;
    }

    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-bottom: 16px;
    }

    .form-item {
      margin-bottom: 16px;
    }

    .form-item.full-width {
      grid-column: 1 / -1;
    }

    .form-item label {
      display: block;
      margin-bottom: 6px;
      font-size: 13px;
      font-weight: 500;
      color: #333;
    }

    .form-item label .required {
      color: #ff4d4f;
      margin-left: 2px;
    }

    .form-item input,
    .form-item select,
    .form-item textarea {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      font-size: 14px;
      outline: none;
      transition: border-color 0.3s;
      box-sizing: border-box;
    }

    .form-item input:focus,
    .form-item select:focus,
    .form-item textarea:focus {
      border-color: #1890ff;
    }

    .form-item textarea {
      min-height: 80px;
      resize: vertical;
      font-family: inherit;
    }

    .form-item .hint {
      font-size: 12px;
      color: #999;
      margin-top: 4px;
    }

    .form-item .error {
      font-size: 12px;
      color: #ff4d4f;
      margin-top: 4px;
    }

    .section-title {
      font-size: 14px;
      font-weight: 600;
      color: #1890ff;
      margin: 20px 0 12px 0;
      padding-bottom: 8px;
      border-bottom: 1px dashed #91d5ff;
    }

    .section-title:first-child {
      margin-top: 0;
    }

    .modal-footer {
      padding: 16px 24px;
      border-top: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #fafafa;
    }

    .btn-group {
      display: flex;
      gap: 12px;
    }

    .btn-cancel {
      padding: 8px 20px;
      background: #fff;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      color: #666;
      cursor: pointer;
      font-size: 14px;
      transition: all 0.3s;
    }

    .btn-cancel:hover {
      border-color: #1890ff;
      color: #1890ff;
    }

    .btn-submit {
      padding: 8px 24px;
      background: linear-gradient(135deg, #1890ff, #096dd9);
      border: none;
      border-radius: 6px;
      color: #fff;
      cursor: pointer;
      font-size: 14px;
      font-weight: 500;
      transition: all 0.3s;
    }

    .btn-submit:hover:not(:disabled) {
      box-shadow: 0 4px 12px rgba(24, 144, 255, 0.4);
      transform: translateY(-1px);
    }

    .btn-submit:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .preview-card {
      background: #f6ffed;
      border: 1px solid #b7eb8f;
      border-radius: 8px;
      padding: 16px;
      margin-top: 16px;
    }

    .preview-title {
      font-size: 14px;
      font-weight: 600;
      color: #52c41a;
      margin-bottom: 8px;
    }

    .preview-item {
      display: flex;
      justify-content: space-between;
      padding: 4px 0;
      font-size: 13px;
    }

    .preview-item .label {
      color: #666;
    }

    .preview-item .value {
      color: #333;
      font-weight: 500;
    }

    .loading {
      display: inline-block;
      width: 16px;
      height: 16px;
      border: 2px solid rgba(255, 255, 255, 0.3);
      border-top-color: #fff;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      margin-right: 6px;
      vertical-align: middle;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `;

  static properties = {
    open: { type: Boolean },
    currentUser: { type: Object },
    submitting: { type: Boolean },
    instruments: { type: Array },
    users: { type: Array },
    formData: { type: Object },
    errors: { type: Object },
  };

  constructor() {
    super();
    this.open = false;
    this.submitting = false;
    this.instruments = [];
    this.users = [];
    this._resetForm();
  }

  _resetForm() {
    this.formData = {
      order_no: '',
      instrument_id: '',
      title: '',
      description: '',
      priority: 'medium',
      assignee_id: '',
      due_date: '',
      source: 'manual',
      source_ref_no: '',
    };
    this.errors = {};
  }

  updated(changedProperties) {
    if (changedProperties.has('open') && this.open) {
      this._loadOptions();
      this._resetForm();
    }
  }

  async _loadOptions() {
    try {
      const [instrResult, userResult] = await Promise.all([
        listInstruments(),
        listUsers({ role: 'sampler' }),
      ]);
      this.instruments = instrResult.instruments || [];
      this.users = userResult.users || [];
    } catch (err) {
      console.error('Failed to load options:', err);
    }
  }

  _handleInput(e, field) {
    this.formData = { ...this.formData, [field]: e.target.value };
    if (this.errors[field]) {
      this.errors = { ...this.errors, [field]: '' };
    }
  }

  _validate() {
    const errors = {};
    if (!this.formData.instrument_id) errors.instrument_id = '请选择仪器';
    if (!this.formData.title.trim()) errors.title = '请输入维护单标题';
    if (this.formData.title.trim().length < 5) errors.title = '标题至少5个字符';
    this.errors = errors;
    return Object.keys(errors).length === 0;
  }

  async _handleSubmit() {
    if (!this._validate()) return;

    this.submitting = true;
    try {
      const payload = { ...this.formData };
      if (!payload.due_date) delete payload.due_date;
      else payload.due_date = new Date(payload.due_date).toISOString();

      if (!payload.assignee_id) delete payload.assignee_id;
      if (!payload.source_ref_no) delete payload.source_ref_no;
      if (!payload.order_no) delete payload.order_no;

      const result = await createMaintenanceOrder(payload);
      this.dispatchEvent(new CustomEvent('created', { detail: result.order }));
      this._close();
    } catch (err) {
      alert('创建失败: ' + err.message);
    } finally {
      this.submitting = false;
    }
  }

  _close() {
    this.open = false;
    this.dispatchEvent(new CustomEvent('close'));
  }

  render() {
    if (!this.open) return '';

    return html`
      <div class="modal-overlay" @click=${(e) => { if (e.target === e.currentTarget) this._close(); }}>
        <div class="modal-content">
          <div class="modal-header">
            <div class="modal-title">
              <span>📝</span>
              新增仪器维护单
            </div>
            <button class="close-btn" @click=${this._close}>×</button>
          </div>

          <div class="modal-body">
            <div class="section-title">📋 基本信息</div>

            <div class="form-row">
              <div class="form-item">
                <label>维护单号 <span class="hint">(留空自动生成)</span></label>
                <input type="text" placeholder="MO-YYYYMMDD-XXX"
                       .value=${this.formData.order_no}
                       @input=${(e) => this._handleInput(e, 'order_no')}>
                ${this.errors.order_no ? html`<div class="error">${this.errors.order_no}</div>` : ''}
              </div>
              <div class="form-item">
                <label>数据来源</label>
                <select .value=${this.formData.source}
                        @input=${(e) => this._handleInput(e, 'source')}>
                  <option value="manual">手动创建</option>
                  <option value="offline_ledger">离线台账</option>
                  <option value="import">批量导入</option>
                </select>
              </div>
            </div>

            <div class="form-row">
              <div class="form-item">
                <label>关联仪器 <span class="required">*</span></label>
                <select .value=${this.formData.instrument_id}
                        @input=${(e) => this._handleInput(e, 'instrument_id')}>
                  <option value="">-- 请选择仪器 --</option>
                  ${this.instruments.map(ins => html`
                    <option value=${ins.id}>
                      ${ins.instrument_no} - ${ins.name} [${ins.status}]
                    </option>
                  `)}
                </select>
                ${this.errors.instrument_id ? html`<div class="error">${this.errors.instrument_id}</div>` : ''}
              </div>
              <div class="form-item">
                <label>优先级</label>
                <select .value=${this.formData.priority}
                        @input=${(e) => this._handleInput(e, 'priority')}>
                  <option value="low">低</option>
                  <option value="medium">中</option>
                  <option value="high">高</option>
                  <option value="urgent">紧急</option>
                </select>
              </div>
            </div>

            <div class="form-item full-width">
              <label>维护标题 <span class="required">*</span></label>
              <input type="text" placeholder="如：气相色谱仪季度维护保养"
                     .value=${this.formData.title}
                     @input=${(e) => this._handleInput(e, 'title')}>
              ${this.errors.title ? html`<div class="error">${this.errors.title}</div>` : ''}
            </div>

            <div class="form-item full-width">
              <label>维护描述</label>
              <textarea placeholder="请详细描述维护内容、要求等..."
                        .value=${this.formData.description}
                        @input=${(e) => this._handleInput(e, 'description')}></textarea>
              <div class="hint">支持多行文本描述，建议包含维护范围、预期结果等</div>
            </div>

            <div class="section-title">👤 处理配置</div>

            <div class="form-row">
              <div class="form-item">
                <label>派发至采样员 <span class="hint">(留空为待派发)</span></label>
                <select .value=${this.formData.assignee_id}
                        @input=${(e) => this._handleInput(e, 'assignee_id')}>
                  <option value="">-- 待派发 --</option>
                  ${this.users.map(u => html`
                    <option value=${u.id}>
                      ${u.name} (${u.phone || u.email || u.username})
                    </option>
                  `)}
                </select>
              </div>
              <div class="form-item">
                <label>到期日期</label>
                <input type="date"
                       .value=${this.formData.due_date}
                       @input=${(e) => this._handleInput(e, 'due_date')}>
              </div>
            </div>

            <div class="form-item full-width">
              <label>来源单号 <span class="hint">(离线台账单号/其他系统参考号)</span></label>
              <input type="text" placeholder="如：LEDGER-2025-001"
                     .value=${this.formData.source_ref_no}
                     @input=${(e) => this._handleInput(e, 'source_ref_no')}>
            </div>

            ${this.formData.title && this.formData.instrument_id ? html`
              <div class="preview-card">
                <div class="preview-title">✅ 创建预览</div>
                <div class="preview-item">
                  <span class="label">创建人：</span>
                  <span class="value">${this.currentUser?.name || '-'}</span>
                </div>
                <div class="preview-item">
                  <span class="label">初始阶段：</span>
                  <span class="value">仪器维护阶段</span>
                </div>
                <div class="preview-item">
                  <span class="label">初始状态：</span>
                  <span class="value">${this.formData.assignee_id ? '处理中' : '待派发'}</span>
                </div>
              </div>
            ` : ''}
          </div>

          <div class="modal-footer">
            <div class="text-secondary" style="font-size: 12px; color: #999;">
              创建后将自动记录审计日志
            </div>
            <div class="btn-group">
              <button class="btn-cancel" @click=${this._close}>取消</button>
              <button class="btn-submit" ?disabled=${this.submitting} @click=${this._handleSubmit}>
                ${this.submitting ? html`<span class="loading"></span>` : ''}
                ${this.submitting ? '创建中...' : '创建维护单'}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define('create-order-modal', CreateOrderModal);
