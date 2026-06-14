from typing import List, Optional, Dict, Any
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, or_, desc, func, case
from sqlalchemy.orm import selectinload

from app.models import (
    VisitorAppointment, Attachment, ProcessingRecord,
    AuditRemark, ExceptionReason, VisitorLedger
)
from app.services.permissions import (
    AppointmentStatus, Role, Operation, EvidenceType,
    ExceptionType, get_audit_status_labels, can_view_records
)
from app.services.state_service import StateService


class VisitorService:

    @staticmethod
    async def get_appointment_list(
        db: AsyncSession,
        current_role: str,
        current_user_id: int,
        filters: Dict[str, Any] = None,
        page: int = 1,
        page_size: int = 20
    ) -> Dict:
        filters = filters or {}

        query = select(VisitorAppointment).options(
            selectinload(VisitorAppointment.attachments),
            selectinload(VisitorAppointment.processing_records)
        )

        role_filter_conditions = {
            Role.REGISTRAR: [
                VisitorAppointment.created_by == current_user_id
            ],
            Role.SUPERVISOR: [
                VisitorAppointment.status.in_([
                    AppointmentStatus.PENDING_REVIEW,
                    AppointmentStatus.UNDER_REVIEW,
                    AppointmentStatus.RETURNED_FOR_CORRECTION
                ])
            ],
            Role.REVIEWER: [
                VisitorAppointment.status.in_([
                    AppointmentStatus.PENDING_FINAL_REVIEW,
                    AppointmentStatus.APPROVED,
                    AppointmentStatus.RECEPTION_CONFIRMED
                ])
            ]
        }

        conditions = role_filter_conditions.get(current_role, [])

        if "status" in filters and filters["status"]:
            conditions.append(VisitorAppointment.status == filters["status"])

        if "visitor_name" in filters and filters["visitor_name"]:
            conditions.append(VisitorAppointment.visitor_name.like(f"%{filters['visitor_name']}%"))

        if "visitor_phone" in filters and filters["visitor_phone"]:
            conditions.append(VisitorAppointment.visitor_phone.like(f"%{filters['visitor_phone']}%"))

        if "host_department" in filters and filters["host_department"]:
            conditions.append(VisitorAppointment.host_department.like(f"%{filters['host_department']}%"))

        if "host_name" in filters and filters["host_name"]:
            conditions.append(VisitorAppointment.host_name.like(f"%{filters['host_name']}%"))

        if "visit_date_start" in filters and filters["visit_date_start"]:
            conditions.append(VisitorAppointment.visit_date >= filters["visit_date_start"])

        if "visit_date_end" in filters and filters["visit_date_end"]:
            conditions.append(VisitorAppointment.visit_date <= filters["visit_date_end"])

        if "batch_no" in filters and filters["batch_no"]:
            conditions.append(VisitorAppointment.batch_no == filters["batch_no"])

        if "appointment_no" in filters and filters["appointment_no"]:
            conditions.append(VisitorAppointment.appointment_no.like(f"%{filters['appointment_no']}%"))

        if "reception_confirm_status" in filters and filters["reception_confirm_status"]:
            conditions.append(
                VisitorAppointment.reception_confirm_status == filters["reception_confirm_status"]
            )

        if "departure_archive_status" in filters and filters["departure_archive_status"]:
            conditions.append(
                VisitorAppointment.departure_archive_status == filters["departure_archive_status"]
            )

        if conditions:
            query = query.where(and_(*conditions))

        count_query = select(func.count()).select_from(query.subquery())
        total_result = await db.execute(count_query)
        total = total_result.scalar()

        query = query.order_by(desc(VisitorAppointment.created_at))
        query = query.offset((page - 1) * page_size).limit(page_size)

        result = await db.execute(query)
        appointments = result.scalars().all()

        return {
            "items": [await VisitorService._serialize_appointment(apt) for apt in appointments],
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": (total + page_size - 1) // page_size
        }

    @staticmethod
    async def _serialize_appointment(appointment: VisitorAppointment) -> Dict:
        data = {
            "id": appointment.id,
            "appointment_no": appointment.appointment_no,
            "batch_no": appointment.batch_no,
            "import_source": appointment.import_source,
            "visitor_name": appointment.visitor_name,
            "visitor_phone": appointment.visitor_phone,
            "visitor_id_card": appointment.visitor_id_card,
            "visitor_company": appointment.visitor_company,
            "host_department": appointment.host_department,
            "host_name": appointment.host_name,
            "host_phone": appointment.host_phone,
            "visit_date": appointment.visit_date.isoformat() if appointment.visit_date else None,
            "visit_start_time": appointment.visit_start_time.isoformat() if appointment.visit_start_time else None,
            "visit_end_time": appointment.visit_end_time.isoformat() if appointment.visit_end_time else None,
            "visit_reason": appointment.visit_reason,
            "visit_area": appointment.visit_area,
            "visitor_count": appointment.visitor_count,
            "vehicle_info": appointment.vehicle_info,
            "carry_items": appointment.carry_items,
            "status": appointment.status,
            "status_name": AppointmentStatus.get_status_name(appointment.status),
            "version": appointment.version,
            "is_overdue": appointment.is_overdue,
            "reception_confirm_status": appointment.reception_confirm_status,
            "departure_archive_status": appointment.departure_archive_status,
            "deadline": appointment.deadline.isoformat() if appointment.deadline else None,
            "current_handler_role": appointment.current_handler_role,
            "current_handler_role_name": Role.get_role_name(appointment.current_handler_role) if appointment.current_handler_role else None,
            "created_by": appointment.created_by,
            "created_at": appointment.created_at.isoformat() if appointment.created_at else None,
            "updated_at": appointment.updated_at.isoformat() if appointment.updated_at else None,
            "attachments": [
                {
                    "id": att.id,
                    "appointment_id": att.appointment_id,
                    "file_name": att.file_name,
                    "file_path": att.file_path,
                    "file_type": att.file_type,
                    "file_size": att.file_size,
                    "evidence_type": att.evidence_type,
                    "evidence_type_name": EvidenceType.get_name(att.evidence_type),
                    "uploader_id": att.uploader_id,
                    "uploaded_at": att.uploaded_at.isoformat() if att.uploaded_at else None,
                    "is_required": att.is_required,
                    "is_valid": att.is_valid
                }
                for att in appointment.attachments
            ]
        }
        return data

    @staticmethod
    async def get_appointment_detail(
        db: AsyncSession,
        appointment_id: int,
        current_role: str,
        current_user_id: int
    ) -> Optional[Dict]:
        query = select(VisitorAppointment).options(
            selectinload(VisitorAppointment.attachments),
            selectinload(VisitorAppointment.processing_records),
            selectinload(VisitorAppointment.audit_remarks),
            selectinload(VisitorAppointment.exception_reasons)
        ).where(VisitorAppointment.id == appointment_id)

        result = await db.execute(query)
        appointment = result.scalar_one_or_none()

        if not appointment:
            return None

        data = await VisitorService._serialize_appointment(appointment)

        records_filtered = []
        for record in appointment.processing_records:
            if can_view_records(current_role, record.handler_role):
                records_filtered.append({
                    "id": record.id,
                    "operation": record.operation,
                    "from_status": record.from_status,
                    "from_status_name": AppointmentStatus.get_status_name(record.from_status) if record.from_status else None,
                    "to_status": record.to_status,
                    "to_status_name": AppointmentStatus.get_status_name(record.to_status),
                    "handler_id": record.handler_id,
                    "handler_role": record.handler_role,
                    "handler_role_name": Role.get_role_name(record.handler_role),
                    "handler_name": record.handler_name,
                    "remark": record.remark,
                    "evidence": record.evidence,
                    "version": record.version,
                    "created_at": record.created_at.isoformat() if record.created_at else None
                })

        data["processing_records"] = records_filtered

        data["audit_remarks"] = [
            {
                "id": ar.id,
                "remark": ar.remark,
                "status_label": ar.status_label,
                "operator_name": ar.operator_name,
                "operator_role": ar.operator_role,
                "operator_role_name": Role.get_role_name(ar.operator_role) if ar.operator_role else None,
                "created_at": ar.created_at.isoformat() if ar.created_at else None
            }
            for ar in appointment.audit_remarks
            if can_view_records(current_role, ar.operator_role) if ar.operator_role else True
        ]

        data["exception_reasons"] = [
            {
                "id": er.id,
                "exception_type": er.exception_type,
                "exception_type_name": er.exception_type,
                "reason": er.reason,
                "correction_advice": er.correction_advice,
                "reporter_name": er.reporter_name,
                "reporter_role": er.reporter_role,
                "reporter_role_name": Role.get_role_name(er.reporter_role) if er.reporter_role else None,
                "is_resolved": er.is_resolved,
                "resolved_at": er.resolved_at.isoformat() if er.resolved_at else None,
                "created_at": er.created_at.isoformat() if er.created_at else None
            }
            for er in appointment.exception_reasons
        ]

        return data

    @staticmethod
    async def create_appointment(
        db: AsyncSession,
        appointment_data: Dict,
        creator_id: int,
        creator_role: str
    ) -> VisitorAppointment:
        from datetime import time as dt_time
        from app.services.batch_service import BatchImportService

        appointment_no = BatchImportService.generate_appointment_no()

        data = dict(appointment_data)
        for field in ["visit_start_time", "visit_end_time"]:
            if field in data and data[field] and isinstance(data[field], str):
                parts = data[field].split(":")
                if len(parts) >= 2:
                    data[field] = dt_time(hour=int(parts[0]), minute=int(parts[1]))

        appointment = VisitorAppointment(
            appointment_no=appointment_no,
            status=AppointmentStatus.DRAFT,
            version=1,
            created_by=creator_id,
            **data
        )
        db.add(appointment)
        await db.flush()

        ledger = VisitorLedger(
            appointment_id=appointment.id,
            appointment_no=appointment_no,
            visitor_name=data.get("visitor_name", ""),
            visitor_phone=data.get("visitor_phone", ""),
            host_department=data.get("host_department", ""),
            visit_date=data.get("visit_date"),
            visit_start_time=data.get("visit_start_time"),
            visit_end_time=data.get("visit_end_time"),
            visit_reason=data.get("visit_reason", ""),
            final_status=AppointmentStatus.DRAFT,
            reception_confirm_status="PENDING",
            departure_archive_status="PENDING",
            processing_result="草稿待提交",
            batch_no=appointment.batch_no,
            import_source=appointment.import_source
        )
        db.add(ledger)

        await db.commit()
        await db.refresh(appointment)
        return appointment

    @staticmethod
    async def update_appointment(
        db: AsyncSession,
        appointment_id: int,
        update_data: Dict,
        operator_id: int,
        operator_role: str
    ) -> Optional[VisitorAppointment]:
        from datetime import time as dt_time

        query = select(VisitorAppointment).where(VisitorAppointment.id == appointment_id)
        result = await db.execute(query)
        appointment = result.scalar_one_or_none()

        if not appointment:
            return None

        if appointment.status != AppointmentStatus.DRAFT and \
           appointment.status != AppointmentStatus.RETURNED_FOR_CORRECTION:
            raise ValueError("只能编辑草稿或退回补正状态的预约")

        if operator_role == Role.REGISTRAR and appointment.created_by != operator_id:
            raise ValueError("只能编辑自己创建的预约")

        data = dict(update_data)
        for field in ["visit_start_time", "visit_end_time"]:
            if field in data and data[field] and isinstance(data[field], str):
                parts = data[field].split(":")
                if len(parts) >= 2:
                    data[field] = dt_time(hour=int(parts[0]), minute=int(parts[1]))

        for key, value in data.items():
            if hasattr(appointment, key) and key not in [
                "id", "appointment_no", "status", "version",
                "created_by", "created_at", "updated_at"
            ]:
                setattr(appointment, key, value)

        appointment.version += 1
        appointment.updated_at = datetime.now()

        await db.commit()
        await db.refresh(appointment)
        return appointment

    @staticmethod
    async def add_audit_remark(
        db: AsyncSession,
        appointment_id: int,
        remark: str,
        status_label: str,
        operator_id: int,
        operator_name: str,
        operator_role: str,
        batch_diff: str = None,
        failure_reason: str = None
    ) -> AuditRemark:
        from sqlalchemy import select

        if status_label not in get_audit_status_labels():
            raise ValueError(f"状态标签必须是以下之一：{get_audit_status_labels()}")

        query = select(VisitorAppointment).where(VisitorAppointment.id == appointment_id)
        result = await db.execute(query)
        appointment = result.scalar_one_or_none()

        audit_remark = AuditRemark(
            appointment_id=appointment_id,
            remark=remark,
            status_label=status_label,
            operator_id=operator_id,
            operator_name=operator_name,
            operator_role=operator_role,
            batch_no=appointment.batch_no if appointment else None,
            import_source=appointment.import_source if appointment else None,
            batch_diff=batch_diff,
            failure_reason=failure_reason
        )
        db.add(audit_remark)
        await db.commit()
        await db.refresh(audit_remark)
        return audit_remark

    @staticmethod
    async def get_statistics(
        db: AsyncSession,
        current_role: str,
        current_user_id: int
    ) -> Dict:
        base_query = select(VisitorAppointment)
        conditions = []

        if current_role == Role.REGISTRAR:
            conditions.append(VisitorAppointment.created_by == current_user_id)
        elif current_role == Role.SUPERVISOR:
            conditions.append(VisitorAppointment.status.in_([
                AppointmentStatus.PENDING_REVIEW,
                AppointmentStatus.UNDER_REVIEW
            ]))
        elif current_role == Role.REVIEWER:
            conditions.append(VisitorAppointment.status.in_([
                AppointmentStatus.PENDING_FINAL_REVIEW,
                AppointmentStatus.APPROVED
            ]))

        if conditions:
            base_query = base_query.where(and_(*conditions))

        subquery = base_query.subquery()

        counts_query = select(
            func.count(subquery.c.id).label("total"),
            func.sum(case((subquery.c.status == AppointmentStatus.DRAFT, 1), else_=0)).label("draft"),
            func.sum(case((subquery.c.status == AppointmentStatus.PENDING_REVIEW, 1), else_=0)).label("pending_review"),
            func.sum(case((subquery.c.status == AppointmentStatus.UNDER_REVIEW, 1), else_=0)).label("under_review"),
            func.sum(case((subquery.c.status == AppointmentStatus.PENDING_FINAL_REVIEW, 1), else_=0)).label("pending_final"),
            func.sum(case((subquery.c.status == AppointmentStatus.APPROVED, 1), else_=0)).label("approved"),
            func.sum(case((subquery.c.status == AppointmentStatus.REJECTED, 1), else_=0)).label("rejected"),
            func.sum(case((subquery.c.status == AppointmentStatus.RETURNED_FOR_CORRECTION, 1), else_=0)).label("returned"),
            func.sum(case((subquery.c.status == AppointmentStatus.DEPARTURE_ARCHIVED, 1), else_=0)).label("archived"),
            func.sum(case((subquery.c.status == AppointmentStatus.OVERDUE, 1), else_=0)).label("overdue"),
            func.sum(case((subquery.c.is_overdue == True, 1), else_=0)).label("is_overdue")
        )

        result = await db.execute(counts_query)
        row = result.one()

        return {
            "total": row.total or 0,
            "draft": row.draft or 0,
            "pending_review": row.pending_review or 0,
            "under_review": row.under_review or 0,
            "pending_final_review": row.pending_final or 0,
            "approved": row.approved or 0,
            "rejected": row.rejected or 0,
            "returned_for_correction": row.returned or 0,
            "departure_archived": row.archived or 0,
            "overdue": row.overdue or 0,
            "is_overdue": row.is_overdue or 0
        }

    @staticmethod
    async def upload_attachment(
        db: AsyncSession,
        appointment_id: int,
        file_name: str,
        file_path: str,
        file_type: str,
        file_size: int,
        evidence_type: str,
        uploader_id: int,
        is_required: bool = False
    ) -> Attachment:
        from sqlalchemy import select

        query = select(VisitorAppointment).where(VisitorAppointment.id == appointment_id)
        result = await db.execute(query)
        appointment = result.scalar_one_or_none()

        if not appointment:
            raise ValueError("预约记录不存在")

        attachment = Attachment(
            appointment_id=appointment_id,
            file_name=file_name,
            file_path=file_path,
            file_type=file_type,
            file_size=file_size,
            evidence_type=evidence_type,
            uploader_id=uploader_id,
            is_required=is_required,
            is_valid=True
        )
        db.add(attachment)
        await db.commit()
        await db.refresh(attachment)
        return attachment

    @staticmethod
    async def get_attachments(
        db: AsyncSession,
        appointment_id: int
    ) -> List[Attachment]:
        from sqlalchemy import select

        query = select(Attachment).where(Attachment.appointment_id == appointment_id)
        result = await db.execute(query)
        return result.scalars().all()

    @staticmethod
    async def get_ledger(
        db: AsyncSession,
        filters: Dict[str, Any] = None,
        page: int = 1,
        page_size: int = 20
    ) -> Dict:
        filters = filters or {}
        query = select(VisitorLedger).options(
            selectinload(VisitorLedger.appointment)
        )

        conditions = []

        if "visitor_name" in filters and filters["visitor_name"]:
            conditions.append(VisitorLedger.visitor_name.like(f"%{filters['visitor_name']}%"))

        if "visitor_phone" in filters and filters["visitor_phone"]:
            conditions.append(VisitorLedger.visitor_phone.like(f"%{filters['visitor_phone']}%"))

        if "host_department" in filters and filters["host_department"]:
            conditions.append(VisitorLedger.host_department.like(f"%{filters['host_department']}%"))

        if "final_status" in filters and filters["final_status"]:
            conditions.append(VisitorLedger.final_status == filters["final_status"])

        if "visit_date_start" in filters and filters["visit_date_start"]:
            conditions.append(VisitorLedger.visit_date >= filters["visit_date_start"])

        if "visit_date_end" in filters and filters["visit_date_end"]:
            conditions.append(VisitorLedger.visit_date <= filters["visit_date_end"])

        if "batch_no" in filters and filters["batch_no"]:
            conditions.append(VisitorLedger.batch_no == filters["batch_no"])

        if "appointment_no" in filters and filters["appointment_no"]:
            conditions.append(VisitorLedger.appointment_no.like(f"%{filters['appointment_no']}%"))

        if "reception_confirm_status" in filters and filters["reception_confirm_status"]:
            conditions.append(
                VisitorLedger.reception_confirm_status == filters["reception_confirm_status"]
            )

        if "departure_archive_status" in filters and filters["departure_archive_status"]:
            conditions.append(
                VisitorLedger.departure_archive_status == filters["departure_archive_status"]
            )

        if "import_source" in filters and filters["import_source"]:
            conditions.append(VisitorLedger.import_source == filters["import_source"])

        if conditions:
            query = query.where(and_(*conditions))

        count_query = select(func.count()).select_from(query.subquery())
        total_result = await db.execute(count_query)
        total = total_result.scalar()

        query = query.order_by(desc(VisitorLedger.created_at))
        query = query.offset((page - 1) * page_size).limit(page_size)

        result = await db.execute(query)
        ledgers = result.scalars().all()

        items = []
        for ledger in ledgers:
            items.append({
                "id": ledger.id,
                "appointment_id": ledger.appointment_id,
                "appointment_no": ledger.appointment_no,
                "visitor_name": ledger.visitor_name,
                "visitor_phone": ledger.visitor_phone,
                "host_department": ledger.host_department,
                "visit_date": ledger.visit_date.isoformat() if ledger.visit_date else None,
                "visit_start_time": ledger.visit_start_time.isoformat() if ledger.visit_start_time else None,
                "visit_end_time": ledger.visit_end_time.isoformat() if ledger.visit_end_time else None,
                "visit_reason": ledger.visit_reason,
                "final_status": ledger.final_status,
                "final_status_name": AppointmentStatus.get_status_name(ledger.final_status) if ledger.final_status else None,
                "processing_result": ledger.processing_result,
                "reception_confirm_status": ledger.reception_confirm_status,
                "departure_archive_status": ledger.departure_archive_status,
                "batch_no": ledger.batch_no,
                "import_source": ledger.import_source,
                "created_at": ledger.created_at.isoformat() if ledger.created_at else None,
                "updated_at": ledger.updated_at.isoformat() if ledger.updated_at else None
            })

        return {
            "items": items,
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": (total + page_size - 1) // page_size
        }
