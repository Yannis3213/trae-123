import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { RefreshService } from '../../services/refresh.service';
import { RecordDetailComponent } from '../record-detail/record-detail.component';
import { MeterReadingRecord, StatsOverview, BatchProcessResponse } from '../../models/interfaces';

@Component({
  selector: 'app-verification',
  standalone: true,
  imports: [CommonModule, FormsModule, RecordDetailComponent],
  template: `
    <div class="page">
      <div class="stats-grid">
        <div class="stat-card pending"><div class="stat-value">{{stats?.pending_review || 0}}</div><div class="stat-label">待审核</div></div>
        <div class="stat-card overdue"><div class="stat-value">{{stats?.overdue || 0}}</div><div class="stat-label">逾期</div></div>
        <div class="stat-card missing"><div class="stat-value">{{stats?.missing_materials || 0}}</div><div class="stat-label">缺材料</div></div>
      </div>

      <div class="card">
        <div class="card-title">过程核验 — 抄表主管审核待审核记录</div>
        <div class="toolbar">
          <input type="text" placeholder="搜索编号/客户/地址" [(ngModel)]="keyword" (keyup.enter)="loadRecords()">
          <select [(ngModel)]="dueFilter" (change)="loadRecords()">
            <option value="">全部到期状态</option>
            <option value="normal">正常</option>
            <option value="due_soon">临期</option>
            <option value="overdue">逾期</option>
          </select>
          <button class="btn btn-primary" (click)="loadRecords()">查询</button>
          <button class="btn btn-success" *ngIf="auth.canProcessPending() && selectedIds.length > 0" (click)="batchApprove()">
            批量审核通过 ({{selectedIds.length}})
          </button>
        </div>

        <table>
          <thead>
            <tr>
              <th><input type="checkbox" (change)="toggleAll($event)"></th>
              <th>编号</th><th>客户</th><th>用量</th><th>类型</th><th>责任人</th><th>到期日</th><th>材料</th><th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let r of records" [class.row-overdue]="isOverdue(r)">
              <td><input type="checkbox" [checked]="selectedIds.includes(r.id)" (change)="toggleSelect(r.id)" [disabled]="!r.has_all_materials || !auth.isHandler(r)"></td>
              <td>{{r.meter_code}}</td>
              <td>{{r.customer_name}}</td>
              <td>{{r.water_usage | number:'1.0-0'}}</td>
              <td>
                <span class="badge" [class.badge-pending]="r.reading_type==='normal'" [class.badge-returned]="r.reading_type==='anomaly'" [class.badge-due-soon]="r.reading_type==='estimated'">
                  {{readingTypeLabel(r.reading_type)}}
                </span>
              </td>
              <td>
                <span [class.text-muted]="!auth.isHandler(r)" [class.text-primary]="auth.isHandler(r)">
                  {{r.handler_name}} ({{roleLabel(r.handler_role)}})
                  <span class="badge badge-passed" *ngIf="auth.isHandler(r)" style="margin-left:4px">我</span>
                </span>
              </td>
              <td>{{r.due_date}} <span class="badge badge-overdue" *ngIf="isOverdue(r)">逾期</span><span class="badge badge-due-soon" *ngIf="isDueSoon(r)">临期</span></td>
              <td><span [class.error-msg]="!r.has_all_materials" [class.success-msg]="r.has_all_materials">{{r.has_all_materials ? '齐' : '缺'}}</span></td>
              <td>
                <button class="btn btn-default btn-sm" (click)="viewDetail(r)">详情</button>
                <ng-container *ngIf="auth.canProcessPending() && auth.isHandler(r)">
                  <button class="btn btn-success btn-sm" (click)="approveRecord(r)" [disabled]="!r.has_all_materials">审核通过</button>
                  <button class="btn btn-danger btn-sm" (click)="returnRecord(r)">退回</button>
                </ng-container>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="empty-state" *ngIf="records.length === 0">暂无待审核记录</div>
      </div>

      <div class="modal-overlay" *ngIf="detailRecord" (click)="detailRecord = null">
        <div class="modal" style="max-width:900px" (click)="$event.stopPropagation()">
          <app-record-detail [recordId]="detailRecord!.id" (close)="detailRecord = null" (refresh)="onRefresh()"></app-record-detail>
        </div>
      </div>

      <div class="modal-overlay" *ngIf="returningRecord" (click)="returningRecord = null">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header"><h3>退回补正</h3><button class="modal-close" (click)="returningRecord = null">&times;</button></div>
          <div class="form-group"><label>退回原因</label><textarea [(ngModel)]="returnRemark" rows="3" placeholder="请说明退回原因"></textarea></div>
          <div style="text-align:right;margin-top:12px">
            <button class="btn btn-default" (click)="returningRecord = null">取消</button>
            <button class="btn btn-danger" (click)="confirmReturn()">确认退回</button>
          </div>
        </div>
      </div>

      <div class="modal-overlay" *ngIf="batchResult" (click)="batchResult = null">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header"><h3>批量审核结果</h3><button class="modal-close" (click)="batchResult = null">&times;</button></div>
          <table>
            <thead><tr><th>记录ID</th><th>结果</th><th>原因</th></tr></thead>
            <tbody>
              <tr *ngFor="let r of batchResult.results">
                <td>{{r.record_id}}</td>
                <td><span class="badge" [class.badge-passed]="r.success" [class.badge-overdue]="!r.success">{{r.success ? '成功' : '失败'}}</span></td>
                <td>{{r.reason}}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .row-overdue { background: #fff1f0 !important; }
    .text-muted { color: #999 !important; }
    .text-primary { color: #1890ff !important; font-weight: 600; }
  `]
})
export class VerificationComponent implements OnInit {
  records: MeterReadingRecord[] = [];
  stats: StatsOverview | null = null;
  keyword = '';
  dueFilter = '';
  selectedIds: number[] = [];
  detailRecord: MeterReadingRecord | null = null;
  returningRecord: MeterReadingRecord | null = null;
  returnRemark = '';
  batchResult: BatchProcessResponse | null = null;

