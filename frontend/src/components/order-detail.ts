import { LitElement, html, css } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { api } from '../api';
import type { UserInfo, InspectionOrderDetail, ProcessOrderRequest } from '../types';

@customElement('order-detail')
export class OrderDetail extends LitElement {
  @property({ type: Number }) orderId!: number;
  @property({ type: Object }) user!: UserInfo;

  @state() loading = true;
  @state() detail: InspectionOrderDetail | null = null;
  @state() activeTab = 'info';
  @state() processing = false;
  @state() error = '';
  @state() success = '';

  @state() selectedAction = '';
  @state() result = '';
  @state() returnReason = '';
  @state() correctionReason = '';
  @state() auditRemark = '';
  @state() hasEvidence = false;
  @state() evidenceNote = '';

  static styles = css`
    :host { display: block; }
  `;

  async firstUpdated() {
    await this.loadDetail();
  }

  async loadDetail() {
    this.loading = true;
    this.error = '';
    try {
      this.detail = await api.getOrderDetail(this.orderId);
    } catch (err: any) {
      this.error = err.message || '加载详情失败';
    } finally {
      this.loading = false;
    }
  }

  getStatusText(status: string) {
    const map: Record<string, string> = {
      pending_dispatch: '待派发',
      processing: '处理中',
      closed: '已关闭',
      returned: '已退回',
    };
    return map[status] || status;
  }

  getPriorityText(priority: string) {
    const map: Record<string, string> = {
      high: '高',
      medium: '中',
      low: '低',
    };
    return map[priority] || priority;
  }

  getWorkTypeText(type: string) {
    const map: Record<string, string> = {
      inspection: '设备点检',
      repair: '故障报修',
      acceptance: '维修验收',
    };
    return map[type] || type;
  }

  getActionText(action: string) {
    const map: Record<string, string> = {
      create: '创建',
      dispatch: '派发',
      process: '处理',
      return: '退回',
      review: '复核',
      close: '关闭',
      reopen: '重新打开',
    };
    return map[action] || action;
  }

  getRoleText(role: string) {
    const map: Record<string, string> = {
      planner: '生产计划员',
      foreman: '车间主任',
      manager: '厂务经理',
    };
    return map[role] || role;
  }

  getHandlerName(username?: string) {
    const map: Record<string, string> = {
      planner: '张三（生产计划员）',
      foreman: '李四（车间主任）',
      manager: '王五（厂务经理）',
      system: '系统',
    };
    return username ? (map[username] || username) : '-';
  }

  formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  getAvailableActions(): { value: string; label: string }[] {
    if (!this.detail) return [];
    const { status, current_handler } = this.detail.base;
    const { role, username } = this.user;

    if (status === 'closed') return [];
    if (current_handler !== username) return [];

    const actions: { value: string; label: string }[] = [];

    if (role === 'planner' && (status === 'pending_dispatch' || status === 'returned')) {
      actions.push({ value: 'dispatch', label: '派发' });
      if (status === 'pending_dispatch') {
        actions.push({ value: 'return', label: '退回' });
      }
    }
    if (role === 'foreman' && status === 'processing') {
      actions.push({ value: 'process', label: '处理完成' });
      actions.push({ value: 'return', label: '退回补正' });
    }
    if (role === 'manager' && status === 'processing') {
      actions.push({ value: 'review', label: '复核通过' });
    }

    return actions;
  }

  showActionForm(): boolean {
    return this.selectedAction !== '' && this.getAvailableActions().length > 0;
  }

  isEvidenceRequired(): boolean {
    if (!this.detail) return false;
    const lastRecord = this.detail.processing_records[this.detail.processing_records.length - 1];
    return lastRecord?.evidence_required === 1;
  }

