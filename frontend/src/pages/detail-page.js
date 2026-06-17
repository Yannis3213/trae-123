import { LitElement, html, css } from 'lit';

export class DetailPage extends LitElement {
  static get properties() {
    return {
      orderId: { type: String },
      currentUser: { type: Object },
      order: { type: Object },
      loading: { type: Boolean },
      showReturnDialog: { type: Boolean },
      returnReason: { type: String },
      showFixDialog: { type: Boolean },
      fixBooking: { type: Object },
      showVerificationDialog: { type: Boolean },
      verificationForm: { type: Object },
      showFeedbackDialog: { type: Boolean },
      feedbackForm: { type: Object },
      showAbnormalEntry: { type: Boolean },
      showTimeoutDialog: { type: Boolean },
      timeoutDisposal: { type: String },
      showConflictDialog: { type: Boolean },
      conflictAction: { type: String },
      conflictRemark: { type: String },
    };
  }

  constructor() {
    super();
    this.order = null;
    this.loading = true;
    this.showReturnDialog = false;
    this.returnReason = '';
    this.showFixDialog = false;
    this.fixBooking = { hasContract: false, hasIdCard: false, hasHealthDeclaration: false };
    this.showVerificationDialog = false;
    this.verificationForm = { sessionsUsed: '', coachName: '', signatureImage: '', remark: '' };
    this.showFeedbackDialog = false;
    this.feedbackForm = {
      trainingContent: '', satisfactionScore: 5, memberComment: '',
      hasPhotoEvidence: false, hasVideoEvidence: false, evidenceRemark: '',
    };
    this.showAbnormalEntry = false;
    this.showTimeoutDialog = false;
    this.timeoutDisposal = '';
    this.showConflictDialog = false;
    this.conflictAction = '';
    this.conflictRemark = '';
  }

  static get styles() {
    return css`
      :host { display: block; }
      .detail-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
      .info-row { display: flex; padding: 6px 0; border-bottom: 1px dashed #ebeef5; }
      .info-row:last-child { border-bottom: none; }
      .info-label { color: #909399; min-width: 100px; flex-shrink: 0; }
      .info-value { color: #303133; flex: 1; }
      .evidence-list { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
      .evidence-item { display: flex; align-items: center; gap: 4px; padding: 4px 8px; background: #fff; border-radius: 4px; font-size: 12px; }
      .evidence-item.ok { color: #67c23a; background: #f0f9eb; }
      .evidence-item.no { color: #f56c6c; background: #fef0f0; }
      .dialog-mask { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; }
      .dialog { background: #fff; border-radius: 8px; padding: 24px; min-width: 400px; max-width: 600px; max-height: 80vh; overflow-y: auto; }
      .dialog-title { font-size: 16px; font-weight: 600; margin-bottom: 16px; }
      .dialog-footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
      .action-bar { display: flex; gap: 8px; justify-content: flex-end; margin-bottom: 16px; flex-wrap: wrap; }
      .abnormal-banner { background: linear-gradient(135deg, #fef0f0 0%, #fde2e2 100%); border-left: 4px solid #f56c6c; padding: 12px 16px; border-radius: 4px; margin-bottom: 16px; }
      .abnormal-banner h4 { color: #f56c6c; margin-bottom: 8px; font-size: 14px; }
      .abnormal-banner ul { color: #f56c6c; margin-left: 20px; font-size: 13px; }
      .timeout-banner { background: linear-gradient(135deg, #fdf6ec 0%, #faecd8 100%); border-left: 4px solid #e6a23c; padding: 12px 16px; border-radius: 4px; margin-bottom: 16px; }
      .timeout-banner h4 { color: #e6a23c; margin-bottom: 8px; font-size: 14px; }
      .timeout-banner p { color: #e6a23c; font-size: 13px; margin: 4px 0; }
      .conflict-banner { background: linear-gradient(135deg, #fef0f0 0%, #fde2e2 100%); border-left: 4px solid #f56c6c; padding: 12px 16px; border-radius: 4px; margin-bottom: 16px; }
      .conflict-banner h4 { color: #f56c6c; margin-bottom: 8px; font-size: 14px; display: flex; justify-content: space-between; align-items: center; }
      .conflict-banner ul { color: #f56c6c; margin-left: 20px; font-size: 13px; }
      .conflict-banner li { margin-bottom: 4px; }
      .conflict-btn { background: #fef0f0; color: #f56c6c; border: 1px solid #fbc4c4; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-size: 14px; }
      .conflict-btn:hover { background: #fde2e2; }
      .form-radio-group { display: flex; flex-direction: column; gap: 8px; }
      .form-radio { display: flex; align-items: center; gap: 8px; cursor: pointer; font-size: 14px; color: #606266; }
      .form-radio input { cursor: pointer; }
      .btn-danger { background: #f56c6c; color: #fff; border: 1px solid #f56c6c; padding: 8px 16px; border-radius: 4px; cursor: pointer; }
      .btn-danger:hover { background: #f78989; }
      .btn-danger:disabled { background: #f0b6b6; border-color: #f0b6b6; cursor: not-allowed; }
      .process-flow { display: flex; justify-content: space-between; margin-bottom: 24px; position: relative; }
      .process-flow::before { content: ''; position: absolute; top: 15px; left: 10%; right: 10%; height: 2px; background: #e4e7ed; z-index: 0; }
      .flow-node { position: relative; z-index: 1; text-align: center; flex: 1; }
      .flow-dot { width: 30px; height: 30px; border-radius: 50%; background: #fff; border: 2px solid #dcdfe6; color: #c0c4cc; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600; }
      .flow-node.active .flow-dot { background: #409eff; border-color: #409eff; color: #fff; }
      .flow-node.done .flow-dot { background: #67c23a; border-color: #67c23a; color: #fff; }
      .flow-label { margin-top: 8px; font-size: 13px; color: #606266; }
      .flow-node.active .flow-label { color: #409eff; font-weight: 500; }
      .flow-node.done .flow-label { color: #67c23a; }
      .checkbox-group { display: flex; flex-direction: column; gap: 8px; }
      .checkbox-item { display: flex; align-items: center; gap: 8px; }
      .abnormal-entry-btn { background: #fef0f0; color: #f56c6c; border: 1px solid #fbc4c4; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-size: 14px; }
      .abnormal-entry-btn:hover { background: #fde2e2; }
      .timeout-btn { background: #fdf6ec; color: #e6a23c; border: 1px solid #f5dab1; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-size: 14px; }
      .timeout-btn:hover { background: #faecd8; }
      .timeout-btn.danger { background: #fef0f0; color: #f56c6c; border-color: #fbc4c4; }
      .timeout-btn.danger:hover { background: #fde2e2; }
      .section-action-bar { display: flex; justify-content: flex-end; margin-top: 12px; }
      .form-row { display: flex; gap: 12px; margin-bottom: 12px; }
      .form-row .form-item { flex: 1; margin-bottom: 0; }
      .star-select { display: flex; gap: 4px; }
      .star-btn { background: none; border: none; font-size: 20px; cursor: pointer; padding: 0; color: #dcdfe6; }
      .star-btn.active { color: #f7ba2a; }
      .responsible-card {
        background: linear-gradient(135deg, #ecf5ff 0%, #d9ecff 100%);
        border-radius: 8px; padding: 16px; margin-bottom: 16px;
      }
      .responsible-card.warning {
        background: linear-gradient(135deg, #fdf6ec 0%, #faecd8 100%);
      }
      .responsible-card.danger {
        background: linear-gradient(135deg, #fef0f0 0%, #fde2e2 100%);
      }
      .responsible-header {
        display: flex; align-items: center; justify-content: space-between;
        margin-bottom: 8px;
      }
      .responsible-title { font-size: 14px; font-weight: 500; color: #606266; }
      .responsible-name { font-size: 18px; font-weight: 600; color: #303133; }
      .responsible-reason { font-size: 12px; color: #909399; margin-top: 4px; }
      .node-tag {
        display: inline-block; padding: 2px 8px; border-radius: 10px;
        font-size: 12px; background: #ecf5ff; color: #409eff;
      }
    `;
  }

