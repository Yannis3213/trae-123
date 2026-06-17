import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

@customElement('modal-dialog')
export class ModalDialog extends LitElement {
  @property({ type: Boolean })
  open = false;

  @property({ type: String })
  title = '';

  @state() private isVisible = false;

  updated(changedProperties: Map<string, unknown>) {
    if (changedProperties.has('open')) {
      if (this.open) {
        this.isVisible = true;
      } else {
        setTimeout(() => {
          this.isVisible = false;
        }, 200);
      }
    }
  }

  static styles = css`
    .overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      opacity: 0;
      transition: opacity 200ms ease;
    }

    .overlay.visible {
      opacity: 1;
    }

    .modal {
      background-color: white;
      border-radius: 8px;
      box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1);
      max-width: 500px;
      width: 90%;
      max-height: 80vh;
      display: flex;
      flex-direction: column;
      transform: translateY(-20px);
      transition: transform 200ms ease;
    }

    .overlay.visible .modal {
      transform: translateY(0);
    }

    .modal-header {
      padding: 16px 20px;
      border-bottom: 1px solid #f1f5f9;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .modal-title {
      font-size: 16px;
      font-weight: 600;
      color: #1e293b;
    }

    .close-btn {
      background: none;
      border: none;
      font-size: 20px;
      cursor: pointer;
      color: #64748b;
      padding: 4px;
      line-height: 1;
    }

    .close-btn:hover {
      color: #1e293b;
    }

    .modal-body {
      padding: 20px;
      overflow-y: auto;
      flex: 1;
    }

    .modal-footer {
      padding: 16px 20px;
      border-top: 1px solid #f1f5f9;
      display: flex;
      justify-content: flex-end;
      gap: 12px;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 150ms ease;
    }

    .btn-primary {
      background-color: #1e3a8a;
      color: white;
    }

    .btn-primary:hover {
      background-color: #1e40af;
    }

    .btn-secondary {
      background-color: white;
      color: #1e293b;
      border-color: #e2e8f0;
    }

    .btn-secondary:hover {
      background-color: #f1f5f9;
    }
  `;

  private handleClose() {
    this.dispatchEvent(new CustomEvent('close'));
  }

  private handleConfirm() {
    this.dispatchEvent(new CustomEvent('confirm'));
  }

  render() {
    if (!this.open && !this.isVisible) return null;

    return html`
      <div class="overlay ${this.isVisible ? 'visible' : ''}" @click=${this.handleClose}>
        <div class="modal" @click=${(e: Event) => e.stopPropagation()}>
          <div class="modal-header">
            <span class="modal-title">${this.title}</span>
            <button class="close-btn" @click=${this.handleClose}>&times;</button>
          </div>
          <div class="modal-body">
            <slot></slot>
          </div>
          <div class="modal-footer">
            <slot name="footer">
              <button class="btn btn-secondary" @click=${this.handleClose}>取消</button>
              <button class="btn btn-primary" @click=${this.handleConfirm}>确定</button>
            </slot>
          </div>
        </div>
      </div>
    `;
  }
}
