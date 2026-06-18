import uuid
from django.db import models


class Role(models.TextChoices):
    REGISTRAR = "registrar", "线索核查登记员"
    SUPERVISOR = "supervisor", "线索核查审核主管"
    REVIEWER = "reviewer", "派出所复核负责人"


class FormStatus(models.TextChoices):
    PENDING = "pending", "待审核"
    APPROVED = "approved", "审核通过"
    SYNCED = "synced", "已同步"
    REJECTED = "rejected", "已驳回"
    CORRECTING = "correcting", "补正中"


class User(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(max_length=64, unique=True)
    display_name = models.CharField(max_length=128)
    role = models.CharField(max_length=20, choices=Role.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "clue_user"

    def __str__(self):
        return f"{self.display_name}({self.get_role_display()})"


class ClueVerificationForm(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    form_number = models.CharField(max_length=64, unique=True)
    clue_source = models.CharField(max_length=256)
    clue_content = models.TextField()
    clue_type = models.CharField(max_length=64, blank=True, default="")
    involved_person = models.CharField(max_length=128, blank=True, default="")
    involved_location = models.CharField(max_length=256, blank=True, default="")
    status = models.CharField(max_length=20, choices=FormStatus.choices, default=FormStatus.PENDING)
    current_handler = models.ForeignKey(
        User, null=True, blank=True,
        related_name="handling_forms", on_delete=models.SET_NULL,
    )
    version = models.IntegerField(default=1)
    correction_note = models.TextField(blank=True, default="")
    batch_id = models.CharField(max_length=64, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "clue_verification_form"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.form_number}({self.get_status_display()})"


class AuditTrail(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    form = models.ForeignKey(ClueVerificationForm, related_name="audit_trails", on_delete=models.CASCADE)
    operator = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=64)
    from_status = models.CharField(max_length=20, blank=True, default="")
    to_status = models.CharField(max_length=20, blank=True, default="")
    remark = models.TextField(blank=True, default="")
    batch_id = models.CharField(max_length=64, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "clue_audit_trail"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.form.form_number} - {self.action}"


class BatchOperation(models.TextChoices):
    IMPORT = "batch_import", "批量导入"
    TRANSITION = "batch_transition", "批量流转"


class BatchRecord(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    batch_id = models.CharField(max_length=64, unique=True)
    operation = models.CharField(max_length=32, choices=BatchOperation.choices)
    operator = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    total_count = models.IntegerField(default=0)
    success_count = models.IntegerField(default=0)
    fail_count = models.IntegerField(default=0)
    remark = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "clue_batch_record"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.batch_id}({self.get_operation_display()})"


class BatchItemResult(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    batch = models.ForeignKey(BatchRecord, related_name="items", on_delete=models.CASCADE)
    form_number = models.CharField(max_length=64, blank=True, default="")
    form = models.ForeignKey(
        ClueVerificationForm, null=True, blank=True,
        related_name="batch_items", on_delete=models.SET_NULL,
    )
    operator = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    success = models.BooleanField(default=True)
    error_reason = models.TextField(blank=True, default="")
    version = models.IntegerField(default=1)
    audit_remark = models.TextField(blank=True, default="")
    from_status = models.CharField(max_length=20, blank=True, default="")
    to_status = models.CharField(max_length=20, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "clue_batch_item_result"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.form_number}-{'OK' if self.success else 'FAIL'}"
