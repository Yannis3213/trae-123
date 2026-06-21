import { LitElement, html } from 'lit';
import { api } from '../api.js';

class OrderDetail extends LitElement {
  static properties = {
    user: { type: Object },
    orderId: { type: Number },
    order: { type: Object },
    loading: { type: Boolean },
    editMode: { type: Boolean },
    form: { type: Object },
  };

  constructor() {
    super();
    this.order = null;
    this.loading = false;
    this.editMode = false;
    this.form = {};
  }

  connectedCallback() {
    super.connectedCallback();
    this._load();
  }

  updated(changed) {
    if (changed.has('orderId') && this.orderId) this._load();
  }

  async _load() {
    this.loading = true;
    this.editMode = false;
    try {
      this.order = await api.getOrder(this.orderId);
      this.form = { ...this.order };
    } catch (err) {
      alert('加载失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  _back() {
    window.dispatchEvent(new CustomEvent('mo-navigate', { detail: { view: 'orders' } }));
  }

  _toggleEdit() {
    this.editMode = !this.editMode;
    if (!this.editMode) this.form = { ...this.order };
  }

  async _doAction(actionKey) {
    const actionMeta = (this.order.available_actions || []).find(a => a.key === actionKey);
    if (!actionMeta) return;
    const needRemark = ['return', 'archive', 'submit', 'resubmit', 'process'].includes(actionKey);
    const remark = needRemark
      ? (prompt(`【${actionMeta.label}】请输入备注（可选）：`, '') || '')
      : '';
    this.loading = true;
    try {
      const body = {
        title: this.form.title,
        copyright_material: this.form.copyright_material,
        auth_verification: this.form.auth_verification,
        usage_archive: this.form.usage_archive,
        auditor_remark: remark || this.form.auditor_remark,
      };
      if (actionKey === 'save') {
        this.order = await api.updateOrder(this.orderId, body);
      } else {
        this.order = await api.actionOrder(this.orderId, actionKey, body);
      }
      this.form = { ...this.order };
      this.editMode = false;
    } catch (err) {
      alert('操作失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  get _actions() {
    if (!this.order) return [];
    return this.order.available_actions || [];
  }

  get _canEdit() {
    return this.order && this.order.can_edit;
  }

  _actionClass(key) {
    const role = this.user?.role;
    if (key === 'submit' || key === 'resubmit') return 'primary';
    if (key === 'process' || key === 'archive') return 'success';
    if (key === 'return') return 'warning';
    return '';
  }

  _renderField(label, key, type = 'text') {
    if (this.editMode) {
      if (type === 'textarea') {
        return html`
          <div class="detail-row">
            <div class="label">${label}</div>
            <div class="value">
              <textarea .value=${this.form[key] || ''}
                        @input=${(e) => this.form = { ...this.form, [key]: e.target.value }}></textarea>
            </div>
          </div>
        `;
      }
      return html`
        <div class="detail-row">
          <div class="label">${label}</div>
          <div class="value">
            <input .value=${this.form[key] || ''}
                   @input=${(e) => this.form = { ...this.form, [key]: e.target.value }} />
          </div>
        </div>
      `;
    }
    return html`
      <div class="detail-row">
        <div class="label">${label}</div>
        <div class="value">${this.order?.[key] || '<span style="color:#9ca3af">未填写</span>'}</div>
      </div>
    `;
  }

  createRenderRoot() { return this; }

  render() {
    if (!this.order) return html`<div class="empty">${this.loading ? '加载中...' : '数据不存在或无权查看'}</div>`;
    const isArchived = this.order.status === '已归档';
    return html`
      <div style="margin-bottom:16px;">
        <button class="ghost" @click=${this._back}>← 返回列表</button>
      </div>
      <div class="page-title">
        素材申请单详情 · ${this.order.order_no}
        <span class="status-tag ${this.order.status}" style="margin-left:12px;">${this.order.status}</span>
        <span class="pill" style="margin-left:8px;">v${this.order.version}</span>
      </div>

      <div class="card">
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:20px;">
          <div style="flex:1;color:#6b7280;font-size:13px;">
            当前处理人：<strong>${this.order.current_handler || '-'}</strong>
            &nbsp;&nbsp; 创建人：${this.order.created_by}
            &nbsp;&nbsp; 更新时间：${this.order.updated_at}
          </div>
          ${this._canEdit ? html`
            ${this.editMode ? html`
              <button @click=${this._toggleEdit}>取消编辑</button>
              ${this._actions.map(a => html`
                <button class="${this._actionClass(a.key)}" @click=${() => this._doAction(a.key)}>${a.label}</button>
              `)}
            ` : html`
              <button class="primary" @click=${this._toggleEdit}>编辑并处理</button>
            `}
          ` : isArchived ? html`
            <span style="color:#065f46;font-weight:500;">已归档，不可修改</span>
          ` : html`
            <span style="color:#9ca3af;font-size:13px;">当前角色对该申请单无操作权限</span>
          `}
        </div>

        <div class="detail-section">
          <h3>基础信息</h3>
          ${this._renderField('申请单号', 'order_no')}
          ${this._renderField('标题', 'title')}
        </div>

        <div class="detail-section">
          <h3>办理主线（版权素材 → 授权核验 → 使用归档）</h3>
          ${this._renderField('版权素材', 'copyright_material')}
          ${this._renderField('授权核验', 'auth_verification')}
          ${this._renderField('使用归档', 'usage_archive', 'textarea')}
        </div>

        <div class="detail-section">
          <h3>审核备注</h3>
          ${this._renderField('审计/审核备注', 'auditor_remark', 'textarea')}
        </div>

        ${this._canEdit && !this.editMode ? html`
          <div style="margin-top:16px;padding:12px;background:#f9fafb;border-radius:6px;font-size:13px;color:#374151;">
            <strong>您可执行的操作：</strong>
            ${this._actions.map(a => html`<span class="pill" style="margin-left:6px;">${a.label}</span>`)}
          </div>
        ` : ''}
      </div>

      <div class="card">
        <h3 style="margin-bottom:12px;">审计轨迹</h3>
        <ul class="audit-trail">
          ${(this.order.audit_trails || []).map(t => html`
            <li>
              <div>
                <span class="trail-time">${t.created_at}</span>
                <span class="trail-action">${t.action}</span>
                <span class="pill">${t.operator_role}</span>
                <span style="color:#6b7280;">${t.operator}</span>
              </div>
              <div class="trail-status">
                ${t.from_status ? html`<span class="status-tag ${t.from_status}">${t.from_status}</span> → ` : ''}
                ${t.to_status ? html`<span class="status-tag ${t.to_status}">${t.to_status}</span>` : ''}
                ${t.remark ? html`<span style="margin-left:8px;color:#374151;">· ${t.remark}</span>` : ''}
              </div>
            </li>
          `)}
        </ul>
      </div>
    `;
  }
}
customElements.define('order-detail', OrderDetail);
