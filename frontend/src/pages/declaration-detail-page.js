import { LitElement, html, css } from 'lit';
import { api, getCurrentUser, formatDate, formatShortDate, statusClass, subStatusClass } from '../utils/api.js';

class DeclarationDetailPage extends LitElement {
  static properties = {
    id: { type: String },
    detail: { type: Object },
    attachments: { type: Array },
    logs: { type: Array },
    anomalies: { type: Array },
    loading: { type: Boolean },
    activeTab: { type: String },
    user: { type: Object },
    showMaterials: { type: Boolean },
    editingMaterials: { type: Object },
    showRejectModal: { type: Boolean },
    rejectReason: { type: String },
    showAttachModal: { type: Boolean },
    newFileName: { type: String }
  };

  constructor() {
    super();
    this.id = '';
    this.detail = null;
    this.attachments = [];
    this.logs = [];
    this.anomalies = [];
    this.loading = true;
    this.activeTab = 'info';
    this.user = getCurrentUser();
    this.showMaterials = false;
    this.editingMaterials = {};
    this.showRejectModal = false;
    this.rejectReason = '';
    this.showAttachModal = false;
    this.newFileName = '';
  }

  static styles = css`
    .page { }
    .back-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: #1890ff;
      cursor: pointer;
      font-size: 13px;
      margin-bottom: 14px;
    }
    .back-btn:hover { text-decoration: underline; }

    .detail-card {
      background: #fff;
      border-radius: 8px;
      padding: 20px;
      margin-bottom: 16px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.06);
    }
    .detail-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 16px;
      flex-wrap: wrap;
      gap: 12px;
    }
    .detail-title {
      font-size: 18px;
      font-weight: 500;
      color: #333;
    }
    .detail-sub {
      font-size: 13px;
      color: #888;
      margin-top: 4px;
    }
    .status-area {
      text-align: right;
    }
    .status-tag {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 13px;
    }
    .status-pending { background: #fff7e6; color: #fa8c16; }
    .status-approved { background: #e6f7ff; color: #1890ff; }
    .status-synced { background: #f6ffed; color: #52c41a; }
    .sub-tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 8px;
      font-size: 11px;
      margin-left: 6px;
    }
    .sub-normal { background: #f0f5ff; color: #597ef7; }
    .sub-missing { background: #fff1f0; color: #f5222d; }
    .sub-overdue { background: #fff1f0; color: #cf1322; }
    .sub-rejected { background: #fffbe6; color: #faad14; }
    .sub-conflict { background: #f9f0ff; color: #722ed1; }

    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px 24px;
    }
    .info-item {
      font-size: 13px;
    }
    .info-label {
      color: #888;
      margin-bottom: 3px;
    }
    .info-value {
      color: #333;
      font-weight: 500;
    }

    .materials-section {
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid #f0f0f0;
    }
    .materials-title {
      font-size: 14px;
      font-weight: 500;
      color: #333;
      margin-bottom: 10px;
    }
    .materials-list {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }
    .material-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      background: #f5f7fa;
      border-radius: 5px;
      font-size: 13px;
    }
    .material-item.have { background: #f6ffed; color: #389e0d; }
    .material-item.miss { background: #fff1f0; color: #cf1322; }
    .material-icon { font-size: 14px; }

    .actions-bar {
      display: flex;
      gap: 10px;
      margin-top: 16px;
      flex-wrap: wrap;
    }
    .btn {
      padding: 7px 14px;
      border: none;
      border-radius: 5px;
      cursor: pointer;
      font-size: 13px;
      transition: opacity .2s;
    }
    .btn:hover { opacity: .85; }
    .btn-primary { background: #1890ff; color: #fff; }
    .btn-success { background: #52c41a; color: #fff; }
    .btn-warning { background: #fa8c16; color: #fff; }
    .btn-danger { background: #f5222d; color: #fff; }
    .btn-default { background: #fff; color: #555; border: 1px solid #ddd; }

    .tabs {
      display: flex;
      gap: 0;
      border-bottom: 1px solid #e8e8e8;
      margin-bottom: 16px;
      background: #fff;
      border-radius: 8px 8px 0 0;
      padding: 0 20px;
      box-shadow: 0 -2px 8px rgba(0,0,0,0.06);
    }
    .tab {
      padding: 12px 20px;
      cursor: pointer;
      font-size: 14px;
      color: #666;
      border-bottom: 2px solid transparent;
      margin-bottom: -1px;
    }
    .tab.active {
      color: #1890ff;
      border-bottom-color: #1890ff;
      font-weight: 500;
    }
    .tab:hover { color: #1890ff; }

    .tab-content {
      background: #fff;
      border-radius: 0 0 8px 8px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.06);
      min-height: 200px;
    }

    .attach-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .attach-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      background: #f9f9f9;
      border-radius: 6px;
    }
    .attach-icon {
      width: 36px;
      height: 36px;
      border-radius: 6px;
      background: #e6f7ff;
      color: #1890ff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      flex-shrink: 0;
    }
    .attach-info { flex: 1; }
    .attach-name {
      font-size: 14px;
      color: #333;
      font-weight: 500;
    }
    .attach-meta {
      font-size: 12px;
      color: #999;
      margin-top: 2px;
    }

    .log-list, .anomaly-list {
      display: flex;
      flex-direction: column;
      gap: 0;
    }
    .log-item, .anomaly-item {
      padding: 14px 0;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      gap: 12px;
    }
    .log-item:last-child, .anomaly-item:last-child { border-bottom: none; }
    .log-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #1890ff;
      margin-top: 4px;
      flex-shrink: 0;
    }
    .log-content { flex: 1; }
    .log-title {
      font-size: 13px;
      color: #333;
      font-weight: 500;
    }
    .log-time {
      font-size: 12px;
      color: #999;
      margin-top: 3px;
    }
    .log-remark {
      font-size: 13px;
      color: #666;
      margin-top: 4px;
    }
    .status-change {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-top: 4px;
      font-size: 12px;
      color: #888;
    }
    .arrow { color: #ccc; }

    .anomaly-item .log-dot { background: #f5222d; }
    .anomaly-type {
      display: inline-block;
      padding: 1px 8px;
      background: #fff1f0;
      color: #f5222d;
      border-radius: 8px;
      font-size: 11px;
      margin-right: 6px;
    }

    .modal-mask {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }
    .modal {
      background: #fff;
      border-radius: 8px;
      width: 90%;
      max-width: 480px;
    }
    .modal-header {
      padding: 14px 18px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .modal-title {
      font-size: 15px;
      font-weight: 500;
    }
    .modal-close { cursor: pointer; color: #999; font-size: 18px; }
    .modal-body { padding: 18px; }
    .modal-footer {
      padding: 12px 18px;
      border-top: 1px solid #f0f0f0;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .form-item { margin-bottom: 14px; }
    .form-item label {
      display: block;
      font-size: 13px;
      color: #555;
      margin-bottom: 5px;
    }
    .form-item input, .form-item textarea {
      width: 100%;
      padding: 7px 10px;
      border: 1px solid #ddd;
      border-radius: 5px;
      font-size: 13px;
      outline: none;
    }
    .form-item input:focus, .form-item textarea:focus {
      border-color: #1890ff;
    }

    .materials-edit-group {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .material-check {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      padding: 8px 12px;
      background: #f5f7fa;
      border-radius: 5px;
      cursor: pointer;
    }
    .material-check.checked {
      background: #e6f7ff;
      color: #1890ff;
    }
    .empty {
      padding: 40px;
      text-align: center;
      color: #999;
      font-size: 13px;
    }

    .alert-banner {
      padding: 12px 16px;
      border-radius: 6px;
      margin-bottom: 16px;
      display: flex;
      align-items: flex-start;
      gap: 10px;
      font-size: 13px;
    }
    .alert-banner.danger {
      background: #fff1f0;
      border: 1px solid #ffa39e;
      color: #cf1322;
    }
    .alert-banner.warning {
      background: #fffbe6;
      border: 1px solid #ffe58f;
      color: #d48806;
    }
    .alert-banner.purple {
      background: #f9f0ff;
      border: 1px solid #d3adf7;
      color: #722ed1;
    }
    .alert-icon {
      font-size: 16px;
      flex-shrink: 0;
      margin-top: 1px;
    }
    .alert-content { flex: 1; }
    .alert-title {
      font-weight: 600;
      margin-bottom: 4px;
    }
    .alert-detail {
      font-size: 12px;
      opacity: .9;
      line-height: 1.5;
    }
    .alert-actions {
      display: flex;
      gap: 6px;
      margin-top: 6px;
      flex-wrap: wrap;
    }
    .alert-btn {
      padding: 3px 10px;
      background: #fff;
      border: 1px solid;
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
    }
    .alert-banner.danger .alert-btn {
      border-color: #ffa39e;
      color: #cf1322;
    }
    .alert-banner.warning .alert-btn {
      border-color: #ffe58f;
      color: #d48806;
    }
    .alert-banner.purple .alert-btn {
      border-color: #d3adf7;
      color: #722ed1;
    }
    .alert-btn:hover { background: rgba(255,255,255,.6); }

    .version-info {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      color: #888;
      background: #f5f7fa;
      padding: 2px 8px;
      border-radius: 10px;
      margin-left: 6px;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    const hash = location.hash || '';
    const match = hash.match(/#\/detail\/(\d+)/);
    if (match) {
      this.id = match[1];
      this.loadDetail();
    }
  }

  async loadDetail() {
    this.loading = true;
    const res = await api.getDeclaration(this.id);
    if (res.code === 0) {
      this.detail = res.data.declaration;
      this.attachments = res.data.attachments || [];
      this.logs = res.data.processing_logs || [];
      this.anomalies = res.data.anomaly_causes || [];
      this.editingMaterials = { ...(this.detail.materials || {}) };
    }
    this.loading = false;
  }

  switchTab(tab) {
    this.activeTab = tab;
  }

  goBack() {
    history.length > 1 ? history.back() : (location.hash = '#/list');
  }

  canApprove() {
    return this.user.role === '单证主管' && this.detail?.status === '待审核'
      && this.detail?.sub_status !== '逾期' && !this.detail?.overdue;
  }
  canReject() {
    return this.user.role === '单证主管' && this.detail?.status === '待审核';
  }
  canRelease() {
    return this.user.role === '业务经理' && this.detail?.status === '审核通过' && !this.detail?.overdue;
  }
  canEditMaterials() {
    return this.user.role === '外贸业务员';
  }
  canUpload() {
    return true;
  }

  openMaterialsEdit() {
    this.editingMaterials = { ...(this.detail.materials || {}) };
    this.showMaterials = true;
  }
  closeMaterials() { this.showMaterials = false; }

  toggleMaterial(key) {
    this.editingMaterials = { ...this.editingMaterials, [key]: !this.editingMaterials[key] };
    this.requestUpdate();
  }

  async saveMaterials() {
    const res = await api.updateMaterials(this.id, {
      materials: this.editingMaterials,
      version: this.detail.version
    });
    if (res.code === 0) {
      this.showMaterials = false;
      this.loadDetail();
      alert('材料补正成功');
    } else {
      alert(res.message || '保存失败');
    }
  }

  async handleApprove() {
    if (!confirm('确认报关校验通过？')) return;
    const res = await api.approveDeclaration(this.id, { version: this.detail.version });
    if (res.code === 0) {
      this.loadDetail();
      alert('报关校验通过');
    } else {
      if (res.code === 409) this.loadDetail();
      alert(res.message || '操作失败');
    }
  }

  openReject() {
    this.rejectReason = '';
    this.showRejectModal = true;
  }
  closeReject() { this.showRejectModal = false; }

  async submitReject() {
    if (!this.rejectReason.trim()) {
      alert('请填写退回原因');
      return;
    }
    const res = await api.rejectDeclaration(this.id, this.rejectReason.trim(), { version: this.detail.version });
    if (res.code === 0) {
      this.showRejectModal = false;
      this.loadDetail();
      alert('已退回补正');
    } else {
      if (res.code === 409) this.loadDetail();
      alert(res.message || '操作失败');
    }
  }

  async handleRelease() {
    if (!confirm('确认放行回写？')) return;
    const res = await api.releaseDeclaration(this.id, { version: this.detail.version });
    if (res.code === 0) {
      this.loadDetail();
      alert('放行回写成功');
    } else {
      if (res.code === 409) this.loadDetail();
      alert(res.message || '操作失败');
    }
  }

  openAttach() {
    this.newFileName = '';
    this.showAttachModal = true;
  }
  closeAttach() { this.showAttachModal = false; }

  async submitAttach() {
    if (!this.newFileName.trim()) {
      alert('请输入文件名');
      return;
    }
    const res = await api.addAttachment(this.id, {
      file_name: this.newFileName.trim(),
      file_size: Math.floor(Math.random() * 500000) + 10000,
      file_type: 'application/pdf'
    });
    if (res.code === 0) {
      this.showAttachModal = false;
      this.loadDetail();
      alert('附件上传成功');
    } else {
      alert(res.message || '上传失败');
    }
  }

  materialLabel(key) {
    const map = {
      commercial_invoice: '商业发票',
      packing_list: '装箱单',
      certificate_of_origin: '原产地证明',
      bill_of_lading: '提单'
    };
    return map[key] || key;
  }

  render() {
    if (this.loading) return html`<div class="detail-card"><div class="empty">加载中...</div></div>`;
    if (!this.detail) return html`<div class="detail-card"><div class="empty">未找到数据</div></div>`;

    const d = this.detail;
    const materials = d.materials || {};
    const missing = d.missing_materials || [];
    const attachCount = d.attachment_count || 0;

    const banners = [];
    if (d.sub_status === '缺材料') {
      banners.push({
        type: 'danger', icon: '⚠️',
        title: '材料不完整，无法报关校验',
        detail: `缺少：${missing.join('、')}。当前附件 ${attachCount} 份（仅附件不满足校验要求，必须材料完整）。`,
        actions: this.canEditMaterials()
          ? [{text: '一键补正材料', fn: this.openMaterialsEdit},
             {text: '上传附件', fn: this.openAttach}]
          : []
      });
    }
    if (d.sub_status === '退回补正') {
      banners.push({type:'warning', icon:'↩️', title:'单证主管已退回补正',
        detail: '请查看「异常原因」Tab中退回说明，补正后重新提交。',
        actions: this.canEditMaterials() ? [{text:'补正材料', fn: this.openMaterialsEdit}] : []
      });
    }
    if (d.sub_status === '状态冲突') {
      banners.push({type:'purple', icon:'⚡', title:'数据版本冲突',
        detail: `当前版本 v${d.version}，可能存在并行修改。请刷新页面以获取最新数据。`,
        actions: [{text: '刷新数据', fn: this.loadDetail}]
      });
    }
    if (d.overdue) {
      banners.push({type:'danger', icon:'⏰', title:'报关截止日期已过',
        detail: `截止日期 ${formatShortDate(d.deadline_at)}，此单无法报关校验和放行回写。`,
        actions: []
      });
    }

    return html`
      <div class="page">
        <div class="back-btn" @click=${this.goBack}>← 返回列表</div>

