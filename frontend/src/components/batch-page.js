import { LitElement, html, css } from 'lit';
import { batchImportOrders, batchProcessOrders, listMaintenanceOrders, getStats } from '../utils/api.js';

const PHASE_OPTIONS = [
  { value: 'instrument_maintenance', label: '仪器维护阶段' },
  { value: 'calibration_verify', label: '校准确认阶段' },
  { value: 'decommission_release', label: '停用解除阶段' },
];

const ACTION_OPTIONS = [
  { value: 'submit', label: '提交下一阶段' },
  { value: 'return', label: '退回补正' },
  { value: 'assign', label: '批量派发' },
];

export class BatchPage extends LitElement {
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

    .tabs {
      display: flex;
      gap: 4px;
      margin-bottom: 20px;
      border-bottom: 2px solid #f0f0f0;
    }

    .tab {
      padding: 12px 24px;
      cursor: pointer;
      font-size: 14px;
      color: #666;
      position: relative;
      transition: color 0.3s;
    }

    .tab.active {
      color: #1890ff;
      font-weight: 500;
    }

    .tab.active::after {
      content: '';
      position: absolute;
      bottom: -2px;
      left: 0;
      right: 0;
      height: 2px;
      background: #1890ff;
    }

    .form-row {
      display: flex;
      gap: 16px;
      margin-bottom: 16px;
    }

    .form-item {
      flex: 1;
    }

    .form-item label {
      display: block;
      margin-bottom: 6px;
      font-size: 13px;
      color: #555;
      font-weight: 500;
    }

    .form-item input,
    .form-item select,
    .form-item textarea {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      font-size: 14px;
      outline: none;
    }

    .form-item input:focus,
    .form-item select:focus,
    .form-item textarea:focus {
      border-color: #1890ff;
    }

    .btn-group {
      display: flex;
      gap: 12px;
      margin-top: 20px;
    }

    .btn-primary {
      background: #1890ff;
      color: #fff;
      padding: 10px 24px;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
    }

    .btn-primary:hover {
      background: #40a9ff;
    }

    .btn-secondary {
      background: #fff;
      color: #333;
      padding: 10px 24px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
    }

    .btn-secondary:hover {
      border-color: #1890ff;
      color: #1890ff;
    }

    .result-panel {
      margin-top: 20px;
      padding: 16px;
      background: #fafafa;
      border-radius: 6px;
    }

    .result-summary {
      display: flex;
      gap: 24px;
      margin-bottom: 16px;
      padding-bottom: 16px;
      border-bottom: 1px solid #e8e8e8;
    }

    .result-stat {
      text-align: center;
    }

    .result-stat .num {
      font-size: 24px;
      font-weight: 600;
    }

    .result-stat .label {
      font-size: 12px;
      color: #999;
    }

