import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { RefreshService } from '../../services/refresh.service';
import { RecordDetailComponent } from '../record-detail/record-detail.component';
import {
  MeterReadingRecord, StatsOverview, CreateRecordRequest, BatchProcessResponse
} from '../../models/interfaces';

@Component({
  selector: 'app-registration',
  standalone: true,
  imports: [CommonModule, FormsModule, RecordDetailComponent],
  template: `
    <div class="page">
      <div class="stats-grid">
        <div class="stat-card pending"><div class="stat-value">{{stats?.pending_review || 0}}</div><div class="stat-label">待审核</div></div>
        <div class="stat-card returned"><div class="stat-value">{{stats?.returned || 0}}</div><div class="stat-label">退回补正</div></div>
        <div class="stat-card overdue"><div class="stat-value">{{stats?.overdue || 0}}</div><div class="stat-label">逾期</div></div>
        <div class="stat-card missing"><div class="stat-value">{{stats?.missing_materials || 0}}</div><div class="stat-label">缺材料</div></div>
      </div>

      <div class="card">
        <div class="toolbar">
          <input type="text" placeholder="搜索编号/客户/地址" [(ngModel)]="keyword" (keyup.enter)="loadRecords()">
          <select [(ngModel)]="statusFilter" (change)="loadRecords()">
            <option value="">全部状态</option>
            <option value="pending_review">待审核</option>
            <option value="returned">退回补正</option>
          </select>
          <button class="btn btn-primary" (click)="loadRecords()">查询</button>
          <button class="btn btn-success" *ngIf="auth.canCreate()" (click)="showCreateForm = true">新增抄表记录</button>
          <button class="btn btn-warning" *ngIf="selectedIds.length > 0 && auth.canCreate()" (click)="batchCompleteMaterials()">
            批量补齐材料 ({{selectedIds.length}})
          </button>
        </div>

        <table>
          <thead>
            <tr>
              <th><input type="checkbox" (change)="toggleAll($event)"></th>
              <th>编号</th><th>客户</th><th>地址</th><th>用量</th><th>类型</th><th>状态</th><th>责任人</th><th>到期日</th><th>材料</th><th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let r of records" [class.row-returned]="r.status==='returned'" [class.row-overdue]="isOverdue(r)">
              <td><input type="checkbox" [checked]="selectedIds.includes(r.id)" (change)="toggleSelect(r.id)" [disabled]="!auth.isHandler(r)"></td>
              <td>{{r.meter_code}}</td>
              <td>{{r.customer_name}}</td>
              <td>{{r.customer_address}}</td>
              <td>{{r.water_usage | number:'1.0-0'}}</td>
              <td>{{readingTypeLabel(r.reading_type)}}</td>
              <td><span class="badge" [class]="statusBadge(r.status)">{{statusLabel(r.status)}}</span></td>
              <td>
                <span [class.text-muted]="!auth.isHandler(r)" [class.text-primary]="auth.isHandler(r)">
                  {{r.handler_name}} ({{roleLabel(r.handler_role)}})
                  <span class="badge badge-passed" *ngIf="auth.isHandler(r)" style="margin-left:4px">我</span>
                </span>
              </td>
              <td>{{r.due_date}} <span class="badge badge-overdue" *ngIf="isOverdue(r)">逾期</span></td>
              <td><span [class.error-msg]="!r.has_all_materials" [class.success-msg]="r.has_all_materials">{{r.has_all_materials ? '齐' : '缺'}}</span></td>
              <td>
                <button class="btn btn-default btn-sm" (click)="viewDetail(r)">详情</button>
                <button class="btn btn-primary btn-sm" *ngIf="auth.canCreate() && auth.isHandler(r) && !r.has_all_materials && (r.status==='pending_review' || r.status==='returned')" (click)="completeMaterials(r)">补齐</button>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="empty-state" *ngIf="records.length === 0">暂无记录</div>
      </div>

      <div class="modal-overlay" *ngIf="showCreateForm" (click)="showCreateForm = false">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h3>新增抄表记录</h3>
            <button class="modal-close" (click)="showCreateForm = false">&times;</button>
          </div>
          <div class="form-row">
            <div class="form-group"><label>水表编号</label><input [(ngModel)]="newRecord.meter_code"></div>
            <div class="form-group"><label>客户姓名</label><input [(ngModel)]="newRecord.customer_name"></div>
          </div>
          <div class="form-group"><label>客户地址</label><input [(ngModel)]="newRecord.customer_address"></div>
          <div class="form-row">
            <div class="form-group"><label>上期读数</label><input type="number" [(ngModel)]="newRecord.previous_reading"></div>
            <div class="form-group"><label>本期读数</label><input type="number" [(ngModel)]="newRecord.reading_value"></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>抄表日期</label><input type="date" [(ngModel)]="newRecord.reading_date"></div>
            <div class="form-group"><label>到期日</label><input type="date" [(ngModel)]="newRecord.due_date"></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>抄读类型</label>
              <select [(ngModel)]="newRecord.reading_type">
                <option value="normal">正常</option><option value="estimated">估算</option><option value="anomaly">异常</option>
              </select>
            </div>
            <div class="form-group"><label>备注</label><input [(ngModel)]="newRecord.remark"></div>
          </div>
          <div class="error-msg" *ngIf="formError">{{formError}}</div>
          <div style="text-align:right;margin-top:16px">
            <button class="btn btn-default" (click)="showCreateForm = false">取消</button>
            <button class="btn btn-primary" (click)="createRecord()" [disabled]="creating">{{creating ? '提交中...' : '提 交'}}</button>
          </div>
        </div>
      </div>

      <div class="modal-overlay" *ngIf="detailRecord" (click)="detailRecord = null">
        <div class="modal" style="max-width:900px" (click)="$event.stopPropagation()">
          <app-record-detail [recordId]="detailRecord!.id" (close)="detailRecord = null" (refresh)="onDetailRefresh()"></app-record-detail>
        </div>
      </div>

      <div class="modal-overlay" *ngIf="batchResult" (click)="batchResult = null">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header"><h3>批量处理结果</h3><button class="modal-close" (click)="batchResult = null">&times;</button></div>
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
    .row-returned { background: #fffbe6 !important; }
    .row-overdue { background: #fff1f0 !important; }
    .text-muted { color: #999 !important; }
    .text-primary { color: #1890ff !important; font-weight: 600; }
  `]
})
export class RegistrationComponent implements OnInit {
  records: MeterReadingRecord[] = [];
  stats: StatsOverview | null = null;
  keyword = '';
  statusFilter = '';
  selectedIds: number[] = [];
  showCreateForm = false;
  detailRecord: MeterReadingRecord | null = null;
  creating = false;
  formError = '';
  batchResult: BatchProcessResponse | null = null;

