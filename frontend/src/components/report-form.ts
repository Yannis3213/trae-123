import { html, css, LitElement } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { reportsApi } from '../services/api';
import type { ProgressReport } from '../types';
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
  private loading = false;

  @state()
  private error = '';

  @state()
  private initialLoading = false;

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
  `;

  connectedCallback() {
    super.connectedCallback();
    if (this.mode === 'edit' && this.reportId) {
      this.loadReport();
    }
  }

  updated(changedProperties: Map<string, unknown>) {
    if (
      changedProperties.has('mode') ||
      changedProperties.has('reportId')
    ) {
      if (this.mode === 'edit' && this.reportId) {
        this.loadReport();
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

  private handleInput(e: Event, field: keyof typeof this.form) {
    const target = e.target as HTMLInputElement | HTMLTextAreaElement;
    this.form = { ...this.form, [field]: target.value };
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
        await reportsApi.create(data);
      } else {
        await reportsApi.update(this.reportId, data);
      }

      this.dispatchEvent(new CustomEvent('saved'));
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
          <button class="btn" @click=${this.handleCancel} ?disabled=${this.loading}>
            取消
          </button>
          <button
            class="btn btn-primary"
            @click=${this.handleSubmit}
            ?disabled=${this.loading}
          >
            ${this.loading ? '保存中...' : '保存'}
          </button>
        </div>
      </div>
    `;
  }
}
