from typing import Optional, List, Dict, Any
from datetime import datetime, date
from sqlalchemy.orm import Session

from app.core.constants import (
    BillStatus,
    STATUS_NAMES,
    OperationType,
    OPERATION_NAMES,
    Role,
    ROLE_NAMES,
)
from app.models.audit_log import AuditLog
from app.models.processing_record import ProcessingRecord
from app.models.energy_bill import EnergyBill
from app.schemas.common import AuditLogResponse, ProcessingRecordResponse


class AuditService:
    def __init__(self, db: Session):
        self.db = db

    def log_operation(
        self,
        operation_type: OperationType,
        operator: str,
        operator_role: Role,
        bill_id: Optional[int] = None,
        batch_no: Optional[str] = None,
        previous_status: Optional[BillStatus] = None,
        current_status: Optional[BillStatus] = None,
        previous_handler: Optional[str] = None,
        current_handler: Optional[str] = None,
        bill_version: Optional[int] = None,
        change_content: Optional[str] = None,
        failure_reason: Optional[str] = None,
        audit_remark: Optional[str] = None,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None,
    ) -> AuditLog:
        log = AuditLog(
            bill_id=bill_id,
            batch_no=batch_no,
            operation_type=operation_type.value,
            operator=operator,
            operator_role=operator_role.value,
            previous_status=previous_status.value if previous_status else None,
            current_status=current_status.value if current_status else None,
            previous_handler=previous_handler,
            current_handler=current_handler,
            bill_version=bill_version,
            change_content=change_content,
            failure_reason=failure_reason,
            audit_remark=audit_remark,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        self.db.add(log)
        self.db.flush()
        return log

    def create_processing_record(
        self,
        bill_id: int,
        operation_type: OperationType,
        operator: str,
        operator_role: Role,
        previous_status: Optional[BillStatus],
        current_status: BillStatus,
        processing_opinion: str,
        audit_remark: Optional[str] = None,
        exception_reason: Optional[str] = None,
        deadline: Optional[datetime] = None,
        responsible_person: Optional[str] = None,
    ) -> ProcessingRecord:
        record = ProcessingRecord(
            bill_id=bill_id,
            operation_type=operation_type.value,
            operator=operator,
            operator_role=operator_role.value,
            previous_status=previous_status.value if previous_status else None,
            current_status=current_status.value,
            processing_opinion=processing_opinion,
            audit_remark=audit_remark,
            exception_reason=exception_reason,
            deadline=deadline,
            responsible_person=responsible_person,
        )
        self.db.add(record)
        self.db.flush()
        return record

    @staticmethod
    def _parse_date_range(
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ):
        start_dt = None
        end_dt = None
        if start_date:
            try:
                if isinstance(start_date, str):
                    if len(start_date) == 10:  # YYYY-MM-DD
                        start_dt = datetime.strptime(start_date, "%Y-%m-%d")
                    else:
                        start_dt = datetime.fromisoformat(start_date.replace("Z", "+00:00"))
                else:
                    start_dt = datetime.combine(start_date, datetime.min.time())
            except (ValueError, TypeError):
                raise ValueError(f"开始日期格式无效: {start_date}，要求 YYYY-MM-DD")
        if end_date:
            try:
                if isinstance(end_date, str):
                    if len(end_date) == 10:  # YYYY-MM-DD → 补到当天 23:59:59.999
                        end_dt = datetime.strptime(end_date, "%Y-%m-%d").replace(
                            hour=23, minute=59, second=59, microsecond=999999
                        )
                    else:
                        end_dt = datetime.fromisoformat(end_date.replace("Z", "+00:00"))
                else:
                    end_dt = datetime.combine(end_date, datetime.max.time())
            except (ValueError, TypeError):
                raise ValueError(f"结束日期格式无效: {end_date}，要求 YYYY-MM-DD")
        return start_dt, end_dt

    def get_audit_logs(
        self,
        bill_id: Optional[int] = None,
        batch_no: Optional[str] = None,
        operator: Optional[str] = None,
        operation_type: Optional[str] = None,
        bill_no: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        page: int = 1,
        page_size: int = 100,
    ) -> Dict[str, Any]:
        query = self.db.query(AuditLog)
        
        if bill_id:
            query = query.filter(AuditLog.bill_id == bill_id)
        if batch_no:
            query = query.filter(AuditLog.batch_no == batch_no)
        if operator:
            query = query.filter(AuditLog.operator == operator)
        if operation_type:
            valid_types = [e.value for e in OperationType]
            if operation_type not in valid_types:
                raise ValueError(
                    f"操作类型无效: {operation_type}，允许值: {', '.join(valid_types)}"
                )
            query = query.filter(AuditLog.operation_type == operation_type)
        if bill_no:
            query = query.join(EnergyBill, AuditLog.bill_id == EnergyBill.id).filter(
                EnergyBill.bill_no.like(f"%{bill_no}%")
            )
        
        start_dt, end_dt = self._parse_date_range(start_date, end_date)
        if start_dt:
            query = query.filter(AuditLog.created_at >= start_dt)
        if end_dt:
            query = query.filter(AuditLog.created_at <= end_dt)
        
        total = query.count()
        total_pages = (total + page_size - 1) // page_size
        
        logs = query.order_by(AuditLog.created_at.desc()) \
            .offset((page - 1) * page_size) \
            .limit(page_size) \
            .all()
        
        return {
            "items": [self._format_audit_log(log) for log in logs],
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
        }

    def get_processing_records(
        self,
        bill_id: int,
        page: int = 1,
        page_size: int = 50,
    ) -> Dict[str, Any]:
        query = self.db.query(ProcessingRecord).filter(
            ProcessingRecord.bill_id == bill_id
        )
        
        total = query.count()
        total_pages = (total + page_size - 1) // page_size
        
        records = query.order_by(ProcessingRecord.created_at.desc()) \
            .offset((page - 1) * page_size) \
            .limit(page_size) \
            .all()
        
        return {
            "items": [self._format_processing_record(r) for r in records],
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
        }

    def _format_audit_log(self, log: AuditLog) -> AuditLogResponse:
        return AuditLogResponse(
            id=log.id,
            bill_id=log.bill_id,
            batch_no=log.batch_no,
            operation_type=log.operation_type,
            operation_type_name=OPERATION_NAMES.get(OperationType(log.operation_type), log.operation_type),
            operator=log.operator,
            operator_role=log.operator_role,
            operator_role_name=ROLE_NAMES.get(Role(log.operator_role), log.operator_role) if log.operator_role else None,
            previous_status=log.previous_status,
            previous_status_name=STATUS_NAMES.get(BillStatus(log.previous_status), log.previous_status) if log.previous_status else None,
            current_status=log.current_status,
            current_status_name=STATUS_NAMES.get(BillStatus(log.current_status), log.current_status) if log.current_status else None,
            previous_handler=log.previous_handler,
            current_handler=log.current_handler,
            bill_version=log.bill_version,
            change_content=log.change_content,
            failure_reason=log.failure_reason,
            audit_remark=log.audit_remark,
            ip_address=log.ip_address,
            created_at=log.created_at,
        )

    def _format_processing_record(self, record: ProcessingRecord) -> ProcessingRecordResponse:
        return ProcessingRecordResponse(
            id=record.id,
            bill_id=record.bill_id,
            operation_type=record.operation_type,
            operation_type_name=OPERATION_NAMES.get(OperationType(record.operation_type), record.operation_type),
            operator=record.operator,
            operator_role=record.operator_role,
            operator_role_name=ROLE_NAMES.get(Role(record.operator_role), record.operator_role) if record.operator_role else None,
            previous_status=record.previous_status,
            previous_status_name=STATUS_NAMES.get(BillStatus(record.previous_status), record.previous_status) if record.previous_status else None,
            current_status=record.current_status,
            current_status_name=STATUS_NAMES.get(BillStatus(record.current_status), record.current_status),
            processing_opinion=record.processing_opinion,
            audit_remark=record.audit_remark,
            exception_reason=record.exception_reason,
            deadline=record.deadline,
            responsible_person=record.responsible_person,
            created_at=record.created_at,
        )

    def get_bill_audit_trail(self, bill_id: int) -> Dict[str, Any]:
        bill = self.db.query(EnergyBill).filter(EnergyBill.id == bill_id).first()
        if not bill:
            raise ValueError(f"能耗账单 {bill_id} 不存在")
        
        audit_logs_result = self.get_audit_logs(bill_id=bill_id, page=1, page_size=200)
        processing_records_result = self.get_processing_records(bill_id=bill_id, page=1, page_size=200)
        audit_logs = audit_logs_result["items"]
        processing_records = processing_records_result["items"]
        
        return {
            "bill_id": bill_id,
            "bill_no": bill.bill_no,
            "current_status": bill.status,
            "current_status_name": STATUS_NAMES.get(BillStatus(bill.status), bill.status),
            "current_version": bill.version,
            "audit_logs": audit_logs,
            "processing_records": processing_records,
            "status_history": self._build_status_history(audit_logs),
        }

    def _build_status_history(self, audit_logs: List[AuditLogResponse]) -> List[Dict[str, Any]]:
        history = []
        for log in audit_logs:
            if log.previous_status or log.current_status:
                history.append({
                    "timestamp": log.created_at,
                    "operator": log.operator,
                    "operator_role_name": log.operator_role_name,
                    "operation_type_name": log.operation_type_name,
                    "previous_status_name": log.previous_status_name,
                    "current_status_name": log.current_status_name,
                    "change_content": log.change_content,
                    "failure_reason": log.failure_reason,
                    "audit_remark": log.audit_remark,
                })
        return history
