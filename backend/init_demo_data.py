import asyncio
import sys
from datetime import datetime, date, time, timedelta
from sqlalchemy.ext.asyncio import AsyncSession

sys.path.insert(0, '.')

from app.database import init_db, async_session
from app.models import VisitorAppointment, ProcessingRecord, Attachment, AuditRemark, ExceptionReason, VisitorLedger
from app.services.permissions import AppointmentStatus, Role, EvidenceType, ExceptionType, Operation
from app.services.batch_service import BatchImportService
from app.services.auth_service import AuthService
from app.services.state_service import StateService


async def create_normal_flow_demo(db: AsyncSession, creator_id: int, supervisor_id: int, reviewer_id: int):
    """场景1：正常流转 - 从创建到离场归档全部通过"""

    appointment_no = BatchImportService.generate_appointment_no(1)
    appointment = VisitorAppointment(
        appointment_no=appointment_no,
        batch_no="BATCH-NORMAL-001",
        import_source="演示数据-正常流转",
        visitor_name="张正常",
        visitor_phone="13900000001",
        visitor_id_card="110101199001010001",
        visitor_company="正常科技有限公司",
        host_department="技术部",
        host_name="李技术",
        host_phone="13800000001",
        visit_date=date.today() + timedelta(days=3),
        visit_start_time=time(9, 0, 0),
        visit_end_time=time(11, 0, 0),
        visit_reason="技术交流与项目对接",
        visit_area="A栋3楼研发区",
        visitor_count=2,
        vehicle_info="京A12345",
        carry_items="笔记本电脑2台",
        status=AppointmentStatus.DRAFT,
        version=1,
        created_by=creator_id
    )
    db.add(appointment)
    await db.flush()

    id_attachment = Attachment(
        appointment_id=appointment.id,
        file_name="张正常-身份证.jpg",
        file_path="/demo/attachments/normal/id.jpg",
        file_type="image/jpeg",
        file_size=102400,
        evidence_type=EvidenceType.ID_CARD,
        uploader_id=creator_id,
        is_required=True,
        is_valid=True
    )
    form_attachment = Attachment(
        appointment_id=appointment.id,
        file_name="访客登记表-张正常.xlsx",
        file_path="/demo/attachments/normal/form.xlsx",
        file_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        file_size=51200,
        evidence_type=EvidenceType.VISITOR_FORM,
        uploader_id=creator_id,
        is_required=True,
        is_valid=True
    )
    approval_attachment = Attachment(
        appointment_id=appointment.id,
        file_name="来访审批单-张正常.pdf",
        file_path="/demo/attachments/normal/approval.pdf",
        file_type="application/pdf",
        file_size=204800,
        evidence_type=EvidenceType.APPROVAL_LETTER,
        uploader_id=creator_id,
        is_required=True,
        is_valid=True
    )
    db.add_all([id_attachment, form_attachment, approval_attachment])

    ledger = VisitorLedger(
        appointment_id=appointment.id,
        appointment_no=appointment_no,
        visitor_name="张正常",
        visitor_phone="13900000001",
        host_department="技术部",
        visit_date=appointment.visit_date,
        visit_start_time=appointment.visit_start_time,
        visit_end_time=appointment.visit_end_time,
        visit_reason="技术交流与项目对接",
        final_status=AppointmentStatus.DRAFT,
        reception_confirm_status="PENDING",
        departure_archive_status="PENDING",
        processing_result="草稿",
        batch_no="BATCH-NORMAL-001",
        import_source="演示数据-正常流转"
    )
    db.add(ledger)

    await db.flush()

    transitions = [
        {
            "target": AppointmentStatus.PENDING_REVIEW,
            "operation": Operation.SUBMIT,
            "handler_id": creator_id,
            "handler_role": Role.REGISTRAR,
            "handler_name": "张登记",
            "remark": "提交审核",
            "evidence": {"evidence_types": [EvidenceType.ID_CARD, EvidenceType.VISITOR_FORM]}
        },
        {
            "target": AppointmentStatus.UNDER_REVIEW,
            "operation": Operation.REVIEW,
            "handler_id": supervisor_id,
            "handler_role": Role.SUPERVISOR,
            "handler_name": "李审核",
            "remark": "材料齐全，开始审核",
            "evidence": {}
        },
        {
            "target": AppointmentStatus.PENDING_FINAL_REVIEW,
            "operation": Operation.APPROVE,
            "handler_id": supervisor_id,
            "handler_role": Role.SUPERVISOR,
            "handler_name": "李审核",
            "remark": "初审通过，提交复核",
            "evidence": {"evidence_types": [EvidenceType.ID_CARD, EvidenceType.VISITOR_FORM, EvidenceType.APPROVAL_LETTER]}
        },
        {
            "target": AppointmentStatus.APPROVED,
            "operation": Operation.FINAL_APPROVE,
            "handler_id": reviewer_id,
            "handler_role": Role.REVIEWER,
            "handler_name": "王复核",
            "remark": "复核通过",
            "evidence": {"evidence_types": [EvidenceType.ID_CARD, EvidenceType.VISITOR_FORM, EvidenceType.APPROVAL_LETTER]}
        },
        {
            "target": AppointmentStatus.RECEPTION_CONFIRMED,
            "operation": Operation.CONFIRM_RECEPTION,
            "handler_id": reviewer_id,
            "handler_role": Role.REVIEWER,
            "handler_name": "王复核",
            "remark": "已接待，访客已进入",
            "evidence": {"reception_time": datetime.now().isoformat()}
        },
        {
            "target": AppointmentStatus.DEPARTURE_ARCHIVED,
            "operation": Operation.ARCHIVE_DEPARTURE,
            "handler_id": reviewer_id,
            "handler_role": Role.REVIEWER,
            "handler_name": "王复核",
            "remark": "访客已离场，归档完成",
            "evidence": {"departure_time": datetime.now().isoformat()}
        }
    ]

    current_appointment = appointment
    for t in transitions:
        current_appointment = await StateService.transition_state(
            db, current_appointment,
            t["target"], t["operation"],
            t["handler_id"], t["handler_role"], t["handler_name"],
            t["remark"], t["evidence"]
        )

    audit_remark = AuditRemark(
        appointment_id=appointment.id,
        remark="该预约流程正常，材料齐全，各环节按时完成",
        status_label="审核通过",
        operator_id=reviewer_id,
        operator_name="王复核",
        operator_role=Role.REVIEWER,
        batch_no=appointment.batch_no,
        import_source=appointment.import_source
    )
    db.add(audit_remark)

    await db.flush()
    print(f"✓ 正常流转场景创建完成: {appointment_no}")
    return appointment


