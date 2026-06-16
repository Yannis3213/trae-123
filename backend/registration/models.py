from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone


class UserRole(models.TextChoices):
    DISPATCHER = 'dispatcher', '接警员'
    REGISTRAR = 'registrar', '户籍办理登记员'
    OFFICER = 'officer', '民警'
    REVIEWER = 'reviewer', '户籍办理审核主管'
    SUPERVISOR = 'supervisor', '派出所复核负责人'


class FormStatus(models.TextChoices):
    PENDING_ASSIGNMENT = 'pending_assignment', '待派发'
    PROCESSING = 'processing', '处理中'
    PENDING_REVIEW = 'pending_review', '待复核'
    RETURNED_FOR_CORRECTION = 'returned_for_correction', '退回补正'
    MISSING_MATERIALS = 'missing_materials', '缺料'
    TIMEOUT = 'timeout', '超时'
    STATUS_CONFLICT = 'status_conflict', '状态冲突'
    CLOSED = 'closed', '已关闭'


class WarningLevel(models.TextChoices):
    NORMAL = 'normal', '正常'
    ATTENTION = 'attention', '注意'
    WARNING = 'warning', '警告'
    CRITICAL = 'critical', '紧急'


class BusinessType(models.TextChoices):
    NEW_REGISTRATION = 'new_registration', '新生婴儿报户'
    MIGRATION = 'migration', '户口迁移'
    MODIFICATION = 'modification', '户籍信息变更'
    CANCELLATION = 'cancellation', '户口注销'
    REPLACEMENT = 'replacement', '户口簿换领'


class User(AbstractUser):
    role = models.CharField(
        max_length=20,
        choices=UserRole.choices,
        default=UserRole.REGISTRAR,
        verbose_name='角色'
    )
    phone = models.CharField(max_length=20, blank=True, verbose_name='联系电话')
    employee_id = models.CharField(max_length=50, unique=True, verbose_name='警号/工号')

    class Meta:
        verbose_name = '用户'
        verbose_name_plural = verbose_name

    def __str__(self):
        return f'{self.get_role_display()} - {self.username}'


class HouseholdRegistrationForm(models.Model):
    form_no = models.CharField(max_length=50, unique=True, verbose_name='办理单编号')
    applicant_name = models.CharField(max_length=100, verbose_name='申请人姓名')
    applicant_id_card = models.CharField(max_length=18, verbose_name='申请人身份证号')
    applicant_phone = models.CharField(max_length=20, verbose_name='申请人联系电话')
    applicant_address = models.CharField(max_length=200, verbose_name='申请人住址')
    business_type = models.CharField(
        max_length=30,
        choices=BusinessType.choices,
        verbose_name='业务类型'
    )
    description = models.TextField(verbose_name='申请事由')

    status = models.CharField(
        max_length=30,
        choices=FormStatus.choices,
        default=FormStatus.PENDING_ASSIGNMENT,
        verbose_name='当前状态'
    )

    current_owner = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='owned_forms',
        verbose_name='当前处理人'
    )

    registrar = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='registered_forms',
        verbose_name='登记员'
    )
    reviewer = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_forms',
        verbose_name='审核主管'
    )
    supervisor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='supervised_forms',
        verbose_name='复核负责人'
    )

    exception_reason = models.TextField(blank=True, verbose_name='异常原因')
    correction_notes = models.TextField(blank=True, verbose_name='补正说明')

    warning_level = models.CharField(
        max_length=20,
        choices=WarningLevel.choices,
        default=WarningLevel.NORMAL,
        verbose_name='预警等级'
    )

    deadline = models.DateTimeField(null=True, blank=True, verbose_name='截止时间')

    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='更新时间')
    closed_at = models.DateTimeField(null=True, blank=True, verbose_name='办结时间')

    class Meta:
        verbose_name = '户籍办理单'
        verbose_name_plural = verbose_name
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.form_no} - {self.applicant_name}'

    def update_status(self, new_status, operator, notes=None, exception_reason=None):
        old_status = self.status
        self.status = new_status

        if exception_reason:
            self.exception_reason = exception_reason

        if new_status == FormStatus.CLOSED:
            self.closed_at = timezone.now()

        self.save()

        OperationRecord.objects.create(
            form=self,
            operator=operator,
            action=f'状态变更: {old_status} → {new_status}',
            old_status=old_status,
            new_status=new_status,
            notes=notes
        )

        return self


