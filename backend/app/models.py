from django.db import models
from django.utils import timezone


class Role(models.TextChoices):
    STORE_MANAGER = 'store_manager', '店长'
    REGISTRAR = 'registrar', '排班登记员'
    SUPERVISOR = 'supervisor', '排班审核主管'
    OPERATIONS_SUPERVISOR = 'operations_supervisor', '营运督导'
    REVIEWER = 'reviewer', '复核负责人'
    HEADQUARTERS_OPS = 'headquarters_ops', '总部运营'


class RecordStatus(models.TextChoices):
    DRAFT = 'draft', '草稿'
    PENDING_CONFIRM = 'pending_confirm', '待确认'
    PENDING_REVIEW = 'pending_review', '待审核'
    EXCEPTION = 'exception', '异常'
    RECHECKED = 'rechecked', '已复查'
    ARCHIVED = 'archived', '已归档'


class User(models.Model):
    username = models.CharField(max_length=50, unique=True)
    real_name = models.CharField(max_length=50)
    role = models.CharField(max_length=30, choices=Role.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'sys_user'

    def __str__(self):
        return f'{self.real_name}({self.username})'


class ScheduleRecord(models.Model):
    record_no = models.CharField(max_length=32, unique=True)
    store_name = models.CharField(max_length=100)
    schedule_month = models.CharField(max_length=7)

    shift_count = models.IntegerField(default=0)
    shift_evidence = models.TextField(blank=True, default='')

    attendance_count = models.IntegerField(default=0)
    attendance_evidence = models.TextField(blank=True, default='')

    status = models.CharField(max_length=20, choices=RecordStatus.choices, default=RecordStatus.DRAFT)
    version = models.IntegerField(default=1)

    created_by = models.CharField(max_length=50)
    created_by_name = models.CharField(max_length=50)
    created_at = models.DateTimeField(auto_now_add=True)

    current_handler = models.CharField(max_length=50, blank=True, default='')
    current_handler_name = models.CharField(max_length=50, blank=True, default='')

    deadline = models.DateTimeField(null=True, blank=True)
    last_opinion = models.TextField(blank=True, default='')
    last_operator = models.CharField(max_length=50, blank=True, default='')
    last_operator_name = models.CharField(max_length=50, blank=True, default='')

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'schedule_record'
        ordering = ['-created_at']

    def __str__(self):
        return self.record_no

    @property
    def is_overdue(self):
        if not self.deadline:
            return False
        return timezone.now() > self.deadline

    @property
    def is_warning(self):
        if not self.deadline or self.is_overdue:
            return False
        from django.conf import settings
        warning_days = getattr(settings, 'WARNING_DAYS', 1)
        delta = self.deadline - timezone.now()
        return delta.days <= warning_days

    @property
    def urgency_level(self):
        if self.is_overdue:
            return 'overdue'
        if self.is_warning:
            return 'warning'
        return 'normal'


class Attachment(models.Model):
    record = models.ForeignKey(ScheduleRecord, on_delete=models.CASCADE, related_name='attachments')
    file_name = models.CharField(max_length=200)
    file_type = models.CharField(max_length=50)
    file_url = models.CharField(max_length=500)
    uploaded_by = models.CharField(max_length=50)
    uploaded_by_name = models.CharField(max_length=50)
    uploaded_at = models.DateTimeField(auto_now_add=True)
    category = models.CharField(max_length=30, default='general')

    class Meta:
        db_table = 'attachment'
        ordering = ['-uploaded_at']


class ProcessingRecord(models.Model):
    record = models.ForeignKey(ScheduleRecord, on_delete=models.CASCADE, related_name='processing_records')
    action = models.CharField(max_length=50)
    action_name = models.CharField(max_length=50)
    operator = models.CharField(max_length=50)
    operator_name = models.CharField(max_length=50)
    operator_role = models.CharField(max_length=30)
    operator_role_name = models.CharField(max_length=50)
    from_status = models.CharField(max_length=20, blank=True, default='')
    to_status = models.CharField(max_length=20, blank=True, default='')
    opinion = models.TextField(blank=True, default='')
    remark = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'processing_record'
        ordering = ['-created_at']


class AuditNote(models.Model):
    record = models.ForeignKey(ScheduleRecord, on_delete=models.CASCADE, related_name='audit_notes')
    note_type = models.CharField(max_length=30)
    content = models.TextField()
    operator = models.CharField(max_length=50)
    operator_name = models.CharField(max_length=50)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'audit_note'
        ordering = ['-created_at']


class ExceptionReason(models.Model):
    record = models.ForeignKey(ScheduleRecord, on_delete=models.CASCADE, related_name='exception_reasons')
    reason_type = models.CharField(max_length=50)
    reason = models.TextField()
    reported_by = models.CharField(max_length=50)
    reported_by_name = models.CharField(max_length=50)
    is_resolved = models.BooleanField(default=False)
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'exception_reason'
        ordering = ['-created_at']