async def create_missing_materials_demo(db: AsyncSession, creator_id: int, supervisor_id: int):
    """场景2：材料缺失 - 提交审核时因缺少材料被退回补正"""

    appointment_no = BatchImportService.generate_appointment_no(2)
    appointment = VisitorAppointment(
        appointment_no=appointment_no,
        batch_no="BATCH-MISSING-001",
        import_source="演示数据-材料缺失",
        visitor_name="王缺料",
        visitor_phone="13900000002",
        visitor_id_card="110101199002020002",
        visitor_company="缺料贸易有限公司",
        host_department="市场部",
        host_name="赵市场",
        host_phone="13800000002",
        visit_date=date.today() + timedelta(days=5),
        visit_start_time=time(14, 0, 0),
        visit_end_time=time(17, 0, 0),
        visit_reason="商务洽谈",
        visit_area="B栋2楼会客区",
        visitor_count=1,
        status=AppointmentStatus.DRAFT,
        version=1,
        created_by=creator_id
    )
    db.add(appointment)
    await db.flush()

    id_attachment = Attachment(
        appointment_id=appointment.id,
        file_name="王缺料-身份证.jpg",
        file_path="/demo/attachments/missing/id.jpg",
        file_type="image/jpeg",
        file_size=102400,
        evidence_type=EvidenceType.ID_CARD,
        uploader_id=creator_id,
        is_required=True,
        is_valid=True
    )
    db.add(id_attachment)

    ledger = VisitorLedger(
        appointment_id=appointment.id,
        appointment_no=appointment_no,
        visitor_name="王缺料",
        visitor_phone="13900000002",
        host_department="市场部",
        visit_date=appointment.visit_date,
        visit_start_time=appointment.visit_start_time,
        visit_end_time=appointment.visit_end_time,
        visit_reason="商务洽谈",
        final_status=AppointmentStatus.DRAFT,
        reception_confirm_status="PENDING",
        departure_archive_status="PENDING",
        processing_result="草稿-后因缺少材料被退回",
        batch_no="BATCH-MISSING-001",
        import_source="演示数据-材料缺失"
    )
    db.add(ledger)
    await db.flush()

    current_appointment = appointment
    current_appointment = await StateService.transition_state(
        db, current_appointment,
        AppointmentStatus.PENDING_REVIEW, Operation.SUBMIT,
        creator_id, Role.REGISTRAR, "张登记",
        "提交审核",
        {"evidence_types": [EvidenceType.ID_CARD]}
    )

    is_valid, error_msg, error_detail = await StateService.validate_transition(
        db, current_appointment,
        AppointmentStatus.UNDER_REVIEW, Role.SUPERVISOR, supervisor_id,
        [EvidenceType.ID_CARD]
    )

    if not is_valid:
        exception = ExceptionReason(
            appointment_id=current_appointment.id,
            exception_type=ExceptionType.MISSING_MATERIALS,
            reason=error_msg,
            correction_advice="请补充访客登记表和来访审批单",
            requester_role=Role.REGISTRAR,
            reporter_id=supervisor_id,
            reporter_name="李审核",
            reporter_role=Role.SUPERVISOR
        )
        db.add(exception)

        current_appointment = await StateService.transition_state(
            db, current_appointment,
            AppointmentStatus.RETURNED_FOR_CORRECTION, Operation.RETURN,
            supervisor_id, Role.SUPERVISOR, "李审核",
            "缺少材料：访客登记表、来访审批单",
            {"missing_evidence": [EvidenceType.VISITOR_FORM, EvidenceType.APPROVAL_LETTER]},
            batch_diff="缺少访客登记表、来访审批单两项必填证据",
            failure_reason=error_msg
        )

    audit_remark = AuditRemark(
        appointment_id=appointment.id,
        remark="首次提交缺少材料，已退回补正",
        status_label="待审核",
        operator_id=supervisor_id,
        operator_name="李审核",
        operator_role=Role.SUPERVISOR,
        batch_no=appointment.batch_no,
        import_source=appointment.import_source,
        batch_diff="缺少访客登记表、来访审批单两项必填证据",
        failure_reason="缺少证据：VISITOR_FORM（访客登记表）, APPROVAL_LETTER（来访审批单）"
    )
    db.add(audit_remark)

    await db.flush()
    print(f"✓ 材料缺失场景创建完成: {appointment_no} - 当前状态: {AppointmentStatus.get_status_name(current_appointment.status)}")
    return appointment


