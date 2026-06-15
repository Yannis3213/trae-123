from django.db import models
from django.contrib.auth.models import User


class FeedingRecord(models.Model):
    STATUS_DRAFT = "draft"
    STATUS_PENDING_REVIEW = "pending_review"
    STATUS_ARCHIVED = "archived"
    STATUS_CHOICES = [
        (STATUS_DRAFT, "草稿"),
        (STATUS_PENDING_REVIEW, "待复核"),
        (STATUS_ARCHIVED, "已归档"),
    ]

    CATEGORY_SMOOTH = "smooth"
    CATEGORY_SHORTAGE = "shortage"
    CATEGORY_OVERTIME = "overtime"
    CATEGORY_RETURNED = "returned"
    CATEGORY_CONFLICT = "conflict"
    CATEGORY_CHOICES = [
        (CATEGORY_SMOOTH, "顺利"),
        (CATEGORY_SHORTAGE, "缺料"),
        (CATEGORY_OVERTIME, "超时"),
        (CATEGORY_RETURNED, "退回补正"),
        (CATEGORY_CONFLICT, "状态冲突"),
    ]

    ROLE_POND_MANAGER = "pond_manager"
    ROLE_WATER_ENGINEER = "water_engineer"
    ROLE_BASE_DIRECTOR = "base_director"
    ROLE_CHOICES = [
        (ROLE_POND_MANAGER, "塘口管理员"),
        (ROLE_WATER_ENGINEER, "水质工程师"),
        (ROLE_BASE_DIRECTOR, "基地负责人"),
    ]

    pond_name = models.CharField("塘口名称", max_length=100)
    feeding_date = models.DateField("投喂日期")
    feed_type = models.CharField("饲料类型", max_length=100)
    feed_quantity = models.DecimalField("投喂量(kg)", max_digits=10, decimal_places=2)
    status = models.CharField("状态", max_length=20, choices=STATUS_CHOICES, default=STATUS_DRAFT)
    category = models.CharField("处理类别", max_length=20, choices=CATEGORY_CHOICES, default=CATEGORY_SMOOTH)
    current_handler_role = models.CharField("当前处理人角色", max_length=20, choices=ROLE_CHOICES, default=ROLE_POND_MANAGER)
    current_handler = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="handling_records", verbose_name="当前处理人")
    is_urgent = models.BooleanField("临期", default=False)
    is_overdue = models.BooleanField("逾期", default=False)
    version = models.IntegerField("版本号", default=1)
    feeding_plan_summary = models.TextField("投喂计划摘要", blank=True, default="")
    execution_summary = models.TextField("执行登记摘要", blank=True, default="")
    material_summary = models.TextField("用料核算摘要", blank=True, default="")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="created_records", verbose_name="创建人")
    created_at = models.DateTimeField("创建时间", auto_now_add=True)
    updated_at = models.DateTimeField("更新时间", auto_now=True)

    class Meta:
        verbose_name = "投喂记录"
        verbose_name_plural = "投喂记录"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.pond_name} - {self.feeding_date} - {self.get_status_display()}"


class FeedingAttachment(models.Model):
    record = models.ForeignKey(FeedingRecord, on_delete=models.CASCADE, related_name="attachments", verbose_name="投喂记录")
    file_name = models.CharField("文件名", max_length=255)
    file_type = models.CharField("文件类型", max_length=50)
    file_content = models.TextField("文件内容(Base64)", blank=True, default="")
    uploaded_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name="上传人")
    uploaded_at = models.DateTimeField("上传时间", auto_now_add=True)

    class Meta:
        verbose_name = "投喂记录附件"
        verbose_name_plural = "投喂记录附件"

    def __str__(self):
        return f"{self.record.pond_name} - {self.file_name}"


class StateTransition(models.Model):
    record = models.ForeignKey(FeedingRecord, on_delete=models.CASCADE, related_name="transitions", verbose_name="投喂记录")
    from_status = models.CharField("源状态", max_length=20)
    to_status = models.CharField("目标状态", max_length=20)
    handler_role = models.CharField("操作人角色", max_length=20, choices=FeedingRecord.ROLE_CHOICES)
    handler = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name="操作人")
    note = models.TextField("备注", blank=True, default="")
    created_at = models.DateTimeField("操作时间", auto_now_add=True)

    class Meta:
        verbose_name = "状态流转记录"
        verbose_name_plural = "状态流转记录"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.record.pond_name}: {self.from_status} → {self.to_status}"


class AuditNote(models.Model):
    record = models.ForeignKey(FeedingRecord, on_delete=models.CASCADE, related_name="audit_notes", verbose_name="投喂记录")
    role = models.CharField("角色", max_length=20, choices=FeedingRecord.ROLE_CHOICES)
    author = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, verbose_name="作者")
    content = models.TextField("备注内容")
    created_at = models.DateTimeField("创建时间", auto_now_add=True)

    class Meta:
        verbose_name = "审计备注"
        verbose_name_plural = "审计备注"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.record.pond_name} - {self.role} - {self.content[:30]}"
