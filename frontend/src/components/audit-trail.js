import { LitElement, html, css } from 'lit';
import { api, formatDateTime, STATUS_MAP, ROLES } from '../api.js';

export class AuditTrail extends LitElement {
  static styles = css`
    :host { display: block; }
    .timeline {
      position: relative;
      padding-left: 24px;
    }
    .timeline::before {
      content: '';
      position: absolute;
      left: 8px;
      top: 4px;
      bottom: 4px;
      width: 2px;
      background: #e8e8e8;
    }
    .timeline-item {
      position: relative;
      padding-bottom: 20px;
    }
    .timeline-item:last-child {
      padding-bottom: 0;
    }
    .timeline-dot {
      position: absolute;
      left: -20px;
      top: 4px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #fff;
      border: 2px solid #1890ff;
    }
    .timeline-dot.process { border-color: #1890ff; background: #1890ff; }
    .timeline-dot.return { border-color: #f5222d; background: #f5222d; }
    .timeline-dot.approve { border-color: #52c41a; background: #52c41a; }
    .timeline-dot.create { border-color: #faad14; background: #faad14; }
    .timeline-dot.sync { border-color: #13c2c2; background: #13c2c2; }
    .timeline-dot.retry { border-color: #722ed1; background: #722ed1; }

    .timeline-content {
      background: #fafafa;
      padding: 12px;
      border-radius: 6px;
      font-size: 13px;
    }
    .timeline-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .timeline-action {
      font-weight: 500;
      color: #262626;
    }
    .timeline-time {
      font-size: 12px;
      color: #8c8c8c;
    }
    .timeline-meta {
      display: flex;
      gap: 12px;
      font-size: 12px;
      color: #595959;
      margin-bottom: 8px;
      flex-wrap: wrap;
    }
    .timeline-meta span {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .timeline-detail {
      color: #595959;
      line-height: 1.6;
    }
    .timeline-detail .label {
      color: #8c8c8c;
      font-weight: 500;
    }
    .status-badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 8px;
      font-size: 11px;
      margin-left: 4px;
    }
    .status-pending { background: #e6f7ff; color: #1890ff; }
    .status-approved { background: #fffbe6; color: #faad14; }
    .status-synced { background: #f6ffed; color: #52c41a; }
    .status-returned { background: #fff1f0; color: #f5222d; }

    .empty-state {
      text-align: center;
      padding: 40px 20px;
      color: #8c8c8c;
      font-size: 13px;
    }
    .loading {
      text-align: center;
      padding: 20px;
      color: #8c8c8c;
      font-size: 13px;
    }
    .note-item {
      margin-top: 8px;
      padding: 8px;
      background: #fff7e6;
      border-radius: 4px;
      border-left: 3px solid #faad14;
    }
    .note-header {
      font-size: 12px;
      color: #8c8c8c;
      margin-bottom: 4px;
    }
    .note-content {
      color: #595959;
    }
    .section-title {
      font-size: 13px;
      font-weight: 500;
      color: #262626;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .section-title svg {
      width: 14px;
      height: 14px;
    }
  `;

  static properties = {
    transferId: { type: String },
    auditData: { type: Object },
    loading: { type: Boolean },
  };

  constructor() {
    super();
    this.auditData = null;
    this.loading = false;
  }

  updated(changedProps) {
    if (changedProps.has('transferId') && this.transferId) {
      this.loadAuditTrail();
    }
  }

  async loadAuditTrail() {
    if (!this.transferId) return;
    this.loading = true;
    try {
      this.auditData = await api.getTransferAudit(this.transferId);
    } catch (error) {
      console.error('加载审计轨迹失败:', error);
    } finally {
      this.loading = false;
    }
  }

  getActionType(action) {
    if (action.includes('创建') || action.includes('导入')) return 'create';
    if (action.includes('退回') || action.includes('拒绝')) return 'return';
    if (action.includes('同步') || action.includes('最终')) return 'sync';
    if (action.includes('通过') || action.includes('确认')) return 'approve';
    if (action.includes('重试')) return 'retry';
    return 'process';
  }

