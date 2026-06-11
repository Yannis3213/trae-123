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
  WarningStatus,
} from '../types/inspection';
import { EXCEPTION_TYPE_LABELS } from '../types/inspection';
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
  private batchResult: BatchResult | null = null;

  @state()
  private showReviewModal = false;

  @state()
  private showOverdueConfirm = false;

  @state()
  private listData: PageResult<Inspection> | null = null;

  @state()
  private loading = false;

  private loadTask = new Task(this, {
    task: async ([filters, page, pageSize, refreshCounter]: [
      FilterParams,
      number,
      number,
      number
    ]) => {
      this.loading = true;
      try {
        const data = await inspectionApi.getInspections({
          ...filters,
          status: ['待复核', '已归档'],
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

  static override styles = css`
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
    .btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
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
      width: 500px;
      display: flex;
      flex-direction: column;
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
    }
    .form-item {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 16px;
    }
    .form-label {
      font-size: 14px;
      color: #606266;
    }
    .result-options {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
    }
    .result-option {
      padding: 12px;
      border: 2px solid #dcdfe6;
      border-radius: 6px;
      cursor: pointer;
      text-align: center;
      transition: all 0.3s;
    }
    .result-option:hover {
      border-color: #409eff;
    }
    .result-option.selected {
      border-color: #409eff;
      background: #ecf5ff;
      color: #409eff;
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
    .form-textarea {
      padding: 8px 12px;
      border: 1px solid #dcdfe6;
      border-radius: 4px;
      font-size: 14px;
      outline: none;
      font-family: inherit;
      resize: vertical;
      min-height: 100px;
    }
    .form-textarea:focus {
      border-color: #409eff;
    }
    .modal-footer {
      padding: 16px 24px;
      border-top: 1px solid #ebeef5;
      display: flex;
      justify-content: flex-end;
      gap: 12px;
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
  `;

  override render() {
    const columns = [
      { key: 'inspectionNo', label: '巡检单号', width: '140px' },
      { key: 'barnNo', label: '猪舍号', width: '100px' },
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
      { key: 'currentHandlerName', label: '责任人', width: '100px' },
      {
        key: 'dueDate',
        label: '到期日期',
        width: '120px',
        render: (item: Inspection) =>
          dayjs(item.dueDate).format('YYYY-MM-DD'),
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
              .statusOptions="${['待复核', '已归档']}"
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
              .statusOptions="${['待复核', '已归档']}"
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

        ${this.showReviewModal ? this.renderReviewModal() : ''}
        ${this.showOverdueConfirm ? this.renderOverdueConfirm() : ''}

        <batch-result-modal
          .visible="${this.showResultModal}"
          .result="${this.batchResult}"
          title="批量操作结果"
          @close="${this.closeResultModal}"
        ></batch-result-modal>
      </div>
    `;
  }

  private renderReviewModal() {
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
            <button
              class="btn btn-primary"
              @click="${this.handleBatchReview}"
            >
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
    this.showReviewModal = true;
  }

  private closeReviewModal() {
    this.showReviewModal = false;
  }

  private openOverdueConfirm() {
    if (this.selectedIds.length === 0) {
      alert('请先选择要推进的巡检单');
      return;
    }
    this.showOverdueConfirm = true;
  }

  private closeOverdueConfirm() {
    this.showOverdueConfirm = false;
  }

  private async handleBatchReview() {
    try {
      const result = await inspectionApi.batchReview({
        ids: this.selectedIds.map(id => Number(id)),
        result: '通过',
        remark: this.reviewOpinion,
      });
      this.batchResult = result;
      this.showResultModal = true;
      this.closeReviewModal();
      this.store.refreshData();
    } catch (error) {
      console.error('批量复核失败:', error);
      alert('批量复核失败');
    }
  }

  private async handleBatchPushOverdue() {
    try {
      const result = await inspectionApi.batchPushOverdue({
        ids: this.selectedIds.map(id => Number(id)),
      });
      this.batchResult = result;
      this.showResultModal = true;
      this.closeOverdueConfirm();
      this.store.refreshData();
    } catch (error) {
      console.error('批量逾期推进失败:', error);
      alert('批量逾期推进失败');
    }
  }

  private closeResultModal() {
    this.showResultModal = false;
    this.batchResult = null;
    this.selectedIds = [];
    const listEl = this.shadowRoot?.querySelector('inspection-list');
    if (listEl) {
      (listEl as unknown as { clearSelectedIds: () => void }).clearSelectedIds();
    }
  }

  private calculateStatistics() {
    if (!this.listData) {
      return { normal: 0, warning: 0, danger: 0, total: 0 };
    }
    const list = this.listData.list.filter(
      (item) => item.status === '待复核'
    );
    return {
      normal: list.filter((item) => item.warningStatus === '正常').length,
      warning: list.filter((item) => item.warningStatus === '临期').length,
      danger: list.filter((item) => item.warningStatus === '逾期').length,
      total: list.length,
    };
  }
}
