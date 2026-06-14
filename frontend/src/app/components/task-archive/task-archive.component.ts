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
  selector: 'app-task-archive',
  templateUrl: './task-archive.component.html',
  styleUrls: ['./task-archive.component.css'],
})
export class TaskArchiveComponent implements OnInit {
  @Input() task!: RenewalTask;
  @Output() submitted = new EventEmitter<any>();

  archiveForm!: FormGroup;
  isEditable = false;

  constructor(private fb: FormBuilder) {}

  ngOnInit(): void {
    this.isEditable = this.task.status === 'pending_archive';
    this.initForm();
  }

  initForm(): void {
    const reminderData = safeJsonParse(this.task.registration_reminder);
    const quoteData = safeJsonParse(this.task.quote_confirm);
    const writebackData = safeJsonParse(this.task.policy_writeback);
    const existingEvidence: EvidenceItem[] = [];

    this.archiveForm = this.fb.group({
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
      decision: ['', this.isEditable ? Validators.required : []],
      evidences: this.fb.array(
        existingEvidence.length > 0
          ? existingEvidence.map((e) => this.createEvidenceItem(e))
          : this.isEditable ? [this.createEvidenceItem()] : []
      ),
      audit_note: ['', this.isEditable ? Validators.required : []],
      remark: [''],
    });
  }

  createEvidenceItem(data?: Partial<EvidenceItem>): FormGroup {
    return this.fb.group({
      category: [data?.category || 'archive', this.isEditable ? Validators.required : []],
      file_name: [data?.file_name || '', this.isEditable ? Validators.required : []],
      file_path: [data?.file_path || ''],
      remark: [data?.remark || ''],
    });
  }

  get evidenceArray(): FormArray {
    return this.archiveForm.get('evidences') as FormArray;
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
      file_name: `archive_evidence_${Date.now()}.pdf`,
      file_path: `/uploads/archive_${Date.now()}.pdf`,
    };
    this.evidenceArray.at(index).patchValue(mockFile);
  }

  get isReject(): boolean {
    return this.archiveForm?.get('decision')?.value === 'reject';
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

  get verifyData(): any {
    return {};
  }

  onSubmit(): void {
    if (!this.isEditable) return;
    if (this.archiveForm.invalid) {
      this.markAllAsTouched();
      return;
    }
    const formVal = this.archiveForm.value;
    this.submitted.emit({
      decision: formVal.decision,
      audit_note: formVal.audit_note,
      remark: formVal.remark,
      evidences: (formVal.evidences || []).filter((e: any) => e.file_name),
      registration_reminder: JSON.stringify(formVal.registration_reminder),
      quote_confirm: JSON.stringify(formVal.quote_confirm),
      policy_writeback: JSON.stringify(formVal.policy_writeback),
    });
  }

  markAllAsTouched(): void {
    this.archiveForm.markAllAsTouched();
    this.evidenceArray.controls.forEach((g) => {
      if (g instanceof FormGroup) {
        Object.values(g.controls).forEach((c) => c.markAsTouched());
      }
    });
  }
}