        ${banners.length > 0 ? banners.map(b => html`
          <div class="alert-banner ${b.type}">
            <span class="alert-icon">${b.icon}</span>
            <div class="alert-content">
              <div class="alert-title">${b.title}</div>
              <div class="alert-detail">${b.detail}</div>
              ${b.actions && b.actions.length > 0 ? html`
                <div class="alert-actions">
                  ${b.actions.map(a => html`
                    <button class="alert-btn" @click=${a.fn}>${a.text}</button>
                  `)}
                </div>
              ` : ''}
            </div>
          </div>
        `) : ''}

        <div class="detail-card">
          <div class="detail-header">
            <div>
              <div class="detail-title">${d.declaration_no}</div>
              <div class="detail-sub">创建时间：${formatDate(d.created_at)} · 版本：v${d.version}</div>
            </div>
            <div class="status-area">
              <div>
                <span class="status-tag ${statusClass(d.status)}">${d.status}</span>
                <span class="sub-tag ${subStatusClass(d.sub_status)}">${d.sub_status}</span>
              </div>
              <div class="detail-sub" style="margin-top:6px">
                ${d.overdue ? '🔴 已逾期' : d.approaching ? '🟠 临期（3天内）' : '🟢 正常期限'}
              </div>
            </div>
          </div>

