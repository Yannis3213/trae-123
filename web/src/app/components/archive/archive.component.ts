import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { RefreshService } from '../../services/refresh.service';
import { RecordDetailComponent } from '../record-detail/record-detail.component';
import { MeterReadingRecord, StatsOverview, BatchProcessResponse } from '../../models/interfaces';

@Component({
  selector: 'app-archive',
  standalone: true,
  imports: [CommonModule, FormsModule, RecordDetailComponent],
  template: `
    <div class="page">
      <div class="stats-grid">
        <div class="stat-card passed"><div class="stat-value">{{stats?.review_passed || 0}}</div><div class="stat-label">审核通过</div></div>
        <div class="stat-card synced"><div class="stat-value">{{stats?.synchronized || 0}}</div><div class="stat-label">已同步</div></div>
        <div class="stat-card overdue"><div class="stat-value">{{stats?.overdue || 0}}</div><div class="stat-label">逾期</div></div>
      </div>

      <div class="card">
        <div class="card-title">复核归档 — 营业经理收口</div>
        <div class="toolbar">
          <input type="text" placeholder="搜索编号/客户/地址" [(ngModel)]="keyword" (keyup.enter)="loadRecords()">
          <select [(ngModel)]="statusFilter" (change)="loadRecords()">
            <option value="review_passed">审核通过</option>
            <option value="synchronized">已同步</option>
          </select>
          <button class="btn btn-primary" (click)="loadRecords()">查询</button>
          <button class="btn btn-success" *ngIf="auth.canProcessPassed() && selectedIds.length > 0" (click)="batchSync()">
            批量同步 ({{selectedIds.length}})
          </button>
        </div>

        <table>
          <thead>
            <tr>
              <th><input type="checkbox" (change)="toggleAll($event)"></th>
              <th>编号</th><th>客户</th><th>用量</th><th>责任人</th><th>到期日</th><th>状态</th><th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let r of records" [class.row-overdue]="isOverdue(r)">
              <td><input type="checkbox" [checked]="selectedIds.includes(r.id)" (change)="toggleSelect(r.id)" [disabled]="r.status==='synchronized' || !auth.isHandler(r)"></td>
              <td>{{r.meter_code}}</td>
              <td>{{r.customer_name}}</td>
              <td>{{r.water_usage | number:'1.0-0'}}</td>
              <td>
                <span [class.text-muted]="!auth.isHandler(r)" [class.text-primary]="auth.isHandler(r)">
                  {{r.handler_name}} ({{roleLabel(r.handler_role)}})
                  <span class="badge badge-passed" *ngIf="auth.isHandler(r)" style="margin-left:4px">我</span>
                </span>
              </td>
              <td>{{r.due_date}} <span class="badge badge-overdue" *ngIf="isOverdue(r)">逾期</span></td>
              <td>
                <span class="badge" [class.badge-passed]="r.status==='review_passed'" [class.badge-synced]="r.status==='synchronized'">
                  {{statusLabel(r.status)}}
                </span>
              </td>
              <td>
                <button class="btn btn-default btn-sm" (click)="viewDetail(r)">详情</button>
                <ng-container *ngIf="auth.canProcessPassed() && auth.isHandler(r) && r.status==='review_passed'">
                  <button class="btn btn-success btn-sm" (click)="syncRecord(r)">同步</button>
                  <button class="btn btn-danger btn-sm" (click)="returnRecord(r)">退回</button>
                </ng-container>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="empty-state" *ngIf="records.length === 0">暂无记录</div>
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
          <div class="modal-header"><h3>批量同步结果</h3><button class="modal-close" (click)="batchResult = null">&times;</button></div>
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
export class ArchiveComponent implements OnInit {
  records: MeterReadingRecord[] = [];
  stats: StatsOverview | null = null;
  keyword = '';
  statusFilter = 'review_passed';
  selectedIds: number[] = [];
  detailRecord: MeterReadingRecord | null = null;
  returningRecord: MeterReadingRecord | null = null;
  returnRemark = '';
  batchResult: BatchProcessResponse | null = null;

  constructor(public api: ApiService, public auth: AuthService, private refresh: RefreshService) {}

  ngOnInit() { this.loadRecords(); this.loadStats(); }

  loadStats() { this.api.getStatsOverview().subscribe({ next: s => this.stats = s, error: () => {} }); }

  loadRecords() {
    const params: any = { status: this.statusFilter };
    if (this.keyword) params.keyword = this.keyword;
    this.api.listRecords(params).subscribe({ next: r => this.records = r, error: () => {} });
  }

  statusLabel(s: string): string { return { pending_review: '待审核', review_passed: '审核通过', synchronized: '已同步', returned: '退回补正' }[s] || s; }
  roleLabel(s: string): string { return { window_staff: '窗口人员', supervisor: '抄表主管', manager: '营业经理' }[s] || s; }
  isOverdue(r: MeterReadingRecord): boolean { return r.due_date < new Date().toISOString().slice(0, 10) && r.status !== 'synchronized'; }

  toggleSelect(id: number) { const i = this.selectedIds.indexOf(id); if (i >= 0) this.selectedIds.splice(i, 1); else this.selectedIds.push(id); }
  toggleAll(event: Event) { const c = (event.target as HTMLInputElement).checked; this.selectedIds = c ? this.records.filter(r => r.status === 'review_passed' && this.auth.isHandler(r)).map(r => r.id) : []; }

  viewDetail(r: MeterReadingRecord) { this.detailRecord = r; }
  onRefresh() { this.detailRecord = null; this.loadRecords(); this.loadStats(); this.refresh.triggerAll(); }

  syncRecord(r: MeterReadingRecord) {
    this.api.processRecord(r.id, { action: 'sync', version: r.version }).subscribe({
      next: () => { this.loadRecords(); this.loadStats(); this.refresh.triggerAll(); },
      error: (e) => { alert(e.message || '同步失败'); }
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

  batchSync() {
    this.api.batchProcess({ record_ids: this.selectedIds, action: 'sync', remark: '批量同步' }).subscribe({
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
