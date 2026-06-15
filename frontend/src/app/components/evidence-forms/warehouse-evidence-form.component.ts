import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FeedStockInEvidence } from '../../models/requisition.model';

@Component({
  selector: 'app-warehouse-evidence-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="evidence-form">
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">入库单号 <span class="required">*</span></label>
          <input
            type="text"
            class="form-input"
            [(ngModel)]="formData.stockInNo"
            [disabled]="!editable"
            placeholder="请输入入库单号"
          />
        </div>
        <div class="form-group">
          <label class="form-label">供应商 <span class="required">*</span></label>
          <input
            type="text"
            class="form-input"
            [(ngModel)]="formData.supplier"
            [disabled]="!editable"
            placeholder="请输入供应商"
          />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">批次号 <span class="required">*</span></label>
          <input
            type="text"
            class="form-input"
            [(ngModel)]="formData.batchNo"
            [disabled]="!editable"
            placeholder="请输入批次号"
          />
        </div>
        <div class="form-group">
          <label class="form-label">数量 <span class="required">*</span></label>
          <input
            type="number"
            class="form-input"
            [(ngModel)]="formData.quantity"
            [disabled]="!editable"
            placeholder="请输入数量"
          />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">单位</label>
          <input
            type="text"
            class="form-input"
            [(ngModel)]="formData.unit"
            [disabled]="!editable"
            placeholder="请输入单位"
          />
        </div>
        <div class="form-group">
          <label class="form-label">入库日期 <span class="required">*</span></label>
          <input
            type="date"
            class="form-input"
            [(ngModel)]="formData.stockInDate"
            [disabled]="!editable"
          />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">操作人 <span class="required">*</span></label>
          <input
            type="text"
            class="form-input"
            [(ngModel)]="formData.operator"
            [disabled]="!editable"
            placeholder="请输入操作人"
          />
        </div>
        <div class="form-group">
          <label class="form-label">附件链接</label>
          <input
            type="text"
            class="form-input"
            [(ngModel)]="formData.attachmentUrl"
            [disabled]="!editable"
            placeholder="请输入附件链接"
          />
        </div>
      </div>
      <div class="form-actions" *ngIf="editable">
        <button class="btn btn-default" (click)="onCancel()">取消</button>
        <button class="btn btn-primary" (click)="onSave()" [disabled]="!isValid">
          保存
        </button>
      </div>
    </div>
  `,
  styles: [`
    .evidence-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    .form-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .form-label {
      font-size: 13px;
      color: #595959;
      font-weight: 500;
    }
    .required {
      color: #ff4d4f;
    }
    .form-input {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      font-size: 14px;
      transition: all 0.3s;
    }
    .form-input:focus {
      outline: none;
      border-color: #1890ff;
      box-shadow: 0 0 0 2px rgba(24, 144, 255, 0.2);
    }
    .form-input:disabled {
      background: #f5f5f5;
      color: #8c8c8c;
      cursor: not-allowed;
    }
    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding-top: 8px;
    }
    .btn {
      padding: 8px 20px;
      border-radius: 6px;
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
export class WarehouseEvidenceFormComponent implements OnInit {
  @Input() evidence!: FeedStockInEvidence | undefined;
  @Input() editable = false;
  @Output() save = new EventEmitter<Partial<FeedStockInEvidence>>();
  @Output() cancel = new EventEmitter<void>();

  formData: Partial<FeedStockInEvidence> = {
    stockInNo: '',
    supplier: '',
    batchNo: '',
    quantity: 0,
    unit: 'kg',
    stockInDate: '',
    operator: '',
    attachmentUrl: ''
  };

  ngOnInit(): void {
    if (this.evidence) {
      this.formData = { ...this.evidence };
    }
  }

  get isValid(): boolean {
    return !!(
      this.formData.stockInNo &&
      this.formData.supplier &&
      this.formData.batchNo &&
      this.formData.quantity &&
      this.formData.stockInDate &&
      this.formData.operator
    );
  }

  onSave(): void {
    if (this.isValid) {
      this.save.emit(this.formData);
    }
  }

  onCancel(): void {
    this.cancel.emit();
  }
}