          <div class="info-grid">
            <div class="info-item">
              <div class="info-label">客户名称</div>
              <div class="info-value">${d.customer_name}</div>
            </div>
            <div class="info-item">
              <div class="info-label">产品名称</div>
              <div class="info-value">${d.product_name}</div>
            </div>
            <div class="info-item">
              <div class="info-label">HS编码</div>
              <div class="info-value">${d.hs_code || '-'}</div>
            </div>
            <div class="info-item">
              <div class="info-label">金额(USD)</div>
              <div class="info-value">$${d.amount?.toLocaleString() ?? '-'}</div>
            </div>
            <div class="info-item">
              <div class="info-label">口岸</div>
              <div class="info-value">${d.port || '-'}</div>
            </div>
            <div class="info-item">
              <div class="info-label">目的国</div>
              <div class="info-value">${d.destination_country || '-'}</div>
            </div>
            <div class="info-item">
              <div class="info-label">报关截止日期</div>
              <div class="info-value" style="${d.overdue ? 'color:#f5222d' : d.approaching ? 'color:#fa8c16' : ''}">
                ${formatShortDate(d.deadline_at)}
              </div>
            </div>
          </div>

          <div class="materials-section">
            <div class="materials-title">材料清单</div>
            <div class="materials-list">
              ${Object.entries({
                commercial_invoice: materials.commercial_invoice,
                packing_list: materials.packing_list,
                certificate_of_origin: materials.certificate_of_origin,
                bill_of_lading: materials.bill_of_lading
              }).map(([key, val]) => html`
                <div class="material-item ${val ? 'have' : 'miss'}">
                  <span class="material-icon">${val ? '✓' : '✗'}</span>
                  <span>${this.materialLabel(key)}</span>
                </div>
              `)}
            </div>
          </div>

