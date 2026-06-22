import { LitElement, html, css } from 'lit'
import { api, ROLES, STATUSES, REJECT_SOURCE_LABELS } from '../api.js'

class HomePage extends LitElement {
  static properties = {
    user: { type: Object },
    stats: { type: Object },
    plans: { type: Array },
    summaries: { type: Array },
    activeFilter: { type: String },
    selectedIds: { type: Array },
    showCreate: { type: Boolean },
    error: { type: String },
    refreshKey: { type: Number },
  }

  static styles = css`
    :host { display: block; }
    .layout { display: grid; grid-template-columns: 1fr 340px; gap: 20px; }
    .stats-row {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 14px;
      margin-bottom: 20px;
    }
    .stat-card {
      background: white;
      border-radius: 8px;
      padding: 16px 20px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.06);
    }
    .stat-card .num { font-size: 28px; font-weight: 600; color: #1e3a5f; }
    .stat-card .label { font-size: 13px; color: #666; margin-top: 4px; }
    .stat-card.overdue .num { color: #e53e3e; }
    .stat-card.correction .num { color: #dd6b20; }

    .main-card, .side-card {
      background: white;
      border-radius: 8px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.06);
      overflow: hidden;
    }
    .card-header {
      padding: 14px 18px;
      border-bottom: 1px solid #eee;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .card-header h2 { font-size: 15px; color: #333; font-weight: 600; }
    .card-body { padding: 0; }

    .filter-bar {
      padding: 10px 18px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .filter-btn {
      padding: 5px 14px;
      border: 1px solid #d9d9d9;
      background: white;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
      color: #555;
    }
    .filter-btn.active {
      background: #2c5282;
      color: white;
      border-color: #2c5282;
    }
    .action-btn {
      padding: 7px 14px;
      background: #2c5282;
      color: white;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
    }
    .action-btn.secondary { background: #68d391; color: #22543d; }
    .action-btn:disabled { background: #a0aec0; cursor: not-allowed; }
    .action-btn + .action-btn { margin-left: 8px; }

    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #f0f0f0; }
    th { background: #fafafa; color: #666; font-weight: 500; }
    tr:hover td { background: #f9fbff; }
    tr.selected td { background: #e8f0fd; }

    .status-tag {
      display: inline-block;
      padding: 2px 10px;
      border-radius: 10px;
      font-size: 12px;
    }
    .status-待派发 { background: #fef3c7; color: #92400e; }
    .status-处理中 { background: #dbeafe; color: #1e40af; }
    .status-已关闭 { background: #d1fae5; color: #065f46; }

    .outcome-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 8px;
      font-size: 11px;
      margin-left: 6px;
    }
    .outcome-顺利 { background: #ecfdf5; color: #047857; }
    .outcome-缺证据 { background: #fffbeb; color: #b45309; }
    .outcome-逾期 { background: #fef2f2; color: #b91c1c; }
    .outcome-退回补正 { background: #fed7aa; color: #9a3412; }
    .outcome-状态冲突 { background: #f3e8ff; color: #6b21a8; }

    .link-btn {
      color: #2c5282;
      cursor: pointer;
      text-decoration: none;
      background: none;
      border: none;
      padding: 0;
      font-size: 13px;
    }
    .link-btn:hover { text-decoration: underline; }

    .badge-overdue {
      display: inline-block;
      background: #e53e3e;
      color: white;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 11px;
      margin-left: 6px;
    }
    .badge-correction {
      display: inline-block;
      background: #dd6b20;
      color: white;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 11px;
      margin-left: 6px;
    }

    .reject-source-tag {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 11px;
      margin-left: 6px;
    }
    .reject-source-creative_return { background: #fed7aa; color: #9a3412; }
    .reject-source-director_reject { background: #feb2b2; color: #9b2c2c; }

    .side-section { padding: 14px 18px; border-bottom: 1px solid #f0f0f0; cursor: pointer; }
    .side-section:hover { background: #f9fbff; }
    .side-section:last-child { border-bottom: none; }
    .side-section h3 { font-size: 13px; color: #2c5282; margin-bottom: 8px; display: flex; justify-content: space-between; }
    .side-section p { font-size: 12px; color: #555; line-height: 1.6; margin: 3px 0; }
    .side-section .plan-title { font-size: 13px; color: #1a202c; margin-bottom: 4px; font-weight: 500; }
    .side-section .field-icon { font-weight: 500; color: #2c5282; }
    .side-section .field-value { color: #4a5568; }

    .modal-mask {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.4);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 100;
    }
    .modal {
      background: white;
      border-radius: 8px;
      width: 480px;
      max-height: 85vh;
      overflow: auto;
    }
    .modal-header {
      padding: 16px 20px;
      border-bottom: 1px solid #eee;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .modal-header h3 { font-size: 16px; }
    .modal-body { padding: 20px; }
    .modal-footer {
      padding: 14px 20px;
      border-top: 1px solid #eee;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .form-field { margin-bottom: 14px; }
    .form-field label { display: block; font-size: 13px; color: #555; margin-bottom: 6px; }
    .form-field input, .form-field textarea, .form-field select {
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
      box-sizing: border-box;
      font-family: inherit;
    }
    .form-field textarea { min-height: 90px; resize: vertical; }
    .cancel-btn { padding: 7px 16px; border: 1px solid #d9d9d9; background: white; border-radius: 4px; cursor: pointer; }

    .empty { text-align: center; padding: 40px; color: #999; font-size: 13px; }
    .error-msg { color: #e53e3e; font-size: 13px; padding: 10px 18px; background: #fff5f5; border-bottom: 1px solid #fed7d7; }
  `

