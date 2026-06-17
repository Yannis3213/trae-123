import { LitElement, html, css } from 'lit';
import { api, getUser } from '../api.js';
import '../components/status-tag.js';

class SettlementsPage extends LitElement {
  static styles = css`
    .page { display: flex; gap: 24px; height: calc(100vh - 104px); }
    .list-panel {
      flex: 1;
      background: #fff;
      border-radius: 6px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .detail-panel {
      width: 480px;
      background: #fff;
      border-radius: 6px;
      padding: 16px;
      overflow-y: auto;
      flex-shrink: 0;
    }
    .toolbar {
      display: flex;
      gap: 12px;
      margin-bottom: 16px;
      align-items: center;
    }
    .toolbar input, .toolbar select {
      height: 32px;
      padding: 0 10px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
    }
    .toolbar input { flex: 1; min-width: 150px; }
    .btn {
      height: 32px;
      padding: 0 16px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
    }
    .btn-primary { background: #1890ff; color: #fff; border-color: #1890ff; }
    .btn-primary:hover { background: #40a9ff; border-color: #40a9ff; }
    .btn-danger { color: #ff4d4f; }
    .btn-success { background: #52c41a; color: #fff; border-color: #52c41a; }
    .table-wrap { flex: 1; overflow: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td {
      padding: 10px 8px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
    }
    th {
      background: #fafafa;
      font-weight: 500;
      color: #666;
      position: sticky;
      top: 0;
    }
    tr:hover { background: #f5f5f5; cursor: pointer; }
    tr.selected { background: #e6f7ff; }
    tr.has-exception { background: #fff7e6; }
    tr.has-exception:hover { background: #ffe7ba; }
    .pagination {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding-top: 12px;
      border-top: 1px solid #f0f0f0;
    }
    .pagination button {
      min-width: 28px;
      height: 28px;
      padding: 0 8px;
      border: 1px solid #d9d9d9;
      background: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
    }
    .pagination button:disabled { color: #d9d9d9; cursor: not-allowed; }
    .pagination button.active { background: #1890ff; color: #fff; border-color: #1890ff; }
    .pagination .info { color: #999; font-size: 12px; line-height: 28px; }
    .empty { text-align: center; color: #999; padding: 40px 0; }
    .section-title {
      font-size: 15px;
      font-weight: 500;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid #f0f0f0;
    }
    .detail-grid {
      display: grid;
      grid-template-columns: 100px 1fr;
      gap: 10px;
      font-size: 13px;
      margin-bottom: 16px;
    }
    .detail-grid .label { color: #999; }
    .detail-grid .value { word-break: break-all; }
    .exception-box {
      background: #fff2f0;
      border: 1px solid #ffccc7;
      color: #ff4d4f;
      padding: 8px 12px;
      border-radius: 4px;
      font-size: 13px;
      margin-bottom: 12px;
    }
    .action-bar {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .log-list {
      border: 1px solid #f0f0f0;
      border-radius: 4px;
      max-height: 280px;
      overflow-y: auto;
    }
    .log-item {
      padding: 10px 12px;
      border-bottom: 1px solid #f0f0f0;
      font-size: 12px;
    }
    .log-item:last-child { border-bottom: none; }
    .log-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
    .log-type { font-weight: 500; color: #333; }
    .log-source-tag { padding: 1px 6px; border-radius: 3px; font-size: 11px; color: #fff; margin: 0 6px; }
    .log-time { color: #999; flex: 1; text-align: right; }
    .log-detail { color: #666; }
    .modal-mask {
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .modal {
      background: #fff;
      border-radius: 6px;
      width: 420px;
      max-width: 90vw;
      padding: 20px;
    }
    .modal-title { font-size: 16px; font-weight: 500; margin-bottom: 16px; }
    .modal-form .form-item { margin-bottom: 14px; }
    .modal-form label { display: block; font-size: 13px; color: #666; margin-bottom: 6px; }
    .modal-form input, .modal-form textarea, .modal-form select {
      width: 100%;
      padding: 6px 10px;
      border: 1px solid #d9d9d9;
      border-radius: 4px;
      font-size: 13px;
      box-sizing: border-box;
    }
    .modal-form textarea { resize: vertical; min-height: 60px; }
    .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 20px;
    }
    .close-detail { display: none; }
    @media (max-width: 900px) {
      .page { flex-direction: column; }
      .detail-panel { width: 100%; }
      .close-detail { display: inline-block; }
    }
  `;