  newRecord: CreateRecordRequest = {
    meter_code: '', customer_name: '', customer_address: '',
    reading_value: 0, previous_reading: 0,
    reading_date: new Date().toISOString().slice(0, 10),
    due_date: '', reading_type: 'normal', remark: ''
  };

  constructor(public api: ApiService, public auth: AuthService, private refresh: RefreshService) {}

  ngOnInit() { this.loadRecords(); this.loadStats(); }

  loadStats() {
    this.api.getStatsOverview().subscribe({ next: s => this.stats = s, error: () => {} });
  }

  loadRecords() {
    const params: any = {};
    if (this.keyword) params.keyword = this.keyword;
    if (this.statusFilter) params.status = this.statusFilter;
    else params.status = 'pending_review,returned';
    this.api.listRecords(params).subscribe({ next: r => this.records = r, error: () => {} });
  }

  statusLabel(s: string): string {
    return { pending_review: '待审核', review_passed: '审核通过', synchronized: '已同步', returned: '退回补正' }[s] || s;
  }

  statusBadge(s: string): string {
    return { pending_review: 'badge-pending', review_passed: 'badge-passed', synchronized: 'badge-synced', returned: 'badge-returned' }[s] || '';
  }

  roleLabel(s: string): string {
    return { window_staff: '窗口人员', supervisor: '抄表主管', manager: '营业经理' }[s] || s;
  }

  readingTypeLabel(t: string): string {
    return { normal: '正常', estimated: '估算', anomaly: '异常' }[t] || t;
  }

  isOverdue(r: MeterReadingRecord): boolean {
    return r.due_date < new Date().toISOString().slice(0, 10) && r.status !== 'synchronized';
  }

  toggleSelect(id: number) {
    const idx = this.selectedIds.indexOf(id);
    if (idx >= 0) this.selectedIds.splice(idx, 1); else this.selectedIds.push(id);
  }

  toggleAll(event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedIds = checked ? this.records.filter(r => this.auth.isHandler(r)).map(r => r.id) : [];
  }

  viewDetail(r: MeterReadingRecord) { this.detailRecord = r; }

  onDetailRefresh() {
    this.detailRecord = null;
    this.loadRecords();
    this.loadStats();
    this.refresh.triggerAll();
  }

  completeMaterials(r: MeterReadingRecord) {
    this.api.completeMaterials(r.id, { version: r.version, has_all_materials: true }).subscribe({
      next: (updated) => {
        const idx = this.records.findIndex(x => x.id === r.id);
        if (idx >= 0) this.records[idx] = updated;
        if (this.detailRecord && this.detailRecord.id === r.id) {
          this.detailRecord = updated;
        }
        const sIdx = this.selectedIds.indexOf(r.id);
        if (sIdx >= 0) this.selectedIds.splice(sIdx, 1);
        this.loadStats();
        this.refresh.triggerAll();
      },
      error: (e) => { alert(e.message || '操作失败'); }
    });
  }

  batchCompleteMaterials() {
    this.api.batchProcess({
      record_ids: this.selectedIds,
      action: 'complete_materials',
      remark: '批量补齐材料'
    }).subscribe({
      next: (res) => {
        this.batchResult = res;
        const failedIds: number[] = [];
        res.results.forEach(r => {
          if (r.success) {
            const idx = this.records.findIndex(x => x.id === r.record_id);
            if (idx >= 0) {
              const rec = this.records[idx];
              const newStatus = rec.status === 'returned' ? 'pending_review' : rec.status;
              this.records[idx] = { ...rec, has_all_materials: true, version: rec.version + 1, status: newStatus };
            }
            if (this.detailRecord && this.detailRecord.id === r.record_id) {
              const rec = this.detailRecord;
              const newStatus = rec.status === 'returned' ? 'pending_review' : rec.status;
              this.detailRecord = { ...rec, has_all_materials: true, version: rec.version + 1, status: newStatus };
            }
          } else {
            failedIds.push(r.record_id);
          }
        });
        this.selectedIds = failedIds;
        this.loadStats();
        this.refresh.triggerAll();
      },
      error: (e) => { alert(e.message || '批量处理失败'); }
    });
  }

  createRecord() {
    this.formError = '';
    if (!this.newRecord.meter_code || !this.newRecord.customer_name || !this.newRecord.due_date) {
      this.formError = '请填写必填项（编号、客户名、到期日）';
      return;
    }
    this.creating = true;
    this.api.createRecord(this.newRecord).subscribe({
      next: () => { this.showCreateForm = false; this.creating = false; this.loadRecords(); this.loadStats(); },
      error: (e) => { this.formError = e.message || '创建失败'; this.creating = false; }
    });
  }
}
