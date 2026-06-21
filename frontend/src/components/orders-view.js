import { LitElement, html } from 'lit';
import { api } from '../api.js';

class OrdersView extends LitElement {
  static properties = {
    user: { type: Object },
    orders: { type: Array },
    visibleStatuses: { type: Array },
    status: { type: String },
    keyword: { type: String },
    selected: { type: Object },
    loading: { type: Boolean },
    showCreate: { type: Boolean },
    createForm: { type: Object },
    batchResult: { type: Object },
  };

  constructor() {
    super();
    this.orders = [];
    this.visibleStatuses = [];
    this.status = '';
    this.keyword = '';
    this.selected = {};
    this.loading = false;
    this.showCreate = false;
    this.createForm = {};
    this.batchResult = null;
  }

  connectedCallback() {
    super.connectedCallback();
    this._load();
  }

  async _load() {
    this.loading = true;
    try {
      const res = await api.listOrders({ status: this.status, keyword: this.keyword });
      this.orders = res.list || [];
      this.visibleStatuses = res.visible_statuses || [];
    } catch (err) {
      alert('加载失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  _navigate(view, orderId) {
    window.dispatchEvent(new CustomEvent('mo-navigate', { detail: { view, orderId } }));
  }

  _toggleSelect(id) {
    const s = { ...this.selected };
    if (s[id]) delete s[id]; else s[id] = true;
    this.selected = s;
  }

  _toggleAll() {
    const editable = this.orders.filter(o => o.can_edit);
    const allSelected = editable.every(o => this.selected[o.id]);
    const s = { ...this.selected };
    if (allSelected) {
      editable.forEach(o => delete s[o.id]);
    } else {
      editable.forEach(o => s[o.id] = true);
    }
    this.selected = s;
  }

  get _selectedIds() {
    return Object.keys(this.selected).map(Number);
  }

  get _availableBatchActions() {
    const role = this.user.role;
    const selectedOrders = this.orders.filter(o => this.selected[o.id]);
    if (selectedOrders.length === 0) return [];
    const actionMap = {};
    selectedOrders.forEach(o => {
      (o.available_actions || []).forEach(a => {
        if (!actionMap[a.key]) {
          actionMap[a.key] = { key: a.key, label: a.label, count: 0 };
        }
        actionMap[a.key].count += 1;
      });
    });
    const list = Object.values(actionMap).filter(a => a.count === selectedOrders.length);
    const ordered = [];
    if (role === '登记员') {
      if (actionMap.submit) ordered.push({ ...actionMap.submit, cls: 'primary' });
      if (actionMap.resubmit) ordered.push({ ...actionMap.resubmit, cls: 'primary' });
      if (actionMap.save) ordered.push({ ...actionMap.save, cls: '' });
    } else if (role === '审核主管') {
      if (actionMap.process) ordered.push({ ...actionMap.process, cls: 'success' });
      if (actionMap.return) ordered.push({ ...actionMap.return, cls: 'warning' });
      if (actionMap.save) ordered.push({ ...actionMap.save, cls: '' });
    } else if (role === '复核负责人') {
      if (actionMap.archive) ordered.push({ ...actionMap.archive, cls: 'success' });
      if (actionMap.save) ordered.push({ ...actionMap.save, cls: '' });
    }
    return ordered;
  }

  async _batchAction(action) {
    const ids = this._selectedIds;
    if (ids.length === 0) { alert('请先勾选要处理的申请单'); return; }
    const remark = prompt('批量操作备注（可选）：', '');
    this.loading = true;
    try {
      const res = await api.batchAction({ ids, action, remark });
      this.batchResult = res;
      this.selected = {};
      this._load();
    } catch (err) {
      alert('操作失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  async _submitCreate() {
    const f = this.createForm;
    if (!f.order_no || !f.title) { alert('请填写申请单号和标题'); return; }
    try {
      await api.createOrder(f);
      this.showCreate = false;
      this.createForm = {};
      this._load();
    } catch (err) {
      alert('新建失败: ' + err.message);
    }
  }

  _statusOptions() {
    return this.visibleStatuses || [];
  }

  _primaryAction(order) {
    const acts = order.available_actions || [];
    if (acts.length === 0) return null;
    const role = this.user.role;
    const priority =
      role === '登记员' ? ['submit', 'resubmit', 'save'] :
      role === '审核主管' ? ['process', 'return', 'save'] :
      role === '复核负责人' ? ['archive', 'save'] : [];
    for (const k of priority) {
      const found = acts.find(a => a.key === k);
      if (found) return found;
    }
    return acts[0];
  }

  createRenderRoot() { return this; }

  render() {
    const selectedCount = this._selectedIds.length;
    const batchActions = this._availableBatchActions;
    return html`
      <div class="page-title">素材申请单列表</div>
      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <input placeholder="搜索申请单号/标题" .value=${this.keyword}
                   @input=${(e) => { this.keyword = e.target.value; }}
                   @change=${() => this._load()} />
            <select .value=${this.status} @change=${(e) => { this.status = e.target.value; this._load(); }}>
              <option value="">全部状态（按身份：${this.user.role}）</option>
              ${this._statusOptions().map(s => html`<option value=${s}>${s}</option>`)}
            </select>
            <button @click=${() => this._load()}>查询</button>
            <button @click=${() => { this.status = ''; this.keyword = ''; this._load(); }}>重置</button>
          </div>
          <div class="spacer"></div>
          ${this.user.role === '登记员' ? html`
            <button class="primary" @click=${() => this.showCreate = true}>新建申请单</button>
            <button class="primary" @click=${() => this._navigate('import')}>批量导入</button>
          ` : ''}
          <button @click=${() => this._navigate('audit')}>审计轨迹</button>
        </div>

        ${selectedCount > 0 ? html`
          <div style="padding:10px 12px;background:#eff6ff;border-radius:6px;margin-bottom:12px;">
            已选中 <strong>${selectedCount}</strong> 条：
            ${batchActions.length > 0 ? batchActions.map(a => html`
              <button class="${a.cls}" style="margin-left:8px;" @click=${() => this._batchAction(a.key)}>${a.label}</button>
            `) : html`<span style="margin-left:8px;color:#6b7280;">所选申请单无共同可执行的批量动作</span>`}
            <button class="ghost" @click=${() => this.selected = {}}>取消选择</button>
          </div>
        ` : ''}

        ${this.batchResult ? html`
          <div class="card" style="background:#f9fafb;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <strong>批量操作结果</strong>
              <button class="ghost" @click=${() => this.batchResult = null}>关闭</button>
            </div>
            <div style="font-size:13px;margin-bottom:10px;">
              共 ${this.batchResult.total} 条，成功 ${this.batchResult.success}，失败 ${this.batchResult.failed}
            </div>
            <table class="data-table">
              <thead><tr><th>申请单号</th><th>结果</th><th>消息</th></tr></thead>
              <tbody>
                ${this.batchResult.results.map(r => html`
                  <tr>
                    <td>${r.order_no}</td>
                    <td><span class="result-tag ${r.success ? 'success' : 'failed'}">${r.success ? '成功' : '失败'}</span></td>
                    <td>${r.message}</td>
                  </tr>
                `)}
              </tbody>
            </table>
          </div>
        ` : ''}

        ${this.loading ? html`<div class="empty">加载中...</div>` :
          this.orders.length === 0 ? html`<div class="empty">暂无数据（当前角色可见状态：${(this.visibleStatuses || []).join('、') || '无'}）</div>` : html`
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:40px;"><input type="checkbox"
                    ?checked=${this.orders.filter(o => o.can_edit).every(o => this.selected[o.id]) && this.orders.some(o => o.can_edit)}
                    @change=${this._toggleAll} /></th>
                <th>申请单号</th>
                <th>标题</th>
                <th>状态</th>
                <th>当前处理人</th>
                <th>版本</th>
                <th>审计备注</th>
                <th>我的权限</th>
                <th>更新时间</th>
                <th style="width:160px;">操作</th>
              </tr>
            </thead>
            <tbody>
              ${this.orders.map(o => {
                const primary = this._primaryAction(o);
                return html`
                <tr>
                  <td><input type="checkbox" ?disabled=${!o.can_edit}
                        ?checked=${!!this.selected[o.id]}
                        @change=${() => this._toggleSelect(o.id)} /></td>
                  <td><strong>${o.order_no}</strong></td>
                  <td>${o.title}</td>
                  <td><span class="status-tag ${o.status}">${o.status}</span></td>
                  <td>${o.current_handler || '-'}</td>
                  <td>v${o.version}</td>
                  <td style="max-width:240px;overflow:hidden;text-overflow:ellipsis;">${o.auditor_remark || '-'}</td>
                  <td>
                    ${o.can_edit ? html`
                      ${(o.available_actions || []).map(a => html`<span class="pill">${a.label}</span>`)}
                    ` : html`<span style="color:#9ca3af;font-size:12px;">不可操作</span>`}
                  </td>
                  <td style="white-space:nowrap;">${o.updated_at}</td>
                  <td>
                    <button class="ghost" @click=${() => this._navigate('detail', o.id)}>
                      ${o.can_edit ? '查看/处理' : '查看详情'}
                    </button>
                  </td>
                </tr>
              `})}
            </tbody>
          </table>
        `}
      </div>

      ${this.showCreate ? html`
        <div class="modal-mask" @click=${(e) => { if (e.target === e.currentTarget) this.showCreate = false; }}>
          <div class="modal">
            <div class="modal-header">
              <span>新建素材申请单</span>
              <button class="ghost" @click=${() => this.showCreate = false}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-grid">
                <div>
                  <label>申请单号 *</label>
                  <input .value=${this.createForm.order_no || ''}
                         @input=${(e) => this.createForm = { ...this.createForm, order_no: e.target.value }} />
                </div>
                <div>
                  <label>标题 *</label>
                  <input .value=${this.createForm.title || ''}
                         @input=${(e) => this.createForm = { ...this.createForm, title: e.target.value }} />
                </div>
                <div>
                  <label>版权素材</label>
                  <input .value=${this.createForm.copyright_material || ''}
                         @input=${(e) => this.createForm = { ...this.createForm, copyright_material: e.target.value }} />
                </div>
                <div>
                  <label>授权核验</label>
                  <input .value=${this.createForm.auth_verification || ''}
                         @input=${(e) => this.createForm = { ...this.createForm, auth_verification: e.target.value }} />
                </div>
                <div class="full">
                  <label>使用归档</label>
                  <textarea .value=${this.createForm.usage_archive || ''}
                            @input=${(e) => this.createForm = { ...this.createForm, usage_archive: e.target.value }}></textarea>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button @click=${() => this.showCreate = false}>取消</button>
              <button class="primary" @click=${this._submitCreate}>保存为草稿</button>
            </div>
          </div>
        </div>
      ` : ''}
    `;
  }
}
customElements.define('orders-view', OrdersView);