  static properties = {
    list: { type: Array },
    total: { type: Number },
    page: { type: Number },
    pageSize: { type: Number },
    status: { type: String },
    keyword: { type: String },
    selectedId: { type: String },
    detail: { type: Object },
    user: { type: Object },
    showCreate: { type: Boolean },
    showAudit: { type: Boolean },
    showReject: { type: Boolean },
    showCorrect: { type: Boolean },
    loading: { type: Boolean }
  };

  constructor() {
    super();
    this.list = [];
    this.total = 0;
    this.page = 1;
    this.pageSize = 10;
    this.status = 'all';
    this.keyword = '';
    this.selectedId = null;
    this.detail = null;
    this.user = getUser();
    this.showCreate = false;
    this.showAudit = false;
    this.showReject = false;
    this.showCorrect = false;
    this.loading = false;
  }

  firstUpdated() {
    this.loadList();
  }

  updated(changedProperties) {
    if (changedProperties.has('selectedId') && this.selectedId) {
      this.loadDetail(this.selectedId);
    }
  }

  async loadList() {
    this.loading = true;
    try {
      const result = await api.getSettlements({
        status: this.status,
        keyword: this.keyword,
        page: this.page,
        pageSize: this.pageSize
      });
      this.list = result.list;
      this.total = result.total;
    } catch (e) {
      console.error(e);
    } finally {
      this.loading = false;
    }
  }

  async loadDetail(id) {
    try {
      const result = await api.getSettlement(id);
      this.detail = result;
    } catch (e) {
      console.error(e);
    }
  }

  handleRowClick(item) {
    this.selectedId = item.id;
    window.dispatchEvent(new CustomEvent('view-detail', { detail: { id: item.id } }));
  }

  closeDetail() {
    this.selectedId = null;
    this.detail = null;
    window.dispatchEvent(new CustomEvent('close-detail'));
  }

  changePage(p) {
    this.page = p;
    this.loadList();
  }

  changeStatus(e) {
    this.status = e.target.value;
    this.page = 1;
    this.loadList();
  }

  changeKeyword(e) {
    this.keyword = e.target.value;
  }

  search() {
    this.page = 1;
    this.loadList();
  }

  canAudit() {
    return ['operations_manager', 'admin'].includes(this.user?.role);
  }

  canSync() {
    return this.user?.role === 'admin';
  }

  canCreate() {
    return ['dispatch_supervisor', 'customer_service', 'admin'].includes(this.user?.role);
  }

  canCorrect() {
    if (!this.detail?.settlement) return false;
    const s = this.detail.settlement;
    if (s.status === 'synced' || s.status === 'archived') return false;
    return true;
  }

  getLogSourceTag(detail) {
    if (!detail) return null;
    if (detail.includes('首次重试')) return { label: '首次重试', color: '#1890ff' };
    if (detail.includes('幂等')) return { label: '幂等', color: '#faad14' };
    if (detail.includes('导入')) return { label: '导入', color: '#1890ff' };
    if (detail.includes('重试')) return { label: '重试', color: '#722ed1' };
    if (detail.includes('付款')) return { label: '付款', color: '#fa8c16' };
    if (detail.includes('对账')) return { label: '对账', color: '#13c2c2' };
    if (detail.includes('补正')) return { label: '补正', color: '#52c41a' };
    if (detail.includes('驳回')) return { label: '驳回', color: '#ff4d4f' };
    return null;
  }

  async handleCreate(e) {
    const form = e.detail;
    try {
      await api.createSettlement(form);
      this.showCreate = false;
      this.loadList();
    } catch (e) {
      alert(e.message);
    }
  }