  async handleProcess() {
    if (!this.detail) return;
    
    this.processing = true;
    this.error = '';
    this.success = '';

    try {
      const req: ProcessOrderRequest = {
        order_id: this.orderId,
        current_version: this.detail.base.current_version,
        action: this.selectedAction,
        result: this.result || undefined,
        return_reason: this.returnReason || undefined,
        correction_reason: this.correctionReason || undefined,
        audit_remark: this.auditRemark || undefined,
        has_evidence: this.hasEvidence || undefined,
        evidence_note: this.evidenceNote || undefined,
      };

      await api.processOrder(req);
      this.success = '处理成功';
      this.selectedAction = '';
      this.result = '';
      this.returnReason = '';
      this.correctionReason = '';
      this.auditRemark = '';
      this.hasEvidence = false;
      this.evidenceNote = '';
      await this.loadDetail();
      this.dispatchEvent(new CustomEvent('updated', { bubbles: true, composed: true }));
    } catch (err: any) {
      this.error = err.message || '处理失败';
    } finally {
      this.processing = false;
    }
  }

  handleBack() {
    this.dispatchEvent(new CustomEvent('back', {
      bubbles: true,
      composed: true,
    }));
  }

  renderHeader() {
    if (!this.detail) return '';
    const { base, overdue_status, overdue_days } = this.detail;

    return html`
      <div class="detail-header">
        <div style="flex: 1;">
          <div class="flex items-center gap-4 mb-2">
            <button class="btn btn-sm btn-secondary" @click=${this.handleBack}>
              ← 返回列表
            </button>
            <span class="badge status-${base.status}">${this.getStatusText(base.status)}</span>
            <span class="badge badge-priority-${base.priority}">${this.getPriorityText(base.priority)}</span>
            <span class="work-type-badge work-type-${base.work_type}">${this.getWorkTypeText(base.work_type)}</span>
            <span class="badge overdue-${overdue_status}">
              ${overdue_status === 'overdue' ? `逾期${overdue_days}天` :
                overdue_status === 'urgent' ? `临期${overdue_days}天` : '正常'}
            </span>
          </div>
          <h1 class="detail-title">${base.title}</h1>
          <div class="detail-meta">
            <span>单号：${base.order_no}</span>
            <span>版本：v${base.current_version}</span>
            <span>创建时间：${this.formatDate(base.created_at)}</span>
            <span>更新时间：${this.formatDate(base.updated_at)}</span>
          </div>
        </div>
      </div>
    `;
  }

  renderTabs() {
    const tabs = [
      { key: 'info', label: '基本信息' },
      { key: 'records', label: '处理记录' },
      { key: 'attachments', label: '附件' },
      { key: 'abnormal', label: '异常日志' },
    ];

    return html`
      <div class="tabs">
        ${tabs.map(tab => html`
          <button
            class=${'tab-btn' + (this.activeTab === tab.key ? ' active' : '')}
            @click=${() => (this.activeTab = tab.key)}
          >
            ${tab.label}
          </button>
        `)}
      </div>
    `;
  }

  renderInfoTab() {
    if (!this.detail) return '';
    const { base } = this.detail;
    const abnormalTags: string[] = JSON.parse(base.abnormal_tags || '[]');

    return html`
      <div class="tab-content active">
        <div class="card mb-4">
          <div class="card-header">设备点检单信息</div>
          <div class="card-body">
            <div class="detail-grid">
              <div class="detail-item">
                <span class="label">设备编号</span>
                <span class="value">${base.equipment_code}</span>
              </div>
              <div class="detail-item">
                <span class="label">设备名称</span>
                <span class="value">${base.equipment_name}</span>
              </div>
              <div class="detail-item">
                <span class="label">责任人</span>
                <span class="value">${base.responsible_person}</span>
              </div>
              <div class="detail-item">
                <span class="label">当前处理人</span>
                <span class="value">${this.getHandlerName(base.current_handler)}</span>
              </div>
              <div class="detail-item">
                <span class="label">创建人</span>
                <span class="value">${this.getHandlerName(base.created_by)}</span>
              </div>
              <div class="detail-item">
                <span class="label">截止时间</span>
                <span class="value" style=${this.detail.overdue_status === 'overdue' ? 'color: #dc2626;' : ''}>
                  ${this.formatDate(base.deadline)}
                </span>
              </div>
            </div>
            ${base.description ? html`
              <div class="detail-item mt-4">
                <span class="label">描述</span>
                <span class="value">${base.description}</span>
              </div>
            ` : ''}
            ${abnormalTags.length > 0 ? html`
              <div class="detail-item mt-4">
                <span class="label">异常标签</span>
                <div>
                  ${abnormalTags.map(tag => html`<span class="abnormal-tag">${tag}</span>`)}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }

