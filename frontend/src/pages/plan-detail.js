import { LitElement, html, css } from 'lit'
import { api, ROLES, OUTCOMES, REJECT_SOURCE, REJECT_SOURCE_LABELS } from '../api.js'

class PlanDetail extends LitElement {
  static properties = {
    planId: { type: String },
    user: { type: Object },
    data: { type: Object },
    activeTab: { type: String },
    loading: { type: Boolean },
    error: { type: String },
    showProcess: { type: Boolean },
    showCorrection: { type: Boolean },
    showReject: { type: Boolean },
    showReprocess: { type: Boolean },
  }

  static styles = css`
    :host { display: block; }
    .back-btn {
      background: none;
      border: none;
      color: #2c5282;
      cursor: pointer;
      font-size: 13px;
      padding: 6px 0;
      margin-bottom: 14px;
    }
    .plan-header {
      background: white;
      border-radius: 8px;
      padding: 20px 24px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.06);
      margin-bottom: 16px;
    }
    .plan-header h2 {
      font-size: 20px;
      color: #1a202c;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .status-tag {
      display: inline-block;
      padding: 3px 12px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
    }
    .status-待派发 { background: #fef3c7; color: #92400e; }
    .status-处理中 { background: #dbeafe; color: #1e40af; }
    .status-已关闭 { background: #d1fae5; color: #065f46; }

    .outcome-tag {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 10px;
      font-size: 12px;
    }
    .outcome-顺利 { background: #ecfdf5; color: #047857; }
    .outcome-缺证据 { background: #fffbeb; color: #b45309; }
    .outcome-逾期 { background: #fef2f2; color: #b91c1c; }
    .outcome-退回补正 { background: #fed7aa; color: #9a3412; }
    .outcome-状态冲突 { background: #f3e8ff; color: #6b21a8; }

    .badge-overdue {
      background: #e53e3e;
      color: white;
      padding: 3px 10px;
      border-radius: 10px;
      font-size: 12px;
    }
    .badge-correction {
      background: #dd6b20;
      color: white;
      padding: 3px 10px;
      border-radius: 10px;
      font-size: 12px;
    }

    .meta-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px solid #f0f0f0;
    }
    .meta-item .label { font-size: 12px; color: #999; }
    .meta-item .value { font-size: 14px; color: #333; margin-top: 3px; }

    .description {
      margin-top: 14px;
      padding: 14px;
      background: #f7fafc;
      border-radius: 6px;
      font-size: 13px;
      color: #4a5568;
      line-height: 1.7;
    }

    .tabs {
      display: flex;
      border-bottom: 2px solid #e8e8e8;
      margin-bottom: 16px;
    }
    .tab {
      padding: 10px 20px;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      font-size: 14px;
      color: #555;
      margin-bottom: -2px;
    }
    .tab.active {
      border-bottom-color: #2c5282;
      color: #2c5282;
      font-weight: 500;
    }

    .card {
      background: white;
      border-radius: 8px;
      padding: 18px 22px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.06);
      margin-bottom: 16px;
    }
    .card h3 {
      font-size: 15px;
      color: #333;
      margin-bottom: 14px;
      padding-bottom: 10px;
      border-bottom: 1px solid #f0f0f0;
    }
    .info-row {
      display: grid;
      grid-template-columns: 120px 1fr;
      gap: 10px;
      padding: 7px 0;
      font-size: 13px;
      border-bottom: 1px dashed #f0f0f0;
    }
    .info-row:last-child { border-bottom: none; }
    .info-row .k { color: #666; }
    .info-row .v { color: #333; }

    .track-item {
      padding: 10px 0;
      border-bottom: 1px dashed #f0f0f0;
      font-size: 13px;
    }
    .track-item:last-child { border-bottom: none; }
    .track-item .time { color: #999; font-size: 12px; }
    .track-item .content { margin-top: 4px; color: #333; }
    .track-item .who { color: #2c5282; font-weight: 500; }

    .corr-item {
      padding: 12px 14px;
      background: #fffaf0;
      border: 1px solid #fbd38d;
      border-radius: 6px;
      margin-bottom: 10px;
      font-size: 13px;
    }
    .corr-item.final {
      background: #f0fff4;
      border-color: #9ae6b4;
    }
    .corr-item h4 { font-size: 13px; color: #744210; margin-bottom: 6px; }
    .corr-item.final h4 { color: #22543d; }
    .corr-item p { color: #555; line-height: 1.6; }

    .action-bar {
      display: flex;
      gap: 10px;
      padding: 14px 22px;
      background: white;
      border-radius: 8px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.06);
      margin-bottom: 16px;
      align-items: center;
      flex-wrap: wrap;
    }
    .action-btn {
      padding: 8px 18px;
      border: none;
      border-radius: 5px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
    }
    .action-btn.primary { background: #2c5282; color: white; }
    .action-btn.primary:hover { background: #1e3a5f; }
    .action-btn.success { background: #38a169; color: white; }
    .action-btn.success:hover { background: #276749; }
    .action-btn.warning { background: #dd6b20; color: white; }
    .action-btn.warning:hover { background: #c05621; }
    .action-btn.danger { background: #e53e3e; color: white; }
    .action-btn.secondary { background: #e2e8f0; color: #2d3748; }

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
      width: 460px;
    }
    .modal-header {
      padding: 16px 20px;
      border-bottom: 1px solid #eee;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .modal-body { padding: 18px 20px; }
    .modal-footer {
      padding: 12px 20px;
      border-top: 1px solid #eee;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .cancel-btn {
      padding: 7px 16px;
      border: 1px solid #d9d9d9;
      background: white;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
    }
    .form-field { margin-bottom: 14px; }
    .form-field label {
      display: block;
      font-size: 13px;
      color: #555;
      margin-bottom: 6px;
      font-weight: 500;
    }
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

    .loading { text-align: center; padding: 60px; color: #999; }
    .error { color: #e53e3e; font-size: 13px; padding: 20px; background: #fff5f5; border-radius: 8px; margin-bottom: 16px; }

    .attach-item {
      padding: 8px 0;
      border-bottom: 1px dashed #f0f0f0;
      font-size: 13px;
      display: flex;
      justify-content: space-between;
    }
    .attach-item:last-child { border-bottom: none; }
    .attach-item .name { color: #2c5282; }
    .attach-item .size { color: #999; font-size: 12px; }

    .empty { text-align: center; padding: 20px; color: #999; font-size: 13px; }

    .alert-correction {
      padding: 12px 16px;
      background: #fffaf0;
      border: 1px solid #fbd38d;
      border-radius: 6px;
      margin-bottom: 14px;
      font-size: 13px;
      color: #744210;
    }
    .alert-correction strong { color: #c05621; }

    .reject-source-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 8px;
      font-size: 11px;
      margin-left: 6px;
    }
    .reject-source-creative_return { background: #fed7aa; color: #9a3412; }
    .reject-source-director_reject { background: #feb2b2; color: #9b2c2c; }

    .role-hint {
      font-size: 12px;
      color: #999;
      padding: 6px 0;
    }
  `

