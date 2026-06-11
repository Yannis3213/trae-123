import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { WARNING_LABELS, WARNING_COLORS } from '../types/inspection';
import type { WarningStatus } from '../types/inspection';

@customElement('warning-badge')
export class WarningBadge extends LitElement {
  @property({ type: String })
  type!: WarningStatus;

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
    const type = this.type as WarningStatus;
    const color = WARNING_COLORS[type] || '#909399';
    const label = WARNING_LABELS[type] || this.type;
    return html`
      <span class="badge" style="background-color: ${color}">
        ${label}
      </span>
    `;
  }
}
