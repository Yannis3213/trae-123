import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ConsumptionCheckEvidence, CheckResult, checkResultLabels } from '../../models/requisition.model';

@Component({
  selector: 'app-verification-evidence-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="evidence-form">
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">核对日期 <span class="required">*</span></label>
          <input
            type="date"
            class="form-input"
            [(ngModel)]="formData.checkDate"
            [disabled]="!editable"
          />
        </div>
        <div class="form-group">
          <label class="form-label">核对人 <span class="required">*</span></label>
          <input
            type="text"
            class="form-input"
            [(ngModel)]="formData.checkOperator"
            [disabled]="!editable"
            placeholder="请输入核对人"
          />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">实际消耗 <span class="required">*</span></label>
          <input
            type="number"
            class="form-input"
            [(ngModel)]="formData.actualConsumption"
            [disabled]="!editable"
            placeholder="请输入实际消耗"
            (change)="calculateDifference()"
          />
        </div>
        <div class="form-group">
          <label class="form-label">理论消耗 <span class="required">*</span></label>
          <input
            type="number"
            class="form-input"
            [(ngModel)]="formData.theoreticalConsumption"
            [disabled]="!editable"
            placeholder="请输入理论消耗"
            (change)="calculateDifference()"
          />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">差异</label>
          <input
            type="number"
            class="form-input"
            [(ngModel)]="formData.difference"
            disabled
          />
        </div>
        <div class="form-group">
          <label class="form-label">核对结果 <span class="required">*</span></label>
          <select
            class="form-input"
            [(ngModel)]="formData.checkResult"
            [disabled]="!editable"
          >
            <option value="">请选择</option>
            <option [value]="'PASS'">通过</option>
            <option [value]="'FAIL'">不通过</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">备注</label>
        <textarea
          class="form-textarea"
          [(ngModel)]="formData.remark"
          [disabled]="!editable"
          placeholder="请输入备注"
          rows="3"
        ></textarea>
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
    .form-input,
    .form-textarea {
      padding: 8px 12px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
      font-size: 14px;
      transition: all 0.3s;
      font-family: inherit;
    }
    .form-input:focus,
    .form-textarea:focus {
      outline: none;
      border-color: #1890ff;
      box-shadow: 0 0 0 2px rgba(24, 144, 255, 0.2);
    }
    .form-input:disabled,
    .form-textarea:disabled {
      background: #f5f5f5;
      color: #8c8c8c;
      cursor: not-allowed;
    }
    .form-textarea {
      resize: vertical;
      min-height: 80px;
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
export class VerificationEvidenceFormComponent implements OnInit {
  @Input() evidence!: ConsumptionCheckEvidence | undefined;
  @Input() editable = false;
  @Output() save = new EventEmitter<Partial<ConsumptionCheckEvidence>>();
  @Output() cancel = new EventEmitter<void>();

  checkResultLabels = checkResultLabels;

  formData: Partial<ConsumptionCheckEvidence> = {
    checkDate: '',
    actualConsumption: 0,
    theoreticalConsumption: 0,
    difference: 0,
    checkOperator: '',
    checkResult: 'PASS',
    remark: '',
    attachmentUrl: ''
  };

  ngOnInit(): void {
    if (this.evidence) {
      this.formData = { ...this.evidence };
    }
  }

  get isValid(): boolean {
    return !!(
      this.formData.checkDate &&
      this.formData.actualConsumption !== undefined &&
      this.formData.theoreticalConsumption !== undefined &&
      this.formData.checkResult &&
      this.formData.checkOperator
    );
  }

  calculateDifference(): void {
    const actual = this.formData.actualConsumption || 0;
    const theoretical = this.formData.theoreticalConsumption || 0;
    this.formData.difference = Math.round((actual - theoretical) * 100) / 100;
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
