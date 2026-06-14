import { LitElement, html, css } from 'lit';
import { api, STATUS_MAP, TRANSFER_TYPES, PRIORITY_MAP, ROLES, formatDate, formatDateTime, getHandlerName } from '../api.js';

export class TransferDetail extends LitElement {
  static styles = css`
    :host { display: block; height: 100%; }
    .detail-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid #f0f0f0;
    }
    .detail-title {
      font-size: 16px;
      font-weight: 600;
      color: #262626;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .close-btn {
      background: none;
      border: none;
      font-size: 20px;
      cursor: pointer;
      color: #8c8c8c;
      padding: 4px 8px;
      border-radius: 4px;
    }
    .close-btn:hover {
      background: #f5f5f5;
      color: #595959;
    }
    .status-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 12px;
    }
    .status-pending { background: #e6f7ff; color: #1890ff; }
    .status-approved { background: #fffbe6; color: #faad14; }
    .status-synced { background: #f6ffed; color: #52c41a; }
    .status-returned { background: #fff1f0; color: #f5222d; }

    .info-section {
      margin-bottom: 16px;
    }
    .section-title {
      font-size: 14px;
      font-weight: 500;
      color: #262626;
      margin-bottom: 12px;
      padding-left: 8px;
      border-left: 3px solid #1890ff;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px 16px;
      font-size: 13px;
    }
    .info-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .info-label {
      color: #8c8c8c;
      font-size: 12px;
    }
    .info-value {
      color: #262626;
      word-break: break-all;
    }
    .info-value.highlight {
      color: #1890ff;
      font-weight: 500;
    }
    .info-value.danger {
      color: #f5222d;
      font-weight: 500;
    }

    .full-width {
      grid-column: 1 / -1;
    }

    .alert-box {
      padding: 10px 12px;
      border-radius: 4px;
      margin-bottom: 12px;
      font-size: 13px;
    }
    .alert-return {
      background: #fff1f0;
      border: 1px solid #ffa39e;
      color: #cf1322;
    }
    .alert-budget {
      background: #fffbe6;
      border: 1px solid #ffe58f;
      color: #d46b08;
    }

    .action-bar {
      display: flex;
      gap: 8px;
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid #f0f0f0;
    }
    .btn {
      flex: 1;
      padding: 8px 16px;
      border-radius: 4px;
      font-size: 13px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.2s;
    }
    .btn-primary {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }
    .btn-primary:hover { background: #40a9ff; }
    .btn-danger {
      background: #fff;
      color: #f5222d;
      border-color: #ffa39e;
    }
    .btn-danger:hover { background: #fff1f0; }
    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .attachment-list,
    .result-list,
    .exception-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .attachment-item,
    .result-item,
    .exception-item {
      padding: 8px 12px;
      background: #fafafa;
      border-radius: 4px;
      font-size: 13px;
    }
    .attachment-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .result-item .result-title {
      font-weight: 500;
      color: #262626;
      margin-bottom: 4px;
    }
    .result-item .result-content {
      color: #595959;
    }
    .exception-item {
      border-left: 3px solid #f5222d;
    }
    .exception-type {
      font-weight: 500;
      color: #f5222d;
      margin-bottom: 4px;
    }

    .tabs {
      display: flex;
      gap: 0;
      margin: 16px 0;
      border-bottom: 1px solid #f0f0f0;
    }
    .tab {
      padding: 8px 16px;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      color: #595959;
      font-size: 13px;
    }
    .tab.active {
      color: #1890ff;
      border-bottom-color: #1890ff;
      font-weight: 500;
    }

    .salary-section {
      padding: 12px;
      background: #f6ffed;
      border-radius: 4px;
      border: 1px solid #b7eb8f;
    }
    .salary-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .salary-change {
      font-size: 18px;
      font-weight: 600;
      color: #52c41a;
    }
    .salary-change.negative {
      color: #f5222d;
    }
    .version-info {
      font-size: 12px;
      color: #8c8c8c;
      text-align: right;
    }
  `;

  static properties = {
    transfer: { type: Object },
    currentUser: { type: Object },
    activeTab: { type: String },
    showProcessDialog: { type: Boolean },
    showReturnDialog: { type: Boolean },
  };

  constructor() {
    super();
    this.activeTab = 'info';
    this.showProcessDialog = false;
    this.showReturnDialog = false;
  }

  handleClose() {
    this.dispatchEvent(new CustomEvent('close'));
  }

  canProcess() {
    if (!this.transfer) return false;
    const role = this.currentUser?.role;
    const status = this.transfer.status;
    if (status === 'synced') return false;

    const allowed = {
      personnel: ['pending', 'returned'],
      compensation: ['approved'],
      hrbp: ['approved'],
    };
    return allowed[role]?.includes(status);
  }

