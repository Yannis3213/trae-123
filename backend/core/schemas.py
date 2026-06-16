from datetime import date, datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class UserSchema(BaseModel):
    id: int
    username: str
    real_name: str
    role: str
    role_display: str
    department: str

    class Config:
        from_attributes = True


class LoginSchema(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    token: str
    user: UserSchema


class MealArrangementSchema(BaseModel):
    id: Optional[int] = None
    breakfast: str
    lunch: str
    dinner: str
    extra_meal: Optional[str] = ''
    dietary_requirements: Optional[str] = ''
    start_date: date
    end_date: date
    check_status: Optional[str] = 'not_started'
    check_status_display: Optional[str] = '未开始'
    check_remark: Optional[str] = ''
    checked_by: Optional[str] = ''
    checked_at: Optional[datetime] = None


class DietaryRestrictionSchema(BaseModel):
    id: Optional[int] = None
    has_allergy: Optional[bool] = False
    allergy_items: Optional[str] = ''
    has_diet_taboo: Optional[bool] = False
    taboo_items: Optional[str] = ''
    chronic_disease: Optional[str] = ''
    check_status: Optional[str] = 'not_started'
    check_status_display: Optional[str] = '未开始'
    check_result: Optional[str] = ''
    check_remark: Optional[str] = ''
    checked_by: Optional[str] = ''
    checked_at: Optional[datetime] = None


class SatisfactionFollowupSchema(BaseModel):
    id: Optional[int] = None
    followup_date: Optional[date] = None
    satisfaction_level: Optional[str] = ''
    followup_content: Optional[str] = ''
    problems: Optional[str] = ''
    improvement_measures: Optional[str] = ''
    followup_by: Optional[str] = ''
    followup_at: Optional[datetime] = None
    check_status: Optional[str] = 'not_started'
    check_status_display: Optional[str] = '未开始'


class EvidenceSchema(BaseModel):
    id: int
    evidence_type: str
    evidence_type_display: str
    title: str
    file_name: str
    file_size: int
    uploaded_by: str
    uploaded_at: datetime
    remark: str

    class Config:
        from_attributes = True


class OperationLogSchema(BaseModel):
    id: int
    operation_type: str
    operation_type_display: str
    operation_desc: str
    operator: str
    operated_at: datetime
    from_status: str
    to_status: str
    remark: str

    class Config:
        from_attributes = True


class OfflineLedgerSchema(BaseModel):
    id: int
    original_content: str
    source: str
    difference: str
    is_duplicate: bool
    duplicate_order_no: str
    processed: bool
    created_at: datetime

    class Config:
        from_attributes = True


class MealServiceOrderListSchema(BaseModel):
    id: int
    order_no: str
    elder_name: str
    elder_id_card: str
    room_no: str
    nursing_level: str
    status: str
    status_display: str
    version: int
    source: str
    batch_no: Optional[str] = None
    created_by: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class MealServiceOrderDetailSchema(BaseModel):
    id: int
    order_no: str
    elder_name: str
    elder_id_card: str
    room_no: str
    nursing_level: str
    status: str
    status_display: str
    version: int
    source: str
    batch_no: Optional[str] = None
    created_by: str
    created_at: datetime
    updated_by: str
    updated_at: datetime
    return_reason: str
    exception_desc: str
    meal_arrangement: Optional[MealArrangementSchema] = None
    dietary_restriction: Optional[DietaryRestrictionSchema] = None
    satisfaction_followup: Optional[SatisfactionFollowupSchema] = None
    evidences: List[EvidenceSchema] = []
    operation_logs: List[OperationLogSchema] = []
    offline_ledgers: List[OfflineLedgerSchema] = []
    can_submit: bool = False
    can_audit_pass: bool = False
    can_audit_reject: bool = False
    can_verify_pass: bool = False
    can_verify_reject: bool = False
    can_correct: bool = False
    can_edit: bool = False
    can_archive: bool = False
    can_upload_evidence: bool = False
    can_delete_evidence: bool = False
    can_audit_form: bool = False
    can_verify_form: bool = False
    can_correct_form: bool = False

    class Config:
        from_attributes = True


class MealServiceOrderCreateSchema(BaseModel):
    elder_name: str
    elder_id_card: str
    room_no: str
    nursing_level: str
    breakfast: str
    lunch: str
    dinner: str
    extra_meal: Optional[str] = ''
    dietary_requirements: Optional[str] = ''
    start_date: date
    end_date: date
    has_allergy: Optional[bool] = False
    allergy_items: Optional[str] = ''
    has_diet_taboo: Optional[bool] = False
    taboo_items: Optional[str] = ''
    chronic_disease: Optional[str] = ''


class MealServiceOrderUpdateSchema(BaseModel):
    elder_name: Optional[str] = None
    elder_id_card: Optional[str] = None
    room_no: Optional[str] = None
    nursing_level: Optional[str] = None
    breakfast: Optional[str] = None
    lunch: Optional[str] = None
    dinner: Optional[str] = None
    extra_meal: Optional[str] = None
    dietary_requirements: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    has_allergy: Optional[bool] = None
    allergy_items: Optional[str] = None
    has_diet_taboo: Optional[bool] = None
    taboo_items: Optional[str] = None
    chronic_disease: Optional[str] = None


class AuditSchema(BaseModel):
    remark: Optional[str] = ''


class SubmitFormSchema(BaseModel):
    version: int


class AuditFormSchema(BaseModel):
    version: int
    remark: Optional[str] = ''
    check_remark: Optional[str] = ''
    reason_detail: Optional[str] = ''


class VerifyFormSchema(BaseModel):
    version: int
    remark: Optional[str] = ''
    satisfaction_level: Optional[str] = ''
    followup_content: Optional[str] = ''


class EvidenceUploadSchema(BaseModel):
    evidence_type: str
    title: str
    remark: Optional[str] = ''


class BatchOperationResultSchema(BaseModel):
    order_id: int
    order_no: str
    elder_name: str
    success: bool
    error: Optional[str] = None
    error_type: Optional[str] = None


class BatchOperationItemSchema(BaseModel):
    order_id: int
    version: int


class BatchOperationRequestSchema(BaseModel):
    operation: str
    items: List[BatchOperationItemSchema]


class BatchOperationResponse(BaseModel):
    total_count: int
    success_count: int
    failed_count: int
    results: List[BatchOperationResultSchema]


class CorrectSchema(BaseModel):
    remark: str
    breakfast: Optional[str] = None
    lunch: Optional[str] = None
    dinner: Optional[str] = None
    extra_meal: Optional[str] = None
    dietary_requirements: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    has_allergy: Optional[bool] = None
    allergy_items: Optional[str] = None
    has_diet_taboo: Optional[bool] = None
    taboo_items: Optional[str] = None
    chronic_disease: Optional[str] = None


class BatchImportResultSchema(BaseModel):
    order_id: Optional[int] = None
    order_no: Optional[str] = None
    elder_name: Optional[str] = None
    success: bool
    error: Optional[str] = None
    error_type: Optional[str] = None


class BatchImportResponse(BaseModel):
    batch_no: str
    total_count: int
    success_count: int
    failed_count: int
    results: List[BatchImportResultSchema]


class StatisticsSchema(BaseModel):
    total: int
    draft: int
    pending_audit: int
    pending_verify: int
    returned: int
    archived: int


class PaginatedResponse(BaseModel):
    items: List[MealServiceOrderListSchema]
    total: int
    page: int
    page_size: int
