import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  FormArray,
  Validators,
} from '@angular/forms';
import { RenewalTask, ExceptionLog, EvidenceItem } from '../../interfaces/task.interface';

function safeJsonParse(str: string | null | undefined): any {
  if (!str) return {};
  try {
    return JSON.parse(str);
  } catch {
    return {};
  }
}

@Component({
  selector: 'app-task-register',
  templateUrl: './task-register.component.html',
  styleUrls: ['./task-register.component.css'],
})
export class TaskRegisterComponent implements OnInit {
  @Input() task!: RenewalTask;
  @Input() readonly = false;
  @Output() submitted = new EventEmitter<any>();

  registerForm!: FormGroup;
  previousExceptions: ExceptionLog[] = [];

  constructor(private fb: FormBuilder) {}

  ngOnInit(): void {
    this.initForm();
    if (this.task.status === 'to_correct') {
      this.previousExceptions = this.task.exception_logs || [];
    }
  }

  initForm(): void {
    const reminderData = safeJsonParse(this.task.registration_reminder);
    const quoteData = safeJsonParse(this.task.quote_confirm);
    const writebackData = safeJsonParse(this.task.policy_writeback);
    const existingEvidence: EvidenceItem[] = [];

    this.registerForm = this.fb.group({
      registration_reminder: this.fb.group({
        reminder_date: [reminderData.reminder_date || '', this.readonly ? [] : Validators.required],
        reminder_channel: [reminderData.reminder_channel || '', this.readonly ? [] : Validators.required],
        reminder_content: [reminderData.reminder_content || '', this.readonly ? [] : Validators.required],
        reminder_note: [reminderData.reminder_note || ''],
      }),
      quote_confirm: this.fb.group({
        quote_amount: [quoteData.quote_amount || '', this.readonly ? [] : Validators.required],
        quote_date: [quoteData.quote_date || '', this.readonly ? [] : Validators.required],
        quote_document_id: [quoteData.quote_document_id || '', this.readonly ? [] : Validators.required],
        quote_note: [quoteData.quote_note || ''],
      }),
      policy_writeback: this.fb.group({
        policy_no: [writebackData.policy_no || '', this.readonly ? [] : Validators.required],
        writeback_date: [writebackData.writeback_date || '', this.readonly ? [] : Validators.required],
        premium_amount: [writebackData.premium_amount || '', this.readonly ? [] : Validators.required],
        writeback_note: [writebackData.writeback_note || ''],
      }),
      evidences: this.fb.array(
        existingEvidence.length > 0
          ? existingEvidence.map((e) => this.createEvidenceItem(e))
          : this.readonly ? [] : [this.createEvidenceItem()]
      ),
      assigned_to: [this.task.assigned_to || ''],
      remark: [''],
    });
  }

  createEvidenceItem(data?: Partial<EvidenceItem>): FormGroup {
    const defaultCategory =
      this.task.status === 'to_correct' ? 'resubmit' : 'submit';
    return this.fb.group({
      category: [data?.category || defaultCategory, this.readonly ? [] : Validators.required],
      file_name: [data?.file_name || '', this.readonly ? [] : Validators.required],
      file_path: [data?.file_path || ''],
      remark: [data?.remark || ''],
    });
  }

  get evidenceArray(): FormArray {
    return this.registerForm.get('evidences') as FormArray;
  }

  addEvidence(): void {
    if (this.readonly) return;
    this.evidenceArray.push(this.createEvidenceItem());
  }

  removeEvidence(index: number): void {
    if (this.readonly) return;
    if (this.evidenceArray.length > 1) {
      this.evidenceArray.removeAt(index);
    }
  }

  simulateUpload(index: number): void {
    if (this.readonly) return;
    const mockFile = {
      file_name: `evidence_${Date.now()}.pdf`,
      file_path: `/uploads/evidence_${Date.now()}.pdf`,
    };
    this.evidenceArray.at(index).patchValue(mockFile);
  }

  onSubmit(): void {
    if (this.readonly) return;
    if (this.registerForm.invalid) {
      this.markAllAsTouched();
      return;
    }
    const formVal = this.registerForm.value;
    const emitData: any = {
      remark: formVal.remark,
      evidences: (formVal.evidences || []).filter((e: any) => e.file_name),
    };
    if (this.task.status === 'draft') {
      emitData.assigned_to = formVal.assigned_to || this.task.assigned_to;
    }
    emitData.registration_reminder = JSON.stringify(formVal.registration_reminder);
    emitData.quote_confirm = JSON.stringify(formVal.quote_confirm);
    emitData.policy_writeback = JSON.stringify(formVal.policy_writeback);
    this.submitted.emit(emitData);
  }

  markAllAsTouched(): void {
    this.registerForm.markAllAsTouched();
    Object.values(this.registerForm.controls).forEach((control) => {
      if (control instanceof FormGroup) {
        Object.values(control.controls).forEach((c) => c.markAsTouched());
      }
    });
    this.evidenceArray.controls.forEach((g) => {
      if (g instanceof FormGroup) {
        Object.values(g.controls).forEach((c) => c.markAsTouched());
      }
    });
  }

  isToCorrect(): boolean {
    return this.task.status === 'to_correct';
  }

  getButtonText(): string {
    return this.task.status === 'draft' ? '提交登记' : '重新提交';
  }

  isRequiredCategory(cat: string): boolean {
    if (this.task.status === 'to_correct') {
      return cat === 'resubmit';
    }
    return cat === 'submit';
  }
}
