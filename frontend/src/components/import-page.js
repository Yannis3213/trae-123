import { LitElement, html, css } from 'lit';
import { listBatchImports, listMaintenanceOrders, getBatchImportDetail } from '../utils/api.js';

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

    .detail-tabs {
      display: flex;
      gap: 4px;
      margin-bottom: 20px;
      border-bottom: 2px solid #f0f0f0;
      flex-wrap: wrap;
    }

    .detail-tab {
      padding: 10px 16px;
      cursor: pointer;
      font-size: 13px;
      color: #666;
      position: relative;
      transition: all 0.3s;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .detail-tab.active {
      color: #1890ff;
      font-weight: 500;
    }

    .detail-tab.active::after {
      content: '';
      position: absolute;
      bottom: -2px;
      left: 0;
      right: 0;
      height: 2px;
      background: #1890ff;
    }

    .detail-tab:hover {
      color: #1890ff;
    }

    .tab-count {
      background: #f0f0f0;
      color: #666;
      padding: 1px 8px;
      border-radius: 10px;
      font-size: 11px;
    }

    .detail-tab.active .tab-count {
      background: #e6f7ff;
      color: #1890ff;
    }

    .trace-info {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      padding: 16px;
      background: #f6ffed;
      border: 1px solid #b7eb8f;
      border-radius: 8px;
      margin-bottom: 20px;
    }

    .trace-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .trace-label {
      font-size: 12px;
      color: #8c8c8c;
    }

    .trace-value {
      font-size: 14px;
      font-weight: 500;
      color: #262626;
      font-family: monospace;
    }

    .breakdown-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 12px;
      margin-bottom: 20px;
    }

    .breakdown-card {
      padding: 16px;
      border-radius: 8px;
      text-align: center;
      border: 1px solid #e8e8e8;
    }

    .breakdown-card .num {
      font-size: 28px;
      font-weight: 600;
    }

    .breakdown-card .lbl {
      font-size: 12px;
      color: #999;
      margin-top: 4px;
    }

    .bd-new     { background: #f6ffed; border-color: #b7eb8f; }
    .bd-new .num { color: #52c41a; }
    .bd-overwrite     { background: #fff7e6; border-color: #ffd591; }
    .bd-overwrite .num { color: #fa8c16; }
    .bd-dup     { background: #fffbe6; border-color: #ffe58f; }
    .bd-dup .num { color: #faad14; }
    .bd-conflict     { background: #fff2f0; border-color: #ffccc7; }
    .bd-conflict .num { color: #ff4d4f; }
    .bd-overdue     { background: #f9f0ff; border-color: #d3adf7; }
    .bd-overdue .num { color: #722ed1; }
    .bd-total     { background: #e6f7ff; border-color: #91d5ff; }
    .bd-total .num { color: #1890ff; }

    .item-row {
      padding: 12px;
      border: 1px solid #e8e8e8;
      border-radius: 6px;
      margin-bottom: 10px;
      background: #fff;
    }

    .item-row.failed { border-left: 3px solid #ff4d4f; }
    .item-row.success { border-left: 3px solid #52c41a; }
    .item-row.duplicate { border-left: 3px solid #faad14; }
    .item-row.conflict { border-left: 3px solid #ff4d4f; }
    .item-row.overdue { border-left: 3px solid #722ed1; }
    .item-row.new { border-left: 3px solid #52c41a; }
    .item-row.overwrite { border-left: 3px solid #fa8c16; }

    .item-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
      gap: 10px;
      flex-wrap: wrap;
    }

    .item-title {
      font-weight: 500;
      font-size: 14px;
      color: #333;
    }

    .item-tags {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
    }

    .item-meta {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 8px;
      font-size: 12px;
      color: #666;
    }

    .item-meta .meta-label {
      color: #999;
      margin-right: 4px;
    }

    .item-diff {
      margin-top: 8px;
      padding: 8px 12px;
      background: #fffbe6;
      border: 1px solid #ffe58f;
      border-radius: 4px;
      font-size: 12px;
      color: #614700;
    }

    .item-error {
      margin-top: 8px;
      padding: 8px 12px;
      background: #fff2f0;
      border: 1px solid #ffccc7;
      border-radius: 4px;
      font-size: 12px;
      color: #820014;
    }

    .back-btn {
      padding: 6px 14px;
      font-size: 12px;
      background: #fff;
      color: #666;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      cursor: pointer;
    }

    .back-btn:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
  `;

  static properties = {
    batchImports: { type: Array },
    selectedBatch: { type: Object },
    batchOrders: { type: Array },
    loading: { type: Boolean },
    totalBatches: { type: Number },
    totalItems: { type: Number },
    detailTab: { type: String },
    batchDetail: { type: Object },
    detailLoading: { type: Boolean },
  };

  constructor() {
    super();
    this.batchImports = [];
    this.selectedBatch = null;
    this.batchOrders = [];
    this.loading = true;
    this.totalBatches = 0;
    this.totalItems = 0;
    this.detailTab = 'overview';
    this.batchDetail = null;
    this.detailLoading = false;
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
    this.detailTab = 'overview';
    this.detailLoading = true;
    this.batchDetail = null;
    try {
      const [detailResult, ordersResult] = await Promise.all([
        getBatchImportDetail(batch.id),
        listMaintenanceOrders({
          batch_import_id: batch.id,
          page_size: 100,
        }),
      ]);
      this.batchDetail = detailResult;
      this.batchOrders = ordersResult.orders || [];
    } catch (err) {
      console.error('Failed to load batch detail:', err);
      this.batchOrders = [];
    } finally {
      this.detailLoading = false;
    }
  }

  _closeDetail() {
    this.selectedBatch = null;
    this.batchOrders = [];
    this.batchDetail = null;
    this.detailTab = 'overview';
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
                  <th>新增</th>
                  <th>覆盖</th>
                  <th>重复</th>
                  <th>冲突</th>
                  <th>逾期</th>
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
                    <td style="font-weight: 600; color: #1890ff;">${batch.total_count || 0}</td>
                    <td class="diff-success">${batch.new_count || 0}</td>
                    <td style="color: #fa8c16;">${batch.overwrite_count || 0}</td>
                    <td style="color: #faad14;">${batch.duplicate_count || 0}</td>
                    <td class="diff-failed">${batch.conflict_count || 0}</td>
                    <td style="color: #722ed1;">${batch.overdue_count || 0}</td>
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
              <button class="back-btn" @click=${this._closeDetail}>关闭</button>
            </div>

            <div class="trace-info">
              <div class="trace-item">
                <span class="trace-label">批次号</span>
                <span class="trace-value">${this.selectedBatch.batch_no}</span>
              </div>
              <div class="trace-item">
                <span class="trace-label">来源</span>
                <span class="trace-value">${this._getSourceLabel(this.selectedBatch.source)}</span>
              </div>
              <div class="trace-item">
                <span class="trace-label">导入时间</span>
                <span class="trace-value">${this._formatDateTime(this.selectedBatch.created_at)}</span>
              </div>
              <div class="trace-item">
                <span class="trace-label">导入人</span>
                <span class="trace-value">${this.selectedBatch.imported_by || '-'}</span>
              </div>
            </div>

            ${this.selectedBatch.remark ? html`
              <p style="font-size: 13px; color: #666; margin-bottom: 16px;">
                <strong>备注：</strong>${this.selectedBatch.remark}
              </p>
            ` : ''}

            ${this.detailLoading ? html`
              <div class="loading">加载批次详情中...</div>
            ` : this.batchDetail ? html`
              ${this._renderBreakdown()}
              ${this._renderDetailTabs()}
              ${this._renderTabContent()}
            ` : html`
              <div class="empty">暂未获取到明细数据</div>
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

  _getSourceLabel(source) {
    const labels = {
      offline_ledger: '离线台账',
      manual: '手动创建',
      import: '批量导入',
    };
    return labels[source] || source || '-';
  }

  _renderBreakdown() {
    const bi = this.batchDetail?.batch_import || this.selectedBatch;
    return html`
      <div class="breakdown-grid">
        <div class="breakdown-card bd-total">
          <div class="num">${bi?.total_count || 0}</div>
          <div class="lbl">总条数</div>
        </div>
        <div class="breakdown-card bd-new">
          <div class="num">${bi?.new_count || 0}</div>
          <div class="lbl">新 增</div>
        </div>
        <div class="breakdown-card bd-overwrite">
          <div class="num">${bi?.overwrite_count || 0}</div>
          <div class="lbl">覆 盖</div>
        </div>
        <div class="breakdown-card bd-dup">
          <div class="num">${bi?.duplicate_count || 0}</div>
          <div class="lbl">重 复</div>
        </div>
        <div class="breakdown-card bd-conflict">
          <div class="num">${bi?.conflict_count || 0}</div>
          <div class="lbl">冲 突</div>
        </div>
        <div class="breakdown-card bd-overdue">
          <div class="num">${bi?.overdue_count || 0}</div>
          <div class="lbl">逾 期</div>
        </div>
      </div>
    `;
  }

  _renderDetailTabs() {
    const breakdown = this.batchDetail?.breakdown || {};
    const tabs = [
      { key: 'overview',    label: '总览',          count: this.batchDetail?.items?.length || 0 },
      { key: 'new',         label: '新增条目',      count: breakdown.new_items?.length || 0 },
      { key: 'overwrite',   label: '覆盖条目',      count: breakdown.overwrite_items?.length || 0 },
      { key: 'duplicate',   label: '重复条目',      count: breakdown.duplicate_items?.length || 0 },
      { key: 'conflict',    label: '冲突条目',      count: breakdown.conflict_items?.length || 0 },
      { key: 'overdue',     label: '逾期条目',      count: breakdown.overdue_items?.length || 0 },
      { key: 'failed',      label: '失败/异常',     count: breakdown.failed_items?.length || 0 },
      { key: 'orders',      label: '关联维护单',    count: this.batchOrders?.length || 0 },
    ];
    return html`
      <div class="detail-tabs">
        ${tabs.map(tab => html`
          <div class="detail-tab ${this.detailTab === tab.key ? 'active' : ''}"
               @click=${() => { this.detailTab = tab.key; this.requestUpdate(); }}>
            ${tab.label}
            <span class="tab-count">${tab.count}</span>
          </div>
        `)}
      </div>
    `;
  }

  _renderTabContent() {
    const breakdown = this.batchDetail?.breakdown || {};
    switch (this.detailTab) {
      case 'overview':
        return this._renderItemList(this.batchDetail?.items || []);
      case 'new':
        return this._renderItemList(breakdown.new_items || [], 'new');
      case 'overwrite':
        return this._renderItemList(breakdown.overwrite_items || [], 'overwrite');
      case 'duplicate':
        return this._renderItemList(breakdown.duplicate_items || [], 'duplicate');
      case 'conflict':
        return this._renderItemList(breakdown.conflict_items || [], 'conflict');
      case 'overdue':
        return this._renderItemList(breakdown.overdue_items || [], 'overdue');
      case 'failed':
        return this._renderItemList(breakdown.failed_items || [], 'failed');
      case 'orders':
        return this._renderOrderList();
      default:
        return html`<div class="empty">请选择标签</div>`;
    }
  }

  _renderItemList(items, highlightType) {
    if (!items || items.length === 0) {
      return html`<div class="empty">该分类下暂无条目</div>`;
    }
    return html`
      <div>
        ${items.map(item => html`
          <div class="item-row ${highlightType || (item.is_success ? 'success' : 'failed')} ${item.is_duplicate ? 'duplicate' : ''} ${item.is_conflict ? 'conflict' : ''} ${item.is_overdue ? 'overdue' : ''} ${item.is_new ? 'new' : ''} ${item.is_overwrite ? 'overwrite' : ''}">
            <div class="item-header">
              <div class="item-title">
                第 ${item.row_index} 行 · ${item.order_no ? html`<code style="color:#1890ff;">${item.order_no}</code>` : html`<span style="color:#999;">(自动生成单号)</span>`}
                · ${item.title || '-'}
              </div>
              <div class="item-tags">
                ${item.is_success ? html`<span class="tag tag-completed">成功</span>` : html`<span class="tag tag-failed">失败</span>`}
                ${item.is_new ? html`<span class="tag" style="background:#f6ffed;color:#52c41a;border:1px solid #b7eb8f;">新增</span>` : ''}
                ${item.is_overwrite ? html`<span class="tag" style="background:#fff7e6;color:#fa8c16;border:1px solid #ffd591;">覆盖</span>` : ''}
                ${item.is_duplicate ? html`<span class="tag" style="background:#fffbe6;color:#faad14;border:1px solid #ffe58f;">重复</span>` : ''}
                ${item.is_conflict ? html`<span class="tag tag-failed">冲突</span>` : ''}
                ${item.is_overdue ? html`<span class="tag" style="background:#f9f0ff;color:#722ed1;border:1px solid #d3adf7;">逾期</span>` : ''}
              </div>
            </div>
            <div class="item-meta">
              <div><span class="meta-label">仪器编号:</span>${item.instrument_no || '-'}</div>
              <div><span class="meta-label">优先级:</span>${item.priority || '-'}</div>
              <div><span class="meta-label">来源单号:</span>${item.source_ref_no || '-'}</div>
              <div><span class="meta-label">到期日期:</span>${item.due_date ? this._formatDateTime(item.due_date) : '-'}</div>
              ${item.conflict_reason ? html`<div><span class="meta-label">冲突原因:</span>${item.conflict_reason}</div>` : ''}
            </div>
            ${item.diff_summary ? html`
              <div class="item-diff">
                🔀 <strong>差异对比：</strong>${item.diff_summary}
              </div>
            ` : ''}
            ${!item.is_success && item.error_message ? html`
              <div class="item-error">
                ❌ <strong>错误信息：</strong>${item.error_message}
              </div>
            ` : ''}
          </div>
        `)}
      </div>
    `;
  }

  _renderOrderList() {
    if (!this.batchOrders || this.batchOrders.length === 0) {
      return html`<div class="empty">暂无关联的维护单</div>`;
    }
    return html`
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
    `;
  }
}

customElements.define('import-page', ImportPage);