async def create_overdue_demo(db: AsyncSession, creator_id: int, supervisor_id: int):
    """场景3：超期未处理 - 预约超期未审核被系统自动标记"""

    appointment_no = BatchImportService.generate_appointment_no(3)
    past_date = date.today() - timedelta(days=10)

    appointment = VisitorAppointment(
        appointment_no=appointment_no,
        batch_no="BATCH-OVERDUE-001",
        import_source="演示数据-超期未处理",
        visitor_name="赵超时",
        visitor_phone="13900000003",
        visitor_id_card="110101199003030003",
        visitor_company="超时网络科技",
        host_department="人事部",
        host_name="孙人事",
        host_phone="13800000003",
        visit_date=date.today() + timedelta(days=1),
        visit_start_time=time(10, 0, 0),
        visit_end_time=time(12, 0, 0),
        visit_reason="面试",
        visit_area="C栋1楼接待区",
        visitor_count=1,
        status=AppointmentStatus.PENDING_REVIEW,
        version=2,
        is_overdue=False,
        deadline=datetime.now() - timedelta(hours=48),
        current_handler_role=Role.SUPERVISOR,
        created_by=creator_id,
        created_at=datetime.now() - timedelta(days=10)
    )
    db.add(appointment)
    await db.flush()

    id_attachment = Attachment(
        appointment_id=appointment.id,
        file_name="赵超时-身份证.jpg",
        file_path="/demo/attachments/overdue/id.jpg",
        file_type="image/jpeg",
        file_size=102400,
        evidence_type=EvidenceType.ID_CARD,
        uploader_id=creator_id,
        is_required=True,
        is_valid=True,
        uploaded_at=datetime.now() - timedelta(days=10)
    )
    form_attachment = Attachment(
        appointment_id=appointment.id,
        file_name="访客登记表-赵超时.xlsx",
        file_path="/demo/attachments/overdue/form.xlsx",
        file_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        file_size=51200,
        evidence_type=EvidenceType.VISITOR_FORM,
        uploader_id=creator_id,
        is_required=True,
        is_valid=True,
        uploaded_at=datetime.now() - timedelta(days=10)
    )
    db.add_all([id_attachment, form_attachment])

    submit_record = ProcessingRecord(
        appointment_id=appointment.id,
        operation=Operation.CREATE,
        from_status=None,
        to_status=AppointmentStatus.DRAFT,
        handler_id=creator_id,
        handler_role=Role.REGISTRAR,
        handler_name="张登记",
        remark="创建预约",
        evidence={},
        version=1,
        batch_no=appointment.batch_no,
        import_source=appointment.import_source,
        created_at=datetime.now() - timedelta(days=10)
    )
    review_record = ProcessingRecord(
        appointment_id=appointment.id,
        operation=Operation.SUBMIT,
        from_status=AppointmentStatus.DRAFT,
        to_status=AppointmentStatus.PENDING_REVIEW,
        handler_id=creator_id,
        handler_role=Role.REGISTRAR,
        handler_name="张登记",
        remark="提交审核",
        evidence={"evidence_types": [EvidenceType.ID_CARD, EvidenceType.VISITOR_FORM]},
        version=2,
        batch_no=appointment.batch_no,
        import_source=appointment.import_source,
        created_at=datetime.now() - timedelta(days=10)
    )
    db.add_all([submit_record, review_record])

    ledger = VisitorLedger(
        appointment_id=appointment.id,
        appointment_no=appointment_no,
        visitor_name="赵超时",
        visitor_phone="13900000003",
        host_department="人事部",
        visit_date=appointment.visit_date,
        visit_start_time=appointment.visit_start_time,
        visit_end_time=appointment.visit_end_time,
        visit_reason="面试",
        final_status=AppointmentStatus.PENDING_REVIEW,
        reception_confirm_status="PENDING",
        departure_archive_status="PENDING",
        processing_result="待审核-48小时内未审核已超期",
        batch_no="BATCH-OVERDUE-001",
        import_source="演示数据-超期未处理",
        failure_reason="预约已超期48小时未处理",
        created_at=datetime.now() - timedelta(days=10)
    )
    db.add(ledger)

    exception = ExceptionReason(
        appointment_id=appointment.id,
        exception_type=ExceptionType.OVERDUE,
        reason=f"该预约于{appointment.deadline.strftime('%Y-%m-%d %H:%M:%S')}到期，已超期48小时未处理",
        correction_advice="请联系行政后勤中心处理或取消该预约",
        requester_role=Role.SUPERVISOR,
        reporter_id=0,
        reporter_name="系统",
        reporter_role="SYSTEM",
        is_resolved=False
    )
    db.add(exception)

    audit_remark = AuditRemark(
        appointment_id=appointment.id,
        remark="预约已超期，等待处理",
        status_label="待审核",
        operator_id=0,
        operator_name="系统",
        operator_role="SYSTEM",
        batch_no=appointment.batch_no,
        import_source=appointment.import_source,
        failure_reason="超期48小时未审核"
    )
    db.add(audit_remark)

    await db.flush()
    print(f"✓ 超期未处理场景创建完成: {appointment_no} - 超期时间: {appointment.deadline.strftime('%Y-%m-%d %H:%M:%S')}")
    return appointment


