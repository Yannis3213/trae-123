import { LitElement, html } from 'lit';
import { api } from '../api.js';

class ImportView extends LitElement {
  static properties = {
    user: { type: Object },
    jsonText: { type: String },
    mode: { type: String },
    lastResult: { type: Object },
    batches: { type: Array },
    records: { type: Array },
    selectedBatch: { type: Number },
    loading: { type: Boolean },
    selectedRecords: { type: Object },
  };

  constructor() {
    super();
    this.jsonText = JSON.stringify([
      { order_no: 'MO-IMPORT-001', title: '批量导入示例-新增素材申请', copyright_material: '示例版权素材来源', auth_verification: '已核验', usage_archive: '使用记录待提交' },
      { order_no: 'MO-2026-0001', title: '覆盖示例-已有申请单', copyright_material: '覆盖版权素材' },
      { order_no: 'MO-2026-0002', title: '冲突示例-待复核状态不可改' },
    ], null, 2);
    this.mode = 'skip_conflict';
    this.lastResult = null;
    this.batches = [];
    this.records = [];
    this.selectedBatch = null;
    this.loading = false;
    this.selectedRecords = {};
  }

  connectedCallback() {
    super.connectedCallback();
    this._loadBatches();
  }

  async _loadBatches() {
    try {
      this.batches = await api.listImportBatches();
    } catch (_) {}
  }

  async _loadRecords(batchId) {
    this.selectedBatch = batchId;
    try {
      this.records = await api.listImportRecords(batchId);
    } catch (_) { this.records = []; }
    this.selectedRecords = {};
  }

