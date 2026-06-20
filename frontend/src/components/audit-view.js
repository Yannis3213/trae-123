import { LitElement, html } from 'lit';
import { api } from '../api.js';

class AuditView extends LitElement {
  static properties = {
    user: { type: Object },
    trails: { type: Array },
    loading: { type: Boolean },
  };

  constructor() {
    super();
    this.trails = [];
    this.loading = false;
  }

  connectedCallback() {
    super.connectedCallback();
    this._load();
  }

  async _load() {
    this.loading = true;
    try {
      this.trails = await api.listAuditTrails();
    } catch (_) { this.trails = []; }
    finally { this.loading = false; }
  }

  _back() {
    window.dispatchEvent(new CustomEvent('mo-navigate', { detail: { view: 'orders' } }));
  }

  _goOrder(id) {
    window.dispatchEvent(new CustomEvent('mo-navigate', { detail: { view: 'detail', orderId: id } }));
  }

  createRenderRoot() { return this; }

  render() {
    return html`
      <div style="margin-bottom:16px;">
        <button class="ghost" @click=${this._back}>← 返回列表</button>
      </div>
      <div class="page-title">审计轨迹（全局）</div>
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div style="color:#6b7280;font-size:13px;">按时间倒序展示最近 200 条操作记录</div>
          <button @click=${this._load}>刷新</button>
        </div>
        ${this.loading ? html`<div class="empty">加载中...</div>` :
          this.trails.length === 0 ? html`<div class="empty">暂无记录</div>` : html`
          <table class="data-table">
            <thead><tr>
              <th>时间</th>
              <th>申请单号</th>
              <th>操作</th>
              <th>状态变更</th>
              <th>操作人</th>
              <th>角色</th>
              <th>备注</th>
              <th>操作</th>
            </tr></thead>
            <tbody>
              ${this.trails.map(t => html`
                <tr>
                  <td style="white-space:nowrap;">${t.created_at}</td>
                  <td><strong>${t.order_no}</strong></td>
                  <td>${t.action}</td>
                  <td>
                    ${t.from_status ? html`<span class="status-tag ${t.from_status}">${t.from_status}</span> → ` : ''}
                    ${t.to_status ? html`<span class="status-tag ${t.to_status}">${t.to_status}</span>` : '-'}
                  </td>
                  <td>${t.operator}</td>
                  <td><span class="pill">${t.operator_role}</span></td>
                  <td style="max-width:260px;">${t.remark || '-'}</td>
                  <td><button class="ghost" @click=${() => this._goOrder(t.order_id)}>查看申请单</button></td>
                </tr>
              `)}
            </tbody>
          </table>
        `}
      </div>
    `;
  }
}
customElements.define('audit-view', AuditView);
