import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RequisitionStatus, statusLabels, getStatusLabel } from '../../models/requisition.model';

@Component({
  selector: 'app-status-tag',
  standalone: true,
  imports: [CommonModule],
  template: `
    <span class="status-tag" [ngClass]="tagClass">
      {{ displayText }}
    </span>
  `,
  styles: [`
    .status-tag {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 500;
      line-height: 1.5;
    }
    .status-PENDING_VERIFY {
      background-color: #e6f7ff;
      color: #1890ff;
      border: 1px solid #91d5ff;
    }
    .status-PENDING_ARCHIVE {
      background-color: #fff7e6;
      color: #fa8c16;
      border: 1px solid #ffd591;
    }
    .status-VERIFY_FAILED {
      background-color: #fff1f0;
      color: #f5222d;
      border: 1px solid #ffa39e;
    }
    .status-VERIFY_COMPLETED {
      background-color: #f6ffed;
      color: #52c41a;
      border: 1px solid #b7eb8f;
    }
  `]
})
export class StatusTagComponent {
  @Input() status!: RequisitionStatus;
  @Input() vetVerified?: boolean;
  statusLabels = statusLabels;

  get displayText(): string {
    return getStatusLabel(this.status, this.vetVerified);
  }

  get tagClass(): string {
    if (this.status === 'PENDING_VERIFY' && this.vetVerified) {
      return 'status-PENDING_ARCHIVE';
    }
    return 'status-' + this.status;
  }
}
