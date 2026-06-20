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

  async _save() {
    try {
      const body = {
        title: this.form.title,
        copyright_material: this.form.copyright_material,
        auth_verification: this.form.auth_verification,
        usage_archive: this.form.usage_archive,
        auditor_remark: this.form.auditor_remark,
      };
      await api.updateOrder(this.orderId, body);
      this.editMode = false;
      this._load();
    } catch (err) {
      alert('保存失败: ' + err.message);
    }
  }

  async _doAction(action) {
    const needRemark = ['return', 'archive', 'submit', 'resubmit', 'process'].includes(action);
    const remark = needRemark ? (prompt(`请输入${action === 'return' ? '退回' : action === 'archive' ? '归档' : action === 'process' ? '办理' : '提交'}备注（可选）：`, '') || '') : '';
    try {
      await api.actionOrder(this.orderId, action, {
        title: this.form.title,
        copyright_material: this.form.copyright_material,
        auth_verification: this.form.auth_verification,
        usage_archive: this.form.usage_archive,
        auditor_remark: remark || this.form.auditor_remark,
      });
      this.editMode = false;
      this._load();
    } catch (err) {
      alert('操作失败: ' + err.message);
    }
  }

  get _actions() {
    const role = this.user.role;
    const status = this.order?.status;
    const acts = [];
    if (role === '登记员') {
      if (status === '草稿') {
        acts.push({ key: 'save', label: '保存补正', cls: '' });
        acts.push({ key: 'submit', label: '提交复核', cls: 'primary' });
      }
    }
    if (role === '审核主管') {
      if (status === '待复核') {
        acts.push({ key: 'save', label: '保存办理信息', cls: '' });
        acts.push({ key: 'return', label: '退回补正', cls: 'warning' });
        acts.push({ key: 'process', label: '办理完成（转复核负责人）', cls: 'success' });
      }
    }
    if (role === '复核负责人') {
      if (status === '待复核') {
        acts.push({ key: 'save', label: '保存复核意见', cls: '' });
        acts.push({ key: 'archive', label: '复核并归档', cls: 'success' });
      }
    }
    return acts;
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
    if (!this.order) return html`<div class="empty">${this.loading ? '加载中...' : '数据不存在'}</div>`;
    const isArchived = this.order.status === '已归档';
    const canEdit = !isArchived && this._actions.length > 0;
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
        <div style="display:flex;gap:10px;align-items:center;margin-bottom:20px;">
          <div style="flex:1;color:#6b7280;font-size:13px;">
            当前处理人：<strong>${this.order.current_handler || '-'}</strong>
            &nbsp;&nbsp; 创建人：${this.order.created_by}
            &nbsp;&nbsp; 更新时间：${this.order.updated_at}
          </div>
          ${canEdit ? html`
            ${this.editMode ? html`
              <button @click=${this._toggleEdit}>取消编辑</button>
              ${this._actions.map(a => html`
                <button class="${a.cls}" @click=${a.key === 'save' ? this._save : () => this._doAction(a.key)}>${a.label}</button>
              `)}
            ` : html`
              <button class="primary" @click=${this._toggleEdit}>编辑并处理</button>
            `}
          ` : isArchived ? html`
            <span style="color:#065f46;font-weight:500;">已归档，不可修改</span>
          ` : ''}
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
