import { LitElement, html } from 'lit';
import { api, getUser } from '../api.js';

function fmtDT(d) {
  if (!d) return '';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  const pad = n => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

class OrderDetailPage extends LitElement {
  static properties = {
    orderId: { type: String },
    user: { type: Object },
    order: { type: Object },
    registrars: { type: Array },
    loading: { type: Boolean },
    error: { type: String },
    assignTargetId: { type: Number },
    remarkInput: { type: String },
    actionProgress: { type: String },
  };

  constructor() {
    super();
    this.user = getUser();
    this.order = null;
    this.registrars = [];
    this.loading = false;
    this.error = '';
    this.assignTargetId = 0;
    this.remarkInput = '';
    this.actionProgress = '';
  }

  async firstUpdated() {
    await this.loadMeta();
    await this.loadDetail();
  }

  updated(changed) {
    if (changed.has('orderId') && this.orderId) {
      this.loadDetail();
    }
  }

  async loadMeta() {
    try {
      this.registrars = (await api.listRegistrars()) || [];
    } catch (_) {}
  }

  async loadDetail() {
    if (!this.orderId) return;
    this.loading = true;
    this.error = '';
    try {
      this.order = await api.get(Number(this.orderId));
    } catch (err) {
      this.error = err.message || '加载失败';
    } finally {
      this.loading = false;
    }
  }

  goBack() { window.location.hash = '#/orders'; }

  has(action) {
    return this.order && this.order.can_actions && this.order.can_actions.includes(action);
  }

  async updateField(field, val) {
    if (!this.order) return;
    try {
      this.order = await api.update(this.order.id, { [field]: val });
    } catch (err) {
      alert(err.message || '更新失败');
    }
  }

  async editableField(field, currentVal, placeholder, canEdit, rows = 1) {
    if (!canEdit) {
      return html`<div style="white-space:pre-wrap; padding:6px 0;">${currentVal || html`<span style="color:var(--text-light)">—</span>`}</div>`;
    }
    const tag = rows > 1 ? 'textarea' : 'input';
    const valueProp = tag === 'textarea' ? 'value' : 'value';
    return html`
      <div style="display:flex; gap:6px; align-items:flex-start;">
        ${tag === 'textarea'
          ? html`<textarea style="flex:1; padding:6px 10px; border:1px solid var(--border); border-radius:4px; font-family:inherit; min-height:70px;" placeholder=${placeholder} .value=${currentVal || ''}
              @change=${e => this.updateField(field, e.target.value)}></textarea>`
          : html`<input style="flex:1; padding:6px 10px; border:1px solid var(--border); border-radius:4px;" placeholder=${placeholder} .value=${currentVal || ''}
              @change=${e => this.updateField(field, e.target.value)}/>`}
        <button class="btn" @click=${async e => {
          const ta = e.target.previousElementSibling;
          await this.updateField(field, ta.value);
        }}>保存</button>
      </div>
    `;
  }

  async onAssign() {
    if (!this.assignTargetId) { alert('请选择理财顾问'); return; }
    try {
      this.order = await api.assign(this.order.id, { registrar_id: Number(this.assignTargetId) });
      this.assignTargetId = 0;
    } catch (err) {
      alert(err.message || '派发失败');
    }
  }

  async runAction(action) {
    const remark = this.remarkInput;
    try {
      this.actionProgress = action;
      const body = { remark };
      if (action === 'submit_supervisor') this.order = await api.submitSupervisor(this.order.id, body);
      else if (action === 'submit_manager') this.order = await api.submitManager(this.order.id, body);
      else if (action === 'reject_registrar') this.order = await api.rejectRegistrar(this.order.id, body);
      else if (action === 'reject_supervisor') this.order = await api.rejectSupervisor(this.order.id, body);
      else if (action === 'archive') this.order = await api.archive(this.order.id, body);
      this.remarkInput = '';
    } catch (err) {
      alert(err.message || '操作失败');
    } finally {
      this.actionProgress = '';
    }
  }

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

  // 流程步骤：派发 → 理财顾问补正/登记 → 合规专员审核 → 营业部经理复核归档
  flowSteps() {
    const o = this.order;
    if (!o) return [];
    const steps = [
      { key: 'create', t: '创建 / 待派发', n: o.created_by_name || '系统生成', done: o.status !== '待派发' || true, current: o.status === '待派发' },
      { key: 'reg', t: '理财顾问补正', n: o.registrar_name, done: !!o.supervisor_id || o.status === '已关闭', current: o.status === '处理中' && o.current_handler_role === 'registrar' },
      { key: 'sup', t: '合规专员办理', n: o.supervisor_name, done: !!o.manager_id || o.status === '已关闭', current: o.status === '处理中' && o.current_handler_role === 'supervisor' },
      { key: 'mgr', t: '经理复核归档', n: o.manager_name, done: o.status === '已关闭', current: o.status === '处理中' && o.current_handler_role === 'manager' },
    ];
    return steps;
  }

  roleClass(r) {
    if (r === 'registrar') return 'role-registrar';
    if (r === 'supervisor') return 'role-supervisor';
    if (r === 'manager') return 'role-manager';
    return '';
  }

  render() {
    const u = this.user;
    const o = this.order;
    const isRegistrar = u && u.role === 'registrar';
    const isSupervisor = u && u.role === 'supervisor';
    const isManager = u && u.role === 'manager';

    return html`
      <div class="app-container">
        <div class="main-col">
          <div class="card">
            <div class="card-title">
              <span>
                <button class="btn" style="margin-right:10px" @click=${this.goBack}>← 返回列表</button>
                📝 交易核查单详情
              </span>
              <span style="color:var(--text-light); font-weight:normal; font-size:13px;">
                版本 v${o ? o.version : '-'} · ${o ? fmtDT(o.updated_at) : ''}
              </span>
            </div>

            ${this.loading ? html`<div style="padding:30px 0; text-align:center; color:var(--text-light);">加载中…</div>` : ''}
            ${this.error ? html`<div style="padding:30px 0; text-align:center; color:var(--danger);">${this.error}</div>` : ''}
            ${!o || this.loading || this.error ? '' : html`

              <div class="flow-steps">
                ${this.flowSteps().map(s => html`
                  <div class="flow-step ${s.current ? 'current' : ''} ${s.done ? 'done' : ''}">
                    <div class="t">${s.t}</div>
                    <div class="n">${s.n || '—'}</div>
                  </div>
                `)}
              </div>

              <div class="actions-bar">
                <span style="font-size:13px; color:var(--text-light); margin-right:8px;">🎯 可执行操作：</span>
                ${this.has('assign') ? html`
                  <select .value=${this.assignTargetId} @change=${e => this.assignTargetId = Number(e.target.value)} style="padding:5px 8px; border-radius:4px; border:1px solid var(--border);">
                    <option value="0">派发至理财顾问…</option>
                    ${this.registrars.map(r => html`<option value=${r.id}>${r.full_name}</option>`)}
                  </select>
                  <button class="btn primary" @click=${this.onAssign}>执行派发</button>
                ` : ''}
                ${this.has('update_registrar') ? html`<span class="tag role-registrar">登记员 · 补正模式</span>` : ''}
                ${this.has('submit_supervisor') ? html`<button class="btn primary" @click=${() => this.runAction('submit_supervisor')} ?disabled=${!!this.actionProgress}>提交合规专员审核</button>` : ''}
                ${this.has('update_supervisor') ? html`<span class="tag role-supervisor">合规 · 审核模式</span>` : ''}
                ${this.has('reject_registrar') ? html`<button class="btn warning" @click=${() => this.runAction('reject_registrar')} ?disabled=${!!this.actionProgress}>退回理财顾问补正</button>
                  <button class="btn primary" @click=${() => this.runAction('submit_manager')} ?disabled=${!!this.actionProgress}>提交营业部经理复核</button>` : ''}
                ${this.has('reject_supervisor') ? html`<button class="btn warning" @click=${() => this.runAction('reject_supervisor')} ?disabled=${!!this.actionProgress}>退回合规专员</button>
                  <button class="btn success" @click=${() => this.runAction('archive')} ?disabled=${!!this.actionProgress}>复核归档</button>` : ''}
                ${(!o.can_actions || (o.can_actions.length === 1 && o.can_actions[0] === 'view_all')) ? html`<span style="color:var(--text-light);">查看模式（无流转操作可执行）</span>` : ''}
              </div>

              ${(this.has('submit_supervisor') || this.has('submit_manager') || this.has('reject_registrar') || this.has('reject_supervisor') || this.has('archive')) ? html`
                <div class="form-row">
                  <label>流转备注（可选，执行操作时一并写入审计）</label>
                  <textarea .value=${this.remarkInput} @input=${e => this.remarkInput = e.target.value} placeholder="填写本次操作的备注/审核意见"></textarea>
                </div>
              ` : ''}

              <div class="detail-layout">
                <div>
                  <div class="card" style="padding:0">
                    <div class="card-title" style="padding:16px 20px 6px;">🔎 基本信息</div>
                    <div class="field-grid" style="padding:0 20px 16px;">
                      <div class="k">核查单号</div><div class="v" style="font-weight:600">${o.order_no}</div>
                      <div class="k">当前状态</div><div class="v"><span class="tag ${this.statusClass(o.status)}">${o.status}</span></div>
                      <div class="k">到期预警</div><div class="v"><span class="tag ${this.warningClass(o.warning)}">${this.warningText(o.warning)}</span></div>
                      <div class="k">客户姓名</div>
                      <div class="v">
                        ${(isManager || isSupervisor)
                          ? this.editableField('client_name', o.client_name, '请输入客户姓名', true)
                          : html`<div style="padding:6px 0">${o.client_name}</div>`}
                      </div>
                      <div class="k">资金账号</div>
                      <div class="v">
                        ${(isManager || isSupervisor)
                          ? this.editableField('client_account', o.client_account, '请输入资金账号', true)
                          : html`<div style="padding:6px 0">${o.client_account}</div>`}
                      </div>
                      <div class="k">异常类型</div>
                      <div class="v">
                        ${(isManager || isSupervisor)
                          ? this.editableField('exception_type', o.exception_type, '异常类型', true)
                          : html`<div style="padding:6px 0"><span class="tag" style="background:#f5f3ff;color:#6d28d9">${o.exception_type}</span></div>`}
                      </div>
                      <div class="k">创建人</div><div class="v">${o.created_by_name || '—'}</div>
                      <div class="k">登记员</div><div class="v">${o.registrar_name ? html`<span class="tag role-registrar">${o.registrar_name}</span>` : '—'}</div>
                      <div class="k">合规审核</div><div class="v">${o.supervisor_name ? html`<span class="tag role-supervisor">${o.supervisor_name}</span>` : '—'}</div>
                      <div class="k">经理复核</div><div class="v">${o.manager_name ? html`<span class="tag role-manager">${o.manager_name}</span>` : '—'}</div>
                      <div class="k">当前处理人</div><div class="v">${o.current_handler_name ? html`<span class="tag ${this.roleClass(o.current_handler_role)}">${o.current_handler_name}</span>` : '—'}</div>
                      <div class="k">创建时间</div><div class="v">${fmtDT(o.created_at)}</div>
                      <div class="k">截止时间</div><div class="v">${fmtDT(o.deadline_at)}</div>
                    </div>
                  </div>

                  <div class="card" style="padding:0">
                    <div class="card-title" style="padding:16px 20px 6px;">⚠️ 异常原因 & 证据</div>
                    <div style="padding:0 20px 16px;">
                      <div class="form-row" style="margin-top:8px;">
                        <label>异常原因</label>
                        ${this.editableField('exception_reason', o.exception_reason, '说明异常触发的具体情况', (isManager || isSupervisor), 4)}
                      </div>
                      <div class="form-row">
                        <label>证据材料</label>
                        ${this.editableField('evidence', o.evidence, '证据、流水、档案说明（登记员可补正）', (isManager || isSupervisor || (isRegistrar && this.has('update_registrar'))), 4)}
                      </div>
                    </div>
                  </div>

                  <div class="card" style="padding:0">
                    <div class="card-title" style="padding:16px 20px 6px;">📝 三段处理记录（按岗位分区）</div>
                    <div style="padding:0 20px 16px;">
                      <div class="form-row">
                        <label><span class="tag role-registrar">理财顾问补正记录</span> ${isRegistrar && this.has('update_registrar') ? html`<span style="color:var(--text-light); font-weight:normal; margin-left:6px;">（您可编辑）</span>` : ''}</label>
                        ${this.editableField('registrar_remark', o.registrar_remark, '记录与客户沟通、资料补正情况…', (isRegistrar && this.has('update_registrar')), 4)}
                      </div>
                      <div class="form-row">
                        <label><span class="tag role-supervisor">合规专员审核意见</span> ${isSupervisor && this.has('update_supervisor') ? html`<span style="color:var(--text-light); font-weight:normal; margin-left:6px;">（您可编辑）</span>` : ''}</label>
                        ${this.editableField('supervisor_remark', o.supervisor_remark, '记录合规审核意见、资料完整性…', (isSupervisor && this.has('update_supervisor')), 4)}
                      </div>
                      <div class="form-row">
                        <label><span class="tag role-manager">营业部经理复核意见</span> ${isManager && o.current_handler_role === 'manager' ? html`<span style="color:var(--text-light); font-weight:normal; margin-left:6px;">（您可编辑）</span>` : ''}</label>
                        ${this.editableField('manager_remark', o.manager_remark, '记录复核结论及归档意见…', (isManager && o.current_handler_role === 'manager' && o.status === '处理中'), 4)}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <div class="card" style="padding:0; position:sticky; top:80px;">
                    <div class="card-title" style="padding:16px 20px 6px;">🔍 审计轨迹</div>
                    <div style="padding:6px 20px 20px;">
                      ${(!o.audit_logs || o.audit_logs.length === 0) ? html`
                        <div style="color:var(--text-light); padding:20px 0; text-align:center;">暂无审计记录</div>
                      ` : html`
                        <div class="audit-timeline">
                          ${o.audit_logs.map(l => html`
                            <div class="audit-item">
                              <div class="head">
                                <span class="action">${l.action}</span>
                                <span class="time">${fmtDT(l.created_at)}</span>
                              </div>
                              <div class="meta">
                                ${l.operator_role ? html`<span class="tag ${this.roleClass(l.operator_role)}" style="font-size:11px; margin-right:4px;">${l.operator_role_label || ''}</span>` : ''}
                                ${l.from_status || l.to_status ? html`
                                  <span style="color:var(--text-light)">
                                    ${l.from_status ? html`「${l.from_status}」` : ''}
                                    ${l.to_status && l.from_status ? ' → ' : ''}
                                    ${l.to_status ? html`「${l.to_status}」` : ''}
                                  </span>
                                ` : ''}
                              </div>
                              ${l.remark ? html`<div class="remark">${l.remark}</div>` : ''}
                            </div>
                          `)}
                        </div>
                      `}
                    </div>
                  </div>
                </div>
              </div>
            `}
          </div>
        </div>
      </div>
    `;
  }

  createRenderRoot() { return this; }
}

customElements.define('order-detail-page', OrderDetailPage);
