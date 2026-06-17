import { LitElement, html, css } from 'lit';

class SupplementModal extends LitElement {
  static properties = {
    formId: { type: String },
    formNo: { type: String },
    hasDiff: { type: Boolean },
    exceptions: { type: Array },
    remark: { type: String },
    attachments: { type: Array },
    loading: { type: Boolean }
  };

  constructor() {
    super();
    this.remark = '';
    this.attachments = [];
    this.loading = false;
    this.newAttachment = { file_name: '', file_type: '', file_size: 0 };
  }

  close() {
    this.dispatchEvent(new CustomEvent('close'));
  }

  addAttachment() {
    if (!this.newAttachment.file_name.trim()) return;

    this.attachments = [...this.attachments, {
      file_name: this.newAttachment.file_name.trim(),
      file_type: this.newAttachment.file_type || 'application/octet-stream',
      file_size: this.newAttachment.file_size || 1024,
      source: 'online'
    }];

    this.newAttachment = { file_name: '', file_type: '', file_size: 0 };
  }

  removeAttachment(index) {
    this.attachments = this.attachments.filter((_, i) => i !== index);
  }

  async submit() {
    if (!this.remark.trim() && this.attachments.length === 0) {
      alert('请填写补正说明或添加附件');
      return;
    }

    this.loading = true;
    try {
      this.dispatchEvent(new CustomEvent('submit', {
        detail: {
          remark: this.remark.trim(),
          attachments: this.attachments
        }
      }));
    } finally {
      this.loading = false;
    }
  }

  render() {
    return html`
      <div class="modal-overlay" @click=${(e) => e.target === e.currentTarget && this.close()}>
        <div class="modal">
          <div class="modal-header">
            补正材料 - ${this.formNo}
            <span class="close-btn" @click=${this.close}>×</span>
          </div>

          ${this.exceptions && this.exceptions.length > 0 ? html`
            <div class="banner banner-warning">
              <span>⚠️</span>
              <div>
                <div style="font-weight: 500;">待解决异常</div>
                <ul style="margin: 4px 0 0 16px; padding: 0;">
                  ${this.exceptions.map(ex => html`<li style="font-size: 13px;">${ex.description}</li>`)}
                </ul>
              </div>
            </div>
          ` : ''}

          ${this.hasDiff ? html`
            <div class="banner banner-error">
              <span>❌</span>
              <div>
                <div style="font-weight: 500;">数据差异</div>
                <div style="font-size: 13px;">线上记录与导入来源字段不一致，提交补正后将自动标记差异已核实</div>
              </div>
            </div>
          ` : ''}

          <div class="form-item">
            <label>补正说明 <span style="color: #ff4d4f;">*</span></label>
            <textarea
              .value=${this.remark}
              @input=${(e) => this.remark = e.target.value}
              placeholder="请详细说明补正内容..."
              rows="4"
            ></textarea>
          </div>

          <div class="form-item">
            <label>补充附件</label>
            <div class="attachment-input">
              <input
                type="text"
                .value=${this.newAttachment.file_name}
                @input=${(e) => this.newAttachment.file_name = e.target.value}
                placeholder="附件文件名（如：他项权证.pdf）"
                @keydown=${(e) => e.key === 'Enter' && this.addAttachment()}
              />
              <button class="btn btn-default" @click=${this.addAttachment}>添加</button>
            </div>

            ${this.attachments.length > 0 ? html`
              <div class="attachment-list">
                ${this.attachments.map((att, index) => html`
                  <div class="attachment-item">
                    <span>📎 ${att.file_name}</span>
                    <span class="remove-btn" @click=${() => this.removeAttachment(index)}>×</span>
                  </div>
                `)}
              </div>
            ` : ''}
          </div>

          <div class="modal-footer">
            <button class="btn btn-default" @click=${this.close}>取消</button>
            <button class="btn btn-primary" @click=${this.submit} ?disabled=${this.loading}>
              ${this.loading ? '提交中...' : '提交补正'}
            </button>
          </div>

          <div class="modal-tip">
            💡 提交后系统将自动：① 标记所有异常为已解决 ② 写入处理记录 ③ 流转回待派发状态
          </div>
        </div>
      </div>
    `;
  }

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

    .modal {
      background: white;
      border-radius: 8px;
      padding: 24px;
      min-width: 500px;
      max-width: 90vw;
      max-height: 90vh;
      overflow-y: auto;
    }

    .modal-header {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .close-btn {
      font-size: 24px;
      cursor: pointer;
      color: #999;
      line-height: 1;
    }

    .close-btn:hover {
      color: #333;
    }

    .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 24px;
    }

    .modal-tip {
      margin-top: 16px;
      padding: 12px;
      background: #e6f7ff;
      border-radius: 4px;
      font-size: 13px;
      color: #1890ff;
    }

    .attachment-input {
      display: flex;
      gap: 8px;
    }

    .attachment-input input {
      flex: 1;
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 14px;
    }

    .attachment-list {
      margin-top: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .attachment-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 12px;
      background: #f5f5f5;
      border-radius: 4px;
      font-size: 14px;
    }

    .remove-btn {
      cursor: pointer;
      color: #ff4d4f;
      font-size: 18px;
      line-height: 1;
    }

    textarea {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 14px;
      resize: vertical;
    }

    textarea:focus {
      outline: none;
      border-color: #1890ff;
    }
  `;
}

customElements.define('supplement-modal', SupplementModal);
