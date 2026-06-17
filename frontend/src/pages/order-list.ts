import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { authStore } from '../context/auth-context';
import { orderApi } from '../services/order-api';
import type { ServiceOrder, OrderStatus, UserRole } from '../types';
import { ROLE_LABELS, checkPermission } from '../types';
import { formatDate, debounce } from '../utils/format';

@customElement('order-list')
export class OrderList extends LitElement {
  @state() private currentUser = authStore.getUser();
  @state() private orders: ServiceOrder[] = [];
  @state() private total = 0;
  @state() private page = 1;
  @state() private pageSize = 10;
  @state() private statusFilter = '';
  @state() private searchKeyword = '';
  @state() private loading = false;
  @state() private selectedIds: number[] = [];
  @state() private showNewModal = false;
  @state() private showBatchModal = false;
  @state() private batchAction = '';
  @state() private batchRemark = '';

  private statusTabs = [
    { value: '', label: '全部' },
    { value: 'pending', label: '待审核' },
    { value: 'approved', label: '审核通过' },
    { value: 'synced', label: '已同步' },
  ];

  private newForm = {
    order_no: '',
    plate_number: '',
    owner_name: '',
    owner_phone: '',
    vehicle_model: '',
    mileage: '',
    service_type: '',
    package_name: '',
    service_date: '',
  };