  getRoleText(role) {
    return ROLES[role]?.name || role;
  }

  render() {
    if (this.loading) {
      return html`<div class="loading">加载中...</div>`;
    }

    const records = this.auditData?.processingRecords || [];
    const notes = this.auditData?.auditNotes || [];

    if (records.length === 0 && notes.length === 0) {
      return html`<div class="empty-state">暂无审计轨迹</div>`;
    }

    const allItems = [
      ...records.map((r) => ({ ...r, _type: 'record' })),
      ...notes.map((n) => ({ ...n, _type: 'note' })),
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return html`
      <div>
        <div class="section-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"></path>
            <polyline points="12,6 12,12 16,14"></polyline>
          </svg>
          处理记录 (${records.length}) | 审计备注 (${notes.length})
        </div>

        <div class="timeline">
          ${allItems.map((item) => {
            if (item._type === 'note') {
              return html`
                <div class="timeline-item">
                  <div class="timeline-dot create"></div>
                  <div class="timeline-content">
                    <div class="timeline-header">
                      <span class="timeline-action">审计备注</span>
                      <span class="timeline-time">${formatDateTime(item.createdAt)}</span>
                    </div>
                    <div class="timeline-meta">
                      <span>备注人：${item.createdBy || '系统'}</span>
                    </div>
                    <div class="note-item">
                      <div class="note-header">${item.noteType || '备注'}</div>
                      <div class="note-content">${item.content}</div>
                    </div>
                  </div>
                </div>
              `;
            }

            const actionType = this.getActionType(item.action);
            return html`
              <div class="timeline-item">
                <div class="timeline-dot ${actionType}"></div>
                <div class="timeline-content">
                  <div class="timeline-header">
                    <span class="timeline-action">
                      ${item.action}
                      ${item.toStatus
                        ? html`
                            <span class="status-badge status-${item.toStatus}">
                              ${STATUS_MAP[item.toStatus]?.name || item.toStatus}
                            </span>
                          `
                        : ''}
                    </span>
                    <span class="timeline-time">${formatDateTime(item.createdAt)}</span>
                  </div>
                  <div class="timeline-meta">
                    <span>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                        <circle cx="12" cy="7" r="4"></circle>
                      </svg>
                      ${item.handlerName || item.handlerId}
                      (${this.getRoleText(item.role)})
                    </span>
                    ${item.fromStatus
                      ? html`
                          <span>
                            从 ${STATUS_MAP[item.fromStatus]?.name || item.fromStatus}
                          </span>
                        `
                      : ''}
                    ${item.version ? html`<span>版本 v${item.version}</span>` : ''}
                  </div>
                  ${item.result
                    ? html`
                        <div class="timeline-detail">
                          <span class="label">处理结果：</span>${item.result}
                        </div>
                      `
                    : ''}
                  ${item.remark
                    ? html`
                        <div class="timeline-detail">
                          <span class="label">备注：</span>${item.remark}
                        </div>
                      `
                    : ''}
                  ${item.returnReason
                    ? html`
                        <div class="timeline-detail" style="color: #f5222d;">
                          <span class="label" style="color: #f5222d;">退回原因：</span>${item.returnReason}
                        </div>
                      `
                    : ''}
                  ${item.correctionRequirement
                    ? html`
                        <div class="timeline-detail" style="color: #f5222d;">
                          <span class="label" style="color: #f5222d;">补正要求：</span>${item.correctionRequirement}
                        </div>
                      `
                    : ''}
                  ${item.correctionReason
                    ? html`
                        <div class="timeline-detail" style="color: #1890ff;">
                          <span class="label" style="color: #1890ff;">补正说明：</span>${item.correctionReason}
                        </div>
                      `
                    : ''}
                  ${item.budgetCheckResult
                    ? html`
                        <div class="timeline-detail" style="color: #faad14;">
                          <span class="label" style="color: #faad14;">预算校验：</span>${item.budgetCheckResult}
                        </div>
                      `
                    : ''}
                </div>
              </div>
            `;
          })}
        </div>
      </div>
    `;
  }
}

customElements.define('audit-trail', AuditTrail);