  renderRecordsTab() {
    if (!this.detail) return '';
    const { processing_records } = this.detail;

    return html`
      <div class="tab-content active">
        <div class="card">
          <div class="card-header">审计轨迹（${processing_records.length}条记录）</div>
          <div class="card-body">
            <div class="timeline">
              ${processing_records.map((record, index) => html`
                <div class=${'timeline-item ' + (
                  record.status_to === 'closed' ? 'completed' :
                  record.action === 'return' ? 'returned' : ''
                )}>
                  <div class="flex justify-between items-start mb-1">
                    <div>
                      <span class="font-medium">${this.getActionText(record.action)}</span>
                      <span class="badge status-${record.status_to}" style="margin-left: 8px;">
                        ${this.getStatusText(record.status_to)}
                      </span>
                    </div>
                    <span class="text-muted text-secondary" style="font-size: 12px;">
                      ${this.formatDate(record.created_at)}
                    </span>
                  </div>
                  <div class="text-secondary" style="font-size: 13px; margin-bottom: 4px;">
                    ${record.handler_name}（${this.getRoleText(record.handler_role)}）· 版本 v${record.order_version}
                  </div>
                  ${record.result ? html`
                    <div style="margin-top: 8px;">
                      <span class="text-secondary" style="font-size: 12px;">处理结果：</span>
                      <span>${record.result}</span>
                    </div>
                  ` : ''}
                  ${record.return_reason ? html`
                    <div style="margin-top: 8px;">
                      <span class="text-secondary" style="font-size: 12px;">退回原因：</span>
                      <span style="color: #dc2626;">${record.return_reason}</span>
                    </div>
                  ` : ''}
                  ${record.correction_reason ? html`
                    <div style="margin-top: 8px;">
                      <span class="text-secondary" style="font-size: 12px;">补正原因：</span>
                      <span>${record.correction_reason}</span>
                    </div>
                  ` : ''}
                  ${record.audit_remark ? html`
                    <div style="margin-top: 8px;">
                      <span class="text-secondary" style="font-size: 12px;">审计备注：</span>
                      <span>${record.audit_remark}</span>
                    </div>
                  ` : ''}
                  ${record.abnormal_reason ? html`
                    <div style="margin-top: 8px;">
                      <span class="text-secondary" style="font-size: 12px;">异常原因：</span>
                      <span style="color: #dc2626;">${record.abnormal_reason}</span>
                    </div>
                  ` : ''}
                  <div class="flex gap-2 mt-2">
                    ${record.evidence_required === 1 ? html`
                      <span class="badge badge-danger">需证据</span>
                    ` : ''}
                    ${record.has_evidence === 1 ? html`
                      <span class="badge badge-success">已提供证据</span>
                    ` : ''}
                  </div>
                </div>
              `)}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  renderAttachmentsTab() {
    if (!this.detail) return '';
    const { attachments } = this.detail;

    return html`
      <div class="tab-content active">
        <div class="card">
          <div class="card-header">附件列表（${attachments.length}个）</div>
          <div class="card-body">
            ${attachments.length === 0 ? html`
              <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" />
                </svg>
                <div>暂无附件</div>
              </div>
            ` : html`
              <table class="table">
                <thead>
                  <tr>
                    <th>文件名</th>
                    <th>大小</th>
                    <th>上传人</th>
                    <th>上传时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  ${attachments.map(att => html`
                    <tr>
                      <td class="font-medium">${att.file_name}</td>
                      <td>${(att.file_size / 1024).toFixed(2)} KB</td>
                      <td>${att.uploaded_by}</td>
                      <td>${this.formatDate(att.uploaded_at)}</td>
                      <td>
                        <button class="btn btn-sm btn-secondary">下载</button>
                      </td>
                    </tr>
                  `)}
                </tbody>
              </table>
            `}
          </div>
        </div>
      </div>
    `;
  }

  renderAbnormalTab() {
    if (!this.detail) return '';
    const { abnormal_logs } = this.detail;

    return html`
      <div class="tab-content active">
        <div class="card">
          <div class="card-header">异常日志（${abnormal_logs.length}条）</div>
          <div class="card-body">
            ${abnormal_logs.length === 0 ? html`
              <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div>暂无异常日志</div>
              </div>
            ` : html`
              ${abnormal_logs.map(log => html`
                <div class="alert ${log.resolved === 1 ? 'alert-success' : 'alert-error'}" style="margin-bottom: 12px;">
                  <div class="flex justify-between items-start">
                    <div>
                      <div class="font-medium">
                        【${log.abnormal_type}】${log.description}
                      </div>
                      <div class="text-secondary" style="font-size: 12px; margin-top: 4px;">
                        ${log.detected_by ? `检测人：${this.getHandlerName(log.detected_by)} · ` : ''}
                        ${this.formatDate(log.detected_at)}
                        ${log.resolved === 1 ? ' · 已处理' : ' · 待处理'}
                      </div>
                      ${log.evidence_data ? html`
                        <div style="margin-top: 8px; font-size: 12px; font-family: monospace; background: rgba(0,0,0,0.05); padding: 8px; border-radius: 4px;">
                          证据：${log.evidence_data}
                        </div>
                      ` : ''}
                    </div>
                    <span class="badge ${log.resolved === 1 ? 'badge-success' : 'badge-danger'}">
                      ${log.resolved === 1 ? '已处理' : '未处理'}
                    </span>
                  </div>
                </div>
              `)}
            `}
          </div>
        </div>
      </div>
    `;
  }

  renderProcessForm() {
    if (!this.showActionForm()) return '';
    const needEvidence = this.isEvidenceRequired();
    const actions = this.getAvailableActions();
    const currentAction = actions.find(a => a.value === this.selectedAction);

    return html`
      <div class="process-form">
        <h3 style="margin-bottom: 16px; font-size: 16px;">
          ${currentAction ? currentAction.label : '处理操作'}
        </h3>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">
              选择操作<span class="required">*</span>
            </label>
            <select
              class="form-select"
              .value=${this.selectedAction}
              @change=${(e: any) => (this.selectedAction = e.target.value)}
            >
              <option value="">请选择操作</option>
              ${actions.map(a => html`
                <option value=${a.value}>${a.label}</option>
              `)}
            </select>
          </div>
        </div>

        ${this.selectedAction === 'dispatch' ? html`
          <div class="form-group">
            <label class="form-label">
              补正原因<span class="required">*</span>
            </label>
            <textarea
              class="form-textarea"
              .value=${this.correctionReason}
              @input=${(e: any) => (this.correctionReason = e.target.value)}
              placeholder="请填写补正原因，说明派发理由和注意事项"
            ></textarea>
          </div>
        ` : ''}

        ${this.selectedAction === 'process' ? html`
          <div class="form-group">
            <label class="form-label">
              处理结果<span class="required">*</span>
            </label>
            <textarea
              class="form-textarea"
              .value=${this.result}
              @input=${(e: any) => (this.result = e.target.value)}
              placeholder="请详细描述处理结果"
            ></textarea>
          </div>
        ` : ''}

        ${this.selectedAction === 'return' ? html`
          <div class="form-group">
            <label class="form-label">
              退回原因<span class="required">*</span>
            </label>
            <textarea
              class="form-textarea"
              .value=${this.returnReason}
              @input=${(e: any) => (this.returnReason = e.target.value)}
              placeholder="请详细描述退回原因和需要补正的内容"
            ></textarea>
          </div>
        ` : ''}

        ${this.selectedAction === 'review' ? html`
          <div class="form-group">
            <label class="form-label">
              审计备注
            </label>
            <textarea
              class="form-textarea"
              .value=${this.auditRemark}
              @input=${(e: any) => (this.auditRemark = e.target.value)}
              placeholder="请填写复核意见（可选）"
            ></textarea>
          </div>
        ` : ''}

        ${needEvidence ? html`
          <div class="form-group">
            <label class="form-label">
              证据确认<span class="required">*</span>
            </label>
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
              <input
                type="checkbox"
                id="hasEvidence"
                .checked=${this.hasEvidence}
                @change=${(e: any) => (this.hasEvidence = e.target.checked)}
              />
              <label for="hasEvidence">我已确认处理证据已上传或记录</label>
            </div>
            <textarea
              class="form-textarea"
              .value=${this.evidenceNote}
              @input=${(e: any) => (this.evidenceNote = e.target.value)}
              placeholder="证据说明（可选）"
              ?disabled=${!this.hasEvidence}
            ></textarea>
          </div>
        ` : ''}

        <div class="form-actions">
          <button
            class="btn btn-secondary"
            @click=${() => (this.selectedAction = '')}
            ?disabled=${this.processing}
          >
            取消
          </button>
          <button
            class="btn btn-primary"
            @click=${this.handleProcess}
            ?disabled=${this.processing}
          >
            ${this.processing ? '处理中...' : '提交'}
          </button>
        </div>
      </div>
    `;
  }

  render() {
    if (this.loading) {
      return html`<div class="card" style="padding: 40px; text-align: center;">加载中...</div>`;
    }

    if (this.error && !this.detail) {
      return html`
        <div class="card">
          <div class="card-body">
            <div class="alert alert-error">${this.error}</div>
            <button class="btn btn-primary" @click=${this.loadDetail}>重试</button>
            <button class="btn btn-secondary" style="margin-left: 8px;" @click=${this.handleBack}>返回列表</button>
          </div>
        </div>
      `;
    }

    return html`
      ${this.renderHeader()}

      ${this.success ? html`<div class="alert alert-success">${this.success}</div>` : ''}
      ${this.error ? html`<div class="alert alert-error">${this.error}</div>` : ''}

      ${this.renderTabs()}

      ${this.activeTab === 'info' ? this.renderInfoTab() : ''}
      ${this.activeTab === 'records' ? this.renderRecordsTab() : ''}
      ${this.activeTab === 'attachments' ? this.renderAttachmentsTab() : ''}
      ${this.activeTab === 'abnormal' ? this.renderAbnormalTab() : ''}

      ${this.getAvailableActions().length > 0 ? html`
        <div class="card mt-4">
          <div class="card-header">单据处理</div>
          <div class="card-body">
            ${!this.selectedAction ? html`
              <div class="flex gap-2 flex-wrap">
                ${this.getAvailableActions().map(action => html`
                  <button
                    class=${'btn ' + (
                      action.value === 'return' ? 'btn-danger' :
                      action.value === 'process' ? 'btn-success' : 'btn-primary'
                    )}
                    @click=${() => (this.selectedAction = action.value)}
                  >
                    ${action.label}
                  </button>
                `)}
              </div>
              ${this.isEvidenceRequired() ? html`
                <div class="alert alert-warning" style="margin-top: 12px;">
                  ⚠️ 该处理需要提供处理证据
                </div>
              ` : ''}
            ` : ''}
            ${this.renderProcessForm()}
          </div>
        </div>
      ` : ''}
    `;
  }
}
