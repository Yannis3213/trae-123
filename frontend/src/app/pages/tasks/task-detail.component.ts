import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  RenewalTask,
  Attachment,
  ProcessingRecord,
  AuditNote,
  ExceptionLog,
  TaskStatus,
  STATUS_LABELS,
  PRIORITY_LABELS,
  ROLE_LABELS,
  EvidenceItem,
} from '../../interfaces/task.interface';
import { TaskService } from '../../services/task.service';
import { AuthService } from '../../services/auth.service';

function safeJsonParse(str: string | null | undefined): any {
  if (!str) return {};
  try {
    return JSON.parse(str);
  } catch {
    return {};
  }
}

@Component({
  selector: 'app-task-detail',
  templateUrl: './task-detail.component.html',
  styleUrls: ['./task-detail.component.css'],
})
export class TaskDetailComponent implements OnInit {
  task!: RenewalTask;
  attachments: Attachment[] = [];
  processing_records: ProcessingRecord[] = [];
  audit_notes: AuditNote[] = [];
  exception_logs: ExceptionLog[] = [];
  activeTab: 'register' | 'verify' | 'archive' = 'register';
  version: number = 1;
  isManager = false;
  isUnderwriter = false;
  isAuditor = false;
  loading = true;

  readonly statusLabels = STATUS_LABELS;
  readonly priorityLabels = PRIORITY_LABELS;
  readonly roleLabels = ROLE_LABELS;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private taskService: TaskService,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.setRoleFlags();
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.getTask(id);
    }
  }

  setRoleFlags(): void {
    const role = this.authService.getRole();
    this.isManager = role === 'manager';
    this.isUnderwriter = role === 'underwriter';
    this.isAuditor = role === 'auditor';
  }

  getTask(id: string): void {
    this.loading = true;
    this.taskService.getTask(id).subscribe({
      next: (task) => {
        this.task = task;
        this.attachments = task.attachments || [];
        this.processing_records = task.processing_records || [];
        this.audit_notes = task.audit_notes || [];
        this.exception_logs = task.exception_logs || [];
        this.version = task.version;
        this.setDefaultTab();
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      },
    });
  }

  setDefaultTab(): void {
    const status = this.task.status;
    if (this.isManager && (status === 'draft' || status === 'to_correct')) {
      this.activeTab = 'register';
    } else if (this.isUnderwriter && (status === 'verifying' || status === 'pending_verify')) {
      this.activeTab = 'verify';
    } else if (this.isAuditor && status === 'pending_archive') {
      this.activeTab = 'archive';
    } else {
      if (status === 'draft' || status === 'to_correct' || status === 'pending_verify') {
        this.activeTab = 'register';
      } else if (status === 'verifying') {
        this.activeTab = 'verify';
      } else {
        this.activeTab = 'archive';
      }
    }
  }

  get isRegisterEditable(): boolean {
    return (
      this.isManager &&
      (this.task?.status === 'draft' || this.task?.status === 'to_correct')
    );
  }

  get isVerifyEditable(): boolean {
    return this.isUnderwriter && this.task?.status === 'verifying';
  }

  get isArchiveEditable(): boolean {
    return this.isAuditor && this.task?.status === 'pending_archive';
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

  get sortedRecords(): ProcessingRecord[] {
    return [...this.processing_records].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  get sortedAuditNotes(): AuditNote[] {
    return [...this.audit_notes].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  get sortedExceptionLogs(): ExceptionLog[] {
    return [...this.exception_logs].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  transformEvidences(formEvidences: any[] | undefined): EvidenceItem[] | undefined {
    if (!formEvidences || formEvidences.length === 0) return undefined;
    return formEvidences.map((e) => ({
      file_name: e.file_name,
      file_path: e.file_path,
      category: e.category,
      remark: e.remark,
    }));
  }

  onRegisterSubmitted(data: any): void {
    const status = this.task.status;
    const evidences = this.transformEvidences(data.evidences || data.evidence);
    const payload: any = {
      version: this.task.version,
      remark: data.remark,
      evidences,
    };
    if (status === 'draft') {
      payload.assigned_to = data.assigned_to || this.task.assigned_to || this.authService.getCurrentUserId();
    }
    const apiCall =
      status === 'draft'
        ? this.taskService.submitTask(this.task.id, payload)
        : this.taskService.resubmitTask(this.task.id, payload);
    apiCall.subscribe({
      next: () => {
        this.getTask(this.task.id);
      },
    });
  }

  onVerifySubmitted(data: any): void {
    const evidences = this.transformEvidences(data.evidences || data.evidence);
    const payload: any = {
      version: this.task.version,
      decision: data.decision,
      remark: data.remark,
      evidences,
    };
    if (data.decision === 'reject') {
      payload.exception_type = data.exception_type;
      payload.exception_reason = data.exception_reason;
    }
    this.taskService.verifyTask(this.task.id, payload).subscribe({
      next: () => {
        this.getTask(this.task.id);
      },
    });
  }

  onArchiveSubmitted(data: any): void {
    const evidences = this.transformEvidences(data.evidences || data.evidence);
    this.taskService.archiveTask(this.task.id, {
      version: this.task.version,
      decision: data.decision,
      audit_note: data.audit_note,
      remark: data.remark,
      evidences,
    }).subscribe({
      next: () => {
        this.getTask(this.task.id);
      },
    });
  }

  backToList(): void {
    this.router.navigate(['/tasks']);
  }

  formatDate(dateStr: string | null | undefined): string {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