  canReturn() {
    if (!this.transfer) return false;
    const role = this.currentUser?.role;
    const status = this.transfer.status;
    if (status === 'synced') return false;

    const allowed = {
      personnel: ['pending'],
      compensation: ['approved'],
      hrbp: ['approved'],
    };
    return allowed[role]?.includes(status);
  }

  getProcessButtonText() {
    const role = this.currentUser?.role;
    const status = this.transfer?.status;
    if (status === 'returned') return '重新提交';
    if (role === 'personnel') return '审核通过';
    if (role === 'compensation') return '预算校验通过';
    if (role === 'hrbp') return '最终确认同步';
    return '处理';
  }

  handleProcess() {
    this.showProcessDialog = true;
  }

  handleReturn() {
    this.showReturnDialog = true;
  }

  handleProcessSuccess() {
    this.showProcessDialog = false;
    this.dispatchEvent(new CustomEvent('process-success'));
  }

  handleReturnSuccess() {
    this.showReturnDialog = false;
    this.dispatchEvent(new CustomEvent('process-success'));
  }

  getSalaryChange() {
    if (!this.transfer) return null;
    const oldSalary = this.transfer.oldSalary || 0;
    const newSalary = this.transfer.newSalary || 0;
    if (oldSalary === 0 || newSalary === 0) return null;
    const diff = newSalary - oldSalary;
    const percent = ((diff / oldSalary) * 100).toFixed(1);
    return { diff, percent, isPositive: diff >= 0 };
  }

  renderInfoSection() {
    const t = this.transfer;
    const status = STATUS_MAP[t.status] || { name: t.status };
    const priority = PRIORITY_MAP[t.priority] || { name: t.priority };
    const role = ROLES[this.currentUser?.role] || ROLES.personnel;
    const salaryChange = this.getSalaryChange();

    return html`
      <div class="info-section">
        <div class="section-title">基本信息</div>

        ${t.status === 'returned'
          ? html`
              <div class="alert-box alert-return">
                <strong>退回原因：</strong>${t.returnReason || '无'}
                <br />
                <strong>补正要求：</strong>${t.correctionReason || '无'}
              </div>
            `
          : ''}

        ${t.status === 'approved' && this.currentUser?.role === 'compensation'
          ? html`
              <div class="alert-box alert-budget">
                请进行<b>预算校验</b>和<b>薪酬调整确认</b>，提交后状态仍保持「审核通过」，交由 HRBP 负责人最终同步
              </div>
            `
          : ''}

        ${t.status === 'approved' && this.currentUser?.role === 'hrbp'
          ? html`
              ${!t.budgetCheckResult
                ? html`
                    <div class="alert-box alert-warning">
                      ⚠️ 薪酬主管尚未完成预算校验，请先由薪酬主管校验后再最终同步
                    </div>
                  `
                : html`
                    <div class="alert-box alert-hrbp">
                      已完成预算校验：<b>${t.budgetCheckResult}</b>，请确认无误后<b>最终同步</b>
                    </div>
                  `}
            `
          : ''}

        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">申请编号</span>
            <span class="info-value">${t.id}</span>
          </div>
          <div class="info-item">
            <span class="info-label">状态</span>
            <span class="info-value">
              <span class="status-badge status-${t.status}">${status.name}</span>
            </span>
          </div>
          <div class="info-item">
            <span class="info-label">员工姓名</span>
            <span class="info-value highlight">${t.employeeName}</span>
          </div>
          <div class="info-item">
            <span class="info-label">员工ID</span>
            <span class="info-value">${t.employeeId}</span>
          </div>
          <div class="info-item">
            <span class="info-label">部门</span>
            <span class="info-value">${t.department}</span>
          </div>
          <div class="info-item">
            <span class="info-label">异动类型</span>
            <span class="info-value">${TRANSFER_TYPES[t.transferType] || t.transferType}</span>
          </div>
          <div class="info-item">
            <span class="info-label">原职位</span>
            <span class="info-value">${t.oldPosition || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">新职位</span>
            <span class="info-value">${t.newPosition || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">优先级</span>
            <span class="info-value">${priority.name}</span>
          </div>
          <div class="info-item">
            <span class="info-label">生效日期</span>
            <span class="info-value">${formatDate(t.effectiveDate)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">截止时间</span>
            <span class="info-value ${t.isOverdue ? 'danger' : ''}">
              ${t.deadline ? formatDate(t.deadline) : '-'}
              ${t.isOverdue ? html` <span style="color:#f5222d;">(已逾期)</span>` : ''}
            </span>
          </div>
          <div class="info-item">
            <span class="info-label">责任人</span>
            <span class="info-value">${t.responsiblePerson || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">当前处理人</span>
            <span class="info-value">
              <span style="display:inline-block;padding:1px 8px;border-radius:10px;background:${ROLES[t.currentHandler]?.color || '#8c8c8c'}20;color:${ROLES[t.currentHandler]?.color || '#8c8c8c'};font-size:12px;">
                ${getHandlerName(t.currentHandler)}
              </span>
            </span>
          </div>
          <div class="info-item">
            <span class="info-label">创建时间</span>
            <span class="info-value">${formatDateTime(t.createdAt)}</span>
          </div>

          ${salaryChange
            ? html`
                <div class="info-item full-width">
                  <div class="salary-section">
                    <div class="salary-row">
                      <div>
                        <div style="font-size:12px;color:#8c8c8c;">薪酬调整</div>
                        <div style="margin-top:4px;">
                          ¥${t.oldSalary?.toLocaleString()} → ¥${t.newSalary?.toLocaleString()}
                        </div>
                      </div>
                      <div class="salary-change ${salaryChange.isPositive ? '' : 'negative'}">
                        ${salaryChange.isPositive ? '+' : ''}¥${salaryChange.diff.toLocaleString()}
                        (${salaryChange.isPositive ? '+' : ''}${salaryChange.percent}%)
                      </div>
                    </div>
                    ${t.salaryAdjustmentRemark
                      ? html`<div style="margin-top:8px;font-size:12px;color:#595959;">
                          调整说明：${t.salaryAdjustmentRemark}
                        </div>`
                      : ''}
                    ${t.budgetCheckResult
                      ? html`<div style="margin-top:4px;font-size:12px;color:#595959;">
                          预算校验：${t.budgetCheckResult}
                        </div>`
                      : ''}
                  </div>
                </div>
              `
            : ''}

          ${t.confirmationRemark
            ? html`
                <div class="info-item full-width">
                  <span class="info-label">生效确认备注</span>
                  <span class="info-value">${t.confirmationRemark}</span>
                </div>
              `
            : ''}

          ${t.batchId || t.source
            ? html`
                <div class="info-item full-width">
                  <span class="info-label">来源信息</span>
                  <span class="info-value">
                    ${t.source ? `来源: ${t.source}` : ''}
                    ${t.sourceBatchNo ? ` | 来源批次: ${t.sourceBatchNo}` : ''}
                    ${t.ledgerBatchNo ? ` | 台账批次: ${t.ledgerBatchNo}` : ''}
                    ${t.batchId ? ` | 导入批次: ${t.batchId}` : ''}
                  </span>
                </div>
              `
            : ''}
        </div>
      </div>
    `;
  }

