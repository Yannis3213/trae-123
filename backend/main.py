from fastapi import FastAPI, Depends, HTTPException, status, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from typing import List, Optional
import uuid
import json
import pandas as pd
import io

from database import get_db, engine
from models import Base, User, TransferApplication, ProcessingRecord, AuditNote, ExceptionRecord, ImportBatch
from auth import create_access_token, verify_password, get_current_user, RoleRequired
from schemas import (
    UserLogin, Token, UserInfo,
    TransferApplicationCreate, TransferApplicationUpdate, TransferApplicationResponse,
    TransferApplicationListResponse,
    TransferDocSubmit, MaterialCorrectionSubmit, CompletionWritebackSubmit,
    AssignmentRequest, BatchOperationItem, BatchOperationResponse, BatchOperationResponseItem,
    ImportItem, ProcessingRecordResponse, AuditNoteCreate, AuditNoteResponse,
    ExceptionRecordResponse, StatisticsResponse
)
from validators import ApplicationValidator

Base.metadata.create_all(bind=engine)

FRONTEND_PORT = 3010
BACKEND_PORT = 8010

app = FastAPI(title="二手车交易平台-批量导入后校验过户申请系统", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[f"http://localhost:{FRONTEND_PORT}", f"http://127.0.0.1:{FRONTEND_PORT}"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def record_operation(
    db: Session,
    application_id: int,
    current_user: User,
    action: str,
    module: str = None,
    from_status: str = None,
    to_status: str = None,
    old_handler: str = None,
    new_handler: str = None,
    version_before: int = None,
    version_after: int = None,
    remark: str = None
) -> ProcessingRecord:
    record = ProcessingRecord(
        application_id=application_id,
        operator_id=current_user.id,
        operator_name=current_user.full_name or current_user.username,
        operator_role=current_user.role,
        action=action,
        module=module,
        from_status=from_status,
        to_status=to_status,
        old_handler=old_handler,
        new_handler=new_handler,
        version_before=version_before,
        version_after=version_after,
        remark=remark
    )
    db.add(record)
    return record


def record_exception(
    db: Session,
    application_id: int,
    exception_type: str,
    message: str,
    exception_code: str = None,
    detail: str = None,
    batch_no: str = None
) -> ExceptionRecord:
    exc = ExceptionRecord(
        application_id=application_id,
        exception_type=exception_type,
        exception_code=exception_code,
        message=message,
        detail=detail,
        batch_no=batch_no
    )
    db.add(exc)
    return exc


def record_audit_note(
    db: Session,
    application_id: int,
    current_user: User,
    note_type: str,
    content: str
) -> AuditNote:
    note = AuditNote(
        application_id=application_id,
        operator_id=current_user.id,
        operator_name=current_user.full_name or current_user.username,
        note_type=note_type,
        content=content
    )
    db.add(note)
    return note


def build_completion_prereq_issues(application, is_submitting: bool = False) -> dict:
    queue_check = ApplicationValidator.validate_queue_refresh(application)
    raw_issues = queue_check.get("issues", [])
    if is_submitting:
        raw_issues = [i for i in raw_issues if i not in ["缺少办结回写"]]

    missing_items = []
    if not application.has_transfer_documents:
        missing_items.append("过户资料")
    if not application.has_material_correction:
        missing_items.append("材料补正")
    if not is_submitting and not application.has_completion_writeback:
        missing_items.append("办结回写")

    return {
        "has_issues": len(raw_issues) > 0,
        "issues": raw_issues,
        "missing_items": missing_items,
        "current_status": application.status,
        "current_version": application.version,
        "application_id": application.id,
        "application_no": application.application_no
    }


def record_completion_prereq_failure(
    db: Session,
    application,
    current_user: User,
    issues_data: dict,
    action_type: str = "single",
    batch_no: str = None,
    exception_code: str = "ERR_COMPLETE_001"
) -> dict:
    issue_msg = "; ".join(issues_data["missing_items"])
    old_version = issues_data["current_version"]
    current_status = issues_data["current_status"]

    application.exception_reason = f"办结回写校验失败: {issue_msg}"
    application.updated_by = current_user.username

    action_label = "办结回写校验失败" if action_type == "single" else "批量办结回写校验失败"
    batch_info = f"，批次 {batch_no}" if batch_no else ""

    record_operation(
        db, application.id, current_user,
        action=action_label,
        module="办结回写",
        from_status=current_status,
        to_status=current_status,
        version_before=old_version,
        version_after=old_version,
        remark=f"校验失败，缺少: {issue_msg}{batch_info}"
    )
    record_audit_note(
        db, application.id, current_user,
        note_type="异常",
        content=f"{action_label}: {issue_msg}，异常码 {exception_code}{batch_info}"
    )
    for item in issues_data["missing_items"]:
        record_exception(
            db, application.id,
            exception_type=action_label,
            exception_code=exception_code,
            message=f"缺少{item}",
            detail=f"当前版本: v{old_version}, 缺少模块: {item}, 全部缺少: {issue_msg}" +
                   (f", 批次: {batch_no}" if batch_no else "")
        )

    return {
        "message": f"办结回写缺记录，不能放行: {issue_msg}",
        "exception_code": exception_code,
        "missing_items": issues_data["missing_items"],
        "current_version": old_version,
        "current_status": current_status,
        "application_id": application.id,
        "application_no": application.application_no
    }


@app.post("/api/auth/login", response_model=Token)
def login(login_data: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == login_data.username).first()
    if not user or not verify_password(login_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误"
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户已被禁用"
        )
    access_token = create_access_token(data={"sub": user.username, "role": user.role})
    return {"access_token": access_token, "token_type": "bearer"}


@app.get("/api/auth/me", response_model=UserInfo)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@app.get("/api/applications", response_model=TransferApplicationListResponse)
def list_applications(
    status: Optional[str] = None,
    handler: Optional[str] = None,
    overdue: Optional[bool] = None,
    missing_docs: Optional[bool] = None,
    search: Optional[str] = None,
    import_batch_no: Optional[str] = None,
    offline_ledger_no: Optional[str] = None,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(TransferApplication)

    if status:
        query = query.filter(TransferApplication.status == status)
    if handler:
        query = query.filter(TransferApplication.current_handler == handler)
    if overdue is not None:
        query = query.filter(TransferApplication.is_overdue == overdue)
    if missing_docs:
        query = query.filter(
            (TransferApplication.has_transfer_documents == False) |
            (TransferApplication.has_material_correction == False) |
            (TransferApplication.has_completion_writeback == False)
        )
    if import_batch_no:
        query = query.filter(TransferApplication.import_batch_no == import_batch_no)
    if offline_ledger_no:
        query = query.filter(TransferApplication.offline_ledger_no.contains(offline_ledger_no))
    if search:
        query = query.filter(
            (TransferApplication.application_no.contains(search)) |
            (TransferApplication.car_plate.contains(search)) |
            (TransferApplication.car_vin.contains(search)) |
            (TransferApplication.seller_name.contains(search)) |
            (TransferApplication.buyer_name.contains(search))
        )

    total = query.count()
    items = query.order_by(TransferApplication.created_at.desc()).offset(skip).limit(limit).all()

    for item in items:
        if ApplicationValidator.check_overdue(item) and not item.is_overdue:
            item.is_overdue = True
    db.commit()

    return {"total": total, "items": items}


@app.get("/api/applications/{application_id}", response_model=TransferApplicationResponse)
def get_application(
    application_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    application = db.query(TransferApplication).filter(TransferApplication.id == application_id).first()
    if not application:
        raise HTTPException(status_code=404, detail="过户申请不存在")

    if ApplicationValidator.check_overdue(application) and not application.is_overdue:
        application.is_overdue = True
        db.commit()
        db.refresh(application)

    return application


@app.post("/api/applications", response_model=TransferApplicationResponse)
def create_application(
    data: TransferApplicationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleRequired(["admin", "车源顾问"]))
):
    existing = db.query(TransferApplication).filter(
        TransferApplication.application_no == data.application_no
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"过户申请编号 {data.application_no} 已存在，禁止重复回填"
        )

    application = TransferApplication(**data.model_dump())
    application.status = "待派发"
    application.version = 1
    db.add(application)
    db.flush()

    record_operation(
        db, application.id, current_user,
        action="创建申请",
        from_status=None,
        to_status="待派发",
        version_before=None,
        version_after=1,
        remark="创建过户申请"
    )
    db.commit()
    db.refresh(application)
    return application


@app.post("/api/applications/{application_id}/assign")
def assign_application(
    application_id: int,
    data: AssignmentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleRequired(["admin", "门店经理"]))
):
    application = db.query(TransferApplication).filter(TransferApplication.id == application_id).first()
    if not application:
        raise HTTPException(status_code=404, detail="过户申请不存在")

    ApplicationValidator.validate_version(application, data.version)
    ApplicationValidator.validate_status(application, ["待派发", "处理中"], "派发任务")

    handler = db.query(User).filter(User.username == data.handler_username).first()
    if not handler:
        raise HTTPException(status_code=404, detail="处理人不存在")

    old_handler = application.current_handler
    old_status = application.status

    application.current_handler = handler.username
    application.current_handler_role = handler.role
    application.status = "处理中"
    application.version += 1
    application.updated_by = current_user.username

    record_operation(
        db, application.id, current_user,
        action="派发任务",
        from_status=old_status,
        to_status="处理中",
        old_handler=old_handler,
        new_handler=handler.username,
        version_before=data.version,
        version_after=application.version,
        remark=f"派发给 {handler.full_name or handler.username} ({handler.role})"
    )
    db.commit()

    return {"message": "派发成功", "application_id": application.id, "new_version": application.version}


@app.post("/api/modules/transfer-documents")
def submit_transfer_documents(
    data: TransferDocSubmit,
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleRequired(["admin", "车源顾问"]))
):
    application = db.query(TransferApplication).filter(
        TransferApplication.id == data.application_id
    ).first()
    if not application:
        raise HTTPException(status_code=404, detail="过户申请不存在")

    ApplicationValidator.validate_version(application, data.version)
    ApplicationValidator.validate_status(application, ["处理中"], "提交过户资料")
    ApplicationValidator.validate_handler(application, current_user)
    ApplicationValidator.validate_evidence(data.evidence, "过户资料")
    ApplicationValidator.validate_duplicate_operation(
        db, application.id, current_user.id, "提交过户资料", "过户资料"
    )

    ApplicationValidator.validate_transfer_flow(application, "过户资料", current_user)

    old_status = application.status
    old_version = application.version

    application.has_transfer_documents = True
    application.transfer_docs_evidence = data.evidence
    application.version += 1
    application.updated_by = current_user.username
    application.exception_reason = None

    record_operation(
        db, application.id, current_user,
        action="提交过户资料",
        module="过户资料",
        from_status=old_status,
        to_status=old_status,
        version_before=old_version,
        version_after=application.version,
        remark=f"证据编号: {data.evidence}" + (f", 备注: {data.remark}" if data.remark else "")
    )

    db.commit()
    db.refresh(application)

    return {
        "message": "过户资料提交成功",
        "application_id": application.id,
        "application_no": application.application_no,
        "new_version": application.version,
        "has_transfer_documents": True,
        "application": {
            "id": application.id,
            "application_no": application.application_no,
            "status": application.status,
            "version": application.version,
            "has_transfer_documents": application.has_transfer_documents,
            "has_material_correction": application.has_material_correction,
            "has_completion_writeback": application.has_completion_writeback,
            "current_handler": application.current_handler
        }
    }


@app.post("/api/modules/material-correction")
def submit_material_correction(
    data: MaterialCorrectionSubmit,
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleRequired(["admin", "评估师"]))
):
    application = db.query(TransferApplication).filter(
        TransferApplication.id == data.application_id
    ).first()
    if not application:
        raise HTTPException(status_code=404, detail="过户申请不存在")

    ApplicationValidator.validate_version(application, data.version)
    ApplicationValidator.validate_status(application, ["处理中"], "提交材料补正")
    ApplicationValidator.validate_handler(application, current_user)
    ApplicationValidator.validate_evidence(data.evidence, "材料补正")
    ApplicationValidator.validate_duplicate_operation(
        db, application.id, current_user.id, "提交材料补正", "材料补正"
    )

    ApplicationValidator.validate_transfer_flow(application, "材料补正", current_user)

    old_status = application.status
    old_version = application.version

    application.has_material_correction = True
    application.correction_evidence = data.evidence
    application.version += 1
    application.updated_by = current_user.username
    application.exception_reason = None

    record_operation(
        db, application.id, current_user,
        action="提交材料补正",
        module="材料补正",
        from_status=old_status,
        to_status=old_status,
        version_before=old_version,
        version_after=application.version,
        remark=f"补正内容: {data.correction_content}, 证据: {data.evidence}" +
               (f", 备注: {data.remark}" if data.remark else "")
    )

    db.commit()
    db.refresh(application)

    return {
        "message": "材料补正提交成功",
        "application_id": application.id,
        "application_no": application.application_no,
        "new_version": application.version,
        "has_material_correction": True,
        "application": {
            "id": application.id,
            "application_no": application.application_no,
            "status": application.status,
            "version": application.version,
            "has_transfer_documents": application.has_transfer_documents,
            "has_material_correction": application.has_material_correction,
            "has_completion_writeback": application.has_completion_writeback,
            "current_handler": application.current_handler
        }
    }


