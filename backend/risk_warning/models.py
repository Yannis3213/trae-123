from django.db import models
from django.utils import timezone


STATUS_PENDING_DISPATCH = 'pending_dispatch'
STATUS_PROCESSING = 'processing'
STATUS_CLOSED = 'closed'

STATUS_CHOICES = [
    (STATUS_PENDING_DISPATCH, '待派发'),
    (STATUS_PROCESSING, '处理中'),
    (STATUS_CLOSED, '已关闭'),
]

QUEUE_CUSTOMER_OPS = 'customer_ops'
QUEUE_RISK_CONTROL = 'risk_control'
QUEUE_FUNDS_MANAGER = 'funds_manager'

QUEUE_CHOICES = [
    (QUEUE_CUSTOMER_OPS, '客户运营补齐材料'),
    (QUEUE_RISK_CONTROL, '风控审核办理'),
    (QUEUE_FUNDS_MANAGER, '资金经理收口'),
]

ROLE_REGISTRAR = 'registrar'
ROLE_AUDITOR = 'auditor'
ROLE_REVIEWER = 'reviewer'

ROLE_CHOICES = [
    (ROLE_REGISTRAR, '风险预警登记员'),
    (ROLE_AUDITOR, '风险预警审核主管'),
    (ROLE_REVIEWER, '供应链金融平台复核负责人'),
]

SOURCE_BATCH_IMPORT = 'batch_import'
SOURCE_MANUAL = 'manual'
SOURCE_CUSTOMER_OPS = 'customer_ops'

SOURCE_CHOICES = [
    (SOURCE_BATCH_IMPORT, '批量导入'),
    (SOURCE_MANUAL, '手工补录'),
    (SOURCE_CUSTOMER_OPS, '客户运营补录'),
]

EXCEPTION_MATERIAL_MISSING = 'material_missing'
EXCEPTION_OVERDUE = 'overdue'
EXCEPTION_RETURNED = 'returned'
EXCEPTION_STATUS_CONFLICT = 'status_conflict'

EXCEPTION_TYPE_CHOICES = [
    (EXCEPTION_MATERIAL_MISSING, '缺材料'),
    (EXCEPTION_OVERDUE, '超时逾期'),
    (EXCEPTION_RETURNED, '退回补正'),
    (EXCEPTION_STATUS_CONFLICT, '状态冲突'),
]


class RiskWarning(models.Model):
    warning_no = models.CharField(max_length=32, unique=True, verbose_name='预警单号')
    batch_no = models.CharField(max_length=32, blank=True, verbose_name='批次号')
    source = models.CharField(max_length=20, choices=SOURCE_CHOICES, default=SOURCE_CUSTOMER_OPS, verbose_name='来源')
    customer_name = models.CharField(max_length=100, verbose_name='客户名称')
    warning_type = models.CharField(max_length=50, verbose_name='预警类型')
    warning_level = models.CharField(max_length=20, default='medium', verbose_name='预警级别')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_PENDING_DISPATCH, verbose_name='状态')
    current_queue = models.CharField(max_length=20, choices=QUEUE_CHOICES, default=QUEUE_CUSTOMER_OPS, verbose_name='当前队列')
    evidence = models.TextField(blank=True, verbose_name='证据')
    exception_reason = models.TextField(blank=True, verbose_name='异常原因')
    is_overdue = models.BooleanField(default=False, verbose_name='是否逾期')
    has_material_missing = models.BooleanField(default=False, verbose_name='是否缺材料')
    has_status_conflict = models.BooleanField(default=False, verbose_name='是否状态冲突')
    is_returned = models.BooleanField(default=False, verbose_name='是否被退回')
    deadline = models.DateTimeField(null=True, blank=True, verbose_name='截止时间')
    created_by_role = models.CharField(max_length=20, choices=ROLE_CHOICES, default=ROLE_REGISTRAR, verbose_name='创建人角色')
    created_by_name = models.CharField(max_length=50, blank=True, verbose_name='创建人')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='更新时间')
    closed_at = models.DateTimeField(null=True, blank=True, verbose_name='关闭时间')
    closed_by = models.CharField(max_length=50, blank=True, verbose_name='关闭人')

    class Meta:
        ordering = ['-created_at']
        verbose_name = '风险预警单'
        verbose_name_plural = '风险预警单'

    def __str__(self):
        return f'{self.warning_no} - {self.customer_name}'

    def save(self, *args, **kwargs):
        if self.status == STATUS_CLOSED and not self.closed_at:
            self.closed_at = timezone.now()
        super().save(*args, **kwargs)


