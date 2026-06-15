from django.contrib import admin
from .models import (
    UserProfile, BookingApplication, LoadingConfirmation, BookingRegistration,
    Attachment, OperationRecord, BatchImport, BatchImportItem, BatchRetryRecord
)


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ['user', 'role', 'department', 'phone']
    list_filter = ['role']


@admin.register(BookingApplication)
class BookingApplicationAdmin(admin.ModelAdmin):
    list_display = ['booking_no', 'customer_name', 'status', 'version', 'sales_person', 'created_at']
    list_filter = ['status', 'sales_person']
    search_fields = ['booking_no', 'customer_name']


@admin.register(LoadingConfirmation)
class LoadingConfirmationAdmin(admin.ModelAdmin):
    list_display = ['booking', 'loading_date', 'container_no', 'confirmed']
    list_filter = ['confirmed']


@admin.register(BookingRegistration)
class BookingRegistrationAdmin(admin.ModelAdmin):
    list_display = ['booking', 'so_no', 'carrier', 'registered']
    list_filter = ['registered']


@admin.register(Attachment)
class AttachmentAdmin(admin.ModelAdmin):
    list_display = ['booking', 'file_name', 'file_type', 'uploaded_by', 'uploaded_at']
    list_filter = ['file_type']


@admin.register(OperationRecord)
class OperationRecordAdmin(admin.ModelAdmin):
    list_display = ['booking', 'action_display', 'operator', 'from_status', 'to_status', 'created_at']
    list_filter = ['action', 'operator_role']


@admin.register(BatchImport)
class BatchImportAdmin(admin.ModelAdmin):
    list_display = ['import_no', 'file_name', 'total_count', 'success_count', 'fail_count', 'imported_by', 'imported_at']


@admin.register(BatchImportItem)
class BatchImportItemAdmin(admin.ModelAdmin):
    list_display = ['batch', 'booking_no', 'row_index', 'result_type', 'failure_reason', 'retry_count']
    list_filter = ['result_type', 'failure_reason']


@admin.register(BatchRetryRecord)
class BatchRetryRecordAdmin(admin.ModelAdmin):
    list_display = ['import_item', 'retry_no', 'result_type', 'failure_reason', 'retried_at']
