import { LitElement, html, css } from 'lit';

const STATUS_MAP = {
  pending_audit: { label: '待审核', color: '#faad14', bg: '#fffbe6' },
  audited: { label: '审核通过', color: '#52c41a', bg: '#f6ffed' },
  synced: { label: '已同步', color: '#1890ff', bg: '#e6f7ff' },
  archived: { label: '已归档', color: '#8c8c8c', bg: '#fafafa' }
};

export function getStatusStyle(status) {
  return STATUS_MAP[status] || { label: status, color: '#999', bg: '#f5f5f5' };
}

class StatusTag extends LitElement {
  static styles = css`
    .tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
      line-height: 1.5;
    }
  `;

  static properties = {
    status: { type: String }
  };

  render() {
    const s = STATUS_MAP[this.status] || { label: this.status, color: '#999', bg: '#f5f5f5' };
    return html`<span class="tag" style="color: ${s.color}; background: ${s.bg};">${s.label}</span>`;
  }
}

customElements.define('status-tag', StatusTag);