@app.post("/api/modules/completion-writeback")
def submit_completion_writeback(
    data: CompletionWritebackSubmit,
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleRequired(["admin", "门店经理"]))
):
    application = db.query(TransferApplication).filter(
        TransferApplication.id == data.application_id
    ).first()
    if not application:
        raise HTTPException(status_code=404, detail="过户申请不存在")

    ApplicationValidator.validate_version(application, data.version)
    ApplicationValidator.validate_status(application, ["处理中"], "办结回写")
    ApplicationValidator.validate_handler(application, current_user)
    ApplicationValidator.validate_evidence(data.evidence, "办结回写")
    ApplicationValidator.validate_duplicate_operation(
        db, application.id, current_user.id, "办结回写", "办结回写"
    )

    ApplicationValidator.validate_transfer_flow(application, "办结回写", current_user)

    ApplicationValidator.validate_completion_requirements(application, is_submitting=True)

    issues_data = build_completion_prereq_issues(application, is_submitting=True)
    if issues_data["has_issues"]:
        failure_detail = record_completion_prereq_failure(
            db, application, current_user, issues_data,
            action_type="single",
            exception_code="ERR_COMPLETE_001"
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=failure_detail
        )

    old_status = application.status
    old_version = application.version

    application.has_completion_writeback = True
    application.completion_evidence = data.evidence
    application.status = "已关闭"
    application.version += 1
    application.updated_by = current_user.username
    application.exception_reason = None

    record_operation(
        db, application.id, current_user,
        action="办结回写",
        module="办结回写",
        from_status=old_status,
        to_status="已关闭",
        version_before=old_version,
        version_after=application.version,
        remark=f"过户证书编号: {data.transfer_certificate_no}, 证据: {data.evidence}" +
               (f", 备注: {data.remark}" if data.remark else "")
    )
    record_audit_note(
        db, application.id, current_user,
        note_type="办结",
        content=f"办结回写成功，申请已关闭。版本 v{old_version} → v{application.version}，过户证书: {data.transfer_certificate_no}"
    )

    db.commit()
    db.refresh(application)

    return {
        "message": "办结回写成功，申请已关闭",
        "application_id": application.id,
        "application_no": application.application_no,
        "new_version": application.version,
        "new_status": "已关闭",
        "has_completion_writeback": True,
        "has_transfer_documents": application.has_transfer_documents,
        "has_material_correction": application.has_material_correction,
        "application": {
            "id": application.id,
            "application_no": application.application_no,
            "status": application.status,
            "version": application.version,
            "has_transfer_documents": application.has_transfer_documents,
            "has_material_correction": application.has_material_correction,
            "has_completion_writeback": application.has_completion_writeback,
            "current_handler": application.current_handler
        }
    }


