import { LitElement, html, css } from 'lit';
import { api, errorTypeMap } from '../utils/api.js';

class BatchImportModal extends LitElement {
  static properties = {
    lastResult: { type: Object },
    importData: { type: String },
    loading: { type: Boolean },
    step: { type: Number }
  };

  constructor() {
    super();
    this.importData = '';
    this.loading = false;
    this.step = 1;
  }

  close() {
    this.dispatchEvent(new CustomEvent('close'));
  }

  loadSampleData() {
    const sample = [
      {
        form_no: 'DY-2026-010',
        borrower_name: '测试用户1',
        borrower_id_card: '110101199001011234',
        borrower_phone: '13800138000',
        loan_amount: 500000,
        property_address: '北京市朝阳区测试路1号1号楼101室',
        property_type: '住宅',
        property_area: 90.5,
        valuation_amount: 800000,
        valuation_date: '2026-06-15',
        valuation_company: '测试评估公司',
        remark: '批量导入测试数据1'
      },
      {
        form_no: 'DY-2026-011',
        borrower_name: '测试用户2',
        borrower_id_card: '',
        loan_amount: 300000,
        property_address: '上海市浦东新区测试路2号',
        property_type: '公寓',
        property_area: 65.0,
        valuation_amount: 550000,
        remark: '缺少身份证号，将触发缺证据错误'
      },
      {
        form_no: 'DY-2026-012',
        borrower_name: '测试用户3',
        borrower_id_card: '310101198505055678',
        loan_amount: 450000,
        property_address: '广州市天河区测试路3号',
        property_type: '受限资产',
        property_area: 120.0,
        valuation_amount: 900000,
        remark: '受限资产，将触发越权错误'
      },
      {
        form_no: 'DY-2026-013',
        _version: 1,
        borrower_name: '测试用户4',
        borrower_id_card: '440101197808089012',
        loan_amount: 600000,
        property_address: '深圳市南山区测试路4号',
        property_type: '别墅',
        property_area: 200.0,
        valuation_amount: 1200000,
        remark: '版本过旧，将触发旧版本错误'
      }
    ];
    this.importData = JSON.stringify(sample, null, 2);
  }

  async handleImport() {
    if (!this.importData.trim()) {
      alert('请输入导入数据');
      return;
    }

    let items;
    try {
      items = JSON.parse(this.importData);
      if (!Array.isArray(items)) {
        throw new Error('数据格式错误，需为数组');
      }
    } catch (err) {
      alert('JSON格式错误：' + err.message);
      return;
    }

    if (items.length === 0) {
      alert('导入数据不能为空');
      return;
    }

    this.loading = true;
    try {
      const result = await api.batchImport(items);
      this.lastResult = result;
      this.step = 2;
      this.dispatchEvent(new CustomEvent('import-success', { detail: result }));
    } catch (err) {
      alert(err.message || '导入失败');
    } finally {
      this.loading = false;
    }
  }

  viewDetail(formId) {
    this.dispatchEvent(new CustomEvent('view-detail', { detail: { id: formId } }));
  }

  viewBatchResult() {
    if (this.lastResult && this.lastResult.batch_id) {
      this.dispatchEvent(new CustomEvent('view-batch', { detail: { batchId: this.lastResult.batch_id } }));
      this.close();
    }
  }

