import { LitElement, html, css } from 'lit';
import { getMaintenanceOrder, submitOrder, returnOrder, getAuditLogs, getProcessingRecords, listAttachments, createAttachment } from '../utils/api.js';

export class OrderDetail extends LitElement {
  static styles = css`
    .detail-wrapper {
      display: flex;
      flex-direction: column;
      height: 100%;
    }

    .detail-header {
      padding: 20px 24px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .detail-title {
      font-size: 18px;
      font-weight: 600;
    }

    .close-btn {
      background: none;
      color: #999;
      font-size: 24px;
      padding: 0;
      width: 32px;
      height: 32px;
      line-height: 1;
      cursor: pointer;
    }

    .close-btn:hover {
      color: #333;
    }

    .detail-body {
      flex: 1;
      overflow-y: auto;
      padding: 20px 24px;
    }

    .info-section {
      margin-bottom: 24px;
    }

    .info-section h3 {
      font-size: 15px;
      margin-bottom: 12px;
      color: #333;
      border-left: 3px solid #1890ff;
      padding-left: 10px;
    }

    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px 20px;
    }

    .info-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .info-label {
      font-size: 12px;
      color: #999;
    }

    .info-value {
      font-size: 14px;
      color: #333;
    }

    .phase-tabs {
      display: flex;
      margin-bottom: 20px;
      border-bottom: 2px solid #f0f0f0;
    }

    .phase-tab {
      flex: 1;
      padding: 12px 16px;
      text-align: center;
      cursor: pointer;
      font-size: 13px;
      position: relative;
      transition: color 0.3s;
    }

    .phase-tab.active {
      color: #1890ff;
      font-weight: 500;
    }

    .phase-tab.active::after {
      content: '';
      position: absolute;
      bottom: -2px;
      left: 0;
      right: 0;
      height: 2px;
      background: #1890ff;
    }

    .phase-tab.done {
      color: #52c41a;
    }

    .phase-tab .step-number {
      display: inline-block;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #e6f7ff;
      color: #1890ff;
      font-size: 12px;
      line-height: 20px;
      margin-right: 6px;
    }

    .phase-tab.done .step-number {
      background: #f6ffed;
      color: #52c41a;
    }

    .phase-content {
      background: #fafafa;
      border-radius: 8px;
      padding: 16px;
      margin-bottom: 20px;
    }

    .phase-content h4 {
      font-size: 14px;
      margin-bottom: 12px;
      color: #333;
    }

    .attachment-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .attachment-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 12px;
      background: #fff;
      border: 1px solid #e8e8e8;
      border-radius: 6px;
    }

    .attachment-icon {
      font-size: 20px;
    }

    .attachment-info {
      flex: 1;
    }

    .attachment-name {
      font-size: 13px;
      color: #333;
    }

    .attachment-meta {
      font-size: 12px;
      color: #999;
    }

    .timeline {
      position: relative;
      padding-left: 24px;
    }

    .timeline-item {
      position: relative;
      padding-bottom: 20px;
    }

    .timeline-item::before {
      content: '';
      position: absolute;
      left: -20px;
      top: 4px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #1890ff;
    }

    .timeline-item::after {
      content: '';
      position: absolute;
      left: -16px;
      top: 14px;
      bottom: 0;
      width: 2px;
      background: #e8e8e8;
    }

    .timeline-item:last-child::after {
      display: none;
    }

    .timeline-time {
      font-size: 12px;
      color: #999;
      margin-bottom: 4px;
    }

    .timeline-action {
      font-size: 13px;
      color: #333;
      margin-bottom: 4px;
    }

    .timeline-user {
      font-size: 12px;
      color: #666;
    }

    .timeline-remark {
      font-size: 12px;
      color: #999;
      margin-top: 4px;
      background: #f5f5f5;
      padding: 6px 10px;
      border-radius: 4px;
    }

    .action-section {
      padding: 20px 24px;
      border-top: 1px solid #f0f0f0;
      background: #fafafa;
    }

    .action-buttons {
      display: flex;
      gap: 12px;
      justify-content: flex-end;
    }

    .textarea {
      width: 100%;
      min-height: 80px;
      padding: 10px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      resize: vertical;
      font-family: inherit;
      font-size: 13px;
    }

    .return-reason-input {
      margin-top: 12px;
    }

    .version-info {
      font-size: 12px;
      color: #999;
    }

    .audit-log {
      padding: 8px 12px;
      background: #fffbe6;
      border-left: 3px solid #faad14;
      margin-bottom: 8px;
      font-size: 12px;
    }

    .audit-log.exception {
      background: #fff2f0;
      border-left-color: #ff4d4f;
    }

    .audit-log-time {
      color: #999;
      font-size: 11px;
      margin-bottom: 2px;
    }

    .audit-log-content {
      color: #333;
    }

    .tab-nav {
      display: flex;
      gap: 20px;
      border-bottom: 1px solid #f0f0f0;
      margin-bottom: 16px;
    }

    .tab-nav-item {
      padding: 8px 0;
      cursor: pointer;
      font-size: 14px;
      color: #666;
      border-bottom: 2px solid transparent;
      margin-bottom: -1px;
    }

    .tab-nav-item.active {
      color: #1890ff;
      border-bottom-color: #1890ff;
      font-weight: 500;
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .loading {
      text-align: center;
      padding: 40px;
      color: #999;
    }

    .upload-zone {
      border: 2px dashed #d9d9d9;
      border-radius: 8px;
      padding: 30px;
      text-align: center;
      color: #999;
      cursor: pointer;
      transition: border-color 0.3s;
    }

    .upload-zone:hover {
      border-color: #1890ff;
      color: #1890ff;
    }

    .upload-section {
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px dashed #e8e8e8;
    }

    .btn-secondary {
      background: #fff;
      color: #1890ff;
      border: 1px solid #91d5ff;
      border-radius: 6px;
      padding: 8px 16px;
      cursor: pointer;
      font-size: 13px;
      transition: all 0.3s;
    }

    .btn-secondary:hover:not(:disabled) {
      background: #e6f7ff;
    }

    .btn-secondary:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .returned-banner {
      background: #fff2f0;
      border: 1px solid #ffccc7;
      border-radius: 6px;
      padding: 12px;
      margin-bottom: 16px;
      font-size: 13px;
      color: #ff4d4f;
    }

    .overdue-banner {
      background: #fffbe6;
      border: 1px solid #ffe58f;
      border-radius: 6px;
      padding: 12px;
      margin-bottom: 16px;
      font-size: 13px;
      color: #d48806;
    }
  `;