class Attachment(models.Model):
    risk_warning = models.ForeignKey(RiskWarning, on_delete=models.CASCADE, related_name='attachments', verbose_name='风险预警单')
    file_name = models.CharField(max_length=200, verbose_name='文件名')
    file_type = models.CharField(max_length=50, verbose_name='文件类型')
    file_size = models.IntegerField(default=0, verbose_name='文件大小')
    uploaded_by_role = models.CharField(max_length=20, choices=ROLE_CHOICES, verbose_name='上传人角色')
    uploaded_by_name = models.CharField(max_length=50, verbose_name='上传人')
    uploaded_at = models.DateTimeField(auto_now_add=True, verbose_name='上传时间')

    class Meta:
        ordering = ['-uploaded_at']
        verbose_name = '附件'
        verbose_name_plural = '附件'

    def __str__(self):
        return self.file_name


class ProcessingRecord(models.Model):
    risk_warning = models.ForeignKey(RiskWarning, on_delete=models.CASCADE, related_name='processing_records', verbose_name='风险预警单')
    action = models.CharField(max_length=50, verbose_name='操作动作')
    operator_role = models.CharField(max_length=20, choices=ROLE_CHOICES, verbose_name='操作人角色')
    operator_name = models.CharField(max_length=50, verbose_name='操作人')
    comment = models.TextField(blank=True, verbose_name='备注')
    from_status = models.CharField(max_length=20, choices=STATUS_CHOICES, blank=True, verbose_name='变更前状态')
    to_status = models.CharField(max_length=20, choices=STATUS_CHOICES, blank=True, verbose_name='变更后状态')
    from_queue = models.CharField(max_length=20, choices=QUEUE_CHOICES, blank=True, verbose_name='变更前队列')
    to_queue = models.CharField(max_length=20, choices=QUEUE_CHOICES, blank=True, verbose_name='变更后队列')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='操作时间')

    class Meta:
        ordering = ['-created_at']
        verbose_name = '处理记录'
        verbose_name_plural = '处理记录'

    def __str__(self):
        return f'{self.risk_warning.warning_no} - {self.action}'


class AuditNote(models.Model):
    risk_warning = models.ForeignKey(RiskWarning, on_delete=models.CASCADE, related_name='audit_notes', verbose_name='风险预警单')
    note = models.TextField(verbose_name='备注内容')
    author_role = models.CharField(max_length=20, choices=ROLE_CHOICES, verbose_name='作者角色')
    author_name = models.CharField(max_length=50, verbose_name='作者')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')

    class Meta:
        ordering = ['-created_at']
        verbose_name = '审计备注'
        verbose_name_plural = '审计备注'

    def __str__(self):
        return f'{self.risk_warning.warning_no} - {self.note[:20]}'


class ExceptionReason(models.Model):
    risk_warning = models.ForeignKey(RiskWarning, on_delete=models.CASCADE, related_name='exception_reasons', verbose_name='风险预警单')
    reason_type = models.CharField(max_length=30, choices=EXCEPTION_TYPE_CHOICES, verbose_name='异常类型')
    description = models.TextField(verbose_name='异常描述')
    resolved = models.BooleanField(default=False, verbose_name='是否已解决')
    resolved_at = models.DateTimeField(null=True, blank=True, verbose_name='解决时间')
    created_by_role = models.CharField(max_length=20, choices=ROLE_CHOICES, verbose_name='记录人角色')
    created_by_name = models.CharField(max_length=50, verbose_name='记录人')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')

    class Meta:
        ordering = ['-created_at']
        verbose_name = '异常原因'
        verbose_name_plural = '异常原因'

    def __str__(self):
        return f'{self.risk_warning.warning_no} - {self.get_reason_type_display()}'


class BatchImportRecord(models.Model):
    batch_no = models.CharField(max_length=32, unique=True, verbose_name='批次号')
    source = models.CharField(max_length=20, choices=SOURCE_CHOICES, default=SOURCE_BATCH_IMPORT, verbose_name='来源')
    total_count = models.IntegerField(default=0, verbose_name='总条数')
    success_count = models.IntegerField(default=0, verbose_name='成功条数')
    failed_count = models.IntegerField(default=0, verbose_name='失败条数')
    duplicate_count = models.IntegerField(default=0, verbose_name='重复条数')
    variance_count = models.IntegerField(default=0, verbose_name='差异条数')
    imported_by_role = models.CharField(max_length=20, choices=ROLE_CHOICES, verbose_name='导入人角色')
    imported_by_name = models.CharField(max_length=50, verbose_name='导入人')
    imported_at = models.DateTimeField(auto_now_add=True, verbose_name='导入时间')
    original_file_name = models.CharField(max_length=200, blank=True, verbose_name='原始文件名')
    checksum = models.CharField(max_length=64, blank=True, verbose_name='文件校验码')
    status = models.CharField(max_length=20, default='completed', verbose_name='处理状态')

    class Meta:
        ordering = ['-imported_at']
        verbose_name = '批量导入记录'
        verbose_name_plural = '批量导入记录'

    def __str__(self):
        return self.batch_no


