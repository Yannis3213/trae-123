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

@customElement('verification-page')
export class VerificationPage extends LitElement {
  @consume({ context: storeContext, subscribe: true })
  @property({ attribute: false })
  store!: Store;

  @state()
  private selectedIds: string[] = [];

  @state()
  private showVerifyModal = false;

  @state()
  private verifyOpinion = '';

  @state()
  private verifyResult: InspectionResult = 'normal';

  @state()
  private showSingleVerifyModal = false;

  @state()
  private currentVerifyItem: Inspection | null = null;

  @state()
  private singleVerifyOpinion = '';

  @state()
  private singleVerifyResult: InspectionResult = 'normal';

  @state()
  private singleAbnormalReason = '';

  @state()
  private singleAbnormalDetail = '';

  @state()
  private showResultModal = false;

  @state()
  private batchResult: BatchResult | null = null;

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
          status: ['待核验', '核验中', '待复核'],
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
    .btn-primary:disabled {
      opacity: 0.6;
      cursor: not-allowed;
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
    .btn-small {
      padding: 4px 12px;
      font-size: 12px;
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
      min-height: 80px;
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
          <h1 class="page-title">过程核验</h1>
        </div>

        <div class="stats-bar">
          <div class="stat-item">
            <span class="stat-label">正常</span>
            <span class="stat-value normal">${statistics.normal}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">临期(3天内)</span>
            <span class="stat-value warning">${statistics.warning}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">逾期</span>
            <span class="stat-value danger">${statistics.danger}</span>
          </div>
          <div class="stat-item">
            <span class="stat-label">待处理总数</span>
            <span class="stat-value">${statistics.total}</span>
          </div>
        </div>

        ${this.loadTask.render({
          pending: () => html`
            <inspection-list
              .columns="${columns}"
              .statusOptions="${['待核验', '核验中', '待复核']}"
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
                  @click="${this.openVerifyModal}"
                  .disabled="${this.selectedIds.length === 0}"
                >
                  批量核验
                </button>
              </div>
            </inspection-list>
          `,
          complete: () => html`
            <inspection-list
              .columns="${columns}"
              .statusOptions="${['待核验', '核验中', '待复核']}"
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
                  @click="${this.openVerifyModal}"
                  .disabled="${this.selectedIds.length === 0}"
                >
                  批量核验 (${this.selectedIds.length})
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

        ${this.showVerifyModal ? this.renderBatchVerifyModal() : ''}
        ${this.showSingleVerifyModal ? this.renderSingleVerifyModal() : ''}

        <batch-result-modal
          .visible="${this.showResultModal}"
          .result="${this.batchResult}"
          title="批量核验结果"
          @close="${this.closeResultModal}"
        ></batch-result-modal>
      </div>
    `;
  }

  private renderActions(item: Inspection) {
    const canVerify = item.status === '待核验' || item.status === '核验中';

    return html`
      <div class="action-btns">
        ${canVerify
          ? html`
              <button
                class="btn btn-success btn-small"
                @click="${() => this.openSingleVerifyModal(item)}"
              >
                核验
              </button>
            `
          : ''}
      </div>
    `;
  }

  private renderBatchVerifyModal() {
    return html`
      <div class="modal-overlay" @click="${this.closeVerifyModal}">
        <div class="modal-content" @click="${(e: Event) => e.stopPropagation()}">
          <div class="modal-header">
            <h3 class="modal-title">批量核验</h3>
            <button class="close-btn" @click="${this.closeVerifyModal}">
              ×
            </button>
          </div>
          <div class="modal-body">
            <div style="margin-bottom: 16px; color: #606266; font-size: 14px;">
              已选择 <strong>${this.selectedIds.length}</strong> 项进行核验
            </div>
            <div class="form-item">
              <label class="form-label">
                <span class="required">*</span>处理结果
              </label>
              <div class="result-options">
                ${(['normal', 'lack_feed', 'overdue', 'returned'] as InspectionResult[]).map(
                  (result) => html`
                    <div
                      class="result-option ${result} ${this.verifyResult === result ? 'selected' : ''}"
                      @click="${() => {
                        this.verifyResult = result;
                      }}"
                    >
                      ${RESULT_LABELS[result]}
                    </div>
                  `
                )}
              </div>
            </div>
            <div class="form-item">
              <label class="form-label">核验意见</label>
              <textarea
                class="form-textarea"
                placeholder="请输入核验意见"
                .value="${this.verifyOpinion}"
                @input="${(e: Event) => {
                  const target = e.target as HTMLTextAreaElement;
                  this.verifyOpinion = target.value;
                }}"
              ></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" @click="${this.closeVerifyModal}">
              取消
            </button>
            <button class="btn btn-primary" @click="${this.handleBatchVerify}">
              确认提交
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderSingleVerifyModal() {
    if (!this.currentVerifyItem) return '';
    const item = this.currentVerifyItem;

    return html`
      <div class="modal-overlay" @click="${this.closeSingleVerifyModal}">
        <div class="modal-content" @click="${(e: Event) => e.stopPropagation()}">
          <div class="modal-header">
            <h3 class="modal-title">核验巡检单</h3>
            <button class="close-btn" @click="${this.closeSingleVerifyModal}">
              ×
            </button>
          </div>
          <div class="modal-body">
            <div class="item-info">
              <div><strong>巡检单号：</strong>${item.inspectionNo}</div>
              <div><strong>畜舍编号：</strong>${item.barnNo}</div>
              <div><strong>巡检人：</strong>${item.inspectorName}</div>
              <div><strong>当前状态：</strong>${item.status}</div>
            </div>
            <div class="form-item">
              <label class="form-label">
                <span class="required">*</span>处理结果
              </label>
              <div class="result-options">
                ${(['normal', 'lack_feed', 'overdue', 'returned'] as InspectionResult[]).map(
                  (result) => html`
                    <div
                      class="result-option ${result} ${this.singleVerifyResult === result ? 'selected' : ''}"
                      @click="${() => {
                        this.singleVerifyResult = result;
                      }}"
                    >
                      ${RESULT_LABELS[result]}
                    </div>
                  `
                )}
              </div>
            </div>
            ${this.singleVerifyResult !== 'normal'
              ? html`
                  <div class="form-item">
                    <label class="form-label">异常原因</label>
                    <input
                      type="text"
                      class="form-input"
                      placeholder="请输入异常原因"
                      .value="${this.singleAbnormalReason}"
                      style="min-height: auto; height: 36px; resize: none;"
                      @input="${(e: Event) => {
                        const target = e.target as HTMLInputElement;
                        this.singleAbnormalReason = target.value;
                      }}"
                    />
                  </div>
                  <div class="form-item">
                    <label class="form-label">异常详情</label>
                    <textarea
                      class="form-textarea"
                      placeholder="请输入异常详情说明"
                      .value="${this.singleAbnormalDetail}"
                      @input="${(e: Event) => {
                        const target = e.target as HTMLTextAreaElement;
                        this.singleAbnormalDetail = target.value;
                      }}"
                    ></textarea>
                  </div>
                `
              : ''}
            <div class="form-item">
              <label class="form-label">核验意见</label>
              <textarea
                class="form-textarea"
                placeholder="请输入核验意见"
                .value="${this.singleVerifyOpinion}"
                @input="${(e: Event) => {
                  const target = e.target as HTMLTextAreaElement;
                  this.singleVerifyOpinion = target.value;
                }}"
              ></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" @click="${this.closeSingleVerifyModal}">
              取消
            </button>
            <button class="btn btn-primary" @click="${this.handleSingleVerify}">
              确认提交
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

  private openVerifyModal() {
    if (this.selectedIds.length === 0) {
      alert('请先选择要核验的巡检单');
      return;
    }
    this.verifyOpinion = '';
    this.verifyResult = 'normal';
    this.showVerifyModal = true;
  }

  private closeVerifyModal() {
    this.showVerifyModal = false;
  }

  private openSingleVerifyModal(item: Inspection) {
    this.currentVerifyItem = item;
    this.singleVerifyOpinion = '';
    this.singleVerifyResult = 'normal';
    this.singleAbnormalReason = '';
    this.singleAbnormalDetail = '';
    this.showSingleVerifyModal = true;
  }

  private closeSingleVerifyModal() {
    this.showSingleVerifyModal = false;
    this.currentVerifyItem = null;
  }

  private async handleBatchVerify() {
    try {
      const result = await inspectionApi.batchVerify({
        ids: this.selectedIds.map((id) => Number(id)),
        result: this.verifyResult,
        remark: this.verifyOpinion,
      });
      this.batchResult = result;
      this.showResultModal = true;
      this.closeVerifyModal();
      this.store.refreshData();
    } catch (error) {
      console.error('批量核验失败:', error);
      alert('批量核验失败：' + (error as Error).message);
    }
  }

  private async handleSingleVerify() {
    if (!this.currentVerifyItem) return;

    try {
      await inspectionApi.verifyInspection(this.currentVerifyItem.id, {
        result: this.singleVerifyResult,
        remark: this.singleVerifyOpinion,
        abnormalReason: this.singleAbnormalReason || undefined,
        abnormalDetail: this.singleAbnormalDetail || undefined,
        version: this.currentVerifyItem.version,
      });
      this.closeSingleVerifyModal();
      this.store.refreshData();
      alert('核验成功');
    } catch (error) {
      console.error('核验失败:', error);
      alert('核验失败：' + (error as Error).message);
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
    const list = this.listData.list;
    return {
      normal: list.filter((item: Inspection) => item.warningStatus === '正常').length,
      warning: list.filter((item: Inspection) => item.warningStatus === '临期').length,
      danger: list.filter((item: Inspection) => item.warningStatus === '逾期').length,
      total: list.length,
    };
  }
}