          <div class="actions-bar">
            ${this.canEditMaterials() ? html`
              <button class="btn btn-primary" @click=${this.openMaterialsEdit}>补正材料</button>
            ` : ''}
            ${this.canApprove() ? html`
              <button class="btn btn-success" @click=${this.handleApprove}>报关校验通过</button>
            ` : ''}
            ${this.canReject() ? html`
              <button class="btn btn-warning" @click=${this.openReject}>退回补正</button>
            ` : ''}
            ${this.canRelease() ? html`
              <button class="btn btn-primary" @click=${this.handleRelease}>放行回写</button>
            ` : ''}
            <button class="btn btn-default" @click=${this.openAttach}>上传附件</button>
          </div>
        </div>

        <div class="tabs">
          <div class="tab ${this.activeTab === 'info' ? 'active' : ''}" @click=${() => this.switchTab('info')}>信息材料</div>
          <div class="tab ${this.activeTab === 'attach' ? 'active' : ''}" @click=${() => this.switchTab('attach')}>
            附件 (${this.attachments.length})
          </div>
          <div class="tab ${this.activeTab === 'logs' ? 'active' : ''}" @click=${() => this.switchTab('logs')}>
            处理轨迹 (${this.logs.length})
          </div>
          <div class="tab ${this.activeTab === 'anomaly' ? 'active' : ''}" @click=${() => this.switchTab('anomaly')}>
            异常原因 (${this.anomalies.length})
          </div>
        </div>

