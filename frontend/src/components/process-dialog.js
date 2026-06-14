import { LitElement, html, css } from 'lit';
import { api, STATUS_MAP, ROLES } from '../api.js';

export class ProcessDialog extends LitElement {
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
    .info-box {
      padding: 10px 12px;
      background: #e6f7ff;
      border: 1px solid #91d5ff;
      border-radius: 4px;
      margin-bottom: 16px;
      font-size: 13px;
      color: #0050b3;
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
    .btn-primary {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }
    .btn-primary:hover { background: #40a9ff; }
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
      result: '',
      remark: '',
      correctionReason: '',
      previousHandlerResult: '',
      budgetCheckResult: '',
      salaryAdjustmentRemark: '',
      confirmationRemark: '',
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
    const role = this.currentUser?.role;
    const status = this.transfer?.status;

    if (status === 'returned') {
      if (!this.formData.correctionReason) {
        this.errorMessage = '请填写补正原因';
        return;
      }
      if (!this.formData.previousHandlerResult) {
        this.errorMessage = '请附上上一处理人的结果';
        return;
      }
    }

    if (status === 'approved' && role === 'compensation') {
      if (!this.formData.budgetCheckResult) {
        this.errorMessage = '请填写预算校验结果';
        return;
      }
      if (!this.formData.salaryAdjustmentRemark) {
        this.errorMessage = '请填写薪酬调整说明';
        return;
      }
    }

    this.submitting = true;
    try {
      const data = {
        ...this.formData,
        version: this.transfer.version,
      };

      const result = await api.processTransfer(this.transfer.id, data, this.transfer.version);

      alert(`处理成功！状态已流转为「${result.statusText}」`);
      this.dispatchEvent(new CustomEvent('success'));
    } catch (error) {
      this.errorMessage = error.message || '处理失败，请重试';
    } finally {
      this.submitting = false;
    }
  }

  getActionTitle() {
    const role = this.currentUser?.role;
    const status = this.transfer?.status;
    if (status === 'returned') return '重新提交申请';
    if (role === 'personnel') return '审核通过';
    if (role === 'compensation') return '预算校验通过';
    if (role === 'hrbp') return '最终确认同步';
    return '处理申请';
  }

  render() {
    const t = this.transfer;
    const role = this.currentUser?.role;
    const status = t?.status;

    return html`
      <div class="dialog" @click=${(e) => e.stopPropagation()}>
        <div class="dialog-header">
          <div class="dialog-title">${this.getActionTitle()}</div>
          <button class="close-btn" @click=${this.handleClose}>×</button>
        </div>
        <div class="dialog-body">
          <div class="info-box">
            <strong>${t?.employeeName}</strong> (${t?.employeeId})<br />
            当前状态：${STATUS_MAP[status]?.name || status}
          </div>

          ${this.errorMessage
            ? html`<div class="error-message">${this.errorMessage}</div>`
            : ''}

          ${status === 'returned'
            ? html`
                <div class="form-group">
                  <label class="form-label required">补正原因</label>
                  <textarea
                    class="form-textarea"
                    name="correctionReason"
                    .value=${this.formData.correctionReason}
                    @input=${this.handleInput}
                    placeholder="请说明已补正的内容和修改说明"
                  ></textarea>
                </div>
                <div class="form-group">
                  <label class="form-label required">上一处理人结果</label>
                  <textarea
                    class="form-textarea"
                    name="previousHandlerResult"
                    .value=${this.formData.previousHandlerResult}
                    placeholder="请附上上一处理人的处理结果和意见"
                    @input=${this.handleInput}
                  ></textarea>
                </div>
              `
            : ''}

          ${status === 'approved' && role === 'compensation'
            ? html`
                <div style="background:#e6f4ff;border:1px solid #91caff;padding:8px 12px;border-radius:4px;margin-bottom:16px;color:#0958d9;font-size:13px;">
                  ℹ️ 提交后状态仍为「审核通过」，薪酬校验结果会记录到审计中，最终同步由 HRBP 负责人完成。
                </div>
                <div class="form-group">
                  <label class="form-label required">预算校验结果</label>
                  <select
                    class="form-select"
                    name="budgetCheckResult"
                    .value=${this.formData.budgetCheckResult}
                    @change=${this.handleInput}
                  >
                    <option value="">请选择</option>
                    <option value="预算内">预算内</option>
                    <option value="预算外-已审批">预算外-已审批</option>
                    <option value="预算外-待审批">预算外-待审批</option>
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label required">薪酬调整说明</label>
                  <textarea
                    class="form-textarea"
                    name="salaryAdjustmentRemark"
                    .value=${this.formData.salaryAdjustmentRemark}
                    placeholder="请说明薪酬调整的依据和标准"
                    @input=${this.handleInput}
                  ></textarea>
                </div>
              `
            : ''}

          ${status === 'approved' && role === 'hrbp'
            ? html`
                <div style="background:#f6ffed;border:1px solid #b7eb8f;padding:8px 12px;border-radius:4px;margin-bottom:16px;color:#389e0d;font-size:13px;">
                  ✅ 确认后将完成最终同步，异动状态变更为「已同步」。
                  ${this.transfer?.budgetCheckResult
                    ? html`<div style="margin-top:4px;">预算校验结果：<b>${this.transfer.budgetCheckResult}</b></div>`
                    : ''}
                </div>
                <div class="form-group">
                  <label class="form-label">生效确认备注</label>
                  <textarea
                    class="form-textarea"
                    name="confirmationRemark"
                    .value=${this.formData.confirmationRemark}
                    placeholder="请填写最终确认意见，确认后异动将同步生效"
                    @input=${this.handleInput}
                  ></textarea>
                </div>
              `
            : ''}

          <div class="form-group">
            <label class="form-label">处理结果</label>
            <input
              type="text"
              class="form-input"
              name="result"
              .value=${this.formData.result}
              placeholder="如：同意、材料齐全、符合规定等"
              @input=${this.handleInput}
            />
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
          <button class="btn btn-primary" @click=${this.handleSubmit} ?disabled=${this.submitting}>
            ${this.submitting ? '处理中...' : '确认提交'}
          </button>
        </div>
      </div>
    `;
  }
}

customElements.define('process-dialog', ProcessDialog);