  async handleAudit(e) {
    const { evidence } = e.detail;
    try {
      await api.auditSettlement(this.detail.settlement.id, {
        evidence,
        version: this.detail.settlement.version
      });
      this.showAudit = false;
      this.loadDetail(this.detail.settlement.id);
      this.loadList();
    } catch (e) {
      alert(e.message);
    }
  }

  async handleReject(e) {
    const { reason } = e.detail;
    try {
      await api.rejectSettlement(this.detail.settlement.id, {
        reason,
        version: this.detail.settlement.version
      });
      this.showReject = false;
      this.loadDetail(this.detail.settlement.id);
      this.loadList();
    } catch (e) {
      alert(e.message);
    }
  }

  async handleCorrect(e) {
    const form = e.detail;
    try {
      await api.correctSettlement(this.detail.settlement.id, {
        ...form,
        version: this.detail.settlement.version
      });
      this.showCorrect = false;
      this.loadDetail(this.detail.settlement.id);
      this.loadList();
    } catch (e) {
      alert(e.message);
    }
  }

  async handleSync() {
    if (!confirm('确定要同步到财务系统吗？')) return;
    try {
      await api.syncSettlement(this.detail.settlement.id, {
        version: this.detail.settlement.version
      });
      this.loadDetail(this.detail.settlement.id);
      this.loadList();
    } catch (e) {
      alert(e.message);
    }
  }

