from datetime import datetime, date
from typing import List, Optional, Tuple
from django.db import transaction
from django.utils import timezone
from django.db import models as db_models
from ..models import (
    MealServiceOrder, OrderStatus, Role, CheckStatus,
    MealArrangement, DietaryRestriction, SatisfactionFollowup,
    OperationLog, Evidence, BatchImport, OfflineLedger, User
)
from ..schemas import (
    MealServiceOrderListSchema, MealServiceOrderDetailSchema,
    MealArrangementSchema, DietaryRestrictionSchema,
    SatisfactionFollowupSchema, EvidenceSchema,
    OperationLogSchema, OfflineLedgerSchema,
    MealServiceOrderCreateSchema, MealServiceOrderUpdateSchema,
    StatisticsSchema, PaginatedResponse, BatchImportResponse, BatchImportResultSchema,
    BatchOperationItemSchema,
)


class ValidationError(Exception):
    def __init__(self, message, error_type='validation'):
        self.message = message
        self.error_type = error_type
        super().__init__(message)


class MealServiceOrderService:

    @staticmethod
    def _get_status_display(status: str) -> str:
        return dict(OrderStatus.choices).get(status, status)

    @staticmethod
    def _get_check_status_display(status: str) -> str:
        return dict(CheckStatus.choices).get(status, status)

    @staticmethod
    def _get_evidence_type_display(ev_type: str) -> str:
        types = {
            'meal_arrangement': '餐食安排证据',
            'dietary_check': '禁忌校验证据',
            'satisfaction': '满意回访证据',
            'other': '其他证据',
        }
        return types.get(ev_type, ev_type)

    @staticmethod
    def _get_operation_type_display(op_type: str) -> str:
        types = {
            'create': '创建',
            'update': '更新',
            'submit': '提交',
            'audit_pass': '审核通过',
            'audit_reject': '审核退回',
            'verify_pass': '复核通过',
            'verify_reject': '复核退回',
            'correct': '补正',
            'archive': '归档',
            'import': '导入',
            'evidence_upload': '证据上传',
            'evidence_delete': '证据删除',
            'other': '其他',
        }
        return types.get(op_type, op_type)

    @classmethod
    def _to_list_schema(cls, order: MealServiceOrder) -> MealServiceOrderListSchema:
        return MealServiceOrderListSchema(
            id=order.id,
            order_no=order.order_no,
            elder_name=order.elder_name,
            elder_id_card=order.elder_id_card,
            room_no=order.room_no,
            nursing_level=order.nursing_level,
            status=order.status,
            status_display=cls._get_status_display(order.status),
            version=order.version,
            source=order.source,
            batch_no=order.batch.batch_no if order.batch else None,
            created_by=order.created_by.real_name if order.created_by else '',
            created_at=order.created_at,
            updated_at=order.updated_at,
        )

    @classmethod
    def _check_permissions(cls, order: MealServiceOrder, user: User) -> dict:
        can_submit = False
        can_audit_pass = False
        can_audit_reject = False
        can_verify_pass = False
        can_verify_reject = False
        can_correct = False
        can_edit = False
        can_archive = False
        can_upload_evidence = False
        can_delete_evidence = False
        can_audit_form = False
        can_verify_form = False
        can_correct_form = False

        if order.status == OrderStatus.DRAFT:
            if user.role == Role.REGISTRAR:
                can_submit = True
                can_edit = True
                can_upload_evidence = True
                can_delete_evidence = True
                can_correct_form = True
        elif order.status == OrderStatus.PENDING_AUDIT:
            if user.role == Role.AUDITOR:
                can_audit_pass = True
                can_audit_reject = True
                can_audit_form = True
            if user.role == Role.REGISTRAR:
                can_upload_evidence = True
        elif order.status == OrderStatus.PENDING_VERIFY:
            if user.role == Role.VERIFIER:
                can_verify_pass = True
                can_verify_reject = True
                can_archive = True
                can_verify_form = True
            if user.role == Role.AUDITOR:
                can_upload_evidence = True
        elif order.status == OrderStatus.RETURNED:
            if user.role == Role.REGISTRAR:
                can_correct = True
                can_edit = True
                can_upload_evidence = True
                can_delete_evidence = True
                can_correct_form = True
        elif order.status == OrderStatus.ARCHIVED:
            if user.role == Role.VERIFIER:
                can_upload_evidence = True

        return {
            'can_submit': can_submit,
            'can_audit_pass': can_audit_pass,
            'can_audit_reject': can_audit_reject,
            'can_verify_pass': can_verify_pass,
            'can_verify_reject': can_verify_reject,
            'can_correct': can_correct,
            'can_edit': can_edit,
            'can_archive': can_archive,
            'can_upload_evidence': can_upload_evidence,
            'can_delete_evidence': can_delete_evidence,
            'can_audit_form': can_audit_form,
            'can_verify_form': can_verify_form,
            'can_correct_form': can_correct_form,
        }

    @classmethod
    def _to_detail_schema(cls, order: MealServiceOrder, user: User) -> MealServiceOrderDetailSchema:
        meal_arrangement = None
        if hasattr(order, 'meal_arrangement') and order.meal_arrangement:
            ma = order.meal_arrangement
            meal_arrangement = MealArrangementSchema(
                id=ma.id,
                breakfast=ma.breakfast,
                lunch=ma.lunch,
                dinner=ma.dinner,
                extra_meal=ma.extra_meal,
                dietary_requirements=ma.dietary_requirements,
                start_date=ma.start_date,
                end_date=ma.end_date,
                check_status=ma.check_status,
                check_status_display=cls._get_check_status_display(ma.check_status),
                check_remark=ma.check_remark,
                checked_by=ma.checked_by.real_name if ma.checked_by else '',
                checked_at=ma.checked_at,
            )

        dietary_restriction = None
        if hasattr(order, 'dietary_restriction') and order.dietary_restriction:
            dr = order.dietary_restriction
            dietary_restriction = DietaryRestrictionSchema(
                id=dr.id,
                has_allergy=dr.has_allergy,
                allergy_items=dr.allergy_items,
                has_diet_taboo=dr.has_diet_taboo,
                taboo_items=dr.taboo_items,
                chronic_disease=dr.chronic_disease,
                check_status=dr.check_status,
                check_status_display=cls._get_check_status_display(dr.check_status),
                check_result=dr.check_result,
                check_remark=dr.check_remark,
                checked_by=dr.checked_by.real_name if dr.checked_by else '',
                checked_at=dr.checked_at,
            )

        satisfaction_followup = None
        if hasattr(order, 'satisfaction_followup') and order.satisfaction_followup:
            sf = order.satisfaction_followup
            satisfaction_followup = SatisfactionFollowupSchema(
                id=sf.id,
                followup_date=sf.followup_date,
                satisfaction_level=sf.satisfaction_level,
                followup_content=sf.followup_content,
                problems=sf.problems,
                improvement_measures=sf.improvement_measures,
                followup_by=sf.followup_by.real_name if sf.followup_by else '',
                followup_at=sf.followup_at,
                check_status=sf.check_status,
                check_status_display=cls._get_check_status_display(sf.check_status),
            )

        evidences = [
            EvidenceSchema(
                id=e.id,
                evidence_type=e.evidence_type,
                evidence_type_display=cls._get_evidence_type_display(e.evidence_type),
                title=e.title,
                file_name=e.file_name,
                file_size=e.file_size,
                uploaded_by=e.uploaded_by.real_name if e.uploaded_by else '',
                uploaded_at=e.uploaded_at,
                remark=e.remark,
            )
            for e in order.evidences.all()
        ]

        operation_logs = [
            OperationLogSchema(
                id=log.id,
                operation_type=log.operation_type,
                operation_type_display=cls._get_operation_type_display(log.operation_type),
                operation_desc=log.operation_desc,
                operator=log.operator.real_name if log.operator else '',
                operated_at=log.operated_at,
                from_status=log.from_status,
                to_status=log.to_status,
                remark=log.remark,
            )
            for log in order.operation_logs.all()
        ]

        offline_ledgers = [
            OfflineLedgerSchema(
                id=ol.id,
                original_content=ol.original_content,
                source=ol.source,
                difference=ol.difference,
                is_duplicate=ol.is_duplicate,
                duplicate_order_no=ol.duplicate_order_no,
                processed=ol.processed,
                created_at=ol.created_at,
            )
            for ol in order.offline_ledgers.all()
        ]

        permissions = cls._check_permissions(order, user)

        return MealServiceOrderDetailSchema(
            id=order.id,
            order_no=order.order_no,
            elder_name=order.elder_name,
            elder_id_card=order.elder_id_card,
            room_no=order.room_no,
            nursing_level=order.nursing_level,
            status=order.status,
            status_display=cls._get_status_display(order.status),
            version=order.version,
            source=order.source,
            batch_no=order.batch.batch_no if order.batch else None,
            created_by=order.created_by.real_name if order.created_by else '',
            created_at=order.created_at,
            updated_by=order.updated_by.real_name if order.updated_by else '',
            updated_at=order.updated_at,
            return_reason=order.return_reason,
            exception_desc=order.exception_desc,
            meal_arrangement=meal_arrangement,
            dietary_restriction=dietary_restriction,
            satisfaction_followup=satisfaction_followup,
            evidences=evidences,
            operation_logs=operation_logs,
            offline_ledgers=offline_ledgers,
            **permissions,
        )

    @classmethod
    def _add_operation_log(cls, order: MealServiceOrder, op_type: str, desc: str,
                           operator: User, from_status: str = '', to_status: str = '',
                           remark: str = ''):
        OperationLog.objects.create(
            order=order,
            operation_type=op_type,
            operation_desc=desc,
            operator=operator,
            from_status=from_status,
            to_status=to_status,
            remark=remark,
        )

    @classmethod
    def _generate_order_no(cls) -> str:
        today = date.today().strftime('%Y%m%d')
        prefix = f'MSO{today}'
        count = MealServiceOrder.objects.filter(order_no__startswith=prefix).count()
        return f'{prefix}{count + 1:04d}'

    @classmethod
    def _check_meal_dietary_match(cls, order: MealServiceOrder) -> Tuple[bool, str]:
        if not hasattr(order, 'meal_arrangement') or not hasattr(order, 'dietary_restriction'):
            return True, ''

        ma = order.meal_arrangement
        dr = order.dietary_restriction

        if not dr.has_allergy and not dr.has_diet_taboo:
            return True, ''

        all_meals = f"{ma.breakfast} {ma.lunch} {ma.dinner} {ma.extra_meal}"

        if dr.has_allergy and dr.allergy_items:
            allergens = [a.strip() for a in dr.allergy_items.replace('，', ',').split(',') if a.strip()]
            for allergen in allergens:
                if allergen and allergen in all_meals:
                    return False, f'餐食中包含过敏源：{allergen}'

        if dr.has_diet_taboo and dr.taboo_items:
            taboos = [t.strip() for t in dr.taboo_items.replace('，', ',').split(',') if t.strip()]
            for taboo in taboos:
                if taboo and taboo in all_meals:
                    return False, f'餐食中包含禁忌食物：{taboo}'

        return True, ''

    @classmethod
    def _check_required_evidences(cls, order: MealServiceOrder, stage: str) -> Tuple[bool, str]:
        evidences = order.evidences.all()
        evidence_types = [e.evidence_type for e in evidences]

        if stage == 'submit':
            return True, ''

        elif stage == 'audit':
            if 'dietary_check' not in evidence_types:
                return False, '缺少禁忌校验证据'
            return True, ''

        elif stage == 'verify':
            if 'dietary_check' not in evidence_types:
                return False, '缺少禁忌校验证据'
            if 'satisfaction' not in evidence_types:
                return False, '缺少满意回访证据'
            return True, ''

        return True, ''

    @classmethod
    def _validate_for_submit(cls, order: MealServiceOrder, user: User, version: int = None) -> Tuple[bool, str]:
        if order.status != OrderStatus.DRAFT:
            return False, '状态冲突：只有草稿状态的服务单可以提交'

        if user.role != Role.REGISTRAR:
            return False, '越权：只有餐食服务登记员可以提交服务单'

        if version is not None and version != order.version:
            return False, f'旧版本冲突：当前版本为v{order.version}，您提交的是v{version}'

        if not hasattr(order, 'meal_arrangement'):
            return False, '餐食安排信息缺失'

        ma = order.meal_arrangement
        if not ma.breakfast or not ma.lunch or not ma.dinner:
            return False, '三餐信息不完整'

        if ma.start_date > ma.end_date:
            return False, '开始日期不能晚于结束日期'

        if not hasattr(order, 'dietary_restriction'):
            return False, '禁忌校验信息缺失'

        valid, msg = cls._check_meal_dietary_match(order)
        if not valid:
            return False, f'餐食禁忌不匹配：{msg}'

        return True, ''

    @classmethod
    def _validate_for_audit(cls, order: MealServiceOrder, user: User, version: int = None) -> Tuple[bool, str]:
        if order.status != OrderStatus.PENDING_AUDIT:
            return False, '状态冲突：只有待审核状态的服务单可以审核'

        if user.role != Role.AUDITOR:
            return False, '越权：只有餐食服务审核主管可以审核服务单'

        if version is not None and version != order.version:
            return False, f'旧版本冲突：当前版本为v{order.version}，您提交的是v{version}'

        valid, msg = cls._check_required_evidences(order, 'audit')
        if not valid:
            return False, f'缺证据：{msg}'

        valid, msg = cls._check_meal_dietary_match(order)
        if not valid:
            return False, f'餐食禁忌不匹配：{msg}'

        return True, ''

    @classmethod
    def _validate_for_verify(cls, order: MealServiceOrder, user: User, version: int = None) -> Tuple[bool, str]:
        if order.status != OrderStatus.PENDING_VERIFY:
            return False, '状态冲突：只有待复核状态的服务单可以复核'

        if user.role != Role.VERIFIER:
            return False, '越权：只有养老护理院复核负责人可以复核服务单'

        if version is not None and version != order.version:
            return False, f'旧版本冲突：当前版本为v{order.version}，您提交的是v{version}'

        valid, msg = cls._check_required_evidences(order, 'verify')
        if not valid:
            return False, f'缺证据：{msg}'

        return True, ''

    @classmethod
    def get_list(cls, user: User, page: int = 1, page_size: int = 10,
                 status: str = '', keyword: str = '') -> PaginatedResponse:
        queryset = MealServiceOrder.objects.all()

        if status:
            queryset = queryset.filter(status=status)

        if keyword:
            queryset = queryset.filter(
                db_models.Q(order_no__icontains=keyword) |
                db_models.Q(elder_name__icontains=keyword) |
                db_models.Q(elder_id_card__icontains=keyword)
            )

        total = queryset.count()
        start = (page - 1) * page_size
        end = start + page_size
        items = queryset[start:end]

        return PaginatedResponse(
            items=[cls._to_list_schema(item) for item in items],
            total=total,
            page=page,
            page_size=page_size,
        )

    @classmethod
    def get_detail(cls, order_id: int, user: User) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)
        return cls._to_detail_schema(order, user)

    @classmethod
    def get_statistics(cls, user: User) -> StatisticsSchema:
        total = MealServiceOrder.objects.count()
        draft = MealServiceOrder.objects.filter(status=OrderStatus.DRAFT).count()
        pending_audit = MealServiceOrder.objects.filter(status=OrderStatus.PENDING_AUDIT).count()
        pending_verify = MealServiceOrder.objects.filter(status=OrderStatus.PENDING_VERIFY).count()
        returned = MealServiceOrder.objects.filter(status=OrderStatus.RETURNED).count()
        archived = MealServiceOrder.objects.filter(status=OrderStatus.ARCHIVED).count()

        return StatisticsSchema(
            total=total,
            draft=draft,
            pending_audit=pending_audit,
            pending_verify=pending_verify,
            returned=returned,
            archived=archived,
        )

    @classmethod
    @transaction.atomic
    def create_order(cls, data: MealServiceOrderCreateSchema, user: User) -> MealServiceOrderDetailSchema:
        if user.role != Role.REGISTRAR:
            raise PermissionError('只有餐食服务登记员可以创建服务单')

        order_no = cls._generate_order_no()

        order = MealServiceOrder.objects.create(
            order_no=order_no,
            elder_name=data.elder_name,
            elder_id_card=data.elder_id_card,
            room_no=data.room_no,
            nursing_level=data.nursing_level,
            status=OrderStatus.DRAFT,
            version=1,
            source='系统录入',
            created_by=user,
            updated_by=user,
        )

        MealArrangement.objects.create(
            order=order,
            breakfast=data.breakfast,
            lunch=data.lunch,
            dinner=data.dinner,
            extra_meal=data.extra_meal or '',
            dietary_requirements=data.dietary_requirements or '',
            start_date=data.start_date,
            end_date=data.end_date,
            check_status=CheckStatus.NOT_STARTED,
        )

        DietaryRestriction.objects.create(
            order=order,
            has_allergy=data.has_allergy or False,
            allergy_items=data.allergy_items or '',
            has_diet_taboo=data.has_diet_taboo or False,
            taboo_items=data.taboo_items or '',
            chronic_disease=data.chronic_disease or '',
            check_status=CheckStatus.NOT_STARTED,
        )

        SatisfactionFollowup.objects.create(
            order=order,
            check_status=CheckStatus.NOT_STARTED,
        )

        cls._add_operation_log(
            order=order,
            op_type='create',
            desc=f'创建餐食服务单 {order_no}',
            operator=user,
            to_status=OrderStatus.DRAFT,
        )

        return cls._to_detail_schema(order, user)

    @classmethod
    @transaction.atomic
    def update_order(cls, order_id: int, data: MealServiceOrderUpdateSchema, user: User) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        if order.status not in [OrderStatus.DRAFT, OrderStatus.RETURNED]:
            raise ValueError('只有草稿或已退回状态的服务单可以编辑')

        if user.role != Role.REGISTRAR:
            raise PermissionError('只有餐食服务登记员可以编辑服务单')

        update_fields = {}
        if data.elder_name:
            update_fields['elder_name'] = data.elder_name
        if data.elder_id_card:
            update_fields['elder_id_card'] = data.elder_id_card
        if data.room_no:
            update_fields['room_no'] = data.room_no
        if data.nursing_level:
            update_fields['nursing_level'] = data.nursing_level

        if update_fields:
            for key, value in update_fields.items():
                setattr(order, key, value)
            order.updated_by = user
            order.save()

        if hasattr(order, 'meal_arrangement'):
            ma = order.meal_arrangement
            if data.breakfast:
                ma.breakfast = data.breakfast
            if data.lunch:
                ma.lunch = data.lunch
            if data.dinner:
                ma.dinner = data.dinner
            if data.extra_meal is not None:
                ma.extra_meal = data.extra_meal
            if data.dietary_requirements is not None:
                ma.dietary_requirements = data.dietary_requirements
            if data.start_date:
                ma.start_date = data.start_date
            if data.end_date:
                ma.end_date = data.end_date
            ma.save()

        if hasattr(order, 'dietary_restriction'):
            dr = order.dietary_restriction
            if data.has_allergy is not None:
                dr.has_allergy = data.has_allergy
            if data.allergy_items is not None:
                dr.allergy_items = data.allergy_items
            if data.has_diet_taboo is not None:
                dr.has_diet_taboo = data.has_diet_taboo
            if data.taboo_items is not None:
                dr.taboo_items = data.taboo_items
            if data.chronic_disease is not None:
                dr.chronic_disease = data.chronic_disease
            dr.save()

        cls._add_operation_log(
            order=order,
            op_type='update',
            desc='更新餐食服务单信息',
            operator=user,
            from_status=order.status,
            to_status=order.status,
        )

        return cls._to_detail_schema(order, user)

    @classmethod
    @transaction.atomic
    def submit_order(cls, order_id: int, user: User, version: int = None) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        valid, msg = cls._validate_for_submit(order, user, version)
        if not valid:
            raise ValueError(msg)

        old_status = order.status
        order.status = OrderStatus.PENDING_AUDIT
        order.version += 1
        order.updated_by = user
        order.save()

        cls._add_operation_log(
            order=order,
            op_type='submit',
            desc='提交餐食服务单，进入待审核状态',
            operator=user,
            from_status=old_status,
            to_status=order.status,
        )

        return cls._to_detail_schema(order, user)

    @classmethod
    @transaction.atomic
    def audit_pass(cls, order_id: int, remark: str, user: User,
                   check_remark: str = '', version: int = None) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        valid, msg = cls._validate_for_audit(order, user, version)
        if not valid:
            raise ValueError(msg)

        if hasattr(order, 'meal_arrangement'):
            ma = order.meal_arrangement
            ma.check_status = CheckStatus.PASSED
            ma.check_remark = check_remark
            ma.checked_by = user
            ma.checked_at = timezone.now()
            ma.save()

        if hasattr(order, 'dietary_restriction'):
            dr = order.dietary_restriction
            dr.check_status = CheckStatus.PASSED
            dr.check_result = '审核通过，禁忌信息与餐食安排匹配'
            dr.check_remark = check_remark
            dr.checked_by = user
            dr.checked_at = timezone.now()
            dr.save()

        old_status = order.status
        order.status = OrderStatus.PENDING_VERIFY
        order.version += 1
        order.updated_by = user
        order.save()

        cls._add_operation_log(
            order=order,
            op_type='audit_pass',
            desc='审核通过，餐食禁忌校验一致，进入待复核状态',
            operator=user,
            from_status=old_status,
            to_status=order.status,
            remark=remark,
        )

        return cls._to_detail_schema(order, user)

    @classmethod
    @transaction.atomic
    def audit_reject(cls, order_id: int, remark: str, user: User,
                     reason_detail: str = '', version: int = None) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        valid, msg = cls._validate_for_audit(order, user, version)
        if not valid:
            raise ValueError(msg)

        if hasattr(order, 'meal_arrangement'):
            ma = order.meal_arrangement
            ma.check_status = CheckStatus.FAILED
            ma.check_remark = reason_detail or remark
            ma.checked_by = user
            ma.checked_at = timezone.now()
            ma.save()

        if hasattr(order, 'dietary_restriction'):
            dr = order.dietary_restriction
            dr.check_status = CheckStatus.FAILED
            dr.check_result = reason_detail or remark
            dr.check_remark = reason_detail or remark
            dr.checked_by = user
            dr.checked_at = timezone.now()
            dr.save()

        old_status = order.status
        order.status = OrderStatus.RETURNED
        order.return_reason = remark
        order.version += 1
        order.updated_by = user
        order.save()

        cls._add_operation_log(
            order=order,
            op_type='audit_reject',
            desc=f'审核退回：{remark}',
            operator=user,
            from_status=old_status,
            to_status=order.status,
            remark=remark,
        )

        return cls._to_detail_schema(order, user)

    @classmethod
    @transaction.atomic
    def verify_pass(cls, order_id: int, remark: str, user: User,
                    satisfaction_level: str = '', followup_content: str = '',
                    version: int = None) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        valid, msg = cls._validate_for_verify(order, user, version)
        if not valid:
            raise ValueError(msg)

        if hasattr(order, 'satisfaction_followup'):
            sf = order.satisfaction_followup
            sf.followup_date = date.today()
            sf.satisfaction_level = satisfaction_level or '满意'
            sf.followup_content = followup_content
            sf.followup_by = user
            sf.followup_at = timezone.now()
            sf.check_status = CheckStatus.PASSED
            sf.save()

        old_status = order.status
        order.status = OrderStatus.ARCHIVED
        order.version += 1
        order.updated_by = user
        order.save()

        cls._add_operation_log(
            order=order,
            op_type='verify_pass',
            desc='复核通过，满意回访完成，已归档',
            operator=user,
            from_status=old_status,
            to_status=order.status,
            remark=remark,
        )

        return cls._to_detail_schema(order, user)

    @classmethod
    @transaction.atomic
    def verify_reject(cls, order_id: int, remark: str, user: User,
                      version: int = None) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        valid, msg = cls._validate_for_verify(order, user, version)
        if not valid:
            raise ValueError(msg)

        if hasattr(order, 'satisfaction_followup'):
            sf = order.satisfaction_followup
            sf.check_status = CheckStatus.FAILED
            sf.followup_by = user
            sf.followup_at = timezone.now()
            sf.save()

        old_status = order.status
        order.status = OrderStatus.RETURNED
        order.return_reason = remark
        order.version += 1
        order.updated_by = user
        order.save()

        cls._add_operation_log(
            order=order,
            op_type='verify_reject',
            desc=f'复核退回：{remark}',
            operator=user,
            from_status=old_status,
            to_status=order.status,
            remark=remark,
        )

        return cls._to_detail_schema(order, user)

    @classmethod
    @transaction.atomic
    def correct_order(cls, order_id: int, data, user: User) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        if order.status != OrderStatus.RETURNED:
            raise ValueError('状态冲突：只有已退回状态的服务单可以补正')

        if user.role != Role.REGISTRAR:
            raise PermissionError('越权：只有餐食服务登记员可以补正服务单')

        if hasattr(order, 'meal_arrangement'):
            ma = order.meal_arrangement
            if data.breakfast:
                ma.breakfast = data.breakfast
            if data.lunch:
                ma.lunch = data.lunch
            if data.dinner:
                ma.dinner = data.dinner
            if data.extra_meal is not None:
                ma.extra_meal = data.extra_meal
            if data.dietary_requirements is not None:
                ma.dietary_requirements = data.dietary_requirements
            if data.start_date:
                ma.start_date = data.start_date
            if data.end_date:
                ma.end_date = data.end_date
            ma.check_status = CheckStatus.IN_PROGRESS
            ma.save()

        if hasattr(order, 'dietary_restriction'):
            dr = order.dietary_restriction
            if data.has_allergy is not None:
                dr.has_allergy = data.has_allergy
            if data.allergy_items is not None:
                dr.allergy_items = data.allergy_items
            if data.has_diet_taboo is not None:
                dr.has_diet_taboo = data.has_diet_taboo
            if data.taboo_items is not None:
                dr.taboo_items = data.taboo_items
            if data.chronic_disease is not None:
                dr.chronic_disease = data.chronic_disease
            dr.check_status = CheckStatus.IN_PROGRESS
            dr.save()

        valid, msg = cls._check_meal_dietary_match(order)
        if not valid:
            raise ValueError(f'餐食禁忌不匹配：{msg}，请调整后重新提交')

        old_status = order.status
        order.status = OrderStatus.PENDING_AUDIT
        order.return_reason = ''
        order.version += 1
        order.updated_by = user
        order.save()

        cls._add_operation_log(
            order=order,
            op_type='correct',
            desc=f'补正完成，重新提交审核：{data.remark}',
            operator=user,
            from_status=old_status,
            to_status=order.status,
            remark=data.remark,
        )

        return cls._to_detail_schema(order, user)

    @classmethod
    @transaction.atomic
    def upload_evidence(cls, order_id: int, evidence_type: str, title: str,
                        file_name: str, file_size: int, file_path: str,
                        user: User, remark: str = '') -> EvidenceSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        permissions = cls._check_permissions(order, user)
        if not permissions['can_upload_evidence']:
            raise PermissionError(f'越权：当前岗位无权在该服务单上传证据（状态：{cls._get_status_display(order.status)}，岗位：{user.get_role_display()}）')

        evidence = Evidence.objects.create(
            order=order,
            evidence_type=evidence_type,
            title=title,
            file_name=file_name,
            file_path=file_path,
            file_size=file_size,
            uploaded_by=user,
            remark=remark,
        )

        cls._add_operation_log(
            order=order,
            op_type='evidence_upload',
            desc=f'上传证据：{title}（{cls._get_evidence_type_display(evidence_type)}）',
            operator=user,
            from_status=order.status,
            to_status=order.status,
        )

        return EvidenceSchema(
            id=evidence.id,
            evidence_type=evidence.evidence_type,
            evidence_type_display=cls._get_evidence_type_display(evidence.evidence_type),
            title=evidence.title,
            file_name=evidence.file_name,
            file_size=evidence.file_size,
            uploaded_by=evidence.uploaded_by.real_name if evidence.uploaded_by else '',
            uploaded_at=evidence.uploaded_at,
            remark=evidence.remark,
        )

    @classmethod
    @transaction.atomic
    def delete_evidence(cls, order_id: int, evidence_id: int, user: User) -> bool:
        order = MealServiceOrder.objects.get(id=order_id)
        evidence = Evidence.objects.get(id=evidence_id, order_id=order_id)

        permissions = cls._check_permissions(order, user)
        if not permissions['can_delete_evidence']:
            raise PermissionError(f'越权：当前岗位无权在该服务单删除证据（状态：{cls._get_status_display(order.status)}，岗位：{user.get_role_display()}）')

        title = evidence.title
        evidence.delete()

        cls._add_operation_log(
            order=order,
            op_type='evidence_delete',
            desc=f'删除证据：{title}',
            operator=user,
            from_status=order.status,
            to_status=order.status,
        )

        return True

    @classmethod
    def batch_operation(cls, items: List[BatchOperationItemSchema], operation: str, user: User) -> dict:
        results = []
        success_count = 0
        failed_count = 0

        for item in items:
            order = None
            try:
                order = MealServiceOrder.objects.get(id=item.order_id)

                if operation == 'submit':
                    cls.submit_order(item.order_id, user, version=item.version)
                elif operation == 'audit_pass':
                    cls.audit_pass(item.order_id, '', user, version=item.version)
                elif operation == 'audit_reject':
                    cls.audit_reject(item.order_id, '', user, version=item.version)
                elif operation == 'verify_pass':
                    cls.verify_pass(item.order_id, '', user, version=item.version)
                elif operation == 'verify_reject':
                    cls.verify_reject(item.order_id, '', user, version=item.version)
                else:
                    raise ValueError(f'不支持的批量操作：{operation}')

                results.append({
                    'order_id': item.order_id,
                    'order_no': order.order_no,
                    'elder_name': order.elder_name,
                    'success': True,
                    'error': None,
                    'error_type': None,
                })
                success_count += 1

            except MealServiceOrder.DoesNotExist:
                results.append({
                    'order_id': item.order_id,
                    'order_no': '',
                    'elder_name': '',
                    'success': False,
                    'error': '服务单不存在',
                    'error_type': 'not_found',
                })
                failed_count += 1
            except PermissionError as e:
                results.append({
                    'order_id': item.order_id,
                    'order_no': order.order_no if order else '',
                    'elder_name': order.elder_name if order else '',
                    'success': False,
                    'error': str(e),
                    'error_type': 'permission',
                })
                failed_count += 1
            except ValueError as e:
                error_type = 'validation'
                error_msg = str(e)
                if '状态冲突' in error_msg:
                    error_type = 'status_conflict'
                elif '越权' in error_msg:
                    error_type = 'permission'
                elif '旧版本' in error_msg:
                    error_type = 'version_conflict'
                elif '缺证据' in error_msg:
                    error_type = 'missing_evidence'
                elif '不匹配' in error_msg:
                    error_type = 'dietary_mismatch'

                results.append({
                    'order_id': item.order_id,
                    'order_no': order.order_no if order else '',
                    'elder_name': order.elder_name if order else '',
                    'success': False,
                    'error': error_msg,
                    'error_type': error_type,
                })
                failed_count += 1

        return {
            'total_count': len(items),
            'success_count': success_count,
            'failed_count': failed_count,
            'results': results,
        }

    @classmethod
    @transaction.atomic
    def batch_import(cls, excel_file, user: User) -> BatchImportResponse:
        import openpyxl
        from io import BytesIO

        wb = openpyxl.load_workbook(BytesIO(excel_file.read()))
        ws = wb.active

        batch_no = f'BATCH{datetime.now().strftime("%Y%m%d%H%M%S")}'
        batch = BatchImport.objects.create(
            batch_no=batch_no,
            source='Excel批量导入',
            operator=user,
            total_count=0,
            success_count=0,
            failed_count=0,
        )

        results = []
        success_count = 0
        failed_count = 0

        headers = [cell.value for cell in ws[1]]
        for row_idx, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
            row_data = dict(zip(headers, row))
            elder_name = row_data.get('老人姓名', '')
            elder_id_card = row_data.get('身份证号', '')

            try:
                if not elder_name or not elder_id_card:
                    raise ValueError('老人姓名和身份证号不能为空')

                existing = MealServiceOrder.objects.filter(elder_id_card=elder_id_card, status__in=[
                    OrderStatus.DRAFT, OrderStatus.PENDING_AUDIT,
                    OrderStatus.PENDING_VERIFY, OrderStatus.RETURNED
                ]).first()

                if existing:
                    raise ValueError(f'重复回填拦截：该老人存在进行中的服务单 {existing.order_no}')

                order_no = cls._generate_order_no()

                order = MealServiceOrder.objects.create(
                    order_no=order_no,
                    elder_name=elder_name,
                    elder_id_card=elder_id_card,
                    room_no=row_data.get('房间号', ''),
                    nursing_level=row_data.get('护理等级', ''),
                    status=OrderStatus.DRAFT,
                    version=1,
                    batch=batch,
                    source='批量导入',
                    created_by=user,
                    updated_by=user,
                )

                start_date = row_data.get('开始日期') or date.today()
                end_date = row_data.get('结束日期') or date.today()

                MealArrangement.objects.create(
                    order=order,
                    breakfast=row_data.get('早餐', ''),
                    lunch=row_data.get('午餐', ''),
                    dinner=row_data.get('晚餐', ''),
                    extra_meal=row_data.get('加餐', '') or '',
                    dietary_requirements=row_data.get('饮食要求', '') or '',
                    start_date=start_date,
                    end_date=end_date,
                    check_status=CheckStatus.NOT_STARTED,
                )

                DietaryRestriction.objects.create(
                    order=order,
                    has_allergy=bool(row_data.get('是否过敏', False)),
                    allergy_items=row_data.get('过敏源', '') or '',
                    has_diet_taboo=bool(row_data.get('是否有饮食禁忌', False)),
                    taboo_items=row_data.get('禁忌事项', '') or '',
                    chronic_disease=row_data.get('慢性病', '') or '',
                    check_status=CheckStatus.NOT_STARTED,
                )

                SatisfactionFollowup.objects.create(
                    order=order,
                    check_status=CheckStatus.NOT_STARTED,
                )

                original_content = ', '.join([f'{k}:{v}' for k, v in row_data.items() if v])
                OfflineLedger.objects.create(
                    order=order,
                    batch=batch,
                    original_content=original_content,
                    source='批量导入',
                    difference='',
                    is_duplicate=False,
                    duplicate_order_no='',
                    processed=True,
                    processed_by=user,
                    processed_at=timezone.now(),
                )

                cls._add_operation_log(
                    order=order,
                    op_type='import',
                    desc=f'从批次 {batch_no} 导入创建',
                    operator=user,
                    to_status=OrderStatus.DRAFT,
                )

                results.append(BatchImportResultSchema(
                    success=True,
                    order_no=order_no,
                    elder_name=elder_name,
                    error=None,
                ))
                success_count += 1

            except Exception as e:
                error_msg = str(e)
                error_type = 'other'
                if '重复' in error_msg:
                    error_type = 'duplicate'
                elif '空' in error_msg:
                    error_type = 'missing_field'

                OfflineLedger.objects.create(
                    order_id=0,
                    batch=batch,
                    original_content=str(row_data),
                    source='批量导入',
                    difference=error_msg,
                    is_duplicate='重复' in error_msg,
                    duplicate_order_no='',
                    processed=False,
                    created_at=timezone.now(),
                )

                results.append(BatchImportResultSchema(
                    success=False,
                    order_no=None,
                    elder_name=elder_name,
                    error=error_msg,
                ))
                failed_count += 1

        batch.total_count = success_count + failed_count
        batch.success_count = success_count
        batch.failed_count = failed_count
        batch.save()

        return BatchImportResponse(
            batch_no=batch_no,
            total_count=success_count + failed_count,
            success_count=success_count,
            failed_count=failed_count,
            results=results,
        )
