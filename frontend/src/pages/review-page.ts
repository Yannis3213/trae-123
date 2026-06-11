import { LitElement, html, css } from 'lit';
import { customElement, property, state, consume } from 'lit/decorators.js';
import { Task } from '@lit/task';
import dayjs from 'dayjs';
import { inspectionApi } from '../utils/api';
import { storeContext } from '../utils/store';
import type { Store } from '../utils/store';
import type {
  Inspection,
  FilterParams,
  PageResult,
  BatchResult,
  InspectionResult,
} from '../types/inspection';
import { RESULT_LABELS } from '../types/inspection';
import '../components/inspection-list';
import '../components/batch-result-modal';
import '../components/status-badge';
import '../components/warning-badge';

@customElement('review-page')
export class ReviewPage extends LitElement {
  @consume({ context: storeContext, subscribe: true })
  @property({ attribute: false })
  store!: Store;

  @state()
  private selectedIds: string[] = [];

  @state()
  private reviewOpinion = '';

  @state()
  private reviewResult: InspectionResult = 'normal';

  @state()
  private showResultModal = false;

  @state()
  private batchResult: BatchResult | null = null;

  @state()
  private showReviewModal = false;

  @state()
  private showOverdueConfirm = false;

  @state()
  private overdueRemark = '';

  @state()
  private showSingleReviewModal = false;

  @state()
  private currentReviewItem: Inspection | null = null;

  @state()
  private singleReviewOpinion = '';

  @state()
  private singleReviewResult: InspectionResult = 'normal';

  @state()
  private listData: PageResult<Inspection> | null = null;

  @state()
  private loading = false;

  private loadTask = new Task(this, {
    task: async ([filters, page, pageSize, _refreshCounter]: [
      FilterParams,
      number,
      number,
      number
    ]) => {
      this.loading = true;
      try {
        const data = await inspectionApi.getInspections({
          ...filters,
          status: ['待复核', '已归档', '已退回'],
          page,
          pageSize,
        });
        this.listData = data;
        return data;
      } finally {
        this.loading = false;
      }
    },
    args: () =>
      [
        this.currentFilters,
        this.currentPage,
        this.currentPageSize,
        this.store?.getState().refreshCounter ?? 0,
      ] as const,
  });

  @state()
  private currentFilters: FilterParams = {};

  @state()
  private currentPage = 1;

  @state()
  private currentPageSize = 10;

