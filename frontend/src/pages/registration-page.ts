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
  CreateInspectionForm,
  UpdateInspectionForm,
} from '../types/inspection';
import '../components/inspection-list';
import '../components/status-badge';
import '../components/warning-badge';

@customElement('registration-page')
export class RegistrationPage extends LitElement {
  @consume({ context: storeContext, subscribe: true })
  @property({ attribute: false })
  store!: Store;

  @state()
  private showForm = false;

  @state()
  private editingId: number | null = null;

  @state()
  private editingVersion = 1;

  @state()
  private formData: Partial<CreateInspectionForm> = {
    inspectionNo: '',
    barnNo: '',
    inspectionDate: dayjs().format('YYYY-MM-DD'),
    dueDate: dayjs().add(7, 'day').format('YYYY-MM-DD'),
    content: '',
    feedCheck: '',
    waterCheck: '',
    healthCheck: '',
    environmentCheck: '',
  };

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
          status: ['草稿', '待核验', '已退回'],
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
    .action-btns {
      display: flex;
      gap: 8px;
    }
    .form-overlay {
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
    .form-container {
      background: #fff;
      border-radius: 8px;
      width: 800px;
      max-height: 90vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .form-header {
      padding: 16px 24px;
      border-bottom: 1px solid #ebeef5;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .form-title {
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
    .form-body {
      padding: 24px;
      overflow-y: auto;
      flex: 1;
    }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 20px;
    }
    .form-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .form-item.full-width {
      grid-column: 1 / -1;
    }
    .form-label {
      font-size: 14px;
      color: #606266;
    }
    .form-label .required {
      color: #f56c6c;
      margin-right: 4px;
    }
    .form-input,
    .form-textarea {
      padding: 8px 12px;
      border: 1px solid #dcdfe6;
      border-radius: 4px;
      font-size: 14px;
      outline: none;
      font-family: inherit;
    }
    .form-input:focus,
    .form-textarea:focus {
      border-color: #409eff;
    }
    .form-textarea {
      resize: vertical;
      min-height: 80px;
    }
    .form-footer {
      padding: 16px 24px;
      border-top: 1px solid #ebeef5;
      display: flex;
      justify-content: flex-end;
      gap: 12px;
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
      { key: 'warningStatus', label: '预警', width: '80px' },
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
        key: 'dueDate',
        label: '截止日期',
        width: '120px',
        render: (item: Inspection) =>
          dayjs(item.dueDate).format('YYYY-MM-DD'),
      },
      {
        key: 'actions',
        label: '操作',
        width: '220px',
        render: (item: Inspection) => this.renderActions(item),
      },
    ];

    return html`
      <div class="page-container">
        <div class="page-header">
          <h1 class="page-title">养殖巡检单登记</h1>
          <button class="btn btn-primary" @click="${this.openForm}">
            + 新增巡检单
          </button>
        </div>

        ${this.loadTask.render({
          pending: () => html`
            <inspection-list
              .columns="${columns}"
              .statusOptions="${['草稿', '待核验', '已退回']}"
              .loading="${true}"
              @search="${this.handleSearch}"
              @view-detail="${this.handleViewDetail}"
            ></inspection-list>
          `,
          complete: () => html`
            <inspection-list
              .columns="${columns}"
              .statusOptions="${['草稿', '待核验', '已退回']}"
              .data="${this.listData}"
              .loading="${this.loading}"
              @search="${this.handleSearch}"
              @view-detail="${this.handleViewDetail}"
            ></inspection-list>
          `,
          error: (err: unknown) => html`
            <div style="padding: 40px; text-align: center; color: #f56c6c;">
              加载失败：${(err as Error).message}
            </div>
          `,
        })}

        ${this.showForm ? this.renderForm() : ''}
      </div>
    `;
  }

  private renderActions(item: Inspection) {
    const canEdit = item.status === '草稿' || item.status === '已退回';
    const canSubmit = item.status === '草稿' || item.status === '已退回';

    return html`
      <div class="action-btns">
        <button
          class="btn btn-default btn-small"
          @click="${() => this.handleViewDetailById(item.id)}"
        >
          详情
        </button>
        ${canEdit
          ? html`
              <button
                class="btn btn-primary btn-small"
                @click="${() => this.openEditForm(item)}"
              >
                编辑
              </button>
            `
          : ''}
        ${canSubmit
          ? html`
              <button
                class="btn btn-success btn-small"
                @click="${() => this.handleSubmit(item)}"
              >
                提交
              </button>
            `
          : ''}
      </div>
    `;
  }

