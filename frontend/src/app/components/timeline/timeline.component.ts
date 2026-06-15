import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { OperationTrace } from '../../models/requisition.model';

@Component({
  selector: 'app-timeline',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="timeline">
      <div class="timeline-item" *ngFor="let log of logs; let last = last" [class.last]="last">
        <div class="timeline-dot"></div>
        <div class="timeline-content">
          <div class="timeline-header">
            <span class="action">{{ log.action }}</span>
            <span class="time">{{ formatTime(log.time) }}</span>
          </div>
          <div class="timeline-meta">
            <span class="operator">{{ log.operator }}</span>
            <span class="role-tag">{{ log.role }}</span>
          </div>
          <div class="timeline-remark" *ngIf="log.remark">
            备注：{{ log.remark }}
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .timeline {
      padding-left: 8px;
    }
    .timeline-item {
      position: relative;
      padding-left: 24px;
      padding-bottom: 20px;
    }
    .timeline-item.last {
      padding-bottom: 0;
    }
    .timeline-item::before {
      content: '';
      position: absolute;
      left: 5px;
      top: 10px;
      bottom: -10px;
      width: 2px;
      background: #f0f0f0;
    }
    .timeline-item.last::before {
      display: none;
    }
    .timeline-dot {
      position: absolute;
      left: 0;
      top: 4px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #1890ff;
      border: 2px solid #fff;
      box-shadow: 0 0 0 2px #1890ff;
    }
    .timeline-content {
      background: #fafafa;
      border-radius: 6px;
      padding: 12px;
    }
    .timeline-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
    }
    .action {
      font-size: 14px;
      font-weight: 600;
      color: #262626;
    }
    .time {
      font-size: 12px;
      color: #8c8c8c;
    }
    .timeline-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 4px;
    }
    .operator {
      font-size: 13px;
      color: #595959;
    }
    .role-tag {
      font-size: 11px;
      padding: 1px 6px;
      background: #e6f7ff;
      color: #1890ff;
      border-radius: 4px;
    }
    .timeline-remark {
      font-size: 12px;
      color: #8c8c8c;
      margin-top: 4px;
      padding-top: 4px;
      border-top: 1px dashed #f0f0f0;
    }
  `]
})
export class TimelineComponent {
  @Input() logs: OperationTrace[] = [];

  formatTime(time: string): string {
    const date = new Date(time);
    return date.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
}
