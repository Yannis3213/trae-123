from django.db import models
from django.contrib.auth.models import User


ROLE_CHOICES = [
    ('operation_specialist', '计调专员'),
    ('guide_supervisor', '导游主管'),
    ('operation_head', '运营负责人'),
    ('supplier_settlement', '供应商结算'),
    ('invoice_verification', '发票核对'),
    ('payment_application', '付款申请'),
]

STATUS_CHOICES = [
    ('pending', '待接单'),
    ('accepted', '已接单'),
    ('processed', '办理完成'),
    ('material_missing', '缺材料'),
    ('overdue', '逾期'),
    ('returned', '退回'),
    ('approved', '验收通过'),
]


class UserProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    role = models.CharField(max_length=50, choices=ROLE_CHOICES)
    department = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=20, blank=True)

    class Meta:
        db_table = 'user_profile'

    def __str__(self):
        return f'{self.user.username} - {self.get_role_display()}'


class SettlementApplication(models.Model):
    application_no = models.CharField(max_length=50, unique=True, verbose_name='申请单号')
    supplier_name = models.CharField(max_length=200, verbose_name='供应商名称')
    travel_group_no = models.CharField(max_length=100, blank=True, verbose_name='团号')
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, verbose_name='结算金额')
    currency = models.CharField(max_length=10, default='CNY', verbose_name='币种')
    settlement_type = models.CharField(max_length=50, verbose_name='结算类型')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending', verbose_name='状态')
    remark = models.TextField(blank=True, verbose_name='备注')
    audit_remark = models.TextField(blank=True, verbose_name='审计备注')

    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='created_applications')
    guide_supervisor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='guided_applications')
    operation_head = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='reviewed_applications')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    due_date = models.DateField(null=True, blank=True, verbose_name='截止日期')
    version = models.IntegerField(default=1, verbose_name='版本号')

    is_overdue = models.BooleanField(default=False, verbose_name='是否逾期')
    has_concurrency_conflict = models.BooleanField(default=False, verbose_name='并发冲突标记')

    class Meta:
        db_table = 'settlement_application'
        ordering = ['-created_at']

    def __str__(self):
        return self.application_no


class OperationLog(models.Model):
    ACTION_CHOICES = [
        ('create', '创建'),
        ('submit', '提交'),
        ('accept', '接单'),
        ('process', '办理'),
        ('process_complete', '办理完成'),
        ('supplement', '补正'),
        ('review', '复核'),
        ('review_blocked', '复核拦截'),
        ('batch_review', '批量复核'),
        ('approve', '验收通过'),
        ('return', '退回'),
        ('material_missing', '缺材料'),
        ('overdue', '逾期标记'),
        ('concurrency_conflict', '并发冲突'),
        ('import', '导入'),
        ('update', '更新'),
        ('supplier_update', '更新供应商结算信息'),
        ('supplier_verify', '核对供应商结算'),
        ('invoice_update', '更新发票核对信息'),
        ('invoice_verify', '发票核对通过'),
        ('payment_update', '更新付款申请信息'),
        ('payment_approve', '付款申请审批'),
        ('attachment_upload', '上传附件'),
    ]

    application = models.ForeignKey(SettlementApplication, on_delete=models.CASCADE, related_name='operation_logs')
    action = models.CharField(max_length=30, choices=ACTION_CHOICES)
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    operator_role = models.CharField(max_length=30, blank=True)
    remark = models.TextField(blank=True)
    old_status = models.CharField(max_length=20, blank=True)
    new_status = models.CharField(max_length=20, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)

    class Meta:
        db_table = 'operation_log'
        ordering = ['-created_at']


class Attachment(models.Model):
    application = models.ForeignKey(SettlementApplication, on_delete=models.CASCADE, related_name='attachments')
    file_name = models.CharField(max_length=255)
    file_path = models.CharField(max_length=500)
    file_size = models.BigIntegerField(default=0)
    file_type = models.CharField(max_length=50, blank=True)
    uploaded_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'attachment'


class SupplierSettlement(models.Model):
    application = models.OneToOneField(SettlementApplication, on_delete=models.CASCADE, related_name='supplier_settlement')
    supplier_contact = models.CharField(max_length=100, blank=True, verbose_name='供应商联系人')
    supplier_phone = models.CharField(max_length=20, blank=True, verbose_name='供应商电话')
    bank_name = models.CharField(max_length=200, blank=True, verbose_name='开户银行')
    bank_account = models.CharField(max_length=50, blank=True, verbose_name='银行账号')
    contract_no = models.CharField(max_length=100, blank=True, verbose_name='合同编号')
    settlement_items = models.TextField(blank=True, verbose_name='结算明细')
    verified = models.BooleanField(default=False, verbose_name='已核对')
    verified_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'supplier_settlement'


class InvoiceVerification(models.Model):
    application = models.OneToOneField(SettlementApplication, on_delete=models.CASCADE, related_name='invoice_verification')
    invoice_no = models.CharField(max_length=100, blank=True, verbose_name='发票号码')
    invoice_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True, verbose_name='发票金额')
    invoice_date = models.DateField(null=True, blank=True, verbose_name='开票日期')
    invoice_type = models.CharField(max_length=50, blank=True, verbose_name='发票类型')
    verified = models.BooleanField(default=False, verbose_name='已核对')
    verified_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='verified_invoices')
    verified_at = models.DateTimeField(null=True, blank=True)
    mismatch_reason = models.TextField(blank=True, verbose_name='不符原因')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'invoice_verification'


class PaymentRequest(models.Model):
    application = models.OneToOneField(SettlementApplication, on_delete=models.CASCADE, related_name='payment_request')
    request_no = models.CharField(max_length=50, blank=True, verbose_name='付款申请单号')
    payee_name = models.CharField(max_length=200, blank=True, verbose_name='收款方')
    payment_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True, verbose_name='付款金额')
    payment_method = models.CharField(max_length=50, blank=True, verbose_name='付款方式')
    payment_date = models.DateField(null=True, blank=True, verbose_name='计划付款日期')
    status = models.CharField(max_length=20, default='pending', verbose_name='状态')
    evidence_complete = models.BooleanField(default=False, verbose_name='证据齐全')
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_payments')
    approved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'payment_request'


class BatchImport(models.Model):
    STATUS_CHOICES = [
        ('processing', '处理中'),
        ('completed', '已完成'),
        ('failed', '失败'),
    ]

    import_no = models.CharField(max_length=50, unique=True, verbose_name='导入批次号')
    file_name = models.CharField(max_length=255, verbose_name='文件名')
    total_count = models.IntegerField(default=0, verbose_name='总条数')
    success_count = models.IntegerField(default=0, verbose_name='成功条数')
    fail_count = models.IntegerField(default=0, verbose_name='失败条数')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='processing')
    imported_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    remark = models.TextField(blank=True)

    class Meta:
        db_table = 'batch_import'
        ordering = ['-created_at']


class BatchImportDetail(models.Model):
    batch = models.ForeignKey(BatchImport, on_delete=models.CASCADE, related_name='details')
    row_number = models.IntegerField(verbose_name='行号')
    application_no = models.CharField(max_length=50, blank=True)
    success = models.BooleanField(default=False)
    fail_reason = models.TextField(blank=True)
    raw_data = models.TextField(blank=True)
    application = models.ForeignKey(SettlementApplication, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'batch_import_detail'
        ordering = ['row_number']