  render() {
    const totalPages = Math.ceil(this.total / this.pageSize);

    return html`
      <div class="page">
        <div class="list-panel">
          <div class="toolbar">
            <select .value=${this.status} @change=${this.changeStatus}>
              <option value="all">全部状态</option>
              <option value="pending_audit">待审核</option>
              <option value="audited">审核通过</option>
              <option value="synced">已同步</option>
            </select>
            <input type="text" placeholder="搜索结算单号/承运商/车牌/司机" .value=${this.keyword} @input=${this.changeKeyword} @keydown=${e => e.key === 'Enter' && this.search()}>
            <button class="btn" @click=${this.search}>搜索</button>
            ${this.canCreate() ? html`<button class="btn btn-primary" @click=${() => this.showCreate = true}>+ 新建</button>` : ''}
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>结算单号</th>
                  <th>承运商</th>
                  <th>金额</th>
                  <th>结算状态</th>
                  <th>对账状态</th>
                  <th>付款状态</th>
                  <th>异常标识</th>
                  <th>创建人</th>
                </tr>
              </thead>
              <tbody>
                ${this.list.map(item => {
                  const hasException = item.exception_reason || item.reconciliation_exception || item.payment_exception;
                  return html`
                    <tr class="${this.selectedId == item.id ? 'selected' : ''} ${hasException ? 'has-exception' : ''}" @click=${() => this.handleRowClick(item)}>
                      <td>${item.settlement_no}</td>
                      <td>${item.carrier}</td>
                      <td>¥${item.total_amount?.toFixed(2)}</td>
                      <td><status-tag status=${item.status}></status-tag></td>
                      <td>
                        ${item.reconciliation_status ? html`
                          <status-tag status=${item.reconciliation_status}></status-tag>
                          ${item.reconciliation_exception ? html`<span title="对账异常：${item.reconciliation_exception}" style="color:#ff4d4f;margin-left:4px;">⚠</span>` : ''}
                        ` : '-'}
                      </td>
                      <td>
                        ${item.payment_status ? html`
                          <status-tag status=${item.payment_status}></status-tag>
                          ${item.payment_exception ? html`<span title="付款异常：${item.payment_exception}" style="color:#ff4d4f;margin-left:4px;">⚠</span>` : ''}
                        ` : '-'}
                      </td>
                      <td>
                        ${item.exception_reason ? html`<span title="结算异常：${item.exception_reason}" style="color:#ff4d4f;">结算</span>` : ''}
                        ${item.reconciliation_exception ? html`<span title="对账异常：${item.reconciliation_exception}" style="color:#faad14;margin-left:4px;">对账</span>` : ''}
                        ${item.payment_exception ? html`<span title="付款异常：${item.payment_exception}" style="color:#722ed1;margin-left:4px;">付款</span>` : ''}
                        ${!hasException ? html`<span style="color:#999;">-</span>` : ''}
                      </td>
                      <td>${item.creator_name}</td>
                    </tr>
                  `;
                })}
                ${this.list.length === 0 ? html`
                  <tr><td colspan="8"><div class="empty">暂无数据</div></td></tr>
                ` : ''}
              </tbody>
            </table>
          </div>
          <div class="pagination">
            <span class="info">共 ${this.total} 条</span>
            <button ?disabled=${this.page <= 1} @click=${() => this.changePage(this.page - 1)}>上一页</button>
            ${Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
              let p;
              if (totalPages <= 5) p = i + 1;
              else if (this.page <= 3) p = i + 1;
              else if (this.page >= totalPages - 2) p = totalPages - 4 + i;
              else p = this.page - 2 + i;
              return html`<button class="${p === this.page ? 'active' : ''}" @click=${() => this.changePage(p)}>${p}</button>`;
            })}
            <button ?disabled=${this.page >= totalPages} @click=${() => this.changePage(this.page + 1)}>下一页</button>
          </div>
        </div>

        ${this.detail ? html`
          <div class="detail-panel">
            <button class="btn close-detail" @click=${this.closeDetail}>← 返回列表</button>
            <div class="section-title">运费结算单详情</div>
            ${this.detail.settlement.exception_reason ? html`
              <div class="exception-box">异常原因：${this.detail.settlement.exception_reason}</div>
            ` : ''}
            <div class="detail-grid">
              <div class="label">结算单号</div><div class="value">${this.detail.settlement.settlement_no}</div>
              <div class="label">状态</div><div class="value"><status-tag status=${this.detail.settlement.status}></status-tag></div>
              <div class="label">承运商</div><div class="value">${this.detail.settlement.carrier}</div>
              <div class="label">车牌号</div><div class="value">${this.detail.settlement.vehicle_no}</div>
              <div class="label">司机</div><div class="value">${this.detail.settlement.driver}</div>
              <div class="label">金额</div><div class="value">¥${this.detail.settlement.total_amount?.toFixed(2)}</div>
              <div class="label">凭证</div><div class="value">${this.detail.settlement.evidence || '无'}</div>
              <div class="label">版本</div><div class="value">v${this.detail.settlement.version}</div>
              <div class="label">创建人</div><div class="value">${this.detail.settlement.creator_name}</div>
              <div class="label">创建时间</div><div class="value">${this.detail.settlement.created_at}</div>
            </div>

            <div class="action-bar">
              ${this.canAudit() && this.detail.settlement.status === 'pending_audit' ? html`
                <button class="btn btn-success" @click=${() => this.showAudit = true}>审核通过</button>
                <button class="btn btn-danger" @click=${() => this.showReject = true}>驳回</button>
              ` : ''}
              ${this.canSync() && this.detail.settlement.status === 'audited' ? html`
                <button class="btn btn-primary" @click=${this.handleSync}>同步到财务</button>
              ` : ''}
              ${this.canCorrect() ? html`
                <button class="btn" @click=${() => this.showCorrect = true}>补正</button>
              ` : ''}
            </div>

            ${this.detail.reconciliation ? html`
              <div class="section-title">对账确认信息</div>
              ${this.detail.reconciliation.exception_reason ? html`
                <div class="exception-box">对账异常：${this.detail.reconciliation.exception_reason}</div>
              ` : ''}
              <div class="detail-grid">
                <div class="label">对账单号</div><div class="value">${this.detail.reconciliation.reconciliation_no}</div>
                <div class="label">核验状态</div><div class="value"><status-tag status=${this.detail.reconciliation.status}></status-tag></div>
                <div class="label">凭证</div><div class="value">${this.detail.reconciliation.evidence || '无'}</div>
                <div class="label">版本</div><div class="value">v${this.detail.reconciliation.version}</div>
                <div class="label">确认人</div><div class="value">${this.detail.reconciliation.confirmer_name || '-'}</div>
                <div class="label">确认时间</div><div class="value">${this.detail.reconciliation.confirmed_at || '-'}</div>
              </div>
            ` : ''}

            ${this.detail.payment ? html`
              <div class="section-title">付款申请信息</div>
              ${this.detail.payment.exception_reason ? html`
                <div class="exception-box">付款异常：${this.detail.payment.exception_reason}</div>
              ` : ''}
              <div class="detail-grid">
                <div class="label">付款单号</div><div class="value">${this.detail.payment.payment_no}</div>
                <div class="label">核验状态</div><div class="value"><status-tag status=${this.detail.payment.status}></status-tag></div>
                <div class="label">凭证</div><div class="value">${this.detail.payment.evidence || '无'}</div>
                <div class="label">版本</div><div class="value">v${this.detail.payment.version}</div>
                <div class="label">申请人</div><div class="value">${this.detail.payment.applier_name || '-'}</div>
                <div class="label">申请时间</div><div class="value">${this.detail.payment.applied_at || '-'}</div>
                <div class="label">归档人</div><div class="value">${this.detail.payment.archiver_name || '-'}</div>
                <div class="label">归档时间</div><div class="value">${this.detail.payment.archived_at || '-'}</div>
              </div>
            ` : ''}

            <div class="section-title">操作日志</div>
            <div class="log-list">
              ${this.detail.logs?.map(log => {
                const sourceTag = this.getLogSourceTag(log.detail);
                return html`
                <div class="log-item">
                  <div class="log-header">
                    <span class="log-type">${log.type_name}</span>
                    ${sourceTag ? html`<span class="log-source-tag" style="background:${sourceTag.color};">${sourceTag.label}</span>` : ''}
                    <span class="log-time">${log.created_at}</span>
                  </div>
                  <div class="log-detail">${log.operator_name} - ${log.detail}</div>
                </div>
              `})}
              ${this.detail.logs?.length === 0 ? html`<div class="log-item"><div class="log-detail" style="text-align:center;color:#999;">暂无日志</div></div>` : ''}
            </div>
          </div>
        ` : ''}
      </div>

      ${this.showCreate ? html`
        <settlement-form
          mode="create"
          @submit=${this.handleCreate}
          @cancel=${() => this.showCreate = false}
        ></settlement-form>
      ` : ''}

      ${this.showAudit && this.detail ? html`
        <audit-form
          mode="audit"
          .settlement=${this.detail.settlement}
          @submit=${this.handleAudit}
          @cancel=${() => this.showAudit = false}
        ></audit-form>
      ` : ''}

      ${this.showReject && this.detail ? html`
        <reject-form
          .settlement=${this.detail.settlement}
          @submit=${this.handleReject}
          @cancel=${() => this.showReject = false}
        ></reject-form>
      ` : ''}

      ${this.showCorrect && this.detail ? html`
        <settlement-form
          mode="edit"
          .settlement=${this.detail.settlement}
          @submit=${this.handleCorrect}
          @cancel=${() => this.showCorrect = false}
        ></settlement-form>
      ` : ''}
    `;
  }
}

