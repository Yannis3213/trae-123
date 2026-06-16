from django.db import models
from django.utils import timezone


class Role(models.TextChoices):
    WAREHOUSE_KEEPER = 'warehouse_keeper', '库管员'
    WAREHOUSE_SUPERVISOR = 'warehouse_supervisor', '仓储主管'
    OPERATION_MANAGER = 'operation_manager', '运营经理'


class OrderStatus(models.TextChoices):
    PENDING_SUBMIT = 'pending_submit', '待提交'
    RETURNED = 'returned', '已退回'
    RESUBMITTED = 'resubmitted', '重新提交'


class ProcessStage(models.TextChoices):
    PICKING = 'picking', '拣货任务'
    REVIEW_PACKING = 'review_packing', '复核打包'
    OUTBOUND_HANDOVER = 'outbound_handover', '出库交接'


class WarningLevel(models.TextChoices):
    NORMAL = 'normal', '正常'
    WARNING = 'warning', '预警'
    URGENT = 'urgent', '紧急'
    OVERDUE = 'overdue', '逾期'


class User(models.Model):
    username = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=50)
    role = models.CharField(max_length=30, choices=Role.choices)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'sys_user'

    def __str__(self):
        return f'{self.name} ({self.get_role_display()})'


class OutboundOrder(models.Model):
    order_no = models.CharField(max_length=50, unique=True)
    customer_name = models.CharField(max_length=100)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_quantity = models.IntegerField(default=0)

    status = models.CharField(max_length=30, choices=OrderStatus.choices, default=OrderStatus.PENDING_SUBMIT)
    current_stage = models.CharField(max_length=30, choices=ProcessStage.choices, default=ProcessStage.PICKING)

    responsible_person = models.CharField(max_length=50)
    deadline = models.DateTimeField()
    warning_level = models.CharField(max_length=20, choices=WarningLevel.choices, default=WarningLevel.NORMAL)

    is_picking_done = models.BooleanField(default=False)
    is_review_done = models.BooleanField(default=False)
    is_handover_done = models.BooleanField(default=False)

    exception_reason = models.TextField(blank=True, default='')
    return_reason = models.TextField(blank=True, default='')
    return_operator = models.CharField(max_length=50, blank=True, default='')

    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'outbound_order'
        ordering = ['-created_at']

    def __str__(self):
        return self.order_no

    def update_warning_level(self):
        now = timezone.now()
        diff = (self.deadline - now).total_seconds()
        if diff < 0:
            self.warning_level = WarningLevel.OVERDUE
        elif diff < 24 * 3600:
            self.warning_level = WarningLevel.URGENT
        elif diff < 72 * 3600:
            self.warning_level = WarningLevel.WARNING
        else:
            self.warning_level = WarningLevel.NORMAL


class OrderItem(models.Model):
    order = models.ForeignKey(OutboundOrder, on_delete=models.CASCADE, related_name='items')
    sku = models.CharField(max_length=50)
    product_name = models.CharField(max_length=100)
    quantity = models.IntegerField()
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    picked_quantity = models.IntegerField(default=0)
    reviewed_quantity = models.IntegerField(default=0)

    class Meta:
        db_table = 'order_item'

    def __str__(self):
        return f'{self.product_name} ({self.sku})'


class Evidence(models.Model):
    order = models.ForeignKey(OutboundOrder, on_delete=models.CASCADE, related_name='evidences')
    stage = models.CharField(max_length=30, choices=ProcessStage.choices)
    evidence_type = models.CharField(max_length=50)
    evidence_value = models.TextField()
    operator = models.CharField(max_length=50)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'evidence'
        ordering = ['-created_at']


class StatusLog(models.Model):
    order = models.ForeignKey(OutboundOrder, on_delete=models.CASCADE, related_name='status_logs')
    from_status = models.CharField(max_length=30, choices=OrderStatus.choices, blank=True, default='')
    to_status = models.CharField(max_length=30, choices=OrderStatus.choices)
    from_stage = models.CharField(max_length=30, choices=ProcessStage.choices, blank=True, default='')
    to_stage = models.CharField(max_length=30, choices=ProcessStage.choices, blank=True, default='')
    operator = models.CharField(max_length=50)
    operator_role = models.CharField(max_length=30, choices=Role.choices)
    remark = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'status_log'
        ordering = ['-created_at']


class OperationLog(models.Model):
    order = models.ForeignKey(OutboundOrder, on_delete=models.CASCADE, related_name='operation_logs')
    stage = models.CharField(max_length=30, choices=ProcessStage.choices)
    action = models.CharField(max_length=50)
    operator = models.CharField(max_length=50)
    operator_role = models.CharField(max_length=30, choices=Role.choices)
    detail = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'operation_log'
        ordering = ['-created_at']
