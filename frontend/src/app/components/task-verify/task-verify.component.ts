import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  FormArray,
  Validators,
} from '@angular/forms';
import { RenewalTask, EvidenceItem } from '../../interfaces/task.interface';

function safeJsonParse(str: string | null | undefined): any {
  if (!str) return {};
  try {
    return JSON.parse(str);
  } catch {
    return {};
  }
}

@Component({
  selector: 'app-task-verify',
  templateUrl: './task-verify.component.html',
  styleUrls: ['./task-verify.component.css'],
})
export class TaskVerifyComponent implements OnInit {
  @Input() task!: RenewalTask;
  @Output() submitted = new EventEmitter<any>();

  verifyForm!: FormGroup;
  isEditable = false;

  constructor(private fb: FormBuilder) {}

  ngOnInit(): void {
    this.isEditable = this.task.status === 'verifying';
    this.initForm();
  }

  initForm(): void {
    const reminderData = safeJsonParse(this.task.registration_reminder);
    const quoteData = safeJsonParse(this.task.quote_confirm);
    const writebackData = safeJsonParse(this.task.policy_writeback);
    const existingEvidence: EvidenceItem[] = [];

    this.verifyForm = this.fb.group({
      registration_reminder: this.fb.group({
        reminder_date: [reminderData.reminder_date || ''],
        reminder_channel: [reminderData.reminder_channel || ''],
        reminder_content: [reminderData.reminder_content || ''],
        reminder_note: [reminderData.reminder_note || ''],
      }),
      quote_confirm: this.fb.group({
        quote_amount: [quoteData.quote_amount || ''],
        quote_date: [quoteData.quote_date || ''],
        quote_document_id: [quoteData.quote_document_id || ''],
        quote_note: [quoteData.quote_note || ''],
      }),
      policy_writeback: this.fb.group({
        policy_no: [writebackData.policy_no || ''],
        writeback_date: [writebackData.writeback_date || ''],
        premium_amount: [writebackData.premium_amount || ''],
        writeback_note: [writebackData.writeback_note || ''],
      }),
      decision: [
        '',
        this.isEditable ? Validators.required : [],
      ],
      evidences: this.fb.array(
        existingEvidence.length > 0
          ? existingEvidence.map((e) => this.createEvidenceItem(e))
          : this.isEditable ? [this.createEvidenceItem()] : []
      ),
      exception_type: [''],
      exception_reason: [''],
      remark: [''],
    });

    if (this.isEditable) {
      this.setupConditionalValidators();
    }
  }

  setupConditionalValidators(): void {
    const decisionControl = this.verifyForm.get('decision');
    if (decisionControl) {
      decisionControl.valueChanges.subscribe((value) => {
        const exceptionType = this.verifyForm.get('exception_type');
        const exceptionReason = this.verifyForm.get('exception_reason');

        if (value === 'reject') {
          exceptionType?.setValidators([Validators.required]);
          exceptionReason?.setValidators([Validators.required]);
        } else {
          exceptionType?.clearValidators();
          exceptionReason?.clearValidators();
        }
        exceptionType?.updateValueAndValidity();
        exceptionReason?.updateValueAndValidity();
      });
    }
  }

  createEvidenceItem(data?: Partial<EvidenceItem>): FormGroup {
    return this.fb.group({
      category: [data?.category || 'verify', this.isEditable ? Validators.required : []],
      file_name: [data?.file_name || '', this.isEditable ? Validators.required : []],
      file_path: [data?.file_path || ''],
      remark: [data?.remark || ''],
    });
  }

  get evidenceArray(): FormArray {
    return this.verifyForm.get('evidences') as FormArray;
  }

  addEvidence(): void {
    if (!this.isEditable) return;
    this.evidenceArray.push(this.createEvidenceItem());
  }

  removeEvidence(index: number): void {
    if (!this.isEditable) return;
    if (this.evidenceArray.length > 1) {
      this.evidenceArray.removeAt(index);
    }
  }

  simulateUpload(index: number): void {
    if (!this.isEditable) return;
    const mockFile = {
      file_name: `verify_evidence_${Date.now()}.pdf`,
      file_path: `/uploads/verify_${Date.now()}.pdf`,
    };
    this.evidenceArray.at(index).patchValue(mockFile);
  }

  get isReject(): boolean {
    return this.verifyForm?.get('decision')?.value === 'reject';
  }

  get registrationData(): any {
    return safeJsonParse(this.task?.registration_reminder);
  }

  get quoteData(): any {
    return safeJsonParse(this.task?.quote_confirm);
  }

  get writebackData(): any {
    return safeJsonParse(this.task?.policy_writeback);
  }

  onSubmit(): void {
    if (!this.isEditable) return;
    if (this.evidenceArray.length === 0) {
      alert('请至少上传一份核验证据');
      return;
    }
    if (this.verifyForm.invalid) {
      this.markAllAsTouched();
      return;
    }
    const formVal = this.verifyForm.value;
    this.submitted.emit({
      decision: formVal.decision,
      remark: formVal.remark,
      exception_type: formVal.exception_type,
      exception_reason: formVal.exception_reason,
      evidences: (formVal.evidences || []).filter((e: any) => e.file_name),
      registration_reminder: JSON.stringify(formVal.registration_reminder),
      quote_confirm: JSON.stringify(formVal.quote_confirm),
      policy_writeback: JSON.stringify(formVal.policy_writeback),
    });
  }

  markAllAsTouched(): void {
    this.verifyForm.markAllAsTouched();
    this.evidenceArray.controls.forEach((g) => {
      if (g instanceof FormGroup) {
        Object.values(g.controls).forEach((c) => c.markAsTouched());
      }
    });
  }
}