  renderStep1() {
    return html`
      <div class="modal-overlay" @click=${(e) => e.target === e.currentTarget && this.close()}>
        <div class="modal" style="min-width: 700px;">
          <div class="modal-header">
            批量导入抵押资料单
            <span class="close-btn" @click=${this.close}>×</span>
          </div>

          <div class="banner banner-warning">
            <span>💡</span>
            <div>
              <div style="font-weight: 500;">导入说明</div>
              <div style="font-size: 13px;">
                请输入JSON格式的抵押资料单数组。系统支持部分成功模式：成功项继续流转，失败项按错误类型分类（缺证据、越权、旧版本、状态冲突）。
              </div>
            </div>
          </div>

          <div class="form-item">
            <label>导入数据（JSON格式）</label>
            <textarea
              .value=${this.importData}
              @input=${(e) => this.importData = e.target.value}
              placeholder='[
  {
    "form_no": "DY-2026-001",
    "borrower_name": "张三",
    "borrower_id_card": "110101199001011234",
    "loan_amount": 500000,
    "property_address": "北京市朝阳区...",
    "property_type": "住宅",
    "property_area": 90.5,
    "valuation_amount": 800000
  }
]'
              rows="18"
              style="font-family: monospace; font-size: 12px;"
            ></textarea>
          </div>

          <div class="form-actions">
            <button class="btn btn-default" @click=${this.loadSampleData}>
              📋 加载示例数据
            </button>
          </div>

          <div class="error-legend">
            <div class="legend-title">错误类型说明：</div>
            <div class="legend-grid">
              <div class="legend-item">
                <span class="tag tag-diff">缺证据</span>
                <span>缺少必填字段或证明材料</span>
              </div>
              <div class="legend-item">
                <span class="tag tag-diff">越权</span>
                <span>当前角色无权处理该类型</span>
              </div>
              <div class="legend-item">
                <span class="tag tag-diff">旧版本</span>
                <span>数据模板版本过旧</span>
              </div>
              <div class="legend-item">
                <span class="tag tag-diff">状态冲突</span>
                <span>单据号已存在或状态冲突</span>
              </div>
            </div>
          </div>

          <div class="modal-footer">
            <button class="btn btn-default" @click=${this.close}>取消</button>
            <button class="btn btn-primary" @click=${this.handleImport} ?disabled=${this.loading}>
              ${this.loading ? '导入中...' : '开始导入'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  renderStep2() {
    if (!this.lastResult) return this.renderStep1();

    return html`
      <div class="modal-overlay" @click=${(e) => e.target === e.currentTarget && this.close()}>
        <div class="modal" style="min-width: 800px;">
          <div class="modal-header">
            导入结果 - ${this.lastResult.batch_no}
            <span class="close-btn" @click=${this.close}>×</span>
          </div>

          <div class="result-summary">
            <div class="summary-item success">
              <div class="summary-count">${this.lastResult.success_count}</div>
              <div class="summary-label">成功</div>
            </div>
            <div class="summary-item fail">
              <div class="summary-count">${this.lastResult.fail_count}</div>
              <div class="summary-label">失败</div>
            </div>
            <div class="summary-item total">
              <div class="summary-count">${this.lastResult.total_count}</div>
              <div class="summary-label">总计</div>
            </div>
          </div>

          <div class="result-list">
            <table class="table">
              <thead>
                <tr>
                  <th>行号</th>
                  <th>状态</th>
                  <th>单据号</th>
                  <th>错误类型</th>
                  <th>错误信息</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                ${this.lastResult.items.map(item => html`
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
                      ${item.status === 'success' ? html`
                        <button class="btn btn-default btn-sm" @click=${() => this.viewDetail(item.form_id)}>
                          查看
                        </button>
                      ` : '-'}
                    </td>
                  </tr>
                `)}
              </tbody>
            </table>
          </div>

          <div class="modal-footer">
            <button class="btn btn-default" @click=${() => { this.step = 1; this.importData = ''; }}>
              继续导入
            </button>
            <button class="btn btn-default" @click=${this.viewBatchResult}>
              📋 查看批次结果
            </button>
            <button class="btn btn-primary" @click=${this.close}>
              完成
            </button>
          </div>
        </div>
      </div>
    `;
  }

  render() {
    return this.step === 1 ? this.renderStep1() : this.renderStep2();
  }

  static styles = css`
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

    .modal {
      background: white;
      border-radius: 8px;
      padding: 24px;
      max-width: 90vw;
      max-height: 90vh;
      overflow-y: auto;
    }

    .modal-header {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .close-btn {
      font-size: 24px;
      cursor: pointer;
      color: #999;
      line-height: 1;
    }

    .close-btn:hover {
      color: #333;
    }

    textarea {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 14px;
      resize: vertical;
    }

    textarea:focus {
      outline: none;
      border-color: #1890ff;
    }

    .form-actions {
      margin-bottom: 16px;
    }

    .error-legend {
      background: #fafafa;
      padding: 16px;
      border-radius: 4px;
    }

    .legend-title {
      font-weight: 500;
      margin-bottom: 12px;
    }

    .legend-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 24px;
    }

    .btn-sm {
      padding: 4px 12px;
      font-size: 12px;
    }

    .result-summary {
      display: flex;
      gap: 16px;
      margin-bottom: 16px;
    }

    .summary-item {
      flex: 1;
      padding: 16px;
      border-radius: 8px;
      text-align: center;
    }

    .summary-item.success {
      background: #f6ffed;
      border: 1px solid #b7eb8f;
    }

    .summary-item.fail {
      background: #fff1f0;
      border: 1px solid #ffccc7;
    }

    .summary-item.total {
      background: #e6f7ff;
      border: 1px solid #91d5ff;
    }

    .summary-count {
      font-size: 32px;
      font-weight: 600;
      margin-bottom: 4px;
    }

    .summary-item.success .summary-count {
      color: #52c41a;
    }

    .summary-item.fail .summary-count {
      color: #ff4d4f;
    }

    .summary-item.total .summary-count {
      color: #1890ff;
    }

    .summary-label {
      font-size: 14px;
      color: #666;
    }

    .result-list {
      max-height: 400px;
      overflow-y: auto;
    }
  `;
}

customElements.define('batch-import-modal', BatchImportModal);