  constructor() {
    super()
    this.activeTab = 'basic'
    this.loading = true
    this.data = null
    this.showProcess = false
    this.showCorrection = false
    this.showReject = false
    this.showReprocess = false
  }

  async connectedCallback() {
    super.connectedCallback()
    await this.loadDetail()
  }

  async loadDetail() {
    this.loading = true
    this.error = ''
    try {
      this.data = await api.getPlan(this.planId)
    } catch (e) {
      this.error = e.message
    } finally {
      this.loading = false
    }
  }

  notifyDataChanged() {
    this.dispatchEvent(new CustomEvent('data-changed', { bubbles: true, composed: true }))
  }

  canDispatch() {
    return this.user.role === ROLES.CREATIVE_DIR &&
      this.data?.plan?.status === '待派发' &&
      !this.data?.plan?.need_correction
  }

  canProcess() {
    return this.user.role === ROLES.CREATIVE_DIR &&
      this.data?.plan?.status === '处理中' &&
      this.data?.plan?.assignee === this.user.id &&
      !this.data?.plan?.need_correction
  }

  canReprocess() {
    return this.user.role === ROLES.CREATIVE_DIR &&
      this.data?.plan?.status === '处理中' &&
      this.data?.plan?.assignee === this.user.id &&
      this.data?.plan?.need_correction &&
      this.data?.plan?.reject_source === REJECT_SOURCE.DIRECTOR_REJECT
  }

