from dataclasses import dataclass
from datetime import datetime
from typing import Optional, List, Dict, Any


@dataclass
class User:
    id: int
    username: str
    password_hash: str
    role: str
    department: Optional[str]
    name: str
    created_at: Optional[str] = None


@dataclass
class MedicalEvent:
    id: int
    event_no: str
    patient_name: str
    patient_id: str
    department: str
    event_type: str
    event_level: str
    event_date: str
    description: Optional[str]
    status: str
    created_at: str
    updated_at: str
    created_by: Optional[int]
    current_handler: Optional[int]
    version: int
    is_overdue: int
    is_missing_material: int
    conflict_flag: int


@dataclass
class Attachment:
    id: int
    event_id: int
    file_name: str
    file_path: str
    file_size: Optional[int]
    upload_by: Optional[int]
    upload_at: str


@dataclass
class ProcessingRecord:
    id: int
    event_id: int
    action: str
    operator: Optional[int]
    operator_role: Optional[str]
    status_before: Optional[str]
    status_after: Optional[str]
    evidence: Optional[str]
    remark: Optional[str]
    description: Optional[str]
    created_at: str


@dataclass
class AuditNote:
    id: int
    event_id: int
    note_type: str
    content: str
    author: Optional[int]
    created_at: str


@dataclass
class ExceptionReason:
    id: int
    event_id: int
    exception_type: str
    reason: str
    detail: Optional[str]
    handled: int
    created_at: str
    handled_at: Optional[str]


@dataclass
class ImportRecord:
    id: int
    import_batch_no: str
    file_name: str
    total_count: int
    success_count: int
    fail_count: int
    import_type: str
    status: str
    created_at: str
    retry_count: int
    fail_details: Optional[str]


def row_to_user(row) -> User:
    return User(
        id=row["id"],
        username=row["username"],
        password_hash=row["password_hash"],
        role=row["role"],
        department=row["department"],
        name=row["name"],
        created_at=row["created_at"],
    )


def row_to_event(row) -> MedicalEvent:
    return MedicalEvent(
        id=row["id"],
        event_no=row["event_no"],
        patient_name=row["patient_name"],
        patient_id=row["patient_id"],
        department=row["department"],
        event_type=row["event_type"],
        event_level=row["event_level"],
        event_date=row["event_date"],
        description=row["description"],
        status=row["status"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        created_by=row["created_by"],
        current_handler=row["current_handler"],
        version=row["version"],
        is_overdue=row["is_overdue"],
        is_missing_material=row["is_missing_material"],
        conflict_flag=row["conflict_flag"],
    )


def row_to_attachment(row) -> Attachment:
    return Attachment(
        id=row["id"],
        event_id=row["event_id"],
        file_name=row["file_name"],
        file_path=row["file_path"],
        file_size=row["file_size"],
        upload_by=row["upload_by"],
        upload_at=row["upload_at"],
    )


def row_to_processing_record(row) -> ProcessingRecord:
    return ProcessingRecord(
        id=row["id"],
        event_id=row["event_id"],
        action=row["action"],
        operator=row["operator"],
        operator_role=row["operator_role"],
        status_before=row["status_before"],
        status_after=row["status_after"],
        evidence=row["evidence"],
        remark=row["remark"],
        description=row["description"] if "description" in row.keys() else None,
        created_at=row["created_at"],
    )


def row_to_audit_note(row) -> AuditNote:
    return AuditNote(
        id=row["id"],
        event_id=row["event_id"],
        note_type=row["note_type"],
        content=row["content"],
        author=row["author"],
        created_at=row["created_at"],
    )


def row_to_exception_reason(row) -> ExceptionReason:
    return ExceptionReason(
        id=row["id"],
        event_id=row["event_id"],
        exception_type=row["exception_type"],
        reason=row["reason"],
        detail=row["detail"],
        handled=row["handled"],
        created_at=row["created_at"],
        handled_at=row["handled_at"],
    )


def row_to_import_record(row) -> ImportRecord:
    return ImportRecord(
        id=row["id"],
        import_batch_no=row["import_batch_no"],
        file_name=row["file_name"],
        total_count=row["total_count"],
        success_count=row["success_count"],
        fail_count=row["fail_count"],
        import_type=row["import_type"],
        status=row["status"],
        created_at=row["created_at"],
        retry_count=row["retry_count"],
        fail_details=row["fail_details"],
    )
