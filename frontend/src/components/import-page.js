import { LitElement, html, css } from 'lit';
import { listBatchImports, listMaintenanceOrders } from '../utils/api.js';

export class ImportPage extends LitElement {
  static styles = css`
    .page-container {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .card {
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
      padding: 24px;
    }

    .card-title {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .card-title .icon {
      font-size: 20px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
    }

    th, td {
      padding: 12px 16px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
    }

    th {
      background: #fafafa;
      font-weight: 500;
      color: #333;
      font-size: 13px;
    }

    tr:hover {
      background: #f5f5f5;
    }

    .tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
    }

    .tag-completed {
      background: #f6ffed;
      color: #52c41a;
      border: 1px solid #b7eb8f;
    }

    .tag-processing {
      background: #e6f7ff;
      color: #1890ff;
      border: 1px solid #91d5ff;
    }

    .tag-failed {
      background: #fff2f0;
      color: #ff4d4f;
      border: 1px solid #ffccc7;
    }

    .stat-row {
      display: flex;
      gap: 16px;
      margin-bottom: 20px;
    }

    .stat-item {
      flex: 1;
      padding: 16px;
      background: #fafafa;
      border-radius: 8px;
      text-align: center;
    }

    .stat-num {
      font-size: 24px;
      font-weight: 600;
      color: #1890ff;
    }

    .stat-label {
      font-size: 12px;
      color: #999;
      margin-top: 4px;
    }

    .batch-detail-panel {
      margin-top: 20px;
      padding: 16px;
      background: #fafafa;
      border-radius: 8px;
    }

    .view-btn {
      padding: 4px 12px;
      font-size: 12px;
      background: #fff;
      color: #1890ff;
      border: 1px solid #91d5ff;
      border-radius: 4px;
      cursor: pointer;
    }

    .view-btn:hover {
      background: #e6f7ff;
    }

    .loading {
      text-align: center;
      padding: 40px;
      color: #999;
    }

    .source-label {
      font-size: 12px;
      color: #666;
    }

    .empty {
      text-align: center;
      padding: 40px;
      color: #999;
    }

    .diff-info {
      font-size: 12px;
      color: #666;
    }

    .diff-success { color: #52c41a; }
    .diff-failed { color: #ff4d4f; }
  `;

  static properties = {
    batchImports: { type: Array },
    selectedBatch: { type: Object },
    batchOrders: { type: Array },
    loading: { type: Boolean },
    totalBatches: { type: Number },
    totalItems: { type: Number },
  };

  constructor() {
    super();
    this.batchImports = [];
    this.selectedBatch = null;
    this.batchOrders = [];
    this.loading = true;
    this.totalBatches = 0;
    this.totalItems = 0;
  }

  firstUpdated() {
    this._loadBatches();
  }

  async _loadBatches() {
    this.loading = true;
    try {
      const result = await listBatchImports();
      this.batchImports = result.batch_imports || [];
      this.totalBatches = this.batchImports.length;
      this.totalItems = this.batchImports.reduce((sum, b) => sum + (b.total_count || 0), 0);
    } catch (err) {
      console.error('Failed to load batches:', err);
    } finally {
      this.loading = false;
    }
  }

  async _viewBatch(batch) {
    this.selectedBatch = batch;
    try {
      const result = await listMaintenanceOrders({
        batch_import_id: batch.id,
        page_size: 100,
      });
      this.batchOrders = result.orders || [];
    } catch (err) {
      console.error('Failed to load batch orders:', err);
      this.batchOrders = [];
    }
  }

  _closeDetail() {
    this.selectedBatch = null;
    this.batchOrders = [];
  }

  _getSourceLabel(source) {
    const labels = {
      offline_ledger: '离线台账',
      import: '系统导入',
      manual: '手动创建',
    };
    return labels[source] || source;
  }

  _formatDateTime(dateStr) {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('zh-CN');
  }

