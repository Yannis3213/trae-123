import { html, css, LitElement } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { reportsApi } from '../services/api';
import type { ProgressReport, Attachment } from '../types';
import { formatFileSize, formatDateTime } from '../utils/format';
import { AuthStore } from '../store/auth';
import '../styles/global.css';

@customElement('report-form')
export class ReportForm extends LitElement {
  @property({ type: String })
  mode: 'create' | 'edit' = 'create';

  @property({ type: Number })
  reportId: number = 0;

  @state()
  private form = {
    project_name: '',
    report_period: '',
    construction_unit: '',
    supervision_unit: '',
    total_progress: '',
    quality_status: '',
    safety_status: '',
    investment_status: '',
    content: '',
    anomaly_reason: '',
  };

  @state()
  private attachments: Attachment[] = [];

  @state()
  private uploading = false;

  @state()
  private loading = false;

  @state()
  private error = '';

  @state()
  private initialLoading = false;

  private authStore = AuthStore.getInstance();

  static styles = css`
    .back-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: #1890ff;
      cursor: pointer;
      margin-bottom: 16px;
      font-size: 14px;
    }

    .back-btn:hover {
      text-decoration: underline;
    }

    .card {
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
      padding: 24px;
    }

    .form-title {
      font-size: 20px;
      font-weight: 600;
      margin-bottom: 24px;
      color: #1a1a1a;
    }

    .form-row {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px 24px;
      margin-bottom: 16px;
    }

    .form-item {
      margin-bottom: 16px;
    }

    .form-label {
      display: block;
      margin-bottom: 6px;
      font-size: 14px;
      font-weight: 500;
      color: #333;
    }

    .form-label .required {
      color: #ff4d4f;
      margin-right: 4px;
    }

    .form-input,
    .form-textarea,
    .form-select {
      width: 100%;
      padding: 8px 12px;
      font-size: 14px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      transition: border-color 0.2s;
      font-family: inherit;
      box-sizing: border-box;
    }

    .form-input:focus,
    .form-textarea:focus,
    .form-select:focus {
      outline: none;
      border-color: #1890ff;
      box-shadow: 0 0 0 2px rgba(24, 144, 255, 0.2);
    }

    .form-textarea {
      min-height: 120px;
      resize: vertical;
    }

    .form-section {
      margin-bottom: 24px;
      padding-bottom: 16px;
      border-bottom: 1px solid #f0f0f0;
    }

    .form-section-title {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 16px;
      color: #333;
    }

    .form-footer {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      padding-top: 16px;
      border-top: 1px solid #f0f0f0;
    }

    .btn {
      padding: 10px 24px;
      font-size: 14px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      cursor: pointer;
      background: #fff;
    }

    .btn-primary {
      background: #1890ff;
      color: #fff;
      border-color: #1890ff;
    }

    .btn-primary:hover {
      background: #40a9ff;
    }

    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .error {
      background: #fff2f0;
      border: 1px solid #ffccc7;
      color: #cf1322;
      padding: 12px 16px;
      border-radius: 4px;
      margin-bottom: 16px;
    }

    .loading {
      text-align: center;
      padding: 48px;
      color: #999;
    }

    .upload-area {
      border: 2px dashed #d9d9d9;
      border-radius: 8px;
      padding: 24px;
      text-align: center;
      cursor: pointer;
      transition: all 0.2s;
      margin-bottom: 16px;
    }

    .upload-area:hover {
      border-color: #1890ff;
      background: #e6f7ff;
    }

    .upload-area.dragover {
      border-color: #1890ff;
      background: #e6f7ff;
    }

    .upload-icon {
      font-size: 32px;
      color: #8c8c8c;
      margin-bottom: 8px;
    }

    .upload-hint {
      color: #8c8c8c;
      font-size: 14px;
    }

    .attachment-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .attachment-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px;
      background: #fafafa;
      border: 1px solid #f0f0f0;
      border-radius: 6px;
    }

    .attachment-icon {
      width: 40px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #e6f7ff;
      border-radius: 6px;
      font-size: 18px;
      color: #1890ff;
    }

    .attachment-info {
      flex: 1;
      min-width: 0;
    }

    .attachment-name {
      font-size: 14px;
      color: #262626;
      margin-bottom: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .attachment-meta {
      font-size: 12px;
      color: #8c8c8c;
    }

    .attachment-stage {
      display: inline-block;
      padding: 2px 8px;
      background: #f0f5ff;
      color: #1890ff;
      border-radius: 4px;
      font-size: 12px;
      margin-right: 8px;
    }

    .attachment-delete {
      color: #ff4d4f;
      cursor: pointer;
      padding: 4px 8px;
      font-size: 14px;
    }

    .attachment-delete:hover {
      background: #fff1f0;
      border-radius: 4px;
    }

    .hidden-input {
      display: none;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    if (this.mode === 'edit' && this.reportId) {
      this.loadReport();
      this.loadAttachments();
    }
  }

  updated(changedProperties: Map<string, unknown>) {
    if (
      changedProperties.has('mode') ||
      changedProperties.has('reportId')
    ) {
      if (this.mode === 'edit' && this.reportId) {
        this.loadReport();
        this.loadAttachments();
      } else {
        this.resetForm();
      }
    }
  }

  private resetForm() {
    this.form = {
      project_name: '',
      report_period: '',
      construction_unit: '',
      supervision_unit: '',
      total_progress: '',
      quality_status: '',
      safety_status: '',
      investment_status: '',
      content: '',
      anomaly_reason: '',
    };
    this.attachments = [];
  }

  private async loadReport() {
    this.initialLoading = true;
    this.error = '';
    try {
      const report = await reportsApi.get(this.reportId);
      this.form = {
        project_name: report.project_name,
        report_period: report.report_period,
        construction_unit: report.construction_unit || '',
        supervision_unit: report.supervision_unit || '',
        total_progress: report.total_progress || '',
        quality_status: report.quality_status || '',
        safety_status: report.safety_status || '',
        investment_status: report.investment_status || '',
        content: report.content || '',
        anomaly_reason: report.anomaly_reason || '',
      };
    } catch (err) {
      this.error = err instanceof Error ? err.message : '加载失败';
    } finally {
      this.initialLoading = false;
    }
  }

  private async loadAttachments() {
    try {
      const attachments = await reportsApi.getAttachments(this.reportId);
      this.attachments = attachments;
    } catch (err) {
      console.error('Failed to load attachments:', err);
    }
  }

  private handleInput(e: Event, field: keyof typeof this.form) {
    const target = e.target as HTMLInputElement | HTMLTextAreaElement;
    this.form = { ...this.form, [field]: target.value };
  }

  private async handleFileSelect(e: Event) {
    const target = e.target as HTMLInputElement;
    const files = target.files;
    if (files && files.length > 0) {
      await this.uploadFiles(Array.from(files));
    }
    target.value = '';
  }

  private handleDrop(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      this.uploadFiles(Array.from(files));
    }
  }

  private handleDragOver(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
  }

  private async uploadFiles(files: File[]) {
    if (this.mode === 'create') {
      alert('请先保存报告后再上传附件');
      return;
    }

    this.uploading = true;
    const businessLine = this.authStore.getBusinessLine();
    const stage = businessLine === 'all' ? 'registration' : businessLine;

    try {
      for (const file of files) {
        const attachment = await reportsApi.uploadAttachment(this.reportId, file, stage);
        this.attachments = [...this.attachments, attachment];
      }
    } catch (err) {
      this.error = err instanceof Error ? err.message : '上传失败';
    } finally {
      this.uploading = false;
    }
  }

  private async deleteAttachment(id: number) {
    if (!confirm('确定要删除该附件吗？')) return;

    try {
      await reportsApi.deleteAttachment(id);
      this.attachments = this.attachments.filter(a => a.id !== id);
    } catch (err) {
      this.error = err instanceof Error ? err.message : '删除失败';
    }
  }

  private getFileIcon(fileType: string | null): string {
    if (!fileType) return '📄';
    if (fileType.startsWith('image/')) return '🖼️';
    if (fileType.startsWith('video/')) return '🎬';
    if (fileType.includes('pdf')) return '📕';
    if (fileType.includes('word') || fileType.includes('document')) return '📘';
    if (fileType.includes('sheet') || fileType.includes('excel')) return '📗';
    return '📄';
  }

  private getStageText(stage: string | null): string {
    const map: Record<string, string> = {
      registration: '登记环节',
      verification: '核验环节',
      archiving: '归档环节',
    };
    return stage ? (map[stage] || stage) : '登记环节';
  }

  private validate(): boolean {
    if (!this.form.project_name.trim()) {
      alert('请输入项目名称');
      return false;
    }
    if (!this.form.report_period.trim()) {
      alert('请输入报告期');
      return false;
    }
    return true;
  }

  private async handleSubmit() {
    if (!this.validate()) return;

    this.loading = true;
    this.error = '';

    try {
      const data: Partial<ProgressReport> = { ...this.form };

      if (this.mode === 'create') {
        const result = await reportsApi.create(data);
        this.reportId = result.id;
        this.mode = 'edit';
        this.dispatchEvent(new CustomEvent('saved', { detail: { id: result.id } }));
      } else {
        await reportsApi.update(this.reportId, data);
        this.dispatchEvent(new CustomEvent('saved', { detail: { id: this.reportId } }));
      }
    } catch (err) {
      this.error = err instanceof Error ? err.message : '保存失败';
    } finally {
      this.loading = false;
    }
  }

  private handleCancel() {
    this.dispatchEvent(new CustomEvent('cancel'));
  }

  render() {
    if (this.initialLoading) {
      return html`<div class="loading">加载中...</div>`;
    }

    return html`
      <div class="back-btn" @click=${this.handleCancel}>← 返回</div>

