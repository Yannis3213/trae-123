from django.db import models
from django.contrib.auth.models import AbstractUser


class User(AbstractUser):
    ROLE_CHOICES = [
        ('pond_admin', '塘口管理员'),
        ('water_engineer', '水质工程师'),
        ('base_manager', '基地负责人'),
    ]
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='pond_admin')
    phone = models.CharField(max_length=20, blank=True, null=True)

    class Meta:
        db_table = 'sys_user'


class FishingTask(models.Model):
    STATUS_CHOICES = [
        ('pending_verify', '待核验'),
        ('verify_failed', '核验失败'),
        ('verify_completed', '核验完成'),
    ]
    STAGE_CHOICES = [
        ('booking', '捕捞预约'),
        ('sorting', '分拣入库'),
        ('sales', '销售交接'),
    ]
    SOURCE_CHOICES = [
        ('online', '线上录入'),
        ('import', '批量导入'),
    ]

    task_no = models.CharField(max_length=50, unique=True, verbose_name='任务单号')
    pond_no = models.CharField(max_length=50, verbose_name='塘口号')
    fish_species = models.CharField(max_length=100, verbose_name='鱼种')
    plan_weight = models.DecimalField(max_digits=12, decimal_places=2, verbose_name='计划捕捞量(kg)')
    actual_weight = models.DecimalField(max_digits=12, decimal_places=2, blank=True, null=True, verbose_name='实际捕捞量(kg)')
    plan_date = models.DateField(verbose_name='计划捕捞日期')
    actual_date = models.DateField(blank=True, null=True, verbose_name='实际捕捞日期')
    operator = models.CharField(max_length=50, blank=True, null=True, verbose_name='操作人')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending_verify', verbose_name='状态')
    stage = models.CharField(max_length=20, choices=STAGE_CHOICES, default='booking', verbose_name='当前阶段')
    source = models.CharField(max_length=20, choices=SOURCE_CHOICES, default='online', verbose_name='数据来源')

    sorting_weight = models.DecimalField(max_digits=12, decimal_places=2, blank=True, null=True, verbose_name='分拣入库量(kg)')
    sorting_date = models.DateField(blank=True, null=True, verbose_name='分拣日期')
    sorting_operator = models.CharField(max_length=50, blank=True, null=True, verbose_name='分拣操作人')

    sales_weight = models.DecimalField(max_digits=12, decimal_places=2, blank=True, null=True, verbose_name='销售交接量(kg)')
    sales_date = models.DateField(blank=True, null=True, verbose_name='销售日期')
    sales_operator = models.CharField(max_length=50, blank=True, null=True, verbose_name='销售交接人')
    buyer_name = models.CharField(max_length=100, blank=True, null=True, verbose_name='收购方')

    import_snapshot = models.JSONField(blank=True, null=True, verbose_name='导入时快照数据')

    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, related_name='created_tasks', blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'fishing_task'
        ordering = ['-created_at']

    def get_diff_fields(self):
        if not self.import_snapshot:
            return []
        diffs = []
        field_map = {
            'pond_no': '塘口号',
            'fish_species': '鱼种',
            'plan_weight': '计划捕捞量',
            'actual_weight': '实际捕捞量',
            'plan_date': '计划捕捞日期',
            'actual_date': '实际捕捞日期',
            'sorting_weight': '分拣入库量',
            'sorting_date': '分拣日期',
            'sales_weight': '销售交接量',
            'sales_date': '销售日期',
            'buyer_name': '收购方',
        }
        for field, label in field_map.items():
            imported_val = self.import_snapshot.get(field)
            online_val = getattr(self, field)
            if str(imported_val) != str(online_val):
                diffs.append({
                    'field': field,
                    'label': label,
                    'imported_value': imported_val,
                    'online_value': online_val,
                })
        return diffs


class Attachment(models.Model):
    task = models.ForeignKey(FishingTask, on_delete=models.CASCADE, related_name='attachments')
    file_name = models.CharField(max_length=255, verbose_name='文件名')
    file_path = models.CharField(max_length=500, verbose_name='文件路径')
    file_type = models.CharField(max_length=20, verbose_name='文件类型')
    stage = models.CharField(max_length=20, choices=FishingTask.STAGE_CHOICES, verbose_name='所属阶段')
    uploaded_by = models.ForeignKey(User, on_delete=models.SET_NULL, blank=True, null=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'attachment'


class ProcessingRecord(models.Model):
    ACTION_CHOICES = [
        ('submit', '提交'),
        ('verify_pass', '核验通过'),
        ('verify_fail', '核验失败'),
        ('return', '退回'),
        ('correct', '补正'),
        ('resubmit', '重新提交'),
        ('confirm', '确认完成'),
        ('stage_booking_to_sorting', '推进至分拣入库'),
        ('stage_sorting_to_sales', '推进至销售交接'),
        ('stage_change', '阶段推进'),
    ]
    task = models.ForeignKey(FishingTask, on_delete=models.CASCADE, related_name='processing_records')
    action = models.CharField(max_length=40, choices=ACTION_CHOICES, verbose_name='操作动作')
    from_status = models.CharField(max_length=20, choices=FishingTask.STATUS_CHOICES, blank=True, null=True)
    to_status = models.CharField(max_length=20, choices=FishingTask.STATUS_CHOICES, blank=True, null=True)
    from_stage = models.CharField(max_length=20, choices=FishingTask.STAGE_CHOICES, blank=True, null=True)
    to_stage = models.CharField(max_length=20, choices=FishingTask.STAGE_CHOICES, blank=True, null=True)
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, related_name='operations', blank=True, null=True)
    operator_role = models.CharField(max_length=20, choices=User.ROLE_CHOICES, blank=True, null=True)
    remark = models.TextField(blank=True, null=True, verbose_name='处理意见')
    previous_handler_result = models.TextField(blank=True, null=True, verbose_name='上一处理人结果')
    processed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'processing_record'
        ordering = ['-processed_at']


class AuditNote(models.Model):
    task = models.ForeignKey(FishingTask, on_delete=models.CASCADE, related_name='audit_notes')
    content = models.TextField(verbose_name='审计备注内容')
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'audit_note'
        ordering = ['-created_at']


class ExceptionReason(models.Model):
    task = models.ForeignKey(FishingTask, on_delete=models.CASCADE, related_name='exception_reasons')
    reason_type = models.CharField(max_length=50, verbose_name='异常类型')
    description = models.TextField(verbose_name='异常描述')
    correct_reason = models.TextField(blank=True, null=True, verbose_name='补正原因')
    return_opinion = models.TextField(blank=True, null=True, verbose_name='退回意见')
    previous_handler_result = models.TextField(blank=True, null=True, verbose_name='上一处理人结果')
    operator = models.ForeignKey(User, on_delete=models.SET_NULL, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'exception_reason'
        ordering = ['-created_at']


class Notification(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    task = models.ForeignKey(FishingTask, on_delete=models.CASCADE, blank=True, null=True)
    title = models.CharField(max_length=200, verbose_name='通知标题')
    content = models.TextField(verbose_name='通知内容')
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'notification'
        ordering = ['-created_at']
