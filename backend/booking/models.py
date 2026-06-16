from django.db import models
from django.contrib.auth.models import User


class Role(models.TextChoices):
    SALES = 'sales', '外贸业务员'
    DOC_SUPERVISOR = 'doc_supervisor', '单证主管'
    MANAGER = 'manager', '业务经理'


class BookingStatus(models.TextChoices):
    PENDING_REVIEW = 'pending_review', '待审核'
    REVIEW_PASSED = 'review_passed', '审核通过'
    SYNCED = 'synced', '已同步'
    NEEDS_CORRECTION = 'needs_correction', '待补正'
    REJECTED = 'rejected', '已驳回'


class ImportResultType(models.TextChoices):
    NEW = 'new', '新增'
    OVERWRITE = 'overwrite', '覆盖'
    CONFLICT = 'conflict', '冲突'
    FAILED = 'failed', '失败'


class FailureReason(models.TextChoices):
    MISSING_EVIDENCE = 'missing_evidence', '缺证据'
    UNAUTHORIZED = 'unauthorized', '越权'
    OLD_VERSION = 'old_version', '旧版本'
    STATUS_CONFLICT = 'status_conflict', '状态冲突'
    VALIDATION_ERROR = 'validation_error', '校验错误'


class UserProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    role = models.CharField(max_length=32, choices=Role.choices, default=Role.SALES)
    phone = models.CharField(max_length=32, blank=True, default='')
    department = models.CharField(max_length=100, blank=True, default='')

    class Meta:
        db_table = 'user_profile'

    def __str__(self):
        return f'{self.user.username} - {self.get_role_display()}'


class BookingApplication(models.Model):
    booking_no = models.CharField(max_length=64, unique=True, verbose_name='订舱号')
    customer_name = models.CharField(max_length=200, verbose_name='客户名称')
    shipper = models.CharField(max_length=200, blank=True, default='', verbose_name='发货人')
    consignee = models.CharField(max_length=200, blank=True, default='', verbose_name='收货人')
    notify_party = models.CharField(max_length=200, blank=True, default='', verbose_name='通知人')

    pol = models.CharField(max_length=100, blank=True, default='', verbose_name='装货港')
    pod = models.CharField(max_length=100, blank=True, default='', verbose_name='卸货港')
    final_dest = models.CharField(max_length=100, blank=True, default='', verbose_name='目的地')

    vessel = models.CharField(max_length=100, blank=True, default='', verbose_name='船名')
    voyage = models.CharField(max_length=64, blank=True, default='', verbose_name='航次')
    etd = models.DateField(null=True, blank=True, verbose_name='预计开航日')
    eta = models.DateField(null=True, blank=True, verbose_name='预计到达日')

    container_type = models.CharField(max_length=64, blank=True, default='', verbose_name='柜型')
    container_qty = models.IntegerField(default=0, verbose_name='柜量')
    cargo_desc = models.TextField(blank=True, default='', verbose_name='货物描述')
    weight = models.DecimalField(max_digits=12, decimal_places=2, default=0, verbose_name='重量')
    volume = models.DecimalField(max_digits=12, decimal_places=2, default=0, verbose_name='体积')

    status = models.CharField(max_length=32, choices=BookingStatus.choices, default=BookingStatus.PENDING_REVIEW, verbose_name='状态')
    version = models.IntegerField(default=1, verbose_name='版本号')

    sales_person = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='sales_bookings', verbose_name='业务员')
    handler = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='handled_bookings', verbose_name='当前处理人')
    last_handler = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='last_handled_bookings', verbose_name='上一处理人')

    last_opinion = models.TextField(blank=True, default='', verbose_name='上一处理人意见')
    audit_remark = models.TextField(blank=True, default='', verbose_name='审计备注')

    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='更新时间')
    synced_at = models.DateTimeField(null=True, blank=True, verbose_name='同步时间')

    class Meta:
        db_table = 'booking_application'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.booking_no} - {self.customer_name}'


class LoadingConfirmation(models.Model):
    booking = models.OneToOneField(BookingApplication, on_delete=models.CASCADE, related_name='loading_confirmation', verbose_name='订舱申请')

    loading_date = models.DateField(null=True, blank=True, verbose_name='装柜日期')
    loading_address = models.CharField(max_length=300, blank=True, default='', verbose_name='装柜地址')
    container_no = models.CharField(max_length=64, blank=True, default='', verbose_name='柜号')
    seal_no = models.CharField(max_length=64, blank=True, default='', verbose_name='封条号')
    driver_name = models.CharField(max_length=64, blank=True, default='', verbose_name='司机姓名')
    driver_phone = models.CharField(max_length=32, blank=True, default='', verbose_name='司机电话')
    truck_plate = models.CharField(max_length=32, blank=True, default='', verbose_name='车牌号')

    actual_qty = models.IntegerField(default=0, verbose_name='实际件数')
    actual_weight = models.DecimalField(max_digits=12, decimal_places=2, default=0, verbose_name='实际重量')
    actual_volume = models.DecimalField(max_digits=12, decimal_places=2, default=0, verbose_name='实际体积')

    packing_list_attached = models.BooleanField(default=False, verbose_name='装箱单已附')
    commercial_invoice_attached = models.BooleanField(default=False, verbose_name='商业发票已附')

    confirmed = models.BooleanField(default=False, verbose_name='已确认')
    confirmed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='确认人')
    confirmed_at = models.DateTimeField(null=True, blank=True, verbose_name='确认时间')

    opinion = models.TextField(blank=True, default='', verbose_name='确认意见')
    evidence = models.TextField(blank=True, default='', verbose_name='确认证据')
    remark = models.TextField(blank=True, default='', verbose_name='备注')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'loading_confirmation'

    def __str__(self):
        return f'装柜确认 - {self.booking.booking_no}'


