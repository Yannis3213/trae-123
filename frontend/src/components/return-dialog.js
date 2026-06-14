import { LitElement, html, css } from 'lit';
import { api, STATUS_MAP, ROLES } from '../api.js';

export class ReturnDialog extends LitElement {
  static styles = css`
    :host {
      display: block;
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
    .dialog {
      background: #fff;
      border-radius: 8px;
      width: 90%;
      max-width: 500px;
      max-height: 90vh;
      overflow-y: auto;
      box-shadow: 0 4px 30px rgba(0, 0, 0, 0.3);
    }
    .dialog-header {
      padding: 16px 20px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .dialog-title {
      font-size: 16px;
      font-weight: 600;
      color: #262626;
    }
    .close-btn {
      background: none;
      border: none;
      font-size: 20px;
      cursor: pointer;
      color: #8c8c8c;
      padding: 4px 8px;
      border-radius: 4px;
    }
    .close-btn:hover {
      background: #f5f5f5;
      color: #595959;
    }
    .dialog-body {
      padding: 20px;
    }
    .form-group {
      margin-bottom: 16px;
    }
    .form-label {
      display: block;
      font-size: 13px;
      color: #595959;
      margin-bottom: 6px;
    }
    .form-label.required::after {
      content: ' *';
      color: #f5222d;
    }
    .form-input,
    .form-textarea,
    .form-select {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 14px;
      box-sizing: border-box;
      font-family: inherit;
    }
    .form-input:focus,
    .form-textarea:focus,
    .form-select:focus {
      border-color: #1890ff;
      outline: none;
    }
    .form-textarea {
      min-height: 80px;
      resize: vertical;
    }
    .hint {
      font-size: 12px;
      color: #8c8c8c;
      margin-top: 4px;
    }
    .hint.error {
      color: #f5222d;
    }
    .warning-box {
      padding: 10px 12px;
      background: #fffbe6;
      border: 1px solid #ffe58f;
      border-radius: 4px;
      margin-bottom: 16px;
      font-size: 13px;
      color: #d46b08;
    }
    .dialog-footer {
      padding: 12px 20px;
      border-top: 1px solid #f0f0f0;
      display: flex;
      gap: 8px;
      justify-content: flex-end;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 4px;
      font-size: 13px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.2s;
    }
    .btn-danger {
      background: #f5222d;
      color: #fff;
      border-color: #f5222d;
    }
    .btn-danger:hover { background: #ff4d4f; }
    .btn-default {
      background: #fff;
      color: #595959;
      border-color: #d9d9d9;
    }
    .btn-default:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .error-message {
      padding: 10px 12px;
      background: #fff1f0;
      border: 1px solid #ffa39e;
      border-radius: 4px;
      color: #cf1322;
      font-size: 13px;
      margin-bottom: 16px;
    }
  `;

  static properties = {
    transfer: { type: Object },
    currentUser: { type: Object },
    formData: { type: Object },
    submitting: { type: Boolean },
    errorMessage: { type: String },
  };

  constructor() {
    super();
    this.formData = {
      returnReason: '',
      correctionRequirement: '',
      remark: '',
    };
    this.submitting = false;
    this.errorMessage = '';
  }

  handleClose() {
    if (!this.submitting) {
      this.dispatchEvent(new CustomEvent('close'));
    }
  }

  handleInput(e) {
    const { name, value } = e.target;
    this.formData = {
      ...this.formData,
      [name]: value,
    };
    this.errorMessage = '';
  }

  async handleSubmit() {
    this.errorMessage = '';

    if (!this.formData.returnReason) {
      this.errorMessage = '请填写退回原因';
      return;
    }
    if (!this.formData.correctionRequirement) {
      this.errorMessage = '请填写补正要求';
      return;
    }

    this.submitting = true;
    try {
      const data = {
        ...this.formData,
        version: this.transfer.version,
      };

      await api.returnTransfer(this.transfer.id, data, this.transfer.version);

      alert('退回成功！申请已被退回，请补正后重新提交。');
      this.dispatchEvent(new CustomEvent('success'));
    } catch (error) {
      this.errorMessage = error.message || '退回失败，请重试';
    } finally {
      this.submitting = false;
    }
  }

  render() {
    const t = this.transfer;
    const status = t?.status;

    return html`
      <div class="dialog" @click=${(e) => e.stopPropagation()}>
        <div class="dialog-header">
          <div class="dialog-title">退回申请</div>
          <button class="close-btn" @click=${this.handleClose}>×</button>
        </div>
        <div class="dialog-body">
          <div class="warning-box">
            <strong>⚠️ 退回操作确认</strong><br />
            员工：${t?.employeeName} (${t?.employeeId})<br />
            当前状态：${STATUS_MAP[status]?.name || status}<br />
            退回后将返回至上一处理阶段，需补正后重新提交。
          </div>

          ${this.errorMessage
            ? html`<div class="error-message">${this.errorMessage}</div>`
            : ''}

          <div class="form-group">
            <label class="form-label required">退回原因</label>
            <textarea
              class="form-textarea"
              name="returnReason"
              .value=${this.formData.returnReason}
              @input=${this.handleInput}
              placeholder="请详细说明退回的具体原因，如：材料不齐全、信息有误、不符合规定等"
            ></textarea>
          </div>

          <div class="form-group">
            <label class="form-label required">补正要求</label>
            <textarea
              class="form-textarea"
              name="correctionRequirement"
              .value=${this.formData.correctionRequirement}
              placeholder="请明确说明需要补正的具体内容和要求，便于申请人修改"
              @input=${this.handleInput}
            ></textarea>
          </div>

          <div class="form-group">
            <label class="form-label">备注</label>
            <textarea
              class="form-textarea"
              name="remark"
              .value=${this.formData.remark}
              placeholder="其他需要说明的内容（可选）"
              @input=${this.handleInput}
            ></textarea>
          </div>
        </div>
        <div class="dialog-footer">
          <button class="btn btn-default" @click=${this.handleClose} ?disabled=${this.submitting}>
            取消
          </button>
          <button class="btn btn-danger" @click=${this.handleSubmit} ?disabled=${this.submitting}>
            ${this.submitting ? '提交中...' : '确认退回'}
          </button>
        </div>
      </div>
    `;
  }
}

customElements.define('return-dialog', ReturnDialog);