  renderAttachments() {
    const attachments = this.transfer?.attachments || [];
    return html`
      <div class="info-section">
        <div class="section-title">附件材料 (${attachments.length})</div>
        ${attachments.length === 0
          ? html`<div style="color:#8c8c8c;font-size:13px;">暂无附件</div>`
          : html`
              <div class="attachment-list">
                ${attachments.map(
                  (a) => html`
                    <div class="attachment-item">
                      <div>
                        <div style="font-weight:500;">${a.fileName}</div>
                        <div style="font-size:12px;color:#8c8c8c;">
                          ${a.evidenceType ? `证据类型: ${a.evidenceType} | ` : ''}
                          ${a.uploadedBy ? `上传人: ${a.uploadedBy} | ` : ''}
                          ${formatDateTime(a.uploadedAt)}
                        </div>
                      </div>
                      ${a.fileSize
                        ? html`<span style="color:#8c8c8c;">${(a.fileSize / 1024).toFixed(1)} KB</span>`
                        : ''}
                    </div>
                  `
                )}
              </div>
            `}
      </div>
    `;
  }

  renderResults() {
    const t = this.transfer;
    const results = [];
    if (t.previousHandlerResult) {
      results.push({ title: '上一处理人结果', content: t.previousHandlerResult });
    }
    if (t.budgetCheckResult) {
      results.push({ title: '预算校验结果', content: t.budgetCheckResult });
    }
    if (t.salaryAdjustmentRemark) {
      results.push({ title: '薪酬调整说明', content: t.salaryAdjustmentRemark });
    }
    if (t.confirmationRemark) {
      results.push({ title: '生效确认备注', content: t.confirmationRemark });
    }
    if (t.correctionReason) {
      results.push({ title: '补正说明', content: t.correctionReason });
    }

    return html`
      <div class="info-section">
        <div class="section-title">处理结果</div>
        ${results.length === 0
          ? html`<div style="color:#8c8c8c;font-size:13px;">暂无处理结果</div>`
          : html`
              <div class="result-list">
                ${results.map(
                  (r) => html`
                    <div class="result-item">
                      <div class="result-title">${r.title}</div>
                      <div class="result-content">${r.content}</div>
                    </div>
                  `
                )}
              </div>
            `}
      </div>
    `;
  }