        <div class="tab-content">
          ${this.activeTab === 'info' ? html`
            <div>
              <div style="font-size:14px;font-weight:500;margin-bottom:10px">基本信息</div>
              <div class="info-grid">
                <div class="info-item">
                  <div class="info-label">单证编号</div>
                  <div class="info-value">${d.declaration_no}</div>
                </div>
                <div class="info-item">
                  <div class="info-label">当前状态</div>
                  <div class="info-value">
                    <span class="status-tag ${statusClass(d.status)}">${d.status}</span>
                    <span class="sub-tag ${subStatusClass(d.sub_status)}">${d.sub_status}</span>
                  </div>
                </div>
              </div>
              <div style="margin-top:16px;padding-top:16px;border-top:1px solid #f0f0f0">
                <div style="font-size:14px;font-weight:500;margin-bottom:10px">材料清单详情</div>
                <div class="materials-list">
                  ${Object.entries(materials).map(([key, val]) => html`
                    <div class="material-item ${val ? 'have' : 'miss'}">
                      <span class="material-icon">${val ? '✓' : '✗'}</span>
                      <span>${this.materialLabel(key)}</span>
                    </div>
                  `)}
                </div>
              </div>
            </div>
          ` : ''}

          ${this.activeTab === 'attach' ? html`
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
                <div style="font-size:14px;font-weight:500">附件列表</div>
                <button class="btn btn-default btn-sm" @click=${this.openAttach}>+ 上传附件</button>
              </div>
              ${this.attachments.length === 0 ? html`
                <div class="empty">暂无附件</div>
              ` : html`
                <div class="attach-list">
                  ${this.attachments.map(a => html`
                    <div class="attach-item">
                      <div class="attach-icon">📄</div>
                      <div class="attach-info">
                        <div class="attach-name">${a.file_name}</div>
                        <div class="attach-meta">
                          ${(a.file_size / 1024).toFixed(1)} KB · 上传时间：${formatDate(a.created_at)}
                        </div>
                      </div>
                    </div>
                  `)}
                </div>
              `}
            </div>
          ` : ''}

