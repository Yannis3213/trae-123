import { LitElement, html, css } from 'lit';
import { api, statusMap, roleMap, actionMap, errorTypeMap } from '../utils/api.js';
import './supplement-modal.js';

class FormDetail extends LitElement {
  static properties = {
    formId: { type: String },
    form: { type: Object },
    attachments: { type: Array },
    processRecords: { type: Array },
    auditNotes: { type: Array },
    exceptions: { type: Array },
    activeTab: { type: String },
    loading: { type: Boolean },
    locked: { type: Boolean },
    lockedMessage: { type: String },
    showSupplementModal: { type: Boolean },
    newAuditNote: { type: String }
  };

  constructor() {
    super();
    this.form = null;
    this.attachments = [];
    this.processRecords = [];
    this.auditNotes = [];
    this.exceptions = [];
    this.activeTab = 'basic';
    this.loading = false;
    this.locked = false;
    this.lockedMessage = '';
    this.showSupplementModal = false;
    this.newAuditNote = '';
  }

  connectedCallback() {
    super.connectedCallback();
    this.loadData();
  }

  updated(changedProps) {
    if (changedProps.has('formId') && this.formId !== changedProps.get('formId')) {
      this.loadData();
    }
  }

  async loadData() {
    if (!this.formId) return;

    this.loading = true;
    this.locked = false;

    try {
      const [form, attachments, records, notes, exceptions] = await Promise.all([
        api.getForm(this.formId),
        api.getAttachments(this.formId),
        api.getProcessRecords(this.formId),
        api.getAuditNotes(this.formId),
        api.getExceptions(this.formId)
      ]);

      this.form = form;
      this.attachments = attachments.data;
      this.processRecords = records.data;
      this.auditNotes = notes.data;
      this.exceptions = exceptions.data;
    } catch (err) {
      if (err.status === 403 && err.locked) {
        this.locked = true;
        this.lockedMessage = err.error || '无权访问该抵押资料单';
      } else {
        alert(err.message || '加载失败');
      }
    } finally {
      this.loading = false;
    }
  }

  goBack() {
    this.dispatchEvent(new CustomEvent('back'));
  }

  switchTab(tab) {
    this.activeTab = tab;
  }

  canSupplement() {
    const user = api.user;
    if (!this.form || this.locked) return false;
    if (user.role !== 'registrar') return false;
    return this.form.has_diff || this.exceptions.some(e => !e.resolved);
  }

  canHandle() {
    const user = api.user;
    if (!this.form || this.locked) return false;
    if (user.role === 'supervisor') return this.form.status === 'processing';
    if (user.role === 'reviewer') return ['pending_assign', 'processing'].includes(this.form.status);
    return false;
  }

  async handleAction(action) {
    const confirmed = confirm(`确定执行该操作吗？`);
    if (!confirmed) return;

    try {
      await api.changeFormStatus(this.form.id, action);
      this.loadData();
    } catch (err) {
      alert(err.message || '操作失败');
    }
  }

  async handleSupplementSubmit(e) {
    const { remark, attachments } = e.detail;
    try {
      await api.submitSupplement(this.form.id, remark, attachments);
      this.showSupplementModal = false;
      this.loadData();
    } catch (err) {
      alert(err.message || '提交失败');
    }
  }

  async addAuditNote() {
    if (!this.newAuditNote.trim()) return;

    try {
      await api.addAuditNote(this.form.id, this.newAuditNote.trim());
      this.newAuditNote = '';
      this.loadData();
    } catch (err) {
      alert(err.message || '添加失败');
    }
  }

  getAvailableActions() {
    const user = api.user;
    const actions = [];

    if (user.role === 'supervisor' && this.form?.status === 'processing') {
      actions.push(
        { key: 'verify_pass', label: '审核通过', type: 'success' },
        { key: 'verify_fail', label: '审核不通过', type: 'danger' },
        { key: 'valuation_pass', label: '估值复核通过', type: 'success' },
        { key: 'valuation_fail', label: '估值复核不通过', type: 'danger' },
        { key: 'request_supplement', label: '发起补正', type: 'warning' }
      );
    }

    if (user.role === 'reviewer' && ['pending_assign', 'processing'].includes(this.form?.status)) {
      actions.push(
        { key: 'archive_pass', label: '归档确认', type: 'success' },
        { key: 'archive_fail', label: '归档不通过', type: 'danger' }
      );
    }

    return actions;
  }

