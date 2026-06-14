import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { NzTableQueryParams } from 'ng-zorro-antd/table';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Subject } from 'rxjs';
import {
  ReleaseApplication,
  ReleaseApplicationListParams,
  Status,
  Priority,
  Role,
  StatusDisplayNames,
  PriorityDisplayNames
} from '../../../models/release-application.model';

const STATUS_COLORS: Record<Status, string> = {
  [Status.PENDING_CORRECTION]: 'orange',
  [Status.REVIEWING]: 'blue',
  [Status.COMPLETED]: 'green'
};
import { ReleaseApplicationService as ApplicationService } from '../../../services/release-application.service';
import { AuthService } from '../../../services/auth.service';

const ATTACHMENT_TYPE_LABELS: Record<string, string> = {
  test_report: '测试报告',
  approval_form: '审批单',
  launch_checklist: '上线清单',
  rollback_plan: '回滚预案',
  change_request: '变更申请'
};

const PRIORITY_COLORS: Record<Priority, string> = {
  [Priority.NORMAL]: 'blue',
  [Priority.URGENT]: 'orange',
  [Priority.EXTRA_URGENT]: 'red'
};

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

  currentRole: Role = Role.REGISTRAR;
  currentTabKey = 'all';
  queueTabs: QueueTab[] = [];

  allChecked = false;
  indeterminate = false;
  checkedIds = new Set<number>();

  statusOptions = [
    { value: 'all', label: '全部' },
    { value: Status.PENDING_CORRECTION as Status, label: StatusDisplayNames[Status.PENDING_CORRECTION] },
    { value: Status.REVIEWING as Status, label: StatusDisplayNames[Status.REVIEWING] },
    { value: Status.COMPLETED as Status, label: StatusDisplayNames[Status.COMPLETED] }
  ];
  priorityOptions = [
    { value: '' as any, label: '全部' },
    { value: Priority.NORMAL as Priority, label: PriorityDisplayNames[Priority.NORMAL] },
    { value: Priority.URGENT as Priority, label: PriorityDisplayNames[Priority.URGENT] },
    { value: Priority.EXTRA_URGENT as Priority, label: PriorityDisplayNames[Priority.EXTRA_URGENT] }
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

  roleQueueMap: Record<Role, QueueTab[]> = {
    [Role.REGISTRAR]: [
      { key: 'all', label: '全部' },
      { key: 'mine', label: '我发起的' },
      { key: 'my_correction', label: '待我补正' }
    ],
    [Role.AUDITOR]: [
      { key: 'my_pending', label: '待我处理' },
      { key: 'my_done', label: '我已办理' },
      { key: 'all', label: '全部' }
    ],
    [Role.REVIEWER]: [
      { key: 'my_pending', label: '待我处理' },
      { key: 'my_done', label: '我已办理' },
      { key: 'all', label: '全部' }
    ],
    [Role.PM_ASSISTANT]: [
      { key: 'my_projects', label: '我的项目' },
      { key: 'my_correction', label: '待补正' }
    ],
    [Role.DEV_LEAD]: [
      { key: 'my_projects', label: '我的项目' },
      { key: 'reviewing', label: '复核中' }
    ],
    [Role.DELIVERY_MGR]: [
      { key: 'my_projects', label: '我的项目' },
      { key: 'all', label: '全部' }
    ]
  };

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private applicationService: ApplicationService,
    private authService: AuthService,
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
      reason: ['', []]
    });
  }

  private initCurrentRole(): void {
    const user = this.authService.getCurrentUser();
    if (user?.role) {
      this.currentRole = user.role as Role;
    }
    this.queueTabs = this.roleQueueMap[this.currentRole] || this.roleQueueMap[Role.REGISTRAR];
    if (this.queueTabs.length > 0) {
      this.currentTabKey = this.queueTabs[0].key;
    }
  }

  getStatusLabel(status: Status): string {
    return StatusDisplayNames[status];
  }

  getStatusColor(status: Status, isOverdue: boolean): string {
    if (isOverdue && status !== Status.COMPLETED) return 'red';
    return STATUS_COLORS[status];
  }

  getPriorityLabel(priority: Priority): string {
    return PriorityDisplayNames[priority];
  }

  getPriorityColor(priority: Priority): string {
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
    const keywordParts: string[] = [];
    if (formValue.applicationNo) keywordParts.push(formValue.applicationNo);
    if (formValue.projectName) keywordParts.push(formValue.projectName);
    if (formValue.outsourcingCompany) keywordParts.push(formValue.outsourcingCompany);

    let keyword = keywordParts.length > 0 ? keywordParts.join(' ') : undefined;
    if (this.currentTabKey === 'mine') {
      const user = this.authService.getCurrentUser();
      const userName = user?.name || user?.username || '';
      if (userName) {
        keyword = keyword ? `${keyword} ${userName}` : userName;
      }
    }

    const params: ReleaseApplicationListParams = {
      page: this.pageIndex,
      page_size: this.pageSize,
      keyword,
      status: formValue.status && formValue.status !== 'all' ? formValue.status : undefined,
      priority: formValue.priority || undefined,
      is_timeout: formValue.isOverdue || undefined,
      apply_date_from: this.dateRange && this.dateRange[0] ? this.dateRange[0].toISOString() : undefined,
      apply_date_to: this.dateRange && this.dateRange[1] ? this.dateRange[1].toISOString() : undefined,
      myQueue: this.currentTabKey === 'my_pending' ? true : undefined
    };

    const res = await this.applicationService.getList(params);
    if (res) {
      const validStatusValues = Object.values(Status);
      const items = res.list || res.items || [];
      this.dataSet = items.map(app => {
        const mapped = app as any;
        if (!mapped.status || !validStatusValues.includes(mapped.status)) {
          mapped.status = Status.REVIEWING;
        }
        mapped.applicationNo = app.applyNo;
        mapped.outsourcingCompany = app.contractor;
        mapped.plannedLaunchTime = app.planReleaseTime;
        mapped.isOverdue = app.isTimeout;
        return mapped;
      });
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
      reason: ''
    });
    this.rejectModalVisible = true;
  }

  onRowClick(data: ReleaseApplication): void {
    this.router.navigate(['/application', data.id]);
  }

  canShowCorrection(data: ReleaseApplication): boolean {
    return data.status === Status.PENDING_CORRECTION && (this.currentRole === Role.REGISTRAR || this.currentRole === Role.PM_ASSISTANT);
  }

  canShowApprove(data: ReleaseApplication): boolean {
    return data.status === Status.REVIEWING && (this.currentRole === Role.AUDITOR || this.currentRole === Role.REVIEWER);
  }

  canShowReject(data: ReleaseApplication): boolean {
    return data.status === Status.REVIEWING && (this.currentRole === Role.AUDITOR || this.currentRole === Role.REVIEWER);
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
      reason: ''
    });
    this.rejectModalVisible = true;
  }

  async onBatchExport(): Promise<void> {
    const ids = this.checkedIds.size > 0 ? Array.from(this.checkedIds) : undefined;
    const formValue = this.searchForm.getRawValue();
    const keywordParts: string[] = [];
    if (formValue.applicationNo) keywordParts.push(formValue.applicationNo);
    if (formValue.projectName) keywordParts.push(formValue.projectName);
    if (formValue.outsourcingCompany) keywordParts.push(formValue.outsourcingCompany);

    const params: ReleaseApplicationListParams = {
      page: this.pageIndex,
      page_size: this.pageSize,
      keyword: keywordParts.length > 0 ? keywordParts.join(' ') : undefined,
      status: formValue.status && formValue.status !== 'all' ? formValue.status : undefined,
      priority: formValue.priority || undefined,
      is_timeout: formValue.isOverdue || undefined,
      apply_date_from: this.dateRange && this.dateRange[0] ? this.dateRange[0].toISOString() : undefined,
      apply_date_to: this.dateRange && this.dateRange[1] ? this.dateRange[1].toISOString() : undefined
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
    const { reason } = this.rejectForm.getRawValue();
    if (!reason?.trim()) {
      this.message.error('请输入退回原因');
      return;
    }
    if (this.batchRejectIds.length === 0) return;

    this.rejectLoading = true;
    try {
      if (this.batchRejectIds.length === 1) {
        const success = await this.applicationService.reject(this.batchRejectIds[0], reason);
        if (success) {
          this.rejectModalVisible = false;
          this.loadData();
        }
      } else {
        const res = await this.applicationService.batchReject(this.batchRejectIds, reason);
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
    if ((data as any).isOverdue && data.status !== Status.COMPLETED) return 'overdue-text';
    return '';
  }
}
