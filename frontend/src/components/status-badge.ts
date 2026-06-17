import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { STATUS_LABELS, STATUS_COLORS } from '../types';
import type { OrderStatus } from '../types';

@customElement('status-badge')
export class StatusBadge extends LitElement {
  @property({ type: String })
  status!: OrderStatus;

  static styles = css`
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 10px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 500;
    }

    .badge-pending {
      background-color: #fef3c7;
      color: #92400e;
    }

    .badge-approved {
      background-color: #dbeafe;
      color: #1e40af;
    }

    .badge-synced {
      background-color: #d1fae5;
      color: #065f46;
    }

    .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      margin-right: 6px;
      background-color: currentColor;
    }
  `;

  render() {
    const label = STATUS_LABELS[this.status] || this.status;
    const className = `badge badge-${this.status}`;

    return html`
      <span class="${className}">
        <span class="dot"></span>
        ${label}
      </span>
    `;
  }
}