  hasUnresolvedExceptions() {
    return this.exceptions.some(e => !e.resolved);
  }

  renderLockedBanner() {
    return html`
      <div class="banner banner-locked">
        <span style="font-size: 20px;">🔒</span>
        <div>
          <div style="font-weight: 500;">不可办理</div>
          <div style="font-size: 13px; opacity: 0.8;">${this.lockedMessage}</div>
        </div>
        <button class="btn btn-default" @click=${this.goBack} style="margin-left: auto;">返回列表</button>
      </div>
    `;
  }

  renderExceptionBanner() {
    if (!this.hasUnresolvedExceptions() && !this.form?.has_diff) return '';

    let message = '';
    let type = 'warning';

    if (this.form?.has_diff) {
      message = '线上记录与导入来源数据不一致，请核实差异字段';
      type = 'error';
    } else if (this.hasUnresolvedExceptions()) {
      const exception = this.exceptions.find(e => !e.resolved);
      message = exception?.description || '存在待处理异常';
      type = exception?.type === 'data_conflict' ? 'error' : 'warning';
    }

    return html`
      <div class="banner ${type === 'error' ? 'banner-error' : 'banner-warning'}">
        <span style="font-size: 20px;">${type === 'error' ? '❌' : '⚠️'}</span>
        <div>
          <div style="font-weight: 500;">异常提醒</div>
          <div style="font-size: 13px;">${message}</div>
        </div>
        ${this.canSupplement() ? html`
          <button class="btn btn-primary" @click=${() => this.showSupplementModal = true} style="margin-left: auto;">
            补正入口
          </button>
        ` : ''}
      </div>
    `;
  }

  renderBasicInfo() {
    if (!this.form) return '';

    return html`
      <div class="info-grid">
        <div class="info-item">
          <label>单据号</label>
          <value>${this.form.form_no}</value>
        </div>
        <div class="info-item">
          <label>状态</label>
          <value><span class="tag tag-${this.form.status}">${this.form.status_label}</span></value>
        </div>
        <div class="info-item">
          <label>来源</label>
          <value>${this.form.source === 'import' ? '批量导入' : '线上录入'}</value>
        </div>
        <div class="info-item">
          <label>批次号</label>
          <value>
            ${this.form.import_batch_no ? html`
              <a href="javascript:void(0)" class="link" @click=${() => this.dispatchEvent(new CustomEvent('view-batch', { detail: { batchId: this.form.import_batch_no } }))}>
                ${this.form.import_batch_no}
              </a>
            ` : '-'}
          </value>
        </div>

        <div class="info-section-title">借款人信息</div>
        <div class="info-item">
          <label>借款人姓名</label>
          <value>${this.form.borrower_name}</value>
        </div>
        <div class="info-item">
          <label>身份证号</label>
          <value>${this.form.borrower_id_card}</value>
        </div>
        <div class="info-item">
          <label>联系电话</label>
          <value>${this.form.borrower_phone || '-'}</value>
        </div>

        <div class="info-section-title">贷款信息</div>
        <div class="info-item">
          <label>贷款金额</label>
          <value style="color: #1890ff; font-weight: 600;">¥${Number(this.form.loan_amount).toLocaleString()}</value>
        </div>

        <div class="info-section-title">抵押物信息</div>
        <div class="info-item">
          <label>房产地址</label>
          <value>${this.form.property_address}</value>
        </div>
        <div class="info-item">
          <label>房产类型</label>
          <value>${this.form.property_type}</value>
        </div>
        <div class="info-item">
          <label>建筑面积</label>
          <value>${this.form.property_area ? this.form.property_area + ' ㎡' : '-'}</value>
        </div>

        <div class="info-section-title">估值信息</div>
        <div class="info-item">
          <label>估值金额</label>
          <value style="color: #52c41a; font-weight: 600;">¥${Number(this.form.valuation_amount || 0).toLocaleString()}</value>
        </div>
        <div class="info-item">
          <label>估值日期</label>
          <value>${this.form.valuation_date || '-'}</value>
        </div>
        <div class="info-item">
          <label>评估公司</label>
          <value>${this.form.valuation_company || '-'}</value>
        </div>

        <div class="info-section-title">归档信息</div>
        <div class="info-item">
          <label>归档编号</label>
          <value>${this.form.archiving_no || '-'}</value>
        </div>
        <div class="info-item">
          <label>归档日期</label>
          <value>${this.form.archiving_date || '-'}</value>
        </div>

        <div class="info-section-title">其他</div>
        <div class="info-item">
          <label>创建时间</label>
          <value>${new Date(this.form.created_at).toLocaleString('zh-CN')}</value>
        </div>
        <div class="info-item">
          <label>更新时间</label>
          <value>${new Date(this.form.updated_at).toLocaleString('zh-CN')}</value>
        </div>
        <div class="info-item full-width">
          <label>备注</label>
          <value>${this.form.remark || '-'}</value>
        </div>
      </div>
    `;
  }