  firstUpdated() { this.loadDetail(); }

  updated(changedProps) {
    if (changedProps.has('orderId') && this.orderId) { this.loadDetail(); }
  }

  async loadDetail() {
    this.loading = true;
    try {
      const operatorId = this.currentUser?.id ? `?operatorId=${this.currentUser.id}` : '';
      const res = await fetch(`/api/course-orders/${this.orderId}${operatorId}`);
      this.order = await res.json();
    } catch (e) { console.error('加载详情失败', e); }
    this.loading = false;
  }

  goBack() { window.location.hash = '#/'; }

  get canSubmit() {
    return this.currentUser?.role === 'consultant'
      && this.order?.status === 'pending_fix'
      && this.order?.currentNode === 'booking';
  }
  get canSupervisorReview() { return this.currentUser?.role === 'supervisor' && this.order?.status === 'reviewing'; }
  get canReturn() { return this.currentUser?.role === 'supervisor' && this.order?.status === 'reviewing'; }
  get canFix() {
    return this.currentUser?.role === 'consultant'
      && this.order?.status === 'pending_fix'
      && this.order?.currentNode === 'booking';
  }
  get canComplete() { return this.currentUser?.role === 'manager' && this.order?.status === 'reviewing'; }
  get canSaveVerification() {
    if (this.currentUser?.role !== 'supervisor') return false;
    if (this.order?.status === 'completed') return false;
    if (this.order?.currentNode === 'booking') return false;
    return this.order?.currentNode === 'verification' || this.order?.currentNode === 'feedback';
  }
  get canSaveFeedback() {
    if (!['supervisor', 'consultant'].includes(this.currentUser?.role)) return false;
    if (this.order?.status === 'completed') return false;
    if (this.order?.currentNode === 'booking') return false;
    if (this.order?.currentNode === 'verification') return false;
    return this.order?.currentNode === 'feedback';
  }
  get canHandleTimeout() {
    if (!['supervisor', 'manager'].includes(this.currentUser?.role)) return false;
    return this.order?.warningLevel === 'overdue' || this.order?.warningLevel === 'warning';
  }
  get canResolveConflict() {
    if (!this.order?.statusConflict?.hasConflict) return false;
    return this.order?.canResolveConflict?.canResolve;
  }
  get hasAbnormal() { return this.order?.auditRemark || this.order?.reviewResult?.abnormalReasons?.length > 0; }
  get hasTimeout() { return this.order?.warningLevel === 'overdue' || this.order?.warningLevel === 'warning'; }

  get flowNodes() {
    const status = this.order?.status;
    const currentNode = this.order?.currentNode;
    const nodes = [
      { key: 'booking', label: '私教预约' },
      { key: 'verification', label: '课时核销' },
      { key: 'feedback', label: '训练反馈' },
      { key: 'completed', label: '办结' },
    ];
    return nodes.map((node) => {
      let done = false;
      let active = false;
      if (status === 'completed') { done = true; }
      else if (currentNode === node.key) { active = true; }
      else {
        const nodeOrder = ['booking', 'verification', 'feedback', 'completed'];
        const currentIdx = nodeOrder.indexOf(currentNode);
        const nodeIdx = nodeOrder.indexOf(node.key);
        done = nodeIdx < currentIdx;
      }
      return { ...node, done, active };
    });
  }

  getResponsibleCardClass() {
    if (this.order?.warningLevel === 'overdue') return 'danger';
    if (this.order?.warningLevel === 'warning') return 'warning';
    return '';
  }

  openFixDialog() {
    this.fixBooking = {
      hasContract: this.order?.bookings?.[0]?.hasContract || false,
      hasIdCard: this.order?.bookings?.[0]?.hasIdCard || false,
      hasHealthDeclaration: this.order?.bookings?.[0]?.hasHealthDeclaration || false,
    };
    this.showFixDialog = true;
  }