  async _doImport() {
    let rows;
    try {
      rows = JSON.parse(this.jsonText);
      if (!Array.isArray(rows)) throw new Error('必须是数组');
    } catch (e) {
      alert('JSON 格式错误：' + e.message);
      return;
    }
    this.loading = true;
    try {
      const res = await api.importOrders(rows, this.mode);
      this.lastResult = res;
      this._loadBatches();
      if (res.batch_id) this._loadRecords(res.batch_id);
    } catch (err) {
      alert('导入失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  _toggleRecord(id) {
    const s = { ...this.selectedRecords };
    if (s[id]) delete s[id]; else s[id] = true;
    this.selectedRecords = s;
  }

  _toggleAllRecords() {
    const faileds = this.records.filter(r => r.status !== 'success');
    const allSelected = Object.keys(this.selectedRecords).length === faileds.length;
    const s = {};
    if (!allSelected) faileds.forEach(r => s[r.id] = true);
    this.selectedRecords = s;
  }

  async _retry() {
    const ids = Object.keys(this.selectedRecords).map(Number);
    if (ids.length === 0) { alert('请勾选要重试的失败记录'); return; }
    const mode = prompt('请选择重试模式（skip_conflict/overwrite）：', 'skip_conflict') || 'skip_conflict';
    this.loading = true;
    try {
      const res = await api.retryImport(ids, mode);
      const conflictInfo = res.conflict > 0 ? `，冲突 ${res.conflict}` : '';
      alert(`重试完成：成功 ${res.success}，失败 ${res.failed}${conflictInfo}`);
      this._loadBatches();
      if (this.selectedBatch) this._loadRecords(this.selectedBatch);
    } catch (err) {
      alert('重试失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  _back() {
    window.dispatchEvent(new CustomEvent('mo-navigate', { detail: { view: 'orders' } }));
  }

  _formatErrorChain(errorMsg) {
    if (!errorMsg) return [];
    return errorMsg.split('→').map(s => s.trim()).filter(Boolean);
  }

  _statusLabel(status) {
    const map = {
      success: '成功',
      failed: '失败',
      skipped: '已跳过',
    };
    return map[status] || status;
  }

  _resultTypeLabel(type) {
    const map = {
      new: '新增',
      overwrite: '覆盖',
      conflict: '冲突',
      invalid: '数据无效',
      error: '异常',
    };
    return map[type] || type || '-';
  }

  createRenderRoot() { return this; }

  render() {
    const nonSuccessRecords = (this.records || []).filter(r => r.status !== 'success');
    const selectedCount = Object.keys(this.selectedRecords).length;
    return html`
      <div style="margin-bottom:16px;">
        <button class="ghost" @click=${this._back}>← 返回列表</button>
      </div>
      <div class="page-title">批量导入素材申请单</div>

      <div class="tabs">
        <div class="tab active">导入</div>
        <div class="tab" style="cursor:default;opacity:0.35;">（单页 Tab：左侧填写导入数据，下方查看历史批次及重试）</div>
      </div>

      <div class="card">
        <h3 style="margin-bottom:12px;">① 填写导入数据（JSON 数组）</h3>
        <textarea rows="12" style="font-family:Menlo,monospace;font-size:12px;"
                  .value=${this.jsonText}
                  @input=${(e) => this.jsonText = e.target.value}></textarea>
        <div style="margin-top:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
          <div style="display:flex;gap:6px;align-items:center;">
            <label style="margin:0;">冲突处理：</label>
            <select style="width:auto;" .value=${this.mode} @change=${(e) => this.mode = e.target.value}>
              <option value="skip_conflict">skip_conflict（跳过冲突）</option>
              <option value="overwrite">overwrite（覆盖已有）</option>
              <option value="error_on_conflict">error_on_conflict（遇冲突报错）</option>
            </select>
          </div>
          <button class="primary" @click=${this._doImport} ?disabled=${this.loading}>
            ${this.loading ? '导入中...' : '开始导入'}
          </button>
        </div>
      </div>

      ${this.lastResult ? html`
        <div class="card" style="background:#f9fafb;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <strong>本次导入结果 · 批次 ${this.lastResult.batch_no}</strong>
          </div>
          <div style="font-size:13px;margin-bottom:10px;">
            共 ${this.lastResult.total_count} 条，
            <span style="color:#059669;">成功 ${this.lastResult.success_count}</span>，
            <span style="color:#dc2626;">失败 ${this.lastResult.failed_count}</span>，
            <span style="color:#d97706;">冲突 ${this.lastResult.conflict_count}</span>
          </div>
          <table class="data-table">
            <thead><tr><th>申请单号</th><th>结果</th><th>类型</th><th>消息</th></tr></thead>
            <tbody>
              ${this.lastResult.records.map(r => html`
                <tr>
                  <td>${r.order_no}</td>
                  <td><span class="result-tag ${r.success ? 'success' : 'skipped'}">${r.success ? '成功' : (r.type === 'conflict' ? '跳过/冲突' : '失败')}</span></td>
                  <td><span class="result-type ${r.type || ''}">${this._resultTypeLabel(r.type)}</span></td>
                  <td>${r.message}</td>
                </tr>
              `)}
            </tbody>
          </table>
        </div>
      ` : ''}

      <div class="card">
        <h3 style="margin-bottom:12px;">② 历史导入批次</h3>
        ${this.batches.length === 0 ? html`<div class="empty">暂无批次记录</div>` : html`
          <table class="data-table">
            <thead><tr>
              <th>批次号</th><th>总数</th><th>成功</th><th>失败</th><th>冲突</th>
              <th>创建人</th><th>创建时间</th><th>操作</th>
            </tr></thead>
            <tbody>
              ${this.batches.map(b => html`
                <tr style=${this.selectedBatch === b.id ? 'background:#eff6ff;' : ''}>
                  <td><strong>${b.batch_no}</strong></td>
                  <td>${b.total_count}</td>
                  <td style="color:#059669;">${b.success_count}</td>
                  <td style="color:#dc2626;">${b.failed_count}</td>
                  <td style="color:#d97706;">${b.conflict_count}</td>
                  <td>${b.created_by}</td>
                  <td style="white-space:nowrap;">${b.created_at}</td>
                  <td><button class="ghost" @click=${() => this._loadRecords(b.id)}>查看明细</button></td>
                </tr>
              `)}
            </tbody>
          </table>
        `}
      </div>

      ${this.selectedBatch ? html`
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <h3 style="margin:0;">③ 批次明细 · 批次 #${this.selectedBatch}</h3>
            ${selectedCount > 0 ? html`
              <div>
                已选中 ${selectedCount} 条失败/跳过记录
                <button class="primary" style="margin-left:8px;" @click=${this._retry}>批量重试</button>
              </div>
            ` : ''}
          </div>
          ${nonSuccessRecords.length > 0 ? html`
            <div style="margin-bottom:8px;">
              <label style="display:inline;">
                <input type="checkbox" style="width:auto;vertical-align:middle;margin-right:6px;"
                       ?checked=${Object.keys(this.selectedRecords).length === nonSuccessRecords.length && nonSuccessRecords.length > 0}
                       @change=${this._toggleAllRecords} />
                全选失败/跳过记录进行重试
              </label>
            </div>
          ` : ''}
          ${this.records.length === 0 ? html`<div class="empty">暂无记录</div>` : html`
            <table class="data-table">
              <thead><tr>
                <th style="width:40px;"></th>
                <th>行号</th><th>申请单号</th><th>状态</th><th>结果类型</th>
                <th>重试次数</th><th>错误链路</th><th>更新时间</th>
              </tr></thead>
              <tbody>
                ${this.records.map(r => {
                  const chain = this._formatErrorChain(r.error_message);
                  return html`
                  <tr>
                    <td>
                      ${r.status !== 'success' ? html`
                        <input type="checkbox" ?checked=${!!this.selectedRecords[r.id]}
                               @change=${() => this._toggleRecord(r.id)} />
                      ` : ''}
                    </td>
                    <td>${r.row_index ?? '-'}</td>
                    <td><strong>${r.order_no}</strong></td>
                    <td>
                      <span class="result-tag ${r.status}">${this._statusLabel(r.status)}</span>
                      ${r.retry_count > 0 ? html`
                        <span class="pill" style="margin-left:6px;">已重试 ${r.retry_count} 次</span>
                      ` : ''}
                    </td>
                    <td><span class="result-type ${r.result_type || ''}">${this._resultTypeLabel(r.result_type)}</span></td>
                    <td>
                      ${r.retry_count > 0 ? html`
                        <span style="color:#d97706;font-weight:500;">${r.retry_count} 次</span>
                      ` : html`
                        <span style="color:#9ca3af;">0 次</span>
                      `}
                    </td>
                    <td style="max-width:360px;">
                      ${chain.length > 0 ? html`
                        <div class="error-chain">
                          ${chain.map((step, i) => html`
                            <div class="chain-step">
                              <span class="chain-dot ${i === chain.length - 1 ? 'latest' : ''}"></span>
                              <span class="chain-text">${step}</span>
                            </div>
                          `)}
                        </div>
                      ` : html`<span style="color:#9ca3af;">-</span>`}
                    </td>
                    <td style="white-space:nowrap;font-size:12px;color:#6b7280;">
                      ${r.updated_at || r.created_at}
                    </td>
                  </tr>
                `})}
              </tbody>
            </table>
          `}
        </div>
      ` : ''}
    `;
  }
}
customElements.define('import-view', ImportView);