  renderDiffFields() {
    if (!this.form?.diff_fields || this.form.diff_fields.length === 0) {
      return html`<div class="empty-state">暂无差异字段</div>`;
    }

    return html`
      <div class="diff-table">
        <div class="diff-row header">
          <div>字段名称</div>
          <div>导入来源数据</div>
          <div>线上记录数据</div>
        </div>
        ${this.form.diff_fields.map(diff => html`
          <div class="diff-row">
            <div class="field-name">${diff.label}</div>
            <div class="diff-value import">
              ${typeof diff.import === 'number' ? '¥' + Number(diff.import).toLocaleString() : diff.import}
            </div>
            <div class="diff-value online">
              ${typeof diff.online === 'number' ? '¥' + Number(diff.online).toLocaleString() : diff.online}
            </div>
          </div>
        `)}
      </div>
    `;
  }

  renderAttachments() {
    if (this.attachments.length === 0) {
      return html`<div class="empty-state">暂无附件</div>`;
    }

    return html`
      <table class="table">
        <thead>
          <tr>
            <th>文件名</th>
            <th>类型</th>
            <th>大小</th>
            <th>来源</th>
            <th>上传时间</th>
          </tr>
        </thead>
        <tbody>
          ${this.attachments.map(att => html`
            <tr>
              <td>${att.file_name}</td>
              <td>${att.file_type || '-'}</td>
              <td>${att.file_size ? (att.file_size / 1024).toFixed(1) + ' KB' : '-'}</td>
              <td>${att.source === 'import' ? '批量导入' : '线上上传'}</td>
              <td>${new Date(att.created_at).toLocaleString('zh-CN')}</td>
            </tr>
          `)}
        </tbody>
      </table>
    `;
  }

  renderProcessRecords() {
    if (this.processRecords.length === 0) {
      return html`<div class="empty-state">暂无处理记录</div>`;
    }

    return html`
      <div class="timeline">
        ${this.processRecords.map(record => html`
          <div class="timeline-item">
            <div class="time">${new Date(record.created_at).toLocaleString('zh-CN')}</div>
            <div class="content">
              <div class="action">
                <span class="action-label">${actionMap[record.action] || record.action}</span>
                ${record.prev_status ? html`
                  <span class="status-flow">
                    ${statusMap[record.prev_status]} → ${statusMap[record.next_status]}
                  </span>
                ` : ''}
              </div>
              <div class="operator">
                操作人：${record.operator_name}（${roleMap[record.operator_role] || record.operator_role}）
              </div>
              ${record.remark ? html`<div class="remark">${record.remark}</div>` : ''}
            </div>
          </div>
        `)}
      </div>
    `;
  }

  renderAuditNotes() {
    return html`
      <div style="margin-bottom: 16px;">
        <div class="audit-input">
          <textarea
            placeholder="添加审计备注..."
            .value=${this.newAuditNote}
            @input=${(e) => this.newAuditNote = e.target.value}
          ></textarea>
          <button class="btn btn-primary" @click=${this.addAuditNote}>添加</button>
        </div>
      </div>
      ${this.auditNotes.length === 0 ? html`
        <div class="empty-state">暂无审计备注</div>
      ` : html`
        <div class="audit-list">
          ${this.auditNotes.map(note => html`
            <div class="audit-item">
              <div class="audit-header">
                <span class="audit-operator">${note.operator_name}</span>
                <span class="audit-time">${new Date(note.created_at).toLocaleString('zh-CN')}</span>
              </div>
              <div class="audit-content">${note.content}</div>
            </div>
          `)}
        </div>
      `}
    `;
  }

