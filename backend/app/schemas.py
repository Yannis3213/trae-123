from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime
from enum import Enum


class ApplicationStatus(str, Enum):
    PENDING_REVIEW = "pending_review"
    REVIEW_PASSED = "review_passed"
    SYNCED = "synced"


class ExceptionReasonCode(str, Enum):
    MISSING_EVIDENCE = "missing_evidence"
    UNAUTHORIZED = "unauthorized"
    OLD_VERSION = "old_version"
    STATUS_CONFLICT = "status_conflict"


class EvidenceType(str, Enum):
    ID_CARD = "id_card"
    DRIVING_LICENSE = "driving_license"
    SIGNATURE = "signature"
    OTHER = "other"


class WarningLevel(str, Enum):
    NORMAL = "normal"
    WARNING = "warning"
    DANGER = "danger"


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    token: str
    userId: str
    username: str
    name: str
    role: str


class EvidenceBase(BaseModel):
    type: EvidenceType
    name: str
    url: str


class EvidenceCreate(EvidenceBase):
    pass


class Evidence(EvidenceBase):
    id: str
    applicationId: str
    uploadedAt: str

    class Config:
        from_attributes = True


class ProcessRecordBase(BaseModel):
    operator: str
    operatorRole: str
    action: str
    fromStatus: Optional[str] = None
    toStatus: Optional[str] = None
    remark: Optional[str] = None


class ProcessRecordCreate(ProcessRecordBase):
    applicationId: str


class ProcessRecord(ProcessRecordBase):
    id: str
    applicationId: str
    createdAt: str

    class Config:
        from_attributes = True


class AuditNoteBase(BaseModel):
    author: str
    content: str


class AuditNoteCreate(AuditNoteBase):
    applicationId: str


class AuditNote(AuditNoteBase):
    id: str
    applicationId: str
    createdAt: str

    class Config:
        from_attributes = True


class ExceptionReasonBase(BaseModel):
    reasonCode: ExceptionReasonCode
    reasonDetail: str
    reportedBy: str


class ExceptionReasonCreate(ExceptionReasonBase):
    applicationId: str


class ExceptionReason(ExceptionReasonBase):
    id: str
    applicationId: str
    createdAt: str

    class Config:
        from_attributes = True


class TestDriveApplicationBase(BaseModel):
    customerName: str
    phone: str
    idCard: str
    carModel: str
    testDriveDate: str
    testDriveTime: str


class TestDriveApplicationCreate(TestDriveApplicationBase):
    evidences: Optional[List[EvidenceCreate]] = None


class TestDriveApplicationUpdate(BaseModel):
    status: Optional[ApplicationStatus] = None
    exceptionReason: Optional[str] = None
    rectificationNote: Optional[str] = None


class TestDriveApplicationRectify(BaseModel):
    rectificationNote: str
    evidences: Optional[List[EvidenceCreate]] = None


class StatusUpdateRequest(BaseModel):
    status: ApplicationStatus
    currentVersion: int
    remark: Optional[str] = None


class BatchProcessItem(BaseModel):
    id: str
    currentVersion: int


class BatchProcessRequest(BaseModel):
    items: List[BatchProcessItem]
    targetStatus: ApplicationStatus
    remark: Optional[str] = None


class BatchFailure(BaseModel):
    id: str
    reason: ExceptionReasonCode
    message: str


class BatchResult(BaseModel):
    success: List[str]
    failed: List[BatchFailure]


class TestDriveApplication(TestDriveApplicationBase):
    id: str
    status: ApplicationStatus
    createdBy: str
    createdAt: str
    updatedAt: str
    version: int
    exceptionReason: Optional[str] = None
    rectificationNote: Optional[str] = None
    evidences: List[Evidence] = []
    processRecords: List[ProcessRecord] = []
    auditNotes: List[AuditNote] = []
    exceptionReasons: List[ExceptionReason] = []

    class Config:
        from_attributes = True


class QueueStats(BaseModel):
    advisor: int
    technician: int
    manager: int


class MonthlyBoardItem(BaseModel):
    applicationId: str
    customerName: str
    carModel: str
    status: ApplicationStatus
    responsiblePerson: str
    deadline: str
    warningLevel: WarningLevel
