import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { RecordDetailComponent } from '../record-detail/record-detail.component';
import { DueWarningItem } from '../../models/interfaces';

@Component({
  selector: 'app-due-warnings',
  standalone: true,
  imports: [CommonModule, RecordDetailComponent],
  template: `
    <div class="page">
      <div class="card">
        <div class="card-title">到期预警队列</div>
        <div class="legend">
          <span class="badge badge-normal">正常</span>
          <span class="badge badge-due-soon">临期（3天内）</span>
          <span class="badge badge-overdue">逾期</span>
        </div>
        <table>
          <thead>
            <tr><th>预警</th><th>编号</th><th>客户</th><th>到期日</th><th>状态</th><th>责任人角色</th><th>操作</th></tr>
          </thead>
          <tbody>
            <ng-container *ngFor="let item of warnings">
              <tr [class.row-overdue]="item.due_status==='overdue'" [class.row-due-soon]="item.due_status==='due_soon'">
                <td>
                  <span class="badge" [class.badge-normal]="item.due_status==='normal'" [class.badge-due-soon]="item.due_status==='due_soon'" [class.badge-overdue]="item.due_status==='overdue'">
                    {{dueStatusLabel(item.due_status)}}
                  </span>
                </td>
                <td>{{item.record.meter_code}}</td>
                <td>{{item.record.customer_name}}</td>
                <td>{{item.record.due_date}}</td>
                <td><span class="badge" [class.badge-pending]="item.record.status==='pending_review'" [class.badge-passed]="item.record.status==='review_passed'" [class.badge-returned]="item.record.status==='returned'">{{statusLabel(item.record.status)}}</span></td>
                <td>{{roleLabel(item.record.handler_role)}}</td>
                <td><button class="btn btn-default btn-sm" (click)="viewDetail(item.record)">详情</button></td>
              </tr>
            </ng-container>
          </tbody>
        </table>
        <div class="empty-state" *ngIf="warnings.length === 0">无预警记录</div>
      </div>

      <div class="modal-overlay" *ngIf="detailRecord" (click)="detailRecord = null">
        <div class="modal" style="max-width:900px" (click)="$event.stopPropagation()">
          <app-record-detail [recordId]="detailRecord!.id" (close)="detailRecord = null" (refresh)="detailRecord = null; loadWarnings()"></app-record-detail>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .legend { display: flex; gap: 12px; margin-bottom: 16px; }
    .row-overdue { background: #fff1f0 !important; }
    .row-due-soon { background: #fffbe6 !important; }
  `]
})
export class DueWarningsComponent implements OnInit {
  warnings: DueWarningItem[] = [];
  detailRecord: any = null;

  constructor(private api: ApiService, public auth: AuthService) {}

  ngOnInit() { this.loadWarnings(); }

  loadWarnings() {
    this.api.getDueWarnings().subscribe({
      next: (items) => { this.warnings = items.sort((a, b) => a.due_status === 'overdue' ? -1 : b.due_status === 'overdue' ? 1 : a.due_status === 'due_soon' ? -1 : 1); },
      error: () => {}
    });
  }

  dueStatusLabel(s: string): string { return { normal: '正常', due_soon: '临期', overdue: '逾期' }[s] || s; }
  statusLabel(s: string): string { return { pending_review: '待审核', review_passed: '审核通过', synchronized: '已同步', returned: '退回补正' }[s] || s; }
  roleLabel(s: string): string { return { window_staff: '窗口人员', supervisor: '抄表主管', manager: '营业经理' }[s] || s; }

  viewDetail(r: any) { this.detailRecord = r; }
}
