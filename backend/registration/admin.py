from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import (
    User, HouseholdRegistrationForm, Evidence,
    OperationRecord, MonthlyQueue
)


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ['username', 'employee_id', 'get_role_display', 'phone', 'is_active']
    list_filter = ['role', 'is_active', 'is_staff']
    search_fields = ['username', 'employee_id', 'phone']
    fieldsets = (
        (None, {'fields': ('username', 'password')}),
        ('个人信息', {'fields': ('employee_id', 'role', 'phone', 'first_name', 'last_name', 'email')}),
        ('权限信息', {'fields': ('is_active', 'is_staff', 'is_superuser', 'groups', 'user_permissions')}),
    )
    add_fieldsets = (
        (None, {'classes': ('wide',), 'fields': ('username', 'employee_id', 'role', 'password1', 'password2')}),
    )


@admin.register(HouseholdRegistrationForm)
class HouseholdRegistrationFormAdmin(admin.ModelAdmin):
    list_display = ['form_no', 'applicant_name', 'business_type', 'get_status_display', 'current_owner', 'warning_level', 'created_at']
    list_filter = ['status', 'business_type', 'warning_level', 'created_at']
    search_fields = ['form_no', 'applicant_name', 'applicant_id_card', 'applicant_phone']
    readonly_fields = ['created_at', 'updated_at']
    fieldsets = (
        ('基本信息', {'fields': ('form_no', 'business_type', 'description')}),
        ('申请人信息', {'fields': ('applicant_name', 'applicant_id_card', 'applicant_phone', 'applicant_address')}),
        ('办理状态', {'fields': ('status', 'current_owner', 'registrar', 'reviewer', 'supervisor')}),
        ('异常信息', {'fields': ('exception_reason', 'correction_notes', 'warning_level')}),
        ('时间信息', {'fields': ('deadline', 'created_at', 'updated_at', 'closed_at')}),
    )


@admin.register(Evidence)
class EvidenceAdmin(admin.ModelAdmin):
    list_display = ['form', 'get_evidence_type_display', 'evidence_name', 'is_valid', 'uploaded_by', 'uploaded_at']
    list_filter = ['evidence_type', 'is_valid', 'uploaded_at']
    search_fields = ['form__form_no', 'evidence_name']


@admin.register(OperationRecord)
class OperationRecordAdmin(admin.ModelAdmin):
    list_display = ['form', 'operator', 'get_operator_role_display', 'action', 'created_at']
    list_filter = ['operator_role', 'created_at']
    search_fields = ['form__form_no', 'action', 'notes']
    readonly_fields = ['created_at']


@admin.register(MonthlyQueue)
class MonthlyQueueAdmin(admin.ModelAdmin):
    list_display = ['queue_month', 'position', 'form', 'responsible_person', 'deadline', 'warning_level', 'form_status']
    list_filter = ['queue_month', 'warning_level', 'form_status']
    search_fields = ['form__form_no', 'responsible_person__username']
    ordering = ['queue_month', 'position']