IMPORT_STATUS_PENDING = 'pending'
IMPORT_STATUS_SUCCESS = 'success'
IMPORT_STATUS_FAILED = 'failed'
IMPORT_STATUS_DUPLICATE = 'duplicate'
IMPORT_STATUS_VARIANCE = 'variance'

IMPORT_STATUS_CHOICES = [
    (IMPORT_STATUS_PENDING, '待处理'),
    (IMPORT_STATUS_SUCCESS, '导入成功'),
    (IMPORT_STATUS_FAILED, '导入失败'),
    (IMPORT_STATUS_DUPLICATE, '重复拦截'),
    (IMPORT_STATUS_VARIANCE, '存在差异'),
]

VARIANCE_TYPE_FIELD_VALUE = 'field_value'
VARIANCE_TYPE_EVIDENCE = 'evidence'
VARIANCE_TYPE_MISSING_FIELD = 'missing_field'
VARIANCE_TYPE_STRUCTURE = 'structure'

VARIANCE_TYPE_CHOICES = [
    (VARIANCE_TYPE_FIELD_VALUE, '字段值差异'),
    (VARIANCE_TYPE_EVIDENCE, '证据内容差异'),
    (VARIANCE_TYPE_MISSING_FIELD, '缺失字段差异'),
    (VARIANCE_TYPE_STRUCTURE, '数据结构差异'),
]

DUPLICATE_RULE_CUSTOMER_NAME = 'customer_name'
DUPLICATE_RULE_CUSTOMER_NAME_AND_TYPE = 'customer_name_and_type'
DUPLICATE_RULE_CUSTOMER_CREDIT_CODE = 'customer_credit_code'

DUPLICATE_RULE_CHOICES = [
    (DUPLICATE_RULE_CUSTOMER_NAME, '按客户名称'),
    (DUPLICATE_RULE_CUSTOMER_NAME_AND_TYPE, '按客户名称+预警类型'),
    (DUPLICATE_RULE_CUSTOMER_CREDIT_CODE, '按统一社会信用代码'),
]

DISPOSITION_KEEP_EXISTING = 'keep_existing'
DISPOSITION_OVERWRITE = 'overwrite'
DISPOSITION_CREATE_NEW = 'create_new'
DISPOSITION_MERGE = 'merge'

DISPOSITION_CHOICES = [
    (DISPOSITION_KEEP_EXISTING, '保留现有'),
    (DISPOSITION_OVERWRITE, '覆盖现有'),
    (DISPOSITION_CREATE_NEW, '新建预警单'),
    (DISPOSITION_MERGE, '合并记录'),
]


class BatchDetail(models.Model):
    batch_import = models.ForeignKey(BatchImportRecord, on_delete=models.CASCADE, related_name='details', verbose_name='批次导入记录')
    line_no = models.IntegerField(verbose_name='行号')
    row_data = models.JSONField(default=dict, verbose_name='原始行数据')
    status = models.CharField(max_length=20, choices=IMPORT_STATUS_CHOICES, default=IMPORT_STATUS_PENDING, verbose_name='处理状态')
    risk_warning = models.ForeignKey(RiskWarning, on_delete=models.SET_NULL, null=True, blank=True, related_name='batch_details', verbose_name='关联预警单')
    error_message = models.TextField(blank=True, verbose_name='错误信息')
    processed_by_role = models.CharField(max_length=20, choices=ROLE_CHOICES, blank=True, verbose_name='处理人角色')
    processed_by_name = models.CharField(max_length=50, blank=True, verbose_name='处理人')
    processed_at = models.DateTimeField(null=True, blank=True, verbose_name='处理时间')
    attachments = models.ManyToManyField(Attachment, blank=True, related_name='batch_details', verbose_name='附件')
    processing_records = models.ManyToManyField(ProcessingRecord, blank=True, related_name='batch_details', verbose_name='处理记录')
    audit_notes = models.ManyToManyField(AuditNote, blank=True, related_name='batch_details', verbose_name='审计备注')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')

    class Meta:
        ordering = ['line_no']
        verbose_name = '批次明细'
        verbose_name_plural = '批次明细'
        unique_together = ['batch_import', 'line_no']

    def __str__(self):
        return f'{self.batch_import.batch_no} - 第{self.line_no}行'


