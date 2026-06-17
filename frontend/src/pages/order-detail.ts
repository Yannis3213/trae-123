import { LitElement, html, css } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { api, formatDate, formatFileSize } from '../utils/api';
import type {
  SpecialServiceOrder,
  OrderAttachment,
  AuditLog,
  User,
} from '../utils/types';
import {
  STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  PRIORITY_LABELS,
  ROLE_LABELS,
  ACTION_PHASE_LABELS,
} from '../utils/types';

@customElement('order-detail-page')
export class OrderDetailPage extends LitElement {
  @property({ type: String }) orderId: string | null = null;
  @property({ type: Object }) currentUser!: User;

  @state() order: SpecialServiceOrder | null = null;
  @state() attachments: OrderAttachment[] = [];
  @state() auditLogs: AuditLog[] = [];
  @state() loading: boolean = false;
  @state() activeTab: string = 'basic';

  @state() showStatusModal: boolean = false;
  @state() statusAction: string = '';
  @state() statusRemark: string = '';
  @state() rejectReason: string = '';
  @state() resultText: string = '';

  static styles = css`
    :host { display: block; }
    .detail-container {
      display: grid;
      grid-template-columns: 1fr 320px;
      gap: 20px;
    }
    .detail-main {
      min-width: 0;
    }
    .detail-sidebar {
      position: sticky;
      top: 20px;
    }
    .status-banner {
      padding: 16px;
      border-radius: 8px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .status-banner.pending { background: #fef3c7; color: #92400e; }
    .status-banner.failed { background: #fee2e2; color: #991b1b; }
    .status-banner.completed { background: #dcfce7; color: #166534; }
    .action-section {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .diff-compare {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    .diff-panel {
      padding: 12px;
      border-radius: 6px;
      background: #f9fafb;
    }
    .diff-panel-title {
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 8px;
      padding-bottom: 4px;
      border-bottom: 1px solid #e5e7eb;
    }
    .diff-panel.online .diff-panel-title { color: #16a34a; }
    .diff-panel.import .diff-panel-title { color: #dc2626; }
    .diff-field-row {
      display: flex;
      justify-content: space-between;
      padding: 4px 0;
      font-size: 13px;
    }
    .diff-field-row.has-diff {
      background: #fef9c3;
      margin: 0 -8px;
      padding: 4px 8px;
      border-radius: 4px;
    }
    .field-label { color: #6b7280; }
    .field-value { color: #1f2937; text-align: right; max-width: 60%; word-break: break-all; }
    .audit-extended {
      margin-top: 6px;
      padding: 8px 10px;
      background: #f9fafb;
      border-radius: 4px;
      font-size: 12px;
      line-height: 1.7;
    }
    .audit-extended .ex-row {
      display: flex;
    }
    .audit-extended .ex-label {
      color: #6b7280;
      width: 80px;
      flex-shrink: 0;
    }
    .audit-extended .ex-value {
      color: #1f2937;
      flex: 1;
    }
    .diff-snapshot-tag {
      display: inline-block;
      background: #fef3c7;
      color: #92400e;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 11px;
      margin-right: 4px;
      margin-bottom: 2px;
    }
    .phase-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      font-weight: 500;
      margin-left: 6px;
    }
    .phase-correction { background: #fef3c7; color: #92400e; }
    .phase-processing { background: #dbeafe; color: #1e40af; }
    .phase-review { background: #dcfce7; color: #166534; }
    .phase-reject { background: #fee2e2; color: #991b1b; }
  `;

  async firstUpdated() {
    if (this.orderId) {
      await this.loadDetail();
    }
  }

  async loadDetail() {
    if (!this.orderId) return;
    try {
      this.loading = true;
      const detail = await api.getOrderDetail(this.orderId);
      this.order = detail.order;
      this.attachments = detail.attachments;
      this.auditLogs = detail.audit_logs;
    } catch (e) {
      console.error('Failed to load order detail', e);
    } finally {
      this.loading = false;
    }
  }

  handleBack() {
    this.dispatchEvent(new CustomEvent('back-list', {
      bubbles: true,
      composed: true,
    }));
  }

  canDoAction(action: string): boolean {
    if (!this.order || !this.currentUser) return false;
    const role = this.currentUser.role;
    const status = this.order.status;

    switch (action) {
      case 'correction':
        return role === 'check_in_agent' && (status === 'verification_failed' || status === 'pending_verification');
      case 'processing':
        return role === 'baggage_supervisor' && status === 'pending_verification';
      case 'reject':
        return role === 'baggage_supervisor' && status === 'pending_verification';
      case 'review':
        return role === 'station_manager' && status === 'pending_verification';
      default:
        return false;
    }
  }