      ${this.error ? html`<div class="error">${this.error}</div>` : ''}

      <div class="card">
        <h2 class="form-title">
          ${this.mode === 'create' ? '新建进度报告' : '编辑进度报告'}
        </h2>

        <div class="form-section">
          <h3 class="form-section-title">基本信息</h3>
          <div class="form-row">
            <div class="form-item">
              <label class="form-label">
                <span class="required">*</span>项目名称
              </label>
              <input
                type="text"
                class="form-input"
                .value=${this.form.project_name}
                @input=${(e: Event) => this.handleInput(e, 'project_name')}
                placeholder="请输入项目名称"
              />
            </div>
            <div class="form-item">
              <label class="form-label">
                <span class="required">*</span>报告期
              </label>
              <input
                type="text"
                class="form-input"
                .value=${this.form.report_period}
                @input=${(e: Event) => this.handleInput(e, 'report_period')}
                placeholder="如：2024年12月"
              />
            </div>
            <div class="form-item">
              <label class="form-label">建设单位</label>
              <input
                type="text"
                class="form-input"
                .value=${this.form.construction_unit}
                @input=${(e: Event) => this.handleInput(e, 'construction_unit')}
                placeholder="请输入建设单位"
              />
            </div>
            <div class="form-item">
              <label class="form-label">监理单位</label>
              <input
                type="text"
                class="form-input"
                .value=${this.form.supervision_unit}
                @input=${(e: Event) => this.handleInput(e, 'supervision_unit')}
                placeholder="请输入监理单位"
              />
            </div>
          </div>
        </div>

