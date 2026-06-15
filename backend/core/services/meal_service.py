from datetime import datetime, date
from typing import List, Optional, Tuple
from django.db import transaction
from django.utils import timezone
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
    StatisticsSchema, PaginatedResponse, BatchImportResponse, BatchImportResultSchema
)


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

        if order.status == OrderStatus.DRAFT:
            if user.role == Role.REGISTRAR:
                can_submit = True
                can_edit = True
        elif order.status == OrderStatus.PENDING_AUDIT:
            if user.role == Role.AUDITOR:
                can_audit_pass = True
                can_audit_reject = True
        elif order.status == OrderStatus.PENDING_VERIFY:
            if user.role == Role.VERIFIER:
                can_verify_pass = True
                can_verify_reject = True
                can_archive = True
        elif order.status == OrderStatus.RETURNED:
            if user.role == Role.REGISTRAR:
                can_correct = True
                can_edit = True

        return {
            'can_submit': can_submit,
            'can_audit_pass': can_audit_pass,
            'can_audit_reject': can_audit_reject,
            'can_verify_pass': can_verify_pass,
            'can_verify_reject': can_verify_reject,
            'can_correct': can_correct,
            'can_edit': can_edit,
            'can_archive': can_archive,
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
    def get_list(cls, user: User, page: int = 1, page_size: int = 10,
                 status: str = '', keyword: str = '') -> PaginatedResponse:
        queryset = MealServiceOrder.objects.all()

        if status:
            queryset = queryset.filter(status=status)

        if keyword:
            queryset = queryset.filter(
                models.Q(order_no__icontains=keyword) |
                models.Q(elder_name__icontains=keyword) |
                models.Q(elder_id_card__icontains=keyword)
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
    def _validate_meal_arrangement(cls, order: MealServiceOrder) -> Tuple[bool, str]:
        if not hasattr(order, 'meal_arrangement'):
            return False, '餐食安排信息缺失'

        ma = order.meal_arrangement
        if not ma.breakfast or not ma.lunch or not ma.dinner:
            return False, '三餐信息不完整'

        if ma.start_date > ma.end_date:
            return False, '开始日期不能晚于结束日期'

        return True, ''

    @classmethod
    def _validate_dietary_restriction(cls, order: MealServiceOrder) -> Tuple[bool, str]:
        if not hasattr(order, 'dietary_restriction'):
            return False, '禁忌校验信息缺失'
        return True, ''

    @classmethod
    @transaction.atomic
    def submit_order(cls, order_id: int, user: User) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        if order.status != OrderStatus.DRAFT:
            raise ValueError('只有草稿状态的服务单可以提交')

        if user.role != Role.REGISTRAR:
            raise PermissionError('只有餐食服务登记员可以提交服务单')

        valid, msg = cls._validate_meal_arrangement(order)
        if not valid:
            raise ValueError(f'餐食安排校验不通过：{msg}')

        valid, msg = cls._validate_dietary_restriction(order)
        if not valid:
            raise ValueError(f'禁忌校验不通过：{msg}')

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
    def audit_pass(cls, order_id: int, remark: str, user: User) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        if order.status != OrderStatus.PENDING_AUDIT:
            raise ValueError('只有待审核状态的服务单可以审核')

        if user.role != Role.AUDITOR:
            raise PermissionError('只有餐食服务审核主管可以审核服务单')

        if hasattr(order, 'meal_arrangement'):
            ma = order.meal_arrangement
            ma.check_status = CheckStatus.PASSED
            ma.checked_by = user
            ma.checked_at = timezone.now()
            ma.save()

        if hasattr(order, 'dietary_restriction'):
            dr = order.dietary_restriction
            dr.check_status = CheckStatus.PASSED
            dr.check_result = '审核通过，禁忌信息已核对'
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
            desc='审核通过，进入待复核状态',
            operator=user,
            from_status=old_status,
            to_status=order.status,
            remark=remark,
        )

        return cls._to_detail_schema(order, user)

    @classmethod
    @transaction.atomic
    def audit_reject(cls, order_id: int, remark: str, user: User) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        if order.status != OrderStatus.PENDING_AUDIT:
            raise ValueError('只有待审核状态的服务单可以审核')

        if user.role != Role.AUDITOR:
            raise PermissionError('只有餐食服务审核主管可以审核服务单')

        old_status = order.status
        order.status = OrderStatus.RETURNED
        order.return_reason = remark
        order.version += 1
        order.updated_by = user
        order.save()

        cls._add_operation_log(
            order=order,
            op_type='audit_reject',
            desc='审核退回，需要补正',
            operator=user,
            from_status=old_status,
            to_status=order.status,
            remark=remark,
        )

        return cls._to_detail_schema(order, user)

    @classmethod
    @transaction.atomic
    def verify_pass(cls, order_id: int, remark: str, user: User) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        if order.status != OrderStatus.PENDING_VERIFY:
            raise ValueError('只有待复核状态的服务单可以复核')

        if user.role != Role.VERIFIER:
            raise PermissionError('只有养老护理院复核负责人可以复核服务单')

        if hasattr(order, 'satisfaction_followup'):
            sf = order.satisfaction_followup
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
            desc='复核通过，已归档',
            operator=user,
            from_status=old_status,
            to_status=order.status,
            remark=remark,
        )

        return cls._to_detail_schema(order, user)

    @classmethod
    @transaction.atomic
    def verify_reject(cls, order_id: int, remark: str, user: User) -> MealServiceOrderDetailSchema:
        order = MealServiceOrder.objects.get(id=order_id)

        if order.status != OrderStatus.PENDING_VERIFY:
            raise ValueError('只有待复核状态的服务单可以复核')

        if user.role != Role.VERIFIER:
            raise PermissionError('只有养老护理院复核负责人可以复核服务单')

        old_status = order.status
        order.status = OrderStatus.RETURNED
        order.return_reason = remark
        order.version += 1
        order.updated_by = user
        order.save()

        cls._add_operation_log(
            order=order,
            op_type='verify_reject',
            desc='复核退回，需要补正',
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
            raise ValueError('只有已退回状态的服务单可以补正')

        if user.role != Role.REGISTRAR:
            raise PermissionError('只有餐食服务登记员可以补正服务单')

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
    def batch_operation(cls, order_ids: List[int], operation: str, user: User) -> dict:
        results = []
        success_count = 0
        failed_count = 0

        for order_id in order_ids:
            try:
                order = MealServiceOrder.objects.get(id=order_id)

                if operation == 'submit':
                    cls.submit_order(order_id, user)
                elif operation == 'audit_pass':
                    cls.audit_pass(order_id, '', user)
                elif operation == 'verify_pass':
                    cls.verify_pass(order_id, '', user)
                else:
                    raise ValueError(f'不支持的批量操作：{operation}')

                results.append({
                    'order_id': order_id,
                    'order_no': order.order_no,
                    'success': True,
                })
                success_count += 1
            except MealServiceOrder.DoesNotExist:
                results.append({
                    'order_id': order_id,
                    'success': False,
                    'error': '服务单不存在',
                })
                failed_count += 1
            except (ValueError, PermissionError) as e:
                results.append({
                    'order_id': order_id,
                    'order_no': getattr(order, 'order_no', '') if 'order' in dir() else '',
                    'success': False,
                    'error': str(e),
                })
                failed_count += 1

        return {
            'total_count': len(order_ids),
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
                    raise ValueError(f'该老人存在进行中的服务单：{existing.order_no}')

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
                    is_duplicate=False,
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
                ))
                success_count += 1

            except Exception as e:
                results.append(BatchImportResultSchema(
                    success=False,
                    elder_name=elder_name,
                    error=str(e),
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


from django.db import models