class SettlementForm extends LitElement {
  static styles = css`
    .modal-mask {
      position: fixed; top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex; align-items: center; justify-content: center;
      z-index: 1000;
    }
    .modal {
      background: #fff; border-radius: 6px;
      width: 420px; max-width: 90vw; padding: 20px;
    }
    .modal-title { font-size: 16px; font-weight: 500; margin-bottom: 16px; }
    .form-item { margin-bottom: 14px; }
    .form-item label { display: block; font-size: 13px; color: #666; margin-bottom: 6px; }
    .form-item input, .form-item textarea {
      width: 100%; padding: 6px 10px;
      border: 1px solid #d9d9d9; border-radius: 4px;
      font-size: 13px; box-sizing: border-box;
    }
    .modal-footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
    .btn {
      height: 32px; padding: 0 16px;
      border: 1px solid #d9d9d9; background: #fff;
      border-radius: 4px; cursor: pointer; font-size: 13px;
    }
    .btn-primary { background: #1890ff; color: #fff; border-color: #1890ff; }
  `;

  static properties = {
    mode: { type: String },
    settlement: { type: Object }
  };

  constructor() {
    super();
    this.mode = 'create';
    this.form = { settlement_no: '', carrier: '', vehicle_no: '', driver: '', total_amount: '', evidence: '' };
  }