  connectedCallback() {
    super.connectedCallback();
    this._unsubscribe = authStore.subscribe(() => {
      this.currentUser = authStore.getUser();
    });
    this.loadOrders();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._unsubscribe) this._unsubscribe();
  }

  private _unsubscribe?: () => void;

  static styles = css`
    :host {
      display: block;
    }

    .page-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 20px;
    }

    .page-title {
      font-size: 20px;
      font-weight: 600;
      color: #1e293b;
    }

    .toolbar {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
      flex-wrap: wrap;
    }

    .search-input {
      flex: 1;
      min-width: 200px;
      max-width: 300px;
      padding: 8px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      font-size: 13px;
    }

    .search-input:focus {
      outline: none;
      border-color: #3b82f6;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 150ms ease;
    }

    .btn-primary {
      background: #1e3a8a;
      color: white;
    }

    .btn-primary:hover {
      background: #1e40af;
    }

    .btn-secondary {
      background: white;
      color: #1e293b;
      border-color: #e2e8f0;
    }

    .btn-secondary:hover {
      background: #f1f5f9;
    }

    .btn-success {
      background: #10b981;
      color: white;
    }

    .btn-success:hover {
      opacity: 0.9;
    }

    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .btn-sm {
      padding: 4px 10px;
      font-size: 12px;
    }

    .tabs {
      display: flex;
      gap: 0;
      border-bottom: 2px solid #e2e8f0;
      margin-bottom: 16px;
    }

    .tab {
      padding: 10px 20px;
      font-size: 13px;
      font-weight: 500;
      color: #64748b;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      margin-bottom: -2px;
      transition: all 150ms ease;
    }

    .tab:hover {
      color: #1e293b;
    }

    .tab.active {
      color: #1e3a8a;
      border-bottom-color: #1e3a8a;
    }

    .table-container {
      background: white;
      border-radius: 8px;
      box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);
      overflow: hidden;
    }

    table {
      width: 100%;
      border-collapse: collapse;
    }

    th {
      text-align: left;
      padding: 12px 16px;
      font-size: 12px;
      font-weight: 600;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      border-bottom: 2px solid #e2e8f0;
      background: #f8fafc;
    }

    td {
      padding: 12px 16px;
      font-size: 13px;
      border-bottom: 1px solid #f1f5f9;
    }

    tr:hover td {
      background: #f8fafc;
    }

    .order-no {
      font-weight: 500;
      color: #1e3a8a;
      cursor: pointer;
    }

    .order-no:hover {
      text-decoration: underline;
    }

    .plate-number {
      font-family: monospace;
      background: #f1f5f9;
      padding: 2px 8px;
      border-radius: 4px;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 10px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 500;
    }

    .badge-pending {
      background: #fef3c7;
      color: #92400e;
    }

    .badge-approved {
      background: #dbeafe;
      color: #1e40af;
    }

    .badge-synced {
      background: #d1fae5;
      color: #065f46;
    }

    .pagination {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px;
      border-top: 1px solid #f1f5f9;
    }

    .pagination-info {
      font-size: 13px;
      color: #64748b;
    }

    .pagination-buttons {
      display: flex;
      gap: 8px;
    }

    .page-btn {
      padding: 6px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      background: white;
      font-size: 12px;
      cursor: pointer;
    }

    .page-btn:hover {
      background: #f1f5f9;
    }

    .page-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .checkbox {
      width: 16px;
      height: 16px;
      cursor: pointer;
    }

    .actions-cell {
      display: flex;
      gap: 8px;
    }

    .form-group {
      margin-bottom: 16px;
    }

    .form-label {
      display: block;
      margin-bottom: 6px;
      font-size: 13px;
      font-weight: 500;
      color: #374151;
    }

    .form-input, .form-select, .form-textarea {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      font-size: 13px;
      box-sizing: border-box;
    }

    .form-input:focus, .form-select:focus, .form-textarea:focus {
      outline: none;
      border-color: #3b82f6;
    }

    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }

    .empty-state {
      text-align: center;
      padding: 48px;
      color: #94a3b8;
    }

    .empty-icon {
      font-size: 48px;
      margin-bottom: 12px;
      opacity: 0.5;
    }

    .batch-bar {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 8px;
      margin-bottom: 16px;
    }

    .batch-info {
      flex: 1;
      font-size: 13px;
      color: #1e40af;
    }
  `;

  private async loadOrders() {
    this.loading = true;
    try {
      const response = await orderApi.getList({
        status: this.statusFilter,
        search: this.searchKeyword,
        page: this.page,
        page_size: this.pageSize,
      });
      this.orders = response.list;
      this.total = response.total;
    } catch (err) {
      console.error('Failed to load orders:', err);
    } finally {
      this.loading = false;
    }
  }

  private handleSearch = debounce((e: Event) => {
    this.searchKeyword = (e.target as HTMLInputElement).value;
    this.page = 1;
    this.loadOrders();
  }, 300);

  private handleStatusChange(status: string) {
    this.statusFilter = status;
    this.page = 1;
    this.selectedIds = [];
    this.loadOrders();
  }

  private handlePageChange(delta: number) {
    this.page += delta;
    this.selectedIds = [];
    this.loadOrders();
  }

  private toggleSelectAll() {
    if (this.selectedIds.length === this.orders.length) {
      this.selectedIds = [];
    } else {
      this.selectedIds = this.orders.map((o) => o.id);
    }
  }

  private toggleSelect(id: number) {
    if (this.selectedIds.includes(id)) {
      this.selectedIds = this.selectedIds.filter((i) => i !== id);
    } else {
      this.selectedIds = [...this.selectedIds, id];
    }
  }

  private goToDetail(id: number) {
    window.location.hash = `#/orders/${id}`;
  }

  private getVisibleActions(role: UserRole, status: OrderStatus): { label: string; action: string; type: string }[] {
    const actions: { label: string; action: string; type: string }[] = [];

    if (checkPermission(role, 'update', status) || checkPermission(role, 'correct', status)) {
      if (status === 'pending' || status === 'approved') {
        actions.push({ label: '编辑', action: 'edit', type: 'secondary' });
        actions.push({ label: '补正', action: 'correct', type: 'warning' });
      }
    }

    if (checkPermission(role, 'verify_pass', status)) {
      actions.push({ label: '核验通过', action: 'verify-pass', type: 'success' });
      actions.push({ label: '核验不通过', action: 'verify-reject', type: 'danger' });
    }

    if (checkPermission(role, 'approve_pass', status)) {
      actions.push({ label: '复核通过', action: 'approve-pass', type: 'success' });
      actions.push({ label: '复核不通过', action: 'approve-reject', type: 'danger' });
    }

    return actions;
  }

  private async handleAction(order: ServiceOrder, action: string) {
    if (action === 'edit') {
      this.newForm = {
        order_no: order.order_no,
        plate_number: order.plate_number,
        owner_name: order.owner_name,
        owner_phone: order.owner_phone,
        vehicle_model: order.vehicle_model,
        mileage: order.mileage,
        service_type: order.service_type,
        package_name: order.package_name,
        service_date: formatDate(order.service_date),
      };
      this.showNewModal = true;
      return;
    }

    if (action === 'verify-pass') {
      if (confirm('确定要核验通过吗？')) {
        await orderApi.verifyPass(order.id, '', this.currentUser?.name, this.currentUser?.role);
        this.loadOrders();
      }
      return;
    }

    if (action === 'verify-reject') {
      const reason = prompt('请输入核验不通过的原因：');
      if (reason) {
        await orderApi.verifyReject(order.id, reason, '', this.currentUser?.name, this.currentUser?.role);
        this.loadOrders();
      }
      return;
    }

    if (action === 'approve-pass') {
      if (confirm('确定要复核通过吗？')) {
        await orderApi.approvePass(order.id, '', this.currentUser?.name, this.currentUser?.role);
        this.loadOrders();
      }
      return;
    }

    if (action === 'approve-reject') {
      const reason = prompt('请输入复核不通过的原因：');
      if (reason) {
        await orderApi.approveReject(order.id, reason, '', this.currentUser?.name, this.currentUser?.role);
        this.loadOrders();
      }
      return;
    }

    if (action === 'correct') {
      const content = prompt('请输入补正内容：');
      if (content) {
        await orderApi.correct(order.id, content, '', this.currentUser?.name, this.currentUser?.role);
        this.loadOrders();
      }
      return;
    }
  }

  private openNewModal() {
    this.newForm = {
      order_no: '',
      plate_number: '',
      owner_name: '',
      owner_phone: '',
      vehicle_model: '',
      mileage: '',
      service_type: '',
      package_name: '',
      service_date: new Date().toISOString().split('T')[0],
    };
    this.showNewModal = true;
  }

  private async handleCreateOrder() {
    try {
      await orderApi.create(
        {
          ...this.newForm,
          reminder_sent: false,
          package_verified: false,
          satisfaction_followed: false,
          source: '手工录入',
        } as Partial<ServiceOrder>,
        this.currentUser?.name,
        this.currentUser?.role,
      );
      this.showNewModal = false;
      this.loadOrders();
    } catch (err) {
      alert('创建失败：' + (err as Error).message);
    }
  }

  private openBatchModal(action: string) {
    this.batchAction = action;
    this.batchRemark = '';
    this.showBatchModal = true;
  }

  private async handleBatchAction() {
    try {
      const result = await orderApi.batchAction(
        this.selectedIds, this.batchAction, this.batchRemark,
        this.currentUser?.name, this.currentUser?.role
      );
      alert(`批量操作完成：成功 ${result.success_count} 条，失败 ${result.fail_count} 条`);
      this.showBatchModal = false;
      this.selectedIds = [];
      this.loadOrders();
    } catch (err) {
      alert('批量操作失败：' + (err as Error).message);
    }
  }

  private canBatchApprove(): boolean {
    if (!this.currentUser || this.selectedIds.length === 0) return false;
    const role = this.currentUser.role;
    if (role === 'technician') {
      return this.orders.some((o) => checkPermission(role, 'verify_pass', o.status as OrderStatus) && this.selectedIds.includes(o.id));
    }
    if (role === 'aftersales_manager') {
      return this.orders.some((o) => checkPermission(role, 'approve_pass', o.status as OrderStatus) && this.selectedIds.includes(o.id));
    }
    return false;
  }

  render() {
    const user = this.currentUser;

    return html`
      <div class="page-header">
        <h1 class="page-title">保养服务单列表</h1>
        <div style="display: flex; gap: 8px;">
          ${user?.role === 'service_advisor'
            ? html`<button class="btn btn-primary" @click=${this.openNewModal}>+ 新增服务单</button>`
            : ''}
        </div>
      </div>

      <div class="tabs">
        ${this.statusTabs.map(
          (tab) => html`
            <div
              class="tab ${this.statusFilter === tab.value ? 'active' : ''}"
              @click=${() => this.handleStatusChange(tab.value)}
            >
              ${tab.label}
            </div>
          `
        )}
      </div>

      <div class="toolbar">
        <input
          type="text"
          class="search-input"
          placeholder="搜索服务单号、车牌、车主..."
          .value=${this.searchKeyword}
          @input=${this.handleSearch}
        />
        <div style="flex: 1;"></div>
        ${this.selectedIds.length > 0
          ? html`
              <span style="font-size: 13px; color: #64748b;">
                已选择 ${this.selectedIds.length} 项
              </span>
              ${user?.role === 'technician' && this.canBatchApprove()
                ? html`<button class="btn btn-success btn-sm" @click=${() => this.openBatchModal('verify-pass')}>批量核验通过</button>`
                : ''}
              ${user?.role === 'aftersales_manager' && this.canBatchApprove()
                ? html`<button class="btn btn-success btn-sm" @click=${() => this.openBatchModal('approve-pass')}>批量复核通过</button>`
                : ''}
            `
          : ''}
      </div>

      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th style="width: 40px;">
                <input
                  type="checkbox"
                  class="checkbox"
                  ?checked=${this.selectedIds.length === this.orders.length && this.orders.length > 0}
                  @change=${this.toggleSelectAll}
                />
              </th>
              <th>服务单号</th>
              <th>车牌号</th>
              <th>车主</th>
              <th>车型</th>
              <th>保养类型</th>
              <th>套餐</th>
              <th>服务日期</th>
              <th>状态</th>
              <th style="width: 200px;">操作</th>
            </tr>
          </thead>
          <tbody>
            ${this.orders.length === 0
              ? html`
                  <tr>
                    <td colspan="10">
                      <div class="empty-state">
                        <div class="empty-icon">📋</div>
                        <div>暂无服务单数据</div>
                      </div>
                    </td>
                  </tr>
                `
              : this.orders.map(
                  (order) => html`
                    <tr>
                      <td>
                        <input
                          type="checkbox"
                          class="checkbox"
                          ?checked=${this.selectedIds.includes(order.id)}
                          @change=${() => this.toggleSelect(order.id)}
                        />
                      </td>
                      <td>
                        <span class="order-no" @click=${() => this.goToDetail(order.id)}>
                          ${order.order_no}
                        </span>
                      </td>
                      <td><span class="plate-number">${order.plate_number}</span></td>
                      <td>${order.owner_name}</td>
                      <td>${order.vehicle_model}</td>
                      <td>${order.service_type}</td>
                      <td>${order.package_name || '-'}</td>
                      <td>${formatDate(order.service_date)}</td>
                      <td><span class="badge badge-${order.status}">${this.getStatusLabel(order.status)}</span></td>
                      <td>
                        <div class="actions-cell">
                          <button class="btn btn-secondary btn-sm" @click=${() => this.goToDetail(order.id)}>
                            详情
                          </button>
                          ${user
                            ? this.getVisibleActions(user.role, order.status).map(
                                (act) => html`
                                  <button
                                    class="btn btn-${act.type === 'secondary' ? 'secondary' : act.type === 'success' ? 'success' : 'danger'} btn-sm"
                                    @click=${() => this.handleAction(order, act.action)}
                                  >
                                    ${act.label}
                                  </button>
                                `
                              )
                            : ''}
                        </div>
                      </td>
                    </tr>
                  `
                )}
          </tbody>
        </table>

        <div class="pagination">
          <div class="pagination-info">
            共 ${this.total} 条，第 ${this.page} / ${Math.ceil(this.total / this.pageSize) || 1} 页
          </div>
          <div class="pagination-buttons">
            <button class="page-btn" ?disabled=${this.page <= 1} @click=${() => this.handlePageChange(-1)}>
              上一页
            </button>
            <button
              class="page-btn"
              ?disabled=${this.page >= Math.ceil(this.total / this.pageSize)}
              @click=${() => this.handlePageChange(1)}
            >
              下一页
            </button>
          </div>
        </div>
      </div>

      <modal-dialog ?open=${this.showNewModal} title="新增保养服务单" @close=${() => (this.showNewModal = false)} @confirm=${this.handleCreateOrder}>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">服务单号</label>
            <input
              type="text"
              class="form-input"
              .value=${this.newForm.order_no}
              @input=${(e: Event) => (this.newForm.order_no = (e.target as HTMLInputElement).value)}
              placeholder="自动生成或手动输入"
            />
          </div>
          <div class="form-group">
            <label class="form-label">车牌号</label>
            <input
              type="text"
              class="form-input"
              .value=${this.newForm.plate_number}
              @input=${(e: Event) => (this.newForm.plate_number = (e.target as HTMLInputElement).value)}
              placeholder="如：京A12345"
            />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">车主姓名</label>
            <input
              type="text"
              class="form-input"
              .value=${this.newForm.owner_name}
              @input=${(e: Event) => (this.newForm.owner_name = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="form-group">
            <label class="form-label">联系电话</label>
            <input
              type="text"
              class="form-input"
              .value=${this.newForm.owner_phone}
              @input=${(e: Event) => (this.newForm.owner_phone = (e.target as HTMLInputElement).value)}
            />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">车型</label>
            <input
              type="text"
              class="form-input"
              .value=${this.newForm.vehicle_model}
              @input=${(e: Event) => (this.newForm.vehicle_model = (e.target as HTMLInputElement).value)}
            />
          </div>
          <div class="form-group">
            <label class="form-label">里程数</label>
            <input
              type="text"
              class="form-input"
              .value=${this.newForm.mileage}
              @input=${(e: Event) => (this.newForm.mileage = (e.target as HTMLInputElement).value)}
              placeholder="公里"
            />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">保养类型</label>
            <select
              class="form-select"
              .value=${this.newForm.service_type}
              @change=${(e: Event) => (this.newForm.service_type = (e.target as HTMLSelectElement).value)}
            >
              <option value="">请选择</option>
              <option value="小保养">小保养</option>
              <option value="大保养">大保养</option>
              <option value="常规检查">常规检查</option>
              <option value="套餐保养">套餐保养</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">服务日期</label>
            <input
              type="date"
              class="form-input"
              .value=${this.newForm.service_date}
              @input=${(e: Event) => (this.newForm.service_date = (e.target as HTMLInputElement).value)}
            />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">套餐名称</label>
          <input
            type="text"
            class="form-input"
            .value=${this.newForm.package_name}
            @input=${(e: Event) => (this.newForm.package_name = (e.target as HTMLInputElement).value)}
            placeholder="如有套餐请填写"
          />
        </div>
      </modal-dialog>

      <modal-dialog ?open=${this.showBatchModal} title="批量操作" @close=${() => (this.showBatchModal = false)} @confirm=${this.handleBatchAction}>
        <p style="margin-bottom: 16px; font-size: 13px;">
          确定对选中的 <strong>${this.selectedIds.length}</strong> 条服务单执行批量操作吗？
        </p>
        <div class="form-group">
          <label class="form-label">备注（可选）</label>
          <textarea
            class="form-textarea"
            .value=${this.batchRemark}
            @input=${(e: Event) => (this.batchRemark = (e.target as HTMLTextAreaElement).value)}
            placeholder="请输入备注信息"
          ></textarea>
        </div>
      </modal-dialog>
    `;
  }

  private getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending: '待审核',
      approved: '审核通过',
      synced: '已同步',
    };
    return labels[status] || status;
  }
}
