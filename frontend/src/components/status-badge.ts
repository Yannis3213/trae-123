import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { STATUS_LABELS, STATUS_COLORS } from '../types/inspection';
import type { InspectionStatus } from '../types/inspection';

@customElement('status-badge')
export class StatusBadge extends LitElement {
  @property({ type: String })
  status!: InspectionStatus;

  static override styles = css`
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 500;
      color: #fff;
      line-height: 1.5;
    }
  `;

  override render() {
    const status = this.status as InspectionStatus;
    const color = STATUS_COLORS[status] || '#909399';
    const label = STATUS_LABELS[status] || this.status;
    return html`
      <span class="badge" style="background-color: ${color}">
        ${label}
      </span>
    `;
  }
}
