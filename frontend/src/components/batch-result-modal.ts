import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { BatchResult, BatchResultItem } from '../types/inspection';

@customElement('batch-result-modal')
export class BatchResultModal extends LitElement {
  @property({ type: Boolean })
  visible = false;

  @property({ type: Object })
  result: BatchResult | null = null;

  @property({ type: String })
  title = '批量操作结果';

  static override styles = css`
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
      border-radius: 8px;
      width: 600px;
      max-height: 80vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .modal-header {
      padding: 16px 24px;
      border-bottom: 1px solid #ebeef5;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .modal-title {
      font-size: 16px;
      font-weight: 600;
      color: #303133;
      margin: 0;
    }
    .close-btn {
      background: none;
      border: none;
      font-size: 20px;
      cursor: pointer;
      color: #909399;
    }
    .close-btn:hover {
      color: #409eff;
    }
    .modal-body {
      padding: 24px;
      overflow-y: auto;
      flex: 1;
    }
    .summary {
      display: flex;
      gap: 24px;
      margin-bottom: 20px;
      padding: 16px;
      background: #f5f7fa;
      border-radius: 6px;
    }
    .summary-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .summary-label {
      font-size: 12px;
      color: #909399;
    }
    .summary-value {
      font-size: 20px;
      font-weight: 600;
    }
    .summary-value.success {
      color: #67c23a;
    }
    .summary-value.fail {
      color: #f56c6c;
    }
    .result-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .result-item {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 12px;
      border: 1px solid #ebeef5;
      border-radius: 6px;
    }
    .result-icon {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      font-size: 12px;
      color: #fff;
    }
    .result-icon.success {
      background: #67c23a;
    }
    .result-icon.fail {
      background: #f56c6c;
    }
    .result-content {
      flex: 1;
      min-width: 0;
    }
    .result-no {
      font-weight: 500;
      color: #303133;
      margin-bottom: 4px;
    }
    .result-msg {
      font-size: 13px;
      color: #606266;
    }
    .modal-footer {
      padding: 16px 24px;
      border-top: 1px solid #ebeef5;
      display: flex;
      justify-content: flex-end;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 4px;
      border: none;
      cursor: pointer;
      font-size: 14px;
      transition: all 0.3s;
    }
    .btn-primary {
      background: #409eff;
      color: #fff;
    }
    .btn-primary:hover {
      background: #66b1ff;
    }
  `;

  override render() {
    if (!this.visible || !this.result) return '';

    return html`
      <div class="modal-overlay" @click="${this.handleOverlayClick}">
        <div class="modal-content" @click="${(e: Event) => e.stopPropagation()}">
          <div class="modal-header">
            <h3 class="modal-title">${this.title}</h3>
            <button class="close-btn" @click="${this.handleClose}">×</button>
          </div>
          <div class="modal-body">
            <div class="summary">
              <div class="summary-item">
                <span class="summary-label">总数量</span>
                <span class="summary-value">${this.result.total}</span>
              </div>
              <div class="summary-item">
                <span class="summary-label">成功</span>
                <span class="summary-value success">${this.result.successCount}</span>
              </div>
              <div class="summary-item">
                <span class="summary-label">失败</span>
                <span class="summary-value fail">${this.result.failCount}</span>
              </div>
            </div>
            <div class="result-list">
              ${this.result.results.map((item: BatchResultItem) => this.renderResultItem(item))}
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-primary" @click="${this.handleClose}">
              确定
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderResultItem(item: BatchResultItem) {
    return html`
      <div class="result-item">
        <div class="result-icon ${item.success ? 'success' : 'fail'}">
          ${item.success ? '✓' : '×'}
        </div>
        <div class="result-content">
          <div class="result-no">${item.inspectionNo}</div>
          <div class="result-msg">${item.message}</div>
        </div>
      </div>
    `;
  }

  private handleOverlayClick() {
    this.handleClose();
  }

  private handleClose() {
    this.dispatchEvent(new CustomEvent('close'));
  }
}
