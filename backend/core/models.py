from django.db import models
from django.contrib.auth.models import AbstractUser


class Role(models.TextChoices):
    REGISTRAR = 'registrar', '餐食服务登记员'
    AUDITOR = 'auditor', '餐食服务审核主管'
    VERIFIER = 'verifier', '养老护理院复核负责人'


class OrderStatus(models.TextChoices):
    DRAFT = 'draft', '草稿'
    PENDING_AUDIT = 'pending_audit', '待审核'
    PENDING_VERIFY = 'pending_verify', '待复核'
    RETURNED = 'returned', '已退回'
    ARCHIVED = 'archived', '已归档'


class CheckStatus(models.TextChoices):
    NOT_STARTED = 'not_started', '未开始'
    IN_PROGRESS = 'in_progress', '进行中'
    PASSED = 'passed', '通过'
    FAILED = 'failed', '不通过'


class User(AbstractUser):
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.REGISTRAR)
    real_name = models.CharField(max_length=50, blank=True)
    department = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=20, blank=True)

    class Meta:
        db_table = 'sys_user'

    def __str__(self):
        return f'{self.real_name or self.username} ({self.get_role_display()})'


class BatchImport(models.Model):
    batch_no = models.CharField(max_length=50, unique=True, verbose_name='批次号')
    source = models.CharField(max_length=100, verbose_name='来源')
    import_time = models.DateTimeField(auto_now_add=True, verbose_name='导入时间')
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name='操作人')
    total_count = models.IntegerField(default=0, verbose_name='总数量')
    success_count = models.IntegerField(default=0, verbose_name='成功数量')
    failed_count = models.IntegerField(default=0, verbose_name='失败数量')
    remark = models.TextField(blank=True, verbose_name='备注')

    class Meta:
        db_table = 'batch_import'
        ordering = ['-import_time']

    def __str__(self):
        return self.batch_no


class MealServiceOrder(models.Model):
    order_no = models.CharField(max_length=50, unique=True, verbose_name='服务单号')
    elder_name = models.CharField(max_length=50, verbose_name='老人姓名')
    elder_id_card = models.CharField(max_length=18, verbose_name='身份证号')
    room_no = models.CharField(max_length=20, verbose_name='房间号')
    nursing_level = models.CharField(max_length=50, verbose_name='护理等级')
    status = models.CharField(max_length=20, choices=OrderStatus.choices, default=OrderStatus.DRAFT, verbose_name='状态')
    version = models.IntegerField(default=1, verbose_name='版本号')
    batch = models.ForeignKey(BatchImport, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='所属批次')
    source = models.CharField(max_length=50, default='系统录入', verbose_name='来源')
    created_by = models.ForeignKey(User, related_name='created_orders', on_delete=models.SET_NULL, null=True, verbose_name='创建人')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')
    updated_by = models.ForeignKey(User, related_name='updated_orders', on_delete=models.SET_NULL, null=True, verbose_name='更新人')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='更新时间')
    current_auditor = models.ForeignKey(User, related_name='auditing_orders', on_delete=models.SET_NULL, null=True, blank=True, verbose_name='当前审核人')
    return_reason = models.TextField(blank=True, verbose_name='退回原因')
    exception_desc = models.TextField(blank=True, verbose_name='异常说明')

    class Meta:
        db_table = 'meal_service_order'
        ordering = ['-created_at']

    def __str__(self):
        return self.order_no


class MealArrangement(models.Model):
    order = models.OneToOneField(MealServiceOrder, on_delete=models.CASCADE, related_name='meal_arrangement', verbose_name='服务单')
    breakfast = models.CharField(max_length=200, verbose_name='早餐')
    lunch = models.CharField(max_length=200, verbose_name='午餐')
    dinner = models.CharField(max_length=200, verbose_name='晚餐')
    extra_meal = models.CharField(max_length=200, blank=True, verbose_name='加餐')
    dietary_requirements = models.TextField(blank=True, verbose_name='饮食要求')
    start_date = models.DateField(verbose_name='开始日期')
    end_date = models.DateField(verbose_name='结束日期')
    check_status = models.CharField(max_length=20, choices=CheckStatus.choices, default=CheckStatus.NOT_STARTED, verbose_name='校验状态')
    check_remark = models.TextField(blank=True, verbose_name='校验备注')
    checked_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='校验人')
    checked_at = models.DateTimeField(null=True, blank=True, verbose_name='校验时间')

    class Meta:
        db_table = 'meal_arrangement'

    def __str__(self):
        return f'{self.order.order_no} - 餐食安排'