  renderExceptions() {
    if (this.exceptions.length === 0) {
      return html`<div class="empty-state">暂无异常记录</div>`;
    }

    return html`
      <table class="table">
        <thead>
          <tr>
            <th>异常类型</th>
            <th>描述</th>
            <th>缺失字段</th>
            <th>状态</th>
            <th>创建时间</th>
            <th>解决人</th>
          </tr>
        </thead>
        <tbody>
          ${this.exceptions.map(ex => html`
            <tr>
              <td>
                <span class="tag ${ex.resolved ? 'tag-closed' : 'tag-diff'}">
                  ${errorTypeMap[ex.type] || ex.type}
                </span>
              </td>
              <td>${ex.description}</td>
              <td>${ex.missing_fields?.join(', ') || '-'}</td>
              <td>
                <span class="tag ${ex.resolved ? 'tag-closed' : 'tag-processing'}">
                  ${ex.resolved ? '已解决' : '未解决'}
                </span>
              </td>
              <td>${new Date(ex.created_at).toLocaleString('zh-CN')}</td>
              <td>${ex.resolved_by_name || '-'}</td>
            </tr>
          `)}
        </tbody>
      </table>
    `;
  }

  renderTabContent() {
    switch (this.activeTab) {
      case 'basic': return this.renderBasicInfo();
      case 'diff': return this.renderDiffFields();
      case 'attachments': return this.renderAttachments();
      case 'process': return this.renderProcessRecords();
      case 'audit': return this.renderAuditNotes();
      case 'exceptions': return this.renderExceptions();
      default: return '';
    }
  }

  render() {
    if (this.loading) {
      return html`<div class="empty-state">加载中...</div>`;
    }

    if (this.locked) {
      return html`
        <div class="page-header">
          <button class="btn btn-default" @click=${this.goBack}>← 返回列表</button>
          <h2>抵押资料单详情</h2>
        </div>
        <div class="card">
          ${this.renderLockedBanner()}
        </div>
      `;
    }

    if (!this.form) {
      return html`
        <div class="page-header">
          <button class="btn btn-default" @click=${this.goBack}>← 返回列表</button>
          <h2>抵押资料单详情</h2>
        </div>
        <div class="empty-state">抵押资料单不存在</div>
      `;
    }

    return html`
      <div class="page-header">
        <button class="btn btn-default" @click=${this.goBack}>← 返回列表</button>
        <h2>抵押资料单详情 - ${this.form.form_no}</h2>
        <div class="header-actions">
          ${this.canSupplement() ? html`
            <button class="btn btn-warning" @click=${() => this.showSupplementModal = true}>
              补正入口
            </button>
          ` : ''}
          ${this.getAvailableActions().map(action => html`
            <button
              class="btn ${action.type === 'danger' ? 'btn-danger' : action.type === 'warning' ? 'btn-warning' : 'btn-success'}"
              @click=${() => this.handleAction(action.key)}
            >
              ${action.label}
            </button>
          `)}
        </div>
      </div>

      ${this.renderExceptionBanner()}

      <div class="card">
        <div class="tabs">
          <div class="tab-item ${this.activeTab === 'basic' ? 'active' : ''}" @click=${() => this.switchTab('basic')}>基本信息</div>
          <div class="tab-item ${this.activeTab === 'diff' ? 'active' : ''}" @click=${() => this.switchTab('diff')}>
            差异字段
            ${this.form?.has_diff ? html`<span class="badge" style="margin-left: 4px;">${this.form.diff_fields?.length || 0}</span>` : ''}
          </div>
          <div class="tab-item ${this.activeTab === 'attachments' ? 'active' : ''}" @click=${() => this.switchTab('attachments')}>附件资料</div>
          <div class="tab-item ${this.activeTab === 'process' ? 'active' : ''}" @click=${() => this.switchTab('process')}>处理记录</div>
          <div class="tab-item ${this.activeTab === 'audit' ? 'active' : ''}" @click=${() => this.switchTab('audit')}>审计备注</div>
          <div class="tab-item ${this.activeTab === 'exceptions' ? 'active' : ''}" @click=${() => this.switchTab('exceptions')}>
            异常原因
            ${this.hasUnresolvedExceptions() ? html`<span class="badge" style="margin-left: 4px;">${this.exceptions.filter(e => !e.resolved).length}</span>` : ''}
          </div>
        </div>

        ${this.renderTabContent()}
      </div>

      ${this.showSupplementModal ? html`
        <supplement-modal
          .formId=${this.form.id}
          .formNo=${this.form.form_no}
          .hasDiff=${this.form.has_diff}
          .exceptions=${this.exceptions.filter(e => !e.resolved)}
          @close=${() => this.showSupplementModal = false}
          @submit=${this.handleSupplementSubmit}
        ></supplement-modal>
      ` : ''}
    `;
  }

