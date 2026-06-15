import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, NavigationEnd } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { RefreshService } from '../../services/refresh.service';
import { RecordDetailComponent } from '../record-detail/record-detail.component';
import { DueWarningItem } from '../../models/interfaces';
import { filter } from 'rxjs/operators';

interface WarningGroup {
  handler_name: string;
  handler_role: string;
  normal_count: number;
  due_soon_count: number;
  overdue_count: number;
  items: DueWarningItem[];
}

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

        <div class="warning-group" *ngFor="let group of groups" [class.group-mine]="isMyGroup(group)">
          <div class="group-header">
            <div class="group-title">
              <span class="handler-name" [class.text-primary]="isMyGroup(group)">{{group.handler_name}}</span>
              <span class="handler-role">({{roleLabel(group.handler_role)}})</span>
              <span class="badge badge-passed" *ngIf="isMyGroup(group)" style="margin-left:4px">我</span>
            </div>
            <div class="group-stats">
              <span class="badge badge-normal">{{group.normal_count}} 正常</span>
              <span class="badge badge-due-soon">{{group.due_soon_count}} 临期</span>
              <span class="badge badge-overdue">{{group.overdue_count}} 逾期</span>
            </div>
          </div>
          <table>
            <thead>
              <tr><th>预警</th><th>编号</th><th>客户</th><th>到期日</th><th>状态</th><th>操作</th></tr>
            </thead>
            <tbody>
              <tr *ngFor="let item of group.items" [class.row-overdue]="item.due_status==='overdue'" [class.row-due-soon]="item.due_status==='due_soon'">
                <td>
                  <span class="badge" [class.badge-normal]="item.due_status==='normal'" [class.badge-due-soon]="item.due_status==='due_soon'" [class.badge-overdue]="item.due_status==='overdue'">
                    {{dueStatusLabel(item.due_status)}}
                  </span>
                </td>
                <td>{{item.record.meter_code}}</td>
                <td>{{item.record.customer_name}}</td>
                <td>{{item.record.due_date}}</td>
                <td><span class="badge" [class.badge-pending]="item.record.status==='pending_review'" [class.badge-passed]="item.record.status==='review_passed'" [class.badge-returned]="item.record.status==='returned'">{{statusLabel(item.record.status)}}</span></td>
                <td><button class="btn btn-default btn-sm" (click)="viewDetail(item.record)">详情</button></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="empty-state" *ngIf="groups.length === 0">无预警记录</div>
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
    .warning-group { margin-bottom: 24px; border: 1px solid #e8e8e8; border-radius: 8px; overflow: hidden; }
    .warning-group.group-mine { border-color: #1890ff; box-shadow: 0 2px 8px rgba(24, 144, 255, 0.15); }
    .group-header { padding: 12px 16px; background: #f5f5f5; display: flex; justify-content: space-between; align-items: center; }
    .group-mine .group-header { background: #e6f7ff; }
    .group-title { font-weight: 600; font-size: 15px; }
    .handler-name { color: #1a1a1a; }
    .handler-role { color: #888; font-weight: normal; margin-left: 8px; font-size: 13px; }
    .group-stats { display: flex; gap: 8px; }
    .text-primary { color: #1890ff !important; font-weight: 600; }
  `]
})
export class DueWarningsComponent implements OnInit {
  warnings: DueWarningItem[] = [];
  groups: WarningGroup[] = [];
  detailRecord: any = null;

  constructor(private api: ApiService, public auth: AuthService, private router: Router, private refresh: RefreshService) {}

  ngOnInit() {
    this.loadWarnings();
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.loadWarnings());
    this.refresh.refreshWarnings$.subscribe(() => this.loadWarnings());
  }

  loadWarnings() {
    this.api.getDueWarnings().subscribe({
      next: (items) => {
        this.warnings = items.sort((a, b) => {
          const order = { overdue: 0, due_soon: 1, normal: 2 };
          return order[a.due_status as keyof typeof order] - order[b.due_status as keyof typeof order];
        });
        this.groupByHandler();
      },
      error: () => {}
    });
  }

  groupByHandler() {
    const map = new Map<string, WarningGroup>();
    for (const item of this.warnings) {
      const key = `${item.handler_name}_${item.record.handler_role}`;
      if (!map.has(key)) {
        map.set(key, {
          handler_name: item.handler_name,
          handler_role: item.record.handler_role,
          normal_count: 0,
          due_soon_count: 0,
          overdue_count: 0,
          items: []
        });
      }
      const group = map.get(key)!;
      if (item.due_status === 'normal') group.normal_count++;
      else if (item.due_status === 'due_soon') group.due_soon_count++;
      else if (item.due_status === 'overdue') group.overdue_count++;
      group.items.push(item);
    }
    this.groups = Array.from(map.values()).sort((a, b) => {
      const aOverdue = a.overdue_count > 0 ? 1 : 0;
      const bOverdue = b.overdue_count > 0 ? 1 : 0;
      return bOverdue - aOverdue || b.due_soon_count - a.due_soon_count;
    });
  }

  dueStatusLabel(s: string): string { return { normal: '正常', due_soon: '临期', overdue: '逾期' }[s] || s; }
  statusLabel(s: string): string { return { pending_review: '待审核', review_passed: '审核通过', synchronized: '已同步', returned: '退回补正' }[s] || s; }
  roleLabel(s: string): string { return { window_staff: '窗口人员', supervisor: '抄表主管', manager: '营业经理' }[s] || s; }
  isMyGroup(g: WarningGroup): boolean { return g.handler_name === this.auth.getUserName(); }

  viewDetail(r: any) { this.detailRecord = r; }
}
