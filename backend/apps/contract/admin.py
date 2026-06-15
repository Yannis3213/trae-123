from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, ContractReview, Attachment, ProcessingRecord, AuditNote, ExceptionLog


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ('username', 'get_role_display', 'department', 'is_staff', 'is_active')
    list_filter = ('role', 'department', 'is_staff')
    fieldsets = UserAdmin.fieldsets + (
        ('扩展信息', {'fields': ('role', 'department', 'phone')}),
    )
    add_fieldsets = UserAdmin.add_fieldsets + (
        ('扩展信息', {'fields': ('role', 'department', 'phone')}),
    )


@admin.register(ContractReview)
class ContractReviewAdmin(admin.ModelAdmin):
    list_display = ('contract_no', 'contract_name', 'get_status_display', 'get_current_stage_display', 'current_handler', 'warning_status', 'created_at')
    list_filter = ('status', 'current_stage', 'is_overdue', 'is_approaching')
    search_fields = ('contract_no', 'contract_name', 'party_a', 'party_b')
    readonly_fields = ('version', 'created_at', 'updated_at')


@admin.register(Attachment)
class AttachmentAdmin(admin.ModelAdmin):
    list_display = ('contract', 'get_evidence_type_display', 'file_name', 'uploaded_by', 'uploaded_at')
    list_filter = ('evidence_type', 'stage')
    search_fields = ('contract__contract_no', 'file_name')


@admin.register(ProcessingRecord)
class ProcessingRecordAdmin(admin.ModelAdmin):
    list_display = ('contract', 'operator', 'action', 'get_to_status_display', 'created_at')
    list_filter = ('action', 'to_status', 'operator_role')
    search_fields = ('contract__contract_no', 'action', 'remarks')


@admin.register(AuditNote)
class AuditNoteAdmin(admin.ModelAdmin):
    list_display = ('contract', 'noted_by', 'note_type', 'created_at')
    list_filter = ('note_type', 'role')
    search_fields = ('contract__contract_no', 'content')


@admin.register(ExceptionLog)
class ExceptionLogAdmin(admin.ModelAdmin):
    list_display = ('contract', 'exception_type', 'error_code', 'operator', 'created_at', 'resolved')
    list_filter = ('exception_type', 'error_code', 'resolved')
    search_fields = ('contract__contract_no', 'message')
