import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormArray } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzUploadFile } from 'ng-zorro-antd/upload';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApplicationService } from '../../../services/application.service';
import { UserService } from '../../../services/user.service';
import {
  ReleaseApplication,
  ApplicationStatus,
  PriorityLevel,
  AttachmentType,
  UserRole,
  ActionType,
  RejectType,
  Attachment,
  STATUS_LABELS,
  STATUS_COLORS,
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  ACTION_LABELS,
  ACTION_COLORS,
  ATTACHMENT_TYPE_LABELS
} from '../../../models/application.model';

const CORRECTION_FIELD_LABELS: Record<string, string> = {
  projectName: '项目名称',
  outsourcingCompany: '外包单位',
  versionNo: '版本号',
  plannedLaunchTime: '计划上线时间',
  priority: '优先级',
  deadline: '截止时间',
  requiredAttachments: '必填附件清单',
  changeContent: '变更内容',
  testReportDescription: '测试报告说明',
  riskAssessment: '风险评估',
  rollbackSteps: '回滚步骤',
  rollbackOwner: '回滚负责人',
  rollbackVerifyMethod: '回滚验证方式',
  encounteredProblems: '遇到问题',
  solutions: '解决方案',
  improvementMeasures: '改进措施'
};

@Component({
  selector: 'app-application-detail',
  templateUrl: './application-detail.component.html',
  styleUrls: ['./application-detail.component.css']
})
export class ApplicationDetailComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  applicationId: number | null = null;
  loading = false;
  currentApplication: ReleaseApplication | null = null;
  currentRole: UserRole = 'registrar';
  currentTabIndex = 0;

  approveModalVisible = false;
  approveForm!: FormGroup;
  approveLoading = false;
  attachmentCheckList: { type: AttachmentType; label: string; uploaded: boolean }[] = [];

  rejectModalVisible = false;
  rejectForm!: FormGroup;
  rejectLoading = false;

  correctionModalVisible = false;
  correctionForm!: FormGroup;
  correctionLoading = false;
  needCorrectionFields: string[] = [];
  correctionAttachmentTypeList: AttachmentType[] = [];
  correctionFileListMap: Record<AttachmentType, NzUploadFile[]> = {
    test_report: [],
    approval_form: [],
    launch_checklist: [],
    rollback_plan: [],
    change_request: []
  };

  attachmentFilterType: AttachmentType | 'all' = 'all';
  attachmentTypeOptions = [
    { value: 'all' as const, label: '全部类型' },
    ...Object.entries(ATTACHMENT_TYPE_LABELS).map(([v, l]) => ({ value: v as AttachmentType, label: l }))
  ];

  readonly STATUS_COLORS = STATUS_COLORS;

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    public router: Router,
    private applicationService: ApplicationService,
    private userService: UserService,
    private message: NzMessageService
  ) {}

  ngOnInit(): void {
    this.initForms();
    this.initCurrentRole();
    this.route.params.pipe(takeUntil(this.destroy$)).subscribe(params => {
      if (params['id']) {
        this.applicationId = +params['id'];
        this.loadDetail();
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initForms(): void {
    this.approveForm = this.fb.group({
      remark: ['']
    });

    this.rejectForm = this.fb.group({
      reason: ['', [Validators.required]],
      rejectType: ['return_correction' as RejectType, [Validators.required]]
    });

    this.correctionForm = this.fb.group({});
  }

  private initCurrentRole(): void {
    const user = this.userService.getCurrentUser();
    if (user?.role) {
      this.currentRole = user.role as UserRole;
    }
  }

  async loadDetail(): Promise<void> {
    if (!this.applicationId) return;
    this.loading = true;
    const app = await this.applicationService.getById(this.applicationId);
    if (app) {
      this.currentApplication = app;
    }
    this.loading = false;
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

  getActionLabel(action: ActionType): string {
    return ACTION_LABELS[action];
  }

  getActionColor(action: ActionType): string {
    return ACTION_COLORS[action];
  }

  getAttachmentTypeLabel(type: AttachmentType): string {
    return ATTACHMENT_TYPE_LABELS[type];
  }

  isRequiredAttachment(type: AttachmentType): boolean {
    return this.currentApplication?.requiredAttachments?.includes(type) || false;
  }

  isAttachmentUploaded(type: AttachmentType): boolean {
    return this.currentApplication?.attachments?.some(a => a.type === type) || false;
  }

  isMissingRequiredAttachment(type: AttachmentType): boolean {
    return this.isRequiredAttachment(type) && !this.isAttachmentUploaded(type);
  }

  getFilteredAttachments(): Attachment[] {
    if (!this.currentApplication?.attachments) return [];
    if (this.attachmentFilterType === 'all') return this.currentApplication.attachments;
    return this.currentApplication.attachments.filter(a => a.type === this.attachmentFilterType);
  }

  onAttachmentFilterChange(): void {}

  canShowCorrection(): boolean {
    if (!this.currentApplication) return false;
    if (this.currentApplication.status !== 'pending_correction') return false;
    return this.currentRole === 'registrar' || this.currentRole === 'project_assistant';
  }

  canShowApprove(): boolean {
    if (!this.currentApplication) return false;
    if (this.currentApplication.status !== 'reviewing') return false;
    return this.currentRole === 'auditor' || this.currentRole === 'reviewer';
  }

  canShowReject(): boolean {
    return this.canShowApprove();
  }

  canShowComplete(): boolean {
    if (!this.currentApplication) return false;
    return this.currentApplication.status === 'reviewing' && this.currentRole === 'auditor';
  }

  openApproveModal(): void {
    if (!this.currentApplication) return;
    this.approveForm.reset({ remark: '' });
    const checkList = this.applicationService.checkRequiredAttachments(
      this.currentApplication.requiredAttachments,
      this.currentApplication.attachments
    );
    this.attachmentCheckList = checkList.map(item => ({
      ...item,
      label: ATTACHMENT_TYPE_LABELS[item.type]
    }));
    this.approveModalVisible = true;
  }

  async handleApproveOk(): Promise<void> {
    if (!this.applicationId) return;
    const missing = this.attachmentCheckList.filter(c => !c.uploaded);
    if (missing.length > 0) {
      const confirm = window.confirm(
        `以下必填附件未上传：${missing.map(m => m.label).join('、')}，确认仍要办理吗？`
      );
      if (!confirm) return;
    }
    this.approveLoading = true;
    try {
      const remark = this.approveForm.get('remark')?.value;
      const success = await this.applicationService.approve(this.applicationId, remark);
      if (success) {
        this.approveModalVisible = false;
        this.loadDetail();
      }
    } finally {
      this.approveLoading = false;
    }
  }

  handleApproveCancel(): void {
    this.approveModalVisible = false;
  }

  openRejectModal(): void {
    this.rejectForm.reset({
      reason: '',
      rejectType: 'return_correction'
    });
    this.rejectModalVisible = true;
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
    if (!this.applicationId) return;
    const { reason, rejectType } = this.rejectForm.getRawValue();
    this.rejectLoading = true;
    try {
      const success = await this.applicationService.reject(this.applicationId, reason, rejectType);
      if (success) {
        this.rejectModalVisible = false;
        this.loadDetail();
      }
    } finally {
      this.rejectLoading = false;
    }
  }

  handleRejectCancel(): void {
    this.rejectModalVisible = false;
  }

  openCorrectionModal(): void {
    if (!this.currentApplication) return;
    this.needCorrectionFields = this.currentApplication.needCorrectionFields || [];

    this.correctionForm = this.fb.group({});
    const allFields = [
      'projectName', 'outsourcingCompany', 'versionNo', 'plannedLaunchTime',
      'priority', 'deadline', 'requiredAttachments', 'changeContent',
      'testReportDescription', 'riskAssessment', 'rollbackSteps',
      'rollbackOwner', 'rollbackVerifyMethod', 'encounteredProblems',
      'solutions', 'improvementMeasures'
    ];
    const validatorsMap: Record<string, ValidatorFn[]> = {
      requiredAttachments: []
    };
    allFields.forEach(field => {
      const value = (this.currentApplication as any)[field];
      const validators = this.needCorrectionFields.includes(field) ? [Validators.required] : (validatorsMap[field] || []);
      this.correctionForm.addControl(field, this.fb.control(value, validators));
    });

    this.correctionAttachmentTypeList = [];
    this.attachmentTypeList.forEach(type => {
      const fieldKey = `requiredAttachments_${type}`;
      if (this.needCorrectionFields.includes('requiredAttachments') &&
          this.currentApplication?.requiredAttachments?.includes(type)) {
        this.correctionAttachmentTypeList.push(type);
      }
      this.correctionFileListMap[type] = (this.currentApplication?.attachments || [])
        .filter(a => a.type === type)
        .map(a => ({
          uid: String(a.id || a.name),
          name: a.name,
          url: a.url,
          status: 'done' as const,
          response: a
        }));
    });
    if (this.correctionAttachmentTypeList.length === 0 &&
        this.needCorrectionFields.includes('requiredAttachments')) {
      this.correctionAttachmentTypeList = [...this.attachmentTypeList];
    }

    this.correctionModalVisible = true;
  }

  attachmentTypeList: AttachmentType[] = [
    'test_report', 'approval_form', 'launch_checklist', 'rollback_plan', 'change_request'
  ];

  getCorrectionFieldLabel(field: string): string {
    return CORRECTION_FIELD_LABELS[field] || field;
  }

  beforeCorrectionUpload = (file: NzUploadFile, type: AttachmentType): boolean => {
    if (!this.applicationId) return false;
    this.applicationService.uploadAttachment(
      this.applicationId!,
      file as unknown as File,
      type
    ).then(att => {
      if (att) {
        this.correctionFileListMap[type] = [
          ...this.correctionFileListMap[type],
          {
            uid: String(att.id || file.name),
            name: file.name,
            status: 'done',
            url: att.url,
            response: att
          }
        ];
        this.message.success('上传成功');
      }
    });
    return false;
  };

  handleCorrectionRemove(file: NzUploadFile, type: AttachmentType): void {
    const att = file.response as Attachment;
    if (att?.id && this.applicationId) {
      this.applicationService.deleteAttachment(this.applicationId, att.id).then(success => {
        if (success) {
          this.correctionFileListMap[type] = this.correctionFileListMap[type].filter(f => f.uid !== file.uid);
        }
      });
    } else {
      this.correctionFileListMap[type] = this.correctionFileListMap[type].filter(f => f.uid !== file.uid);
    }
  }

  async handleCorrectionOk(): Promise<void> {
    if (this.correctionForm.invalid) {
      Object.keys(this.correctionForm.controls).forEach(key => {
        const control = this.correctionForm.get(key);
        if (control?.invalid) {
          control.markAsDirty();
          control.updateValueAndValidity({ onlySelf: true });
        }
      });
      this.message.warning('请补全所有高亮的必填字段');
      return;
    }
    if (!this.applicationId) return;
    this.correctionLoading = true;
    try {
      const formValue = this.correctionForm.getRawValue();
      const success = await this.applicationService.correct(this.applicationId, formValue);
      if (success) {
        const submitted = await this.applicationService.submit(this.applicationId);
        if (submitted) {
          this.correctionModalVisible = false;
          this.loadDetail();
        }
      }
    } finally {
      this.correctionLoading = false;
    }
  }

  handleCorrectionCancel(): void {
    this.correctionModalVisible = false;
  }

  onBack(): void {
    this.router.navigate(['/application/list']);
  }

  onEdit(): void {
    if (!this.applicationId) return;
    this.router.navigate(['/application', this.applicationId, 'edit']);
  }

  downloadAttachment(att: Attachment): void {
    if (att.url) {
      window.open(att.url, '_blank');
    }
  }

  get hasBatchInfo(): boolean {
    return !!(this.currentApplication?.batchImport || (this.currentApplication?.batchProcesses?.length || 0) > 0);
  }

  getBatchProcessCount(): number {
    return this.currentApplication?.batchProcesses?.length || 0;
  }

  getIsOverdue(): boolean {
    if (!this.currentApplication) return false;
    return this.currentApplication.isOverdue && this.currentApplication.status !== 'completed';
  }

  getDeadlineClass(): string {
    return this.getIsOverdue() ? 'overdue-text' : '';
  }
}

type ValidatorFn = any;