class BookingRegistration(models.Model):
    booking = models.OneToOneField(BookingApplication, on_delete=models.CASCADE, related_name='registration', verbose_name='订舱申请')

    so_no = models.CharField(max_length=64, blank=True, default='', verbose_name='SO号')
    carrier = models.CharField(max_length=100, blank=True, default='', verbose_name='承运人')
    booking_fee = models.DecimalField(max_digits=12, decimal_places=2, default=0, verbose_name='订舱费')
    ocean_freight = models.DecimalField(max_digits=12, decimal_places=2, default=0, verbose_name='海运费')
    currency = models.CharField(max_length=8, default='USD', verbose_name='币种')

    registered = models.BooleanField(default=False, verbose_name='已登记')
    registered_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='登记人')
    registered_at = models.DateTimeField(null=True, blank=True, verbose_name='登记时间')

    opinion = models.TextField(blank=True, default='', verbose_name='办理意见')
    evidence = models.TextField(blank=True, default='', verbose_name='办理证据')
    remark = models.TextField(blank=True, default='', verbose_name='备注')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'booking_registration'

    def __str__(self):
        return f'订舱登记 - {self.booking.booking_no}'


class Attachment(models.Model):
    booking = models.ForeignKey(BookingApplication, on_delete=models.CASCADE, related_name='attachments', verbose_name='订舱申请')
    file_name = models.CharField(max_length=255, verbose_name='文件名')
    file_path = models.CharField(max_length=500, verbose_name='文件路径')
    file_size = models.BigIntegerField(default=0, verbose_name='文件大小')
    file_type = models.CharField(max_length=64, blank=True, default='', verbose_name='文件类型')

    uploaded_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='上传人')
    uploaded_at = models.DateTimeField(auto_now_add=True, verbose_name='上传时间')

    class Meta:
        db_table = 'attachment'
        ordering = ['-uploaded_at']

    def __str__(self):
        return self.file_name


class OperationRecord(models.Model):
    booking = models.ForeignKey(BookingApplication, on_delete=models.CASCADE, related_name='operation_records', verbose_name='订舱申请')

    action = models.CharField(max_length=64, verbose_name='操作类型')
    action_display = models.CharField(max_length=100, verbose_name='操作描述')

    operator = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='操作人')
    operator_role = models.CharField(max_length=32, choices=Role.choices, blank=True, default='', verbose_name='操作人角色')

    from_status = models.CharField(max_length=32, blank=True, default='', verbose_name='原状态')
    to_status = models.CharField(max_length=32, blank=True, default='', verbose_name='新状态')

    opinion = models.TextField(blank=True, default='', verbose_name='处理意见')
    remark = models.TextField(blank=True, default='', verbose_name='备注')
    evidence = models.TextField(blank=True, default='', verbose_name='证据')
    exception_reason = models.TextField(blank=True, default='', verbose_name='异常原因')

    created_at = models.DateTimeField(auto_now_add=True, verbose_name='操作时间')

    class Meta:
        db_table = 'operation_record'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.action_display} - {self.booking.booking_no}'


class BatchImport(models.Model):
    import_no = models.CharField(max_length=64, unique=True, verbose_name='导入批次号')
    file_name = models.CharField(max_length=255, verbose_name='文件名')
    total_count = models.IntegerField(default=0, verbose_name='总条数')
    success_count = models.IntegerField(default=0, verbose_name='成功条数')
    fail_count = models.IntegerField(default=0, verbose_name='失败条数')

    imported_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='导入人')
    imported_at = models.DateTimeField(auto_now_add=True, verbose_name='导入时间')

    class Meta:
        db_table = 'batch_import'
        ordering = ['-imported_at']

    def __str__(self):
        return self.import_no


class BatchImportItem(models.Model):
    batch = models.ForeignKey(BatchImport, on_delete=models.CASCADE, related_name='items', verbose_name='导入批次')
    booking_no = models.CharField(max_length=64, verbose_name='订舱号')
    row_index = models.IntegerField(verbose_name='行号')
    raw_data = models.JSONField(default=dict, blank=True, verbose_name='原始行数据')

    result_type = models.CharField(max_length=32, choices=ImportResultType.choices, verbose_name='结果类型')
    failure_reason = models.CharField(max_length=32, choices=FailureReason.choices, blank=True, default='', verbose_name='失败原因')
    failure_detail = models.TextField(blank=True, default='', verbose_name='失败详情')

    booking = models.ForeignKey(BookingApplication, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='关联订舱')
    retry_count = models.IntegerField(default=0, verbose_name='重试次数')
    last_retry_at = models.DateTimeField(null=True, blank=True, verbose_name='最后重试时间')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'batch_import_item'
        ordering = ['row_index']

    def __str__(self):
        return f'{self.booking_no} - {self.result_type}'


class BatchRetryRecord(models.Model):
    import_item = models.ForeignKey(BatchImportItem, on_delete=models.CASCADE, related_name='retry_records', verbose_name='导入项')
    retry_no = models.IntegerField(verbose_name='重试序号')

    result_type = models.CharField(max_length=32, choices=ImportResultType.choices, verbose_name='结果类型')
    failure_reason = models.CharField(max_length=32, choices=FailureReason.choices, blank=True, default='', verbose_name='失败原因')
    failure_detail = models.TextField(blank=True, default='', verbose_name='失败详情')

    retried_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='重试人')
    retried_at = models.DateTimeField(auto_now_add=True, verbose_name='重试时间')

    class Meta:
        db_table = 'batch_retry_record'
        ordering = ['-retry_no']

    def __str__(self):
        return f'重试 #{self.retry_no} - {self.import_item.booking_no}'
