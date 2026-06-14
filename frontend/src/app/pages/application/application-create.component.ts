import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormArray, FormControl } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NzUploadChangeParam, NzUploadFile } from 'ng-zorro-antd/upload';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApplicationService } from '../../../services/application.service';
import {
  ReleaseApplication,
  AttachmentType,
  PriorityLevel,
  ATTACHMENT_TYPE_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  STATUS_COLORS,
  ApplicationStatus,
  Attachment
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
    value: value as AttachmentType,
    label
  }));
  priorityOptions = Object.entries(PRIORITY_LABELS).map(([value, label]) => ({
    value: value as PriorityLevel,
    label
  }));

  attachmentTypeList: AttachmentType[] = [
    'test_report',
    'approval_form',
    'launch_checklist',
    'rollback_plan',
    'change_request'
  ];
  fileListMap: Record<AttachmentType, NzUploadFile[]> = {
    test_report: [],
    approval_form: [],
    launch_checklist: [],
    rollback_plan: [],
    change_request: []
  };
  uploadingMap: Record<AttachmentType, boolean> = {
    test_report: false,
    approval_form: false,
    launch_checklist: false,
    rollback_plan: false,
    change_request: false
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
        this.generateApplicationNo();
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
      projectName: ['', [Validators.required]],
      outsourcingCompany: ['', [Validators.required]],
      versionNo: ['', [Validators.required]],
      plannedLaunchTime: ['', [Validators.required]],
      priority: ['medium' as PriorityLevel, [Validators.required]],
      deadline: ['', [Validators.required]],
      requiredAttachments: [[] as AttachmentType[], [Validators.required]],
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

  private async generateApplicationNo(): Promise<void> {
    this.loading = true;
    const no = await this.applicationService.generateApplicationNo();
    this.form.get('applicationNo')?.setValue(no || '');
    this.loading = false;
  }

  private async loadApplication(): Promise<void> {
    if (!this.applicationId) return;
    this.loading = true;
    const app = await this.applicationService.getById(this.applicationId);
    if (app) {
      this.currentApplication = app;
      this.patchFormValue(app);
      this.needCorrectionFields = app.needCorrectionFields || [];
      this.initFileList(app.attachments || []);
      if (app.status !== 'completed') {
        this.form.get('encounteredProblems')?.disable();
        this.form.get('solutions')?.disable();
        this.form.get('improvementMeasures')?.disable();
      }
    }
    this.loading = false;
  }

  private patchFormValue(app: ReleaseApplication): void {
    this.form.patchValue({
      applicationNo: app.applicationNo,
      projectName: app.projectName,
      outsourcingCompany: app.outsourcingCompany,
      versionNo: app.versionNo,
      plannedLaunchTime: app.plannedLaunchTime,
      priority: app.priority,
      deadline: app.deadline,
      requiredAttachments: app.requiredAttachments || [],
      changeContent: app.changeContent,
      testReportDescription: app.testReportDescription,
      riskAssessment: app.riskAssessment,
      rollbackSteps: app.rollbackSteps,
      rollbackOwner: app.rollbackOwner,
      rollbackVerifyMethod: app.rollbackVerifyMethod,
      encounteredProblems: app.encounteredProblems || '',
      solutions: app.solutions || '',
      improvementMeasures: app.improvementMeasures || ''
    });
  }

  private initFileList(attachments: Attachment[]): void {
    this.attachmentTypeList.forEach(type => {
      this.fileListMap[type] = attachments
        .filter(a => a.type === type)
        .map(a => ({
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
    return this.currentApplication?.status === 'completed';
  }

  showReviewSection(): boolean {
    return this.mode !== 'create' && this.isCompletedStatus();
  }

  beforeUpload = (file: NzUploadFile, type: AttachmentType): boolean => {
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
        this.fileListMap[type] = [
          ...this.fileListMap[type],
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
      this.uploadingMap[type] = false;
    });
    return false;
  };

  handleRemove(file: NzUploadFile, type: AttachmentType): void {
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
        const created = await this.applicationService.create(formValue);
        if (created) {
          success = true;
          this.message.success('创建成功，请上传附件后提交');
          this.router.navigate(['/application', created.id, 'edit']);
        }
      } else if (this.mode === 'correction') {
        success = await this.applicationService.correct(this.applicationId!, formValue);
        if (success) {
          const submitted = await this.applicationService.submit(this.applicationId!);
          if (submitted) {
            this.router.navigate(['/application', this.applicationId]);
          }
        }
      } else {
        success = await this.applicationService.update(this.applicationId!, formValue) !== null;
        if (success) {
          const submitted = await this.applicationService.submit(this.applicationId!);
          if (submitted) {
            this.router.navigate(['/application', this.applicationId]);
          }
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
    this.applicationService.update(this.applicationId!, formValue);
  }
}
