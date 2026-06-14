from typing import List, Dict, Optional, Tuple
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_

from app.models import VisitorAppointment, ProcessingRecord, Attachment, VisitorLedger
from app.services.permissions import (
    AppointmentStatus, can_transition, get_next_handler_role,
    calculate_deadline, check_evidence_completeness, is_overdue,
    Role, can_operate, Operation, ExceptionType
)


class StateTransitionError(Exception):
    def __init__(self, message: str, error_type: str, correction_role: str = None):
        super().__init__(message)
        self.error_type = error_type
        self.correction_role = correction_role


class StateService:

    @staticmethod
    async def validate_transition(
        db: AsyncSession,
        appointment: VisitorAppointment,
        target_status: str,
        current_role: str,
        current_user_id: int,
        evidence_types: List[str] = None,
        provided_version: int = None
    ) -> Tuple[bool, Optional[str], Optional[Dict]]:

        if provided_version is not None and provided_version != appointment.version:
            return False, "版本冲突，请刷新后重试", {
                "error_type": ExceptionType.VERSION_CONFLICT,
                "server_version": appointment.version,
                "provided_version": provided_version
            }

        if appointment.status == AppointmentStatus.OVERDUE and target_status != AppointmentStatus.CANCELLED:
            return False, "该预约已超期，无法进行操作", {
                "error_type": ExceptionType.OVERDUE
            }

        if not can_transition(appointment.status, target_status):
            return False, f"状态冲突：无法从 {AppointmentStatus.get_status_name(appointment.status)} 转换为 {AppointmentStatus.get_status_name(target_status)}", {
                "error_type": ExceptionType.STATUS_CONFLICT,
                "current_status": appointment.status,
                "target_status": target_status,
                "allowed_transitions": [t for t in [AppointmentStatus.get_status_name(s) for s in [
                    AppointmentStatus.PENDING_REVIEW,
                    AppointmentStatus.UNDER_REVIEW,
                    AppointmentStatus.PENDING_FINAL_REVIEW,
                    AppointmentStatus.RETURNED_FOR_CORRECTION,
                    AppointmentStatus.REJECTED,
                    AppointmentStatus.APPROVED
                ]]]
            }

        expected_role = get_next_handler_role(appointment.status)
        if expected_role and expected_role != current_role:
            return False, f"越权操作：当前角色 {Role.get_role_name(current_role)} 无权处理此状态的预约，应由 {Role.get_role_name(expected_role)} 处理", {
                "error_type": ExceptionType.UNAUTHORIZED_OPERATION,
                "expected_role": expected_role,
                "current_role": current_role,
                "correction_role": expected_role
            }

        if appointment.deadline and is_overdue(appointment.deadline):
            if target_status not in [AppointmentStatus.CANCELLED, AppointmentStatus.OVERDUE]:
                return False, "处理已超期，请先联系管理员或取消预约", {
                    "error_type": ExceptionType.OVERDUE,
                    "deadline": appointment.deadline.isoformat()
                }

        evidence_check = check_evidence_completeness(evidence_types or [], target_status)
        if not evidence_check["is_complete"] and target_status not in [
            AppointmentStatus.RETURNED_FOR_CORRECTION,
            AppointmentStatus.REJECTED,
            AppointmentStatus.CANCELLED
        ]:
            existing_evidence_types = set(
                [att.evidence_type for att in (getattr(appointment, 'attachments', None) or []) if att.is_valid]
            )
            provided_set = set(evidence_types or [])
            combined_evidence = list(provided_set | existing_evidence_types)
            combined_check = check_evidence_completeness(combined_evidence, target_status)
            if not combined_check["is_complete"]:
                missing_names = combined_check["missing_evidence"]
                return False, f"材料缺失：缺少 {'、'.join(missing_names)}，请先上传相应证据材料", {
                    "error_type": ExceptionType.MISSING_MATERIALS,
                    "missing_evidence": combined_check["missing_evidence"],
                    "required_evidence": combined_check["required_evidence"],
                    "correction_role": Role.REGISTRAR
                }

        return True, None, None

    @staticmethod
    async def transition_state(
        db: AsyncSession,
        appointment: VisitorAppointment,
        target_status: str,
        operation: str,
        handler_id: int,
        handler_role: str,
        handler_name: str,
        remark: str = None,
        evidence: Dict = None,
        batch_diff: str = None,
        failure_reason: str = None,
        is_batch: bool = False
    ) -> VisitorAppointment:

        if not can_operate(handler_role, operation):
            raise StateTransitionError(
                f"角色 {Role.get_role_name(handler_role)} 无权执行操作 {operation}",
                ExceptionType.UNAUTHORIZED_OPERATION,
                handler_role
            )

        from_status = appointment.status

        appointment.status = target_status
        appointment.version += 1
        appointment.updated_at = datetime.now()

        next_role = get_next_handler_role(target_status)
        appointment.current_handler_role = next_role
        appointment.current_handler_id = None if from_status == target_status else appointment.current_handler_id

        if target_status in [
            AppointmentStatus.PENDING_REVIEW,
            AppointmentStatus.UNDER_REVIEW,
            AppointmentStatus.PENDING_FINAL_REVIEW,
            AppointmentStatus.APPROVED
        ]:
            appointment.deadline = calculate_deadline(target_status)
        elif target_status in [
            AppointmentStatus.REJECTED,
            AppointmentStatus.DEPARTURE_ARCHIVED,
            AppointmentStatus.CANCELLED
        ]:
            appointment.deadline = None

        if target_status == AppointmentStatus.OVERDUE:
            appointment.is_overdue = True

        evidence_dict = evidence or {}
        record = ProcessingRecord(
            appointment_id=appointment.id,
            operation=operation,
            from_status=from_status,
            to_status=target_status,
            handler_id=handler_id,
            handler_role=handler_role,
            handler_name=handler_name,
            remark=remark,
            evidence=evidence_dict,
            version=appointment.version,
            batch_no=appointment.batch_no,
            import_source=appointment.import_source,
            batch_diff=batch_diff,
            failure_reason=failure_reason,
            is_batch=is_batch
        )
        db.add(record)

        ledger_query = select(VisitorLedger).where(VisitorLedger.appointment_id == appointment.id)
        ledger_result = await db.execute(ledger_query)
        ledger = ledger_result.scalar_one_or_none()
        if ledger:
            ledger.final_status = target_status
            ledger.processing_result = AppointmentStatus.get_status_name(target_status)
            if target_status == AppointmentStatus.RECEPTION_CONFIRMED:
                ledger.reception_confirm_status = "CONFIRMED"
            if target_status == AppointmentStatus.DEPARTURE_ARCHIVED:
                ledger.departure_archive_status = "ARCHIVED"
            if target_status in [AppointmentStatus.REJECTED, AppointmentStatus.CANCELLED, AppointmentStatus.OVERDUE]:
                ledger.processing_result = AppointmentStatus.get_status_name(target_status)
            if batch_diff:
                ledger.batch_diff = batch_diff
            if failure_reason:
                ledger.failure_reason = failure_reason
            if appointment.batch_no:
                ledger.batch_no = appointment.batch_no
            if appointment.import_source:
                ledger.import_source = appointment.import_source

        await db.flush()
        return appointment

    @staticmethod
    async def check_overdue_appointments(db: AsyncSession) -> List[VisitorAppointment]:
        now = datetime.now()
        query = select(VisitorAppointment).where(
            and_(
                VisitorAppointment.status.notin_([
                    AppointmentStatus.DEPARTURE_ARCHIVED,
                    AppointmentStatus.REJECTED,
                    AppointmentStatus.CANCELLED,
                    AppointmentStatus.OVERDUE
                ]),
                VisitorAppointment.deadline.isnot(None),
                VisitorAppointment.deadline < now
            )
        )
        result = await db.execute(query)
        appointments = result.scalars().all()

        for apt in appointments:
            apt.status = AppointmentStatus.OVERDUE
            apt.is_overdue = True
            apt.updated_at = now

            record = ProcessingRecord(
                appointment_id=apt.id,
                operation="SYSTEM_OVERDUE",
                from_status=apt.status,
                to_status=AppointmentStatus.OVERDUE,
                handler_id=0,
                handler_role="SYSTEM",
                handler_name="系统",
                remark="系统自动标记为超期",
                evidence={},
                version=apt.version
            )
            db.add(record)

        await db.flush()
        return appointments
