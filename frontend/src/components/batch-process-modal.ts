import { LitElement, html, css } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { api } from '../api';
import type { UserInfo, SelectedOrderItem, BatchProcessResponse, ProcessOrderRequest } from '../types';

@customElement('batch-process-modal')
export class BatchProcessModal extends LitElement {
  @property({ type: Object }) user!: UserInfo;
  @property({ type: Array }) selectedOrders: SelectedOrderItem[] = [];

  @state() loading = false;
  @state() selectedAction = '';
  @state() processing = false;
  @state() result: BatchProcessResponse | null = null;
  @state() error = '';
  @state() correctionReason = '';
  @state() auditRemark = '';
  @state() evidenceNote = '';
  @state() processResult = '';

  static styles = css`
    :host { display: block; }
  `;

  getStatusText(status: string) {
    const map: Record<string, string> = {
      pending_dispatch: '待派发',
      processing: '处理中',
      returned: '已退回',
    };
    return map[status] || status;
  }

  getHandlerName(username?: string) {
    const map: Record<string, string> = {
      planner: '张三（生产计划员）',
      foreman: '李四（车间主任）',
      manager: '王五（厂务经理）',
    };
    return username ? (map[username] || username) : '-';
  }

  getAvailableActions(): {
    value: string;
    label: string;
    needsResult: boolean;
    needsCorrection: boolean;
    needsAudit: boolean;
  }[] {
    const { role } = this.user;
    const actions: {
      value: string;
      label: string;
      needsResult: boolean;
      needsCorrection: boolean;
      needsAudit: boolean;
    }[] = [];

    if (role === 'planner') {
      actions.push({
        value: 'dispatch',
        label: '批量派发',
        needsResult: false,
        needsCorrection: true,
        needsAudit: false,
      });
    }
    if (role === 'foreman') {
      actions.push({
        value: 'process',
        label: '批量处理完成',
        needsResult: true,
        needsCorrection: false,
        needsAudit: false,
      });
    }
    if (role === 'manager') {
      actions.push({
        value: 'review',
        label: '批量复核通过',
        needsResult: false,
        needsCorrection: false,
        needsAudit: true,
      });
    }

    return actions;
  }

  canProcess(order: SelectedOrderItem, action: string): boolean {
    const { role, username } = this.user;
    const { status, current_handler, overdue_status } = order;

    if (status === 'closed') return false;
    if (current_handler !== username) return false;
    if (overdue_status === 'overdue') return false;

    if (action === 'dispatch') {
      return role === 'planner' && (status === 'pending_dispatch' || status === 'returned');
    }
    if (action === 'process') {
      return role === 'foreman' && status === 'processing';
    }
    if (action === 'review') {
      return role === 'manager' && status === 'processing';
    }

    return false;
  }

  async handleProcess() {
    if (!this.selectedAction) {
      this.error = '请选择操作类型';
      return;
    }

    const actionInfo = this.getAvailableActions().find(a => a.value === this.selectedAction);

    if (actionInfo?.needsCorrection && !this.correctionReason.trim()) {
      this.error = '请填写补正原因';
      return;
    }
    if (actionInfo?.needsResult && !this.processResult.trim()) {
      this.error = '请填写处理结果';
      return;
    }

    const eligibleOrders = this.selectedOrders.filter(o => this.canProcess(o, this.selectedAction));
    if (eligibleOrders.length === 0) {
      this.error = '没有可处理的单据';
      return;
    }

    this.processing = true;
    this.error = '';
    this.result = null;

    try {
      const actions: ProcessOrderRequest[] = eligibleOrders.map(o => ({
        order_id: o.id,
        current_version: o.current_version,
        action: this.selectedAction,
        correction_reason: this.correctionReason || undefined,
        result: actionInfo?.needsResult ? this.processResult : undefined,
        audit_remark: this.auditRemark || undefined,
        evidence_note: this.evidenceNote || undefined,
        has_evidence: true,
      }));

      this.result = await api.batchProcess({ actions });

    } catch (err: any) {
      this.error = err.message || '批量处理失败';
    } finally {
      this.processing = false;
    }
  }

  handleClose() {
    if (this.result && this.result.success_count > 0) {
      this.dispatchEvent(new CustomEvent('success', {
        bubbles: true,
        composed: true,
      }));
    }
    this.dispatchEvent(new CustomEvent('close', {
      bubbles: true,
      composed: true,
    }));
  }

  handleContinue() {
    this.result = null;
    this.selectedAction = '';
    this.correctionReason = '';
    this.auditRemark = '';
    this.evidenceNote = '';
    this.processResult = '';
    this.error = '';
  }

  handleOverlayClick(e: MouseEvent) {
    if (e.target === e.currentTarget) {
      this.handleClose();
    }
  }

