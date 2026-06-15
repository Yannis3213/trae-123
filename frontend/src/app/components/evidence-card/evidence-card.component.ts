import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

export type EvidenceType = 'warehouse' | 'requisition' | 'verification';

@Component({
  selector: 'app-evidence-card',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="evidence-card" [class.has-evidence]="hasEvidence" [class.clickable]="editable">
      <div class="card-header">
        <span class="card-icon">{{ icon }}</span>
        <span class="card-title">{{ title }}</span>
        <span class="card-status" [class.missing]="!hasEvidence">
          {{ hasEvidence ? '已上传' : '未上传' }}
        </span>
      </div>
      <div class="card-body" *ngIf="hasEvidence">
        <ng-content></ng-content>
      </div>
      <div class="card-body empty" *ngIf="!hasEvidence">
        <span class="empty-icon">📄</span>
        <span class="empty-text">暂无证据</span>
      </div>
      <div class="card-footer" *ngIf="editable">
        <button class="btn-link" (click)="onViewClick()">
          {{ hasEvidence ? '查看详情' : '上传证据' }}
        </button>
      </div>
    </div>
  `,
  styles: [`
    .evidence-card {
      background: #fff;
      border: 1px solid #f0f0f0;
      border-radius: 8px;
      overflow: hidden;
      transition: all 0.3s;
    }
    .evidence-card.has-evidence {
      border-color: #d9f7be;
    }
    .evidence-card.clickable {
      cursor: pointer;
    }
    .evidence-card.clickable:hover {
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
      transform: translateY(-1px);
    }
    .card-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      border-bottom: 1px solid #f0f0f0;
      background: #fafafa;
    }
    .card-icon {
      font-size: 18px;
    }
    .card-title {
      flex: 1;
      font-size: 14px;
      font-weight: 600;
      color: #262626;
    }
    .card-status {
      font-size: 12px;
      padding: 2px 8px;
      border-radius: 4px;
      background: #f6ffed;
      color: #52c41a;
    }
    .card-status.missing {
      background: #fff1f0;
      color: #ff4d4f;
    }
    .card-body {
      padding: 16px;
    }
    .card-body.empty {
      text-align: center;
      padding: 32px 16px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }
    .empty-icon {
      font-size: 32px;
      opacity: 0.3;
    }
    .empty-text {
      font-size: 13px;
      color: #bfbfbf;
    }
    .card-footer {
      padding: 8px 16px;
      border-top: 1px solid #f0f0f0;
      text-align: right;
    }
    .btn-link {
      background: none;
      border: none;
      color: #1890ff;
      font-size: 13px;
      cursor: pointer;
      padding: 4px 8px;
      border-radius: 4px;
      transition: background 0.3s;
    }
    .btn-link:hover {
      background: #e6f7ff;
    }
  `]
})
export class EvidenceCardComponent {
  @Input() title!: string;
  @Input() icon!: string;
  @Input() hasEvidence = false;
  @Input() editable = false;
  @Output() view = new EventEmitter<void>();

  onViewClick(): void {
    this.view.emit();
  }
}