  static properties = {
    order: { type: Object },
    currentUser: { type: Object },
    activeTab: { type: String },
    activePhase: { type: String },
    processingRecords: { type: Array },
    auditLogs: { type: Array },
    attachments: { type: Array },
    loading: { type: Boolean },
    uploading: { type: Boolean },
    returnReason: { type: String },
    submitRemark: { type: String },
    newFileName: { type: String },
  };

  constructor() {
    super();
    this.activeTab = 'info';
    this.activePhase = '';
    this.processingRecords = [];
    this.auditLogs = [];
    this.attachments = [];
    this.loading = false;
    this.uploading = false;
    this.returnReason = '';
    this.submitRemark = '';
    this.newFileName = '';
  }

  updated(changedProperties) {
    if (changedProperties.has('order') && this.order) {
      this.activePhase = this.order.current_phase;
      this._loadRecords();
    }
  }

  async _loadRecords() {
    if (!this.order) return;
    
    Promise.all([
      getProcessingRecords(this.order.id),
      getAuditLogs(this.order.id),
      listAttachments(this.order.id),
    ]).then(([records, logs, attaches]) => {
        this.processingRecords = records.processing_records || [];
        this.auditLogs = logs.audit_logs || [];
        this.attachments = attaches.attachments || [];
        this.requestUpdate();
      }).catch(err => {
        console.error('Failed to load records:', err);
      });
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

  _getStatusClass(status) {
    const classes = {
      pending_assignment: 'tag-warning',
      in_progress: 'tag-processing',
      under_review: 'tag-default',
      closed: 'tag-success',
      returned: 'tag-error',
    };
    return classes[status] || '';
  }

  _getPhaseLabel(phase) {
    const labels = {
      instrument_maintenance: '仪器维护',
      calibration_verify: '校准确认',
      decommission_release: '停用解除',
    };
    return labels[phase] || phase;
  }

  _isPhaseDone(phase) {
    const phaseOrder = ['instrument_maintenance', 'calibration_verify', 'decommission_release'];
    const currentIdx = phaseOrder.indexOf(this.order?.current_phase);
    const phaseIdx = phaseOrder.indexOf(phase);
    if (this.order?.status === 'closed') return true;
    return phaseIdx < currentIdx;
  }

  _isCurrentPhase(phase) {
    return this.order?.current_phase === phase;
  }

  async _handleSubmit() {
    if (!this._canSubmitCurrentPhase()) return;
    
    this.loading = true;
    try {
      const result = await submitOrder(this.order.id, {
        phase: this.order.current_phase,
        version: this.order.version,
        remark: this.submitRemark,
      });
      this.order = result.order;
      this.submitRemark = '';
      this._loadRecords();
      this.dispatchEvent(new CustomEvent('updated', { detail: result.order }));
      alert('提交成功！');
    } catch (err) {
      alert('提交失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  async _handleReturn() {
    if (!this.returnReason.trim()) {
      alert('请填写退回原因');
      return;
    }

    this.loading = true;
    try {
      const result = await returnOrder(this.order.id, {
        phase: 'instrument_maintenance',
        return_reason: this.returnReason,
        version: this.order.version,
      });
      this.order = result.order;
      this.returnReason = '';
      this._loadRecords();
      this.dispatchEvent(new CustomEvent('updated', { detail: result.order }));
      alert('退回成功！');
    } catch (err) {
      alert('退回失败: ' + err.message);
    } finally {
      this.loading = false;
    }
  }

  _canSubmitCurrentPhase() {
    if (!this.order || !this.currentUser) return false;
    if (this.order.status === 'closed') return false;

    const role = this.currentUser.role;
    const phase = this.order.current_phase;

    if (role === 'admin') return true;

    if (phase === 'instrument_maintenance' && role === 'sampler') {
      return true;
    }
    if (phase === 'calibration_verify' && role === 'inspection_supervisor') {
      if (this.order.supervisor_id === this.currentUser.id || this.order.status === 'in_progress') {
        return true;
      }
    }
    if (phase === 'decommission_release' && role === 'project_manager') {
      if (this.order.manager_id === this.currentUser.id || this.order.status === 'under_review') {
        return true;
      }
    }
    return false;
  }

  _canReturn() {
    if (!this.order || !this.currentUser) return false;
    if (this.order.status === 'closed' || this.order.status === 'returned') return false;

    const role = this.currentUser.role;
    if (role === 'admin') return true;

    const phase = this.order.current_phase;
    if (phase === 'calibration_verify' && role === 'inspection_supervisor' && this.order.status === 'in_progress') {
      return true;
    }
    if (phase === 'decommission_release' && role === 'project_manager' && this.order.status === 'under_review') {
      return true;
    }
    return false;
  }

  _formatDateTime(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN');
  }

  _formatDate(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('zh-CN');
  }

  _isOverdue() {
    if (!this.order?.due_date || this.order?.status === 'closed') return false;
    return new Date(this.order.due_date) < new Date();
  }

  _getPhaseAttachments() {
    return this.attachments?.filter(a => a.phase === this.activePhase) || [];
  }

  _canUploadAttachment() {
    if (!this.order || !this.currentUser || this.order.status === 'closed') return false;

    const role = this.currentUser.role;
    const phase = this.activePhase;

    if (role === 'admin') return true;

    if (phase === 'instrument_maintenance' && role === 'sampler' &&
        (this.order.current_phase === 'instrument_maintenance' || this.order.status === 'returned')) {
      return true;
    }
    if (phase === 'calibration_verify' && role === 'inspection_supervisor' &&
        this.order.current_phase === 'calibration_verify') {
      return true;
    }
    if (phase === 'decommission_release' && role === 'project_manager' &&
        this.order.current_phase === 'decommission_release') {
      return true;
    }
    return false;
  }

  async _handleUploadAttachment() {
    if (!this.newFileName.trim()) return;

    this.uploading = true;
    try {
      const result = await createAttachment(this.order.id, {
        file_name: this.newFileName,
        file_type: 'application/pdf',
        phase: this.activePhase,
        file_size: Math.floor(Math.random() * 3000000) + 1000000,
      });
      
      this.attachments = [...this.attachments, result.attachment];
      this.newFileName = '';
      this._loadRecords();
    } catch (err) {
      alert('上传失败: ' + err.message);
    } finally {
      this.uploading = false;
    }
  }

  _formatFileSize(bytes) {
    if (!bytes) return '未知';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  render() {
    if (!this.order) return html`<div class="loading">加载中...</div>`;

    return html`
      <div class="detail-wrapper">
        <div class="detail-header">
          <div class="detail-title">
            ${this.order.order_no}
            <span class="tag ${this._getStatusClass(this.order.status)}" style="margin-left: 10px;">
              ${this._getStatusLabel(this.order.status)}
            </span>
          </div>
          <button class="close-btn" @click=${() => this.dispatchEvent(new CustomEvent('close'))}>×</button>
        </div>

        <div class="detail-body">
          ${this.order.status === 'returned' ? html`
            <div class="returned-banner">
              ⚠️ 维护单已被退回，原因：${this.order.return_reason || '未知原因'}
            </div>
          ` : ''}

          ${this._isOverdue() ? html`
            <div class="overdue-banner">
              ⏰ 维护单已逾期，到期日期：${this._formatDate(this.order.due_date)}
            </div>
          ` : ''}

          <div class="phase-tabs">
            ${['instrument_maintenance', 'calibration_verify', 'decommission_release'].map((phase, idx) => html`
              <div class="phase-tab ${this._isCurrentPhase(phase) ? 'active' : ''} ${this._isPhaseDone(phase) ? 'done' : ''}"
                   @click=${() => { this.activePhase = phase; this.requestUpdate(); }}>
                <span class="step-number">${idx + 1}</span>
                ${this._getPhaseLabel(phase)}
              </div>
            `)}
          </div>

          <div class="tab-nav">
            <div class="tab-nav-item ${this.activeTab === 'info' ? 'active' : ''}"
                 @click=${() => { this.activeTab = 'info'; this.requestUpdate(); }}>
              基本信息
            </div>
            <div class="tab-nav-item ${this.activeTab === 'records' ? 'active' : ''}"
                 @click=${() => { this.activeTab = 'records'; this.requestUpdate(); }}>
              处理记录
            </div>
            <div class="tab-nav-item ${this.activeTab === 'audit' ? 'active' : ''}"
                 @click=${() => { this.activeTab = 'audit'; this.requestUpdate(); }}>
              审计备注
            </div>
          </div>

          ${this.activeTab === 'info' ? this._renderInfoTab() : ''}
          ${this.activeTab === 'records' ? this._renderRecordsTab() : ''}
          ${this.activeTab === 'audit' ? this._renderAuditTab() : ''}
        </div>

        <div class="action-section">
          ${this._canSubmitCurrentPhase() ? html`
            <div style="margin-bottom: 12px;">
              <label style="font-size: 13px; color: #666; display: block; margin-bottom: 6px;">提交备注</label>
              <textarea class="textarea" placeholder="请输入备注信息..."
                        .value=${this.submitRemark}
                        @input=${(e) => { this.submitRemark = e.target.value; }}></textarea>
            </div>
          ` : ''}

          ${this._canReturn() ? html`
            <div class="return-reason-input">
              <label style="font-size: 13px; color: #666; display: block; margin-bottom: 6px;">退回原因</label>
              <textarea class="textarea" placeholder="请填写退回原因..."
                        .value=${this.returnReason}
                        @input=${(e) => { this.returnReason = e.target.value; }}></textarea>
            </div>
          ` : ''}

          <div class="action-buttons">
            <span class="version-info">版本: v${this.order.version}</span>
            ${this._canReturn() ? html`
              <button class="danger" ?disabled=${this.loading} @click=${this._handleReturn}>
                退回补正
              </button>
            ` : ''}
            ${this._canSubmitCurrentPhase() ? html`
              <button class="success" ?disabled=${this.loading} @click=${this._handleSubmit}>
                ${this.order.current_phase === 'decommission_release' ? '关闭维护单' : '提交下一阶段'}
              </button>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }

  _renderInfoTab() {
    return html`
      <div class="info-section">
        <h3>基本信息</h3>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">维护单号</span>
            <span class="info-value">${this.order.order_no}</span>
          </div>
          <div class="info-item">
            <span class="info-label">标题</span>
            <span class="info-value">${this.order.title}</span>
          </div>
          <div class="info-item">
            <span class="info-label">仪器名称</span>
            <span class="info-value">${this.order.instrument?.name || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">仪器编号</span>
            <span class="info-value">${this.order.instrument?.instrument_no || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">优先级</span>
            <span class="info-value">
              ${this.order.priority === 'urgent' ? '紧急' : 
                this.order.priority === 'high' ? '高' : 
                this.order.priority === 'low' ? '低' : '中'}
            </span>
          </div>
          <div class="info-item">
            <span class="info-label">来源</span>
            <span class="info-value">
              ${this.order.source === 'manual' ? '手动创建' : 
                this.order.source === 'import' ? '批量导入' : 
                this.order.source === 'offline_ledger' ? '离线台账' : this.order.source}
            </span>
          </div>
          <div class="info-item">
            <span class="info-label">创建时间</span>
            <span class="info-value">${this._formatDateTime(this.order.created_at)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">到期日期</span>
            <span class="info-value ${this._isOverdue() ? 'text-error' : ''}">
              ${this._formatDate(this.order.due_date)}
            </span>
          </div>
        </div>
      </div>

      <div class="info-section">
        <h3>描述</h3>
        <p style="font-size: 13px; color: #555; line-height: 1.6;">
          ${this.order.description || '暂无描述'}
        </p>
      </div>

      <div class="info-section">
        <h3>处理人员</h3>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">采样员</span>
            <span class="info-value">${this.order.sampler?.name || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">检测主管</span>
            <span class="info-value">${this.order.supervisor?.name || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">项目负责人</span>
            <span class="info-value">${this.order.manager?.name || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">当前处理人</span>
            <span class="info-value">${this.order.assignee?.name || '-'}</span>
          </div>
        </div>
      </div>

      <div class="phase-content">
        <h4>📎 ${this._getPhaseLabel(this.activePhase)} - 附件证据</h4>
        <div class="attachment-list">
          ${this._getPhaseAttachments().length === 0 ? html`
            <div style="text-align: center; padding: 20px; color: #999; font-size: 13px;">
              暂无附件
            </div>
          ` : this._getPhaseAttachments().map(att => html`
            <div class="attachment-item">
              <span class="attachment-icon">📄</span>
              <div class="attachment-info">
                <div class="attachment-name">${att.file_name}</div>
                <div class="attachment-meta">
                  ${att.file_type || 'PDF'} • ${this._formatFileSize(att.file_size)} • ${att.uploader?.name || '-'} • ${this._formatDateTime(att.created_at)}</div>
              </div>
            </div>
          `)}
        </div>

        ${this._canUploadAttachment() ? html`
          <div class="upload-section">
            <div style="margin-bottom: 8px;">
              <input type="text" 
                     placeholder="输入文件名（模拟上传）" 
                     .value=${this.newFileName}
                     @input=${(e) => { this.newFileName = e.target.value; }}
                     style="width: 100%; padding: 8px 12px; border: 1px solid #d9d9d9; border-radius: 6px; font-size: 13px;">
            </div>
            <button class="btn-secondary" style="width: 100%;" 
                    ?disabled=${this.uploading || !this.newFileName.trim()}
                    @click=${this._handleUploadAttachment}>
              ${this.uploading ? '上传中...' : '+ 添加附件（模拟）'}
            </button>
          </div>
        ` : ''}
      </div>
    `;
  }

  _renderRecordsTab() {
    return html`
      <div class="info-section">
        <h3>处理记录</h3>
        <div class="timeline">
          ${this.processingRecords.length === 0 ? html`
            <div style="color: #999; font-size: 13px; padding: 20px 0; text-align: center;">
              暂无处理记录
            </div>
          ` : this.processingRecords.map(record => html`
            <div class="timeline-item">
              <div class="timeline-time">${this._formatDateTime(record.created_at)}</div>
              <div class="timeline-action">
                ${this._getPhaseLabel(record.phase)} - ${this._getActionLabel(record.action)}
                ${record.from_status && record.to_status ? html`
                  <span style="color: #999; font-size: 12px;">
                    (${this._getStatusLabel(record.from_status)} → ${this._getStatusLabel(record.to_status)})
                  </span>
                ` : ''}
              </div>
              <div class="timeline-user">操作人: ${record.operator?.name || '-'}</div>
              ${record.remark ? html`
                <div class="timeline-remark">${record.remark}</div>
              ` : ''}
            </div>
          `)}
        </div>
      </div>
    `;
  }

  _renderAuditTab() {
    return html`
      <div class="info-section">
        <h3>审计备注</h3>
        ${this.auditLogs.length === 0 ? html`
          <div style="color: #999; font-size: 13px; padding: 20px 0; text-align: center;">
            暂无审计记录
          </div>
        ` : this.auditLogs.map(log => html`
          <div class="audit-log ${log.is_exception ? 'exception' : ''}">
            <div class="audit-log-time">
              ${this._formatDateTime(log.created_at)} • ${log.user?.name || '-'}
              ${log.is_exception ? html`<span style="color: #ff4d4f;">• 异常</span>` : ''}
              ${log.exception_type ? html`<span style="color: #ff4d4f;">[${log.exception_type}]</span>` : ''}
            </div>
            <div class="audit-log-content">
              ${log.action}: ${log.details}
            </div>
          </div>
        `)}
      </div>
    `;
  }

  _getActionLabel(action) {
    const labels = {
      submit: '提交',
      submit_maintenance: '提交仪器维护',
      submit_calibration: '提交校准确认',
      close_order: '关闭维护单',
      return: '退回',
      assign: '派发',
      create_order: '创建',
      update_order: '更新',
      delete_order: '删除',
    };
    return labels[action] || action;
  }
}

customElements.define('order-detail', OrderDetail);