  constructor(public api: ApiService, public auth: AuthService, private refresh: RefreshService) {}

  ngOnInit() { this.loadRecords(); this.loadStats(); }

  loadStats() { this.api.getStatsOverview().subscribe({ next: s => this.stats = s, error: () => {} }); }

  loadRecords() {
    const params: any = { status: 'pending_review' };
    if (this.keyword) params.keyword = this.keyword;
    if (this.dueFilter) params.due_status = this.dueFilter;
    this.api.listRecords(params).subscribe({ next: r => this.records = r, error: () => {} });
  }

  readingTypeLabel(t: string): string { return { normal: '正常', estimated: '估算', anomaly: '异常' }[t] || t; }
  roleLabel(s: string): string { return { window_staff: '窗口人员', supervisor: '抄表主管', manager: '营业经理' }[s] || s; }
  isOverdue(r: MeterReadingRecord): boolean { return r.due_date < new Date().toISOString().slice(0, 10); }
  isDueSoon(r: MeterReadingRecord): boolean {
    const today = new Date().toISOString().slice(0, 10);
    const soon = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    return r.due_date >= today && r.due_date <= soon;
  }

  toggleSelect(id: number) { const i = this.selectedIds.indexOf(id); if (i >= 0) this.selectedIds.splice(i, 1); else this.selectedIds.push(id); }
  toggleAll(event: Event) { const c = (event.target as HTMLInputElement).checked; this.selectedIds = c ? this.records.filter(r => r.has_all_materials && this.auth.isHandler(r)).map(r => r.id) : []; }

  viewDetail(r: MeterReadingRecord) { this.detailRecord = r; }
  onRefresh() { this.detailRecord = null; this.loadRecords(); this.loadStats(); this.refresh.triggerAll(); }

  approveRecord(r: MeterReadingRecord) {
    if (!r.has_all_materials) { alert('资料缺失，无法审核通过'); return; }
    this.api.processRecord(r.id, { action: 'approve', version: r.version }).subscribe({
      next: () => { this.loadRecords(); this.loadStats(); this.refresh.triggerAll(); },
      error: (e) => { alert(e.message || '审核失败'); }
    });
  }

  returnRecord(r: MeterReadingRecord) { this.returningRecord = r; this.returnRemark = ''; }

  confirmReturn() {
    if (!this.returnRemark) { alert('请填写退回原因'); return; }
    const r = this.returningRecord!;
    this.api.returnRecord(r.id, { remark: this.returnRemark, version: r.version }).subscribe({
      next: () => { this.returningRecord = null; this.loadRecords(); this.loadStats(); this.refresh.triggerAll(); },
      error: (e) => { alert(e.message || '退回失败'); }
    });
  }

  batchApprove() {
    this.api.batchProcess({ record_ids: this.selectedIds, action: 'approve', remark: '批量审核通过' }).subscribe({
      next: (res) => {
        this.batchResult = res;
        const failed = res.results.filter(r => !r.success);
        const keptIds = failed.map(r => r.record_id);
        this.selectedIds = keptIds;
        this.loadRecords();
        this.loadStats();
        this.refresh.triggerAll();
      },
      error: (e) => { alert(e.message || '批量处理失败'); }
    });
  }
}