    .result-stat.success .num { color: #52c41a; }
    .result-stat.failed .num { color: #ff4d4f; }
    .result-stat.total .num { color: #1890ff; }

    .result-list {
      max-height: 300px;
      overflow-y: auto;
    }

    .result-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 12px;
      background: #fff;
      border: 1px solid #e8e8e8;
      border-radius: 6px;
      margin-bottom: 8px;
    }

    .result-item.success { border-left: 3px solid #52c41a; }
    .result-item.failed { border-left: 3px solid #ff4d4f; }

    .result-status {
      font-size: 12px;
      padding: 2px 8px;
      border-radius: 4px;
      flex-shrink: 0;
    }

    .result-status.success {
      background: #f6ffed;
      color: #52c41a;
      border: 1px solid #b7eb8f;
    }

    .result-status.failed {
      background: #fff2f0;
      color: #ff4d4f;
      border: 1px solid #ffccc7;
    }

    .result-order-no {
      font-weight: 500;
      flex: 1;
    }

    .result-msg {
      font-size: 12px;
      color: #999;
    }

    .retry-btn {
      padding: 4px 12px;
      font-size: 12px;
      background: #fff;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      cursor: pointer;
    }

    .retry-btn:hover {
      border-color: #1890ff;
      color: #1890ff;
    }

    .sample-data {
      margin-top: 16px;
      padding: 16px;
      background: #e6f7ff;
      border-radius: 6px;
      border: 1px solid #91d5ff;
    }

    .sample-data h4 {
      font-size: 14px;
      margin-bottom: 10px;
      color: #1890ff;
    }

    .sample-data pre {
      font-size: 12px;
      background: #fff;
      padding: 12px;
      border-radius: 4px;
      overflow-x: auto;
      margin: 0;
    }

    .loading {
      text-align: center;
      padding: 20px;
      color: #999;
    }
  `;

  static properties = {
    activeTab: { type: String },
    currentUser: { type: Object },
    importData: { type: Object },
    importResult: { type: Object },
    processResult: { type: Object },
    processAction: { type: String },
    processPhase: { type: String },
    processRemark: { type: String },
    returnReason: { type: String },
    loading: { type: Boolean },
    batchNo: { type: String },
    source: { type: String },
    fileName: { type: String },
    overwrite: { type: Boolean },
  };

  constructor() {
    super();
    this.activeTab = 'import';
    this.importData = null;
    this.importResult = null;
    this.processResult = null;
    this.processAction = 'submit';
    this.processPhase = 'instrument_maintenance';
    this.processRemark = '';
    this.returnReason = '';
    this.loading = false;
    this.batchNo = '';
    this.source = 'offline_ledger';
    this.fileName = '';
    this.overwrite = false;
  }

  _generateSampleData() {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    
    return {
      file_name: '第一批离线台账导入.xlsx',
      source: 'offline_ledger',
      batch_no: `BATCH-DEMO-${Date.now().toString().slice(-6)}`,
      overwrite: false,
      remark: '第一批离线台账导入测试',
      items: [
        {
          order_no: '',
          instrument_no: 'INS-001',
          title: '气相色谱仪季度维护-01',
          description: '季度例行维护保养',
          priority: 'high',
          due_date: nextMonth,
          source_ref_no: 'LEDGER-001',
        },
        {
          order_no: '',
          instrument_no: 'INS-002',
          title: '液相色谱仪校准确认-01',
          description: '年度校准确认',
          priority: 'normal',
          due_date: nextMonth,
          source_ref_no: 'LEDGER-002',
        },
        {
          order_no: '',
          instrument_no: 'INS-003',
          title: '原子吸收分光光度计维护',
          description: '月度检查维护',
          priority: 'low',
          due_date: nextMonth,
          source_ref_no: 'LEDGER-003',
        },
      ],
    };
  }

  async _handleBatchImport() {
    const sampleData = this._generateSampleData();
    sampleData.batch_no = this.batchNo || sampleData.batch_no;
    sampleData.source = this.source;
    sampleData.overwrite = this.overwrite;

    this.loading = true;
    try {
      const result = await batchImportOrders(sampleData);
      this.importResult = result;
      this.dispatchEvent(new CustomEvent('batch-completed'));
    } catch (err) {
      alert('批量导入失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  async _handleBatchProcess() {
    if (this.processAction === 'return' && !this.returnReason.trim()) {
      alert('请填写退回原因');
      return;
    }

    try {
      const listResult = await listMaintenanceOrders({
        status: this._getStatusForPhase(),
        page_size: 100,
      });

      const orders = listResult.orders || [];
      if (orders.length === 0) {
        alert('当前筛选条件下没有可处理的维护单');
        return;
      }

      const items = orders.slice(0, 5).map(o => ({
        order_id: o.id,
        version: o.version,
      }));

      this.loading = true;
      const result = await batchProcessOrders({
        action: this.processAction,
        phase: this.processPhase,
        items,
        remark: this.processRemark,
        return_reason: this.returnReason,
      });

      this.processResult = result;
      this.dispatchEvent(new CustomEvent('batch-completed'));
    } catch (err) {
      alert('批量处理失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  _getStatusForPhase() {
    switch (this.processPhase) {
      case 'instrument_maintenance':
        return 'pending_assignment';
      case 'calibration_verify':
        return 'in_progress';
      case 'decommission_release':
        return 'under_review';
      default:
        return '';
    }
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

  _switchTab(tab) {
    this.activeTab = tab;
    this.importResult = null;
    this.processResult = null;
    this.requestUpdate();
  }

  render() {
    return html`
      <div class="page-container">
        <div class="card">
          <div class="tabs">
            <div class="tab ${this.activeTab === 'import' ? 'active' : ''}"
                 @click=${() => this._switchTab('import')}>
              📥 批量导入
            </div>
            <div class="tab ${this.activeTab === 'process' ? 'active' : ''}"
                 @click=${() => this._switchTab('process')}>
              ⚙️ 批量处理
            </div>
          </div>

          ${this.activeTab === 'import' ? this._renderImportTab() : ''}
          ${this.activeTab === 'process' ? this._renderProcessTab() : ''}
        </div>
      </div>
    `;
  }

  _renderImportTab() {
    return html`
      <div class="card-title">
        <span class="icon">📥</span>
        批量导入维护单
      </div>

      <div class="form-row">
        <div class="form-item">
          <label>批次号（可选，留空自动生成）</label>
          <input type="text" placeholder="BATCH-YYYYMMDD-XXX"
                 .value=${this.batchNo}
                 @input=${(e) => { this.batchNo = e.target.value; }}>
        </div>
        <div class="form-item">
          <label>数据来源</label>
          <select .value=${this.source} @change=${(e) => { this.source = e.target.value; }}>
            <option value="offline_ledger">离线台账</option>
            <option value="import">系统导入</option>
            <option value="manual">手动创建</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-item">
          <label>文件名（模拟）</label>
          <input type="text" placeholder="维护单导入模板.xlsx"
                 .value=${this.fileName}
                 @input=${(e) => { this.fileName = e.target.value; }}>
        </div>
        <div class="form-item">
          <label>&nbsp;</label>
          <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
            <input type="checkbox" 
                   ?checked=${this.overwrite}
                   @change=${(e) => { this.overwrite = e.target.checked; }}>
            覆盖已存在的维护单（可能造成数据冲突）
          </label>
        </div>
      </div>

      <div class="sample-data">
        <h4>📋 预览导入数据（示例，共 3 条）</h4>
        <pre>${JSON.stringify(this._generateSampleData().items, null, 2)}</pre>
      </div>

      <div class="btn-group">
        <button class="btn-primary" ?disabled=${this.loading} @click=${this._handleBatchImport}>
          ${this.loading ? '导入中...' : '执行批量导入'}
        </button>
        <button class="btn-secondary" @click=${() => {
          this.batchNo = '';
          this.overwrite = false;
          this.importResult = null;
        }}>
          重置
        </button>
      </div>

      ${this.importResult ? html`
        <div class="result-panel">
          <div class="result-summary">
            <div class="result-stat total">
              <div class="num">${this.importResult.total_count}</div>
              <div class="label">总数</div>
            </div>
            <div class="result-stat success">
              <div class="num">${this.importResult.success_count}</div>
              <div class="label">成功</div>
            </div>
            <div class="result-stat failed">
              <div class="num">${this.importResult.failed_count}</div>
              <div class="label">失败</div>
            </div>
          </div>

          <h4 style="font-size: 14px; margin-bottom: 10px;">详细结果</h4>
          <div class="result-list">
            ${this.importResult.results?.map(item => html`
              <div class="result-item ${item.is_success ? 'success' : 'failed'}">
                <span class="result-status ${item.is_success ? 'success' : 'failed'}">
                  ${item.is_success ? '成功' : '失败'}
                </span>
                <span class="result-order-no">第 ${item.row_index} 行 - ${item.order_no || '(自动生成)'}</span>
                ${item.is_duplicate ? html`<span style="font-size: 11px; color: #faad14;">重复</span>` : ''}
                ${item.is_conflict ? html`<span style="font-size: 11px; color: #ff4d4f;">冲突</span>` : ''}
                <span class="result-msg">${item.error_message || '导入成功'}</span>
              </div>
            `)}
          </div>
        </div>
      ` : ''}
    `;
  }

  _renderProcessTab() {
    return html`
      <div class="card-title">
        <span class="icon">⚙️</span>
        批量处理维护单
      </div>

      <div class="form-row">
        <div class="form-item">
          <label>操作类型</label>
          <select .value=${this.processAction} @change=${(e) => { this.processAction = e.target.value; this.requestUpdate(); }}>
            ${ACTION_OPTIONS.map(opt => html`
              <option value=${opt.value}>${opt.label}</option>
            `)}
          </select>
        </div>
        <div class="form-item">
          <label>处理阶段</label>
          <select .value=${this.processPhase} @change=${(e) => { this.processPhase = e.target.value; }}>
            ${PHASE_OPTIONS.map(opt => html`
              <option value=${opt.value}>${opt.label}</option>
            `)}
          </select>
        </div>
      </div>

      <div class="form-item">
        <label>处理备注</label>
        <textarea placeholder="请输入备注信息..." rows="3"
                  .value=${this.processRemark}
                  @input=${(e) => { this.processRemark = e.target.value; }}></textarea>
      </div>

      ${this.processAction === 'return' ? html`
        <div class="form-item" style="margin-top: 16px;">
          <label style="color: #ff4d4f;">退回原因（必填）</label>
          <textarea placeholder="请填写退回原因..." rows="3"
                    .value=${this.returnReason}
                    @input=${(e) => { this.returnReason = e.target.value; }}></textarea>
        </div>
      ` : ''}

      <div class="sample-data" style="margin-top: 16px;">
        <h4>💡 操作说明</h4>
        <p style="font-size: 13px; color: #666; line-height: 1.6;">
          将对当前阶段的维护单执行批量${this.processAction === 'submit' ? '提交' : 
            this.processAction === 'return' ? '退回' : '派发'}操作。<br>
          系统会自动校验：角色权限、状态正确性、版本一致性、必填证据等。<br>
          不满足条件的维护单会被拦截，并记录审计日志。
        </p>
      </div>

      <div class="btn-group">
        <button class="btn-primary" ?disabled=${this.loading} @click=${this._handleBatchProcess}>
          ${this.loading ? '处理中...' : '执行批量处理'}
        </button>
        <button class="btn-secondary" @click=${() => {
          this.processResult = null;
          this.processRemark = '';
          this.returnReason = '';
        }}>
          重置
        </button>
      </div>

      ${this.processResult ? html`
        <div class="result-panel">
          <div class="result-summary">
            <div class="result-stat total">
              <div class="num">${this.processResult.total_count}</div>
              <div class="label">总数</div>
            </div>
            <div class="result-stat success">
              <div class="num">${this.processResult.success_count}</div>
              <div class="label">成功</div>
            </div>
            <div class="result-stat failed">
              <div class="num">${this.processResult.failed_count}</div>
              <div class="label">失败</div>
            </div>
          </div>

          <h4 style="font-size: 14px; margin-bottom: 10px;">详细结果</h4>
          <div class="result-list">
            ${this.processResult.results?.map(item => html`
              <div class="result-item ${item.is_success ? 'success' : 'failed'}">
                <span class="result-status ${item.is_success ? 'success' : 'failed'}">
                  ${item.is_success ? '成功' : '失败'}
                </span>
                <span class="result-order-no">${item.order_no}</span>
                <span class="result-msg">${item.error_message || '处理成功'}</span>
                ${!item.is_success && item.is_retryable ? html`
                  <button class="retry-btn">重试</button>
                ` : ''}
              </div>
            `)}
          </div>
        </div>
      ` : ''}
    `;
  }
}

customElements.define('batch-page', BatchPage);