          ${this.activeTab === 'logs' ? html`
            <div>
              <div style="font-size:14px;font-weight:500;margin-bottom:10px">处理轨迹</div>
              ${this.logs.length === 0 ? html`
                <div class="empty">暂无处理记录</div>
              ` : html`
                <div class="log-list">
                  ${this.logs.map(log => html`
                    <div class="log-item">
                      <div class="log-dot"></div>
                      <div class="log-content">
                        <div class="log-title">${log.action}</div>
                        <div class="log-time">
                          ${log.operator_name || '系统'} · ${formatDate(log.created_at)}
                        </div>
                        ${log.old_status || log.new_status ? html`
                          <div class="status-change">
                            状态：
                            <span>${log.old_status || '-'}</span>
                            <span class="arrow">→</span>
                            <span>${log.new_status || '-'}</span>
                          </div>
                        ` : ''}
                        ${log.old_sub_status || log.new_sub_status ? html`
                          <div class="status-change">
                            子状态：
                            <span>${log.old_sub_status || '-'}</span>
                            <span class="arrow">→</span>
                            <span>${log.new_sub_status || '-'}</span>
                          </div>
                        ` : ''}
                        ${log.remark ? html`<div class="log-remark">${log.remark}</div>` : ''}
                      </div>
                    </div>
                  `)}
                </div>
              `}
            </div>
          ` : ''}