async def create_status_conflict_demo(db: AsyncSession, creator_id: int, supervisor_id: int, reviewer_id: int):
    """场景4：状态冲突 - 尝试越权推进或重复提交被拦截"""

    appointment_no = BatchImportService.generate_appointment_no(4)
    appointment = VisitorAppointment(
        appointment_no=appointment_no,
        batch_no="BATCH-CONFLICT-001",
        import_source="演示数据-状态冲突",
        visitor_name="钱冲突",
        visitor_phone="13900000004",
        visitor_id_card="110101199004040004",
        visitor_company="冲突咨询公司",
        host_department="财务部",
        host_name="周财务",
        host_phone="13800000004",
        visit_date=date.today() + timedelta(days=7),
        visit_start_time=time(9, 30, 0),
        visit_end_time=time(11, 30, 0),
        visit_reason="年度审计",
        visit_area="D栋4楼财务区",
        visitor_count=3,
        vehicle_info="京B67890",
        carry_items="审计文件、笔记本电脑",
        status=AppointmentStatus.PENDING_FINAL_REVIEW,
        version=4,
        created_by=creator_id
    )
    db.add(appointment)
    await db.flush()

    id_attachment = Attachment(
        appointment_id=appointment.id,
        file_name="钱冲突-身份证.jpg",
        file_path="/demo/attachments/conflict/id.jpg",
        file_type="image/jpeg",
        file_size=102400,
        evidence_type=EvidenceType.ID_CARD,
        uploader_id=creator_id,
        is_required=True,
        is_valid=True
    )
    form_attachment = Attachment(
        appointment_id=appointment.id,
        file_name="访客登记表-钱冲突.xlsx",
        file_path="/demo/attachments/conflict/form.xlsx",
        file_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        file_size=51200,
        evidence_type=EvidenceType.VISITOR_FORM,
        uploader_id=creator_id,
        is_required=True,
        is_valid=True
    )
    approval_attachment = Attachment(
        appointment_id=appointment.id,
        file_name="来访审批单-钱冲突.pdf",
        file_path="/demo/attachments/conflict/approval.pdf",
        file_type="application/pdf",
        file_size=204800,
        evidence_type=EvidenceType.APPROVAL_LETTER,
        uploader_id=creator_id,
        is_required=True,
        is_valid=True
    )
    db.add_all([id_attachment, form_attachment, approval_attachment])

    ledger = VisitorLedger(
        appointment_id=appointment.id,
        appointment_no=appointment_no,
        visitor_name="钱冲突",
        visitor_phone="13900000004",
        host_department="财务部",
        visit_date=appointment.visit_date,
        visit_start_time=appointment.visit_start_time,
        visit_end_time=appointment.visit_end_time,
        visit_reason="年度审计",
        final_status=AppointmentStatus.PENDING_FINAL_REVIEW,
        reception_confirm_status="PENDING",
        departure_archive_status="PENDING",
        processing_result="待复核-拦截3次异常操作尝试",
        batch_no="BATCH-CONFLICT-001",
        import_source="演示数据-状态冲突"
    )
    db.add(ledger)

    transitions = [
        {
            "from": AppointmentStatus.DRAFT,
            "to": AppointmentStatus.PENDING_REVIEW,
            "operation": Operation.SUBMIT,
            "handler_id": creator_id,
            "handler_role": Role.REGISTRAR,
            "handler_name": "张登记",
            "remark": "提交审核",
            "evidence": {"evidence_types": [EvidenceType.ID_CARD, EvidenceType.VISITOR_FORM]},
            "version": 2
        },
        {
            "from": AppointmentStatus.PENDING_REVIEW,
            "to": AppointmentStatus.UNDER_REVIEW,
            "operation": Operation.REVIEW,
            "handler_id": supervisor_id,
            "handler_role": Role.SUPERVISOR,
            "handler_name": "李审核",
            "remark": "开始审核",
            "evidence": {},
            "version": 3
        },
        {
            "from": AppointmentStatus.UNDER_REVIEW,
            "to": AppointmentStatus.PENDING_FINAL_REVIEW,
            "operation": Operation.APPROVE,
            "handler_id": supervisor_id,
            "handler_role": Role.SUPERVISOR,
            "handler_name": "李审核",
            "remark": "初审通过，提交复核",
            "evidence": {"evidence_types": [EvidenceType.ID_CARD, EvidenceType.VISITOR_FORM, EvidenceType.APPROVAL_LETTER]},
            "version": 4
        }
    ]

    for t in transitions:
        record = ProcessingRecord(
            appointment_id=appointment.id,
            operation=t["operation"],
            from_status=t["from"],
            to_status=t["to"],
            handler_id=t["handler_id"],
            handler_role=t["handler_role"],
            handler_name=t["handler_name"],
            remark=t["remark"],
            evidence=t["evidence"],
            version=t["version"],
            batch_no=appointment.batch_no,
            import_source=appointment.import_source
        )
        db.add(record)

    conflict_attempts = [
        {
            "type": "越权操作",
            "attempt_role": Role.REGISTRAR,
            "target_status": AppointmentStatus.APPROVED,
            "exception_type": ExceptionType.UNAUTHORIZED_OPERATION,
            "reason": "访客预约登记员越权尝试直接审核通过",
            "correction_advice": "该状态应由行政后勤中心复核负责人处理"
        },
        {
            "type": "版本冲突",
            "attempt_version": 2,
            "target_status": AppointmentStatus.APPROVED,
            "exception_type": ExceptionType.VERSION_CONFLICT,
            "reason": "使用旧版本（v2）尝试提交，当前版本为v4",
            "correction_advice": "请刷新页面获取最新数据后重试"
        },
        {
            "type": "状态冲突",
            "from_status": AppointmentStatus.PENDING_FINAL_REVIEW,
            "target_status": AppointmentStatus.RECEPTION_CONFIRMED,
            "exception_type": ExceptionType.STATUS_CONFLICT,
            "reason": "无法从待复核直接跳转到接待确认，需先完成复核",
            "correction_advice": "请先完成复核通过后再进行接待确认"
        }
    ]

    for idx, attempt in enumerate(conflict_attempts):
        exception = ExceptionReason(
            appointment_id=appointment.id,
            exception_type=attempt["exception_type"],
            reason=attempt["reason"],
            correction_advice=attempt["correction_advice"],
            requester_role=Role.REVIEWER,
            reporter_id=reviewer_id,
            reporter_name="王复核",
            reporter_role=Role.REVIEWER,
            is_resolved=False
        )
        db.add(exception)

    audit_remark = AuditRemark(
        appointment_id=appointment.id,
        remark="系统已拦截多次异常操作尝试，包括越权、版本冲突和状态冲突",
        status_label="待审核",
        operator_id=reviewer_id,
        operator_name="王复核",
        operator_role=Role.REVIEWER,
        batch_no=appointment.batch_no,
        import_source=appointment.import_source,
        batch_diff="拦截3次异常操作：越权1次、版本冲突1次、状态冲突1次"
    )
    db.add(audit_remark)

    await db.flush()
    print(f"✓ 状态冲突场景创建完成: {appointment_no} - 包含 {len(conflict_attempts)} 个冲突异常记录")
    return appointment