  static styles = css`
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
      gap: 12px;
    }

    .page-header h2 {
      margin: 0;
      font-size: 20px;
      flex: 1;
    }

    .header-actions {
      display: flex;
      gap: 8px;
    }

    .btn-warning {
      background: #faad14;
      color: white;
    }

    .btn-warning:hover {
      background: #ffc53d;
    }

    .link {
      color: #1890ff;
      text-decoration: none;
      cursor: pointer;
    }

    .info-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px 24px;
    }

    .info-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .info-item.full-width {
      grid-column: 1 / -1;
    }

    .info-item label {
      color: #666;
      font-size: 13px;
    }

    .info-item value {
      color: #333;
      font-size: 14px;
    }

    .info-section-title {
      grid-column: 1 / -1;
      font-weight: 600;
      color: #333;
      padding-top: 8px;
      border-top: 1px solid #eee;
      margin-top: 8px;
    }

    .audit-input {
      display: flex;
      gap: 8px;
    }

    .audit-input textarea {
      flex: 1;
      min-height: 60px;
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 14px;
      resize: vertical;
    }

    .audit-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .audit-item {
      background: #fafafa;
      padding: 12px;
      border-radius: 4px;
    }

    .audit-header {
      display: flex;
      justify-content: space-between;
      margin-bottom: 8px;
      font-size: 13px;
    }

    .audit-operator {
      font-weight: 500;
      color: #1890ff;
    }

    .audit-time {
      color: #999;
    }

    .audit-content {
      color: #333;
      font-size: 14px;
    }

    .timeline {
      position: relative;
      padding-left: 24px;
    }

    .timeline::before {
      content: '';
      position: absolute;
      left: 8px;
      top: 8px;
      bottom: 8px;
      width: 2px;
      background: #d9d9d9;
    }

    .timeline-item {
      position: relative;
      padding-bottom: 16px;
    }

    .timeline-item::before {
      content: '';
      position: absolute;
      left: -20px;
      top: 4px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #1890ff;
      border: 2px solid white;
      box-shadow: 0 0 0 2px #1890ff;
    }

    .timeline-item .time {
      color: #666;
      font-size: 12px;
      margin-bottom: 4px;
    }

    .timeline-item .content {
      background: #fafafa;
      padding: 12px;
      border-radius: 4px;
    }

    .timeline-item .action {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 4px;
    }

    .timeline-item .action-label {
      font-weight: 600;
      color: #1890ff;
    }

    .timeline-item .status-flow {
      color: #999;
      font-size: 13px;
    }

    .timeline-item .operator {
      color: #666;
      font-size: 13px;
      margin-bottom: 4px;
    }

    .timeline-item .remark {
      color: #333;
      font-size: 14px;
    }

    .diff-table .diff-row {
      display: grid;
      grid-template-columns: 150px 1fr 1fr;
      gap: 12px;
      padding: 12px;
      border-bottom: 1px solid #d9d9d9;
      align-items: center;
    }

    .diff-table .diff-row.header {
      font-weight: 600;
      background: #fafafa;
    }

    .diff-table .field-name {
      font-weight: 500;
    }

    .diff-value {
      padding: 4px 8px;
      border-radius: 4px;
    }

    .diff-value.import {
      background: #e6f7ff;
    }

    .diff-value.online {
      background: #fff1f0;
      color: #cf1322;
    }
  `;
}

customElements.define('form-detail', FormDetail);
