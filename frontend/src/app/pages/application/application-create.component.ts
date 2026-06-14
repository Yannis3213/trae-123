import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormArray, FormControl } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NzUploadChangeParam, NzUploadFile } from 'ng-zorro-antd/upload';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ReleaseApplicationService as ApplicationService } from '../../../services/release-application.service';
import {
  ReleaseApplication,
  Priority,
  PriorityDisplayNames,
  Status,
  StatusDisplayNames,
  Attachment
} from '../../../models/release-application.model';

const ATTACHMENT_TYPE_LABELS: Record<string, string> = {
  '测试报告': '测试报告',
  '审批单': '审批单',
  '上线清单': '上线清单',
  '回滚预案': '回滚预案',
  '变更申请': '变更申请'
};

const PRIORITY_LABELS: Record<string, string> = PriorityDisplayNames;
const STATUS_LABELS: Record<string, string> = StatusDisplayNames;
const STATUS_COLORS: Record<Status, string> = {
  [Status.PENDING_CORRECTION]: 'orange',
  [Status.REVIEWING]: 'blue',
  [Status.COMPLETED]: 'green'
};

const CORRECTION_FIELD_LABELS: Record<string, string> = {
  projectCode: '项目编号',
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
  selector: 'app-application-create',
  templateUrl: './application-create.component.html',
  styleUrls: ['./application-create.component.css']
})
export class ApplicationCreateComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  form!: FormGroup;
  mode: 'create' | 'edit' | 'correction' = 'create';
  applicationId: number | null = null;
  loading = false;
  submitting = false;
  currentApplication: ReleaseApplication | null = null;
  needCorrectionFields: string[] = [];

  attachmentTypeOptions = Object.entries(ATTACHMENT_TYPE_LABELS).map(([value, label]) => ({
    value: value as string,
    label
  }));
  priorityOptions = Object.entries(PRIORITY_LABELS).map(([value, label]) => ({
    value: value as Priority,
    label
  }));

  attachmentTypeList: string[] = [
    '测试报告',
    '审批单',
    '上线清单',
    '回滚预案',
    '变更申请'
  ];
  fileListMap: Record<string, NzUploadFile[]> = {
    '测试报告': [],
    '审批单': [],
    '上线清单': [],
    '回滚预案': [],
    '变更申请': []
  };
  uploadingMap: Record<string, boolean> = {
    '测试报告': false,
    '审批单': false,
    '上线清单': false,
    '回滚预案': false,
    '变更申请': false
  };

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private applicationService: ApplicationService,
    private message: NzMessageService
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.route.params.pipe(takeUntil(this.destroy$)).subscribe(params => {
      if (params['id']) {
        this.applicationId = +params['id'];
        const mode = params['mode'];
        this.mode = mode === 'correction' ? 'correction' : 'edit';
        this.loadApplication();
      } else {
        this.mode = 'create';
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initForm(): void {
    this.form = this.fb.group({
      applicationNo: [{ value: '', disabled: true }],
      projectCode: [''],
      projectName: ['', [Validators.required]],
      outsourcingCompany: ['', [Validators.required]],
      versionNo: ['', [Validators.required]],
      plannedLaunchTime: ['', [Validators.required]],
      priority: [Priority.NORMAL as Priority, [Validators.required]],
      deadline: ['', [Validators.required]],
      requiredAttachments: [[] as string[], [Validators.required]],
      changeContent: ['', [Validators.required]],
      testReportDescription: ['', [Validators.required]],
      riskAssessment: ['', [Validators.required]],
      rollbackSteps: ['', [Validators.required]],
      rollbackOwner: ['', [Validators.required]],
      rollbackVerifyMethod: ['', [Validators.required]],
      encounteredProblems: [''],
      solutions: [''],
      improvementMeasures: ['']
    });
  }

  private generateApplicationNo(): void {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const rand = String(Math.floor(Math.random() * 9000) + 1000);
    const no = `RA${y}${m}${d}${rand}`;
    this.form.get('applicationNo')?.setValue(no);
  }

  private async loadApplication(): Promise<void> {
    if (!this.applicationId) return;
    this.loading = true;
    try {
      const app = await this.applicationService.getById(this.applicationId);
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

        const attachments = await this.applicationService.getAttachments(this.applicationId);
        const mappedAttachments = attachments.map((att: any) => ({
          ...att,
          type: att.attachmentType,
          name: att.fileName,
          url: att.fileUrl || att.filePath
        }));
        (app as any).attachments = mappedAttachments;

        this.currentApplication = app;
        this.patchFormValue(app as any);
        this.needCorrectionFields = (app as any).needCorrectionFields || [];
        this.initFileList(mappedAttachments || []);
        if (app.status !== Status.COMPLETED) {
          this.form.get('encounteredProblems')?.disable();
          this.form.get('solutions')?.disable();
          this.form.get('improvementMeasures')?.disable();
        }
      }
    } finally {
      this.loading = false;
    }
  }

  private patchFormValue(app: ReleaseApplication & any): void {
    this.form.patchValue({
      applicationNo: app.applicationNo || app.applyNo,
      projectCode: app.projectCode,
      projectName: app.projectName,
      outsourcingCompany: app.outsourcingCompany || app.contractor,
      versionNo: app.versionNo,
      plannedLaunchTime: app.plannedLaunchTime || app.planReleaseTime,
      priority: app.priority,
      deadline: app.deadline,
      requiredAttachments: app.requiredAttachments || [],
      changeContent: app.changeContent || app.versionRelease?.changeContent,
      testReportDescription: app.testReportDescription || app.versionRelease?.testReport,
      riskAssessment: app.riskAssessment || app.versionRelease?.riskAssessment,
      rollbackSteps: app.rollbackSteps || app.rollbackPlan?.rollbackSteps,
      rollbackOwner: app.rollbackOwner || app.rollbackPlan?.rollbackOwner,
      rollbackVerifyMethod: app.rollbackVerifyMethod || app.rollbackPlan?.rollbackVerify,
      encounteredProblems: app.encounteredProblems || app.reviewSummary?.problemEncountered || '',
      solutions: app.solutions || app.reviewSummary?.solution || '',
      improvementMeasures: app.improvementMeasures || app.reviewSummary?.improvement || ''
    });
  }

  private initFileList(attachments: any[]): void {
    this.attachmentTypeList.forEach(type => {
      this.fileListMap[type] = attachments
        .filter((a: any) => a.type === type)
        .map((a: any) => ({
          uid: String(a.id || a.name),
          name: a.name,
          url: a.url,
          status: 'done' as const,
          response: a
        }));
    });
  }

  isCorrectionField(field: string): boolean {
    return this.needCorrectionFields.includes(field);
  }

  getCorrectionLabel(field: string): string {
    return CORRECTION_FIELD_LABELS[field] || field;
  }

  isCompletedStatus(): boolean {
    return this.currentApplication?.status === Status.COMPLETED;
  }

  showReviewSection(): boolean {
    return this.mode !== 'create' && this.isCompletedStatus();
  }

  beforeUpload = (file: NzUploadFile, type: string): boolean => {
    if (!this.applicationId) {
      this.message.warning('请先保存申请后再上传附件');
      return false;
    }
    this.uploadingMap[type] = true;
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
        this.fileListMap[type] = [
          ...this.fileListMap[type],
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
      this.uploadingMap[type] = false;
    });
    return false;
  };

  handleRemove(file: NzUploadFile, type: string): void {
    const att = file.response as Attachment;
    if (att?.id && this.applicationId) {
      this.applicationService.deleteAttachment(this.applicationId, att.id).then(success => {
        if (success) {
          this.fileListMap[type] = this.fileListMap[type].filter(f => f.uid !== file.uid);
        }
      });
    } else {
      this.fileListMap[type] = this.fileListMap[type].filter(f => f.uid !== file.uid);
    }
  }

  getPageTitle(): string {
    if (this.mode === 'create') return '新建发布申请';
    if (this.mode === 'correction') return '补正发布申请';
    return '编辑发布申请';
  }

  getSubmitBtnText(): string {
    if (this.mode === 'correction') return '提交补正';
    return '提交申请';
  }

  private buildCreatePayload(formValue: any): any {
    const payload: any = {
      projectName: formValue.projectName,
      contractor: formValue.outsourcingCompany,
      versionNo: formValue.versionNo,
      planReleaseTime: formValue.plannedLaunchTime,
      priority: formValue.priority,
      deadline: formValue.deadline,
      requiredAttachments: formValue.requiredAttachments,
      versionRelease: {
        changeContent: formValue.changeContent,
        testReport: formValue.testReportDescription,
        riskAssessment: formValue.riskAssessment
      },
      rollbackPlan: {
        rollbackSteps: formValue.rollbackSteps,
        rollbackOwner: formValue.rollbackOwner,
        rollbackVerify: formValue.rollbackVerifyMethod
      },
      reviewSummary: {
        problemEncountered: formValue.encounteredProblems,
        solution: formValue.solutions,
        improvement: formValue.improvementMeasures
      }
    };
    if (formValue.projectCode) {
      payload.projectCode = formValue.projectCode;
    }
    return payload;
  }

  async onSubmit(): Promise<void> {
    if (this.form.invalid) {
      Object.values(this.form.controls).forEach(control => {
        if (control.invalid) {
          control.markAsDirty();
          control.updateValueAndValidity({ onlySelf: true });
        }
      });
      if (this.form.get('requiredAttachments')?.invalid) {
        this.message.warning('请选择必填附件清单');
      }
      return;
    }

    this.submitting = true;
    const formValue = this.form.getRawValue();

    try {
      let success = false;
      if (this.mode === 'create') {
        const payload = this.buildCreatePayload(formValue);
        const created = await this.applicationService.create(payload);
        if (created) {
          success = true;
          this.message.success('创建成功，请上传附件后提交');
          this.router.navigate(['/application', created.id, 'edit']);
        }
      } else if (this.mode === 'correction') {
        const payload = this.buildCreatePayload(formValue);
        success = await this.applicationService.correct(this.applicationId!, payload);
        if (success) {
          this.router.navigate(['/application', this.applicationId]);
        }
      } else {
        const payload = this.buildCreatePayload(formValue);
        const updated = await this.applicationService.update(this.applicationId!, payload);
        success = !!updated;
        if (success) {
          this.router.navigate(['/application', this.applicationId]);
        }
      }
    } finally {
      this.submitting = false;
    }
  }

  onCancel(): void {
    this.router.navigate(['/application/list']);
  }

  onSaveDraft(): void {
    if (!this.applicationId) {
      this.message.warning('请先提交创建');
      return;
    }
    const formValue = this.form.getRawValue();
    const payload = this.buildCreatePayload(formValue);
    this.applicationService.update(this.applicationId!, payload);
  }
}
