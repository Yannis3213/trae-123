import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormArray } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzUploadFile } from 'ng-zorro-antd/upload';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ReleaseApplicationService as ApplicationService } from '../../../services/release-application.service';
import { AuthService } from '../../../services/auth.service';
import {
  ReleaseApplication,
  Status,
  Priority,
  Role,
  StatusDisplayNames,
  PriorityDisplayNames,
  ProcessAction,
  ProcessActionDisplayNames,
  Attachment
} from '../../../models/release-application.model';

const ATTACHMENT_TYPE_LABELS: Record<string, string> = {
  '测试报告': '测试报告',
  '审批单': '审批单',
  '上线清单': '上线清单',
  '回滚预案': '回滚预案',
  '变更申请': '变更申请'
};

const STATUS_LABELS: Record<string, string> = StatusDisplayNames;
const PRIORITY_LABELS: Record<string, string> = PriorityDisplayNames;
const ACTION_LABELS: Record<string, string> = ProcessActionDisplayNames;

const STATUS_COLORS: Record<string, string> = {
  'pending_correction': 'orange',
  'reviewing': 'blue',
  'completed': 'green'
};

const PRIORITY_COLORS: Record<string, string> = {
  'normal': 'default',
  'urgent': 'orange',
  'extra_urgent': 'red'
};