  renderExceptions() {
    const exceptions = this.transfer?.exceptionReasons || [];
    const tags = [];
    if (this.transfer?.isOverdue) tags.push('已逾期');
    if (this.transfer?.isMissingMaterials) tags.push('缺材料');
    if (this.transfer?.exceptionTags) {
      tags.push(...this.transfer.exceptionTags.split(',').filter((t) => t));
    }

    return html`
      <div class="info-section">
        <div class="section-title">异常原因 (${exceptions.length})</div>
        ${tags.length > 0
          ? html`
              <div style="margin-bottom:12px;display:flex;gap:4px;flex-wrap:wrap;">
                ${tags.map(
                  (tag) => html`
                    <span
                      style="padding:2px 8px;background:#fff1f0;color:#f5222d;border-radius:3px;font-size:12px;"
                    >
                      ${tag}
                    </span>
                  `
                )}
              </div>
            `
          : ''}
        ${exceptions.length === 0
          ? html`<div style="color:#8c8c8c;font-size:13px;">暂无异常记录</div>`
          : html`
              <div class="exception-list">
                ${exceptions.map(
                  (e) => html`
                    <div class="exception-item">
                      <div class="exception-type">
                        ${e.exceptionType}
                        ${e.resolved
                          ? html`<span style="color:#52c41a;font-size:12px;margin-left:8px;">已解决</span>`
                          : html`<span style="color:#f5222d;font-size:12px;margin-left:8px;">未解决</span>`}
                      </div>
                      <div style="color:#595959;">${e.reason}</div>
                      <div style="font-size:12px;color:#8c8c8c;margin-top:4px;">
                        ${e.detectedBy ? `检测人: ${e.detectedBy} | ` : ''}
                        ${formatDateTime(e.detectedAt)}
                      </div>
                    </div>
                  `
                )}
              </div>
            `}
      </div>
    `;
  }

  render() {
    const t = this.transfer;
    if (!t) return html``;

    return html`
      <div>
        <div class="detail-header">
          <div>
            <div class="detail-title">
              异动申请详情
              <span class="status-badge status-${t.status}">
                ${STATUS_MAP[t.status]?.name || t.status}
              </span>
            </div>
            <div class="version-info">版本 v${t.version} | 更新于 ${formatDateTime(t.updatedAt)}</div>
          </div>
          <button class="close-btn" @click=${this.handleClose}>×</button>
        </div>

        <div class="tabs">
          <div
            class="tab ${this.activeTab === 'info' ? 'active' : ''}"
            @click=${() => (this.activeTab = 'info')}
          >
            基本信息
          </div>
          <div
            class="tab ${this.activeTab === 'attachments' ? 'active' : ''}"
            @click=${() => (this.activeTab = 'attachments')}
          >
            附件 (${t.attachments?.length || 0})
          </div>
          <div
            class="tab ${this.activeTab === 'results' ? 'active' : ''}"
            @click=${() => (this.activeTab = 'results')}
          >
            结果
          </div>
          <div
            class="tab ${this.activeTab === 'exceptions' ? 'active' : ''}"
            @click=${() => (this.activeTab = 'exceptions')}
          >
            异常 (${t.exceptionReasons?.length || 0})
          </div>
          <div
            class="tab ${this.activeTab === 'audit' ? 'active' : ''}"
            @click=${() => (this.activeTab = 'audit')}
          >
            审计轨迹
          </div>
        </div>

        ${this.activeTab === 'info' ? this.renderInfoSection() : ''}
        ${this.activeTab === 'attachments' ? this.renderAttachments() : ''}
        ${this.activeTab === 'results' ? this.renderResults() : ''}
        ${this.activeTab === 'exceptions' ? this.renderExceptions() : ''}
        ${this.activeTab === 'audit'
          ? html`<audit-trail .transferId=${t.id}></audit-trail>`
          : ''}

        <div class="action-bar">
          ${this.canProcess()
            ? html`
                <button class="btn btn-primary" @click=${this.handleProcess}>
                  ${this.getProcessButtonText()}
                </button>
              `
            : ''}
          ${this.canReturn()
            ? html`
                <button class="btn btn-danger" @click=${this.handleReturn}>
                  退回
                </button>
              `
            : ''}
        </div>
      </div>

      ${this.showProcessDialog
        ? html`
            <process-dialog
              .transfer=${t}
              .currentUser=${this.currentUser}
              @close=${() => (this.showProcessDialog = false)}
              @success=${this.handleProcessSuccess}
            ></process-dialog>
          `
        : ''}
      ${this.showReturnDialog
        ? html`
            <return-dialog
              .transfer=${t}
              .currentUser=${this.currentUser}
              @close=${() => (this.showReturnDialog = false)}
              @success=${this.handleReturnSuccess}
            ></return-dialog>
          `
        : ''}
    `;
  }
}

customElements.define('transfer-detail', TransferDetail);
