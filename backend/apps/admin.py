from django.contrib import admin
from .models import User, ImportBatch, ExtensionApplication, Attachment, ProcessingRecord, AuditNote, ExceptionReason, BatchResult

admin.site.register(User)
admin.site.register(ImportBatch)
admin.site.register(ExtensionApplication)
admin.site.register(Attachment)
admin.site.register(ProcessingRecord)
admin.site.register(AuditNote)
admin.site.register(ExceptionReason)
admin.site.register(BatchResult)