const ACTION_COLORS: Record<string, string> = {
  'initiate': 'blue',
  'correct': 'cyan',
  'handle': 'geekblue',
  'review': 'purple',
  'reject': 'red',
  'complete': 'green'
};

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
  currentRole: Role = Role.REGISTRAR;
  currentTabIndex = 0;

  approveModalVisible = false;
  approveForm!: FormGroup;
  approveLoading = false;
  attachmentCheckList: { type: string; label: string; uploaded: boolean }[] = [];

  rejectModalVisible = false;
  rejectForm!: FormGroup;
  rejectLoading = false;

  correctionModalVisible = false;
  correctionForm!: FormGroup;
  correctionLoading = false;
  needCorrectionFields: string[] = [];
  correctionAttachmentTypeList: string[] = [];
  correctionFileListMap: Record<string, NzUploadFile[]> = {
    '测试报告': [],
    '审批单': [],
    '上线清单': [],
    '回滚预案': [],
    '变更申请': []
  };

  attachmentFilterType: string | 'all' = 'all';
  attachmentTypeOptions = [
    { value: 'all' as const, label: '全部类型' },
    ...Object.entries(ATTACHMENT_TYPE_LABELS).map(([v, l]) => ({ value: v as string, label: l }))
  ];

  readonly STATUS_COLORS = STATUS_COLORS;

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    public router: Router,
    private applicationService: ApplicationService,
    private authService: AuthService,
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
      reason: ['', [Validators.required]]
    });

    this.correctionForm = this.fb.group({});
  }

  private initCurrentRole(): void {
    const user = this.authService.getCurrentUser();
    if (user?.role) {
      this.currentRole = user.role as Role;
    }
  }

  async loadDetail(): Promise<void> {
    if (!this.applicationId) return;
    this.loading = true;
    try {
      const [app, attachments, processRecords, auditLogs] = await Promise.all([
        this.applicationService.getById(this.applicationId),
        this.applicationService.getAttachments(this.applicationId),
        this.applicationService.getProcessRecords(this.applicationId),
        this.applicationService.getAuditLogs(this.applicationId)
      ]);

      if (app) {
        (app as any).applicationNo = app.applyNo;
        (app as any).outsourcingCompany = app.contractor;
        (app as any).plannedLaunchTime = app.planReleaseTime;
        (app as any).isOverdue = app.isTimeout;
        (app as any).changeContent = app.versionRelease?.changeContent;
        (app as any).testReportDescription = app.versionRelease?.testReport;
        (app as any).riskAssessment = app.versionRelease?.riskAssessment;
        (app as any).rollbackSteps = app.rollbackPlan?.rollbackSteps;
        (app as any).rollbackOwner = app.rollbackPlan?.rollbackOwner;
        (app as any).rollbackVerifyMethod = app.rollbackPlan?.rollbackVerify;
        (app as any).encounteredProblems = app.reviewSummary?.problemEncountered;
        (app as any).solutions = app.reviewSummary?.solution;
        (app as any).improvementMeasures = app.reviewSummary?.improvement;
        (app as any).needCorrectionFields = [];

        const mappedAttachments = attachments.map((att: any) => ({
          ...att,
          type: att.attachmentType,
          name: att.fileName,
          url: att.fileUrl || att.filePath
        }));

        (app as any).attachments = mappedAttachments;
        (app as any).processRecords = processRecords;
        (app as any).auditLogs = auditLogs;
        (app as any).batchImport = null;
        (app as any).batchProcesses = [];

        this.currentApplication = app;
      }
    } finally {
      this.loading = false;
    }
  }

  getStatusLabel(status: Status): string {
    return STATUS_LABELS[status] || status;
  }

  getStatusColor(status: Status, isOverdue: boolean): string {
    if (isOverdue && status !== Status.COMPLETED) return 'red';
    return STATUS_COLORS[status] || 'default';
  }

  getPriorityLabel(priority: Priority): string {
    return PRIORITY_LABELS[priority] || priority;
  }

  getPriorityColor(priority: Priority): string {
    return PRIORITY_COLORS[priority] || 'default';
  }

  getActionLabel(action: ProcessAction | string): string {
    return ACTION_LABELS[action] || String(action);
  }

  getActionColor(action: ProcessAction | string): string {
    return ACTION_COLORS[action] || 'default';
  }

  getAttachmentTypeLabel(type: string): string {
    return ATTACHMENT_TYPE_LABELS[type] || type;
  }

  isRequiredAttachment(type: string): boolean {
    return this.currentApplication?.requiredAttachments?.includes(type) || false;
  }

  isAttachmentUploaded(type: string): boolean {
    return (this.currentApplication as any)?.attachments?.some((a: any) => a.type === type) || false;
  }

  isMissingRequiredAttachment(type: string): boolean {
    return this.isRequiredAttachment(type) && !this.isAttachmentUploaded(type);
  }

  getFilteredAttachments(): Attachment[] {
    if (!(this.currentApplication as any)?.attachments) return [];
    if (this.attachmentFilterType === 'all') return (this.currentApplication as any).attachments;
    return (this.currentApplication as any).attachments.filter((a: any) => a.type === this.attachmentFilterType);
  }

  onAttachmentFilterChange(): void {}

  canShowCorrection(): boolean {
    if (!this.currentApplication) return false;
    if (this.currentApplication.status !== Status.PENDING_CORRECTION) return false;
    return this.currentRole === Role.REGISTRAR || this.currentRole === Role.PM_ASSISTANT;
  }

  canShowApprove(): boolean {
    if (!this.currentApplication) return false;
    if (this.currentApplication.status !== Status.REVIEWING) return false;
    return this.currentRole === Role.AUDITOR || this.currentRole === Role.REVIEWER;
  }

  canShowReject(): boolean {
    return this.canShowApprove();
  }

  canShowComplete(): boolean {
    if (!this.currentApplication) return false;
    return this.currentApplication.status === Status.REVIEWING && (this.currentRole === Role.REVIEWER || this.currentRole === Role.AUDITOR);
  }

  openApproveModal(): void {
    if (!this.currentApplication) return;
    this.approveForm.reset({ remark: '' });
    const checkList = this.applicationService.checkRequiredAttachments(
      this.currentApplication.requiredAttachments,
      (this.currentApplication as any).attachments || []
    );
    this.attachmentCheckList = checkList.map(item => ({
      ...item,
      label: ATTACHMENT_TYPE_LABELS[item.type] || item.type
    }));
    const missing = this.attachmentCheckList.filter(c => !c.uploaded);
    if (missing.length > 0 && this.currentRole === Role.REVIEWER) {
      this.message.warning(`以下必填附件未上传：${missing.map(m => m.label).join('、')}，但您仍可办理`);
    }
    this.approveModalVisible = true;
  }

  async handleApproveOk(): Promise<void> {
    if (!this.applicationId) return;
    const missing = this.attachmentCheckList.filter(c => !c.uploaded);
    if (missing.length > 0 && this.currentRole !== Role.REVIEWER) {
      const confirm = window.confirm(
        `以下必填附件未上传：${missing.map(m => m.label).join('、')}，确认仍要办理吗？`
      );
      if (!confirm) return;
    }
    this.approveLoading = true;
    try {
      const remark = this.approveForm.get('remark')?.value;
      const importVersion = this.currentApplication?.importVersion;
      const success = await this.applicationService.approve(this.applicationId, remark, importVersion);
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
      reason: ''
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
    const { reason } = this.rejectForm.getRawValue();
    const importVersion = this.currentApplication?.importVersion;
    this.rejectLoading = true;
    try {
      const success = await this.applicationService.reject(this.applicationId, reason, importVersion);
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
    this.needCorrectionFields = (this.currentApplication as any).needCorrectionFields || [];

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
      this.correctionFileListMap[type] = ((this.currentApplication as any)?.attachments || [])
        .filter((a: any) => a.type === type)
        .map((a: any) => ({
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

  attachmentTypeList: string[] = [
    '测试报告', '审批单', '上线清单', '回滚预案', '变更申请'
  ];

  getCorrectionFieldLabel(field: string): string {
    return CORRECTION_FIELD_LABELS[field] || field;
  }

  beforeCorrectionUpload = (file: NzUploadFile, type: string): boolean => {
    if (!this.applicationId) return false;
    this.applicationService.uploadAttachment(
      this.applicationId!,
      file as unknown as File,
      type
    ).then(att => {
      if (att) {
        const mappedAtt: any = {
          ...att,
          type: att.attachmentType,
          name: att.fileName,
          url: att.fileUrl || att.filePath
        };
        this.correctionFileListMap[type] = [
          ...this.correctionFileListMap[type],
          {
            uid: String(att.id || file.name),
            name: file.name,
            status: 'done',
            url: mappedAtt.url,
            response: mappedAtt
          }
        ];
        this.message.success('上传成功');
      }
    });
    return false;
  };

  handleCorrectionRemove(file: NzUploadFile, type: string): void {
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
      const payload = this.buildUpdatePayload(formValue);
      const success = await this.applicationService.correct(this.applicationId, payload);
      if (success) {
        this.correctionModalVisible = false;
        this.loadDetail();
      }
    } finally {
      this.correctionLoading = false;
    }
  }

  private buildUpdatePayload(formValue: any): any {
    const payload: any = {};
    if (formValue.projectName !== undefined) payload.projectName = formValue.projectName;
    if (formValue.outsourcingCompany !== undefined) payload.contractor = formValue.outsourcingCompany;
    if (formValue.versionNo !== undefined) payload.versionNo = formValue.versionNo;
    if (formValue.plannedLaunchTime !== undefined) payload.planReleaseTime = formValue.plannedLaunchTime;
    if (formValue.priority !== undefined) payload.priority = formValue.priority;
    if (formValue.deadline !== undefined) payload.deadline = formValue.deadline;
    if (formValue.requiredAttachments !== undefined) payload.requiredAttachments = formValue.requiredAttachments;

    payload.versionRelease = {};
    if (formValue.changeContent !== undefined) payload.versionRelease.changeContent = formValue.changeContent;
    if (formValue.testReportDescription !== undefined) payload.versionRelease.testReport = formValue.testReportDescription;
    if (formValue.riskAssessment !== undefined) payload.versionRelease.riskAssessment = formValue.riskAssessment;

    payload.rollbackPlan = {};
    if (formValue.rollbackSteps !== undefined) payload.rollbackPlan.rollbackSteps = formValue.rollbackSteps;
    if (formValue.rollbackOwner !== undefined) payload.rollbackPlan.rollbackOwner = formValue.rollbackOwner;
    if (formValue.rollbackVerifyMethod !== undefined) payload.rollbackPlan.rollbackVerify = formValue.rollbackVerifyMethod;

    payload.reviewSummary = {};
    if (formValue.encounteredProblems !== undefined) payload.reviewSummary.problemEncountered = formValue.encounteredProblems;
    if (formValue.solutions !== undefined) payload.reviewSummary.solution = formValue.solutions;
    if (formValue.improvementMeasures !== undefined) payload.reviewSummary.improvement = formValue.improvementMeasures;

    return payload;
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
    const url = (att as any).fileUrl || (att as any).url;
    if (url) {
      window.open(url, '_blank');
    }
  }

  get hasBatchInfo(): boolean {
    return !!(this.currentApplication as any)?.batchImport || ((this.currentApplication as any)?.batchProcesses?.length || 0) > 0;
  }

  getBatchProcessCount(): number {
    return (this.currentApplication as any)?.batchProcesses?.length || 0;
  }

  getIsOverdue(): boolean {
    if (!this.currentApplication) return false;
    return this.currentApplication.isTimeout && this.currentApplication.status !== Status.COMPLETED;
  }

  getDeadlineClass(): string {
    return this.getIsOverdue() ? 'overdue-text' : '';
  }
}

type ValidatorFn = any;
