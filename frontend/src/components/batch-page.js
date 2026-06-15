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

    .retry-all-btn {
      padding: 6px 16px;
      font-size: 13px;
      background: linear-gradient(135deg, #ff9c6e, #ff7a45);
      color: #fff;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-weight: 500;
    }

    .retry-all-btn:hover {
      background: linear-gradient(135deg, #ff7a45, #fa541c);
    }

    .sample-data {
      margin-top: 16px;
      padding: 16px;
      background: #e6f7ff;
      border-radius: 6px;
      border: 1px solid #91d5ff;
    }

    .template-selector {
      display: flex;
      gap: 12px;
      margin-bottom: 16px;
      flex-wrap: wrap;
    }

    .template-card {
      flex: 1;
      min-width: 240px;
      padding: 16px;
      border: 2px solid #e8e8e8;
      border-radius: 8px;
      cursor: pointer;
      transition: all 0.3s;
      background: #fff;
    }

    .template-card:hover {
      border-color: #91d5ff;
      transform: translateY(-2px);
    }

    .template-card.active {
      border-color: #1890ff;
      background: #e6f7ff;
      box-shadow: 0 4px 12px rgba(24, 144, 255, 0.15);
    }

    .template-title {
      font-size: 14px;
      font-weight: 600;
      color: #333;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .template-desc {
      font-size: 12px;
      color: #666;
      line-height: 1.6;
    }

    .template-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 11px;
      margin-right: 4px;
    }

    .tag-normal {
      background: #f6ffed;
      color: #52c41a;
      border: 1px solid #b7eb8f;
    }

    .tag-conflict {
      background: #fff2f0;
      color: #ff4d4f;
      border: 1px solid #ffccc7;
    }

    .tag-dup {
      background: #fffbe6;
      color: #faad14;
      border: 1px solid #ffe58f;
    }

    .batch-stats {
      display: flex;
      gap: 16px;
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px dashed #e8e8e8;
    }

    .batch-stat-item {
      flex: 1;
      text-align: center;
    }

    .batch-stat-item .n {
      font-size: 20px;
      font-weight: 600;
    }

    .batch-stat-item .l {
      font-size: 11px;
      color: #999;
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
    selectedTemplate: { type: String },
    isRetryMode: { type: Boolean },
    retryItems: { type: Array },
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
    this.selectedTemplate = 'batch1';
    this.isRetryMode = false;
    this.retryItems = [];
  }

  _generateBatch1Data() {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    
    return {
      file_name: '第一批离线台账_仪器维护记录.xlsx',
      source: 'offline_ledger',
      batch_no: `BATCH-${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}-OFFA`,
      overwrite: false,
      remark: '第一批离线台账导入 - 2024年Q4仪器维护计划（5条正常数据）',
      items: [
        {
          order_no: '',
          instrument_no: 'INS-001',
          title: '气相色谱仪GC-2030季度维护保养',
          description: '季度例行维护：更换进样口衬管、清洗色谱柱、校准流量检测器',
          priority: 'high',
          due_date: nextWeek,
          source_ref_no: 'LEDGER-Q4-001',
        },
        {
          order_no: '',
          instrument_no: 'INS-002',
          title: '液相色谱仪LC-20A校准确认',
          description: '年度校准确认：流速准确性、波长准确度、梯度线性、检测器灵敏度',
          priority: 'medium',
          due_date: nextMonth,
          source_ref_no: 'LEDGER-Q4-002',
        },
        {
          order_no: '',
          instrument_no: 'INS-003',
          title: '原子吸收分光光度计维护',
          description: '月度检查维护：空心阴极灯更换、燃烧头清洗、雾化器检查',
          priority: 'low',
          due_date: nextMonth,
          source_ref_no: 'LEDGER-Q4-003',
        },
        {
          order_no: '',
          instrument_no: 'INS-004',
          title: '紫外可见分光光度计停用解除',
          description: '仪器停用后重新启用确认：波长校准、杂散光检查、基线平直度',
          priority: 'medium',
          due_date: nextWeek,
          source_ref_no: 'LEDGER-Q4-004',
        },
        {
          order_no: '',
          instrument_no: 'INS-005',
          title: '离子色谱仪季度维护',
          description: '季度维护：抑制器再生、淋洗液配制、管路清洗、基线测试',
          priority: 'high',
          due_date: nextWeek,
          source_ref_no: 'LEDGER-Q4-005',
        },
      ],
      expected_stats: {
        total: 5,
        normal: 5,
        duplicate: 0,
        conflict: 0,
      }
    };
  }

  _generateBatch2Data() {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const overdue = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    
    return {
      file_name: '第二批离线台账_异常场景测试.xlsx',
      source: 'offline_ledger',
      batch_no: `BATCH-${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}-OFFB`,
      overwrite: false,
      remark: '第二批离线台账导入 - 包含重复单号、不存在仪器、冲突等异常测试场景（6条数据）',
      items: [
        {
          order_no: '',
          instrument_no: 'INS-006',
          title: '电感耦合等离子体质谱仪维护',
          description: '周度维护：采样锥截取锥清洗、真空系统检查、氩气压力确认',
          priority: 'urgent',
          due_date: nextWeek,
          source_ref_no: 'LEDGER-Q4-006',
        },
        {
          order_no: 'MO-20250101-001',
          instrument_no: 'INS-007',
          title: '总有机碳分析仪季度维护（重复单号测试）',
          description: '此条目的 order_no 已硬编码为 MO-20250101-001，用于测试重复单号拦截',
          priority: 'high',
          due_date: nextMonth,
          source_ref_no: 'LEDGER-Q4-007',
        },
        {
          order_no: '',
          instrument_no: 'INS-9999',
          title: '不存在的仪器编号（冲突测试）',
          description: '此条目使用不存在的仪器编号 INS-9999，用于测试仪器不存在拦截',
          priority: 'medium',
          due_date: nextMonth,
          source_ref_no: 'LEDGER-Q4-008',
        },
        {
          order_no: '',
          instrument_no: 'INS-008',
          title: '傅里叶红外光谱仪校准确认',
          description: '年度校准确认：波长准确度、分辨率、信噪比、基线稳定性',
          priority: 'medium',
          due_date: overdue,
          source_ref_no: 'LEDGER-Q4-009',
        },
        {
          order_no: '',
          instrument_no: 'INS-002',
          title: '液相色谱仪LC-20A重复维护（第二批重复）',
          description: '同一仪器 INS-002 在第一批已存在条目，测试同一仪器多维护单场景',
          priority: 'low',
          due_date: nextMonth,
          source_ref_no: 'LEDGER-Q4-010',
        },
        {
          order_no: 'MO-20250101-001',
          instrument_no: 'INS-003',
          title: '同批内重复单号测试',
          description: '此条目与本批次第2条使用相同单号，测试批内重复检测',
          priority: 'high',
          due_date: nextWeek,
          source_ref_no: 'LEDGER-Q4-011',
        },
      ],
      expected_stats: {
        total: 6,
        normal: 3,
        duplicate: 2,
        conflict: 1,
      }
    };
  }

  _getCurrentTemplateData() {
    if (this.selectedTemplate === 'batch2') {
      return this._generateBatch2Data();
    }
    return this._generateBatch1Data();
  }

  async _handleBatchImport() {
    const templateData = this._getCurrentTemplateData();
    templateData.batch_no = this.batchNo || templateData.batch_no;
    templateData.source = this.source;
    templateData.file_name = this.fileName || templateData.file_name;
    templateData.overwrite = this.overwrite;

    this.loading = true;
    try {
      const result = await batchImportOrders(templateData);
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
      let items;
      if (this.isRetryMode && this.retryItems.length > 0) {
        items = this.retryItems.map(item => ({
          order_id: item.order_id,
          version: 0,
        }));
      } else {
        const listResult = await listMaintenanceOrders({
          status: this._getStatusForPhase(),
          page_size: 100,
        });

        const orders = listResult.orders || [];
        if (orders.length === 0) {
          alert('当前筛选条件下没有可处理的维护单');
          return;
        }

        items = orders.slice(0, 5).map(o => ({
          order_id: o.id,
          version: o.version,
        }));
      }

      this.loading = true;
      const result = await batchProcessOrders({
        action: this.processAction,
        phase: this.processPhase,
        items,
        remark: this.processRemark,
        return_reason: this.returnReason,
        is_retry: this.isRetryMode,
      });

      this.processResult = result;
      if (this.isRetryMode) {
        this.isRetryMode = false;
        this.retryItems = [];
      }
      this.dispatchEvent(new CustomEvent('batch-completed'));
    } catch (err) {
      alert('批量处理失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  _handleRetryItem(item) {
    this.isRetryMode = true;
    this.retryItems = [item];
    this._handleBatchProcess();
  }

  _handleRetryAll() {
    const retryableItems = this.processResult.results.filter(r => !r.is_success && r.is_retryable);
    if (retryableItems.length === 0) {
      alert('没有可重试的失败项');
      return;
    }
    this.isRetryMode = true;
    this.retryItems = retryableItems;
    this._handleBatchProcess();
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
    const templateData = this._getCurrentTemplateData();
    const stats = templateData.expected_stats;
    
    return html`
      <div class="card-title">
        <span class="icon">📥</span>
        批量导入维护单
      </div>

      <div class="template-selector">
        <div class="template-card ${this.selectedTemplate === 'batch1' ? 'active' : ''}"
             @click=${() => { this.selectedTemplate = 'batch1'; this.importResult = null; this.requestUpdate(); }}>
          <div class="template-title">
            📗 第一批离线台账
            <span class="template-tag tag-normal">正常数据</span>
          </div>
          <div class="template-desc">
            标准仪器维护计划，包含 5 条正常数据。<br>
            用于测试正常导入流程。
          </div>
          <div class="batch-stats">
            <div class="batch-stat-item">
              <div class="n" style="color: #1890ff;">${stats.total}</div>
              <div class="l">总数</div>
            </div>
            <div class="batch-stat-item">
              <div class="n" style="color: #52c41a;">${stats.normal}</div>
              <div class="l">正常</div>
            </div>
            <div class="batch-stat-item">
              <div class="n" style="color: #faad14;">${stats.duplicate}</div>
              <div class="l">重复</div>
            </div>
            <div class="batch-stat-item">
              <div class="n" style="color: #ff4d4f;">${stats.conflict}</div>
              <div class="l">冲突</div>
            </div>
          </div>
        </div>

        <div class="template-card ${this.selectedTemplate === 'batch2' ? 'active' : ''}"
             @click=${() => { this.selectedTemplate = 'batch2'; this.importResult = null; this.requestUpdate(); }}>
          <div class="template-title">
            📕 第二批离线台账
            <span class="template-tag tag-conflict">含异常</span>
            <span class="template-tag tag-dup">含重复</span>
          </div>
          <div class="template-desc">
            包含 6 条数据，故意设置异常：<br>
            重复单号 x2、不存在仪器 x1、逾期日期 x1
          </div>
          <div class="batch-stats">
            <div class="batch-stat-item">
              <div class="n" style="color: #1890ff;">${this._generateBatch2Data().expected_stats.total}</div>
              <div class="l">总数</div>
            </div>
            <div class="batch-stat-item">
              <div class="n" style="color: #52c41a;">${this._generateBatch2Data().expected_stats.normal}</div>
              <div class="l">正常</div>
            </div>
            <div class="batch-stat-item">
              <div class="n" style="color: #faad14;">${this._generateBatch2Data().expected_stats.duplicate}</div>
              <div class="l">重复</div>
            </div>
            <div class="batch-stat-item">
              <div class="n" style="color: #ff4d4f;">${this._generateBatch2Data().expected_stats.conflict}</div>
              <div class="l">冲突</div>
            </div>
          </div>
        </div>
      </div>

      <div class="form-row">
        <div class="form-item">
          <label>批次号（可选，留空自动生成）</label>
          <input type="text" placeholder=${templateData.batch_no}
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
          <input type="text" placeholder=${templateData.file_name}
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
        <h4>📋 预览导入数据（共 ${templateData.items.length} 条）- ${templateData.remark}</h4>
        <pre>${JSON.stringify(templateData.items, null, 2)}</pre>
      </div>

      <div class="btn-group">
        <button class="btn-primary" ?disabled=${this.loading} @click=${this._handleBatchImport}>
          ${this.loading ? '导入中...' : '执行批量导入'}
        </button>
        <button class="btn-secondary" @click=${() => {
          this.batchNo = '';
          this.fileName = '';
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
                ${item.is_duplicate ? html`<span class="template-tag tag-dup">重复</span>` : ''}
                ${item.is_conflict ? html`<span class="template-tag tag-conflict">冲突</span>` : ''}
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
          this.isRetryMode = false;
          this.retryItems = [];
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

          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
            <h4 style="font-size: 14px; margin: 0;">详细结果</h4>
            ${this.processResult.results?.filter(r => !r.is_success && r.is_retryable).length > 0 ? html`
              <button class="retry-all-btn" @click=${this._handleRetryAll}>
                🔄 重试全部失败 (${this.processResult.results.filter(r => !r.is_success && r.is_retryable).length})
              </button>
            ` : ''}
          </div>
          <div class="result-list">
            ${this.processResult.results?.map(item => html`
              <div class="result-item ${item.is_success ? 'success' : 'failed'}">
                <span class="result-status ${item.is_success ? 'success' : 'failed'}">
                  ${item.is_success ? '成功' : '失败'}
                </span>
                <span class="result-order-no">${item.order_no || item.order_id}</span>
                <span class="result-msg">${item.error_message || '处理成功'}</span>
                ${!item.is_success && item.is_retryable ? html`
                  <button class="retry-btn" @click=${() => this._handleRetryItem(item)}>单条重试</button>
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
