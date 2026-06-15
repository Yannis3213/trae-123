import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { WarningLevel, warningLevelLabels } from '../../models/requisition.model';

@Component({
  selector: 'app-warning-badge',
  standalone: true,
  imports: [CommonModule],
  template: `
    <span class="warning-badge" [ngClass]="'warning-' + level">
      <span class="dot"></span>
      {{ warningLevelLabels[level] }}
    </span>
  `,
  styles: [`
    .warning-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
    }
    .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }
    .warning-LOW {
      background-color: #f6ffed;
      color: #52c41a;
      .dot { background-color: #52c41a; }
    }
    .warning-MEDIUM {
      background-color: #fffbe6;
      color: #faad14;
      .dot { background-color: #faad14; }
    }
    .warning-HIGH {
      background-color: #fff7e6;
      color: #fa8c16;
      .dot { background-color: #fa8c16; }
    }
    .warning-CRITICAL {
      background-color: #fff1f0;
      color: #f5222d;
      .dot { background-color: #f5222d; }
    }
  `]
})
export class WarningBadgeComponent {
  @Input() level!: WarningLevel;
  warningLevelLabels = warningLevelLabels;
}
