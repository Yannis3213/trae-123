import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="modal-overlay" *ngIf="visible" (click)="handleOverlayClick()">
      <div class="modal" [class.modal-lg]="size === 'large'" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <span class="modal-title">{{ title }}</span>
          <button class="modal-close" (click)="handleClose()">×</button>
        </div>
        <div class="modal-body">
          <ng-content></ng-content>
        </div>
        <div class="modal-footer" *ngIf="showFooter">
          <button class="btn btn-default" (click)="handleCancel()">{{ cancelText }}</button>
          <button class="btn btn-primary" (click)="handleConfirm()" [disabled]="confirmDisabled">
            {{ confirmText }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      animation: fadeIn 0.2s;
    }
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .modal {
      background: #fff;
      border-radius: 8px;
      width: 520px;
      max-width: 90vw;
      max-height: 80vh;
      display: flex;
      flex-direction: column;
      animation: slideIn 0.2s;
    }
    .modal-lg {
      width: 720px;
    }
    @keyframes slideIn {
      from {
        opacity: 0;
        transform: translateY(-20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 24px;
      border-bottom: 1px solid #f0f0f0;
    }
    .modal-title {
      font-size: 16px;
      font-weight: 600;
      color: #262626;
    }
    .modal-close {
      background: none;
      border: none;
      font-size: 24px;
      color: #bfbfbf;
      cursor: pointer;
      line-height: 1;
      padding: 0;
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 4px;
      transition: all 0.3s;
    }
    .modal-close:hover {
      background: #f5f5f5;
      color: #262626;
    }
    .modal-body {
      padding: 24px;
      overflow-y: auto;
      flex: 1;
    }
    .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding: 12px 24px;
      border-top: 1px solid #f0f0f0;
    }
    .btn {
      padding: 8px 20px;
      border-radius: 4px;
      font-size: 14px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.3s;
    }
    .btn-default {
      background: #fff;
      border-color: #d9d9d9;
      color: #262626;
    }
    .btn-default:hover {
      border-color: #1890ff;
      color: #1890ff;
    }
    .btn-primary {
      background: #1890ff;
      border-color: #1890ff;
      color: #fff;
    }
    .btn-primary:hover:not([disabled]) {
      background: #40a9ff;
      border-color: #40a9ff;
    }
    .btn-primary[disabled] {
      background: #d9d9d9;
      border-color: #d9d9d9;
      cursor: not-allowed;
    }
  `]
})
export class ModalComponent {
  @Input() visible = false;
  @Input() title = '';
  @Input() size: 'normal' | 'large' = 'normal';
  @Input() showFooter = true;
  @Input() confirmText = '确定';
  @Input() cancelText = '取消';
  @Input() confirmDisabled = false;
  @Input() closeOnOverlay = true;
  @Output() close = new EventEmitter<void>();
  @Output() confirm = new EventEmitter<void>();
  @Output() cancel = new EventEmitter<void>();

  handleClose(): void {
    this.close.emit();
  }

  handleCancel(): void {
    this.cancel.emit();
  }

  handleConfirm(): void {
    this.confirm.emit();
  }

  handleOverlayClick(): void {
    if (this.closeOnOverlay) {
      this.close.emit();
    }
  }
}