  private renderForm() {
    return html`
      <div class="form-overlay" @click="${this.handleOverlayClick}">
        <div class="form-container" @click="${(e: Event) => e.stopPropagation()}">
          <div class="form-header">
            <h3 class="form-title">
              ${this.editingId ? '编辑巡检单' : '新增巡检单'}
            </h3>
            <button class="close-btn" @click="${this.closeForm}">×</button>
          </div>
          <div class="form-body">
            <div class="form-grid">
              <div class="form-item">
                <label class="form-label">
                  <span class="required">*</span>巡检单号
                </label>
                <input
                  type="text"
                  class="form-input"
                  placeholder="请输入巡检单号"
                  .value="${this.formData.inspectionNo || ''}"
                  @input="${(e: Event) => {
                    const target = e.target as HTMLInputElement;
                    this.formData = {
                      ...this.formData,
                      inspectionNo: target.value,
                    };
                  }}"
                />
              </div>
              <div class="form-item">
                <label class="form-label">
                  <span class="required">*</span>畜舍编号
                </label>
                <input
                  type="text"
                  class="form-input"
                  placeholder="请输入畜舍编号"
                  .value="${this.formData.barnNo || ''}"
                  @input="${(e: Event) => {
                    const target = e.target as HTMLInputElement;
                    this.formData = {
                      ...this.formData,
                      barnNo: target.value,
                    };
                  }}"
                />
              </div>
              <div class="form-item">
                <label class="form-label">
                  <span class="required">*</span>巡检日期
                </label>
                <input
                  type="date"
                  class="form-input"
                  .value="${this.formData.inspectionDate || ''}"
                  @input="${(e: Event) => {
                    const target = e.target as HTMLInputElement;
                    this.formData = {
                      ...this.formData,
                      inspectionDate: target.value,
                    };
                  }}"
                />
              </div>
              <div class="form-item">
                <label class="form-label">
                  <span class="required">*</span>截止日期
                </label>
                <input
                  type="date"
                  class="form-input"
                  .value="${this.formData.dueDate || ''}"
                  @input="${(e: Event) => {
                    const target = e.target as HTMLInputElement;
                    this.formData = {
                      ...this.formData,
                      dueDate: target.value,
                    };
                  }}"
                />
              </div>
              <div class="form-item full-width">
                <label class="form-label">巡检内容</label>
                <textarea
                  class="form-textarea"
                  placeholder="请输入巡检内容"
                  .value="${this.formData.content || ''}"
                  @input="${(e: Event) => {
                    const target = e.target as HTMLTextAreaElement;
                    this.formData = {
                      ...this.formData,
                      content: target.value,
                    };
                  }}"
                ></textarea>
              </div>
              <div class="form-item full-width">
                <label class="form-label">饲料检查</label>
                <textarea
                  class="form-textarea"
                  placeholder="请输入饲料检查情况"
                  .value="${this.formData.feedCheck || ''}"
                  @input="${(e: Event) => {
                    const target = e.target as HTMLTextAreaElement;
                    this.formData = {
                      ...this.formData,
                      feedCheck: target.value,
                    };
                  }}"
                ></textarea>
              </div>
              <div class="form-item full-width">
                <label class="form-label">饮水检查</label>
                <textarea
                  class="form-textarea"
                  placeholder="请输入饮水检查情况"
                  .value="${this.formData.waterCheck || ''}"
                  @input="${(e: Event) => {
                    const target = e.target as HTMLTextAreaElement;
                    this.formData = {
                      ...this.formData,
                      waterCheck: target.value,
                    };
                  }}"
                ></textarea>
              </div>
              <div class="form-item full-width">
                <label class="form-label">健康检查</label>
                <textarea
                  class="form-textarea"
                  placeholder="请输入健康检查情况"
                  .value="${this.formData.healthCheck || ''}"
                  @input="${(e: Event) => {
                    const target = e.target as HTMLTextAreaElement;
                    this.formData = {
                      ...this.formData,
                      healthCheck: target.value,
                    };
                  }}"
                ></textarea>
              </div>
              <div class="form-item full-width">
                <label class="form-label">环境检查</label>
                <textarea
                  class="form-textarea"
                  placeholder="请输入环境检查情况"
                  .value="${this.formData.environmentCheck || ''}"
                  @input="${(e: Event) => {
                    const target = e.target as HTMLTextAreaElement;
                    this.formData = {
                      ...this.formData,
                      environmentCheck: target.value,
                    };
                  }}"
                ></textarea>
              </div>
            </div>
          </div>
          <div class="form-footer">
            <button class="btn btn-default" @click="${this.closeForm}">
              取消
            </button>
            <button class="btn btn-default" @click="${this.saveDraft}">
              保存草稿
            </button>
            <button
              class="btn btn-success"
              @click="${this.submitVerification}"
              .disabled="${!this.validateForm()}"
            >
              提交核验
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

  private handleViewDetail(e: CustomEvent) {
    const { id } = e.detail;
    this.store.navigate(`#/detail/${id}`);
  }

