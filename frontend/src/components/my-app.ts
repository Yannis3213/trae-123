import { LitElement, html, css, nothing } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import type { PropertyValueMap } from 'lit';
import { apiClient } from '../api-client';
import type { ServiceTicket, User, BatchImport, Status, AuditTrail, CreateTicketRequest, Priority } from '../types';

@customElement('my-app')
export class MyApp extends LitElement {
  @state()
  currentUser: User | null = null;

  @state()
  tickets: ServiceTicket[] = [];

  @state()
  currentTicket: ServiceTicket | null = null;

  @state()
  auditTrail: AuditTrail[] = [];

  @state()
  batches: BatchImport[] = [];

  @state()
  filters: { status?: Status; assigned?: string } = {};

  @state()
  showBatchImport = false;

  @state()
  showBatchDetail: BatchImport | null = null;

  @state()
  showCreateTicket = false;

  @state()
  loading = false;

  @state()
  error: string | null = null;

  @state()
  allUsers: User[] = [];

  @property({ type: Boolean })
  loggedIn = false;

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100vh;
      width: 100%;
      overflow: hidden;
    }

    .navbar {
      background: linear-gradient(135deg, #0f766e 0%, #0d9488 100%);
      color: white;
      padding: 0 24px;
      height: 60px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
      flex-shrink: 0;
      z-index: 10;
    }

    .navbar-brand {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 18px;
      font-weight: 700;
    }

    .navbar-right {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .user-switcher {
      display: flex;
      align-items: center;
      gap: 8px;
      position: relative;
    }

    .user-info {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      background: rgba(255, 255, 255, 0.15);
      border-radius: 8px;
      cursor: pointer;
    }

    .user-info:hover {
      background: rgba(255, 255, 255, 0.25);
    }

    .avatar {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 600;
      font-size: 13px;
    }

    .role-badge {
      padding: 2px 8px;
      background: rgba(255, 255, 255, 0.25);
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
    }

    .logout-btn {
      background: rgba(255, 255, 255, 0.15);
      border: none;
      color: white;
      padding: 6px 12px;
      border-radius: 8px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
    }

    .logout-btn:hover {
      background: rgba(255, 255, 255, 0.25);
    }

    .workspace {
      display: grid;
      grid-template-columns: 1fr 1.2fr 1fr;
      gap: 16px;
      padding: 16px;
      flex: 1;
      overflow: hidden;
      min-height: 0;
    }

    .panel {
      display: flex;
      flex-direction: column;
      background: white;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      overflow: hidden;
      min-height: 0;
    }

    .panel-header {
      padding: 16px 20px;
      border-bottom: 1px solid #f1f5f9;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    }

    .panel-title {
      font-size: 15px;
      font-weight: 600;
      color: #1e293b;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .panel-body {
      flex: 1;
      overflow-y: auto;
      padding: 0;
    }

    .login-container {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 50%, #99f6e4 100%);
    }

    .toast {
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 12px 20px;
      background: white;
      border-radius: 8px;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
      z-index: 9999;
      display: flex;
      align-items: center;
      gap: 10px;
      animation: slideIn 0.3s ease;
    }

    .toast.success {
      border-left: 4px solid #10b981;
    }

    .toast.error {
      border-left: 4px solid #ef4444;
    }

    @keyframes slideIn {
      from {
        transform: translateX(100%);
        opacity: 0;
      }
      to {
        transform: translateX(0);
        opacity: 1;
      }
    }

    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      display: inline-block;
    }

    .spinner {
      display: inline-block;
      width: 20px;
      height: 20px;
      border: 2px solid #e2e8f0;
      border-top-color: #0d9488;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    .filters-row {
      display: flex;
      gap: 8px;
      padding: 12px 20px;
      border-bottom: 1px solid #f1f5f9;
      flex-shrink: 0;
      flex-wrap: wrap;
    }

    .filter-btn {
      padding: 4px 10px;
      border: 1px solid #e2e8f0;
      background: white;
      border-radius: 6px;
      font-size: 12px;
      cursor: pointer;
      color: #64748b;
    }

    .filter-btn.active {
      background: #0d9488;
      color: white;
      border-color: #0d9488;
    }
  `;

  async loadInitialData() {
    this.loading = true;
    try {
      await Promise.all([
        this.loadTickets(),
        this.loadBatches(),
        this.loadUsers(),
      ]);
    } catch (e) {
      this.error = e instanceof Error ? e.message : '加载失败';
    } finally {
      this.loading = false;
    }
  }

  async loadTickets() {
    const params: Record<string, unknown> = {};
    if (this.filters.status) {
      params.status = this.filters.status;
    }
    if (this.currentUser?.role === 'consultant') {
      params.assigned_to = this.currentUser.id;
    }
    return apiClient.getTickets(params as any).then(res => {
      this.tickets = res;
      if (this.currentTicket) {
        const updated = this.tickets.find(t => t.id === this.currentTicket!.id);
        if (updated) {
          this.currentTicket = updated;
        }
      }
    });
  }

  async loadBatches() {
    try {
      this.batches = await apiClient.getBatchImports();
    } catch {
      this.batches = [];
    }
  }

  async loadUsers() {
    try {
      this.allUsers = await apiClient.getUsers();
    } catch {
      this.allUsers = [];
    }
  }

  async handleLogin(e: CustomEvent<{ username: string; password: string }>) {
    try {
      const user = await apiClient.login(e.detail);
      this.currentUser = user;
      this.loggedIn = true;
      this.showToast('登录成功', 'success');
      await this.loadInitialData();
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : '登录失败', 'error');
    }
  }

  handleLogout() {
    this.currentUser = null;
    this.loggedIn = false;
    this.tickets = [];
    this.currentTicket = null;
    this.batches = [];
  }

  async handleSelectTicket(e: CustomEvent<string>) {
    const ticketId = e.detail;
    const ticket = this.tickets.find(t => t.id === ticketId);
    if (ticket) {
      this.currentTicket = ticket;
      try {
        this.auditTrail = await apiClient.getAuditTrail(ticketId);
      } catch {
        this.auditTrail = [];
      }
    }
  }

  async refreshAll() {
    await this.loadTickets();
    await this.loadBatches();
    if (this.currentTicket) {
      try {
        this.currentTicket = await apiClient.getTicket(this.currentTicket.id);
        this.auditTrail = await apiClient.getAuditTrail(this.currentTicket.id);
      } catch {
      }
    }
  }

  async refreshListAndReview() {
    await this.loadTickets();
    await this.loadBatches();
  }

  async handleProcessed(e: CustomEvent<ServiceTicket[]>) {
    this.tickets = e.detail;
    if (this.currentTicket) {
      const updated = this.tickets.find(t => t.id === this.currentTicket!.id);
      if (updated) {
        this.currentTicket = updated;
      }
    }
    await this.loadBatches();
  }

  handleFilterChange(e: CustomEvent<{ status?: Status }>) {
    this.filters = { ...this.filters, ...e.detail };
    this.loadTickets();
  }

  showToast(message: string, type: 'success' | 'error' = 'success') {
    this.dispatchEvent(new CustomEvent('toast', { detail: { message, type } }));
    window.alert(message);
  }

  handleBatchImported() {
    this.showBatchImport = false;
    this.refreshAll();
  }

  async handleCreated(e: CustomEvent<ServiceTicket>) {
    const newTicket = e.detail;
    this.showCreateTicket = false;
    await this.loadTickets();
    if (newTicket && newTicket.id) {
      this.currentTicket = this.tickets.find(t => t.id === newTicket.id) || newTicket;
      this.dispatchEvent(new CustomEvent('select-ticket', { detail: newTicket.id }));
    }
  }

  handleViewBatch(e: CustomEvent<BatchImport>) {
    this.showBatchDetail = e.detail;
  }

  setFilterStatus(status?: Status) {
    this.filters = { ...this.filters, status };
    this.loadTickets();
  }

  renderStatusFilterOptions() {
    const statuses: Array<{ key: Status | undefined; label: string }> = [
      { key: undefined, label: '全部' },
      { key: 'registered', label: '待登记' },
      { key: 'processing', label: '办理中' },
      { key: 'verified', label: '待复核' },
      { key: 'returned', label: '已退回' },
      { key: 'archived', label: '已归档' },
    ];
    return statuses.map((s) => {
      const isActive = this.filters.status === s.key;
      const classes = 'filter-btn ' + (isActive ? 'active' : '');
      return html`
        <button class="${classes}" @click=${() => this.setFilterStatus(s.key)}>${s.label}</button>
      `;
    });
  }

  render() {
    if (!this.loggedIn) {
      return html`
        <div class="login-container">
          <login-form @login=${this.handleLogin}></login-form>
        </div>
      `;
    }

    return html`
      <nav class="navbar">
        <div class="navbar-brand">
          <svg class="icon icon-lg" viewBox="0 0 24 24"><path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path></svg>
          服务工单管理系统
        </div>
        <div class="navbar-right">
          <div class="user-switcher">
            <div class="user-info">
              <div class="avatar">${this.currentUser?.display_name?.[0] || 'U'}</div>
              <div>
                <div style="font-weight: 500; font-size: 13px;">${this.currentUser?.display_name}</div>
                <span class="role-badge">${this.currentUser?.role === 'consultant' ? '顾问' : this.currentUser?.role === 'leader' ? '主管' : '管理员'}</span>
              </div>
            </div>
          </div>
          <button class="logout-btn" @click=${this.handleLogout}>
            <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
            退出
          </button>
        </div>
      </nav>

      <div class="workspace">
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <svg class="icon icon-md" style="color: #0d9488;" viewBox="0 0 24 24"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>
              服务工单登记
              <span class="tag">${this.tickets.length}</span>
            </div>
            <div style="display: flex; gap: 8px;">
              <button class="btn btn-sm btn-secondary" @click=${() => this.showBatchImport = true} title="批量导入">
                <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                批量导入
              </button>
              <button class="btn btn-sm btn-primary" @click=${() => this.showCreateTicket = true}>
                <svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4"></path></svg>
                新建
              </button>
            </div>
          </div>
          <div class="filters-row">
            ${this.renderStatusFilterOptions()}
          </div>
          <div class="panel-body">
            <ticket-list
              .tickets=${this.tickets}
              .currentTicketId=${this.currentTicket?.id}
              .allUsers=${this.allUsers}
              @select-ticket=${this.handleSelectTicket}
              @filter-change=${this.handleFilterChange}
            ></ticket-list>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <svg class="icon icon-md" style="color: #3b82f6;" viewBox="0 0 24 24"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
              过程核验
            </div>
          </div>
          <div class="panel-body">
            <ticket-detail
              .ticket=${this.currentTicket}
              .auditTrail=${this.auditTrail}
              .currentUser=${this.currentUser}
              .allUsers=${this.allUsers}
              @processed=${this.handleProcessed}
              @verify=${() => this.refreshAll()}
              @return=${() => this.refreshAll()}
              @correct=${() => this.refreshAll()}
              @archive=${() => this.refreshAll()}
              @refresh=${() => this.refreshAll()}
            ></ticket-detail>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <svg class="icon icon-md" style="color: #10b981;" viewBox="0 0 24 24"><path d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"></path></svg>
              复核归档
            </div>
          </div>
          <div class="panel-body">
            <review-queue
              .tickets=${this.tickets}
              .batches=${this.batches}
              .currentUser=${this.currentUser}
              .allUsers=${this.allUsers}
              .currentTicketId=${this.currentTicket?.id}
              @select-ticket=${this.handleSelectTicket}
              @view-batch=${this.handleViewBatch}
              @refresh=${() => this.refreshListAndReview()}
            ></review-queue>
          </div>
        </div>
      </div>

      ${this.showBatchImport
        ? html`
            <batch-import
              .open=${this.showBatchImport}
              .currentUser=${this.currentUser}
              .allUsers=${this.allUsers}
              @close=${() => this.showBatchImport = false}
              @imported=${this.handleBatchImported}
            ></batch-import>
          `
        : nothing}

      ${this.showBatchDetail
        ? html`
            <batch-detail
              .open=${true}
              .batch=${this.showBatchDetail}
              .currentUser=${this.currentUser}
              .allUsers=${this.allUsers}
              @close=${() => this.showBatchDetail = null}
              @refreshed=${() => this.refreshAll()}
            ></batch-detail>
          `
        : nothing}

      ${this.showCreateTicket
        ? html`
            <create-ticket-modal
              .open=${this.showCreateTicket}
              .currentUser=${this.currentUser}
              .allUsers=${this.allUsers}
              @close=${() => this.showCreateTicket = false}
              @created=${this.handleCreated}
            ></create-ticket-modal>
          `
        : nothing}
    `;
  }
}

@customElement('create-ticket-modal')
export class CreateTicketModal extends LitElement {
  @property({ type: Object })
  currentUser: User | null = null;

  @property({ type: Array })
  allUsers: User[] = [];

  @property({ type: Boolean })
  open = false;

  @state()
  form = {
    ticket_no: '',
    customer_name: '',
    customer_contact: '',
    service_type: '咨询服务',
    priority: 'medium' as const,
    description: '',
    due_at: '',
    assigned_to: undefined as string | undefined,
  };

  @state()
  submitting = false;

  @state()
  error: string | null = null;

  static styles = css`
    :host { display: contents; }
    .modal-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.5);
      display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 24px;
    }
    .modal {
      background: white; border-radius: 16px; box-shadow: 0 20px 40px rgba(0,0,0,0.2);
      width: 100%; max-width: 560px; max-height: 90vh; display: flex; flex-direction: column; overflow: hidden;
    }
    .modal-header { padding: 20px 24px; border-bottom: 1px solid #f1f5f9; display: flex; align-items: center; justify-content: space-between; }
    .modal-title { font-size: 18px; font-weight: 600; }
    .modal-close { background: none; border: none; cursor: pointer; padding: 4px; border-radius: 6px; color: #94a3b8; display: flex; }
    .modal-close:hover { background: #f1f5f9; color: #1e293b; }
    .modal-body { padding: 24px; overflow-y: auto; flex: 1; }
    .modal-footer { padding: 16px 24px; border-top: 1px solid #f1f5f9; display: flex; justify-content: flex-end; gap: 12px; background: #f8fafc; }
    .form-group { margin-bottom: 16px; }
    .form-label { display: block; margin-bottom: 6px; font-weight: 500; font-size: 13px; color: #1e293b; }
    .form-input, .form-select, .form-textarea {
      width: 100%; padding: 8px 12px; border: 1px solid #e2e8f0; border-radius: 8px;
      background: white; color: #1e293b; font-size: 14px;
    }
    .form-input:focus, .form-select:focus, .form-textarea:focus {
      outline: none; border-color: #0d9488; box-shadow: 0 0 0 3px #ccfbf1;
    }
    .form-textarea { resize: vertical; min-height: 100px; }
    .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .error-text { color: #ef4444; font-size: 13px; margin-top: 8px; }
  `;

  willUpdate(changedProperties: PropertyValueMap<this>) {
    if (changedProperties.has('open') && this.open) {
      this.form = {
        ticket_no: '',
        customer_name: '',
        customer_contact: '',
        service_type: '咨询服务',
        priority: 'medium',
        description: '',
        due_at: '',
        assigned_to: undefined,
      };
      this.error = null;
      this.generateTicketNo();
    }
  }

  async generateTicketNo() {
    try {
      const tickets = await apiClient.getTickets({});
      const maxNo = tickets.reduce((max: number, t: ServiceTicket) => {
        const m = t.ticket_no.match(/^SC(\d{3,})$/);
        if (m) {
          const n = parseInt(m[1], 10);
          return n > max ? n : max;
        }
        return max;
      }, 0);
      const nextNo = `SC${String(maxNo + 1).padStart(3, '0')}`;
      this.form = { ...this.form, ticket_no: nextNo };
    } catch {
      const ts = Date.now().toString().slice(-6);
      this.form = { ...this.form, ticket_no: `SC${ts}` };
    }
  }

  updateForm(field: string, value: unknown) {
    this.form = { ...this.form, [field]: value };
  }

  async handleSubmit() {
    if (!this.form.ticket_no || !this.form.customer_name || !this.form.customer_contact || !this.form.description || !this.form.due_at) {
      this.error = '请填写工单号、客户名称、联系方式、截止时间和问题描述';
      return;
    }
    this.submitting = true;
    this.error = null;
    try {
      const consultantUsers = this.allUsers.filter(u => u.role === 'consultant');
      const payload: CreateTicketRequest = {
        ticket_no: this.form.ticket_no.trim(),
        customer_name: this.form.customer_name.trim(),
        customer_contact: this.form.customer_contact.trim(),
        service_type: this.form.service_type,
        priority: this.form.priority as Priority,
        description: this.form.description.trim(),
        due_at: new Date(this.form.due_at).toISOString(),
        assigned_to: this.form.assigned_to,
        created_by: this.currentUser?.id,
      };
      if (!payload.assigned_to && consultantUsers.length > 0) {
        payload.assigned_to = consultantUsers[0].id;
      }
      const newTicket = await apiClient.createTicket(payload);
      this.dispatchEvent(new CustomEvent('created', { detail: newTicket }));
    } catch (e) {
      this.error = e instanceof Error ? e.message : '创建失败';
    } finally {
      this.submitting = false;
    }
  }

  render() {
    if (!this.open) return nothing;
    const consultantUsers = this.allUsers.filter(u => u.role === 'consultant');
    return html`
      <div class="modal-overlay" @click=${(e: MouseEvent) => { if (e.target === e.currentTarget) this.dispatchEvent(new CustomEvent('close')); }}>
        <div class="modal">
          <div class="modal-header">
            <div class="modal-title">新建服务工单</div>
            <button class="modal-close" @click=${() => this.dispatchEvent(new CustomEvent('close'))}>
              <svg class="icon icon-md" viewBox="0 0 24 24"><path d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
          </div>
          <div class="modal-body">
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">工单编号 *</label>
                <div style="display:flex; gap:8px;">
                  <input class="form-input" style="flex:1;" .value=${this.form.ticket_no} @input=${(e: Event) => this.updateForm('ticket_no', (e.target as HTMLInputElement).value)} placeholder="如 SC008" />
                  <button type="button" class="btn btn-secondary" style="padding:0 12px;" @click=${this.generateTicketNo} title="自动生成">
                    <svg class="icon icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                  </button>
                </div>
              </div>
              <div></div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">客户名称 *</label>
                <input class="form-input" .value=${this.form.customer_name} @input=${(e: Event) => this.updateForm('customer_name', (e.target as HTMLInputElement).value)} placeholder="请输入客户名称" />
              </div>
              <div class="form-group">
                <label class="form-label">联系方式 *</label>
                <input class="form-input" .value=${this.form.customer_contact} @input=${(e: Event) => this.updateForm('customer_contact', (e.target as HTMLInputElement).value)} placeholder="请输入联系方式" />
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">服务类型</label>
                <select class="form-select" .value=${this.form.service_type} @change=${(e: Event) => this.updateForm('service_type', (e.target as HTMLSelectElement).value)}>
                  <option value="咨询服务">咨询服务</option>
                  <option value="技术支持">技术支持</option>
                  <option value="投诉建议">投诉建议</option>
                  <option value="安装调试">安装调试</option>
                  <option value="其他">其他</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">优先级</label>
                <select class="form-select" .value=${this.form.priority} @change=${(e: Event) => this.updateForm('priority', (e.target as HTMLSelectElement).value)}>
                  <option value="low">低</option>
                  <option value="medium">中</option>
                  <option value="high">高</option>
                  <option value="urgent">紧急</option>
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">截止时间 *</label>
                <input type="datetime-local" class="form-input" .value=${this.form.due_at} @input=${(e: Event) => this.updateForm('due_at', (e.target as HTMLInputElement).value)} />
              </div>
              <div class="form-group">
                <label class="form-label">指派顾问</label>
                <select class="form-select" .value=${this.form.assigned_to ?? ''} @change=${(e: Event) => this.updateForm('assigned_to', (e.target as HTMLSelectElement).value || undefined)}>
                  <option value="">自动分配</option>
                  ${consultantUsers.map(u => html`<option value=${u.id}>${u.display_name}</option>`)}
                </select>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">问题描述 *</label>
              <textarea class="form-textarea" .value=${this.form.description} @input=${(e: Event) => this.updateForm('description', (e.target as HTMLTextAreaElement).value)} placeholder="请详细描述客户问题..."></textarea>
            </div>
            ${this.error ? html`<div class="error-text">${this.error}</div>` : nothing}
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" @click=${() => this.dispatchEvent(new CustomEvent('close'))}>取消</button>
            <button class="btn btn-primary" ?disabled=${this.submitting} @click=${this.handleSubmit}>
              ${this.submitting ? '创建中...' : '创建工单'}
            </button>
          </div>
        </div>
      </div>
    `;
  }
}