class DietaryRestriction(models.Model):
    order = models.OneToOneField(MealServiceOrder, on_delete=models.CASCADE, related_name='dietary_restriction', verbose_name='服务单')
    has_allergy = models.BooleanField(default=False, verbose_name='是否过敏')
    allergy_items = models.TextField(blank=True, verbose_name='过敏源')
    has_diet_taboo = models.BooleanField(default=False, verbose_name='是否有饮食禁忌')
    taboo_items = models.TextField(blank=True, verbose_name='禁忌事项')
    chronic_disease = models.TextField(blank=True, verbose_name='慢性病')
    check_status = models.CharField(max_length=20, choices=CheckStatus.choices, default=CheckStatus.NOT_STARTED, verbose_name='校验状态')
    check_result = models.TextField(blank=True, verbose_name='校验结果')
    check_remark = models.TextField(blank=True, verbose_name='校验备注')
    checked_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='校验人')
    checked_at = models.DateTimeField(null=True, blank=True, verbose_name='校验时间')

    class Meta:
        db_table = 'dietary_restriction'

    def __str__(self):
        return f'{self.order.order_no} - 禁忌校验'


class SatisfactionFollowup(models.Model):
    order = models.OneToOneField(MealServiceOrder, on_delete=models.CASCADE, related_name='satisfaction_followup', verbose_name='服务单')
    followup_date = models.DateField(null=True, blank=True, verbose_name='回访日期')
    satisfaction_level = models.CharField(max_length=20, blank=True, verbose_name='满意度')
    followup_content = models.TextField(blank=True, verbose_name='回访内容')
    problems = models.TextField(blank=True, verbose_name='存在问题')
    improvement_measures = models.TextField(blank=True, verbose_name='改进措施')
    followup_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='回访人')
    followup_at = models.DateTimeField(null=True, blank=True, verbose_name='回访时间')
    check_status = models.CharField(max_length=20, choices=CheckStatus.choices, default=CheckStatus.NOT_STARTED, verbose_name='校验状态')

    class Meta:
        db_table = 'satisfaction_followup'

    def __str__(self):
        return f'{self.order.order_no} - 满意回访'


class Evidence(models.Model):
    EVIDENCE_TYPES = [
        ('meal_arrangement', '餐食安排证据'),
        ('dietary_check', '禁忌校验证据'),
        ('satisfaction', '满意回访证据'),
        ('other', '其他证据'),
    ]

    order = models.ForeignKey(MealServiceOrder, on_delete=models.CASCADE, related_name='evidences', verbose_name='服务单')
    evidence_type = models.CharField(max_length=30, choices=EVIDENCE_TYPES, verbose_name='证据类型')
    title = models.CharField(max_length=200, verbose_name='证据标题')
    file_name = models.CharField(max_length=255, verbose_name='文件名')
    file_path = models.CharField(max_length=500, verbose_name='文件路径')
    file_size = models.IntegerField(default=0, verbose_name='文件大小')
    uploaded_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name='上传人')
    uploaded_at = models.DateTimeField(auto_now_add=True, verbose_name='上传时间')
    remark = models.TextField(blank=True, verbose_name='备注')

    class Meta:
        db_table = 'evidence'
        ordering = ['-uploaded_at']

    def __str__(self):
        return self.title


class OperationLog(models.Model):
    OPERATION_TYPES = [
        ('create', '创建'),
        ('update', '更新'),
        ('submit', '提交'),
        ('audit_pass', '审核通过'),
        ('audit_reject', '审核退回'),
        ('verify_pass', '复核通过'),
        ('verify_reject', '复核退回'),
        ('correct', '补正'),
        ('archive', '归档'),
        ('import', '导入'),
        ('other', '其他'),
    ]

    order = models.ForeignKey(MealServiceOrder, on_delete=models.CASCADE, related_name='operation_logs', verbose_name='服务单')
    operation_type = models.CharField(max_length=30, choices=OPERATION_TYPES, verbose_name='操作类型')
    operation_desc = models.TextField(verbose_name='操作描述')
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name='操作人')
    operated_at = models.DateTimeField(auto_now_add=True, verbose_name='操作时间')
    from_status = models.CharField(max_length=20, blank=True, verbose_name='原状态')
    to_status = models.CharField(max_length=20, blank=True, verbose_name='目标状态')
    remark = models.TextField(blank=True, verbose_name='备注')

    class Meta:
        db_table = 'operation_log'
        ordering = ['-operated_at']

    def __str__(self):
        return f'{self.order.order_no} - {self.get_operation_type_display()}'


class OfflineLedger(models.Model):
    order = models.ForeignKey(MealServiceOrder, on_delete=models.CASCADE, related_name='offline_ledgers', verbose_name='服务单')
    batch = models.ForeignKey(BatchImport, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='批次')
    original_content = models.TextField(verbose_name='原始内容')
    source = models.CharField(max_length=100, verbose_name='来源')
    difference = models.TextField(blank=True, verbose_name='差异说明')
    is_duplicate = models.BooleanField(default=False, verbose_name='是否重复')
    duplicate_order_no = models.CharField(max_length=50, blank=True, verbose_name='重复单号')
    processed = models.BooleanField(default=False, verbose_name='是否已处理')
    processed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='处理人')
    processed_at = models.DateTimeField(null=True, blank=True, verbose_name='处理时间')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='创建时间')

    class Meta:
        db_table = 'offline_ledger'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.order.order_no} - 线下台账'
