import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../api.service';
import {
  ResignFormDetail,
  STATUS_MAP,
  STATUS_CLASS_MAP,
  ROLE_MAP,
  BUSINESS_LINE_MAP,
  EXCEPTION_TYPE_MAP,
} from '../../models';

@Component({
  selector: 'app-form-detail',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div *ngIf="loading" class="empty">加载中...</div>
    <div *ngIf="error" class="alert alert-danger">{{ error }}</div>

    <ng-container *ngIf="detail && !error">
      <div *ngIf="isLocked" class="alert alert-locked">
        🔒 不可办理
      </div>

      <div *ngIf="detail.form.has_exception && !isLocked" class="alert alert-warning">
        <div>
          ⚠️ 该离职办理单存在未解决异常，请先处理：
          <span *ngFor="let ex of unresolvedExceptions" style="margin-right: 8px;">
            <span class="badge badge-danger">{{ EXCEPTION_TYPE_MAP[ex.exception_type] || ex.exception_type }}</span>
          </span>
        </div>
        <div>
          <button *ngIf="canSupplement" class="sm warning" (click)="showSupplementModal = true">补正入口</button>
        </div>
      </div>
      <div *ngIf="detail.form.has_overdue && !isLocked" class="alert alert-danger">
        ⏰ 该离职办理单已超时/逾期，请尽快处理
      </div>
      <div *ngIf="detail.diff_fields_parsed && detail.diff_fields_parsed.length > 0 && !isLocked" class="alert alert-info">
        <span>📊 线上记录与导入来源存在 {{ detail.diff_fields_parsed.length }} 处字段差异，请核实</span>
      </div>

      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px;">
        <div>
          <div style="font-size: 18px; font-weight: 700;">
            离职办理单：{{ detail.form.form_no }}
            <span class="status-badge" [ngClass]="STATUS_CLASS_MAP[detail.form.status]" style="margin-left: 10px;">
              {{ STATUS_MAP[detail.form.status] }}
            </span>
          </div>
          <div style="font-size: 12px; color: #6b7280; margin-top: 4px;">
            业务线：{{ BUSINESS_LINE_MAP[detail.form.business_line] }}
            &nbsp;|&nbsp; 当前处理人：{{ detail.form.current_handler || '-' }}
            &nbsp;|&nbsp; 批次：
            <a *ngIf="detail.form.batch_id" (click)="goToBatch()" style="cursor: pointer;">关联批次</a>
            <span *ngIf="!detail.form.batch_id">-</span>
          </div>
        </div>
        <div style="display: flex; gap: 6px;">
          <button (click)="goBack()">返回列表</button>
          <button *ngIf="canSupplement" class="warning" (click)="showSupplementModal = true">补正入口</button>
          <button *ngIf="canSubmit" class="primary" (click)="doAction('submit', '提交')">提交</button>
          <button *ngIf="canProcessPass" class="success" (click)="doAction('process_pass', '处理通过')">处理通过</button>
          <button *ngIf="canProcessFail" class="danger" (click)="openActionModal('process_fail', '退回补正')">退回补正</button>
          <button *ngIf="canRequestSupplement" class="warning" (click)="openActionModal('request_supplement', '发起补正要求')">发起补正</button>
          <button *ngIf="canReviewPass" class="success" (click)="doAction('review_pass', '复核通过同步')">复核通过</button>
          <button *ngIf="canReviewFail" class="danger" (click)="openActionModal('review_fail', '复核退回补正')">复核退回</button>
        </div>
      </div>

      <div class="tabs">
        <div *ngFor="let t of tabs"
             class="tab"
             [class.active]="activeTab === t.key"
             (click)="activeTab = t.key">
          {{ t.label }}
        </div>
      </div>

      <div class="card">
        <div class="card-body">
          <div *ngIf="activeTab === 'base'">
            <div class="info-grid">
              <div class="info-item"><div class="info-label">单据号</div><div class="info-value">{{ detail.form.form_no }}</div></div>
              <div class="info-item"><div class="info-label">员工姓名</div><div class="info-value">{{ detail.form.employee_name }}</div></div>
              <div class="info-item"><div class="info-label">员工工号</div><div class="info-value">{{ detail.form.employee_id }}</div></div>
              <div class="info-item"><div class="info-label">部门</div><div class="info-value">{{ detail.form.department || '-' }}</div></div>
              <div class="info-item"><div class="info-label">岗位</div><div class="info-value">{{ detail.form.position || '-' }}</div></div>
              <div class="info-item"><div class="info-label">业务线</div><div class="info-value">{{ BUSINESS_LINE_MAP[detail.form.business_line] }}</div></div>
              <div class="info-item"><div class="info-label">离职日期</div><div class="info-value">{{ detail.form.resign_date || '-' }}</div></div>
              <div class="info-item"><div class="info-label">最后工作日</div><div class="info-value">{{ detail.form.last_working_date || '-' }}</div></div>
              <div class="info-item"><div class="info-label">当前处理人</div><div class="info-value">{{ detail.form.current_handler || '-' }}</div></div>
              <div class="info-item" style="grid-column: span 3;">
                <div class="info-label">离职原因</div>
                <div class="info-value">{{ detail.form.reason || '-' }}</div>
              </div>
            </div>
            <div *ngIf="detail.diff_fields_parsed && detail.diff_fields_parsed.length > 0" style="margin-top: 20px;">
              <div style="font-size: 14px; font-weight: 600; margin-bottom: 10px;">差异字段对比</div>
              <table class="diff-table">
                <thead>
                  <tr>
                    <th>字段名称</th>
                    <th>导入来源数据</th>
                    <th>线上记录数据</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let d of detail.diff_fields_parsed">
                    <td>{{ d.field_name }}</td>
                    <td class="diff-import">{{ d.import_value }}</td>
                    <td class="diff-online">{{ d.online_value }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div *ngIf="activeTab === 'handoff'">
            <div style="font-size: 13px; color: #6b7280; margin-bottom: 10px;">离职交接进度</div>
            <table>
              <thead>
                <tr><th>交接事项</th><th>状态</th><th>处理人</th><th>完成时间</th><th>备注</th></tr>
              </thead>
              <tbody>
                <tr *ngIf="detail.handoff_items.length === 0"><td colspan="5" class="empty">暂无交接事项</td></tr>
                <tr *ngFor="let h of detail.handoff_items">
                  <td>{{ h.item_name }}</td>
                  <td>
                    <span class="badge" [class.badge-success]="h.status === 'completed'">{{ h.status === 'completed' ? '已完成' : '待处理' }}</span>
                  </td>
                  <td>{{ h.handler || '-' }}</td>
                  <td>{{ h.completed_at ? (h.completed_at | slice:0:19) : '-' }}</td>
                  <td>{{ h.remark || '-' }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div *ngIf="activeTab === 'asset'">
            <div style="font-size: 13px; color: #6b7280; margin-bottom: 10px;">资产归还清单</div>
            <table>
              <thead>
                <tr><th>资产名称</th><th>资产编号</th><th>数量</th><th>状态</th><th>归还时间</th><th>备注</th></tr>
              </thead>
              <tbody>
                <tr *ngIf="detail.asset_items.length === 0"><td colspan="6" class="empty">暂无资产</td></tr>
                <tr *ngFor="let a of detail.asset_items">
                  <td>{{ a.asset_name }}</td>
                  <td>{{ a.asset_code || '-' }}</td>
                  <td>{{ a.quantity || 1 }}</td>
                  <td>
                    <span class="badge" [class.badge-success]="a.status === 'returned'">{{ a.status === 'returned' ? '已归还' : '待归还' }}</span>
                  </td>
                  <td>{{ a.returned_at ? (a.returned_at | slice:0:19) : '-' }}</td>
                  <td>{{ a.remark || '-' }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div *ngIf="activeTab === 'attachments'">
            <table>
              <thead>
                <tr><th>文件名</th><th>类型</th><th>大小</th><th>来源</th><th>上传时间</th></tr>
              </thead>
              <tbody>
                <tr *ngIf="detail.attachments.length === 0"><td colspan="5" class="empty">暂无附件</td></tr>
                <tr *ngFor="let a of detail.attachments">
                  <td>📎 {{ a.file_name }}</td>
                  <td>{{ a.file_type || '-' }}</td>
                  <td>{{ a.file_size ? (a.file_size / 1024).toFixed(1) + ' KB' : '-' }}</td>
                  <td>
                    <span class="badge" [class.badge-info]="a.source === 'supplement'">
                      {{ a.source === 'supplement' ? '补正' : a.source === 'batch' ? '批量导入' : '线上' }}
                    </span>
                  </td>
                  <td>{{ a.created_at ? (a.created_at | slice:0:19) : '-' }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div *ngIf="activeTab === 'process'">
            <div class="timeline">
              <div *ngIf="detail.process_records.length === 0" class="empty">暂无处理记录</div>
              <div *ngFor="let p of detail.process_records" class="timeline-item">
                <div class="timeline-time">{{ p.created_at ? (p.created_at | slice:0:19) : '' }}</div>
                <div class="timeline-action">{{ p.remark || actionLabel(p.action) }}</div>
                <div class="timeline-meta">
                  {{ p.operator_name || '-' }}
                  <span *ngIf="p.operator_role">（{{ ROLE_MAP[p.operator_role] || p.operator_role }}）</span>
                  <span *ngIf="p.from_status || p.to_status" style="margin-left: 10px;">
                    <span *ngIf="p.from_status">{{ STATUS_MAP[p.from_status] }}</span>
                    <span *ngIf="p.from_status && p.to_status"> → </span>
                    <span *ngIf="p.to_status" style="color: #2563eb;">{{ STATUS_MAP[p.to_status] }}</span>
                  </span>
                </div>
                <div *ngIf="p.evidence" class="timeline-remark">证据：{{ p.evidence }}</div>
              </div>
            </div>
          </div>

          <div *ngIf="activeTab === 'audit'">
            <div style="margin-bottom: 14px; display: flex; gap: 8px;">
              <input type="text" placeholder="输入审计备注..." [(ngModel)]="newAuditNote" style="flex: 1;" />
              <button class="primary" (click)="submitAuditNote()" [disabled]="!newAuditNote">添加备注</button>
            </div>
            <div *ngIf="detail.audit_notes.length === 0" class="empty">暂无审计备注</div>
            <div *ngFor="let a of detail.audit_notes" style="border-bottom: 1px solid #f3f4f6; padding: 10px 0;">
              <div style="display: flex; justify-content: space-between;">
                <div>
                  <b>{{ a.created_by_name || '-' }}</b>
                  <span *ngIf="a.created_by_role" class="role-tag" style="margin-left: 6px;">
                    {{ ROLE_MAP[a.created_by_role] || a.created_by_role }}
                  </span>
                </div>
                <div style="font-size: 12px; color: #6b7280;">{{ a.created_at ? (a.created_at | slice:0:19) : '' }}</div>
              </div>
              <div style="margin-top: 6px; font-size: 13px; color: #374151;">{{ a.note }}</div>
            </div>
          </div>

          <div *ngIf="activeTab === 'exceptions'">
            <table>
              <thead>
                <tr><th>异常类型</th><th>原因说明</th><th>状态</th><th>创建时间</th><th>解决时间</th><th>操作</th></tr>
              </thead>
              <tbody>
                <tr *ngIf="detail.exceptions.length === 0"><td colspan="6" class="empty">暂无异常</td></tr>
                <tr *ngFor="let ex of detail.exceptions">
                  <td>
                    <span class="badge badge-danger">
                      {{ EXCEPTION_TYPE_MAP[ex.exception_type] || ex.exception_type }}
                    </span>
                  </td>
                  <td>{{ ex.reason }}</td>
                  <td>
                    <span class="badge" [class.badge-success]="ex.resolved" [class.badge-danger]="!ex.resolved">
                      {{ ex.resolved ? '已解决' : '未解决' }}
                    </span>
                  </td>
                  <td>{{ ex.created_at ? (ex.created_at | slice:0:19) : '-' }}</td>
                  <td>{{ ex.resolved_at ? (ex.resolved_at | slice:0:19) : '-' }}</td>
                  <td>
                    <button *ngIf="!ex.resolved && canSupplement" class="sm" (click)="resolveException(ex.id)">标记解决</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ng-container>

    <div *ngIf="showSupplementModal" class="modal-mask" (click.self)="showSupplementModal = false">
      <div class="modal">
        <div class="modal-header">
          <span>补正离职办理单</span>
          <span class="modal-close" (click)="showSupplementModal = false">&times;</span>
        </div>
        <div class="modal-body">
          <div class="form-row">
            <label>补正说明 <span class="required">*</span></label>
            <textarea [(ngModel)]="supplementRemark"></textarea>
          </div>
          <div class="form-row">
            <label>补充附件</label>
            <div *ngFor="let att of supplementAttachments; let i = index" style="margin-bottom: 6px; display: flex; gap: 6px;">
              <input type="text" [(ngModel)]="att.file_name" placeholder="文件名" style="flex: 1;" />
              <button class="sm danger" (click)="supplementAttachments.splice(i, 1)">删除</button>
            </div>
            <button class="sm" (click)="addSupplementAttachment()">+ 添加附件</button>
          </div>
        </div>
        <div class="modal-footer">
          <button (click)="showSupplementModal = false">取消</button>
          <button class="primary" (click)="submitSupplement()">提交补正</button>
        </div>
      </div>
    </div>

    <div *ngIf="showActionModal" class="modal-mask" (click.self)="showActionModal = false">
      <div class="modal">
        <div class="modal-header">
          <span>{{ actionModalTitle }}</span>
          <span class="modal-close" (click)="showActionModal = false">&times;</span>
        </div>
        <div class="modal-body">
          <div class="form-row">
            <label>说明/原因 <span class="required">*</span></label>
            <textarea [(ngModel)]="actionRemark" placeholder="请填写详细说明"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button (click)="showActionModal = false">取消</button>
          <button class="primary" (click)="confirmAction()">确认</button>
        </div>
      </div>
    </div>
  `,
})
export class FormDetailComponent implements OnInit {
  detail: ResignFormDetail | null = null;
  loading = true;
  error = '';
  isLocked = false;
  user: any = null;
  STATUS_MAP = STATUS_MAP;
  STATUS_CLASS_MAP = STATUS_CLASS_MAP;
  ROLE_MAP = ROLE_MAP;
  BUSINESS_LINE_MAP = BUSINESS_LINE_MAP;
  EXCEPTION_TYPE_MAP = EXCEPTION_TYPE_MAP;

  tabs = [
    { key: 'base', label: '基础信息' },
    { key: 'handoff', label: '离职交接' },
    { key: 'asset', label: '资产归还' },
    { key: 'attachments', label: '附件' },
    { key: 'process', label: '处理记录' },
    { key: 'audit', label: '审计备注' },
    { key: 'exceptions', label: '异常原因' },
  ];
  activeTab = 'base';

  showSupplementModal = false;
  supplementRemark = '';
  supplementAttachments: any[] = [];

  showActionModal = false;
  actionModalTitle = '';
  actionCode = '';
  actionRemark = '';

  newAuditNote = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private api: ApiService
  ) {}

  ngOnInit() {
    this.api.currentUser$.subscribe((u) => (this.user = u));
    this.route.params.subscribe((p) => {
      if (p['id']) this.loadDetail(p['id']);
    });
  }

  get unresolvedExceptions() {
    return this.detail?.exceptions.filter((e) => !e.resolved) || [];
  }

  loadDetail(id: number | string) {
    this.loading = true;
    this.error = '';
    this.api.getFormDetail(id).subscribe({
      next: (d) => {
        this.detail = d;
        this.loading = false;
        this.isLocked = false;
      },
      error: (e) => {
        this.loading = false;
        if (e.status === 403) {
          this.isLocked = true;
          this.loading = false;
        } else {
          this.error = e.error?.error || '加载失败';
        }
      },
    });
  }

  goBack() {
    this.router.navigate(['/forms']);
  }

  goToBatch() {
    if (this.detail?.form.batch_id) {
      this.router.navigate(['/batch', this.detail.form.batch_id]);
    }
  }

  get canSupplement(): boolean {
    if (!this.detail) return false;
    if (this.user?.role === 'demo_admin') return true;
    if (this.user?.role !== 'hr_specialist') return false;
    return this.detail.form.current_handler_id === this.user?.id || this.detail.form.created_by === this.user?.id;
  }

  get canSubmit(): boolean {
    if (!this.detail) return false;
    if (this.user?.role !== 'hr_specialist' && this.user?.role !== 'demo_admin') return false;
    return this.detail.form.status === 'pending_review' && !this.detail.form.has_exception;
  }

  get canProcessPass(): boolean {
    if (!this.detail) return false;
    if (this.user?.role !== 'salary_supervisor') return false;
    return this.detail.form.status === 'pending_review' && this.detail.form.current_handler_id === this.user?.id;
  }
  get canProcessFail(): boolean { return this.canProcessPass; }
  get canRequestSupplement(): boolean { return this.canProcessPass; }

  get canReviewPass(): boolean {
    if (!this.detail) return false;
    if (this.user?.role !== 'hrbp_lead') return false;
    return (this.detail.form.status === 'pending_review' || this.detail.form.status === 'review_passed')
      && this.detail.form.current_handler_id === this.user?.id;
  }
  get canReviewFail(): boolean { return this.canReviewPass && this.detail?.form.status === 'review_passed'; }

  actionLabel(action: string): string {
    const map: Record<string, string> = {
      create: '创建离职办理单',
      batch_import: '批量导入创建',
      submit: '提交',
      process_pass: '薪酬主管处理通过',
      process_fail: '薪酬主管退回补正',
      request_supplement: '发起补正要求',
      review_pass: 'HRBP复核通过已同步',
      review_fail: 'HRBP复核退回补正',
      supplement: '提交补正',
    };
    return map[action] || action;
  }

  doAction(action: string, title: string) {
    if (!this.detail) return;
    this.api.updateStatus(this.detail.form.id, action, title).subscribe({
      next: () => this.loadDetail(this.detail!.form.id),
      error: (e) => alert(e.error?.error || '操作失败'),
    });
  }

  openActionModal(action: string, title: string) {
    this.actionCode = action;
    this.actionModalTitle = title;
    this.actionRemark = '';
    this.showActionModal = true;
  }

  confirmAction() {
    if (!this.detail) return;
    if (!this.actionRemark) {
      alert('请填写说明');
      return;
    }
    this.api.updateStatus(this.detail.form.id, this.actionCode, this.actionRemark).subscribe({
      next: () => {
        this.showActionModal = false;
        this.loadDetail(this.detail!.form.id);
      },
      error: (e) => alert(e.error?.error || '操作失败'),
    });
  }

  addSupplementAttachment() {
    this.supplementAttachments.push({ file_name: '', file_type: 'application/pdf', file_size: 0, source: 'supplement' });
  }

  submitSupplement() {
    if (!this.detail || !this.supplementRemark) return;
    const atts = this.supplementAttachments.filter((a) => a.file_name);
    this.api.submitSupplement(this.detail.form.id, this.supplementRemark, atts).subscribe({
      next: () => {
        this.showSupplementModal = false;
        this.supplementRemark = '';
        this.supplementAttachments = [];
        this.loadDetail(this.detail!.form.id);
      },
      error: (e) => alert(e.error?.error || '补正提交失败'),
    });
  }

  submitAuditNote() {
    if (!this.detail || !this.newAuditNote) return;
    this.api.addAuditNote(this.detail.form.id, this.newAuditNote).subscribe({
      next: () => {
        this.newAuditNote = '';
        this.loadDetail(this.detail!.form.id);
      },
      error: (e) => alert(e.error?.error || '添加失败'),
    });
  }

  resolveException(exId: number) {
    if (!this.detail) return;
    this.api.resolveException(this.detail.form.id, exId).subscribe({
      next: () => this.loadDetail(this.detail!.form.id),
      error: (e) => alert(e.error?.error || '操作失败'),
    });
  }
}