  static styles = css`
    .page-container {
      padding: 24px;
      min-height: 100vh;
      background: #f0f2f5;
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 24px;
    }
    .page-title {
      font-size: 20px;
      font-weight: 600;
      color: #303133;
      margin: 0;
    }
    .stats-bar {
      display: flex;
      gap: 24px;
      margin-bottom: 24px;
      padding: 16px;
      background: #fff;
      border-radius: 6px;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
    }
    .stat-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 0 24px;
      border-right: 1px solid #ebeef5;
    }
    .stat-item:last-child {
      border-right: none;
    }
    .stat-label {
      font-size: 13px;
      color: #909399;
    }
    .stat-value {
      font-size: 24px;
      font-weight: 600;
    }
    .stat-value.normal {
      color: #67c23a;
    }
    .stat-value.warning {
      color: #e6a23c;
    }
    .stat-value.danger {
      color: #f56c6c;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 4px;
      border: none;
      cursor: pointer;
      font-size: 14px;
      transition: all 0.3s;
    }
    .btn-primary {
      background: #409eff;
      color: #fff;
    }
    .btn-primary:hover {
      background: #66b1ff;
    }
    .btn-warning {
      background: #e6a23c;
      color: #fff;
    }
    .btn-warning:hover {
      background: #ebb563;
    }
    .btn-success {
      background: #67c23a;
      color: #fff;
    }
    .btn-success:hover {
      background: #85ce61;
    }
    .btn-default {
      background: #fff;
      border: 1px solid #dcdfe6;
      color: #606266;
    }
    .btn-default:hover {
      border-color: #409eff;
      color: #409eff;
    }
    .btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .btn-small {
      padding: 4px 12px;
      font-size: 12px;
    }
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .modal-content {
      background: #fff;
      border-radius: 8px;
      width: 560px;
      display: flex;
      flex-direction: column;
      max-height: 90vh;
    }
    .modal-header {
      padding: 16px 24px;
      border-bottom: 1px solid #ebeef5;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .modal-title {
      font-size: 16px;
      font-weight: 600;
      color: #303133;
      margin: 0;
    }
    .close-btn {
      background: none;
      border: none;
      font-size: 20px;
      cursor: pointer;
      color: #909399;
    }
    .close-btn:hover {
      color: #409eff;
    }
    .modal-body {
      padding: 24px;
      overflow-y: auto;
      flex: 1;
    }
    .form-item {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 16px;
    }
    .form-item:last-child {
      margin-bottom: 0;
    }
    .form-label {
      font-size: 14px;
      color: #606266;
    }
    .form-label .required {
      color: #f56c6c;
      margin-right: 4px;
    }
    .result-options {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
    }
    .result-option {
      padding: 12px 8px;
      border: 2px solid #dcdfe6;
      border-radius: 6px;
      cursor: pointer;
      text-align: center;
      transition: all 0.3s;
      font-size: 13px;
    }
    .result-option:hover {
      border-color: #409eff;
    }
    .result-option.selected {
      border-color: #409eff;
      background: #ecf5ff;
      color: #409eff;
      font-weight: 500;
    }
    .result-option.normal.selected {
      border-color: #67c23a;
      background: #f0f9eb;
      color: #67c23a;
    }
    .result-option.lack_feed.selected {
      border-color: #e6a23c;
      background: #fdf6ec;
      color: #e6a23c;
    }
    .result-option.overdue.selected {
      border-color: #f56c6c;
      background: #fef0f0;
      color: #f56c6c;
    }
    .result-option.returned.selected {
      border-color: #f56c6c;
      background: #fef0f0;
      color: #f56c6c;
    }
    .form-textarea,
    .form-input {
      padding: 8px 12px;
      border: 1px solid #dcdfe6;
      border-radius: 4px;
      font-size: 14px;
      outline: none;
      font-family: inherit;
      resize: vertical;
      min-height: 100px;
    }
    .form-textarea:focus,
    .form-input:focus {
      border-color: #409eff;
    }
    .modal-footer {
      padding: 16px 24px;
      border-top: 1px solid #ebeef5;
      display: flex;
      justify-content: flex-end;
      gap: 12px;
    }
    .batch-actions {
      display: flex;
      gap: 8px;
    }
    .queue-indicator {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      margin-right: 6px;
    }
    .queue-indicator.normal {
      background: #67c23a;
    }
    .queue-indicator.warning {
      background: #e6a23c;
    }
    .queue-indicator.danger {
      background: #f56c6c;
    }
    .confirm-text {
      font-size: 14px;
      color: #606266;
      line-height: 1.6;
    }
    .confirm-text strong {
      color: #f56c6c;
    }
    .remaining-days {
      font-weight: 500;
    }
    .remaining-days.warning {
      color: #e6a23c;
    }
    .remaining-days.danger {
      color: #f56c6c;
    }
    .action-btns {
      display: flex;
      gap: 8px;
    }
    .item-info {
      padding: 12px;
      background: #f5f7fa;
      border-radius: 6px;
      margin-bottom: 16px;
      font-size: 13px;
      color: #606266;
    }
    .item-info strong {
      color: #303133;
    }
  `;