async def create_batch_import_demo(db: AsyncSession, creator_id: int):
    """创建批量导入演示数据文件信息"""
    import os

    batch_no = BatchImportService.generate_batch_no()

    from app.models import BatchImportRecord
    batch_record = BatchImportRecord(
        batch_no=batch_no,
        import_source="离线台账导入",
        file_name="访客预约批量导入模板_演示.xlsx",
        file_hash="demo_hash_12345",
        total_count=10,
        success_count=8,
        failed_count=2,
        import_result={
            "results": [
                {"row": 2, "success": True, "visitor_name": "批量访客1", "visit_date": "2025-06-20"},
                {"row": 3, "success": True, "visitor_name": "批量访客2", "visit_date": "2025-06-21"},
                {"row": 4, "success": True, "visitor_name": "批量访客3", "visit_date": "2025-06-22"},
                {"row": 5, "success": True, "visitor_name": "批量访客4", "visit_date": "2025-06-23"},
                {"row": 6, "success": True, "visitor_name": "批量访客5", "visit_date": "2025-06-24"},
                {"row": 7, "success": True, "visitor_name": "批量访客6", "visit_date": "2025-06-25"},
                {"row": 8, "success": True, "visitor_name": "批量访客7", "visit_date": "2025-06-26"},
                {"row": 9, "success": True, "visitor_name": "批量访客8", "visit_date": "2025-06-27"},
                {"row": 10, "success": False, "errors": ["缺少必填字段：访客电话"], "visitor_name": "批量访客9"},
                {"row": 11, "success": False, "errors": ["访问日期格式错误"], "visitor_name": "批量访客10"}
            ]
        },
        importer_id=creator_id,
        importer_name="张登记",
        importer_role=Role.REGISTRAR
    )
    db.add(batch_record)

    await db.flush()
    print(f"✓ 批量导入演示数据创建完成: {batch_no} - 成功8条，失败2条")
    return batch_record