@app.post("/api/applications/{application_id}/return")
def return_application(
    application_id: int,
    data: TransferApplicationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleRequired(["admin", "评估师", "门店经理"]))
):
    application = db.query(TransferApplication).filter(TransferApplication.id == application_id).first()
    if not application:
        raise HTTPException(status_code=404, detail="过户申请不存在")

    if not data.version:
        raise HTTPException(status_code=400, detail="必须提供当前版本号")

    ApplicationValidator.validate_version(application, data.version)
    ApplicationValidator.validate_status(application, ["处理中"], "退回补正")

    old_status = application.status
    old_version = application.version

    application.exception_reason = data.exception_reason or "退回补正"
    application.version += 1
    application.updated_by = current_user.username

    if data.has_transfer_documents == False:
        application.has_transfer_documents = False
    if data.has_material_correction == False:
        application.has_material_correction = False

    record_operation(
        db, application.id, current_user,
        action="退回补正",
        from_status=old_status,
        to_status=old_status,
        version_before=old_version,
        version_after=application.version,
        remark=f"退回原因: {data.exception_reason or '状态冲突，需重新处理'}"
    )

    record_exception(
        db, application.id,
        exception_type="退回补正",
        exception_code="ERR_RETURN_001",
        message=data.exception_reason or "状态冲突，需重新处理"
    )

    db.commit()

    return {
        "message": "已退回补正",
        "application_id": application.id,
        "new_version": application.version
    }


