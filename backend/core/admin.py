from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import (
    User, MealServiceOrder, MealArrangement, DietaryRestriction,
    SatisfactionFollowup, Evidence, OperationLog, BatchImport, OfflineLedger
)


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ['username', 'real_name', 'role', 'department', 'is_active']
    list_filter = ['role', 'department']
    fieldsets = UserAdmin.fieldsets + (
        ('扩展信息', {'fields': ('real_name', 'role', 'department', 'phone')}),
    )


@admin.register(MealServiceOrder)
class MealServiceOrderAdmin(admin.ModelAdmin):
    list_display = ['order_no', 'elder_name', 'room_no', 'status', 'version', 'created_at']
    list_filter = ['status', 'nursing_level']
    search_fields = ['order_no', 'elder_name', 'elder_id_card']


@admin.register(MealArrangement)
class MealArrangementAdmin(admin.ModelAdmin):
    list_display = ['order', 'start_date', 'end_date', 'check_status']
    list_filter = ['check_status']


@admin.register(DietaryRestriction)
class DietaryRestrictionAdmin(admin.ModelAdmin):
    list_display = ['order', 'has_allergy', 'has_diet_taboo', 'check_status']
    list_filter = ['check_status', 'has_allergy', 'has_diet_taboo']


@admin.register(SatisfactionFollowup)
class SatisfactionFollowupAdmin(admin.ModelAdmin):
    list_display = ['order', 'followup_date', 'satisfaction_level', 'check_status']
    list_filter = ['check_status', 'satisfaction_level']


@admin.register(Evidence)
class EvidenceAdmin(admin.ModelAdmin):
    list_display = ['title', 'evidence_type', 'order', 'uploaded_by', 'uploaded_at']
    list_filter = ['evidence_type']


@admin.register(OperationLog)
class OperationLogAdmin(admin.ModelAdmin):
    list_display = ['order', 'operation_type', 'operator', 'operated_at']
    list_filter = ['operation_type']


@admin.register(BatchImport)
class BatchImportAdmin(admin.ModelAdmin):
    list_display = ['batch_no', 'source', 'import_time', 'total_count', 'success_count', 'failed_count']
    list_filter = ['source']


@admin.register(OfflineLedger)
class OfflineLedgerAdmin(admin.ModelAdmin):
    list_display = ['order', 'source', 'is_duplicate', 'processed', 'created_at']
    list_filter = ['is_duplicate', 'processed', 'source']
