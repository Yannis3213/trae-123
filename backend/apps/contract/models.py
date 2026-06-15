from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone


class Role(models.TextChoices):
    CASE_ASSISTANT = 'CASE_ASSISTANT', '案件助理'
    CONTRACT_REGISTRAR = 'CONTRACT_REGISTRAR', '合同审查登记员'
    REVIEW_SUPERVISOR = 'REVIEW_SUPERVISOR', '合同审查审核主管'
    LAWYER = 'LAWYER', '承办律师'
    DIRECTOR = 'DIRECTOR', '律所主任'
    REVIEW_LEADER = 'REVIEW_LEADER', '法务服务中心复核负责人'


class Status(models.TextChoices):
    PENDING_ASSIGN = 'PENDING_ASSIGN', '待分派'
    ASSIGNED = 'ASSIGNED', '已转办'
    REVIEWED = 'REVIEWED', '已回访'


class Stage(models.TextChoices):
    CONTRACT_REVIEW = 'CONTRACT_REVIEW', '合同审查'
    OPINION_CORRECTION = 'OPINION_CORRECTION', '意见补正'
    FINAL_ARCHIVE = 'FINAL_ARCHIVE', '定稿归档'


class EvidenceType(models.TextChoices):
    CONTRACT_DOCUMENT = 'CONTRACT_DOCUMENT', '合同文本'
    REVIEW_OPINION = 'REVIEW_OPINION', '审查意见'
    CORRECTION_NOTE = 'CORRECTION_NOTE', '补正说明'
    FINAL_VERSION = 'FINAL_VERSION', '定稿版本'
    ARCHIVE_PROOF = 'ARCHIVE_PROOF', '归档凭证'


class WarningStatus(models.TextChoices):
    NORMAL = 'NORMAL', '正常'
    APPROACHING = 'APPROACHING', '临期'
    OVERDUE = 'OVERDUE', '逾期'


class User(AbstractUser):
    role = models.CharField('角色', max_length=32, choices=Role.choices, default=Role.CONTRACT_REGISTRAR)
    department = models.CharField('部门', max_length=100, blank=True, default='法务服务中心')
    phone = models.CharField('联系电话', max_length=20, blank=True)

    class Meta:
        db_table = 'sys_user'
        verbose_name = '用户'
        verbose_name_plural = verbose_name

    def __str__(self):
        return f'{self.username} - {self.get_role_display()}'


class ContractReview(models.Model):
    contract_no = models.CharField('合同编号', max_length=50, unique=True)
    contract_name = models.CharField('合同名称', max_length=200)
    party_a = models.CharField('甲方', max_length=200)
    party_b = models.CharField('乙方', max_length=200)
    amount = models.DecimalField('合同金额', max_digits=18, decimal_places=2, default=0)
    contract_type = models.CharField('合同类型', max_length=50, default='服务合同')

    status = models.CharField('状态', max_length=32, choices=Status.choices, default=Status.PENDING_ASSIGN)
    current_stage = models.CharField('当前阶段', max_length=32, choices=Stage.choices, default=Stage.CONTRACT_REVIEW)
    current_handler = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='handling_contracts', verbose_name='当前处理人')
    assigned_to = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='assigned_contracts', verbose_name='被指派人')

    review_entry_complete = models.BooleanField('合同审查入口数据完整', default=False)
    correction_complete = models.BooleanField('意见补正过程核对完成', default=False)
    archive_evidence_complete = models.BooleanField('定稿归档最终证据完整', default=False)
    has_required_evidence = models.BooleanField('具备必填证据', default=False)

    deadline = models.DateTimeField('截止时间', null=True, blank=True)
    stage_deadline = models.DateTimeField('阶段截止时间', null=True, blank=True)

    version = models.IntegerField('版本号', default=1)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='created_contracts', verbose_name='创建人')
    created_at = models.DateTimeField('创建时间', default=timezone.now)
    updated_at = models.DateTimeField('更新时间', auto_now=True)

    is_overdue = models.BooleanField('是否逾期', default=False)
    is_approaching = models.BooleanField('是否临期', default=False)

    remarks = models.TextField('备注', blank=True)

    class Meta:
        db_table = 'contract_review'
        verbose_name = '合同审查单'
        verbose_name_plural = verbose_name
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.contract_no} - {self.contract_name}'

    @property
    def warning_status(self):
        if not self.deadline:
            return WarningStatus.NORMAL
        now = timezone.now()
        if now > self.deadline:
            return WarningStatus.OVERDUE
        delta = self.deadline - now
        if delta.days <= 2:
            return WarningStatus.APPROACHING
        return WarningStatus.NORMAL