  canCorrection() {
    return this.user.role === ROLES.CLIENT_EXEC &&
      this.data?.plan?.status === '待派发' &&
      this.data?.plan?.need_correction &&
      this.data?.plan?.created_by === this.user.id &&
      this.data?.plan?.reject_source === REJECT_SOURCE.CREATIVE_RETURN
  }

  canReview() {
    return this.user.role === ROLES.ACCOUNT_DIR &&
      this.data?.plan?.status === '处理中' &&
      !this.data?.plan?.need_correction
  }

  async handleDispatch() {
    try {
      await api.dispatchPlan(this.planId)
      alert('派发成功')
      this.notifyDataChanged()
      await this.loadDetail()
    } catch (e) {
      alert(e.message)
    }
  }

  openProcess() {
    this.showProcess = true
    this._processForm = { action: 'submit_review', outcome: '顺利', remark: '' }
  }

  async handleProcess() {
    try {
      await api.processPlan(this.planId, this._processForm)
      alert('操作成功')
      this.showProcess = false
      this.notifyDataChanged()
      await this.loadDetail()
    } catch (e) {
      alert(e.message)
    }
  }

  openCorrection() {
    this.showCorrection = true
    this._correctionForm = { reason: '', content: '' }
  }

  async handleCorrection() {
    if (!this._correctionForm.reason || !this._correctionForm.content) {
      alert('请填写补正原因和内容')
      return
    }
    try {
      await api.submitCorrection(this.planId, this._correctionForm)
      alert('补正提交成功')
      this.showCorrection = false
      this.notifyDataChanged()
      await this.loadDetail()
    } catch (e) {
      alert(e.message)
    }
  }

  async handleApprove() {
    if (!confirm('确认复核通过并归档吗？')) return
    try {
      await api.reviewPlan(this.planId, 'approve', '复核通过')
      alert('复核通过，已归档')
      this.notifyDataChanged()
      await this.loadDetail()
    } catch (e) {
      alert(e.message)
    }
  }

  openReject() {
    this.showReject = true
    this._rejectRemark = ''
  }

  async handleReject() {
    if (!this._rejectRemark || this._rejectRemark.trim() === '') {
      alert('请填写驳回原因')
      return
    }
    try {
      await api.reviewPlan(this.planId, 'reject', this._rejectRemark)
      alert('已驳回，创意主管将重新处理')
      this.showReject = false
      this.notifyDataChanged()
      await this.loadDetail()
    } catch (e) {
      alert(e.message)
    }
  }

  openReprocess() {
    this.showReprocess = true
    this._reprocessRemark = ''
  }

  async handleReprocess() {
    if (!this._reprocessRemark || this._reprocessRemark.trim() === '') {
      alert('请填写重新处理说明')
      return
    }
    try {
      await api.reprocessPlan(this.planId, this._reprocessRemark)
      alert('重新处理成功')
      this.showReprocess = false
      this.notifyDataChanged()
      await this.loadDetail()
    } catch (e) {
      alert(e.message)
    }
  }