  firstUpdated() {
    if (this.mode === 'edit' && this.settlement) {
      this.form = {
        carrier: this.settlement.carrier,
        vehicle_no: this.settlement.vehicle_no,
        driver: this.settlement.driver,
        total_amount: this.settlement.total_amount,
        evidence: this.settlement.evidence
      };
    }
  }

  handleInput(e, field) {
    this.form = { ...this.form, [field]: e.target.value };
  }

  handleSubmit() {
    if (this.mode === 'create' && !this.form.settlement_no) {
      alert('请输入结算单号');
      return;
    }
    if (!this.form.carrier) { alert('请输入承运商'); return; }
    if (!this.form.vehicle_no) { alert('请输入车牌号'); return; }
    if (!this.form.driver) { alert('请输入司机'); return; }
    if (!this.form.total_amount) { alert('请输入金额'); return; }
    this.dispatchEvent(new CustomEvent('submit', { detail: { ...this.form, total_amount: Number(this.form.total_amount) } }));
  }

  render() {
    return html`
      <div class="modal-mask" @click=${e => e.target.classList.contains('modal-mask') && this.dispatchEvent(new CustomEvent('cancel'))}>
        <div class="modal">
          <div class="modal-title">${this.mode === 'create' ? '新建运费结算单' : '补正结算单'}</div>
          <div class="form-item">
            <label>结算单号</label>
            <input type="text" .value=${this.form.settlement_no} @input=${e => this.handleInput(e, 'settlement_no')} ?disabled=${this.mode === 'edit'} placeholder="如 YS202506001">
          </div>
          <div class="form-item">
            <label>承运商</label>
            <input type="text" .value=${this.form.carrier} @input=${e => this.handleInput(e, 'carrier')} placeholder="承运商名称">
          </div>
          <div class="form-item">
            <label>车牌号</label>
            <input type="text" .value=${this.form.vehicle_no} @input=${e => this.handleInput(e, 'vehicle_no')} placeholder="车牌号">
          </div>
          <div class="form-item">
            <label>司机</label>
            <input type="text" .value=${this.form.driver} @input=${e => this.handleInput(e, 'driver')} placeholder="司机姓名">
          </div>
          <div class="form-item">
            <label>金额（元）</label>
            <input type="number" .value=${this.form.total_amount} @input=${e => this.handleInput(e, 'total_amount')} placeholder="金额">
          </div>
          <div class="form-item">
            <label>凭证说明</label>
            <input type="text" .value=${this.form.evidence} @input=${e => this.handleInput(e, 'evidence')} placeholder="凭证文件名或说明">
          </div>
          <div class="modal-footer">
            <button class="btn" @click=${() => this.dispatchEvent(new CustomEvent('cancel'))}>取消</button>
            <button class="btn btn-primary" @click=${this.handleSubmit}>确定</button>
          </div>
        </div>
      </div>
    `;
  }
}

