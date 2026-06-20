from django.contrib import admin
from .models import (
    RiskWarning,
    Attachment,
    ProcessingRecord,
    AuditNote,
    ExceptionReason,
    BatchImportRecord,
    BatchDetail,
    VarianceRecord,
    DuplicateRecord,
)


@admin.register(RiskWarning)
class RiskWarningAdmin(admin.ModelAdmin):
    list_display = ['warning_no', 'customer_name', 'warning_type', 'status', 'current_queue', 'created_at']
    list_filter = ['status', 'current_queue', 'warning_level', 'source']
    search_fields = ['warning_no', 'customer_name']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(Attachment)
class AttachmentAdmin(admin.ModelAdmin):
    list_display = ['file_name', 'risk_warning', 'uploaded_by_name', 'uploaded_at']
    list_filter = ['file_type']
    search_fields = ['file_name']


@admin.register(ProcessingRecord)
class ProcessingRecordAdmin(admin.ModelAdmin):
    list_display = ['risk_warning', 'action', 'operator_name', 'created_at']
    list_filter = ['action', 'operator_role']
    search_fields = ['risk_warning__warning_no']


@admin.register(AuditNote)
class AuditNoteAdmin(admin.ModelAdmin):
    list_display = ['risk_warning', 'author_name', 'created_at']
    list_filter = ['author_role']
    search_fields = ['risk_warning__warning_no']


@admin.register(ExceptionReason)
class ExceptionReasonAdmin(admin.ModelAdmin):
    list_display = ['risk_warning', 'reason_type', 'resolved', 'created_at']
    list_filter = ['reason_type', 'resolved']
    search_fields = ['risk_warning__warning_no']


@admin.register(BatchImportRecord)
class BatchImportRecordAdmin(admin.ModelAdmin):
    list_display = ['batch_no', 'total_count', 'success_count', 'failed_count', 'duplicate_count', 'variance_count', 'imported_at']
    search_fields = ['batch_no', 'original_file_name']
    list_filter = ['source', 'status']


@admin.register(BatchDetail)
class BatchDetailAdmin(admin.ModelAdmin):
    list_display = ['batch_import', 'line_no', 'status', 'risk_warning', 'created_at']
    list_filter = ['status']
    search_fields = ['batch_import__batch_no', 'risk_warning__warning_no']
    readonly_fields = ['created_at']


@admin.register(VarianceRecord)
class VarianceRecordAdmin(admin.ModelAdmin):
    list_display = ['batch_import', 'field_name', 'variance_type', 'resolved', 'risk_warning', 'created_at']
    list_filter = ['variance_type', 'resolved', 'resolution']
    search_fields = ['field_name', 'batch_import__batch_no', 'risk_warning__warning_no']
    readonly_fields = ['created_at']


@admin.register(DuplicateRecord)
class DuplicateRecordAdmin(admin.ModelAdmin):
    list_display = ['batch_import', 'duplicate_rule', 'disposition', 'existing_risk_warning', 'created_at']
    list_filter = ['duplicate_rule', 'disposition']
    search_fields = ['duplicate_field', 'existing_risk_warning__warning_no', 'incoming_customer_name']
    readonly_fields = ['created_at']