  render() {
    if (this.loading) return html`<div class="loading">加载中...</div>`
    if (this.error) return html`
      <button class="back-btn" @click=${() => this.dispatchEvent(new CustomEvent('back'))}>← 返回列表</button>
      <div class="error">${this.error}</div>
    `

    const plan = this.data?.plan
    if (!plan) return html`<div class="error">单据不存在</div>`

    return html`
      <button class="back-btn" @click=${() => this.dispatchEvent(new CustomEvent('back'))}>← 返回列表</button>

      <div class="plan-header">
        <h2>
          ${plan.title}
          <span class="status-tag status-${plan.status}">${plan.status}</span>
          ${plan.outcome ? html`<span class="outcome-tag outcome-${plan.outcome}">${plan.outcome}</span>` : ''}
          ${plan.is_overdue ? html`<span class="badge-overdue">逾期</span>` : ''}
          ${plan.need_correction ? html`<span class="badge-correction">待补正</span>` : ''}
          ${plan.reject_source ? html`<span class="reject-source-tag reject-source-${plan.reject_source}">${REJECT_SOURCE_LABELS[plan.reject_source]}</span>` : ''}
        </h2>

        ${plan.need_correction && plan.last_correction ? html`
          <div class="alert-correction">
            <strong>${plan.reject_source === REJECT_SOURCE.DIRECTOR_REJECT ? '驳回提示：' : '补正提示：'}</strong>${plan.last_correction}
            ${plan.reject_source === REJECT_SOURCE.DIRECTOR_REJECT ? html`<br><em style="font-size:12px;">（需由创意主管重新处理）</em>` : ''}
          </div>
        ` : ''}

        <div class="meta-row">
          <div class="meta-item">
            <div class="label">客户名称</div>
            <div class="value">${plan.client_name}</div>
          </div>
          <div class="meta-item">
            <div class="label">总预算</div>
            <div class="value">¥${plan.total_budget ? plan.total_budget.toLocaleString() : '0'}</div>
          </div>
          <div class="meta-item">
            <div class="label">截止日期</div>
            <div class="value">${plan.deadline ? new Date(plan.deadline).toLocaleDateString('zh-CN') : '-'}</div>
          </div>
          <div class="meta-item">
            <div class="label">创建时间</div>
            <div class="value">${plan.created_at ? new Date(plan.created_at).toLocaleString('zh-CN') : '-'}</div>
          </div>
        </div>

        ${plan.description ? html`<div class="description">${plan.description}</div>` : ''}
      </div>

      <div class="action-bar">
        ${this.canDispatch() ? html`
          <button class="action-btn primary" @click=${this.handleDispatch}>派发处理</button>
          <span class="role-hint">作为创意主管领取并开始处理</span>
        ` : ''}
        ${this.canProcess() ? html`
          <button class="action-btn success" @click=${this.openProcess}>处理操作</button>
          <span class="role-hint">当前由您处理中</span>
        ` : ''}
        ${this.canReprocess() ? html`
          <button class="action-btn warning" @click=${this.openReprocess}>重新处理</button>
          <span class="role-hint">客户总监已驳回，需要您重新处理</span>
        ` : ''}
        ${this.canCorrection() ? html`
          <button class="action-btn warning" @click=${this.openCorrection}>补正提交</button>
          <span class="role-hint">此单据需要您补正</span>
        ` : ''}
        ${this.canReview() ? html`
          <button class="action-btn primary" @click=${this.handleApprove}>复核通过并归档</button>
          <button class="action-btn danger" @click=${this.openReject}>复核驳回</button>
          <span class="role-hint">作为客户总监进行复核</span>
        ` : ''}
        ${plan.status === '已关闭' ? html`
          <span style="color:#38a169;font-size:13px;">✓ 已完成复核归档</span>
        ` : ''}
        ${plan.need_correction && plan.reject_source === REJECT_SOURCE.DIRECTOR_REJECT && !this.canReprocess() ? html`
          <span class="role-hint">该单据为客户总监复核驳回，需由创意主管重新处理</span>
        ` : ''}
        ${plan.need_correction && plan.reject_source === REJECT_SOURCE.CREATIVE_RETURN && !this.canCorrection() ? html`
          <span class="role-hint">该单据为创意主管退回补正，需由客户执行补正</span>
        ` : ''}
        ${!this.canDispatch() && !this.canProcess() && !this.canReprocess() && !this.canCorrection() && !this.canReview() && plan.status !== '已关闭' && !plan.need_correction ? html`
          <span class="role-hint">当前角色无操作权限</span>
        ` : ''}
      </div>

      <div class="tabs">
        <div class="tab ${this.activeTab === 'basic' ? 'active' : ''}" @click=${() => this.activeTab = 'basic'}>基本信息</div>
        <div class="tab ${this.activeTab === 'schedule' ? 'active' : ''}" @click=${() => this.activeTab = 'schedule'}>媒介排期</div>
        <div class="tab ${this.activeTab === 'budget' ? 'active' : ''}" @click=${() => this.activeTab = 'budget'}>预算核对</div>
        <div class="tab ${this.activeTab === 'effect' ? 'active' : ''}" @click=${() => this.activeTab = 'effect'}>效果复盘</div>
        <div class="tab ${this.activeTab === 'attachments' ? 'active' : ''}" @click=${() => this.activeTab = 'attachments'}>附件</div>
        <div class="tab ${this.activeTab === 'tracks' ? 'active' : ''}" @click=${() => this.activeTab = 'tracks'}>处理轨迹</div>
        <div class="tab ${this.activeTab === 'corrections' ? 'active' : ''}" @click=${() => this.activeTab = 'corrections'}>补正记录</div>
      </div>

      ${this.activeTab === 'basic' ? html`
        <div class="card">
          <h3>基本信息</h3>
          <div class="info-row"><div class="k">单据编号</div><div class="v">${plan.id}</div></div>
          <div class="info-row"><div class="k">单据标题</div><div class="v">${plan.title}</div></div>
          <div class="info-row"><div class="k">客户名称</div><div class="v">${plan.client_name}</div></div>
          <div class="info-row"><div class="k">当前状态</div><div class="v"><span class="status-tag status-${plan.status}">${plan.status}</span></div></div>
          <div class="info-row"><div class="k">处理结果</div><div class="v">${plan.outcome || '-'}</div></div>
          <div class="info-row"><div class="k">总预算</div><div class="v">¥${plan.total_budget ? plan.total_budget.toLocaleString() : '0'}</div></div>
          <div class="info-row"><div class="k">截止日期</div><div class="v">${plan.deadline ? new Date(plan.deadline).toLocaleDateString('zh-CN') : '-'}</div></div>
          <div class="info-row"><div class="k">创建人</div><div class="v">客户执行</div></div>
          <div class="info-row"><div class="k">处理人</div><div class="v">${plan.assignee ? '创意主管' : '-'}</div></div>
          <div class="info-row"><div class="k">复核人</div><div class="v">${plan.reviewer ? '客户总监' : '-'}</div></div>
          <div class="info-row"><div class="k">创建时间</div><div class="v">${plan.created_at ? new Date(plan.created_at).toLocaleString('zh-CN') : '-'}</div></div>
          <div class="info-row"><div class="k">更新时间</div><div class="v">${plan.updated_at ? new Date(plan.updated_at).toLocaleString('zh-CN') : '-'}</div></div>
          <div class="info-row"><div class="k">归档时间</div><div class="v">${plan.closed_at ? new Date(plan.closed_at).toLocaleString('zh-CN') : '-'}</div></div>
          ${plan.reject_source ? html`<div class="info-row"><div class="k">驳回来源</div><div class="v"><span class="reject-source-tag reject-source-${plan.reject_source}">${REJECT_SOURCE_LABELS[plan.reject_source]}</span></div></div>` : ''}
          ${plan.need_correction ? html`<div class="info-row"><div class="k">待补正</div><div class="v" style="color:#dd6b20;">是 — ${plan.last_correction || ''}</div></div>` : ''}
        </div>
      ` : ''}

      ${this.activeTab === 'schedule' ? html`
        <div class="card">
          <h3>媒介排期</h3>
          ${this.data.schedule?.id ? html`
            <div class="info-row"><div class="k">平台</div><div class="v">${this.data.schedule.platform}</div></div>
            <div class="info-row"><div class="k">开始日期</div><div class="v">${this.data.schedule.start_date ? new Date(this.data.schedule.start_date).toLocaleDateString('zh-CN') : '-'}</div></div>
            <div class="info-row"><div class="k">结束日期</div><div class="v">${this.data.schedule.end_date ? new Date(this.data.schedule.end_date).toLocaleDateString('zh-CN') : '-'}</div></div>
            <div class="info-row"><div class="k">广告位数量</div><div class="v">${this.data.schedule.ad_slots || 0} 个</div></div>
            <div class="info-row"><div class="k">排期摘要</div><div class="v">${this.data.schedule.summary || '-'}</div></div>
          ` : html`<div class="empty">暂无排期数据</div>`}
        </div>
      ` : ''}

      ${this.activeTab === 'budget' ? html`
        <div class="card">
          <h3>预算核对</h3>
          ${this.data.budget?.id ? html`
            <div class="info-row"><div class="k">计划预算</div><div class="v">¥${this.data.budget.planned_budget?.toLocaleString() || '0'}</div></div>
            <div class="info-row"><div class="k">实际预算</div><div class="v">¥${this.data.budget.actual_budget?.toLocaleString() || '0'}</div></div>
            <div class="info-row"><div class="k">差异</div><div class="v" style="color:${this.data.budget.variance >= 0 ? '#38a169' : '#e53e3e'}">${this.data.budget.variance >= 0 ? '+' : ''}¥${this.data.budget.variance?.toLocaleString() || '0'}</div></div>
            <div class="info-row"><div class="k">核对摘要</div><div class="v">${this.data.budget.summary || '-'}</div></div>
          ` : html`<div class="empty">暂无预算核对数据</div>`}
        </div>
      ` : ''}

      ${this.activeTab === 'effect' ? html`
        <div class="card">
          <h3>效果复盘</h3>
          ${this.data.effect?.id ? html`
            <div class="info-row"><div class="k">曝光量</div><div class="v">${this.data.effect.impressions?.toLocaleString() || '0'} 次</div></div>
            <div class="info-row"><div class="k">点击率 (CTR)</div><div class="v">${this.data.effect.click_rate?.toFixed(2) || '0'}%</div></div>
            <div class="info-row"><div class="k">转化率 (CVR)</div><div class="v">${this.data.effect.conversion_rate?.toFixed(2) || '0'}%</div></div>
            <div class="info-row"><div class="k">复盘摘要</div><div class="v">${this.data.effect.summary || '-'}</div></div>
          ` : html`<div class="empty">暂无效果复盘数据</div>`}
        </div>
      ` : ''}

      ${this.activeTab === 'attachments' ? html`
        <div class="card">
          <h3>附件列表</h3>
          ${this.data.attachments?.length ? html`
            ${this.data.attachments.map(a => html`
              <div class="attach-item">
                <span class="name">📎 ${a.file_name}</span>
                <span class="size">${(a.file_size / 1024).toFixed(1)} KB · ${new Date(a.uploaded_at).toLocaleDateString('zh-CN')}</span>
              </div>
            `)}
          ` : html`<div class="empty">暂无附件</div>`}
        </div>
      ` : ''}

      ${this.activeTab === 'tracks' ? html`
        <div class="card">
          <h3>处理轨迹</h3>
          ${this.data.tracks?.length ? html`
            ${this.data.tracks.map(t => html`
              <div class="track-item">
                <div class="time">${new Date(t.created_at).toLocaleString('zh-CN')} · <span class="who">${t.operator_name}</span></div>
                <div class="content">
                  <strong>${t.action}</strong>
                  ${t.remark ? html` — ${t.remark}` : ''}
                  ${t.from_status && t.to_status && t.from_status !== t.to_status ? html`
                    <span style="color:#999;"> (${t.from_status} → ${t.to_status})</span>
                  ` : ''}
                </div>
              </div>
            `)}
          ` : html`<div class="empty">暂无轨迹记录</div>`}
        </div>
      ` : ''}

      ${this.activeTab === 'corrections' ? html`
        <div class="card">
          <h3>补正记录（含异常原因留痕）</h3>
          ${this.data.corrections?.length ? html`
            ${this.data.corrections.map(c => html`
              <div class="corr-item ${c.is_final ? 'final' : ''}">
                <h4>
                  ${c.is_final ? '✓ 补正提交' : '⚠ 退回补正/驳回'} — ${c.operator_name}
                  ${c.reject_source ? html`<span class="reject-source-tag reject-source-${c.reject_source}">${REJECT_SOURCE_LABELS[c.reject_source]}</span>` : ''}
                  · ${new Date(c.created_at).toLocaleString('zh-CN')}
                </h4>
                <p><strong>原因：</strong>${c.reason}</p>
                ${c.content ? html`<p><strong>内容：</strong>${c.content}</p>` : ''}
              </div>
            `)}
          ` : html`<div class="empty">暂无补正记录</div>`}
        </div>
      ` : ''}

      ${this.showProcess ? html`
        <div class="modal-mask" @click=${e => { if (e.target === e.currentTarget) this.showProcess = false }}>
          <div class="modal">
            <div class="modal-header"><h3>处理媒介计划单</h3><button class="cancel-btn" @click=${() => this.showProcess = false}>×</button></div>
            <div class="modal-body">
              <div class="form-field">
                <label>操作类型</label>
                <select .value=${this._processForm?.action || 'submit_review'} @change=${e => this._processForm.action = e.target.value}>
                  <option value="submit_review">完成处理，提交复核</option>
                  <option value="return_correction">退回补正</option>
                </select>
              </div>
              ${this._processForm?.action === 'submit_review' ? html`
                <div class="form-field">
                  <label>处理结果</label>
                  <select .value=${this._processForm?.outcome || '顺利'} @change=${e => this._processForm.outcome = e.target.value}>
                    ${OUTCOMES.map(o => html`<option value=${o}>${o}</option>`)}
                  </select>
                </div>
              ` : ''}
              <div class="form-field">
                <label>${this._processForm?.action === 'return_correction' ? '退回原因 *' : '处理备注'}</label>
                <textarea .value=${this._processForm?.remark || ''}
                  @input=${e => this._processForm.remark = e.target.value}
                  placeholder=${this._processForm?.action === 'return_correction' ? '请详细说明需要补正的内容...' : '处理说明...'}></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button class="cancel-btn" @click=${() => this.showProcess = false}>取消</button>
              <button class="action-btn primary" @click=${this.handleProcess}>确认提交</button>
            </div>
          </div>
        </div>
      ` : ''}

      ${this.showCorrection ? html`
        <div class="modal-mask" @click=${e => { if (e.target === e.currentTarget) this.showCorrection = false }}>
          <div class="modal">
            <div class="modal-header"><h3>补正提交</h3><button class="cancel-btn" @click=${() => this.showCorrection = false}>×</button></div>
            <div class="modal-body">
              <div class="form-field">
                <label>补正原因 *</label>
                <input type="text" .value=${this._correctionForm?.reason || ''}
                  @input=${e => this._correctionForm.reason = e.target.value}
                  placeholder="如：预算分配明细已补充">
              </div>
              <div class="form-field">
                <label>补正内容 *</label>
                <textarea .value=${this._correctionForm?.content || ''}
                  @input=${e => this._correctionForm.content = e.target.value}
                  placeholder="详细描述补正内容..."></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button class="cancel-btn" @click=${() => this.showCorrection = false}>取消</button>
              <button class="action-btn warning" @click=${this.handleCorrection}>提交补正</button>
            </div>
          </div>
        </div>
      ` : ''}

      ${this.showReject ? html`
        <div class="modal-mask" @click=${e => { if (e.target === e.currentTarget) this.showReject = false }}>
          <div class="modal">
            <div class="modal-header"><h3>复核驳回</h3><button class="cancel-btn" @click=${() => this.showReject = false}>×</button></div>
            <div class="modal-body">
              <p style="font-size:13px;color:#555;line-height:1.7;margin-bottom:14px;">
                确定要驳回该媒介计划单吗？创意主管需要重新处理后再提交复核。驳回原因将留痕入库。
              </p>
              <div class="form-field">
                <label>驳回原因 *</label>
                <textarea .value=${this._rejectRemark || ''}
                  @input=${e => this._rejectRemark = e.target.value}
                  placeholder="请详细说明驳回原因，如：数据来源不一致、预算超标等..."></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button class="cancel-btn" @click=${() => this.showReject = false}>取消</button>
              <button class="action-btn danger" @click=${this.handleReject}>确认驳回</button>
            </div>
          </div>
        </div>
      ` : ''}

      ${this.showReprocess ? html`
        <div class="modal-mask" @click=${e => { if (e.target === e.currentTarget) this.showReprocess = false }}>
          <div class="modal">
            <div class="modal-header"><h3>重新处理</h3><button class="cancel-btn" @click=${() => this.showReprocess = false}>×</button></div>
            <div class="modal-body">
              <p style="font-size:13px;color:#555;line-height:1.7;margin-bottom:14px;">
                客户总监已驳回该媒介计划单，请根据驳回原因重新处理。处理内容将留痕入库。
              </p>
              <div class="form-field">
                <label>重新处理说明 *</label>
                <textarea .value=${this._reprocessRemark || ''}
                  @input=${e => this._reprocessRemark = e.target.value}
                  placeholder="请详细说明重新处理的内容，如：已修正数据冲突、已补充证据等..."></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button class="cancel-btn" @click=${() => this.showReprocess = false}>取消</button>
              <button class="action-btn warning" @click=${this.handleReprocess}>确认重新处理</button>
            </div>
          </div>
        </div>
      ` : ''}
    `
  }
}

customElements.define('plan-detail', PlanDetail)