        <div class="form-section">
          <h3 class="form-section-title">进度与质量</h3>
          <div class="form-row">
            <div class="form-item">
              <label class="form-label">总进度</label>
              <input
                type="text"
                class="form-input"
                .value=${this.form.total_progress}
                @input=${(e: Event) => this.handleInput(e, 'total_progress')}
                placeholder="请输入总进度描述"
              />
            </div>
            <div class="form-item">
              <label class="form-label">质量状况</label>
              <input
                type="text"
                class="form-input"
                .value=${this.form.quality_status}
                @input=${(e: Event) => this.handleInput(e, 'quality_status')}
                placeholder="请输入质量状况"
              />
            </div>
            <div class="form-item">
              <label class="form-label">安全状况</label>
              <input
                type="text"
                class="form-input"
                .value=${this.form.safety_status}
                @input=${(e: Event) => this.handleInput(e, 'safety_status')}
                placeholder="请输入安全状况"
              />
            </div>
            <div class="form-item">
              <label class="form-label">投资状况</label>
              <input
                type="text"
                class="form-input"
                .value=${this.form.investment_status}
                @input=${(e: Event) => this.handleInput(e, 'investment_status')}
                placeholder="请输入投资状况"
              />
            </div>
          </div>
        </div>

        <div class="form-section">
          <h3 class="form-section-title">详细内容</h3>
          <div class="form-item">
            <label class="form-label">报告内容</label>
            <textarea
              class="form-textarea"
              .value=${this.form.content}
              @input=${(e: Event) => this.handleInput(e, 'content')}
              placeholder="请详细描述本月进度报告内容..."
            ></textarea>
          </div>
        </div>

