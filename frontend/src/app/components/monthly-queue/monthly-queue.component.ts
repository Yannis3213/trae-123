import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApplicationService } from '../../services/application.service';
import {
  MonthlyQueueItem,
  Statistics,
  StatusLabels,
  TypeLabels,
  WarningLabels,
  RoleLabels
} from '../../models';

@Component({
  selector: 'app-monthly-queue',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="container">
      <div class="info-box">
        <strong>月底集中处理队列说明：</strong>
        <ul>
          <li>按预警等级排序（高 > 中 > 低），同级按截止日期排序</li>
          <li>红色边框：高优先级，需紧急处理</li>
          <li>黄色边框：中优先级，需尽快处理</li>
          <li>蓝色边框：低优先级，按时处理即可</li>
          <li>护士长（审核主管）不能替院区主任归档，护理员（登记员）不能跳处理环节</li>
        </ul>
      </div>

      <div class="stats-row">
        <div class="stat-card">
          <div class="label">全部待处理</div>
          <div class="value">{{ queue.length }}</div>
        </div>
        <div class="stat-card">
          <div class="label">草稿（待提交）</div>
          <div class="value" style="color: #1890ff;">{{ statistics?.draft || 0 }}</div>
        </div>
        <div class="stat-card">
          <div class="label">待办理</div>
          <div class="value" style="color: #fa8c16;">{{ statistics?.pending_handle || 0 }}</div>
        </div>
        <div class="stat-card">
          <div class="label">待归档</div>
          <div class="value" style="color: #52c41a;">{{ statistics?.pending_archive || 0 }}</div>
        </div>
      </div>

      <div class="card">
        <h2 style="margin: 0 0 16px 0;">月底集中处理队列</h2>
        
        <div *ngIf="queue.length === 0" style="text-align: center; padding: 40px; color: #888;">
          暂无待处理事项
        </div>

        <div 
          *ngFor="let item of queue" 
          class="queue-item {{ item.warning_level }}"
        >
          <div class="queue-info">
            <h4>{{ item.elder_name }} - {{ item.application_no }}</h4>
            <div class="meta">
              <span class="badge badge-{{ getStatusBadgeClass(item.status) }}" style="margin-right: 8px;">
                {{ StatusLabels[item.status] }}
              </span>
              <span [ngClass]="getTypeClass(item.application_type)" style="margin-right: 8px;">
                {{ TypeLabels[item.application_type] }}
              </span>
              <span class="badge badge-warning-{{ item.warning_level }}">
                预警: {{ WarningLabels[item.warning_level] }}
              </span>
            </div>
          </div>
          <div>
            <div style="font-size: 13px; color: #888;">责任人</div>
            <div style="font-weight: 500;">
              {{ item.responsible_person }}
              <div style="font-size: 12px; color: #666;">
                {{ RoleLabels[item.responsible_role] }}
              </div>
            </div>
          </div>
          <div>
            <div style="font-size: 13px; color: #888;">截止日期</div>
            <div style="font-weight: 500;" [ngClass]="isOverdue(item.due_date) ? 'text-danger' : ''">
              {{ item.due_date }}
              <div *ngIf="isOverdue(item.due_date)" style="font-size: 12px;">
                (已逾期)
              </div>
            </div>
          </div>
          <div>
            <button class="btn btn-primary" (click)="viewDetail(item.application_id)">
              查看详情
            </button>
          </div>
        </div>
      </div>

      <div class="card">
        <h3 class="section-title">状态流转规则</h3>
        <table>
          <thead>
            <tr>
              <th>当前状态</th>
              <th>目标状态</th>
              <th>可操作角色</th>
              <th>业务线</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><span class="badge badge-draft">草稿</span></td>
              <td><span class="badge badge-pending">待复核</span></td>
              <td>探视登记员</td>
              <td><span class="business-line-indicator line-registration">探视申请登记 → 过程核验</span></td>
            </tr>
            <tr>
              <td><span class="badge badge-pending">待复核</span></td>
              <td><span class="badge badge-draft">草稿</span></td>
              <td>探视审核主管</td>
              <td><span class="business-line-indicator line-verification">过程核验 → 探视申请登记</span></td>
            </tr>
            <tr>
              <td><span class="badge badge-pending">待复核</span></td>
              <td><span class="badge badge-pending">待复核</span></td>
              <td>探视审核主管</td>
              <td><span class="business-line-indicator line-verification">过程核验（办理）</span></td>
            </tr>
            <tr>
              <td><span class="badge badge-pending">待复核</span></td>
              <td><span class="badge badge-archived">已归档</span></td>
              <td>养老护理院复核负责人</td>
              <td><span class="business-line-indicator line-review">过程核验 → 复核归档</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `
})
export class MonthlyQueueComponent implements OnInit {
  queue: MonthlyQueueItem[] = [];
  statistics: Statistics | null = null;
  StatusLabels = StatusLabels;
  TypeLabels = TypeLabels;
  WarningLabels = WarningLabels;
  RoleLabels = RoleLabels;

  constructor(
    private applicationService: ApplicationService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.applicationService.getStatistics().subscribe(stats => {
      this.statistics = stats;
    });
    this.applicationService.getMonthlyQueue().subscribe(queue => {
      this.queue = queue;
    });
  }

  getStatusBadgeClass(status: string): string {
    const map: Record<string, string> = {
      'draft': 'draft',
      'pending_review': 'pending',
      'archived': 'archived'
    };
    return map[status] || 'draft';
  }

  getTypeClass(type: string): string {
    const map: Record<string, string> = {
      'normal': 'text-success',
      'missing_docs': 'text-warning',
      'overdue': 'text-danger',
      'correction': 'text-warning',
      'conflict': 'text-danger'
    };
    return map[type] || '';
  }

  isOverdue(dueDate: string): boolean {
    return new Date(dueDate) < new Date(new Date().toDateString());
  }

  viewDetail(id: number): void {
    this.router.navigate(['/applications', id]);
  }
}
