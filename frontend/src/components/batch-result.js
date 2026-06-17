import { LitElement, html, css } from 'lit';
import { api, errorTypeMap, statusMap } from '../utils/api.js';

class BatchResult extends LitElement {
  static properties = {
    batchId: { type: String },
    batch: { type: Object },
    auditNotes: { type: Array },
    loading: { type: Boolean }
  };

  constructor() {
    super();
    this.batch = null;
    this.auditNotes = [];
    this.loading = false;
  }

  connectedCallback() {
    super.connectedCallback();
    this.loadData();
  }

  updated(changedProps) {
    if (changedProps.has('batchId') && this.batchId !== changedProps.get('batchId')) {
      this.loadData();
    }
  }

  async loadData() {
    if (!this.batchId) return;

    this.loading = true;
    try {
      this.batch = await api.getBatch(this.batchId);
      const notesRes = await api.getBatchAuditNotes(this.batchId);
      this.auditNotes = notesRes.data || [];
    } catch (err) {
      alert(err.message || '加载失败');
    } finally {
      this.loading = false;
    }
  }

  goBack() {
    this.dispatchEvent(new CustomEvent('back'));
  }

  viewDetail(formId) {
    if (formId) {
      this.dispatchEvent(new CustomEvent('view-detail', { detail: { id: formId } }));
    }
  }

  render() {
    if (this.loading) {
      return html`<div class="empty-state">加载中...</div>`;
    }

    if (!this.batch) {
      return html`
        <div class="page-header">
          <button class="btn btn-default" @click=${this.goBack}>← 返回列表</button>
          <h2>批量导入结果</h2>
        </div>
        <div class="empty-state">批次不存在</div>
      `;
    }

    return html`
      <div class="page-header">
        <button class="btn btn-default" @click=${this.goBack}>← 返回列表</button>
        <h2>批量导入结果 - ${this.batch.batch_no}</h2>
      </div>

      <div class="stat-cards">
        <div class="stat-card">
          <div class="label">总数</div>
          <div class="value">${this.batch.total_count}</div>
        </div>
        <div class="stat-card">
          <div class="label">成功</div>
          <div class="value" style="color: #52c41a;">${this.batch.success_count}</div>
        </div>
        <div class="stat-card">
          <div class="label">失败</div>
          <div class="value" style="color: #ff4d4f;">${this.batch.fail_count}</div>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom: 16px;">处理明细</h3>
        <table class="table">
          <thead>
            <tr>
              <th>行号</th>
              <th>状态</th>
              <th>单据号</th>
              <th>错误类型</th>
              <th>错误信息</th>
              <th>原始数据</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${this.batch.items.map(item => html`
              <tr>
                <td>${item.row_index}</td>
                <td>
                  <span class="tag ${item.status === 'success' ? 'tag-closed' : 'tag-diff'}">
                    ${item.status === 'success' ? '成功' : '失败'}
                  </span>
                </td>
                <td>${item.form_no || '-'}</td>
                <td>
                  ${item.error_type ? html`
                    <span class="tag tag-diff">${errorTypeMap[item.error_type] || item.error_type}</span>
                  ` : '-'}
                </td>
                <td style="color: #ff4d4f;">${item.error_message || '-'}</td>
                <td>
                  ${item.raw_data ? html`
                    <code style="font-size: 12px; background: #f5f5f5; padding: 2px 6px; border-radius: 3px;">
                      ${item.raw_data.borrower_name || item.raw_data.form_no || '...'}
                    </code>
                  ` : '-'}
                </td>
                <td>
                  ${item.status === 'success' && item.form_id ? html`
                    <button class="btn btn-default btn-sm" @click=${() => this.viewDetail(item.form_id)}>
                      查看单据
                    </button>
                  ` : '-'}
                </td>
              </tr>
            `)}
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3 style="margin-bottom: 16px;">错误类型说明</h3>
        <div class="error-legend">
          <div class="legend-item">
            <span class="tag tag-diff">缺证据</span>
            <span class="legend-desc">缺少必要的证明材料或字段</span>
          </div>
          <div class="legend-item">
            <span class="tag tag-diff">越权</span>
            <span class="legend-desc">当前角色无权处理该类型数据</span>
          </div>
          <div class="legend-item">
            <span class="tag tag-diff">旧版本</span>
            <span class="legend-desc">数据模板版本过旧，需使用最新模板</span>
          </div>
          <div class="legend-item">
            <span class="tag tag-diff">状态冲突</span>
            <span class="legend-desc">单据号已存在或状态冲突</span>
          </div>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom: 16px;">批次审计备注 (${this.auditNotes.length})</h3>
        ${this.auditNotes.length === 0 ? html`
          <div class="empty-state" style="padding: 32px;">暂无审计记录</div>
        ` : html`
          <div class="audit-list">
            ${this.auditNotes.map(note => html`
              <div class="audit-item">
                <div class="audit-header">
                  <span class="audit-operator">${note.operator_name || '-'}</span>
                  <span class="audit-time">${new Date(note.created_at).toLocaleString('zh-CN')}</span>
                </div>
                <div class="audit-content">${note.content}</div>
              </div>
            `)}
          </div>
        `}
      </div>
    `;
  }

  static styles = css`
    .page-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 20px;
    }

    .page-header h2 {
      margin: 0;
      font-size: 20px;
    }

    .btn-sm {
      padding: 4px 12px;
      font-size: 12px;
    }

    .error-legend {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px;
      background: #fafafa;
      border-radius: 4px;
    }

    .legend-desc {
      color: #666;
      font-size: 14px;
    }

    .audit-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .audit-item {
      padding: 12px 16px;
      background: #fafafa;
      border-left: 3px solid #1890ff;
      border-radius: 0 4px 4px 0;
    }

    .audit-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
    }

    .audit-operator {
      font-weight: 500;
      color: #1890ff;
      font-size: 13px;
    }

    .audit-time {
      color: #999;
      font-size: 12px;
    }

    .audit-content {
      color: #333;
      font-size: 14px;
      line-height: 1.6;
    }
  `;
}

customElements.define('batch-result', BatchResult);
