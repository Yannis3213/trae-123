from django.contrib import admin
from .models import FeedingRecord, FeedingAttachment, StateTransition, AuditNote


@admin.register(FeedingRecord)
class FeedingRecordAdmin(admin.ModelAdmin):
    list_display = ["id", "pond_name", "feeding_date", "feed_type", "status", "category", "current_handler_role", "version", "created_at"]
    list_filter = ["status", "category", "current_handler_role", "is_urgent", "is_overdue"]
    search_fields = ["pond_name", "feed_type"]


@admin.register(FeedingAttachment)
class FeedingAttachmentAdmin(admin.ModelAdmin):
    list_display = ["id", "record", "file_name", "file_type", "uploaded_at"]


@admin.register(StateTransition)
class StateTransitionAdmin(admin.ModelAdmin):
    list_display = ["id", "record", "from_status", "to_status", "handler_role", "created_at"]


@admin.register(AuditNote)
class AuditNoteAdmin(admin.ModelAdmin):
    list_display = ["id", "record", "role", "author", "content", "created_at"]
