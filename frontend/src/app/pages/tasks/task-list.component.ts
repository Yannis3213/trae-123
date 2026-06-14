import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { TaskService } from '../../services/task.service';
import { AuthService } from '../../services/auth.service';
import {
  RenewalTask,
  TaskStats,
  UserRole,
  STATUS_LABELS,
  PRIORITY_LABELS,
  TaskStatus,
  TaskPriority,
  BatchSubmitItem,
  BatchResultItem,
  BatchProcessResult,
  TaskListParams,
} from '../../interfaces/task.interface';

type BatchAction =
  | 'submit'
  | 'start_verify'
  | 'verify_pass'
  | 'verify_reject'
  | 'archive_approve'
  | 'archive_reject'
  | 'resubmit';

const BATCH_ACTION_LABELS: Record<BatchAction, string> = {
  submit: '批量提交',
  start_verify: '批量开始核验',
  verify_pass: '批量核验通过',
  verify_reject: '批量退回补正',
  archive_approve: '批量办结',
  archive_reject: '批量驳回',
  resubmit: '批量重提交',
};

@Component({
  selector: 'app-task-list',
  templateUrl: './task-list.component.html',
  styleUrls: ['./task-list.component.css'],
})
export class TaskListComponent implements OnInit {
  readonly statusLabels = STATUS_LABELS;
  readonly priorityLabels = PRIORITY_LABELS;
  readonly batchActionLabels = BATCH_ACTION_LABELS;

  tasks: RenewalTask[] = [];
  stats: TaskStats | null = null;

  filterForm: FormGroup;
  page = 1;
  page_size = 10;
  total = 0;

  selectedTasks = new Set<string>();
  batchModal = false;
  batchAction: BatchAction = 'submit';
  batchRemark = '';
  batchProcessResult: BatchProcessResult = {
    results: [],
    total_count: 0,
    success_count: 0,
    fail_count: 0,
  };
  batchResultModal = false;
  batchProcessing = false;

  constructor(
    private fb: FormBuilder,
    private taskService: TaskService,
    private authService: AuthService,
    private router: Router
  ) {
    this.filterForm = this.fb.group({
      status: [''],
      priority: [''],
      assigned_to: [''],
      deadline_before: [''],
      deadline_after: [''],
      keyword: [''],
    });
  }

  ngOnInit(): void {
    this.getTaskStats();
    this.loadTasks();
  }

  get isManager(): boolean {
    return this.authService.getRole() === 'manager';
  }

  get isUnderwriter(): boolean {
    return this.authService.getRole() === 'underwriter';
  }

  get isAuditor(): boolean {
    return this.authService.getRole() === 'auditor';
  }

  getTaskStats(): void {
    this.taskService.getTaskStats().subscribe({
      next: (stats) => {
        this.stats = stats;
      },
      error: () => {
        this.stats = {
          status_counts: {
            draft: 0,
            pending_verify: 0,
            verifying: 0,
            to_correct: 0,
            pending_archive: 0,
            archived: 0,
            rejected: 0,
          },
          my_pending: 0,
          rules: {
            registration: '',
            verification: '',
            archive: '',
          },
        };
      },
    });
  }

  loadTasks(): void {
    const raw: any = this.filterForm.value;
    const params: TaskListParams = {
      page: this.page,
      page_size: this.page_size,
    };
    if (raw.status) params.status = raw.status;
    if (raw.priority) params.priority = raw.priority;
    if (raw.assigned_to) params.assigned_to = Number(raw.assigned_to);
    if (raw.deadline_after) params.deadline_after = raw.deadline_after;
    if (raw.deadline_before) params.deadline_before = raw.deadline_before;
    if (raw.keyword) params.keyword = raw.keyword;

    this.taskService.getTasks(params).subscribe({
      next: (resp) => {
        this.tasks = resp.items;
        this.total = resp.total;
        this.page = resp.page;
        this.page_size = resp.page_size;
      },
      error: () => {
        this.tasks = [];
        this.total = 0;
      },
    });
  }

  resetFilters(): void {
    this.filterForm.reset({
      status: '',
      priority: '',
      assigned_to: '',
      deadline_before: '',
      deadline_after: '',
      keyword: '',
    });
    this.page = 1;
    this.loadTasks();
  }

  onSearch(): void {
    this.page = 1;
    this.loadTasks();
  }

