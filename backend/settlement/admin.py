from django.contrib import admin
from settlement.models import (
    SettlementApplication, OperationLog, Attachment,
    SupplierSettlement, InvoiceVerification, PaymentRequest,
    BatchImport, BatchImportDetail, UserProfile,
)

admin.site.register(SettlementApplication)
admin.site.register(OperationLog)
admin.site.register(Attachment)
admin.site.register(SupplierSettlement)
admin.site.register(InvoiceVerification)
admin.site.register(PaymentRequest)
admin.site.register(BatchImport)
admin.site.register(BatchImportDetail)
admin.site.register(UserProfile)