        <div class="form-section">
          <h3 class="form-section-title">证据材料</h3>
          <div
            class="upload-area"
            @click=${() => this.shadowRoot?.querySelector('#fileInput')?.dispatchEvent(new MouseEvent('click'))}
            @drop=${this.handleDrop}
            @dragover=${this.handleDragOver}
          >
            <div class="upload-icon">📎</div>
            <div class="upload-hint">
              ${this.uploading ? '上传中...' : '点击或拖拽文件到此处上传' + (this.mode === 'create' ? '（保存后可上传附件）' : '')}
            </div>
          </div>
          <input
            type="file"
            id="fileInput"
            class="hidden-input"
            multiple
            @change=${this.handleFileSelect}
            ?disabled=${this.mode === 'create'}
          />

          ${this.attachments.length > 0 ? html`
            <div class="attachment-list">
              ${this.attachments.map(att => html`
                <div class="attachment-item">
                  <div class="attachment-icon">${this.getFileIcon(att.file_type)}</div>
                  <div class="attachment-info">
                    <div class="attachment-name">${att.file_name}</div>
                    <div class="attachment-meta">
                      <span class="attachment-stage">${this.getStageText(att.stage)}</span>
                      ${formatFileSize(att.file_size || 0)} · ${formatDateTime(att.created_at)}
                    </div>
                  </div>
                  ${att.uploaded_by === this.authStore.getUser()?.id || this.authStore.getRole() === 'review_chief' ? html`
                    <div class="attachment-delete" @click=${() => this.deleteAttachment(att.id)}>
                      删除
                    </div>
                  ` : ''}
                </div>
              `)}
            </div>
          ` : ''}
        </div>

        <div class="form-section">
          <h3 class="form-section-title">异常信息</h3>
          <div class="form-item">
            <label class="form-label">异常原因</label>
            <textarea
              class="form-textarea"
              .value=${this.form.anomaly_reason}
              @input=${(e: Event) => this.handleInput(e, 'anomaly_reason')}
              placeholder="如有异常情况，请填写异常原因..."
            ></textarea>
          </div>
        </div>

        <div class="form-footer">
          <button class="btn" @click=${this.handleCancel} ?disabled=${this.loading || this.uploading}>
            取消
          </button>
          <button
            class="btn btn-primary"
            @click=${this.handleSubmit}
            ?disabled=${this.loading || this.uploading}
          >
            ${this.loading ? '保存中...' : (this.mode === 'create' ? '保存并继续' : '保存')}
          </button>
        </div>
      </div>
    `;
  }
}
