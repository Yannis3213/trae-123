import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import {
  RecordDetail, ProcessRecordRequest, ReturnRecordRequest,
  UpdateRecordRequest, MeterReadingRecord
} from '../../models/interfaces';

@Component({
  selector: 'app-record-detail',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div *ngIf="detail">
      <div class="modal-header">
        <h3>抄表记录详情 — {{detail.record.meter_code}}</h3>
        <button class="modal-close" (click)="close.emit()">&times;</button>
      </div>

      <div class="detail-grid">
        <div class="detail-section">
          <h4>基本信息</h4>
          <div class="detail-row"><span>水表编号</span><span>{{detail.record.meter_code}}</span></div>
          <div class="detail-row"><span>客户姓名</span><span>{{detail.record.customer_name}}</span></div>
          <div class="detail-row"><span>客户地址</span><span>{{detail.record.customer_address}}</span></div>
          <div class="detail-row"><span>上期读数</span><span>{{detail.record.previous_reading | number:'1.0-0'}}</span></div>
          <div class="detail-row"><span>本期读数</span><span>{{detail.record.reading_value | number:'1.0-0'}}</span></div>
          <div class="detail-row"><span>用水量</span><span class="highlight">{{detail.record.water_usage | number:'1.0-0'}}</span></div>
          <div class="detail-row"><span>抄读类型</span><span>{{readingTypeLabel(detail.record.reading_type)}}</span></div>
          <div class="detail-row"><span>到期日</span><span>{{detail.record.due_date}}</span></div>
          <div class="detail-row"><span>材料状态</span>
            <span [class.error-msg]="!detail.record.has_all_materials" [class.success-msg]="detail.record.has_all_materials">
              {{detail.record.has_all_materials ? '材料齐全' : '材料缺失'}}
            </span>
          </div>
          <div class="detail-row"><span>当前状态</span>
            <span class="badge" [class]="statusBadge(detail.record.status)">{{statusLabel(detail.record.status)}}</span>
          </div>
          <div class="detail-row"><span>当前责任人</span>
            <span [class.text-muted]="!auth.isHandler(detail.record)" [class.text-primary]="auth.isHandler(detail.record)">
              {{detail.record.handler_name}} ({{roleLabel(detail.record.handler_role)}})
              <span class="badge badge-passed" *ngIf="auth.isHandler(detail.record)" style="margin-left:4px">我</span>
            </span>
          </div>
          <div class="detail-row"><span>版本号</span><span>v{{detail.record.version}}</span></div>
          <div class="detail-row"><span>备注</span><span>{{detail.record.remark || '无'}}</span></div>
        </div>

        <div class="detail-section">
          <h4>附件 ({{detail.attachments.length}})</h4>
          <div *ngFor="let a of detail.attachments" class="attachment-item">
            <span class="file-icon">{{a.file_type === 'application/pdf' ? '📄' : '🖼️'}}</span>
            <span>{{a.file_name}}</span>
            <span class="file-meta">{{formatSize(a.file_size)}}</span>
          </div>
          <div *ngIf="detail.attachments.length === 0" class="empty-hint">暂无附件</div>
          <div class="form-group" style="margin-top:8px" *ngIf="auth.canCreate() && (detail.record.status==='pending_review' || detail.record.status==='returned')">
            <input placeholder="文件名" [(ngModel)]="attachFileName" style="width:50%;display:inline-block">
            <select [(ngModel)]="attachFileType" style="width:30%;display:inline-block">
              <option value="image/jpeg">图片</option><option value="application/pdf">PDF</option>
            </select>
            <button class="btn btn-primary btn-sm" (click)="addAttachment()">添加</button>
          </div>
        </div>
      </div>

      <div class="detail-actions" *ngIf="detail.record.status !== 'synchronized'">
        <button class="btn btn-success" *ngIf="canApprove()" (click)="approveRecord()">审核通过</button>
        <button class="btn btn-success" *ngIf="canSync()" (click)="syncRecord()">同步归档</button>
        <button class="btn btn-primary" *ngIf="canCompleteMaterials()" (click)="completeMaterials()">补齐材料</button>
        <button class="btn btn-danger" *ngIf="canReturn()" (click)="showReturnForm = true">退回补正</button>
      </div>

      <div *ngIf="showReturnForm" class="return-form card">
        <div class="form-group"><label>退回原因</label><textarea [(ngModel)]="returnRemark" rows="2"></textarea></div>
        <div style="text-align:right">
          <button class="btn btn-default btn-sm" (click)="showReturnForm = false">取消</button>
          <button class="btn btn-danger btn-sm" (click)="confirmReturn()">确认退回</button>
        </div>
      </div>

      <div class="detail-grid">
        <div class="detail-section">
          <h4>处理记录</h4>
          <div class="timeline">
            <div *ngFor="let p of detail.processing_records" class="timeline-item">
              <div class="timeline-time">{{p.created_at}}</div>
              <div class="timeline-content">
                <strong>{{p.handler_name}}</strong>({{roleLabel(p.handler_role)}}) {{p.action}}
                <span *ngIf="p.from_status">: {{statusLabel(p.from_status)}} → {{statusLabel(p.to_status)}}</span>
                <div *ngIf="p.remark" style="color:#888;font-size:12px">{{p.remark}}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="detail-section">
          <h4>审计备注</h4>
          <div *ngFor="let n of detail.audit_notes" class="note-item">
            <div class="note-meta">{{n.author_name}}({{roleLabel(n.author_role)}}) · {{n.created_at}}</div>
            <div class="note-content">{{n.content}}</div>
          </div>
          <div *ngIf="detail.audit_notes.length === 0" class="empty-hint">暂无备注</div>
          <div class="form-group" style="margin-top:8px">
            <textarea [(ngModel)]="noteContent" rows="2" placeholder="添加审计备注"></textarea>
            <button class="btn btn-default btn-sm" (click)="addNote()" style="margin-top:4px">添加备注</button>
          </div>
        </div>
      </div>

      <div *ngIf="detail.exception_reasons.length > 0" class="detail-section" style="margin-top:12px">
        <h4>异常原因</h4>
        <div *ngFor="let e of detail.exception_reasons" class="exception-item">
          <span class="badge badge-overdue">异常</span>
          <span>{{e.reason}}</span>
          <span class="note-meta">— {{e.created_by_name}} · {{e.created_at}}</span>
        </div>
      </div>

      <div *ngIf="actionError" class="error-msg" style="margin-top:8px">{{actionError}}</div>
    </div>
  `,
  styles: [`
    .detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
    .detail-section { background: #fafafa; border-radius: 6px; padding: 14px; }
    .detail-section h4 { font-size: 14px; color: #555; margin-bottom: 10px; }
    .detail-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px; border-bottom: 1px solid #f0f0f0; }
    .detail-row span:first-child { color: #888; }
    .highlight { font-weight: 600; color: #1890ff; }
    .detail-actions { display: flex; gap: 8px; margin-bottom: 12px; }
    .attachment-item { display: flex; align-items: center; gap: 6px; padding: 4px 0; font-size: 13px; }
    .file-icon { font-size: 16px; }
    .file-meta { color: #999; font-size: 12px; margin-left: auto; }
    .note-item { margin-bottom: 8px; padding: 6px 0; border-bottom: 1px solid #f0f0f0; }
    .note-meta { font-size: 12px; color: #999; }
    .note-content { font-size: 13px; color: #333; }
    .exception-item { display: flex; align-items: center; gap: 6px; padding: 4px 0; font-size: 13px; }
    .return-form { margin-bottom: 12px; }
    .empty-hint { color: #999; font-size: 13px; }
    .text-muted { color: #999 !important; }
    .text-primary { color: #1890ff !important; font-weight: 600; }
  `]
})
export class RecordDetailComponent implements OnInit {
  @Input() recordId!: number;
  @Output() close = new EventEmitter<void>();
  @Output() refresh = new EventEmitter<void>();

  detail: RecordDetail | null = null;
  showReturnForm = false;
  returnRemark = '';
  noteContent = '';
  attachFileName = '';
  attachFileType = 'image/jpeg';
  actionError = '';

  constructor(private api: ApiService, public auth: AuthService) {}

  ngOnInit() { this.loadDetail(); }

  loadDetail() {
    this.api.getRecord(this.recordId).subscribe({
      next: (d) => { this.detail = d; this.actionError = ''; },
      error: () => { this.actionError = '加载详情失败'; }
    });
  }

  statusLabel(s: string): string { return { pending_review: '待审核', review_passed: '审核通过', synchronized: '已同步', returned: '退回补正' }[s] || s; }
  statusBadge(s: string): string { return { pending_review: 'badge-pending', review_passed: 'badge-passed', synchronized: 'badge-synced', returned: 'badge-returned' }[s] || ''; }
  readingTypeLabel(t: string): string { return { normal: '正常', estimated: '估算', anomaly: '异常' }[t] || t; }
  roleLabel(r: string): string { return { window_staff: '窗口人员', supervisor: '抄表主管', manager: '营业经理' }[r] || r; }
  formatSize(bytes: number): string { return bytes > 1024 ? (bytes / 1024).toFixed(1) + 'KB' : bytes + 'B'; }

  canApprove(): boolean { return this.auth.canProcessPending() && this.auth.isHandler(this.detail!.record) && this.detail?.record.status === 'pending_review' && this.detail.record.has_all_materials; }
  canSync(): boolean { return this.auth.canProcessPassed() && this.auth.isHandler(this.detail!.record) && this.detail?.record.status === 'review_passed'; }
  canReturn(): boolean {
    const r = this.detail?.record;
    if (!r) return false;
    if (r.status === 'synchronized') return false;
    if (!this.auth.isHandler(r)) return false;
    if (r.status === 'pending_review' && this.auth.canProcessPending()) return true;
    if (r.status === 'review_passed' && this.auth.canProcessPassed()) return true;
    return false;
  }
  canCompleteMaterials(): boolean { return this.auth.canCreate() && this.auth.isHandler(this.detail!.record) && !this.detail?.record.has_all_materials && (this.detail?.record.status === 'pending_review' || this.detail?.record.status === 'returned'); }

  approveRecord() {
    const r = this.detail!.record;
    this.api.processRecord(r.id, { action: 'approve', version: r.version }).subscribe({
      next: () => this.loadDetail(),
      error: (e) => { this.actionError = e.message || '操作失败'; }
    });
  }

  syncRecord() {
    const r = this.detail!.record;
    this.api.processRecord(r.id, { action: 'sync', version: r.version }).subscribe({
      next: () => this.loadDetail(),
      error: (e) => { this.actionError = e.message || '操作失败'; }
    });
  }

  completeMaterials() {
    const r = this.detail!.record;
    this.api.completeMaterials(r.id, { version: r.version, has_all_materials: true }).subscribe({
      next: () => { this.loadDetail(); this.refresh.emit(); },
      error: (e) => { this.actionError = e.message || '操作失败'; }
    });
  }

  confirmReturn() {
    if (!this.returnRemark) { this.actionError = '请填写退回原因'; return; }
    const r = this.detail!.record;
    this.api.returnRecord(r.id, { remark: this.returnRemark, version: r.version }).subscribe({
      next: () => { this.showReturnForm = false; this.loadDetail(); },
      error: (e) => { this.actionError = e.message || '退回失败'; }
    });
  }

  addNote() {
    if (!this.noteContent) return;
    this.api.addAuditNote(this.recordId, this.noteContent).subscribe({
      next: () => { this.noteContent = ''; this.loadDetail(); },
      error: (e) => { this.actionError = e.message || '添加备注失败'; }
    });
  }

  addAttachment() {
    if (!this.attachFileName) return;
    this.api.addAttachment(this.recordId, { file_name: this.attachFileName, file_type: this.attachFileType }).subscribe({
      next: () => { this.attachFileName = ''; this.loadDetail(); },
      error: (e) => { this.actionError = e.message || '添加附件失败'; }
    });
  }
}
