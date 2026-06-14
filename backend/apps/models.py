from django.db import models
from django.contrib.auth.models import AbstractUser


class Role(models.TextChoices):
    CREDIT_OFFICER = "credit_officer", "信贷员"
    REVIEW_SUPERVISOR = "review_supervisor", "展期审核主管"
    REVIEW_MANAGER = "review_manager", "小贷公司复核负责人"


class AppStatus(models.TextChoices):
    PENDING_CORRECTION = "pending_correction", "待补正"
    UNDER_REVIEW = "under_review", "复核中"
    COMPLETED = "completed", "办结"


class ExceptionType(models.TextChoices):
    MATERIAL = "material", "材料问题"
    PERMISSION = "permission", "权限问题"
    TIME_LIMIT = "time_limit", "时限问题"
    STATUS = "status", "状态问题"


class User(AbstractUser):
    role = models.CharField(max_length=30, choices=Role.choices, default=Role.CREDIT_OFFICER)
    display_name = models.CharField(max_length=50, blank=True, default="")

    class Meta:
        db_table = "apps_user"

    def __str__(self):
        return f"{self.display_name or self.username}({self.get_role_display()})"


class ImportBatch(models.Model):
    batch_no = models.CharField(max_length=50, unique=True)
    source = models.CharField(max_length=100, default="offline_ledger")
    total_count = models.IntegerField(default=0)
    success_count = models.IntegerField(default=0)
    fail_count = models.IntegerField(default=0)
    imported_at = models.DateTimeField(auto_now_add=True)
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="import_batches")

    class Meta:
        db_table = "apps_importbatch"
        ordering = ["-imported_at"]

    def __str__(self):
        return self.batch_no


class ExtensionApplication(models.Model):
    application_no = models.CharField(max_length=50, unique=True)
    borrower_name = models.CharField(max_length=100, default="")
    borrower_id_no = models.CharField(max_length=50, default="")
    loan_contract_no = models.CharField(max_length=50, default="")
    original_loan_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    original_maturity_date = models.DateField(null=True, blank=True)
    extension_months = models.IntegerField(default=0)
    extension_reason = models.TextField(default="")
    repayment_plan = models.TextField(default="")

    status = models.CharField(max_length=30, choices=AppStatus.choices, default=AppStatus.PENDING_CORRECTION)
    version = models.IntegerField(default=1)

    current_handler = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="handling_applications")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="created_applications")

    import_batch = models.ForeignKey(ImportBatch, on_delete=models.SET_NULL, null=True, blank=True, related_name="applications")
    offline_ledger_ref = models.CharField(max_length=100, blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "apps_extensionapplication"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.application_no} - {self.borrower_name} [{self.get_status_display()}]"


class Attachment(models.Model):
    application = models.ForeignKey(ExtensionApplication, on_delete=models.CASCADE, related_name="attachments")
    file_name = models.CharField(max_length=200)
    file_type = models.CharField(max_length=50, default="")
    file_size = models.IntegerField(default=0)
    uploaded_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)
    is_evidence = models.BooleanField(default=False)
    description = models.CharField(max_length=200, blank=True, default="")

    class Meta:
        db_table = "apps_attachment"
        ordering = ["-uploaded_at"]


class ProcessingRecord(models.Model):
    application = models.ForeignKey(ExtensionApplication, on_delete=models.CASCADE, related_name="processing_records")
    action = models.CharField(max_length=50)
    from_status = models.CharField(max_length=30, blank=True, default="")
    to_status = models.CharField(max_length=30, blank=True, default="")
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    operator_role = models.CharField(max_length=30, default="")
    remark = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "apps_processingrecord"
        ordering = ["-created_at"]


class AuditNote(models.Model):
    application = models.ForeignKey(ExtensionApplication, on_delete=models.CASCADE, related_name="audit_notes")
    note_type = models.CharField(max_length=30, default="info")
    content = models.TextField()
    author = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "apps_auditnote"
        ordering = ["-created_at"]


class ExceptionReason(models.Model):
    application = models.ForeignKey(ExtensionApplication, on_delete=models.CASCADE, related_name="exception_reasons")
    exception_type = models.CharField(max_length=30, choices=ExceptionType.choices)
    detail = models.TextField(default="")
    is_resolved = models.BooleanField(default=False)
    resolved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="resolved_exceptions")
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "apps_exceptionreason"
        ordering = ["-created_at"]


class BatchResult(models.Model):
    batch_no = models.CharField(max_length=50)
    application = models.ForeignKey(ExtensionApplication, on_delete=models.CASCADE, null=True, blank=True, related_name="batch_results")
    application_no = models.CharField(max_length=50, default="")
    success = models.BooleanField(default=False)
    error_type = models.CharField(max_length=30, blank=True, default="")
    error_detail = models.TextField(blank=True, default="")
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "apps_batchresult"
        ordering = ["-created_at"]