  openStatusModal(action: string) {
    this.statusAction = action;
    this.statusRemark = '';
    this.rejectReason = '';
    this.resultText = '';
    this.showStatusModal = true;
  }

  closeStatusModal() {
    this.showStatusModal = false;
  }

  async submitStatusAction() {
    if (!this.order) return;

    try {
      await api.executeAction(this.order.id, {
        action_type: this.statusAction,
        remark: this.statusRemark || undefined,
        reject_reason: this.rejectReason || undefined,
        result: this.resultText || undefined,
      });
      this.closeStatusModal();
      await this.loadDetail();
    } catch (e: any) {
      alert(e.message || '操作失败');
    }
  }

  getPhaseClass(phase: string | null): string {
    const map: Record<string, string> = {
      correction: 'phase-correction',
      processing: 'phase-processing',
      review: 'phase-review',
      reject: 'phase-reject',
    };
    return phase ? (map[phase] || '') : '';
  }

  getPhaseLabel(phase: string | null): string {
    if (!phase) return '';
    return (ACTION_PHASE_LABELS as any)[phase] || phase;
  }

  getStatusBannerClass(status: string): string {
    const map: Record<string, string> = {
      pending_verification: 'pending',
      verification_failed: 'failed',
      verification_completed: 'completed',
    };
    return map[status] || '';
  }

  renderStatusBanner() {
    if (!this.order) return html``;

    return html`
      <div class="status-banner ${this.getStatusBannerClass(this.order.status)}">
        <div>
          <div style="font-size: 14px; margin-bottom: 4px;">当前状态</div>
          <div style="font-size: 20px; font-weight: 700;">${STATUS_LABELS[this.order.status]}</div>
          ${this.order.reject_reason ? html`
            <div style="margin-top: 8px; font-size: 13px;">
              <strong>退回原因：</strong>${this.order.reject_reason}
            </div>
          ` : ''}
          ${this.order.result ? html`
            <div style="margin-top: 8px; font-size: 13px;">
              <strong>办理结果：</strong>${this.order.result}
            </div>
          ` : ''}
          ${this.order.last_action_phase ? html`
            <div style="margin-top: 8px; font-size: 12px; opacity: 0.85;">
              最近操作: ${this.getPhaseLabel(this.order.last_action_phase)}
              · ${this.order.last_action_by || '-'}
              · ${this.order.last_action_at ? formatDate(this.order.last_action_at) : ''}
            </div>
          ` : ''}
        </div>
        <div style="text-align: right;">
          <div style="font-size: 12px;">当前处理人</div>
          <div style="font-size: 14px; font-weight: 600;">${this.order.current_handler}</div>
          ${this.order.current_handler_role ? html`
            <div style="font-size: 11px; opacity: 0.85;">
              ${ROLE_LABELS[this.order.current_handler_role as keyof typeof ROLE_LABELS] || this.order.current_handler_role}
            </div>
          ` : ''}
          <div style="font-size: 11px; margin-top: 4px; opacity: 0.8;">
            版本 v${this.order.version} | 更新于 ${formatDate(this.order.updated_at)}
          </div>
        </div>
      </div>
    `;
  }