class AuditForm extends LitElement {
  static styles = css`
    .modal-mask { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; }
    .modal { background: #fff; border-radius: 6px; width: 420px; max-width: 90vw; padding: 20px; }
    .modal-title { font-size: 16px; font-weight: 500; margin-bottom: 16px; }
    .form-item { margin-bottom: 14px; }
    .form-item label { display: block; font-size: 13px; color: #666; margin-bottom: 6px; }
    .form-item input { width: 100%; padding: 6px 10px; border: 1px solid #d9d9d9; border-radius: 4px; font-size: 13px; box-sizing: border-box; }
    .modal-footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
    .btn { height: 32px; padding: 0 16px; border: 1px solid #d9d9d9; background: #fff; border-radius: 4px; cursor: pointer; font-size: 13px; }
    .btn-success { background: #52c41a; color: #fff; border-color: #52c41a; }
  `;

  static properties = {
    settlement: { type: Object }
  };

  constructor() {
    super();
    this.evidence = '';
  }

  firstUpdated() {
    if (this.settlement?.evidence) {
      this.evidence = this.settlement.evidence;
    }
  }

  handleSubmit() {
    this.dispatchEvent(new CustomEvent('submit', { detail: { evidence: this.evidence } }));
  }

  render() {
    return html`
      <div class="modal-mask" @click=${e => e.target.classList.contains('modal-mask') && this.dispatchEvent(new CustomEvent('cancel'))}>
        <div class="modal">
          <div class="modal-title">审核通过</div>
          <div class="form-item">
            <label>凭证说明</label>
            <input type="text" .value=${this.evidence} @input=${e => this.evidence = e.target.value} placeholder="上传的凭证文件或说明">
          </div>
          <p style="font-size:12px;color:#999;margin-bottom:16px;">结算单号：${this.settlement?.settlement_no}</p>
          <div class="modal-footer">
            <button class="btn" @click=${() => this.dispatchEvent(new CustomEvent('cancel'))}>取消</button>
            <button class="btn btn-success" @click=${this.handleSubmit}>确认通过</button>
          </div>
        </div>
      </div>
    `;
  }
}

class RejectForm extends LitElement {
  static styles = css`
    .modal-mask { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; }
    .modal { background: #fff; border-radius: 6px; width: 420px; max-width: 90vw; padding: 20px; }
    .modal-title { font-size: 16px; font-weight: 500; margin-bottom: 16px; color: #ff4d4f; }
    .form-item { margin-bottom: 14px; }
    .form-item label { display: block; font-size: 13px; color: #666; margin-bottom: 6px; }
    .form-item textarea { width: 100%; padding: 6px 10px; border: 1px solid #d9d9d9; border-radius: 4px; font-size: 13px; box-sizing: border-box; resize: vertical; min-height: 80px; }
    .modal-footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
    .btn { height: 32px; padding: 0 16px; border: 1px solid #d9d9d9; background: #fff; border-radius: 4px; cursor: pointer; font-size: 13px; }
    .btn-danger { background: #ff4d4f; color: #fff; border-color: #ff4d4f; }
  `;

  static properties = {
    settlement: { type: Object }
  };

  constructor() {
    super();
    this.reason = '';
  }

  handleSubmit() {
    if (!this.reason.trim()) {
      alert('请填写驳回原因');
      return;
    }
    this.dispatchEvent(new CustomEvent('submit', { detail: { reason: this.reason } }));
  }

  render() {
    return html`
      <div class="modal-mask" @click=${e => e.target.classList.contains('modal-mask') && this.dispatchEvent(new CustomEvent('cancel'))}>
        <div class="modal">
          <div class="modal-title">驳回结算单</div>
          <div class="form-item">
            <label>驳回原因</label>
            <textarea .value=${this.reason} @input=${e => this.reason = e.target.value} placeholder="请说明驳回原因，如缺少凭证、金额不符等"></textarea>
          </div>
          <p style="font-size:12px;color:#999;">结算单号：${this.settlement?.settlement_no}</p>
          <div class="modal-footer">
            <button class="btn" @click=${() => this.dispatchEvent(new CustomEvent('cancel'))}>取消</button>
            <button class="btn btn-danger" @click=${this.handleSubmit}>确认驳回</button>
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define('settlements-page', SettlementsPage);
customElements.define('settlement-form', SettlementForm);
customElements.define('audit-form', AuditForm);
customElements.define('reject-form', RejectForm);
