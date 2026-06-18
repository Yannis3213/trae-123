import { LitElement, html } from 'lit';
import { api, getUser } from '../api.js';

function fmtDT(d) {
  if (!d) return '';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  const pad = n => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

class OrdersPage extends LitElement {
  static properties = {
    user: { type: Object },
    stats: { type: Object },
    items: { type: Array },
    total: { type: Number },
    page: { type: Number },
    pageSize: { type: Number },
    scope: { type: String },
    keyword: { type: String },
    status: { type: String },
    exceptionType: { type: String },
    warning: { type: String },
    exceptionTypes: { type: Array },
    statuses: { type: Array },
    registrars: { type: Array },
    selectedIds: { type: Object },
    batchAction: { type: String },
    batchTargetId: { type: Number },
    batchRemark: { type: String },
    batchResult: { type: Object },
    showCreate: { type: Boolean },
    loading: { type: Boolean },
  };

  constructor() {
    super();
    this.user = getUser();
    this.stats = null;
    this.items = [];
    this.total = 0;
    this.page = 1;
    this.pageSize = 10;
    this.scope = this.defaultScope();
    this.keyword = '';
    this.status = '';
    this.exceptionType = '';
    this.warning = '';
    this.exceptionTypes = [];
    this.statuses = [];
    this.registrars = [];
    this.selectedIds = new Set();
    this.batchAction = '';
    this.batchTargetId = 0;
    this.batchRemark = '';
    this.batchResult = null;
    this.showCreate = false;
    this.loading = false;
  }

  defaultScope() {
    if (!this.user) return 'all';
    if (this.user.role === 'registrar') return 'my_pending';
    if (this.user.role === 'supervisor') return 'my_pending';
    return 'all';
  }

  async firstUpdated() {
    await this.loadMeta();
    await this.refresh();
  }

  async loadMeta() {
    try {
      const [et, st, reg] = await Promise.all([
        api.exceptionTypes(),
        api.statuses(),
        api.listRegistrars(),
      ]);
      this.exceptionTypes = et.exception_types || [];
      this.statuses = st.statuses || [];
      this.registrars = reg || [];
    } catch (_) {}
  }

  async refresh() {
    this.loading = true;
    try {
      const [stats, list] = await Promise.all([
        api.stats(),
        api.list({
          scope: this.scope,
          keyword: this.keyword,
          status: this.status,
          exception_type: this.exceptionType,
          warning: this.warning,
          page: this.page,
          page_size: this.pageSize,
        }),
      ]);
      this.stats = stats;
      this.items = list.items || [];
      this.total = list.total || 0;
    } catch (err) {
      console.error(err);
    } finally {
      this.loading = false;
    }
  }

  scopeOptions() {
    const role = this.user && this.user.role;
    if (role === 'registrar') {
      return [
        { k: 'my_pending', l: '我待处理' },
        { k: 'my_done', l: '我已处理' },
        { k: 'all', l: '全部' },
      ];
    }
    if (role === 'supervisor') {
      return [
        { k: 'my_pending', l: '我待审核' },
        { k: 'my_done', l: '我已审核' },
        { k: 'all', l: '全部' },
      ];
    }
    return [
      { k: 'all', l: '全部' },
      { k: 'pending', l: '待派发' },
      { k: 'processing', l: '处理中' },
      { k: 'closed', l: '已关闭' },
    ];
  }

  onSelectAll(e) {
    if (e.target.checked) {
      this.selectedIds = new Set(this.items.map(i => i.id));
    } else {
      this.selectedIds = new Set();
    }
    this.requestUpdate();
  }

  onSelectOne(e, id) {
    const set = new Set(this.selectedIds);
    if (e.target.checked) set.add(id); else set.delete(id);
    this.selectedIds = set;
    this.requestUpdate();
  }

  async onBatch() {
    if (!this.batchAction || this.selectedIds.size === 0) return;
    const body = {
      ids: Array.from(this.selectedIds),
      action: this.batchAction,
      remark: this.batchRemark,
    };
    if (this.batchAction === 'assign') {
      if (!this.batchTargetId) { alert('请选择派发对象'); return; }
      body.target_id = Number(this.batchTargetId);
    }
    try {
      const res = await api.batch(body);
      this.batchResult = res;
      this.selectedIds = new Set();
      setTimeout(() => (this.batchResult = null), 5000);
      await this.refresh();
    } catch (err) {
      alert(err.message || '批量操作失败');
    }
  }

  toggleCreate() { this.showCreate = !this.showCreate; }

  warningClass(w) {
    if (w === 'approaching') return 'warn-approaching';
    if (w === 'overdue') return 'warn-overdue';
    return 'warn-normal';
  }
  warningText(w) {
    if (w === 'approaching') return '临期';
    if (w === 'overdue') return '逾期';
    return '正常';
  }

  statusClass(s) {
    if (s === '待派发') return 'status-pending';
    if (s === '处理中') return 'status-processing';
    if (s === '已关闭') return 'status-closed';
    return '';
  }

  totalPages() { return Math.max(1, Math.ceil(this.total / this.pageSize)); }

  pageList() {
    const tp = this.totalPages();
    const cur = this.page;
    const arr = [];
    for (let i = 1; i <= tp; i++) {
      if (i === 1 || i === tp || Math.abs(i - cur) <= 1) arr.push(i);
      else if (arr[arr.length - 1] !== '...') arr.push('...');
    }
    return arr;
  }

  goPage(p) {
    if (p < 1 || p > this.totalPages()) return;
    this.page = p;
    this.refresh();
  }

  canCreate() {
    return this.user && this.user.role !== 'registrar';
  }
  canBatchAssign() {
    return this.user && (this.user.role === 'manager' || this.user.role === 'supervisor');
  }
  canBatchArchive() {
    return this.user && this.user.role === 'manager';
  }

  // ========== 创建弹窗 ==========
  onCreatedField(e, field) {
    this._createForm = this._createForm || { client_name: '', client_account: '', exception_type: this.exceptionTypes[0] || '', exception_reason: '', evidence: '', registrar_id: '' };
    if (field === 'registrar_id') this._createForm[field] = e.target.value ? Number(e.target.value) : '';
    else this._createForm[field] = e.target.value;
    this.requestUpdate();
  }
  async onCreateSubmit() {
    if (!this._createForm.client_name || !this._createForm.client_account || !this._createForm.exception_type) {
      alert('请填写客户姓名、资金账号、异常类型');
      return;
    }
    try {
      await api.create(this._createForm);
      this.showCreate = false;
      this._createForm = null;
      await this.refresh();
    } catch (err) {
      alert(err.message || '创建失败');
    }
  }

  render() {
    const u = this.user;
    const scopes = this.scopeOptions();
    return html`
      <div class="app-container">
        <div class="main-col">
          ${this.stats ? html`
            <div class="card">
              <div class="card-title">📊 统计卡</div>
              <div class="stats-grid">
                <div class="stat-item info">
                  <div class="label">总数</div>
                  <div class="num">${this.stats.total_count}</div>
                </div>
                <div class="stat-item warn">
                  <div class="label">待派发</div>
                  <div class="num">${this.stats.pending_count}</div>
                </div>
                <div class="stat-item">
                  <div class="label">处理中</div>
                  <div class="num">${this.stats.processing_count}</div>
                </div>
                <div class="stat-item success">
                  <div class="label">已关闭</div>
                  <div class="num">${this.stats.closed_count}</div>
                </div>
                <div class="stat-item success">
                  <div class="label">到期状态·正常</div>
                  <div class="num">${this.stats.normal_count}</div>
                </div>
                <div class="stat-item warn">
                  <div class="label">到期状态·临期</div>
                  <div class="num">${this.stats.approaching_count}</div>
                </div>
                <div class="stat-item danger">
                  <div class="label">到期状态·逾期</div>
                  <div class="num">${this.stats.overdue_count}</div>
                </div>
                <div class="stat-item">
                  <div class="label">🔥 我的待办</div>
                  <div class="num">${this.stats.my_pending}</div>
                </div>
              </div>
            </div>
          ` : ''}

          <div class="card">
            <div class="card-title">
              <span>📋 交易核查单列表</span>
              ${this.canCreate() ? html`<button class="btn primary" @click=${this.toggleCreate}>＋ 新建交易核查单</button>` : ''}
            </div>

            ${this.batchResult ? html`
              <div class="batch-result">
                <h4>✅ 批量操作结果</h4>
                <div>
                  <span class="success">成功 ${this.batchResult.success}</span>
                  <span class="failed">失败 ${this.batchResult.failed}</span>
                </div>
                ${this.batchResult.failed_items && this.batchResult.failed_items.length ? html`
                  <div style="margin-top:8px; font-size:12px; color:#b91c1c;">
                    ${this.batchResult.failed_items.map(f => html`<div>ID ${f.id}：${f.reason}</div>`)}
                  </div>
                ` : ''}
              </div>
            ` : ''}

            ${this.selectedIds.size > 0 ? html`
              <div class="batch-bar">
                <span>已选择 <b>${this.selectedIds.size}</b> 条：</span>
                <select .value=${this.batchAction} @change=${e => this.batchAction = e.target.value}>
                  <option value="">选择批量操作…</option>
                  ${this.canBatchAssign() ? html`<option value="assign">批量派发</option>` : ''}
                  ${this.canBatchArchive() ? html`<option value="archive">批量归档</option>` : ''}
                </select>
                ${this.batchAction === 'assign' ? html`
                  <select .value=${this.batchTargetId} @change=${e => { this.batchTargetId = Number(e.target.value); }}>
                    <option value="0">选择派发对象</option>
                    ${this.registrars.map(r => html`<option value=${r.id}>${r.full_name}</option>`)}
                  </select>
                ` : ''}
                <input placeholder="备注（可选）" .value=${this.batchRemark} @input=${e => this.batchRemark = e.target.value} style="padding:5px 10px; border-radius:4px; border:1px solid var(--border); font-size:13px;"/>
                <button class="btn primary" @click=${this.onBatch} ?disabled=${!this.batchAction}>执行</button>
              </div>
            ` : ''}

            <div class="toolbar">
              <div class="scope-tabs">
                ${scopes.map(s => html`
                  <button class=${this.scope === s.k ? 'active' : ''} @click=${() => { this.scope = s.k; this.page = 1; this.refresh(); }}>${s.l}</button>
                `)}
              </div>
              <input placeholder="🔍 搜索单号/客户/账号/原因" .value=${this.keyword} @input=${e => { this.keyword = e.target.value; }} @keydown=${e => { if (e.key === 'Enter') { this.page = 1; this.refresh(); } }}/>
              <select .value=${this.exceptionType} @change=${e => { this.exceptionType = e.target.value; this.page = 1; this.refresh(); }}>
                <option value="">异常类型（全部）</option>
                ${this.exceptionTypes.map(t => html`<option value=${t}>${t}</option>`)}
              </select>
              <select .value=${this.warning} @change=${e => { this.warning = e.target.value; this.page = 1; this.refresh(); }}>
                <option value="">到期预警（全部）</option>
                <option value="normal">正常</option>
                <option value="approaching">临期</option>
                <option value="overdue">逾期</option>
              </select>
              <button class="btn" @click=${() => { this.page = 1; this.refresh(); }}>查询</button>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th style="width:40px">
                      ${this.canBatchAssign() || this.canBatchArchive() ? html`
                        <input type="checkbox" @change=${this.onSelectAll} ?checked=${this.items.length > 0 && this.items.every(i => this.selectedIds.has(i.id))}/>
                      ` : ''}
                    </th>
                    <th>单号</th>
                    <th>客户姓名</th>
                    <th>资金账号</th>
                    <th>异常类型</th>
                    <th>状态</th>
                    <th>到期预警</th>
                    <th>当前处理人</th>
                    <th>登记员</th>
                    <th>审核主管</th>
                    <th>创建时间</th>
                    <th>截止时间</th>
                    <th style="width:60px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  ${this.items.length === 0 ? html`
                    <tr><td colspan="13" style="text-align:center; color:var(--text-light); padding:40px 0">
                      ${this.loading ? '加载中…' : '暂无数据'}
                    </td></tr>
                  ` : this.items.map(i => html`
                    <tr>
                      <td>
                        ${this.canBatchAssign() || this.canBatchArchive() ? html`
                          <input type="checkbox" @change=${e => this.onSelectOne(e, i.id)} ?checked=${this.selectedIds.has(i.id)}/>
                        ` : ''}
                      </td>
                      <td style="font-weight:600">${i.order_no}</td>
                      <td>${i.client_name}</td>
                      <td>${i.client_account}</td>
                      <td><span class="tag" style="background:#f5f3ff; color:#6d28d9">${i.exception_type}</span></td>
                      <td><span class="tag ${this.statusClass(i.status)}">${i.status}</span></td>
                      <td><span class="tag ${this.warningClass(i.warning)}">${this.warningText(i.warning)}</span></td>
                      <td>${i.current_handler_name || html`<span style="color:var(--text-light)">—</span>`}</td>
                      <td>${i.registrar_name || html`<span style="color:var(--text-light)">—</span>`}</td>
                      <td>${i.supervisor_name || html`<span style="color:var(--text-light)">—</span>`}</td>
                      <td>${fmtDT(i.created_at)}</td>
                      <td>${fmtDT(i.deadline_at)}</td>
                      <td><a href="#/orders/${i.id}">详情</a></td>
                    </tr>
                  `)}
                </tbody>
              </table>
            </div>

            <div class="pagination">
              <div>共 ${this.total} 条，第 ${this.page} / ${this.totalPages()} 页</div>
              <div class="pages">
                <button @click=${() => this.goPage(this.page - 1)} ?disabled=${this.page === 1}>上一页</button>
                ${this.pageList().map(p => p === '...' ? html`<button disabled>…</button>` : html`
                  <button class=${p === this.page ? 'active' : ''} @click=${() => this.goPage(p)}>${p}</button>
                `)}
                <button @click=${() => this.goPage(this.page + 1)} ?disabled=${this.page === this.totalPages()}>下一页</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      ${this.showCreate ? this.renderCreateModal() : ''}
    `;
  }

  renderCreateModal() {
    if (!this._createForm) {
      this._createForm = { client_name: '', client_account: '', exception_type: this.exceptionTypes[0] || '', exception_reason: '', evidence: '', registrar_id: '' };
    }
    return html`
      <div style="position:fixed; inset:0; background:rgba(0,0,0,.4); display:flex; align-items:center; justify-content:center; z-index:999; padding:20px">
        <div style="background:#fff; border-radius:10px; padding:24px; width:100%; max-width:560px; box-shadow:0 20px 60px rgba(0,0,0,.2);">
          <div class="card-title" style="margin-bottom:16px">
            <span>📝 新建交易核查单（异常入口）</span>
            <button class="btn" @click=${this.toggleCreate}>关闭</button>
          </div>
          <div class="form-row">
            <label>客户姓名 *</label>
            <input .value=${this._createForm.client_name} @input=${e => this.onCreatedField(e, 'client_name')} placeholder="请输入客户姓名"/>
          </div>
          <div class="form-row">
            <label>资金账号 *</label>
            <input .value=${this._createForm.client_account} @input=${e => this.onCreatedField(e, 'client_account')} placeholder="例如 A202301001"/>
          </div>
          <div class="form-row">
            <label>异常类型 *</label>
            <select .value=${this._createForm.exception_type} @change=${e => this.onCreatedField(e, 'exception_type')}>
              ${this.exceptionTypes.map(t => html`<option value=${t}>${t}</option>`)}
            </select>
          </div>
          <div class="form-row">
            <label>异常原因</label>
            <textarea .value=${this._createForm.exception_reason} @input=${e => this.onCreatedField(e, 'exception_reason')} placeholder="描述异常触发的具体原因"></textarea>
          </div>
          <div class="form-row">
            <label>证据材料</label>
            <textarea .value=${this._createForm.evidence} @input=${e => this.onCreatedField(e, 'evidence')} placeholder="关联的证据/流水/档案说明"></textarea>
          </div>
          <div class="form-row">
            <label>派发理财顾问（可选，创建后立即派发）</label>
            <select .value=${this._createForm.registrar_id} @change=${e => this.onCreatedField(e, 'registrar_id')}>
              <option value="">暂不派发</option>
              ${this.registrars.map(r => html`<option value=${r.id}>${r.full_name}</option>`)}
            </select>
          </div>
          <div style="display:flex; gap:8px; justify-content:flex-end;">
            <button class="btn" @click=${this.toggleCreate}>取消</button>
            <button class="btn primary" @click=${this.onCreateSubmit}>创建 ${this._createForm.registrar_id ? '并派发' : ''}</button>
          </div>
        </div>
      </div>
    `;
  }

  createRenderRoot() { return this; }
}

customElements.define('orders-page', OrdersPage);