async def init_demo_data():
    await init_db()

    async with async_session() as db:
        try:
            await AuthService.init_default_users(db)

            from sqlalchemy import select
            from app.models import User

            result = await db.execute(select(User).where(User.username == "registrar"))
            registrar = result.scalar_one_or_none()

            result = await db.execute(select(User).where(User.username == "supervisor"))
            supervisor = result.scalar_one_or_none()

            result = await db.execute(select(User).where(User.username == "reviewer"))
            reviewer = result.scalar_one_or_none()

            print("\n" + "="*60)
            print("开始创建演示数据...")
            print("="*60 + "\n")

            print("用户账号：")
            print(f"  登记员: registrar / registrar123 (ID: {registrar.id})")
            print(f"  审核员: supervisor / supervisor123 (ID: {supervisor.id})")
            print(f"  复核员: reviewer / reviewer123 (ID: {reviewer.id})")
            print()

            await create_normal_flow_demo(db, registrar.id, supervisor.id, reviewer.id)
            await create_missing_materials_demo(db, registrar.id, supervisor.id)
            await create_overdue_demo(db, registrar.id, supervisor.id)
            await create_status_conflict_demo(db, registrar.id, supervisor.id, reviewer.id)
            await create_batch_import_demo(db, registrar.id)

            await db.commit()

            print("\n" + "="*60)
            print("演示数据创建完成！")
            print("="*60)
            print("\n四类演示场景：")
            print("  1. 正常流转：从创建→提交→初审→复核→接待→归档，全流程通过")
            print("  2. 材料缺失：提交时缺少访客登记表和审批单，被退回补正")
            print("  3. 超期未处理：预约提交后超过48小时未审核，系统标记超期")
            print("  4. 状态冲突：包含越权操作、版本冲突、状态跳转冲突三种异常")
            print("\n系统特性验证点：")
            print("  ✓ 角色权限校验（不同角色看到不同列表）")
            print("  ✓ 状态机流转（非法状态转换被拦截）")
            print("  ✓ 材料完整性校验（缺少必填证据被拦截）")
            print("  ✓ 版本控制（旧版本提交被拦截）")
            print("  ✓ 超期检测（系统自动标记超期）")
            print("  ✓ 操作记录审计（每步操作可追溯）")
            print("  ✓ 批量处理（部分成功部分失败）")
            print("  ✓ 台账沉淀（处理结果可筛选查询）")
            print()

        except Exception as e:
            await db.rollback()
            print(f"\n✗ 错误: {e}")
            import traceback
            traceback.print_exc()
            raise


if __name__ == "__main__":
    asyncio.run(init_demo_data())