          ${this.activeTab === 'anomaly' ? html`
            <div>
              <div style="font-size:14px;font-weight:500;margin-bottom:10px">异常原因</div>
              ${this.anomalies.length === 0 ? html`
                <div class="empty">暂无异常记录</div>
              ` : html`
                <div class="anomaly-list">
                  ${this.anomalies.map(a => html`
                    <div class="anomaly-item">
                      <div class="log-dot"></div>
                      <div class="log-content">
                        <div class="log-title">
                          <span class="anomaly-type">${a.cause_type}</span>
                        </div>
                        <div class="log-time">
                          ${a.operator_name || '系统'} · ${formatDate(a.created_at)}
                        </div>
                        ${a.cause_detail ? html`<div class="log-remark">${a.cause_detail}</div>` : ''}
                      </div>
                    </div>
                  `)}
                </div>
              `}
            </div>
          ` : ''}
        </div>

        ${this.showMaterials ? html`
          <div class="modal-mask" @click=${e => { if (e.target === e.currentTarget) this.closeMaterials(); }}>
            <div class="modal">
              <div class="modal-header">
                <span class="modal-title">补正材料</span>
                <span class="modal-close" @click=${this.closeMaterials}>×</span>
              </div>
              <div class="modal-body">
                <div class="materials-edit-group">
                  ${['commercial_invoice', 'packing_list', 'certificate_of_origin', 'bill_of_lading'].map(key => html`
                    <div class="material-check ${this.editingMaterials[key] ? 'checked' : ''}"
                         @click=${() => this.toggleMaterial(key)}>
                      <input type="checkbox" .checked=${!!this.editingMaterials[key]} />
                      <span>${this.materialLabel(key)}</span>
                    </div>
                  `)}
                </div>
              </div>
              <div class="modal-footer">
                <button class="btn btn-default" @click=${this.closeMaterials}>取消</button>
                <button class="btn btn-primary" @click=${this.saveMaterials}>保存</button>
              </div>
            </div>
          </div>
        ` : ''}

        ${this.showRejectModal ? html`
          <div class="modal-mask" @click=${e => { if (e.target === e.currentTarget) this.closeReject(); }}>
            <div class="modal">
              <div class="modal-header">
                <span class="modal-title">退回补正</span>
                <span class="modal-close" @click=${this.closeReject}>×</span>
              </div>
              <div class="modal-body">
                <div class="form-item">
                  <label>退回原因 *</label>
                  <textarea rows="4" .value=${this.rejectReason}
                            @input=${e => this.rejectReason = e.target.value}
                            placeholder="请详细描述退回原因，以便业务员补正"></textarea>
                </div>
              </div>
              <div class="modal-footer">
                <button class="btn btn-default" @click=${this.closeReject}>取消</button>
                <button class="btn btn-warning" @click=${this.submitReject}>确认退回</button>
              </div>
            </div>
          </div>
        ` : ''}

        ${this.showAttachModal ? html`
          <div class="modal-mask" @click=${e => { if (e.target === e.currentTarget) this.closeAttach(); }}>
            <div class="modal" style="max-width:380px">
              <div class="modal-header">
                <span class="modal-title">上传附件</span>
                <span class="modal-close" @click=${this.closeAttach}>×</span>
              </div>
              <div class="modal-body">
                <div class="form-item">
                  <label>文件名 *</label>
                  <input type="text" .value=${this.newFileName}
                         @input=${e => this.newFileName = e.target.value}
                         placeholder="请输入文件名" />
                </div>
                <div style="font-size:12px;color:#999">演示模式：模拟上传 PDF 附件</div>
              </div>
              <div class="modal-footer">
                <button class="btn btn-default" @click=${this.closeAttach}>取消</button>
                <button class="btn btn-primary" @click=${this.submitAttach}>上传</button>
              </div>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }
}

customElements.define('declaration-detail-page', DeclarationDetailPage);