  render() {
    const columns = [
      { key: 'inspectionNo', label: '巡检单号', width: '140px' },
      { key: 'barnNo', label: '畜舍编号', width: '100px' },
      { key: 'inspectorName', label: '巡检人', width: '100px' },
      {
        key: 'inspectionDate',
        label: '巡检日期',
        width: '120px',
        render: (item: Inspection) =>
          dayjs(item.inspectionDate).format('YYYY-MM-DD'),
      },
      { key: 'status', label: '状态', width: '100px' },
      {
        key: 'warningStatus',
        label: '预警',
        width: '100px',
        render: (item: Inspection) => html`
          <span class="queue-indicator ${item.warningStatus === '逾期' ? 'danger' : item.warningStatus === '临期' ? 'warning' : 'normal'}"></span>
          <warning-badge type="${item.warningStatus}"></warning-badge>
        `,
      },
      { key: 'currentHandlerName', label: '当前处理人', width: '100px' },
      {
        key: 'remainingDays',
        label: '剩余天数',
        width: '100px',
        render: (item: Inspection) => {
          const days = item.remainingDays;
          let className = '';
          if (days <= 0) className = 'danger';
          else if (days <= 3) className = 'warning';
          return html`
            <span class="remaining-days ${className}">
              ${days > 0 ? `${days}天` : '已逾期'}
            </span>
          `;
        },
      },
      {
        key: 'actions',
        label: '操作',
        width: '120px',
        render: (item: Inspection) => this.renderActions(item),
      },
    ];

    const statistics = this.calculateStatistics();

    return html`
      <div class="page-container">
        <div class="page-header">
          <h1 class="page-title">复核归档</h1>
        </div>

        <div class="stats-bar">
          <div class="stat-item">
            <span class="stat-label">正常</span>
            <span class="stat-value normal">${statistics.normal}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">临期</span>
            <span class="stat-value warning">${statistics.warning}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">逾期</span>
            <span class="stat-value danger">${statistics.danger}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">待复核总数</span>
            <span class="stat-value">${statistics.total}</span>
          </div>
        </div>

        ${this.loadTask.render({
          pending: () => html`
            <inspection-list
              .columns="${columns}"
              .statusOptions="${['待复核', '已归档', '已退回']}"
              .showWarningFilter="${true}"
              .showBatchSelect="${true}"
              .loading="${true}"
              @search="${this.handleSearch}"
              @selection-change="${this.handleSelectionChange}"
              @view-detail="${this.handleViewDetail}"
            >
              <div slot="batch-actions" class="batch-actions">
                <button
                  class="btn btn-primary"
                  @click="${this.openReviewModal}"
                  .disabled="${this.selectedIds.length === 0}"
                >
                  批量复核
                </button>
                <button
                  class="btn btn-warning"
                  @click="${this.openOverdueConfirm}"
                  .disabled="${this.selectedIds.length === 0}"
                >
                  批量逾期推进
                </button>
              </div>
            </inspection-list>
          `,
          complete: () => html`
            <inspection-list
              .columns="${columns}"
              .statusOptions="${['待复核', '已归档', '已退回']}"
              .showWarningFilter="${true}"
              .showBatchSelect="${true}"
              .data="${this.listData}"
              .loading="${this.loading}"
              @search="${this.handleSearch}"
              @selection-change="${this.handleSelectionChange}"
              @view-detail="${this.handleViewDetail}"
            >
              <div slot="batch-actions" class="batch-actions">
                <button
                  class="btn btn-primary"
                  @click="${this.openReviewModal}"
                  .disabled="${this.selectedIds.length === 0}"
                >
                  批量复核 (${this.selectedIds.length})
                </button>
                <button
                  class="btn btn-warning"
                  @click="${this.openOverdueConfirm}"
                  .disabled="${this.selectedIds.length === 0}"
                >
                  批量逾期推进 (${this.selectedIds.length})
                </button>
              </div>
            </inspection-list>
          `,
          error: (err: unknown) => html`
            <div style="padding: 40px; text-align: center; color: #f56c6c;">
              加载失败：${(err as Error).message}
            </div>
          `,
        })}

        ${this.showReviewModal ? this.renderBatchReviewModal() : ''}
        ${this.showOverdueConfirm ? this.renderOverdueConfirm() : ''}
        ${this.showSingleReviewModal ? this.renderSingleReviewModal() : ''}

        <batch-result-modal
          .visible="${this.showResultModal}"
          .result="${this.batchResult}"
          title="批量操作结果"
          @close="${this.closeResultModal}"
        ></batch-result-modal>
      </div>
    `;
  }

  private renderActions(item: Inspection) {
    const canReview = item.status === '待复核';

    return html`
      <div class="action-btns">
        ${canReview
          ? html`
              <button
                class="btn btn-success btn-small"
                @click="${() => this.openSingleReviewModal(item)}"
              >
                复核
              </button>
            `
          : ''}
      </div>
    `;
  }