  onPageChange(newPage: number): void {
    if (newPage < 1 || newPage > this.totalPages) return;
    this.page = newPage;
    this.loadTasks();
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.total / this.page_size));
  }

  get pages(): number[] {
    const result: number[] = [];
    const total = this.totalPages;
    const current = this.page;
    let start = Math.max(1, current - 2);
    let end = Math.min(total, start + 4);
    start = Math.max(1, end - 4);
    for (let i = start; i <= end; i++) result.push(i);
    return result;
  }

  get isAllSelected(): boolean {
    return this.tasks.length > 0 && this.tasks.every((t) => this.selectedTasks.has(t.id));
  }

  toggleSelectAll(): void {
    if (this.isAllSelected) {
      this.tasks.forEach((t) => this.selectedTasks.delete(t.id));
    } else {
      this.tasks.forEach((t) => this.selectedTasks.add(t.id));
    }
  }

  toggleSelect(id: string): void {
    if (this.selectedTasks.has(id)) {
      this.selectedTasks.delete(id);
    } else {
      this.selectedTasks.add(id);
    }
  }

  isOverdue(task: RenewalTask): boolean {
    if (!task.renewal_deadline) return false;
    if (task.status === 'archived' || task.status === 'rejected') return false;
    return new Date(task.renewal_deadline) < new Date();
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

  openBatchModal(action: BatchAction): void {
    if (this.selectedTasks.size === 0) {
      alert('请先选择任务');
      return;
    }
    this.batchAction = action;
    this.batchRemark = '';
    this.batchProcessResult = {
      results: [],
      total_count: 0,
      success_count: 0,
      fail_count: 0,
    };
    this.batchResultModal = false;
    this.batchModal = true;
  }

  closeBatchModal(): void {
    this.batchModal = false;
  }

  closeBatchResultModal(): void {
    this.batchResultModal = false;
  }

  buildBatchItem(task: RenewalTask, action: BatchAction, remark?: string): BatchSubmitItem {
    const item: BatchSubmitItem = {
      task_id: task.id,
      action: action,
      data: {
        version: task.version,
      },
    };
    if (remark) item.data.remark = remark;

    if (action === 'submit') {
      item.data.assigned_to = task.assigned_to || this.authService.getCurrentUserId() || undefined;
    }
    if (action === 'start_verify') {
    }
    if (action === 'verify_pass') {
      item.data.decision = 'pass';
    }
    if (action === 'verify_reject') {
      item.data.decision = 'reject';
      item.data.exception_type = item.data.exception_type || 'other';
      item.data.exception_reason = item.data.exception_reason || remark || '批量退回';
    }
    if (action === 'archive_approve') {
      item.data.decision = 'approve';
      item.data.audit_note = remark || '批量审核通过';
    }
    if (action === 'archive_reject') {
      item.data.decision = 'reject';
      item.data.audit_note = remark || '批量驳回';
    }
    return item;
  }

  batchProcess(): void {
    const items: BatchSubmitItem[] = [];
    this.tasks
      .filter((t) => this.selectedTasks.has(t.id))
      .forEach((t) => {
        items.push(this.buildBatchItem(t, this.batchAction, this.batchRemark));
      });

    if (items.length === 0) {
      alert('请先选择任务');
      return;
    }

    this.batchProcessing = true;

    this.taskService.batchProcess(items).subscribe({
      next: (result: BatchProcessResult) => {
        this.batchProcessing = false;
        this.batchProcessResult = result;
        this.batchModal = false;
        this.batchResultModal = true;
        this.selectedTasks.clear();
        this.getTaskStats();
        this.loadTasks();
      },
      error: (err) => {
        this.batchProcessing = false;
        const failedItems: BatchResultItem[] = this.tasks
          .filter((t) => this.selectedTasks.has(t.id))
          .map((t) => ({
            task_id: t.id,
            task_no: t.task_no,
            success: false,
            message: err?.error?.message || '处理失败',
            action: this.batchAction,
          }));
        this.batchProcessResult = {
          results: failedItems,
          total_count: failedItems.length,
          success_count: 0,
          fail_count: failedItems.length,
        };
        this.batchModal = false;
        this.batchResultModal = true;
      },
    });
  }

  viewDetail(id: string): void {
    this.router.navigate(['/tasks', id]);
  }

  getStatusClass(status: TaskStatus): string {
    return `status-${status}`;
  }

  getPriorityClass(priority: TaskPriority): string {
    return `priority-${priority}`;
  }

  get batchSuccessCount(): number {
    return this.batchProcessResult.success_count;
  }

  get batchFailCount(): number {
    return this.batchProcessResult.fail_count;
  }
}
