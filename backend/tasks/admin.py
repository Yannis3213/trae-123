from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import (
    User, FishingTask, Attachment, ProcessingRecord,
    AuditNote, ExceptionReason, Notification
)


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ('username', 'role', 'phone', 'is_staff')
    fieldsets = BaseUserAdmin.fieldsets + (
        ('角色信息', {'fields': ('role', 'phone')}),
    )


@admin.register(FishingTask)
class FishingTaskAdmin(admin.ModelAdmin):
    list_display = ('task_no', 'pond_no', 'fish_species', 'status', 'stage', 'source', 'created_at')
    list_filter = ('status', 'stage', 'source')
    search_fields = ('task_no', 'pond_no', 'fish_species')


@admin.register(Attachment)
class AttachmentAdmin(admin.ModelAdmin):
    list_display = ('task', 'file_name', 'stage', 'uploaded_at')


@admin.register(ProcessingRecord)
class ProcessingRecordAdmin(admin.ModelAdmin):
    list_display = ('task', 'action', 'operator', 'processed_at')
    list_filter = ('action',)


@admin.register(AuditNote)
class AuditNoteAdmin(admin.ModelAdmin):
    list_display = ('task', 'operator', 'created_at')


@admin.register(ExceptionReason)
class ExceptionReasonAdmin(admin.ModelAdmin):
    list_display = ('task', 'reason_type', 'operator', 'created_at')


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ('user', 'title', 'is_read', 'created_at')