  private renderBatchReviewModal() {
    return html`
      <div class="modal-overlay" @click="${this.closeReviewModal}">
        <div class="modal-content" @click="${(e: Event) => e.stopPropagation()}">
          <div class="modal-header">
            <h3 class="modal-title">批量复核</h3>
            <button class="close-btn" @click="${this.closeReviewModal}">
              ×
            </button>
          </div>
          <div class="modal-body">
            <div style="margin-bottom: 16px; color: #606266; font-size: 14px;">
              已选择 <strong>${this.selectedIds.length}</strong> 项进行复核
            </div>
            <div class="form-item">
              <label class="form-label">
                <span class="required">*</span>处理结果
              </label>
              <div class="result-options">
                ${(['normal', 'lack_feed', 'overdue', 'returned'] as InspectionResult[]).map(
                  (result) => html`
                    <div
                      class="result-option ${result} ${this.reviewResult === result ? 'selected' : ''}"
                      @click="${() => {
                        this.reviewResult = result;
                      }}"
                    >
                      ${RESULT_LABELS[result]}
                    </div>
                  `
                )}
              </div>
            </div>
            <div class="form-item">
              <label class="form-label">复核意见</label>
              <textarea
                class="form-textarea"
                placeholder="请输入复核意见"
                .value="${this.reviewOpinion}"
                @input="${(e: Event) => {
                  const target = e.target as HTMLTextAreaElement;
                  this.reviewOpinion = target.value;
                }}"
              ></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" @click="${this.closeReviewModal}">
              取消
            </button>
            <button class="btn btn-primary" @click="${this.handleBatchReview}">
              确认提交
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderSingleReviewModal() {
    if (!this.currentReviewItem) return '';
    const item = this.currentReviewItem;

    return html`
      <div class="modal-overlay" @click="${this.closeSingleReviewModal}">
        <div class="modal-content" @click="${(e: Event) => e.stopPropagation()}">
          <div class="modal-header">
            <h3 class="modal-title">复核巡检单</h3>
            <button class="close-btn" @click="${this.closeSingleReviewModal}">
              ×
            </button>
          </div>
          <div class="modal-body">
            <div class="item-info">
              <div><strong>巡检单号：</strong>${item.inspectionNo}</div>
              <div><strong>畜舍编号：</strong>${item.barnNo}</div>
              <div><strong>巡检人：</strong>${item.inspectorName}</div>
              <div><strong>当前状态：</strong>${item.status}</div>
              ${item.result
                ? html`<div><strong>核验结果：</strong>${RESULT_LABELS[item.result]}</div>`
                : ''}
            </div>
            <div class="form-item">
              <label class="form-label">
                <span class="required">*</span>处理结果
              </label>
              <div class="result-options">
                ${(['normal', 'lack_feed', 'overdue', 'returned'] as InspectionResult[]).map(
                  (result) => html`
                    <div
                      class="result-option ${result} ${this.singleReviewResult === result ? 'selected' : ''}"
                      @click="${() => {
                        this.singleReviewResult = result;
                      }}"
                    >
                      ${RESULT_LABELS[result]}
                    </div>
                  `
                )}
              </div>
            </div>
            <div class="form-item">
              <label class="form-label">复核意见</label>
              <textarea
                class="form-textarea"
                placeholder="请输入复核意见"
                .value="${this.singleReviewOpinion}"
                @input="${(e: Event) => {
                  const target = e.target as HTMLTextAreaElement;
                  this.singleReviewOpinion = target.value;
                }}"
              ></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" @click="${this.closeSingleReviewModal}">
              取消
            </button>
            <button class="btn btn-primary" @click="${this.handleSingleReview}">
              确认提交
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderOverdueConfirm() {
    return html`
      <div class="modal-overlay" @click="${this.closeOverdueConfirm}">
        <div class="modal-content" @click="${(e: Event) => e.stopPropagation()}">
          <div class="modal-header">
            <h3 class="modal-title">批量逾期推进确认</h3>
            <button class="close-btn" @click="${this.closeOverdueConfirm}">
              ×
            </button>
          </div>
          <div class="modal-body">
            <div class="confirm-text">
              <p>
                确定要对选中的 <strong>${this.selectedIds.length}</strong> 项巡检单执行
                <strong>逾期推进</strong> 操作吗？
              </p>
              <p style="color: #909399; font-size: 13px; margin-top: 12px;">
                此操作将模拟逾期处理流程，系统会逐条返回拦截结果。
              </p>
            </div>
            <div class="form-item" style="margin-top: 16px;">
              <label class="form-label">备注说明</label>
              <textarea
                class="form-textarea"
                placeholder="请输入备注说明（可选）"
                .value="${this.overdueRemark}"
                @input="${(e: Event) => {
                  const target = e.target as HTMLTextAreaElement;
                  this.overdueRemark = target.value;
                }}"
              ></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" @click="${this.closeOverdueConfirm}">
              取消
            </button>
            <button class="btn btn-warning" @click="${this.handleBatchPushOverdue}">
              确认推进
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private handleSearch(e: CustomEvent) {
    const { filters, page, pageSize } = e.detail;
    this.currentFilters = filters;
    this.currentPage = page;
    this.currentPageSize = pageSize;
    this.loadTask.run();
  }

  private handleSelectionChange(e: CustomEvent) {
    this.selectedIds = e.detail.ids;
  }

  private handleViewDetail(e: CustomEvent) {
    const { id } = e.detail;
    this.store.navigate(`#/detail/${id}`);
  }

  private openReviewModal() {
    if (this.selectedIds.length === 0) {
      alert('请先选择要复核的巡检单');
      return;
    }
    this.reviewOpinion = '';
    this.reviewResult = 'normal';
    this.showReviewModal = true;
  }

  private closeReviewModal() {
    this.showReviewModal = false;
  }

  private openSingleReviewModal(item: Inspection) {
    this.currentReviewItem = item;
    this.singleReviewOpinion = '';
    this.singleReviewResult = 'normal';
    this.showSingleReviewModal = true;
  }

  private closeSingleReviewModal() {
    this.showSingleReviewModal = false;
    this.currentReviewItem = null;
  }

  private openOverdueConfirm() {
    if (this.selectedIds.length === 0) {
      alert('请先选择要推进的巡检单');
      return;
    }
    this.overdueRemark = '';
    this.showOverdueConfirm = true;
  }

  private closeOverdueConfirm() {
    this.showOverdueConfirm = false;
  }

  private async handleBatchReview() {
    try {
      const result = await inspectionApi.batchReview({
        ids: this.selectedIds.map((id) => Number(id)),
        result: this.reviewResult,
        remark: this.reviewOpinion,
      });
      this.batchResult = result;
      this.showResultModal = true;
      this.closeReviewModal();
      this.store.refreshData();
    } catch (error) {
      console.error('批量复核失败:', error);
      alert('批量复核失败：' + (error as Error).message);
    }
  }

  private async handleSingleReview() {
    if (!this.currentReviewItem) return;

    try {
      await inspectionApi.reviewInspection(this.currentReviewItem.id, {
        result: this.singleReviewResult,
        remark: this.singleReviewOpinion,
        version: this.currentReviewItem.version,
      });
      this.closeSingleReviewModal();
      this.store.refreshData();
      alert('复核成功');
    } catch (error) {
      console.error('复核失败:', error);
      alert('复核失败：' + (error as Error).message);
    }
  }

  private async handleBatchPushOverdue() {
    try {
      const result = await inspectionApi.batchPushOverdue({
        ids: this.selectedIds.map((id) => Number(id)),
        remark: this.overdueRemark || undefined,
      });
      this.batchResult = result;
      this.showResultModal = true;
      this.closeOverdueConfirm();
      this.store.refreshData();
    } catch (error) {
      console.error('批量逾期推进失败:', error);
      alert('批量逾期推进失败：' + (error as Error).message);
    }
  }

  private closeResultModal() {
    this.showResultModal = false;
    this.batchResult = null;
    this.selectedIds = [];
    const listEl = (this as any).shadowRoot?.querySelector('inspection-list');
    if (listEl) {
      (listEl as unknown as { clearSelectedIds: () => void }).clearSelectedIds();
    }
  }

  private calculateStatistics() {
    if (!this.listData) {
      return { normal: 0, warning: 0, danger: 0, total: 0 };
    }
    const list = this.listData.list.filter(
      (item: Inspection) => item.status === '待复核'
    );
    return {
      normal: list.filter((item: Inspection) => item.warningStatus === '正常').length,
      warning: list.filter((item: Inspection) => item.warningStatus === '临期').length,
      danger: list.filter((item: Inspection) => item.warningStatus === '逾期').length,
      total: list.length,
    };
  }
}
