import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { NzTableQueryParams } from 'ng-zorro-antd/table';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Subject } from 'rxjs';
import {
  ReleaseApplication,
  ApplicationListParams,
  ApplicationStatus,
  PriorityLevel,
  UserRole,
  STATUS_LABELS,
  STATUS_COLORS,
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  ROLE_LABELS,
  ATTACHMENT_TYPE_LABELS,
  RejectType
} from '../../../models/application.model';
import { ApplicationService } from '../../../services/application.service';
import { UserService } from '../../../services/user.service';

interface QueueTab {
  key: string;
  label: string;
}

@Component({
  selector: 'app-application-list',
  templateUrl: './application-list.component.html',
  styleUrls: ['./application-list.component.css']
})
export class ApplicationListComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  searchForm!: FormGroup;
  dateRange: Date[] = [];
  loading = false;
  dataSet: ReleaseApplication[] = [];
  total = 0;
  pageIndex = 1;
  pageSize = 10;

  currentRole: UserRole = 'registrar';
  currentTabKey = 'all';
  queueTabs: QueueTab[] = [];

  allChecked = false;
  indeterminate = false;
  checkedIds = new Set<number>();

  statusOptions = [
    { value: 'all', label: '全部' },
    { value: 'pending_correction' as ApplicationStatus, label: STATUS_LABELS.pending_correction },
    { value: 'reviewing' as ApplicationStatus, label: STATUS_LABELS.reviewing },
    { value: 'completed' as ApplicationStatus, label: STATUS_LABELS.completed }
  ];
  priorityOptions = [
    { value: '' as any, label: '全部' },
    { value: 'low' as PriorityLevel, label: PRIORITY_LABELS.low },
    { value: 'medium' as PriorityLevel, label: PRIORITY_LABELS.medium },
    { value: 'high' as PriorityLevel, label: PRIORITY_LABELS.high },
    { value: 'urgent' as PriorityLevel, label: PRIORITY_LABELS.urgent }
  ];
  attachmentTypeLabels = ATTACHMENT_TYPE_LABELS;

  rejectModalVisible = false;
  rejectForm!: FormGroup;
  rejectLoading = false;
  batchRejectIds: number[] = [];

  approveModalVisible = false;
  approveRemark = '';
  approveLoading = false;
  batchApproveIds: number[] = [];

  roleQueueMap: Record<UserRole, QueueTab[]> = {
    registrar: [
      { key: 'all', label: '全部' },
      { key: 'mine', label: '我发起的' },
      { key: 'my_correction', label: '待我补正' }
    ],
    auditor: [
      { key: 'my_pending', label: '待我处理' },
      { key: 'my_done', label: '我已办理' },
      { key: 'all', label: '全部' }
    ],
    reviewer: [
      { key: 'my_pending', label: '待我处理' },
      { key: 'my_done', label: '我已办理' },
      { key: 'all', label: '全部' }
    ],
    project_assistant: [
      { key: 'my_projects', label: '我的项目' },
      { key: 'my_correction', label: '待补正' }
    ],
    dev_lead: [
      { key: 'my_projects', label: '我的项目' },
      { key: 'reviewing', label: '复核中' }
    ],
    delivery_manager: [
      { key: 'my_projects', label: '我的项目' },
      { key: 'all', label: '全部' }
    ]
  };

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private applicationService: ApplicationService,
    private userService: UserService,
    private modal: NzModalService,
    private message: NzMessageService
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.initRejectForm();
    this.initCurrentRole();
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initForm(): void {
    this.searchForm = this.fb.group({
      applicationNo: [''],
      projectName: [''],
      outsourcingCompany: [''],
      status: ['all'],
      priority: [''],
      isOverdue: [false],
      createdFrom: [null],
      createdTo: [null]
    });
  }

  private initRejectForm(): void {
    this.rejectForm = this.fb.group({
      reason: ['', []],
      rejectType: ['return_correction' as RejectType]
    });
  }

  private initCurrentRole(): void {
    const user = this.userService.getCurrentUser();
    if (user?.role) {
      this.currentRole = user.role as UserRole;
    }
    this.queueTabs = this.roleQueueMap[this.currentRole] || this.roleQueueMap.registrar;
    if (this.queueTabs.length > 0) {
      this.currentTabKey = this.queueTabs[0].key;
    }
  }

  getStatusLabel(status: ApplicationStatus): string {
    return STATUS_LABELS[status];
  }

  getStatusColor(status: ApplicationStatus, isOverdue: boolean): string {
    if (isOverdue && status !== 'completed') return 'red';
    return STATUS_COLORS[status];
  }

  getPriorityLabel(priority: PriorityLevel): string {
    return PRIORITY_LABELS[priority];
  }

  getPriorityColor(priority: PriorityLevel): string {
    return PRIORITY_COLORS[priority];
  }

  onTabChange(index: number): void {
    this.currentTabKey = this.queueTabs[index]?.key || 'all';
    this.pageIndex = 1;
    this.loadData();
  }

  onQueryParamsChange(params: NzTableQueryParams): void {
    const { pageSize, pageIndex } = params;
    this.pageIndex = pageIndex;
    this.pageSize = pageSize;
    this.loadData();
  }

  async loadData(): Promise<void> {
    this.loading = true;
    const formValue = this.searchForm.getRawValue();
    const params: ApplicationListParams = {
      page: this.pageIndex,
      pageSize: this.pageSize,
      applicationNo: formValue.applicationNo || undefined,
      projectName: formValue.projectName || undefined,
      outsourcingCompany: formValue.outsourcingCompany || undefined,
      status: formValue.status || undefined,
      priority: formValue.priority || undefined,
      isOverdue: formValue.isOverdue || undefined,
      createdFrom: this.dateRange && this.dateRange[0] ? this.dateRange[0].toISOString() : undefined,
      createdTo: this.dateRange && this.dateRange[1] ? this.dateRange[1].toISOString() : undefined,
      queueType: this.currentTabKey
    };

    const res = await this.applicationService.getList(params);
    if (res) {
      this.dataSet = res.list;
      this.total = res.total;
    }
    this.loading = false;
    this.refreshCheckedStatus();
  }

  onSearch(): void {
    this.pageIndex = 1;
    this.loadData();
  }

  onReset(): void {
    this.searchForm.reset({
      status: 'all',
      priority: '',
      isOverdue: false
    });
    this.dateRange = [];
    this.pageIndex = 1;
    this.loadData();
  }

  onCreate(): void {
    this.router.navigate(['/application/create']);
  }

  onView(id: number): void {
    this.router.navigate(['/application', id]);
  }

  onEdit(id: number): void {
    this.router.navigate(['/application', id, 'edit']);
  }

  onCorrection(id: number): void {
    this.router.navigate(['/application', id, 'correction']);
  }

  onApprove(id: number): void {
    this.batchApproveIds = [id];
    this.approveModalVisible = true;
    this.approveRemark = '';
  }

  onReject(id: number): void {
    this.batchRejectIds = [id];
    this.rejectForm.reset({
      reason: '',
      rejectType: 'return_correction'
    });
    this.rejectModalVisible = true;
  }

  onRowClick(data: ReleaseApplication): void {
    this.router.navigate(['/application', data.id]);
  }

  canShowCorrection(data: ReleaseApplication): boolean {
    if (data.status !== 'pending_correction') return false;
    return this.currentRole === 'registrar' || this.currentRole === 'project_assistant';
  }

  canShowApprove(data: ReleaseApplication): boolean {
    if (data.status !== 'reviewing') return false;
    return this.currentRole === 'auditor' || this.currentRole === 'reviewer';
  }

  canShowReject(data: ReleaseApplication): boolean {
    return this.canShowApprove(data);
  }

  onAllChecked(checked: boolean): void {
    this.dataSet.forEach(data => {
      if (checked) {
        this.checkedIds.add(data.id);
      } else {
        this.checkedIds.delete(data.id);
      }
    });
    this.refreshCheckedStatus();
  }

  onItemChecked(id: number, checked: boolean): void {
    if (checked) {
      this.checkedIds.add(id);
    } else {
      this.checkedIds.delete(id);
    }
    this.refreshCheckedStatus();
  }

  refreshCheckedStatus(): void {
    const allIds = this.dataSet.map(d => d.id);
    this.allChecked = allIds.length > 0 && allIds.every(id => this.checkedIds.has(id));
    this.indeterminate = allIds.some(id => this.checkedIds.has(id)) && !this.allChecked;
  }

  onBatchApprove(): void {
    if (this.checkedIds.size === 0) {
      this.message.warning('请先选择要办理的数据');
      return;
    }
    this.batchApproveIds = Array.from(this.checkedIds);
    this.approveModalVisible = true;
    this.approveRemark = '';
  }

  onBatchReject(): void {
    if (this.checkedIds.size === 0) {
      this.message.warning('请先选择要退回的数据');
      return;
    }
    this.batchRejectIds = Array.from(this.checkedIds);
    this.rejectForm.reset({
      reason: '',
      rejectType: 'return_correction'
    });
    this.rejectModalVisible = true;
  }

  async onBatchExport(): Promise<void> {
    const ids = this.checkedIds.size > 0 ? Array.from(this.checkedIds) : undefined;
    const formValue = this.searchForm.getRawValue();
    const params: ApplicationListParams = {
      page: this.pageIndex,
      pageSize: this.pageSize,
      applicationNo: formValue.applicationNo || undefined,
      projectName: formValue.projectName || undefined,
      outsourcingCompany: formValue.outsourcingCompany || undefined,
      status: formValue.status || undefined,
      priority: formValue.priority || undefined,
      isOverdue: formValue.isOverdue || undefined,
      createdFrom: this.dateRange && this.dateRange[0] ? this.dateRange[0].toISOString() : undefined,
      createdTo: this.dateRange && this.dateRange[1] ? this.dateRange[1].toISOString() : undefined,
      queueType: this.currentTabKey
    };

    this.loading = true;
    const blob = await this.applicationService.export(ids, params);
    this.loading = false;
    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `发布申请列表_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      this.message.success('导出成功');
    }
  }

  async handleApproveOk(): Promise<void> {
    if (this.batchApproveIds.length === 0) return;
    this.approveLoading = true;
    try {
      if (this.batchApproveIds.length === 1) {
        const success = await this.applicationService.approve(this.batchApproveIds[0], this.approveRemark);
        if (success) {
          this.approveModalVisible = false;
          this.loadData();
        }
      } else {
        const res = await this.applicationService.batchApprove(this.batchApproveIds, this.approveRemark);
        if (res) {
          this.message.success(`批量办理完成：成功 ${res.successCount} 条，失败 ${res.failCount} 条`);
          this.approveModalVisible = false;
          this.checkedIds.clear();
          this.loadData();
        }
      }
    } finally {
      this.approveLoading = false;
    }
  }

  handleApproveCancel(): void {
    this.approveModalVisible = false;
  }

  async handleRejectOk(): Promise<void> {
    if (this.rejectForm.invalid) {
      Object.values(this.rejectForm.controls).forEach(control => {
        if (control.invalid) {
          control.markAsDirty();
          control.updateValueAndValidity({ onlySelf: true });
        }
      });
      return;
    }
    const { reason, rejectType } = this.rejectForm.getRawValue();
    if (!reason?.trim()) {
      this.message.error('请输入退回原因');
      return;
    }
    if (this.batchRejectIds.length === 0) return;

    this.rejectLoading = true;
    try {
      if (this.batchRejectIds.length === 1) {
        const success = await this.applicationService.reject(this.batchRejectIds[0], reason, rejectType);
        if (success) {
          this.rejectModalVisible = false;
          this.loadData();
        }
      } else {
        const res = await this.applicationService.batchReject(this.batchRejectIds, reason, rejectType);
        if (res) {
          this.message.success(`批量退回完成：成功 ${res.successCount} 条，失败 ${res.failCount} 条`);
          this.rejectModalVisible = false;
          this.checkedIds.clear();
          this.loadData();
        }
      }
    } finally {
      this.rejectLoading = false;
    }
  }

  handleRejectCancel(): void {
    this.rejectModalVisible = false;
  }

  isDeadlineOverdue(deadline: string): boolean {
    return new Date(deadline).getTime() < Date.now();
  }

  getDeadlineClass(data: ReleaseApplication): string {
    if (data.isOverdue && data.status !== 'completed') return 'overdue-text';
    return '';
  }
}