  renderSidebar() {
    if (!this.order) return html``;

    const canCorrection = this.canDoAction('correction');
    const canProcessing = this.canDoAction('processing');
    const canReject = this.canDoAction('reject');
    const canReview = this.canDoAction('review');

    const hasAction = canCorrection || canProcessing || canReject || canReview;

    return html`
      <div class="detail-sidebar">
        <div class="card">
          <div class="detail-section-title" style="margin-bottom: 16px;">操作</div>
          <div class="action-section">
            ${canCorrection ? html`
              <button class="btn btn-warning" @click=${() => this.openStatusModal('correction')}>
                补正
              </button>
            ` : ''}
            ${canProcessing ? html`
              <button class="btn btn-primary" @click=${() => this.openStatusModal('processing')}>
                办理
              </button>
            ` : ''}
            ${canReject ? html`
              <button class="btn btn-danger" @click=${() => this.openStatusModal('reject')}>
                退回
              </button>
            ` : ''}
            ${canReview ? html`
              <button class="btn btn-success" @click=${() => this.openStatusModal('review')}>
                复核通过
              </button>
            ` : ''}
            ${!hasAction ? html`
              <div class="text-sm text-muted" style="text-align: center; padding: 20px 0;">
                当前身份无可用操作
              </div>
            ` : ''}
          </div>
        </div>

        <div class="card" style="margin-top: 16px;">
          <div class="detail-section-title" style="margin-bottom: 12px;">基本信息</div>
          <div style="font-size: 13px; line-height: 1.8;">
            <div class="flex justify-between">
              <span class="text-muted">责任人</span>
              <span>${this.order.responsible_person}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted">当前处理人</span>
              <span>${this.order.current_handler}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted">优先级</span>
              <span>${PRIORITY_LABELS[this.order.priority]}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted">截止时间</span>
              <span>${formatDate(this.order.deadline)}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted">导入来源</span>
              <span>${this.order.import_source}</span>
            </div>
          </div>
        </div>

        <div class="card" style="margin-top: 16px;">
          <div class="detail-section-title" style="margin-bottom: 12px;">异常标签</div>
          ${this.order.abnormal_tags.length > 0
            ? html`
              <div>
                ${this.order.abnormal_tags.map(tag => html`
                  <span class="tag tag-abnormal" style="margin-bottom: 4px;">${tag}</span>
                `)}
              </div>
            `
            : html`<div class="text-sm text-muted">无异常标签</div>`
          }
        </div>
      </div>
    `;
  }

  renderTabs() {
    const tabs = [
      { key: 'basic', label: '基本信息' },
      { key: 'data', label: '数据对比' },
      { key: 'attachments', label: `附件 (${this.attachments.length})` },
      { key: 'audit', label: `审计轨迹 (${this.auditLogs.length})` },
    ];

    return html`
      <div class="tabs">
        ${tabs.map(tab => html`
          <div
            class="tab-item ${this.activeTab === tab.key ? 'active' : ''}"
            @click=${() => { this.activeTab = tab.key; }}
          >
            ${tab.label}
          </div>
        `)}
      </div>
    `;
  }