  closeFixDialog() { this.showFixDialog = false; }

  async handleFix() {
    try {
      const res = await fetch(`/api/course-orders/${this.orderId}/fix`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operatorId: this.currentUser?.id, fixData: { booking: this.fixBooking } }),
      });
      if (res.ok) { alert('补正成功'); this.showFixDialog = false; this.loadDetail(); }
      else { const err = await res.json(); alert(err.message || '补正失败'); }
    } catch (e) { alert('操作失败'); }
  }

  openVerificationDialog() {
    const v = this.order?.verifications?.[0];
    this.verificationForm = {
      sessionsUsed: v ? String(v.sessionsUsed) : '',
      coachName: v?.coachName || '',
      signatureImage: v?.signatureImage || '',
      remark: v?.remark || '',
    };
    this.showVerificationDialog = true;
  }

  closeVerificationDialog() { this.showVerificationDialog = false; }

  async handleSaveVerification() {
    try {
      const res = await fetch(`/api/course-orders/${this.orderId}/save-verification`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operatorId: this.currentUser?.id,
          data: { ...this.verificationForm, sessionsUsed: parseInt(this.verificationForm.sessionsUsed) || 0 },
        }),
      });
      if (res.ok) { alert('课时核销保存成功'); this.showVerificationDialog = false; this.loadDetail(); }
      else { const err = await res.json(); alert(err.message || '保存失败'); }
    } catch (e) { alert('操作失败'); }
  }

  openFeedbackDialog() {
    const f = this.order?.feedbacks?.[0];
    this.feedbackForm = {
      trainingContent: f?.trainingContent || '',
      satisfactionScore: f?.satisfactionScore || 5,
      memberComment: f?.memberComment || '',
      hasPhotoEvidence: f?.hasPhotoEvidence || false,
      hasVideoEvidence: f?.hasVideoEvidence || false,
      evidenceRemark: f?.evidenceRemark || '',
    };
    this.showFeedbackDialog = true;
  }

  closeFeedbackDialog() { this.showFeedbackDialog = false; }

  async handleSaveFeedback() {
    try {
      const res = await fetch(`/api/course-orders/${this.orderId}/save-feedback`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operatorId: this.currentUser?.id, data: this.feedbackForm }),
      });
      if (res.ok) { alert('训练反馈保存成功'); this.showFeedbackDialog = false; this.loadDetail(); }
      else { const err = await res.json(); alert(err.message || '保存失败'); }
    } catch (e) { alert('操作失败'); }
  }

  async handleSubmitReview() {
    if (!confirm('确认提交复核？')) return;
    try {
      const res = await fetch(`/api/course-orders/${this.orderId}/submit-review`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operatorId: this.currentUser?.id }),
      });
      if (res.ok) { alert('提交成功'); this.loadDetail(); }
      else { const err = await res.json(); alert(err.message || '提交失败'); }
    } catch (e) { alert('操作失败'); }
  }

  async handleSupervisorReview() {
    try {
      const res = await fetch(`/api/course-orders/${this.orderId}/supervisor-review`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operatorId: this.currentUser?.id }),
      });
      if (res.ok) {
        const data = await res.json();
        alert(data.reviewResult?.passed ? '复核通过，无异常' : '复核发现异常：\n' + (data.reviewResult?.abnormalReasons?.join('\n') || ''));
        this.loadDetail();
      } else { const err = await res.json(); alert(err.message || '复核失败'); }
    } catch (e) { alert('操作失败'); }
  }

  openReturnDialog() { this.returnReason = ''; this.showReturnDialog = true; }
  closeReturnDialog() { this.showReturnDialog = false; }

  async handleReturn() {
    if (!this.returnReason.trim()) { alert('请填写退回原因'); return; }
    try {
      const res = await fetch(`/api/course-orders/${this.orderId}/return-fix`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operatorId: this.currentUser?.id, reason: this.returnReason }),
      });
      if (res.ok) { alert('退回成功'); this.showReturnDialog = false; this.loadDetail(); }
      else { const err = await res.json(); alert(err.message || '退回失败'); }
    } catch (e) { alert('操作失败'); }
  }

  async handleComplete() {
    if (!confirm('确认办结此课程单？')) return;
    try {
      const res = await fetch(`/api/course-orders/${this.orderId}/complete`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operatorId: this.currentUser?.id }),
      });
      if (res.ok) { alert('办结成功'); this.loadDetail(); }
      else { const err = await res.json(); alert(err.message || '办结失败'); }
    } catch (e) { alert('操作失败'); }
  }

  openTimeoutDialog() {
    this.timeoutDisposal = '';
    this.showTimeoutDialog = true;
  }

  closeTimeoutDialog() { this.showTimeoutDialog = false; }

  async handleTimeoutDisposal() {
    if (!this.timeoutDisposal.trim()) { alert('请填写处置措施'); return; }
    try {
      const res = await fetch(`/api/course-orders/${this.orderId}/handle-timeout`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operatorId: this.currentUser?.id, disposal: this.timeoutDisposal }),
      });
      if (res.ok) { alert('处置记录已保存'); this.showTimeoutDialog = false; this.loadDetail(); }
      else { const err = await res.json(); alert(err.message || '处置失败'); }
    } catch (e) { alert('操作失败'); }
  }

  getAllowedConflictActions() {
    if (!this.order?.canResolveConflict?.allowedActions) return [];
    const actionMap = {
      reset_to_booking: '重置节点到私教预约',
      fix_records: '补录缺失记录',
      void_order: '作废订单',
    };
    return this.order.canResolveConflict.allowedActions.map(value => ({
      value,
      label: actionMap[value] || value,
    }));
  }

  openConflictDialog() {
    this.conflictAction = '';
    this.conflictRemark = '';
    this.showConflictDialog = true;
  }

  closeConflictDialog() {
    this.showConflictDialog = false;
    this.conflictAction = '';
    this.conflictRemark = '';
  }

  async handleResolveConflict() {
    if (!this.conflictAction) { alert('请选择处置方式'); return; }
    try {
      const res = await fetch(`/api/course-orders/${this.orderId}/resolve-conflict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operatorId: this.currentUser?.id,
          action: this.conflictAction,
          remark: this.conflictRemark,
        }),
      });
      if (res.ok) {
        alert('状态冲突已处置');
        this.showConflictDialog = false;
        this.loadDetail();
      } else {
        const err = await res.json();
        alert(err.message || '处置失败');
      }
    } catch (e) {
      alert('网络错误，请稍后重试');
    }
  }

  render() {
    if (this.loading) return html`<div class="empty">加载中...</div>`;
    if (!this.order) return html`<div class="empty">未找到课程单</div>`;

    const booking = this.order.bookings?.[0];
    const verification = this.order.verifications?.[0];
    const feedback = this.order.feedbacks?.[0];
    const isOverdue = this.order.warningLevel === 'overdue';
    const isWarning = this.order.warningLevel === 'warning';

    return html`
      <div class="breadcrumb">
        <a @click="${this.goBack}">课程单列表</a>
        <span class="breadcrumb-separator">/</span>
        <span>课程单详情</span>
      </div>

      <div class="page-header">
        <h1 class="page-title">课程单详情 - ${this.order.orderNo}</h1>
        <div class="action-bar">
          ${this.order.statusConflict?.hasConflict && this.canResolveConflict ? html`
            <button class="conflict-btn" @click="${this.openConflictDialog}">状态冲突处置</button>` : ''}
          ${this.canFix ? html`<button class="btn btn-warning" @click="${this.openFixDialog}">补正预约材料</button>` : ''}
          ${this.canSaveVerification ? html`<button class="btn btn-primary" @click="${this.openVerificationDialog}">办理课时核销</button>` : ''}
          ${this.canSaveFeedback ? html`<button class="btn btn-primary" @click="${this.openFeedbackDialog}">办理训练反馈</button>` : ''}
          ${this.canSubmit ? html`<button class="btn btn-primary" @click="${this.handleSubmitReview}">提交复核</button>` : ''}
          ${this.canSupervisorReview ? html`<button class="btn btn-primary" @click="${this.handleSupervisorReview}">复核校验</button>` : ''}
          ${this.canReturn ? html`<button class="btn btn-danger" @click="${this.openReturnDialog}">退回补正</button>` : ''}
          ${this.canComplete ? html`<button class="btn btn-success" @click="${this.handleComplete}">确认办结</button>` : ''}
          ${this.canHandleTimeout ? html`
            <button class="timeout-btn ${isOverdue ? 'danger' : ''}" @click="${this.openTimeoutDialog}">
              ${isOverdue ? '逾期处置' : '临期处置'}
            </button>` : ''}
          <button class="abnormal-entry-btn" @click="${() => (this.showAbnormalEntry = !this.showAbnormalEntry)}">
            ${this.showAbnormalEntry ? '隐藏异常入口' : '异常入口'}
          </button>
        </div>
      </div>

      ${this.order.statusConflict?.hasConflict ? html`
        <div class="conflict-banner">
          <h4>
            <span>⚠️ 状态冲突告警</span>
            ${this.canResolveConflict ? html`<button class="conflict-btn" style="padding: 4px 12px; font-size: 12px;" @click="${this.openConflictDialog}">立即处置</button>` : ''}
          </h4>
          <ul>${this.order.statusConflict.reasons?.map(r => html`<li>${r}</li>`)}</ul>
        </div>` : ''}

      <div class="responsible-card ${this.getResponsibleCardClass()}">
        <div class="responsible-header">
          <span class="responsible-title">责任归属</span>
          <span class="node-tag">当前节点：${this.order.nodeLabel}</span>
        </div>
        <div class="responsible-name">
          ${this.order.responsibleInfo?.name || '暂无'}
          <span style="font-size: 14px; font-weight: normal; margin-left: 8px; color: #909399;">
            （${this.getRoleLabel(this.order.responsibleInfo?.role)}）
          </span>
        </div>
        <div class="responsible-reason">
          ${this.order.responsibleInfo?.reason || '无'}
        </div>
        ${this.order.timeoutReason ? html`
          <div style="margin-top: 8px; font-size: 12px; color: ${isOverdue ? '#f56c6c' : '#e6a23c'};">
            ⚠️ ${this.order.timeoutReason}
          </div>` : ''}
      </div>

      ${this.showAbnormalEntry ? html`
        <div class="card" style="border: 2px solid #f56c6c;">
          <h3 style="color: #f56c6c; margin-bottom: 12px;">🔍 异常诊断报告</h3>
          ${this.order.reviewResult?.abnormalReasons?.length > 0 ? html`
            <div class="abnormal-banner">
              <h4>存在 ${this.order.reviewResult.abnormalReasons.length} 项异常</h4>
              <ul>${this.order.reviewResult.abnormalReasons.map((r) => html`<li>${r}</li>`)}</ul>
            </div>
            ${this.order.reviewResult.bookingIssues?.length > 0 ? html`
              <div style="margin-top: 12px;"><strong style="color: #e6a23c;">📋 预约材料问题：</strong>
              <ul>${this.order.reviewResult.bookingIssues.map((i) => html`<li style="color: #606266;">${i}</li>`)}</ul></div>` : ''}
            ${this.order.reviewResult.verificationIssues?.length > 0 ? html`
              <div style="margin-top: 12px;"><strong style="color: #e6a23c;">⏰ 核销时限问题：</strong>
              <ul>${this.order.reviewResult.verificationIssues.map((i) => html`<li style="color: #606266;">${i}</li>`)}</ul></div>` : ''}
            ${this.order.reviewResult.feedbackIssues?.length > 0 ? html`
              <div style="margin-top: 12px;"><strong style="color: #e6a23c;">📸 反馈证据问题：</strong>
              <ul>${this.order.reviewResult.feedbackIssues.map((i) => html`<li style="color: #606266;">${i}</li>`)}</ul></div>` : ''}
          ` : html`<p style="color: #67c23a;">✅ 无异常，所有校验均通过</p>`}
        </div>` : ''}

      ${this.hasAbnormal && !this.showAbnormalEntry ? html`
        <div class="abnormal-banner">
          <h4>⚠️ 存在异常记录</h4>
          <p style="color: #f56c6c; font-size: 13px;">${this.order.auditRemark || '点击「异常入口」查看详情'}</p>
        </div>` : ''}

      ${this.hasTimeout && !this.hasAbnormal ? html`
        <div class="timeout-banner">
          <h4>⏰ ${isOverdue ? '已逾期' : '临期提醒'}</h4>
          <p>${this.order.timeoutReason || (isOverdue ? '该课程单已超过截止日期' : '该课程单即将到期，请尽快处理')}</p>
          ${this.canHandleTimeout ? html`
            <button class="timeout-btn ${isOverdue ? 'danger' : ''}" style="margin-top: 8px;" @click="${this.openTimeoutDialog}">
              立即处置
            </button>` : ''}
        </div>` : ''}

      <div class="card">
        <h3 class="section-title">流程状态</h3>
        <div class="process-flow">
          ${this.flowNodes.map((node, idx) => html`
            <div class="flow-node ${node.done ? 'done' : ''} ${node.active ? 'active' : ''}">
              <div class="flow-dot">${node.done ? '✓' : idx + 1}</div>
              <div class="flow-label">${node.label}</div>
            </div>`)}
        </div>
        <div style="text-align: center;">
          <span class="tag ${this.getStatusTagClass(this.order.status)}" style="font-size: 14px; padding: 4px 12px;">
            当前状态：${this.order.statusText}
          </span>
          <span class="tag ${this.getWarningTagClass(this.order.warningLevel)}" style="font-size: 14px; padding: 4px 12px; margin-left: 8px;">
            ${this.order.warningText} (${this.order.daysLeft >= 0 ? `剩余${this.order.daysLeft}天` : `逾期${Math.abs(this.order.daysLeft)}天`})
          </span>
        </div>
      </div>

      <div class="card">
        <h3 class="section-title">基本信息</h3>
        <div class="detail-grid">
          <div class="detail-item"><span class="detail-label">课程单号：</span><span class="detail-value"><code>${this.order.orderNo}</code></span></div>
          <div class="detail-item"><span class="detail-label">会员姓名：</span><span class="detail-value">${this.order.memberName}</span></div>
          <div class="detail-item"><span class="detail-label">联系电话：</span><span class="detail-value">${this.order.memberPhone}</span></div>
          <div class="detail-item"><span class="detail-label">课程名称：</span><span class="detail-value">${this.order.courseName}</span></div>
          <div class="detail-item"><span class="detail-label">总课时：</span><span class="detail-value">${this.order.totalSessions} 节</span></div>
          <div class="detail-item"><span class="detail-label">剩余课时：</span><span class="detail-value">${this.order.remainingSessions} 节</span></div>
          <div class="detail-item"><span class="detail-label">课程金额：</span><span class="detail-value">¥${this.order.amount}</span></div>
          <div class="detail-item"><span class="detail-label">截止日期：</span><span class="detail-value">${this.formatDate(this.order.deadline)}</span></div>
          <div class="detail-item"><span class="detail-label">会籍顾问：</span><span class="detail-value">${this.order.consultant?.name || '-'}</span></div>
          <div class="detail-item"><span class="detail-label">私教主管：</span><span class="detail-value">${this.order.supervisor?.name || '-'}</span></div>
          <div class="detail-item"><span class="detail-label">门店经理：</span><span class="detail-value">${this.order.manager?.name || '-'}</span></div>
          <div class="detail-item"><span class="detail-label">当前节点：</span><span class="detail-value"><span class="node-tag">${this.order.nodeLabel}</span></span></div>
        </div>
      </div>

      <div class="detail-grid-3">
        <div class="card">
          <h3 class="section-title">📅 私教预约</h3>
          ${booking ? html`
            <div class="info-row"><span class="info-label">预约时间</span><span class="info-value">${this.formatDateTime(booking.bookingTime)}</span></div>
            <div class="info-row"><span class="info-label">教练</span><span class="info-value">${booking.coachName}</span></div>
            <div class="info-row"><span class="info-label">场地</span><span class="info-value">${booking.venue || '-'}</span></div>
            <div class="info-row"><span class="info-label">状态</span><span class="info-value">
              <span class="tag ${booking.isComplete ? 'tag-success' : 'tag-warning'}">${booking.isComplete ? '已完成' : '待补正'}</span>
            </span></div>
            <div class="divider"></div>
            <div style="font-size: 13px; color: #606266; margin-bottom: 8px;">材料清单：</div>
            <div class="evidence-list">
              <span class="evidence-item ${booking.hasContract ? 'ok' : 'no'}">${booking.hasContract ? '✓' : '✗'} 合同</span>
              <span class="evidence-item ${booking.hasIdCard ? 'ok' : 'no'}">${booking.hasIdCard ? '✓' : '✗'} 身份证</span>
              <span class="evidence-item ${booking.hasHealthDeclaration ? 'ok' : 'no'}">${booking.hasHealthDeclaration ? '✓' : '✗'} 健康声明</span>
            </div>
            ${booking.materialRemark ? html`<div style="margin-top: 12px; font-size: 12px; color: #909399;">备注：${booking.materialRemark}</div>` : ''}
          ` : html`<div class="empty" style="padding: 30px 0;">暂无预约记录</div>`}
          ${this.canFix ? html`<div class="section-action-bar"><button class="btn btn-warning btn-sm" @click="${this.openFixDialog}">补正预约材料</button></div>` : ''}
        </div>

        <div class="card">
          <h3 class="section-title">✅ 课时核销</h3>
          ${verification ? html`
            <div class="info-row"><span class="info-label">核销时间</span><span class="info-value">${this.formatDateTime(verification.verificationTime)}</span></div>
            <div class="info-row"><span class="info-label">核销课时</span><span class="info-value">${verification.sessionsUsed} 节</span></div>
            <div class="info-row"><span class="info-label">教练</span><span class="info-value">${verification.coachName}</span></div>
            <div class="info-row"><span class="info-label">状态</span><span class="info-value">
              <span class="tag ${verification.status === 'normal' ? 'tag-success' : 'tag-danger'}">${verification.status === 'normal' ? '正常' : '逾期'}</span>
            </span></div>
            <div class="divider"></div>
            <div style="font-size: 13px; color: #606266; margin-bottom: 8px;">签字确认：</div>
            <span class="tag ${verification.signatureImage ? 'tag-success' : 'tag-danger'}">${verification.signatureImage ? '✓ 已签字' : '✗ 未签字'}</span>
            ${verification.remark ? html`<div style="margin-top: 12px; font-size: 12px; color: #909399;">备注：${verification.remark}</div>` : ''}
          ` : html`<div class="empty" style="padding: 30px 0;">暂无核销记录${this.canSaveVerification ? '，请办理' : ''}</div>`}
          ${this.canSaveVerification ? html`<div class="section-action-bar"><button class="btn btn-primary btn-sm" @click="${this.openVerificationDialog}">${verification ? '修改核销' : '办理核销'}</button></div>` : ''}
          ${!this.canSaveVerification ? html`
            <div style="margin-top: 8px; font-size: 12px; color: #e6a23c;">
              ⚠️ ${this.order?.currentNode === 'booking'
                ? `当前节点【${this.order?.nodeLabel}】（${this.order?.statusText}）不可办理核销，请先由会籍顾问完成预约材料补正并提交复核`
                : `当前节点【${this.order?.nodeLabel}】不可办理核销，仅可在【课时核销】阶段办理`}
            </div>` : ''}
        </div>

        <div class="card">
          <h3 class="section-title">💪 训练反馈</h3>
          ${feedback ? html`
            <div class="info-row"><span class="info-label">训练日期</span><span class="info-value">${this.formatDate(feedback.trainingDate)}</span></div>
            <div class="info-row"><span class="info-label">训练时长</span><span class="info-value">${feedback.trainingDuration} 分钟</span></div>
            <div class="info-row"><span class="info-label">满意度</span><span class="info-value">${'⭐'.repeat(feedback.satisfactionScore) || '未评价'}</span></div>
            <div class="info-row"><span class="info-label">训练内容</span><span class="info-value">${feedback.trainingContent || '-'}</span></div>
            <div class="divider"></div>
            <div style="font-size: 13px; color: #606266; margin-bottom: 8px;">证据材料：</div>
            <div class="evidence-list">
              <span class="evidence-item ${feedback.hasPhotoEvidence ? 'ok' : 'no'}">${feedback.hasPhotoEvidence ? '✓' : '✗'} 照片</span>
              <span class="evidence-item ${feedback.hasVideoEvidence ? 'ok' : 'no'}">${feedback.hasVideoEvidence ? '✓' : '✗'} 视频</span>
            </div>
            ${feedback.memberComment ? html`<div style="margin-top: 12px; font-size: 12px; color: #909399;">会员评价：${feedback.memberComment}</div>` : ''}
            ${feedback.evidenceRemark ? html`<div style="margin-top: 8px; font-size: 12px; color: #909399;">证据备注：${feedback.evidenceRemark}</div>` : ''}
          ` : html`<div class="empty" style="padding: 30px 0;">暂无反馈记录${this.canSaveFeedback ? '，请办理' : ''}</div>`}
          ${this.canSaveFeedback ? html`<div class="section-action-bar"><button class="btn btn-primary btn-sm" @click="${this.openFeedbackDialog}">${feedback ? '修改反馈' : '办理反馈'}</button></div>` : ''}
          ${!this.canSaveFeedback ? html`
            <div style="margin-top: 8px; font-size: 12px; color: #e6a23c;">
              ⚠️ ${this.order?.currentNode === 'booking'
                ? `当前节点【${this.order?.nodeLabel}】（${this.order?.statusText}）不可提交反馈，请先完成预约和课时核销`
                : this.order?.currentNode === 'verification'
                ? `当前节点【${this.order?.nodeLabel}】不可提交反馈，请先完成课时核销`
                : `当前节点【${this.order?.nodeLabel}】不可提交反馈，仅可在【训练反馈】阶段提交`}
            </div>` : ''}
        </div>
      </div>

      <div class="card">
        <h3 class="section-title">📋 审计日志 (追溯)</h3>
        ${this.order.auditLogs?.length > 0 ? html`
          <div class="timeline">
            ${this.order.auditLogs.map((log) => html`
              <div class="timeline-item ${log.isAbnormal ? 'abnormal' : ''}">
                <div class="timeline-title">
                  ${log.actionName}
                  ${log.isAbnormal ? html`<span class="tag tag-danger" style="margin-left: 8px;">异常</span>` : ''}
                </div>
                <div class="timeline-time">
                  ${this.formatDateTime(log.createdAt)}
                  ${log.operatorName ? ` · ${log.operatorName}` : ''}
                  ${log.operatorRole ? `(${this.getRoleLabel(log.operatorRole)})` : ''}
                </div>
                <div class="timeline-desc">${log.description}</div>
                ${log.abnormalReason ? html`<div class="timeline-abnormal">异常原因：${log.abnormalReason}</div>` : ''}
                ${log.fromStatus && log.toStatus ? html`
                  <div style="font-size: 12px; color: #909399; margin-top: 4px;">
                    状态变更：${this.getStatusText(log.fromStatus)} → ${this.getStatusText(log.toStatus)}
                  </div>` : ''}
              </div>`)}
          </div>` : html`<div class="empty">暂无审计日志</div>`}
      </div>

      ${this.showReturnDialog ? html`
        <div class="dialog-mask" @click="${this.closeReturnDialog}">
          <div class="dialog" @click="${(e) => e.stopPropagation()}">
            <div class="dialog-title">退回补正</div>
            <div class="form-item"><label class="form-label">退回原因</label>
              <textarea class="form-textarea" .value="${this.returnReason}" @input="${(e) => (this.returnReason = e.target.value)}" placeholder="请输入退回原因..."></textarea>
            </div>
            <div class="dialog-footer">
              <button class="btn" @click="${this.closeReturnDialog}">取消</button>
              <button class="btn btn-danger" @click="${this.handleReturn}">确认退回</button>
            </div>
          </div>
        </div>` : ''}

      ${this.showFixDialog ? html`
        <div class="dialog-mask" @click="${this.closeFixDialog}">
          <div class="dialog" @click="${(e) => e.stopPropagation()}">
            <div class="dialog-title">补正预约材料</div>
            <div style="margin-bottom: 12px; color: #909399; font-size: 13px;">请勾选已补正的预约材料：</div>
            <div class="checkbox-group">
              <label class="checkbox-item"><input type="checkbox" ?checked="${this.fixBooking.hasContract}" @change="${(e) => (this.fixBooking = { ...this.fixBooking, hasContract: e.target.checked })}" /><span>合同文件</span></label>
              <label class="checkbox-item"><input type="checkbox" ?checked="${this.fixBooking.hasIdCard}" @change="${(e) => (this.fixBooking = { ...this.fixBooking, hasIdCard: e.target.checked })}" /><span>身份证复印件</span></label>
              <label class="checkbox-item"><input type="checkbox" ?checked="${this.fixBooking.hasHealthDeclaration}" @change="${(e) => (this.fixBooking = { ...this.fixBooking, hasHealthDeclaration: e.target.checked })}" /><span>健康声明书</span></label>
            </div>
            <div class="dialog-footer">
              <button class="btn" @click="${this.closeFixDialog}">取消</button>
              <button class="btn btn-primary" @click="${this.handleFix}">确认补正</button>
            </div>
          </div>
        </div>` : ''}

      ${this.showVerificationDialog ? html`
        <div class="dialog-mask" @click="${this.closeVerificationDialog}">
          <div class="dialog" @click="${(e) => e.stopPropagation()}">
            <div class="dialog-title">办理课时核销</div>
            <div class="form-row">
              <div class="form-item"><label class="form-label">核销课时数</label>
                <input class="form-input" type="number" min="0" .value="${this.verificationForm.sessionsUsed}" @input="${(e) => (this.verificationForm = { ...this.verificationForm, sessionsUsed: e.target.value })}" placeholder="请输入核销课时" /></div>
              <div class="form-item"><label class="form-label">教练姓名</label>
                <input class="form-input" .value="${this.verificationForm.coachName}" @input="${(e) => (this.verificationForm = { ...this.verificationForm, coachName: e.target.value })}" placeholder="请输入教练姓名" /></div>
            </div>
            <div class="form-item"><label class="form-label">签字确认</label>
              <input class="form-input" .value="${this.verificationForm.signatureImage}" @input="${(e) => (this.verificationForm = { ...this.verificationForm, signatureImage: e.target.value })}" placeholder="签字图片标识（如 signature.png）" /></div>
            <div class="form-item"><label class="form-label">备注</label>
              <textarea class="form-textarea" .value="${this.verificationForm.remark}" @input="${(e) => (this.verificationForm = { ...this.verificationForm, remark: e.target.value })}" placeholder="核销备注..."></textarea></div>
            ${this.order?.warningLevel === 'overdue' ? html`
              <div class="abnormal-banner" style="margin-top: 8px;">
                <h4>⚠️ 该课程单已逾期</h4>
                <p style="color: #f56c6c; font-size: 13px;">保存后将自动标记为逾期状态，异常将写入审计备注</p>
              </div>` : ''}
            <div class="dialog-footer">
              <button class="btn" @click="${this.closeVerificationDialog}">取消</button>
              <button class="btn btn-primary" @click="${this.handleSaveVerification}">保存核销</button>
            </div>
          </div>
        </div>` : ''}

      ${this.showFeedbackDialog ? html`
        <div class="dialog-mask" @click="${this.closeFeedbackDialog}">
          <div class="dialog" @click="${(e) => e.stopPropagation()}">
            <div class="dialog-title">办理训练反馈</div>
            <div class="form-item"><label class="form-label">训练内容</label>
              <textarea class="form-textarea" .value="${this.feedbackForm.trainingContent}" @input="${(e) => (this.feedbackForm = { ...this.feedbackForm, trainingContent: e.target.value })}" placeholder="请描述训练内容..."></textarea></div>
            <div class="form-item"><label class="form-label">满意度评分</label>
              <div class="star-select">
                ${[1, 2, 3, 4, 5].map((s) => html`
                  <button class="star-btn ${this.feedbackForm.satisfactionScore >= s ? 'active' : ''}" @click="${() => (this.feedbackForm = { ...this.feedbackForm, satisfactionScore: s })}">⭐</button>`)}
                <span style="margin-left: 8px; color: #909399; font-size: 13px;">${this.feedbackForm.satisfactionScore} 分</span>
              </div>
            </div>
            <div class="form-item"><label class="form-label">会员评价</label>
              <input class="form-input" .value="${this.feedbackForm.memberComment}" @input="${(e) => (this.feedbackForm = { ...this.feedbackForm, memberComment: e.target.value })}" placeholder="会员评价..." /></div>
            <div style="margin-bottom: 12px; color: #606266; font-size: 13px; font-weight: 500;">证据材料：</div>
            <div class="checkbox-group">
              <label class="checkbox-item"><input type="checkbox" ?checked="${this.feedbackForm.hasPhotoEvidence}" @change="${(e) => (this.feedbackForm = { ...this.feedbackForm, hasPhotoEvidence: e.target.checked })}" /><span>训练照片证据</span></label>
              <label class="checkbox-item"><input type="checkbox" ?checked="${this.feedbackForm.hasVideoEvidence}" @change="${(e) => (this.feedbackForm = { ...this.feedbackForm, hasVideoEvidence: e.target.checked })}" /><span>训练视频证据</span></label>
            </div>
            <div class="form-item" style="margin-top: 12px;"><label class="form-label">证据备注</label>
              <input class="form-input" .value="${this.feedbackForm.evidenceRemark}" @input="${(e) => (this.feedbackForm = { ...this.feedbackForm, evidenceRemark: e.target.value })}" placeholder="证据补充说明..." /></div>
            ${(!this.feedbackForm.hasPhotoEvidence || !this.feedbackForm.hasVideoEvidence) ? html`
              <div class="abnormal-banner" style="margin-top: 8px;">
                <h4>⚠️ 证据不完整</h4>
                <p style="color: #f56c6c; font-size: 13px;">缺少照片或视频证据，保存后将标记异常并写入审计备注</p>
              </div>` : ''}
            <div class="dialog-footer">
              <button class="btn" @click="${this.closeFeedbackDialog}">取消</button>
              <button class="btn btn-primary" @click="${this.handleSaveFeedback}">保存反馈</button>
            </div>
          </div>
        </div>` : ''}

      ${this.showTimeoutDialog ? html`
        <div class="dialog-mask" @click="${this.closeTimeoutDialog}">
          <div class="dialog" @click="${(e) => e.stopPropagation()}">
            <div class="dialog-title">
              ${isOverdue ? '逾期处置' : '临期处置'} - ${this.order.orderNo}
            </div>
            <div class="timeout-banner" style="${isOverdue ? 'background:#fef0f0;border-color:#fbc4c4;' : ''}">
              <p><strong>当前节点：</strong>${this.order.nodeLabel}</p>
              <p><strong>责任人：</strong>${this.order.responsibleInfo?.name || '-'}</p>
              <p><strong>超时原因：</strong>${this.order.timeoutReason || '无'}</p>
            </div>
            <div style="margin-bottom: 8px; color: #606266; font-size: 14px;">处置措施：</div>
            <textarea
              class="form-textarea"
              .value="${this.timeoutDisposal}"
              @input="${(e) => (this.timeoutDisposal = e.target.value)}"
              placeholder="请填写处置措施，如：已电话通知责任人、已安排加班跟进、已协调其他人员支援..."
            ></textarea>
            <div class="dialog-footer">
              <button class="btn" @click="${this.closeTimeoutDialog}">取消</button>
              <button class="btn btn-primary" @click="${this.handleTimeoutDisposal}">确认处置</button>
            </div>
          </div>
        </div>` : ''}

      ${this.showConflictDialog ? html`
        <div class="dialog-mask" @click="${this.closeConflictDialog}">
          <div class="dialog" @click="${(e) => e.stopPropagation()}">
            <div class="dialog-title">状态冲突处置 - ${this.order.orderNo}</div>
            <div class="conflict-banner" style="margin-bottom: 16px;">
              <h4 style="margin: 0 0 8px 0;">⚠️ 冲突原因</h4>
              <ul style="margin: 0; padding-left: 20px;">
                ${this.order.statusConflict?.reasons?.map(r => html`<li style="margin-bottom: 4px;">${r}</li>`)}
              </ul>
            </div>
            <div style="margin: 8px 0 8px; color: #606266; font-size: 14px;">
              <p style="margin: 4px 0;"><strong>当前节点：</strong>${this.order.nodeLabel}</p>
              <p style="margin: 4px 0;"><strong>当前状态：</strong>${this.order.statusText}</p>
              <p style="margin: 4px 0;"><strong>责任人：</strong>${this.order.responsibleInfo?.name || '-'}</p>
            </div>
            <div style="margin: 12px 0 8px; color: #606266; font-size: 14px;">处置方式：</div>
            <div class="form-radio-group">
              ${this.getAllowedConflictActions().map(opt => html`
                <label class="form-radio">
                  <input
                    type="radio"
                    name="conflictAction"
                    .value="${opt.value}"
                    .checked="${this.conflictAction === opt.value}"
                    @change="${(e) => (this.conflictAction = e.target.value)}"
                  />
                  <span>${opt.label}</span>
                </label>
              `)}
            </div>
            <div style="margin: 12px 0 8px; color: #606266; font-size: 14px;">处置说明：</div>
            <textarea
              class="form-textarea"
              .value="${this.conflictRemark}"
              @input="${(e) => (this.conflictRemark = e.target.value)}"
              placeholder="请填写处置说明或补录说明..."
            ></textarea>
            <div class="dialog-footer">
              <button class="btn" @click="${this.closeConflictDialog}">取消</button>
              <button class="btn btn-danger" @click="${this.handleResolveConflict}" ?disabled="${!this.conflictAction}">确认处置</button>
            </div>
          </div>
        </div>` : ''}
    `;
  }

  getStatusTagClass(status) { return { pending_fix: 'tag-warning', reviewing: 'tag-primary', completed: 'tag-success' }[status] || 'tag-info'; }
  getWarningTagClass(level) { return { normal: 'tag-success', warning: 'tag-warning', overdue: 'tag-danger' }[level] || 'tag-info'; }
  getStatusText(status) { return { pending_fix: '待补正', reviewing: '复核中', completed: '办结' }[status] || status; }
  getRoleLabel(role) { return { consultant: '会籍顾问', supervisor: '私教主管', manager: '门店经理' }[role] || role; }
  formatDate(d) { if (!d) return '-'; return new Date(d).toLocaleDateString('zh-CN'); }
  formatDateTime(d) { if (!d) return '-'; return new Date(d).toLocaleString('zh-CN'); }
}

customElements.define('detail-page', DetailPage);