  constructor() {
    super()
    this.stats = {}
    this.plans = []
    this.summaries = []
    this.activeFilter = ''
    this.selectedIds = []
    this.showCreate = false
    this.error = ''
  }

  async connectedCallback() {
    super.connectedCallback()
    await this.loadData()
  }

  updated(changedProps) {
    if (changedProps.has('refreshKey') && changedProps.get('refreshKey') !== undefined) {
      this.loadData()
    }
  }

  async loadData() {
    try {
      const [stats, plans, summaries] = await Promise.all([
        api.getStats(),
        this.activeFilter ? api.listPlans(this.activeFilter) : api.listPlans(),
        api.getPlanSummaries(),
      ])
      this.stats = stats
      this.plans = plans
      this.summaries = summaries
    } catch (e) {
      this.error = e.message
    }
  }

  onFilter(status) {
    this.activeFilter = this.activeFilter === status ? '' : status
    this.selectedIds = []
    this.loadData()
  }

  toggleSelect(id) {
    if (this.selectedIds.includes(id)) {
      this.selectedIds = this.selectedIds.filter(x => x !== id)
    } else {
      this.selectedIds = [...this.selectedIds, id]
    }
    this.requestUpdate()
  }

  canBatchDispatch() {
    if (this.user.role !== ROLES.CREATIVE_DIR) return false
    return this.selectedIds.length > 0
  }

  async handleBatchDispatch() {
    if (!this.canBatchDispatch()) return
    try {
      const res = await api.batchDispatch(this.selectedIds, '月底批量派发处理')
      const failedCount = (res.failed_ids || []).length
      const msg = `成功派发 ${res.success_count} 个${failedCount > 0 ? `，${failedCount} 个未处理（含逾期或状态不符）` : ''}`
      alert(msg)
      this.selectedIds = []
      await this.loadData()
    } catch (e) {
      alert(e.message)
    }
  }

  viewPlan(id) {
    this.dispatchEvent(new CustomEvent('view-plan', { detail: { id } }))
  }

  async openCreate() {
    this.showCreate = true
    this._createForm = { title: '', client_name: '', description: '', total_budget: '', deadline: '' }
  }

  closeCreate() {
    this.showCreate = false
    this._createForm = null
  }

  async handleCreate() {
    if (!this._createForm.title || !this._createForm.client_name) {
      alert('请填写标题和客户名称')
      return
    }
    try {
      await api.createPlan({
        title: this._createForm.title,
        client_name: this._createForm.client_name,
        description: this._createForm.description,
        total_budget: parseFloat(this._createForm.total_budget) || 0,
        deadline: this._createForm.deadline ? new Date(this._createForm.deadline).toISOString() : null,
      })
      this.closeCreate()
      await this.loadData()
    } catch (e) {
      alert(e.message)
    }
  }