@app.get("/api/applications/{application_id}/records", response_model=List[ProcessingRecordResponse])
def get_processing_records(
    application_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    application = db.query(TransferApplication).filter(TransferApplication.id == application_id).first()
    if not application:
        raise HTTPException(status_code=404, detail="过户申请不存在")

    records = db.query(ProcessingRecord).filter(
        ProcessingRecord.application_id == application_id
    ).order_by(ProcessingRecord.created_at.desc()).all()

    return records


@app.post("/api/audit-notes", response_model=AuditNoteResponse)
def create_audit_note(
    data: AuditNoteCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    application = db.query(TransferApplication).filter(
        TransferApplication.id == data.application_id
    ).first()
    if not application:
        raise HTTPException(status_code=404, detail="过户申请不存在")

    note = AuditNote(
        application_id=data.application_id,
        operator_id=current_user.id,
        operator_name=current_user.full_name or current_user.username,
        note_type=data.note_type,
        content=data.content
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return note


@app.get("/api/applications/{application_id}/audit-notes", response_model=List[AuditNoteResponse])
def get_audit_notes(
    application_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    notes = db.query(AuditNote).filter(
        AuditNote.application_id == application_id
    ).order_by(AuditNote.created_at.desc()).all()
    return notes


@app.get("/api/applications/{application_id}/exceptions", response_model=List[ExceptionRecordResponse])
def get_exception_records(
    application_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    exceptions = db.query(ExceptionRecord).filter(
        ExceptionRecord.application_id == application_id
    ).order_by(ExceptionRecord.created_at.desc()).all()
    return exceptions


@app.get("/api/statistics", response_model=StatisticsResponse)
def get_statistics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    total = db.query(TransferApplication).count()
    pending = db.query(TransferApplication).filter(TransferApplication.status == "待派发").count()
    processing = db.query(TransferApplication).filter(TransferApplication.status == "处理中").count()
    closed = db.query(TransferApplication).filter(TransferApplication.status == "已关闭").count()
    overdue = db.query(TransferApplication).filter(TransferApplication.is_overdue == True).count()
    missing_docs = db.query(TransferApplication).filter(TransferApplication.has_transfer_documents == False).count()
    missing_correction = db.query(TransferApplication).filter(TransferApplication.has_material_correction == False).count()
    missing_completion = db.query(TransferApplication).filter(TransferApplication.has_completion_writeback == False).count()

    return {
        "total": total,
        "pending": pending,
        "processing": processing,
        "closed": closed,
        "overdue": overdue,
        "missing_docs": missing_docs,
        "missing_correction": missing_correction,
        "missing_completion": missing_completion
    }


@app.post("/api/batch/import", response_model=BatchOperationResponse)
async def batch_import(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleRequired(["admin", "车源顾问"]))
):
    if not file.filename.endswith(('.xlsx', '.xls', '.csv')):
        raise HTTPException(status_code=400, detail="仅支持 Excel 或 CSV 文件")

    batch_no = f"BATCH{datetime.now().strftime('%Y%m%d%H%M%S')}"

    content = await file.read()

    try:
        if file.filename.endswith('.csv'):
            df = pd.read_csv(io.BytesIO(content))
        else:
            df = pd.read_excel(io.BytesIO(content))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"文件解析失败: {str(e)}")

    required_columns = ['申请编号']
    for col in required_columns:
        if col not in df.columns:
            raise HTTPException(status_code=400, detail=f"缺少必填列: {col}")

    batch = ImportBatch(
        batch_no=batch_no,
        file_name=file.filename,
        import_source="批量导入",
        total_count=len(df),
        imported_by=current_user.username
    )
    db.add(batch)
    db.flush()

    results = []
    success_count = 0
    fail_count = 0

    column_mapping = {
        '申请编号': 'application_no',
        '车架号': 'car_vin',
        '车牌号': 'car_plate',
        '车辆型号': 'car_model',
        '卖方姓名': 'seller_name',
        '卖方身份证': 'seller_id_card',
        '买方姓名': 'buyer_name',
        '买方身份证': 'buyer_id_card',
        '交易金额': 'transaction_amount',
        '离线台账编号': 'offline_ledger_no'
    }

    for idx, row in df.iterrows():
        try:
            app_data = {}
            for excel_col, model_col in column_mapping.items():
                if excel_col in df.columns and pd.notna(row[excel_col]):
                    app_data[model_col] = str(row[excel_col]) if not isinstance(row[excel_col], (int, float)) else row[excel_col]

            if 'application_no' not in app_data or not app_data['application_no']:
                fail_count += 1
                results.append(BatchOperationResponseItem(
                    application_id=0,
                    application_no=None,
                    success=False,
                    message=f"第{idx+2}行: 缺少申请编号",
                    detail={"row": idx + 2}
                ))
                continue

            existing = db.query(TransferApplication).filter(
                TransferApplication.application_no == app_data['application_no']
            ).first()

            if existing:
                if existing.import_batch_no:
                    fail_count += 1
                    record_exception(
                        db, existing.id,
                        exception_type="重复导入",
                        exception_code="ERR_DUP_001",
                        message=f"申请编号 {app_data['application_no']} 已存在导入记录 {existing.import_batch_no}，禁止重复回填",
                        detail=f"离线台账编号: {app_data.get('offline_ledger_no', '未提供')}, 已有批次: {existing.import_batch_no}",
                        batch_no=batch_no
                    )
                    db.flush()
                    results.append(BatchOperationResponseItem(
                        application_id=existing.id,
                        application_no=app_data['application_no'],
                        success=False,
                        message=f"申请编号 {app_data['application_no']} 已存在，禁止重复回填",
                        detail={"row": idx + 2, "conflict": "duplicate", "existing_batch": existing.import_batch_no}
                    ))
                    continue
                else:
                    try:
                        ApplicationValidator.validate_online_offline_consistency(existing, app_data)
                    except HTTPException as e:
                        fail_count += 1
                        record_exception(
                            db, existing.id,
                            exception_type="线上线下冲突",
                            exception_code="ERR_CONFLICT_001",
                            message=e.detail,
                            detail=f"离线台账编号: {app_data.get('offline_ledger_no', '未提供')}",
                            batch_no=batch_no
                        )
                        db.flush()
                        results.append(BatchOperationResponseItem(
                            application_id=existing.id,
                            application_no=app_data['application_no'],
                            success=False,
                            message=e.detail,
                            detail={"row": idx + 2, "conflict": "online_offline", "error_code": e.status_code}
                        ))
                        continue

                    fail_count += 1
                    record_exception(
                        db, existing.id,
                        exception_type="覆盖请求拦截",
                        exception_code="ERR_OVERWRITE_001",
                        message=f"申请编号 {app_data['application_no']} 已由线上创建，禁止导入覆盖",
                        detail=f"线下数据试图覆盖线上已创建的申请，已拦截",
                        batch_no=batch_no
                    )
                    db.flush()
                    results.append(BatchOperationResponseItem(
                        application_id=existing.id,
                        application_no=app_data['application_no'],
                        success=False,
                        message=f"申请编号 {app_data['application_no']} 已存在线上记录，禁止导入覆盖",
                        detail={"row": idx + 2, "conflict": "overwrite_blocked"}
                    ))
                    continue

            application = TransferApplication(**app_data)
            application.import_batch_no = batch_no
            application.import_source = "批量导入"
            application.status = "待派发"
            application.version = 1
            db.add(application)
            db.flush()

            record_operation(
                db, application.id, current_user,
                action="批量导入",
                from_status=None,
                to_status="待派发",
                version_before=None,
                version_after=1,
                remark=f"从批次 {batch_no} 导入，行号: {idx+2}，离线台账: {app_data.get('offline_ledger_no', '未提供')}"
            )
            db.flush()

            success_count += 1
            results.append(BatchOperationResponseItem(
                application_id=application.id,
                application_no=app_data['application_no'],
                success=True,
                message="导入成功",
                detail={"row": idx + 2, "offline_ledger_no": app_data.get('offline_ledger_no')}
            ))

        except HTTPException as e:
            fail_count += 1
            if app_data.get('application_no'):
                tmp_existing = db.query(TransferApplication).filter(
                    TransferApplication.application_no == app_data['application_no']
                ).first()
                if tmp_existing:
                    record_exception(
                        db, tmp_existing.id,
                        exception_type="导入异常",
                        exception_code=f"ERR_IMPORT_{e.status_code}",
                        message=e.detail,
                        detail=f"行号: {idx+2}",
                        batch_no=batch_no
                    )
                    db.flush()
            results.append(BatchOperationResponseItem(
                application_id=0,
                application_no=app_data.get('application_no'),
                success=False,
                message=e.detail,
                detail={"row": idx + 2, "error_code": e.status_code}
            ))
        except Exception as e:
            fail_count += 1
            results.append(BatchOperationResponseItem(
                application_id=0,
                application_no=app_data.get('application_no'),
                success=False,
                message=f"第{idx+2}行: 导入失败 - {str(e)}",
                detail={"row": idx + 2}
            ))

    batch.success_count = success_count
    batch.fail_count = fail_count
    db.commit()

    return BatchOperationResponse(
        batch_no=batch_no,
        total=len(results),
        success_count=success_count,
        fail_count=fail_count,
        results=results
    )


@app.post("/api/batch/transfer-documents", response_model=BatchOperationResponse)
def batch_submit_transfer_documents(
    items: List[BatchOperationItem],
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleRequired(["admin", "车源顾问"]))
):
    batch_no = f"BATCH_DOC{datetime.now().strftime('%Y%m%d%H%M%S')}"
    results = []
    success_count = 0
    fail_count = 0

    for item in items:
        try:
            application = db.query(TransferApplication).filter(
                TransferApplication.id == item.application_id
            ).first()

            if not application:
                fail_count += 1
                results.append(BatchOperationResponseItem(
                    application_id=item.application_id,
                    success=False,
                    message="过户申请不存在"
                ))
                continue

            ApplicationValidator.validate_version(application, item.version)
            ApplicationValidator.validate_status(application, ["处理中"], "批量提交过户资料")
            ApplicationValidator.validate_handler(application, current_user)

            evidence = item.data.get('evidence') if item.data else None
            if not evidence:
                raise HTTPException(status_code=400, detail="缺少证据编号")
            ApplicationValidator.validate_evidence(evidence, "过户资料")

            old_version = application.version
            application.has_transfer_documents = True
            application.transfer_docs_evidence = evidence
            application.version += 1
            application.updated_by = current_user.username
            application.exception_reason = None

            record_operation(
                db, application.id, current_user,
                action="批量提交过户资料",
                module="过户资料",
                from_status=application.status,
                to_status=application.status,
                version_before=old_version,
                version_after=application.version,
                remark=f"批次 {batch_no}, 证据: {evidence}"
            )

            success_count += 1
            results.append(BatchOperationResponseItem(
                application_id=application.id,
                application_no=application.application_no,
                success=True,
                message="过户资料提交成功",
                detail={"new_version": application.version}
            ))

        except HTTPException as e:
            fail_count += 1
            results.append(BatchOperationResponseItem(
                application_id=item.application_id,
                success=False,
                message=e.detail,
                detail={"error_code": e.status_code}
            ))
        except Exception as e:
            fail_count += 1
            results.append(BatchOperationResponseItem(
                application_id=item.application_id,
                success=False,
                message=f"处理失败: {str(e)}"
            ))

    db.commit()

    return BatchOperationResponse(
        batch_no=batch_no,
        total=len(results),
        success_count=success_count,
        fail_count=fail_count,
        results=results
    )


@app.post("/api/batch/completion-writeback", response_model=BatchOperationResponse)
def batch_completion_writeback(
    items: List[BatchOperationItem],
    db: Session = Depends(get_db),
    current_user: User = Depends(RoleRequired(["admin", "门店经理"]))
):
    batch_no = f"BATCH_COMP{datetime.now().strftime('%Y%m%d%H%M%S')}"
    results = []
    success_count = 0
    fail_count = 0

    for item in items:
        try:
            application = db.query(TransferApplication).filter(
                TransferApplication.id == item.application_id
            ).first()

            if not application:
                fail_count += 1
                results.append(BatchOperationResponseItem(
                    application_id=item.application_id,
                    success=False,
                    message="过户申请不存在"
                ))
                continue

            ApplicationValidator.validate_version(application, item.version)
            ApplicationValidator.validate_status(application, ["处理中"], "批量办结回写")
            ApplicationValidator.validate_handler(application, current_user)

            evidence = item.data.get('evidence') if item.data else None
            transfer_cert = item.data.get('transfer_certificate_no') if item.data else None
            if not evidence:
                raise HTTPException(status_code=400, detail="缺少证据编号")

            ApplicationValidator.validate_completion_requirements(application, is_submitting=True)
            issues_data = build_completion_prereq_issues(application, is_submitting=True)
            if issues_data["has_issues"]:
                failure_detail = record_completion_prereq_failure(
                    db, application, current_user, issues_data,
                    action_type="batch",
                    batch_no=batch_no,
                    exception_code="ERR_BATCH_COMP_001"
                )
                db.flush()
                results.append(BatchOperationResponseItem(
                    application_id=application.id,
                    application_no=application.application_no,
                    success=False,
                    message=failure_detail["message"],
                    detail={
                        "error_code": status.HTTP_409_CONFLICT,
                        "exception_code": failure_detail["exception_code"],
                        "missing_items": failure_detail["missing_items"],
                        "current_status": failure_detail["current_status"],
                        "current_version": failure_detail["current_version"]
                    }
                ))
                fail_count += 1
                continue

            old_status = application.status
            old_version = application.version
            application.has_completion_writeback = True
            application.completion_evidence = evidence
            application.status = "已关闭"
            application.version += 1
            application.updated_by = current_user.username
            application.exception_reason = None

            record_operation(
                db, application.id, current_user,
                action="批量办结回写",
                module="办结回写",
                from_status=old_status,
                to_status="已关闭",
                version_before=old_version,
                version_after=application.version,
                remark=f"批次 {batch_no}, 过户证书: {transfer_cert}, 证据: {evidence}"
            )
            record_audit_note(
                db, application.id, current_user,
                note_type="办结",
                content=f"批量办结回写成功，批次 {batch_no}。版本 v{old_version} → v{application.version}，过户证书: {transfer_cert or '未提供'}"
            )

            success_count += 1
            results.append(BatchOperationResponseItem(
                application_id=application.id,
                application_no=application.application_no,
                success=True,
                message="办结回写成功",
                detail={"new_version": application.version, "new_status": "已关闭"}
            ))

        except HTTPException as e:
            fail_count += 1
            try:
                tmp_app = db.query(TransferApplication).filter(
                    TransferApplication.id == item.application_id
                ).first()
                if tmp_app:
                    tmp_app.exception_reason = e.detail
                    tmp_app.updated_by = current_user.username
                    record_operation(
                        db, tmp_app.id, current_user,
                        action="批量办结回写异常",
                        module="办结回写",
                        from_status=tmp_app.status,
                        to_status=tmp_app.status,
                        version_before=tmp_app.version,
                        version_after=tmp_app.version,
                        remark=f"批次 {batch_no}, HTTP {e.status_code}: {e.detail}"
                    )
                    record_audit_note(
                        db, tmp_app.id, current_user,
                        note_type="异常",
                        content=f"批量办结回写异常: {e.detail}，批次 {batch_no}，异常码 ERR_BATCH_COMP_{e.status_code}"
                    )
                    record_exception(
                        db, tmp_app.id,
                        exception_type="批量办结回写异常",
                        exception_code=f"ERR_BATCH_COMP_{e.status_code}",
                        message=e.detail,
                        batch_no=batch_no
                    )
                    db.flush()
            except Exception:
                pass
            results.append(BatchOperationResponseItem(
                application_id=item.application_id,
                success=False,
                message=e.detail,
                detail={"error_code": e.status_code}
            ))
        except Exception as e:
            fail_count += 1
            try:
                tmp_app = db.query(TransferApplication).filter(
                    TransferApplication.id == item.application_id
                ).first()
                if tmp_app:
                    tmp_app.exception_reason = f"系统异常: {str(e)}"
                    tmp_app.updated_by = current_user.username
                    record_operation(
                        db, tmp_app.id, current_user,
                        action="批量办结回写系统异常",
                        module="办结回写",
                        from_status=tmp_app.status,
                        to_status=tmp_app.status,
                        version_before=tmp_app.version,
                        version_after=tmp_app.version,
                        remark=f"批次 {batch_no}, 系统异常: {str(e)}"
                    )
                    record_audit_note(
                        db, tmp_app.id, current_user,
                        note_type="异常",
                        content=f"批量办结回写系统异常: {str(e)}，批次 {batch_no}"
                    )
                    record_exception(
                        db, tmp_app.id,
                        exception_type="批量办结回写系统异常",
                        exception_code="ERR_BATCH_COMP_500",
                        message=str(e),
                        batch_no=batch_no
                    )
                    db.flush()
            except Exception:
                pass
            results.append(BatchOperationResponseItem(
                application_id=item.application_id,
                success=False,
                message=f"处理失败: {str(e)}"
            ))

    db.commit()

    return BatchOperationResponse(
        batch_no=batch_no,
        total=len(results),
        success_count=success_count,
        fail_count=fail_count,
        results=results
    )


@app.get("/api/queue/refresh")
def refresh_queue(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    applications = db.query(TransferApplication).filter(
        TransferApplication.status == "处理中"
    ).all()

    refresh_results = []
    for app in applications:
        check = ApplicationValidator.validate_queue_refresh(app)

        if ApplicationValidator.check_overdue(app) and not app.is_overdue:
            app.is_overdue = True
            record_exception(
                db, app.id,
                exception_type="超时预警",
                exception_code="ERR_OVERDUE_001",
                message="过户申请已逾期",
                detail=f"办理期限已过，需尽快处理"
            )

        refresh_results.append({
            "application_id": app.id,
            "application_no": app.application_no,
            "status": app.status,
            "current_handler": app.current_handler,
            "has_issues": check["has_issues"],
            "issues": check["issues"],
            "is_overdue": app.is_overdue,
            "can_proceed": check["can_proceed"]
        })

    db.commit()

    return {
        "message": "队列刷新完成",
        "checked_count": len(applications),
        "has_issues_count": sum(1 for r in refresh_results if r["has_issues"]),
        "overdue_count": sum(1 for r in refresh_results if r["is_overdue"]),
        "results": refresh_results
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=BACKEND_PORT)