  private handleViewDetailById(id: number) {
    this.store.navigate(`#/detail/${id}`);
  }

  private openForm() {
    this.editingId = null;
    this.editingVersion = 1;
    this.formData = {
      inspectionNo: `XJ${dayjs().format('YYYYMMDDHHmmss')}`,
      barnNo: '',
      inspectionDate: dayjs().format('YYYY-MM-DD'),
      dueDate: dayjs().add(7, 'day').format('YYYY-MM-DD'),
      content: '',
      feedCheck: '',
      waterCheck: '',
      healthCheck: '',
      environmentCheck: '',
    };
    this.showForm = true;
  }

  private openEditForm(item: Inspection) {
    this.editingId = item.id;
    this.editingVersion = item.version;
    this.formData = {
      inspectionNo: item.inspectionNo,
      barnNo: item.barnNo,
      inspectionDate: item.inspectionDate,
      dueDate: item.dueDate,
      content: item.content,
      feedCheck: item.feedCheck,
      waterCheck: item.waterCheck,
      healthCheck: item.healthCheck,
      environmentCheck: item.environmentCheck,
    };
    this.showForm = true;
  }

  private closeForm() {
    this.showForm = false;
    this.editingId = null;
    this.editingVersion = 1;
  }

  private handleOverlayClick() {
    this.closeForm();
  }

  private validateForm(): boolean {
    return !!(
      this.formData.inspectionNo &&
      this.formData.barnNo &&
      this.formData.inspectionDate &&
      this.formData.dueDate
    );
  }

  private async saveDraft() {
    try {
      const data = this.formData as CreateInspectionForm;
      if (this.editingId) {
        const updateData: UpdateInspectionForm = {
          ...data,
          version: this.editingVersion,
        };
        await inspectionApi.updateInspection(this.editingId, updateData);
      } else {
        await inspectionApi.createInspection(data);
      }
      this.closeForm();
      this.store.refreshData();
      alert('保存成功');
    } catch (error) {
      console.error('保存草稿失败:', error);
      alert('保存失败：' + (error as Error).message);
    }
  }

  private async submitVerification() {
    if (!this.validateForm()) {
      alert('请填写必填项');
      return;
    }

    try {
      const data = this.formData as CreateInspectionForm;
      let id: number;
      let version = this.editingVersion;

      if (this.editingId) {
        const updateData: UpdateInspectionForm = {
          ...data,
          version: this.editingVersion,
        };
        const updated = await inspectionApi.updateInspection(this.editingId, updateData);
        id = updated.id;
        version = updated.version;
      } else {
        const result = await inspectionApi.createInspection(data);
        id = result.id;
        version = result.version;
      }

      await inspectionApi.submitInspection(id, version);
      this.closeForm();
      this.store.refreshData();
      alert('提交成功');
    } catch (error) {
      console.error('提交核验失败:', error);
      alert('提交失败：' + (error as Error).message);
    }
  }

  private async handleSubmit(item: Inspection) {
    if (!confirm(`确定提交巡检单 "${item.inspectionNo}" 进入核验流程？`)) {
      return;
    }

    try {
      await inspectionApi.submitInspection(item.id, item.version);
      this.store.refreshData();
      alert('提交成功');
    } catch (error) {
      console.error('提交失败:', error);
      alert('提交失败：' + (error as Error).message);
    }
  }
}