  render() {
    return html`
      <div class="page-container">
        <div class="card">
          <div class="card-title">
            <span class="icon">📦</span>
            导入批次记录
          </div>

          <div class="stat-row">
            <div class="stat-item">
              <div class="stat-num">${this.totalBatches}</div>
              <div class="stat-label">总批次数</div>
            </div>
            <div class="stat-item">
              <div class="stat-num">${this.totalItems}</div>
              <div class="stat-label">总导入条数</div>
            </div>
          </div>

          ${this.loading ? html`
            <div class="loading">加载中...</div>
          ` : this.batchImports.length === 0 ? html`
            <div class="empty">暂无导入记录</div>
          ` : html`
            <table>
              <thead>
                <tr>
                  <th>批次号</th>
                  <th>文件名</th>
                  <th>来源</th>
                  <th>总数</th>
                  <th>成功</th>
                  <th>失败</th>
                  <th>导入人</th>
                  <th>状态</th>
                  <th>导入时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                ${this.batchImports.map(batch => html`
                  <tr>
                    <td><span style="color: #1890ff; font-family: monospace;">${batch.batch_no}</span></td>
                    <td>${batch.file_name || '-'}</td>
                    <td><span class="source-label">${this._getSourceLabel(batch.source)}</span></td>
                    <td>${batch.total_count || 0}</td>
                    <td class="diff-success">${batch.success_count || 0}</td>
                    <td class="diff-failed">${batch.failed_count || 0}</td>
                    <td>${batch.importer?.name || '-'}</td>
                    <td>
                      <span class="tag ${batch.status === 'completed' ? 'tag-completed' : 'tag-processing'}">
                        ${batch.status === 'completed' ? '已完成' : batch.status === 'processing' ? '处理中' : batch.status}
                      </span>
                    </td>
                    <td>${this._formatDateTime(batch.created_at)}</td>
                    <td>
                      <button class="view-btn" @click=${() => this._viewBatch(batch)}>
                        查看详情
                      </button>
                    </td>
                  </tr>
                `)}
              </tbody>
            </table>
          `}
        </div>

        ${this.selectedBatch ? html`
          <div class="card">
            <div class="card-title" style="justify-content: space-between;">
              <span>
                <span class="icon">📋</span>
                批次 ${this.selectedBatch.batch_no} - 导入明细
              </span>
              <button class="view-btn" @click=${this._closeDetail}>关闭</button>
            </div>

            ${this.selectedBatch.remark ? html`
              <p style="font-size: 13px; color: #666; margin-bottom: 16px;">
                备注：${this.selectedBatch.remark}
              </p>
            ` : ''}

            ${this.batchOrders.length === 0 ? html`
              <div class="empty">该批次暂无维护单</div>
            ` : html`
              <table>
                <thead>
                  <tr>
                    <th>维护单号</th>
                    <th>标题</th>
                    <th>仪器</th>
                    <th>状态</th>
                    <th>当前阶段</th>
                    <th>来源单号</th>
                    <th>创建时间</th>
                  </tr>
                </thead>
                <tbody>
                  ${this.batchOrders.map(order => html`
                    <tr>
                      <td><span style="color: #1890ff;">${order.order_no}</span></td>
                      <td>${order.title}</td>
                      <td>${order.instrument?.name || '-'}</td>
                      <td>${this._getStatusLabel(order.status)}</td>
                      <td>${this._getPhaseLabel(order.current_phase)}</td>
                      <td style="font-family: monospace; font-size: 12px;">
                        ${order.source_ref_no || '-'}
                      </td>
                      <td>${this._formatDateTime(order.created_at)}</td>
                    </tr>
                  `)}
                </tbody>
              </table>
            `}
          </div>
        ` : ''}
      </div>
    `;
  }

  _getStatusLabel(status) {
    const labels = {
      pending_assignment: '待派发',
      in_progress: '处理中',
      under_review: '复核中',
      closed: '已关闭',
      returned: '已退回',
    };
    return labels[status] || status;
  }

  _getPhaseLabel(phase) {
    const labels = {
      instrument_maintenance: '仪器维护',
      calibration_verify: '校准确认',
      decommission_release: '停用解除',
    };
    return labels[phase] || phase;
  }
}

customElements.define('import-page', ImportPage);