class Attachment(models.Model):
    contract = models.ForeignKey(ContractReview, on_delete=models.CASCADE, related_name='attachments', verbose_name='合同审查单')
    evidence_type = models.CharField('证据类型', max_length=50, choices=EvidenceType.choices)
    file_name = models.CharField('文件名', max_length=255)
    file_path = models.CharField('文件路径', max_length=500)
    file_size = models.IntegerField('文件大小', default=0)
    uploaded_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name='上传人')
    uploaded_at = models.DateTimeField('上传时间', default=timezone.now)
    description = models.TextField('说明', blank=True)
    stage = models.CharField('所属阶段', max_length=32, choices=Stage.choices)

    class Meta:
        db_table = 'attachment'
        verbose_name = '附件'
        verbose_name_plural = verbose_name

    def __str__(self):
        return f'{self.contract.contract_no} - {self.get_evidence_type_display()}'


class ProcessingRecord(models.Model):
    contract = models.ForeignKey(ContractReview, on_delete=models.CASCADE, related_name='records', verbose_name='合同审查单')
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name='操作人')
    operator_role = models.CharField('操作人角色', max_length=32, choices=Role.choices)
    action = models.CharField('操作动作', max_length=100)
    from_status = models.CharField('原状态', max_length=32, choices=Status.choices, blank=True)
    to_status = models.CharField('目标状态', max_length=32, choices=Status.choices, blank=True)
    from_stage = models.CharField('原阶段', max_length=32, choices=Stage.choices, blank=True)
    to_stage = models.CharField('目标阶段', max_length=32, choices=Stage.choices, blank=True)
    remarks = models.TextField('操作备注', blank=True)
    correction_content = models.TextField('补正内容', blank=True)
    created_at = models.DateTimeField('操作时间', default=timezone.now)
    ip_address = models.CharField('IP地址', max_length=50, blank=True)

    class Meta:
        db_table = 'processing_record'
        verbose_name = '处理记录'
        verbose_name_plural = verbose_name
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.contract.contract_no} - {self.action} - {self.operator}'


class AuditNote(models.Model):
    contract = models.ForeignKey(ContractReview, on_delete=models.CASCADE, related_name='audit_notes', verbose_name='合同审查单')
    noted_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name='备注人')
    role = models.CharField('备注人角色', max_length=32, choices=Role.choices)
    note_type = models.CharField('备注类型', max_length=50, default='普通备注')
    content = models.TextField('备注内容')
    created_at = models.DateTimeField('创建时间', default=timezone.now)

    class Meta:
        db_table = 'audit_note'
        verbose_name = '审计备注'
        verbose_name_plural = verbose_name
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.contract.contract_no} - {self.note_type}'


class ExceptionLog(models.Model):
    contract = models.ForeignKey(ContractReview, on_delete=models.CASCADE, related_name='exceptions', null=True, blank=True, verbose_name='合同审查单')
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name='操作人')
    operator_role = models.CharField('操作人角色', max_length=32, choices=Role.choices, blank=True)
    exception_type = models.CharField('异常类型', max_length=50)
    error_code = models.CharField('错误码', max_length=32)
    message = models.TextField('异常信息')
    request_data = models.TextField('请求数据', blank=True)
    created_at = models.DateTimeField('发生时间', default=timezone.now)
    resolved = models.BooleanField('是否已解决', default=False)
    resolved_at = models.DateTimeField('解决时间', null=True, blank=True)
    resolution = models.TextField('解决方案', blank=True)

    class Meta:
        db_table = 'exception_log'
        verbose_name = '异常日志'
        verbose_name_plural = verbose_name
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.exception_type} - {self.error_code}'