  render() {
    return html`
      <div class="stats-row">
        <div class="stat-card">
          <div class="num">${this.stats.total_count || 0}</div>
          <div class="label">媒介计划单总数</div>
        </div>
        <div class="stat-card">
          <div class="num">${this.stats.pending_dispatch || 0}</div>
          <div class="label">待派发</div>
        </div>
        <div class="stat-card">
          <div class="num">${this.stats.processing_count || 0}</div>
          <div class="label">处理中</div>
        </div>
        <div class="stat-card ${this.stats.overdue_count ? 'overdue' : ''}">
          <div class="num">${this.stats.overdue_count || 0}</div>
          <div class="label">逾期单据</div>
        </div>
        <div class="stat-card ${this.stats.need_correction ? 'correction' : ''}">
          <div class="num">${this.stats.need_correction || 0}</div>
          <div class="label">待补正</div>
        </div>
      </div>

      <div class="layout">
        <div class="main-card">
          <div class="card-header">
            <h2>媒介计划单队列</h2>
            <div>
              ${this.user.role === ROLES.CLIENT_EXEC
                ? html`<button class="action-btn" @click=${this.openCreate}>+ 新建媒介计划单</button>`
                : ''}
              ${this.user.role === ROLES.CREATIVE_DIR && this.selectedIds.length > 0
                ? html`<button class="action-btn secondary" @click=${this.handleBatchDispatch}
                    ?disabled=${!this.canBatchDispatch()}>
                    批量派发处理 (${this.selectedIds.length})
                  </button>
                  <span style="color:#999;margin-left:8px;font-size:12px;">注：逾期及补正中单据无法整批放行</span>`
                : ''}
            </div>
          </div>

          ${this.error ? html`<div class="error-msg">${this.error}</div>` : ''}

          <div class="filter-bar">
            <button class="filter-btn ${this.activeFilter === '' ? 'active' : ''}" @click=${() => this.onFilter('')}>全部</button>
            ${STATUSES.map(s => html`
              <button class="filter-btn ${this.activeFilter === s ? 'active' : ''}" @click=${() => this.onFilter(s)}>${s}</button>
            `)}
          </div>

          <div class="card-body">
            ${this.plans.length === 0
              ? html`<div class="empty">暂无数据</div>`
              : html`
                <table>
                  <thead>
                    <tr>
                      ${this.user.role === ROLES.CREATIVE_DIR
                        ? html`<th style="width:36px;"><input type="checkbox"
                            @change=${e => {
                              if (e.target.checked) {
                                this.selectedIds = this.plans.filter(p => p.status === '待派发' && !p.is_overdue && !p.need_correction).map(p => p.id)
                              } else {
                                this.selectedIds = []
                              }
                              this.requestUpdate()
                            }}></th>`
                        : ''}
                      <th>单据标题</th>
                      <th>客户</th>
                      <th>状态</th>
                      <th>结果</th>
                      <th>预算</th>
                      <th>截止日期</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${this.plans.map(p => html`
                      <tr class="${this.selectedIds.includes(p.id) ? 'selected' : ''}">
                        ${this.user.role === ROLES.CREATIVE_DIR
                          ? html`<td>
                              ${p.status === '待派发'
                                ? html`<input type="checkbox"
                                    ?checked=${this.selectedIds.includes(p.id)}
                                    ?disabled=${p.is_overdue || p.need_correction}
                                    @change=${() => this.toggleSelect(p.id)}>
                                  ${p.is_overdue ? html`<span title="逾期单据不能批量放行" style="color:#999;font-size:11px;">逾期</span>` : ''}
                                  ${p.need_correction ? html`<span title="补正中单据不能批量派发" style="color:#999;font-size:11px;margin-left:4px;">补正中</span>` : ''}`
                                : ''}
                            </td>`
                          : ''}
                        <td>
                          <button class="link-btn" @click=${() => this.viewPlan(p.id)}>${p.title}</button>
                          ${p.is_overdue ? html`<span class="badge-overdue">逾期</span>` : ''}
                          ${p.need_correction ? html`<span class="badge-correction">待补正</span>` : ''}
                          ${p.reject_source ? html`<span class="reject-source-tag reject-source-${p.reject_source}">${REJECT_SOURCE_LABELS[p.reject_source]}</span>` : ''}
                        </td>
                        <td>${p.client_name}</td>
                        <td><span class="status-tag status-${p.status}">${p.status}</span></td>
                        <td>${p.outcome ? html`<span class="outcome-tag outcome-${p.outcome}">${p.outcome}</span>` : html`<span style="color:#ccc;">-</span>`}</td>
                        <td>¥${p.total_budget ? p.total_budget.toLocaleString() : '0'}</td>
                        <td>${p.deadline ? new Date(p.deadline).toLocaleDateString('zh-CN') : '-'}</td>
                        <td>
                          <button class="link-btn" @click=${() => this.viewPlan(p.id)}>查看详情</button>
                        </td>
                      </tr>
                    `)}
                  </tbody>
                </table>
              `}
          </div>
        </div>

        <div class="side-card">
          <div class="card-header">
            <h2>摘要信息</h2>
          </div>
          <div style="padding:10px 14px; font-size:12px; color:#666; border-bottom:1px solid #f0f0f0;">
            点击摘要卡片跳转到对应详情
          </div>
          ${this.summaries.length === 0 ? html`<div class="empty">暂无摘要</div>` : ''}
          ${this.summaries.slice(0, 5).map(s => {
            const p = s.plan
            const sched = s.schedule
            const budget = s.budget
            const effect = s.effect
            return html`
              <div class="side-section" @click=${() => this.viewPlan(p.id)}>
                <h3>
                  <span>${p.title.substring(0, 18)}${p.title.length > 18 ? '...' : ''}</span>
                  <span class="status-tag status-${p.status}" style="font-size:11px;">${p.status}</span>
                </h3>
                <div class="plan-title"><span class="field-icon">📅 媒介排期</span></div>
                ${sched ? html`
                  <p><span class="field-value">${sched.platform} · ${sched.ad_slots}个广告位 · ${sched.summary?.substring(0, 30) || ''}${sched.summary?.length > 30 ? '...' : ''}</span></p>
                ` : html`<p style="color:#999;">暂无排期</p>`}
                <div class="plan-title" style="margin-top:4px;"><span class="field-icon">💰 预算核对</span></div>
                ${budget ? html`
                  <p><span class="field-value">计划¥${budget.planned_budget?.toLocaleString() || '0'} / 实际¥${budget.actual_budget?.toLocaleString() || '0'} · 差异${budget.variance >= 0 ? '+' : ''}¥${Math.abs(budget.variance)?.toLocaleString() || '0'}</span></p>
                ` : html`<p style="color:#999;">暂无核对</p>`}
                <div class="plan-title" style="margin-top:4px;"><span class="field-icon">📊 效果复盘</span></div>
                ${effect ? html`
                  <p><span class="field-value">曝光${effect.impressions?.toLocaleString() || '0'}次 · CTR ${effect.click_rate?.toFixed(1) || '0'}% · CVR ${effect.conversion_rate?.toFixed(1) || '0'}%</span></p>
                ` : html`<p style="color:#999;">暂无数据</p>`}
              </div>
            `
          })}
        </div>
      </div>

      ${this.showCreate ? html`
        <div class="modal-mask" @click=${e => { if (e.target === e.currentTarget) this.closeCreate() }}>
          <div class="modal">
            <div class="modal-header">
              <h3>新建媒介计划单</h3>
              <button class="cancel-btn" @click=${this.closeCreate}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-field">
                <label>标题 *</label>
                <input type="text" .value=${this._createForm?.title || ''}
                  @input=${e => this._createForm.title = e.target.value}
                  placeholder="如：618大促媒介投放计划">
              </div>
              <div class="form-field">
                <label>客户名称 *</label>
                <input type="text" .value=${this._createForm?.client_name || ''}
                  @input=${e => this._createForm.client_name = e.target.value}
                  placeholder="客户公司名称">
              </div>
              <div class="form-field">
                <label>计划描述</label>
                <textarea .value=${this._createForm?.description || ''}
                  @input=${e => this._createForm.description = e.target.value}
                  placeholder="投放背景、目标、策略等说明"></textarea>
              </div>
              <div class="form-field">
                <label>总预算 (元)</label>
                <input type="number" .value=${this._createForm?.total_budget || ''}
                  @input=${e => this._createForm.total_budget = e.target.value}
                  placeholder="如：500000">
              </div>
              <div class="form-field">
                <label>截止日期</label>
                <input type="date" .value=${this._createForm?.deadline || ''}
                  @input=${e => this._createForm.deadline = e.target.value}>
              </div>
            </div>
            <div class="modal-footer">
              <button class="cancel-btn" @click=${this.closeCreate}>取消</button>
              <button class="action-btn" @click=${this.handleCreate}>提交创建</button>
            </div>
          </div>
        </div>
      ` : ''}
    `
  }
}

customElements.define('home-page', HomePage)