class VarianceRecord(models.Model):
    batch_import = models.ForeignKey(BatchImportRecord, on_delete=models.CASCADE, related_name='variances', verbose_name='批次导入记录')
    batch_detail = models.ForeignKey(BatchDetail, on_delete=models.CASCADE, related_name='variances', verbose_name='批次明细')
    variance_type = models.CharField(max_length=20, choices=VARIANCE_TYPE_CHOICES, verbose_name='差异类型')
    field_name = models.CharField(max_length=100, verbose_name='差异字段')
    old_value = models.TextField(blank=True, verbose_name='原值')
    new_value = models.TextField(blank=True, verbose_name='新值')
    description = models.TextField(verbose_name='差异描述')
    risk_warning = models.ForeignKey(RiskWarning, on_delete=models.CASCADE, related_name='variances', verbose_name='关联预警单')
    resolved = models.BooleanField(default=False, verbose_name='是否已解决')
    resolution = models.CharField(max_length=20, choices=DISPOSITION_CHOICES, blank=True, verbose_name='处置方式')
    resolved_by_role = models.CharField(max_length=20, choices=ROLE_CHOICES, blank=True, verbose_name='解决人角色')
    resolved_by_name = models.CharField(max_length=50, blank=True, verbose_name='解决人')
    resolved_at = models.DateTimeField(null=True, blank=True, verbose_name='解决时间')
    attachments = models.ManyToManyField(Attachment, blank=True, related_name='variances', verbose_name='附件')
    processing_records = models.ManyToManyField(ProcessingRecord, blank=True, related_name='variances', verbose_name='处理记录')
    audit_notes = models.ManyToManyField(AuditNote, blank=True, related_name='variances', verbose_name='审计备注')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')

    class Meta:
        ordering = ['-created_at']
        verbose_name = '差异记录'
        verbose_name_plural = '差异记录'

    def __str__(self):
        return f'{self.batch_import.batch_no} - {self.field_name}'


class DuplicateRecord(models.Model):
    batch_import = models.ForeignKey(BatchImportRecord, on_delete=models.CASCADE, related_name='duplicates', verbose_name='批次导入记录')
    batch_detail = models.ForeignKey(BatchDetail, on_delete=models.CASCADE, related_name='duplicates', verbose_name='批次明细')
    duplicate_rule = models.CharField(max_length=30, choices=DUPLICATE_RULE_CHOICES, verbose_name='重复规则')
    duplicate_field = models.CharField(max_length=200, verbose_name='重复字段值')
    existing_risk_warning = models.ForeignKey(RiskWarning, on_delete=models.CASCADE, related_name='duplicates_as_existing', verbose_name='现有预警单')
    incoming_customer_name = models.CharField(max_length=100, verbose_name='导入客户名称')
    incoming_warning_type = models.CharField(max_length=50, verbose_name='导入预警类型')
    incoming_evidence = models.TextField(verbose_name='导入证据')
    disposition = models.CharField(max_length=20, choices=DISPOSITION_CHOICES, blank=True, verbose_name='处置方式')
    disposed_by_role = models.CharField(max_length=20, choices=ROLE_CHOICES, blank=True, verbose_name='处置人角色')
    disposed_by_name = models.CharField(max_length=50, blank=True, verbose_name='处置人')
    disposed_at = models.DateTimeField(null=True, blank=True, verbose_name='处置时间')
    new_risk_warning = models.ForeignKey(RiskWarning, on_delete=models.SET_NULL, null=True, blank=True, related_name='duplicates_as_new', verbose_name='新建预警单')
    attachments = models.ManyToManyField(Attachment, blank=True, related_name='duplicates', verbose_name='附件')
    processing_records = models.ManyToManyField(ProcessingRecord, blank=True, related_name='duplicates', verbose_name='处理记录')
    audit_notes = models.ManyToManyField(AuditNote, blank=True, related_name='duplicates', verbose_name='审计备注')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')

    class Meta:
        ordering = ['-created_at']
        verbose_name = '重复拦截记录'
        verbose_name_plural = '重复拦截记录'

    def __str__(self):
        return f'{self.batch_import.batch_no} - {self.duplicate_field}'