  renderResult() {
    if (!this.result) return '';

    return html`
      <div style="max-height: 400px; overflow-y: auto;">
        <div class="batch-result-summary">
          共处理 ${this.result.total} 条，成功 ${this.result.success_count} 条，失败 ${this.result.failure_count} 条
        </div>
        ${this.result.results.map(item => html`
          <div class=${'batch-result-item ' + (item.success ? 'success' : 'failure')}>
            <div>
              <span class="font-medium">${item.order_no}</span>
              <span style="margin-left: 8px;">${item.message}</span>
            </div>
            <div>
              ${item.success
                ? html`<span class="badge badge-success">成功</span>`
                : html`<span class="badge badge-danger">${item.error_code}</span>`
              }
            </div>
          </div>
        `)}
      </div>
    `;
  }

  render() {
    const actions = this.getAvailableActions();
    const eligibleCount = this.selectedOrders.filter(o => this.canProcess(o, this.selectedAction)).length;

    return html`
      <div class="modal-overlay" @click=${this.handleOverlayClick}>
        <div class="modal-content">
          <div class="card-header flex justify-between items-center">
            <span>批量处理设备点检单 (${this.selectedOrders.length} 条已选)</span>
            <button class="btn btn-sm btn-secondary" @click=${this.handleClose}>×</button>
          </div>
          <div class="card-body" style="max-height: 70vh; overflow-y: auto;">
            ${this.error ? html`<div class="alert alert-error">${this.error}</div>` : ''}

            ${this.loading
              ? html`<div style="padding: 40px; text-align: center;">加载中...</div>`
              : this.result
                ? this.renderResult()
                : html`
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
                      ` : ''
                    }

                    ${this.selectedAction === 'process' ? html`
                        <div class="form-group">
                          <label class="form-label">
                            处理结果<span class="required">*</span>
                          </label>
                          <textarea
                            class="form-textarea"
                            .value=${this.processResult}
                            @input=${(e: any) => (this.processResult = e.target.value)}
                            placeholder="请详细描述处理结果"
                          ></textarea>
                        </div>
                        <div class="form-group">
                          <label class="form-label">
                            异常原因/证据说明
                          </label>
                          <textarea
                            class="form-textarea"
                            .value=${this.evidenceNote}
                            @input=${(e: any) => (this.evidenceNote = e.target.value)}
                            placeholder="请填写异常原因或证据说明（可选）"
                          ></textarea>
                        </div>
                      ` : ''
                    }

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
                      ` : ''
                    }

                    ${this.selectedAction
                      ? html`
                          <div class="alert alert-info" style="margin-bottom: 16px;">
                            选中 ${eligibleCount} 条可处理的单据（逾期、已关闭、非当前处理人单据已自动排除）
                          </div>
                          <div style="max-height: 300px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: var(--border-radius);">
                            <table class="table">
                              <thead>
                                <tr>
                                  <th>单号</th>
                                  <th>标题</th>
                                  <th>状态</th>
                                  <th>是否可处理</th>
                                </tr>
                              </thead>
                              <tbody>
                                ${this.selectedOrders.map(order => {
                                  const canProcess = this.canProcess(order, this.selectedAction);
                                  return html`
                                    <tr>
                                      <td class="font-medium">${order.order_no}</td>
                                      <td class="truncate" style="max-width: 250px;" title=${order.title}>
                                        ${order.title}
                                      </td>
                                      <td>
                                        <span class="badge status-${order.status}">
                                          ${this.getStatusText(order.status)}
                                        </span>
                                      </td>
                                      <td>
                                        ${canProcess
                                          ? html`<span class="badge badge-success">可处理</span>`
                                          : html`<span class="badge badge-secondary">不满足条件</span>`
                                        }
                                      </td>
                                    </tr>
                                  `;
                                })}
                              </tbody>
                            </table>
                          </div>
                        `
                      : ''
                    }
                  `
            }
          </div>
          <div class="card-footer flex justify-end gap-2">
            ${this.result
              ? html`
                  <button class="btn btn-secondary" @click=${this.handleContinue}>
                    继续处理
                  </button>
                  <button class="btn btn-primary" @click=${this.handleClose}>
                    关闭
                  </button>
                `
              : html`
                  <button
                    class="btn btn-secondary"
                    @click=${this.handleClose}
                    ?disabled=${this.processing}
                  >
                    取消
                  </button>
                  <button
                    class="btn btn-primary"
                    @click=${this.handleProcess}
                    ?disabled=${this.processing || !this.selectedAction || eligibleCount === 0}
                  >
                    ${this.processing ? '处理中...' : `确认批量处理 (${eligibleCount})`}
                  </button>
                `
            }
          </div>
        </div>
      </div>
    `;
  }
}