class Evidence(models.Model):
    EVIDENCE_TYPES = [
        ('id_card', '身份证'),
        ('household_book', '户口簿'),
        ('birth_cert', '出生证明'),
        ('marriage_cert', '结婚证'),
        ('property_proof', '房产证明'),
        ('other', '其他材料'),
    ]

    form = models.ForeignKey(
        HouseholdRegistrationForm,
        on_delete=models.CASCADE,
        related_name='evidences',
        verbose_name='办理单'
    )
    evidence_type = models.CharField(max_length=30, choices=EVIDENCE_TYPES, verbose_name='材料类型')
    evidence_name = models.CharField(max_length=200, verbose_name='材料名称')
    file_path = models.CharField(max_length=500, blank=True, verbose_name='文件路径')
    description = models.TextField(blank=True, verbose_name='材料说明')
    is_valid = models.BooleanField(default=True, verbose_name='是否有效')
    uploaded_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name='上传人')
    uploaded_at = models.DateTimeField(auto_now_add=True, verbose_name='上传时间')

    class Meta:
        verbose_name = '证据材料'
        verbose_name_plural = verbose_name

    def __str__(self):
        return f'{self.get_evidence_type_display()} - {self.evidence_name}'


class OperationRecord(models.Model):
    form = models.ForeignKey(
        HouseholdRegistrationForm,
        on_delete=models.CASCADE,
        related_name='operation_records',
        verbose_name='办理单'
    )
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name='操作人')
    operator_role = models.CharField(max_length=20, choices=UserRole.choices, verbose_name='操作人角色')
    action = models.CharField(max_length=200, verbose_name='操作动作')
    old_status = models.CharField(max_length=30, choices=FormStatus.choices, blank=True, null=True, verbose_name='原状态')
    new_status = models.CharField(max_length=30, choices=FormStatus.choices, blank=True, null=True, verbose_name='新状态')
    notes = models.TextField(blank=True, verbose_name='操作备注')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='操作时间')

    class Meta:
        verbose_name = '操作记录'
        verbose_name_plural = verbose_name
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.form.form_no} - {self.action}'

    def save(self, *args, **kwargs):
        if self.operator and not self.operator_role:
            self.operator_role = self.operator.role
        super().save(*args, **kwargs)


class MonthlyQueue(models.Model):
    form = models.OneToOneField(
        HouseholdRegistrationForm,
        on_delete=models.CASCADE,
        related_name='queue_entry',
        verbose_name='办理单'
    )
    responsible_person = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name='queue_responsibilities',
        verbose_name='责任人'
    )
    queue_month = models.CharField(max_length=7, verbose_name='队列月份')
    deadline = models.DateTimeField(verbose_name='截止时间')
    warning_level = models.CharField(
        max_length=20,
        choices=WarningLevel.choices,
        default=WarningLevel.NORMAL,
        verbose_name='预警等级'
    )
    form_status = models.CharField(max_length=30, choices=FormStatus.choices, verbose_name='办理单状态')
    added_at = models.DateTimeField(auto_now_add=True, verbose_name='入队时间')
    position = models.IntegerField(default=0, verbose_name='队列位置')

    class Meta:
        verbose_name = '月底队列'
        verbose_name_plural = verbose_name
        ordering = ['queue_month', 'position', 'warning_level']

    def __str__(self):
        return f'{self.queue_month} - {self.form.form_no}'