  renderBasicInfo() {
    if (!this.order) return html``;

    return html`
      <div class="detail-section">
        <div class="detail-section-title">旅客信息</div>
        <div class="detail-grid">
          <div class="detail-item">
            <span class="detail-label">旅客姓名</span>
            <span class="detail-value">${this.order.passenger_name}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">证件号码</span>
            <span class="detail-value">${this.order.passenger_id}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">航班号</span>
            <span class="detail-value">${this.order.flight_no}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">航班日期</span>
            <span class="detail-value">${this.order.flight_date}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">服务类型</span>
            <span class="detail-value">${SERVICE_TYPE_LABELS[this.order.service_type]}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">单据编号</span>
            <span class="detail-value">${this.order.order_no}</span>
          </div>
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">结果与备注</div>
        <div class="detail-grid">
          <div class="detail-item" style="grid-column: 1 / -1;">
            <span class="detail-label">办理结果</span>
            <span class="detail-value">${this.order.result || '暂无'}</span>
          </div>
          <div class="detail-item" style="grid-column: 1 / -1;">
            <span class="detail-label">退回原因</span>
            <span class="detail-value">${this.order.reject_reason || '暂无'}</span>
          </div>
          <div class="detail-item" style="grid-column: 1 / -1;">
            <span class="detail-label">审计备注</span>
            <span class="detail-value">${this.order.audit_remark || '暂无'}</span>
          </div>
          ${this.order.difference_fields.length > 0 ? html`
            <div class="detail-item" style="grid-column: 1 / -1;">
              <span class="detail-label">差异字段</span>
              <span class="detail-value">
                ${this.order.difference_fields.map(f => html`
                  <span class="diff-snapshot-tag">${f}</span>
                `)}
              </span>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  renderDataComparison() {
    if (!this.order) return html``;

    const { online_data, import_data, difference_fields } = this.order;
    const allKeys = new Set([
      ...Object.keys(online_data),
      ...Object.keys(import_data),
    ]);

    const diffSet = new Set(difference_fields);

    return html`
      <div class="detail-section">
        <div class="detail-section-title">
          数据差异对比
          ${difference_fields.length > 0
            ? html`<span class="tag tag-failed" style="margin-left: 8px;">${difference_fields.length} 处差异</span>`
            : html`<span class="tag tag-completed" style="margin-left: 8px;">数据一致</span>`
          }
        </div>
        <div class="diff-compare">
          <div class="diff-panel online">
            <div class="diff-panel-title">线上数据</div>
            ${Array.from(allKeys).map(key => html`
              <div class="diff-field-row ${diffSet.has(key) ? 'has-diff' : ''}">
                <span class="field-label">${key}</span>
                <span class="field-value">${this.formatValue(online_data[key])}</span>
              </div>
            `)}
          </div>
          <div class="diff-panel import">
            <div class="diff-panel-title">导入数据</div>
            ${Array.from(allKeys).map(key => html`
              <div class="diff-field-row ${diffSet.has(key) ? 'has-diff' : ''}">
                <span class="field-label">${key}</span>
                <span class="field-value">${this.formatValue(import_data[key])}</span>
              </div>
            `)}
          </div>
        </div>
        ${difference_fields.length > 0 ? html`
          <div style="margin-top: 16px; padding: 12px; background: #fef9c3; border-radius: 6px; font-size: 13px; color: #854d0e;">
            <strong>差异字段：</strong>${difference_fields.join('、')}
          </div>
        ` : ''}
      </div>
    `;
  }

  formatValue(val: any): string {
    if (val === null || val === undefined) return '-';
    if (typeof val === 'boolean') return val ? '是' : '否';
    return String(val);
  }

  parseDifferenceSnapshot(snapshot: string | null): string[] {
    if (!snapshot) return [];
    try {
      const arr = JSON.parse(snapshot);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return snapshot.split(',').map(s => s.trim()).filter(Boolean);
    }
  }

  renderAttachments() {
    return html`
      <div class="detail-section">
        <div class="detail-section-title">附件列表</div>
        ${this.attachments.length === 0
          ? html`<div class="text-muted">暂无附件</div>`
          : this.attachments.map(att => html`
            <div class="attachment-item">
              <div class="attachment-icon">
                ${att.file_type.includes('pdf') ? 'PDF' : att.file_type.includes('image') ? 'IMG' : 'FILE'}
              </div>
              <div class="attachment-info">
                <div class="attachment-name">${att.file_name}</div>
                <div class="attachment-meta">
                  ${formatFileSize(att.file_size)} · 上传人: ${att.uploaded_by} · ${formatDate(att.uploaded_at)}
                </div>
              </div>
              <button class="btn btn-secondary btn-sm">下载</button>
            </div>
          `)
        }
      </div>
    `;
  }

  renderAuditLogs() {
    return html`
      <div class="detail-section">
        <div class="detail-section-title">审计轨迹</div>
        ${this.auditLogs.length === 0
          ? html`<div class="text-muted">暂无审计记录</div>`
          : this.auditLogs.map(log => {
            const diffFields = this.parseDifferenceSnapshot(log.difference_fields_snapshot);
            return html`
            <div class="audit-log-item">
              <div class="audit-log-header">
                <span class="audit-log-operator">
                  ${log.operator}
                  <span style="font-weight: normal; font-size: 12px; margin-left: 6px;">
                    (${ROLE_LABELS[log.operator_role as keyof typeof ROLE_LABELS] || log.operator_role})
                  </span>
                  ${log.operator_id ? html`
                    <span style="font-weight: normal; font-size: 11px; color: #6b7280; margin-left: 6px;">
                      ID: ${log.operator_id.substring(0, 8)}
                    </span>
                  ` : ''}
                  ${log.action_phase ? html`
                    <span class="phase-tag ${this.getPhaseClass(log.action_phase)}">
                      ${this.getPhaseLabel(log.action_phase)}
                    </span>
                  ` : ''}
                </span>
                <span class="audit-log-time">${formatDate(log.created_at)}</span>
              </div>
              <div class="audit-log-content">
                ${log.old_status || log.new_status ? html`
                  <div>
                    状态变更：
                    ${log.old_status ? STATUS_LABELS[log.old_status as keyof typeof STATUS_LABELS] : '-'}
                    →
                    ${log.new_status ? STATUS_LABELS[log.new_status as keyof typeof STATUS_LABELS] : '-'}
                  </div>
                ` : ''}
                ${log.remark ? html`<div style="margin-top: 4px; color: #6b7280;">备注：${log.remark}</div>` : ''}
              </div>
              ${log.old_handler || log.new_handler || log.reject_reason || log.process_result || diffFields.length > 0 ? html`
                <div class="audit-extended">
                  ${log.old_handler || log.new_handler ? html`
                    <div class="ex-row">
                      <span class="ex-label">处理人变更:</span>
                      <span class="ex-value">${log.old_handler || '-'} → ${log.new_handler || '-'}</span>
                    </div>
                  ` : ''}
                  ${log.reject_reason ? html`
                    <div class="ex-row">
                      <span class="ex-label">退回原因:</span>
                      <span class="ex-value" style="color: #991b1b;">${log.reject_reason}</span>
                    </div>
                  ` : ''}
                  ${log.process_result ? html`
                    <div class="ex-row">
                      <span class="ex-label">办理结果:</span>
                      <span class="ex-value" style="color: #166534;">${log.process_result}</span>
                    </div>
                  ` : ''}
                  ${diffFields.length > 0 ? html`
                    <div class="ex-row">
                      <span class="ex-label">差异字段快照:</span>
                      <span class="ex-value">
                        ${diffFields.map(f => html`<span class="diff-snapshot-tag">${f}</span>`)}
                      </span>
                    </div>
                  ` : ''}
                </div>
              ` : ''}
            </div>
          `})
        }
      </div>
    `;
  }

  renderStatusModal() {
    if (!this.showStatusModal) return html``;

    const actionLabels: Record<string, string> = {
      correction: '补正',
      processing: '办理',
      reject: '退回',
      review: '复核通过',
    };

    const label = actionLabels[this.statusAction] || '操作';
    const isRejectAction = this.statusAction === 'reject';
    const isPassAction = this.statusAction === 'review';

    return html`
      <div class="modal-overlay" @click=${this.closeStatusModal}>
        <div class="modal" @click=${(e: Event) => e.stopPropagation()}>
          <div class="modal-header">
            <h3 class="modal-title">${label}确认</h3>
            <span class="modal-close" @click=${this.closeStatusModal}>×</span>
          </div>

          <div class="form-group">
            <label class="form-label">单据编号</label>
            <div class="text-muted">${this.order?.order_no}</div>
          </div>

          ${isRejectAction ? html`
            <div class="form-group">
              <label class="form-label">退回原因 *</label>
              <textarea
                class="form-textarea"
                .value=${this.rejectReason}
                @input=${(e: Event) => { this.rejectReason = (e.target as HTMLTextAreaElement).value; }}
                placeholder="请输入退回原因"
              ></textarea>
            </div>
          ` : ''}

          ${isPassAction ? html`
            <div class="form-group">
              <label class="form-label">办理结果</label>
              <textarea
                class="form-textarea"
                .value=${this.resultText}
                @input=${(e: Event) => { this.resultText = (e.target as HTMLTextAreaElement).value; }}
                placeholder="请输入办理结果描述"
              ></textarea>
            </div>
          ` : ''}

          <div class="form-group">
            <label class="form-label">备注</label>
            <textarea
              class="form-textarea"
              .value=${this.statusRemark}
              @input=${(e: Event) => { this.statusRemark = (e.target as HTMLTextAreaElement).value; }}
              placeholder="请输入备注信息"
            ></textarea>
          </div>

          <div class="modal-footer">
            <button class="btn btn-secondary" @click=${this.closeStatusModal}>取消</button>
            <button
              class=${`btn ${isRejectAction ? 'btn-danger' : 'btn-primary'}`}
              @click=${this.submitStatusAction}
              ?disabled=${isRejectAction && !this.rejectReason.trim()}
            >
              确认${label}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  render() {
    return html`
      <div class="page-header">
        <div style="display: flex; align-items: center; gap: 12px;">
          <button class="btn btn-secondary btn-sm" @click=${this.handleBack}>← 返回列表</button>
          <h1 class="page-title">特殊服务单详情</h1>
        </div>
        <div class="text-sm text-muted">
          ${this.order?.order_no || '加载中...'}
        </div>
      </div>

      ${this.loading
        ? html`<div class="card" style="text-align: center; padding: 40px; color: #6b7280;">加载中...</div>`
        : this.order
          ? html`
            ${this.renderStatusBanner()}
            <div class="detail-container">
              <div class="detail-main">
                <div class="card">
                  ${this.renderTabs()}
                  ${this.activeTab === 'basic' ? this.renderBasicInfo() : ''}
                  ${this.activeTab === 'data' ? this.renderDataComparison() : ''}
                  ${this.activeTab === 'attachments' ? this.renderAttachments() : ''}
                  ${this.activeTab === 'audit' ? this.renderAuditLogs() : ''}
                </div>
              </div>
              ${this.renderSidebar()}
            </div>
          `
          : html`<div class="card" style="text-align: center; padding: 40px; color: #6b7280;">未找到订单</div>`
      }

      ${this.renderStatusModal()}
    `;
  }
}
