import { LitElement, html, css } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';
import { authStore } from '../context/auth-context';
import { orderApi } from '../services/order-api';
import type { ServiceOrderDetail, ProcessRecord, UserRole, AttachmentType, OrderStatus } from '../types';
import { ROLE_LABELS, checkPermission } from '../types';
import { formatDate, formatDateTime } from '../utils/format';

@customElement('order-detail')
export class OrderDetail extends LitElement {
  @state() private currentUser = authStore.getUser();

  @property({ type: Number })
  orderId = 0;

  @state() private order: ServiceOrderDetail | null = null;
  @state() private loading = false;
  @state() private activeTab = 'info';
  @state() private showRejectModal = false;
  @state() private showCorrectModal = false;
  @state() private rejectReason = '';
  @state() private correctContent = '';
  @state() private remark = '';
  @state() private rejectAction = '';
  @state() private uploadLoadingType = '';
  @state() private uploadError = '';

  private tabs = [
    { id: 'info', label: '基本信息' },
    { id: 'process', label: '过程核验' },
    { id: 'review', label: '复核归档' },
    { id: 'records', label: '处理记录' },
    { id: 'attachments', label: '附件证据' },
  ];

  connectedCallback() {
    super.connectedCallback();
    this._unsubscribe = authStore.subscribe(() => {
      this.currentUser = authStore.getUser();
    });
    this.loadOrderDetail();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._unsubscribe) this._unsubscribe();
  }

  private _unsubscribe?: () => void;

  updated(changedProperties: Map<string, unknown>) {
    if (changedProperties.has('orderId') && this.orderId) {
      this.loadOrderDetail();
    }
  }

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

    .back-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: #64748b;
      cursor: pointer;
      font-size: 13px;
      margin-bottom: 12px;
    }

    .back-btn:hover {
      color: #1e3a8a;
    }

    .page-title {
      font-size: 20px;
      font-weight: 600;
      color: #1e293b;
      display: flex;
      align-items: center;
      gap: 12px;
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

    .detail-container {
      display: grid;
      grid-template-columns: 1fr 320px;
      gap: 20px;
    }

    .main-card {
      background: white;
      border-radius: 8px;
      box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);
      overflow: hidden;
    }

    .sidebar-card {
      background: white;
      border-radius: 8px;
      box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);
      overflow: hidden;
    }

    .tabs {
      display: flex;
      border-bottom: 2px solid #e2e8f0;
      padding: 0 20px;
    }

    .tab {
      padding: 14px 16px;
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

    .tab-content {
      padding: 24px;
    }

    .section-title {
      font-size: 14px;
      font-weight: 600;
      color: #1e293b;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .section-title::before {
      content: '';
      width: 3px;
      height: 14px;
      background: #1e3a8a;
      border-radius: 2px;
    }

    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
      margin-bottom: 24px;
    }

    .info-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .info-label {
      font-size: 12px;
      color: #94a3b8;
    }

    .info-value {
      font-size: 13px;
      color: #1e293b;
      font-weight: 500;
    }

    .operation-card {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 20px;
      margin-bottom: 16px;
    }

    .operation-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }

    .operation-title {
      font-size: 14px;
      font-weight: 600;
      color: #1e293b;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .operation-status {
      font-size: 12px;
      color: #64748b;
    }

    .operation-desc {
      font-size: 13px;
      color: #64748b;
      margin-bottom: 16px;
      line-height: 1.6;
    }

    .operation-actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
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

    .btn-danger {
      background: #ef4444;
      color: white;
    }

    .btn-danger:hover {
      opacity: 0.9;
    }

    .btn-warning {
      background: #f59e0b;
      color: white;
    }

    .btn-warning:hover {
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

    .sidebar-section {
      padding: 20px;
      border-bottom: 1px solid #f1f5f9;
    }

    .sidebar-section:last-child {
      border-bottom: none;
    }

    .sidebar-title {
      font-size: 13px;
      font-weight: 600;
      color: #1e293b;
      margin-bottom: 12px;
    }

    .timeline {
      position: relative;
      padding-left: 20px;
    }

    .timeline::before {
      content: '';
      position: absolute;
      left: 6px;
      top: 4px;
      bottom: 0;
      width: 2px;
      background: #e2e8f0;
    }

    .timeline-item {
      position: relative;
      padding-bottom: 16px;
    }

    .timeline-item::before {
      content: '';
      position: absolute;
      left: -20px;
      top: 2px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: white;
      border: 2px solid #3b82f6;
    }

    .timeline-item.done::before {
      background: #10b981;
      border-color: #10b981;
    }

    .timeline-time {
      font-size: 11px;
      color: #94a3b8;
      margin-bottom: 2px;
    }

    .timeline-content {
      font-size: 12px;
      color: #334155;
    }

    .timeline-operator {
      font-weight: 500;
      color: #1e3a8a;
    }

    .record-item {
      padding: 12px;
      background: #f8fafc;
      border-radius: 6px;
      margin-bottom: 10px;
    }

    .record-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
    }

    .record-action {
      font-size: 13px;
      font-weight: 500;
      color: #1e293b;
    }

    .record-time {
      font-size: 12px;
      color: #94a3b8;
    }

    .record-meta {
      font-size: 12px;
      color: #64748b;
      margin-bottom: 4px;
    }

    .record-remark {
      font-size: 12px;
      color: #475569;
      padding: 6px 10px;
      background: white;
      border-radius: 4px;
      border-left: 3px solid #3b82f6;
    }

    .record-item-denied {
      background: #fef2f2 !important;
      border: 1px solid #fecaca !important;
    }

    .attachment-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .attachment-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px;
      background: #f8fafc;
      border-radius: 6px;
    }

    .attachment-icon {
      width: 40px;
      height: 40px;
      background: #dbeafe;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
    }

    .attachment-info {
      flex: 1;
    }

    .attachment-name {
      font-size: 13px;
      font-weight: 500;
      color: #1e293b;
      margin-bottom: 2px;
    }

    .attachment-meta {
      font-size: 12px;
      color: #94a3b8;
    }

    .tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 500;
    }

    .tag-process {
      background: #dbeafe;
      color: #1e40af;
    }

    .tag-satisfaction {
      background: #d1fae5;
      color: #065f46;
    }

    .tag-package {
      background: #fef3c7;
      color: #92400e;
    }

    .upload-area {
      border: 2px dashed #e2e8f0;
      border-radius: 8px;
      padding: 24px;
      text-align: center;
      cursor: pointer;
      transition: all 150ms ease;
      margin-bottom: 16px;
    }

    .upload-area:hover {
      border-color: #3b82f6;
      background: #eff6ff;
    }

    .upload-icon {
      font-size: 32px;
      margin-bottom: 8px;
      opacity: 0.5;
    }

    .upload-text {
      font-size: 13px;
      color: #64748b;
    }

    .upload-hint {
      font-size: 11px;
      color: #94a3b8;
      margin-top: 4px;
    }

    .upload-area.disabled {
      opacity: 0.5;
      cursor: not-allowed;
      position: relative;
    }

    .upload-area.disabled:hover {
      border-color: #e2e8f0;
      background: transparent;
    }

    .upload-area.loading {
      opacity: 0.7;
      pointer-events: none;
    }

    .upload-disabled-mask {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(248, 250, 252, 0.85);
      font-size: 11px;
      color: #dc2626;
      font-weight: 500;
      border-radius: 6px;
    }

    .attachment-actions {
      display: flex;
      align-items: center;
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

    .form-textarea, .form-select {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      font-size: 13px;
      box-sizing: border-box;
    }

    .form-textarea:focus, .form-select:focus {
      outline: none;
      border-color: #3b82f6;
    }

    .form-textarea {
      min-height: 100px;
      resize: vertical;
    }

    .status-step {
      display: flex;
      align-items: center;
      padding: 12px;
      border-radius: 6px;
      margin-bottom: 8px;
    }

    .status-step.active {
      background: #eff6ff;
      border: 1px solid #bfdbfe;
    }

    .status-step.completed {
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
    }

    .status-step.pending {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
    }

    .step-icon {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      font-weight: 600;
      margin-right: 12px;
    }

    .step-icon.active {
      background: #3b82f6;
      color: white;
    }

    .step-icon.completed {
      background: #10b981;
      color: white;
    }

    .step-icon.pending {
      background: #e2e8f0;
      color: #94a3b8;
    }

    .step-info {
      flex: 1;
    }

    .step-title {
      font-size: 13px;
      font-weight: 500;
      color: #1e293b;
    }

    .step-desc {
      font-size: 12px;
      color: #64748b;
    }

    .exception-item {
      padding: 12px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      border-radius: 6px;
      margin-bottom: 10px;
    }

    .exception-header {
      display: flex;
      justify-content: space-between;
      margin-bottom: 6px;
    }

    .exception-type {
      font-size: 12px;
      font-weight: 500;
      color: #991b1b;
    }

    .exception-reporter {
      font-size: 12px;
      color: #64748b;
    }

    .exception-reason {
      font-size: 13px;
      color: #7f1d1d;
    }

    .checkbox-row {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 0;
    }

    .checkbox-label {
      font-size: 13px;
      color: #334155;
    }

    .checkbox-desc {
      font-size: 12px;
      color: #94a3b8;
    }

    .loading {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 48px;
      color: #94a3b8;
    }
  `;

  private async loadOrderDetail() {
    if (!this.orderId) return;
    this.loading = true;
    try {
      this.order = await orderApi.getDetail(this.orderId);
    } catch (err) {
      console.error('Failed to load order detail:', err);
    } finally {
      this.loading = false;
    }
  }

  private goBack() {
    window.location.hash = '#/orders';
  }

  private getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending: '待审核',
      approved: '审核通过',
      synced: '已同步',
    };
    return labels[status] || status;
  }

  private getAttachmentTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      process: '过程证据',
      satisfaction: '满意回访',
      package: '套餐凭证',
    };
    return labels[type] || type;
  }

  private getActionLabel(action: string): string {
    const labels: Record<string, string> = {
      create: '新增',
      submit: '提交审核',
      verify_pass: '核验通过',
      verify_reject: '核验不通过',
      approve_pass: '复核通过',
      approve_reject: '复核不通过',
      correct: '补正',
      update: '编辑',
      upload_process: '上传过程证据',
      upload_satisfaction: '上传满意回访',
      upload_package: '上传套餐凭证',
      permission_denied: '权限拦截',
    };
    return labels[action] || action;
  }

  private getExceptionTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      verify_reject: '核验驳回',
      approve_reject: '复核驳回',
    };
    return labels[type] || type;
  }

  private canVerify(role: UserRole | undefined, status: OrderStatus): boolean {
    return checkPermission(role, 'verify_pass', status);
  }

  private canApprove(role: UserRole | undefined, status: OrderStatus): boolean {
    return checkPermission(role, 'approve_pass', status);
  }

  private canEdit(role: UserRole | undefined, status: OrderStatus): boolean {
    return checkPermission(role, 'update', status);
  }

  private canCorrect(role: UserRole | undefined, status: OrderStatus): boolean {
    return checkPermission(role, 'correct', status);
  }

  private async handleVerifyPass() {
    if (!this.order) return;
    if (confirm('确定要核验通过吗？')) {
      try {
        await orderApi.verifyPass(this.order.id, '', this.currentUser?.name, this.currentUser?.role);
        this.loadOrderDetail();
      } catch (err) {
        alert('操作失败：' + (err as Error).message);
      }
    }
  }

  private openRejectModal(action: string) {
    this.rejectAction = action;
    this.rejectReason = '';
    this.remark = '';
    this.showRejectModal = true;
  }

  private async handleReject() {
    if (!this.order || !this.rejectReason) {
      alert('请填写原因');
      return;
    }
    try {
      if (this.rejectAction === 'verify-reject') {
        await orderApi.verifyReject(this.order.id, this.rejectReason, this.remark, this.currentUser?.name, this.currentUser?.role);
      } else if (this.rejectAction === 'approve-reject') {
        await orderApi.approveReject(this.order.id, this.rejectReason, this.remark, this.currentUser?.name, this.currentUser?.role);
      }
      this.showRejectModal = false;
      this.loadOrderDetail();
    } catch (err) {
      alert('操作失败：' + (err as Error).message);
    }
  }

  private async handleApprovePass() {
    if (!this.order) return;
    if (confirm('确定要复核通过吗？确认后服务单将标记为"已同步"。')) {
      try {
        await orderApi.approvePass(this.order.id, '', this.currentUser?.name, this.currentUser?.role);
        this.loadOrderDetail();
      } catch (err) {
        alert('操作失败：' + (err as Error).message);
      }
    }
  }

  private openCorrectModal() {
    this.correctContent = '';
    this.remark = '';
    this.showCorrectModal = true;
  }

  private async handleCorrect() {
    if (!this.order || !this.correctContent) {
      alert('请填写补正内容');
      return;
    }
    try {
      await orderApi.correct(this.order.id, this.correctContent, this.remark, this.currentUser?.name, this.currentUser?.role);
      this.showCorrectModal = false;
      this.loadOrderDetail();
    } catch (err) {
      alert('操作失败：' + (err as Error).message);
    }
  }

  private canUploadAttachment(role: UserRole | undefined, status: OrderStatus, attType: AttachmentType): boolean {
    return checkPermission(role, `upload_${attType}`, status);
  }

  private handleFileUpload = async (e: Event, type: AttachmentType) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !this.order || !this.currentUser) return;

    if (!this.canUploadAttachment(this.currentUser.role, this.order.status, type)) {
      alert(`当前角色(${ROLE_LABELS[this.currentUser.role]})在状态(${this.getStatusLabel(this.order.status)})下不允许上传${this.getAttachmentTypeLabel(type)}`);
      input.value = '';
      return;
    }

    this.uploadLoadingType = type;
    this.uploadError = '';
    try {
      await orderApi.uploadAttachment(
        this.order.id,
        file,
        type,
        this.currentUser.name,
        this.currentUser.role,
        this.remark || undefined,
      );
      await this.loadOrderDetail();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '未知错误';
      this.uploadError = msg;
      alert('上传失败：' + msg);
    } finally {
      this.uploadLoadingType = '';
      input.value = '';
    }
  };

  private async handleDeleteAttachment(id: number) {
    if (!confirm('确定删除该附件吗？')) return;
    try {
      await orderApi.deleteAttachment(id);
      await this.loadOrderDetail();
    } catch (err) {
      alert('删除失败：' + (err as Error).message);
    }
  }

  private getStepStatus(step: 'register' | 'verify' | 'review', currentStatus: string): 'completed' | 'active' | 'pending' {
    if (step === 'register') {
      return currentStatus === 'pending' || currentStatus === 'approved' || currentStatus === 'synced' ? 'completed' : 'active';
    }
    if (step === 'verify') {
      if (currentStatus === 'synced') return 'completed';
      if (currentStatus === 'approved') return 'completed';
      if (currentStatus === 'pending') return 'active';
      return 'pending';
    }
    if (step === 'review') {
      if (currentStatus === 'synced') return 'completed';
      if (currentStatus === 'approved') return 'active';
      return 'pending';
    }
    return 'pending';
  }

  render() {
    const user = this.currentUser;

    if (this.loading) {
      return html`<div class="loading">加载中...</div>`;
    }

    if (!this.order) {
      return html`<div class="loading">未找到服务单</div>`;
    }

    const order = this.order;
    const stepRegister = this.getStepStatus('register', order.status);
    const stepVerify = this.getStepStatus('verify', order.status);
    const stepReview = this.getStepStatus('review', order.status);

    return html`
      <div class="back-btn" @click=${this.goBack}>
        ← 返回列表
      </div>

      <div class="page-header">
        <h1 class="page-title">
          服务单详情
          <span class="badge badge-${order.status}">${this.getStatusLabel(order.status)}</span>
        </h1>
        <div style="font-size: 14px; color: #64748b;">
          单号：<span style="font-weight: 500; color: #1e3a8a;">${order.order_no}</span>
        </div>
      </div>

      <div class="detail-container">
        <div class="main-card">
          <div class="tabs">
            ${this.tabs.map(
              (tab) => html`
                <div
                  class="tab ${this.activeTab === tab.id ? 'active' : ''}"
                  @click=${() => (this.activeTab = tab.id)}
                >
                  ${tab.label}
                </div>
              `
            )}
          </div>

          <div class="tab-content">
            ${this.activeTab === 'info' ? this.renderInfoTab() : ''}
            ${this.activeTab === 'process' ? this.renderProcessTab() : ''}
            ${this.activeTab === 'review' ? this.renderReviewTab() : ''}
            ${this.activeTab === 'records' ? this.renderRecordsTab() : ''}
            ${this.activeTab === 'attachments' ? this.renderAttachmentsTab() : ''}
          </div>
        </div>

        <div class="sidebar-card">
          <div class="sidebar-section">
            <div class="sidebar-title">流程进度</div>
            <div class="status-step ${stepRegister}">
              <div class="step-icon ${stepRegister}">
                ${stepRegister === 'completed' ? '✓' : '1'}
              </div>
              <div class="step-info">
                <div class="step-title">保养服务单登记</div>
                <div class="step-desc">服务顾问录入基础信息</div>
              </div>
            </div>
            <div class="status-step ${stepVerify}">
              <div class="step-icon ${stepVerify}">
                ${stepVerify === 'completed' ? '✓' : '2'}
              </div>
              <div class="step-info">
                <div class="step-title">过程核验</div>
                <div class="step-desc">维修技师核对过程证据</div>
              </div>
            </div>
            <div class="status-step ${stepReview}">
              <div class="step-icon ${stepReview}">
                ${stepReview === 'completed' ? '✓' : '3'}
              </div>
              <div class="step-info">
                <div class="step-title">复核归档</div>
                <div class="step-desc">售后经理确认满意回访</div>
              </div>
            </div>
          </div>

          <div class="sidebar-section">
            <div class="sidebar-title">基本信息速览</div>
            <div class="info-item" style="margin-bottom: 10px;">
              <div class="info-label">车牌号</div>
              <div class="info-value">${order.plate_number}</div>
            </div>
            <div class="info-item" style="margin-bottom: 10px;">
              <div class="info-label">车主</div>
              <div class="info-value">${order.owner_name}</div>
            </div>
            <div class="info-item" style="margin-bottom: 10px;">
              <div class="info-label">车型</div>
              <div class="info-value">${order.vehicle_model}</div>
            </div>
            <div class="info-item" style="margin-bottom: 10px;">
              <div class="info-label">服务日期</div>
              <div class="info-value">${formatDate(order.service_date)}</div>
            </div>
            <div class="info-item">
              <div class="info-label">来源</div>
              <div class="info-value">${order.source}</div>
            </div>
          </div>

          <div class="sidebar-section">
            <div class="sidebar-title">最新记录</div>
            <div class="timeline">
              ${order.process_records.slice(0, 3).map(
                (record: ProcessRecord) => html`
                  <div class="timeline-item done">
                    <div class="timeline-time">${formatDateTime(record.created_at)}</div>
                    <div class="timeline-content">
                      <span class="timeline-operator">${record.operator}</span>
                      ${this.getActionLabel(record.action)}
                    </div>
                  </div>
                `
              )}
              ${order.process_records.length === 0
                ? html`<div style="font-size: 12px; color: #94a3b8;">暂无处理记录</div>`
                : ''}
            </div>
          </div>
        </div>
      </div>

      <modal-dialog
        ?open=${this.showRejectModal}
        title=${this.rejectAction === 'verify-reject' ? '核验不通过' : '复核不通过'}
        @close=${() => (this.showRejectModal = false)}
        @confirm=${this.handleReject}
      >
        <div class="form-group">
          <label class="form-label">不通过原因 *</label>
          <textarea
            class="form-textarea"
            .value=${this.rejectReason}
            @input=${(e: Event) => (this.rejectReason = (e.target as HTMLTextAreaElement).value)}
            placeholder="请详细说明不通过的原因"
          ></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">备注（可选）</label>
          <textarea
            class="form-textarea"
            .value=${this.remark}
            @input=${(e: Event) => (this.remark = (e.target as HTMLTextAreaElement).value)}
            placeholder="补充说明"
          ></textarea>
        </div>
      </modal-dialog>

      <modal-dialog
        ?open=${this.showCorrectModal}
        title="补正服务单"
        @close=${() => (this.showCorrectModal = false)}
        @confirm=${this.handleCorrect}
      >
        <div class="form-group">
          <label class="form-label">补正内容 *</label>
          <textarea
            class="form-textarea"
            .value=${this.correctContent}
            @input=${(e: Event) => (this.correctContent = (e.target as HTMLTextAreaElement).value)}
            placeholder="请详细说明补正的内容"
          ></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">备注（可选）</label>
          <textarea
            class="form-textarea"
            .value=${this.remark}
            @input=${(e: Event) => (this.remark = (e.target as HTMLTextAreaElement).value)}
            placeholder="补充说明"
          ></textarea>
        </div>
      </modal-dialog>
    `;
  }

  private renderInfoTab() {
    const order = this.order!;
    const user = this.currentUser;

    return html`
      <div class="section-title">保养服务单登记</div>
      <div class="info-grid">
        <div class="info-item">
          <div class="info-label">服务单号</div>
          <div class="info-value">${order.order_no}</div>
        </div>
        <div class="info-item">
          <div class="info-label">服务日期</div>
          <div class="info-value">${formatDate(order.service_date)}</div>
        </div>
        <div class="info-item">
          <div class="info-label">车牌号</div>
          <div class="info-value">${order.plate_number}</div>
        </div>
        <div class="info-item">
          <div class="info-label">车主姓名</div>
          <div class="info-value">${order.owner_name}</div>
        </div>
        <div class="info-item">
          <div class="info-label">联系电话</div>
          <div class="info-value">${order.owner_phone}</div>
        </div>
        <div class="info-item">
          <div class="info-label">车型</div>
          <div class="info-value">${order.vehicle_model}</div>
        </div>
        <div class="info-item">
          <div class="info-label">里程数</div>
          <div class="info-value">${order.mileage} 公里</div>
        </div>
        <div class="info-item">
          <div class="info-label">保养类型</div>
          <div class="info-value">${order.service_type}</div>
        </div>
        <div class="info-item">
          <div class="info-label">套餐名称</div>
          <div class="info-value">${order.package_name || '-'}</div>
        </div>
        <div class="info-item">
          <div class="info-label">数据来源</div>
          <div class="info-value">${order.source}</div>
        </div>
      </div>

      <div class="section-title">保养提醒</div>
      <div class="info-grid">
        <div class="info-item">
          <div class="info-label">提醒ID</div>
          <div class="info-value">${order.reminder_id || '-'}</div>
        </div>
        <div class="info-item">
          <div class="info-label">是否已提醒</div>
          <div class="info-value">${order.reminder_sent ? '✅ 已发送' : '⏳ 未发送'}</div>
        </div>
      </div>

      <div class="section-title">套餐核销</div>
      <div class="info-grid">
        <div class="info-item">
          <div class="info-label">核销状态</div>
          <div class="info-value">${order.package_verified ? '✅ 已核销' : '⏳ 未核销'}</div>
        </div>
        <div class="info-item">
          <div class="info-label">核销人</div>
          <div class="info-value">${order.package_verified ? (user?.name || '-') : '-'}</div>
        </div>
      </div>

      ${this.canCorrect(user?.role || 'service_advisor', order.status)
        ? html`
            <div style="margin-top: 20px;">
              <button class="btn btn-warning" @click=${this.openCorrectModal}>补正服务单</button>
            </div>
          `
        : ''}
    `;
  }

  private renderProcessTab() {
    const order = this.order!;
    const user = this.currentUser;
    const canDo = this.canVerify(user?.role || 'service_advisor', order.status);

    return html`
      <div class="section-title">过程核验</div>
      <div class="operation-card">
        <div class="operation-header">
          <div class="operation-title">🔧 维修技师核验</div>
          <div class="operation-status">
            ${order.status === 'pending' ? '等待核验' : order.status === 'approved' || order.status === 'synced' ? '✅ 已核验' : '未开始'}
          </div>
        </div>
        <div class="operation-desc">
          维修技师需要核对保养项目、上传过程照片、确认保养质量。核验通过后服务单进入"审核通过"状态。
        </div>

        <div class="checkbox-row">
          <input type="checkbox" ?checked=${order.status !== 'pending'} disabled />
          <div>
            <div class="checkbox-label">保养项目核对完成</div>
            <div class="checkbox-desc">确认所有保养项目均已按标准执行</div>
          </div>
        </div>

        <div class="checkbox-row">
          <input type="checkbox" ?checked=${order.attachments.some((a: any) => a.type === 'process')} disabled />
          <div>
            <div class="checkbox-label">过程证据已上传</div>
            <div class="checkbox-desc">上传保养过程照片、检测报告等证据</div>
          </div>
        </div>

        <div class="checkbox-row">
          <input type="checkbox" ?checked=${order.package_verified} disabled />
          <div>
            <div class="checkbox-label">套餐内容核验</div>
            <div class="checkbox-desc">确认套餐包含项目与实际服务一致</div>
          </div>
        </div>

        ${canDo
          ? html`
              <div class="operation-actions" style="margin-top: 16px;">
                <button class="btn btn-success" @click=${this.handleVerifyPass}>核验通过</button>
                <button class="btn btn-danger" @click=${() => this.openRejectModal('verify-reject')}>核验不通过</button>
              </div>
            `
          : ''}
      </div>

      <div style="margin-top: 20px;">
        <div class="section-title">异常记录</div>
        ${order.exception_reasons.length === 0
          ? html`<div style="font-size: 13px; color: #94a3b8; padding: 16px; background: #f8fafc; border-radius: 6px;">暂无异常记录</div>`
          : order.exception_reasons.map(
              (ex: any) => html`
                <div class="exception-item">
                  <div class="exception-header">
                    <span class="exception-type">${this.getExceptionTypeLabel(ex.type)}</span>
                    <span class="exception-reporter">${ex.reporter}${ex.reporter_role ? `(${ROLE_LABELS[ex.reporter_role as UserRole] || ex.reporter_role})` : ''} · ${formatDate(ex.created_at)}</span>
                  </div>
                  <div class="exception-reason">${ex.reason}</div>
                </div>
              `
            )}
      </div>
    `;
  }

  private renderReviewTab() {
    const order = this.order!;
    const user = this.currentUser;
    const canDo = this.canApprove(user?.role || 'service_advisor', order.status);

    return html`
      <div class="section-title">复核归档</div>
      <div class="operation-card">
        <div class="operation-header">
          <div class="operation-title">📋 售后经理复核</div>
          <div class="operation-status">
            ${order.status === 'approved' ? '等待复核' : order.status === 'synced' ? '✅ 已复核' : '未开始'}
          </div>
        </div>
        <div class="operation-desc">
          售后经理需要核对满意回访证据、确认客户满意度、复核全部流程。复核通过后服务单标记为"已同步"并归档。
        </div>

        <div class="checkbox-row">
          <input type="checkbox" ?checked=${order.satisfaction_followed} disabled />
          <div>
            <div class="checkbox-label">满意回访已完成</div>
            <div class="checkbox-desc">已完成客户满意回访并记录结果</div>
          </div>
        </div>

        <div class="checkbox-row">
          <input type="checkbox" ?checked=${order.attachments.some((a: any) => a.type === 'satisfaction')} disabled />
          <div>
            <div class="checkbox-label">回访证据已上传</div>
            <div class="checkbox-desc">上传回访录音、截图或记录等证据</div>
          </div>
        </div>

        <div class="checkbox-row">
          <input type="checkbox" ?checked=${order.status === 'synced'} disabled />
          <div>
            <div class="checkbox-label">流程复核完成</div>
            <div class="checkbox-desc">所有环节均已确认，服务单可归档</div>
          </div>
        </div>

        ${canDo
          ? html`
              <div class="operation-actions" style="margin-top: 16px;">
                <button class="btn btn-success" @click=${this.handleApprovePass}>复核通过 · 标记已同步</button>
                <button class="btn btn-danger" @click=${() => this.openRejectModal('approve-reject')}>复核不通过</button>
              </div>
            `
          : ''}
      </div>

      <div style="margin-top: 20px;">
        <div class="section-title">满意回访</div>
        <div class="info-grid">
          <div class="info-item">
            <div class="info-label">回访状态</div>
            <div class="info-value">${order.satisfaction_followed ? '✅ 已完成' : '⏳ 待回访'}</div>
          </div>
          <div class="info-item">
            <div class="info-label">回访证据</div>
            <div class="info-value">${order.satisfaction_evidence || '-'}</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderRecordsTab() {
    const order = this.order!;

    return html`
      <div class="section-title">处理记录</div>
      ${order.process_records.length === 0
        ? html`<div style="font-size: 13px; color: #94a3b8; padding: 16px; background: #f8fafc; border-radius: 6px;">暂无处理记录</div>`
        : order.process_records.map(
            (record: ProcessRecord) => html`
              <div class="record-item ${record.action === 'permission_denied' ? 'record-item-denied' : ''}">
                  <div class="record-header">
                    <span class="record-action" style="${record.action === 'permission_denied' ? 'color: #dc2626;' : ''}">${this.getActionLabel(record.action)}</span>
                    <span class="record-time">${formatDateTime(record.created_at)}</span>
                  </div>
                  <div class="record-meta">
                    操作人：${record.operator}（${ROLE_LABELS[record.operator_role as keyof typeof ROLE_LABELS] || record.operator_role}）
                    ${record.from_status && record.to_status
                      ? html`· 状态：${this.getStatusLabel(record.from_status)} → ${this.getStatusLabel(record.to_status)}`
                      : ''}
                  </div>
                  ${record.remark ? html`<div class="record-remark" style="${record.action === 'permission_denied' ? 'border-left-color: #dc2626;' : ''}">${record.remark}</div>` : ''}
                </div>
            `
          )}

      <div style="margin-top: 24px;">
        <div class="section-title">审计备注</div>
        ${order.audit_notes.length === 0
          ? html`<div style="font-size: 13px; color: #94a3b8; padding: 16px; background: #f8fafc; border-radius: 6px;">暂无审计备注</div>`
          : order.audit_notes.map(
              (note: any) => html`
                <div class="record-item">
                  <div class="record-header">
                    <span class="record-action">备注</span>
                    <span class="record-time">${formatDateTime(note.created_at)}</span>
                  </div>
                  <div class="record-meta">
                    ${note.author}${note.author_role ? `（${ROLE_LABELS[note.author_role as UserRole] || note.author_role}）` : ''}
                  </div>
                  <div class="record-remark">${note.content}</div>
                </div>
              `
            )}
      </div>
    `;
  }

  private renderAttachmentsTab() {
    const order = this.order!;
    const user = this.currentUser;
    const status = order.status;

    const canUploadProcess = this.canUploadAttachment(user?.role, status, 'process');
    const canUploadSatisfaction = this.canUploadAttachment(user?.role, status, 'satisfaction');
    const canUploadPackage = this.canUploadAttachment(user?.role, status, 'package');

    return html`
      ${this.uploadError
        ? html`<div style="background: #fef2f2; color: #b91c1c; padding: 10px 12px; border-radius: 6px; margin-bottom: 16px; font-size: 13px;">
            ${this.uploadError}
          </div>`
        : ''}

      ${status === 'approved'
        ? html`<div style="background: #fef3c7; color: #92400e; padding: 10px 12px; border-radius: 6px; margin-bottom: 16px; font-size: 13px;">
            ⚠️ 复核通过前需上传<span style="font-weight: 600;">满意回访证据</span>，否则将无法复核归档
          </div>`
        : ''}

      <div class="section-title">上传附件</div>
      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px;">
        <label class="upload-area ${canUploadProcess ? '' : 'disabled'} ${this.uploadLoadingType === 'process' ? 'loading' : ''}" style="margin: 0;">
          ${!canUploadProcess
            ? html`<div class="upload-disabled-mask">当前角色/状态下不可上传</div>`
            : ''}
          <input type="file" style="display: none;" @change=${(e: Event) => this.handleFileUpload(e, 'process')} accept="image/*,.pdf" ?disabled=${!canUploadProcess} />
          <div class="upload-icon">${this.uploadLoadingType === 'process' ? '⏳' : '📷'}</div>
          <div class="upload-text">上传过程证据</div>
          <div class="upload-hint">维修技师/售后经理</div>
        </label>
        <label class="upload-area ${canUploadSatisfaction ? '' : 'disabled'} ${this.uploadLoadingType === 'satisfaction' ? 'loading' : ''}" style="margin: 0;">
          ${!canUploadSatisfaction
            ? html`<div class="upload-disabled-mask">当前角色/状态下不可上传</div>`
            : ''}
          <input type="file" style="display: none;" @change=${(e: Event) => this.handleFileUpload(e, 'satisfaction')} accept="image/*,.pdf,.mp3,.m4a,.wav" ?disabled=${!canUploadSatisfaction} />
          <div class="upload-icon">${this.uploadLoadingType === 'satisfaction' ? '⏳' : '😊'}</div>
          <div class="upload-text">上传回访证据</div>
          <div class="upload-hint">售后经理（必填）</div>
        </label>
        <label class="upload-area ${canUploadPackage ? '' : 'disabled'} ${this.uploadLoadingType === 'package' ? 'loading' : ''}" style="margin: 0;">
          ${!canUploadPackage
            ? html`<div class="upload-disabled-mask">当前角色/状态下不可上传</div>`
            : ''}
          <input type="file" style="display: none;" @change=${(e: Event) => this.handleFileUpload(e, 'package')} accept="image/*,.pdf" ?disabled=${!canUploadPackage} />
          <div class="upload-icon">${this.uploadLoadingType === 'package' ? '⏳' : '🎫'}</div>
          <div class="upload-text">上传套餐凭证</div>
          <div class="upload-hint">维修技师/售后经理</div>
        </label>
      </div>

      <div class="section-title">附件列表 (${order.attachments.length})</div>
      <div class="attachment-list">
        ${order.attachments.length === 0
          ? html`<div style="font-size: 13px; color: #94a3b8; padding: 16px; background: #f8fafc; border-radius: 6px;">暂无附件</div>`
          : order.attachments.map(
              (att: any) => html`
                <div class="attachment-item">
                  <div class="attachment-icon">${this.isImageFile(att.name) ? '🖼️' : this.isAudioFile(att.name) ? '🎵' : '📄'}</div>
                  <div class="attachment-info">
                    <div class="attachment-name">${att.name}</div>
                    <div class="attachment-meta">
                      <span class="tag tag-${att.type}">${this.getAttachmentTypeLabel(att.type)}</span>
                      · ${this.formatFileSize(att.file_size)} · ${att.uploader}${att.uploader_role ? `(${ROLE_LABELS[att.uploader_role as UserRole] || att.uploader_role})` : ''} · ${formatDateTime(att.created_at)}
                    </div>
                  </div>
                  ${order.status !== 'synced'
                    ? html`
                        <div class="attachment-actions">
                          <button class="btn btn-danger btn-sm" @click=${() => this.handleDeleteAttachment(att.id)}>
                            删除
                          </button>
                        </div>
                      `
                    : ''}
                </div>
              `
            )}
      </div>
    `;
  }

  private isImageFile(name: string): boolean {
    return /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(name);
  }

  private isAudioFile(name: string): boolean {
    return /\.(mp3|m4a|wav|aac|flac)$/i.test(name);
  }

  private formatFileSize(sizeStr: string): string {
    const n = parseInt(sizeStr) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(2)} MB`;
  }
}
