from datetime import timedelta
from typing import Dict, Any, List, Optional
from litestar import Router, get, post, put
from litestar.params import Body, Dependency, Parameter
from litestar.enums import RequestEncodingType
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.schemas import (
    LoginRequest, TokenResponse,
    VisitorAppointmentCreate, VisitorAppointmentUpdate,
    StateTransitionRequest,
    BatchProcessRequest, BatchProcessResponse,
    AuditRemarkRequest,
    StatisticsResponse,
    PaginatedResponse,
    UserInfo
)
from app.services.auth_service import AuthService
from app.services.visitor_service import VisitorService
from app.services.state_service import StateService
from app.services.batch_service import BatchImportService
from app.services.permissions import (
    Role, AppointmentStatus, Operation, ExceptionType, EvidenceType,
    can_operate, get_audit_status_labels
)
from app.middleware import get_current_user, require_any_role
from app.models import ExceptionReason, VisitorLedger


auth_router = Router(path="/auth", tags=["认证"])


@auth_router.post("/login", summary="用户登录")
async def login(
    data: LoginRequest = Body(),
    db: AsyncSession = Dependency(get_db)
) -> TokenResponse:
    user = await AuthService.authenticate_user(db, data.username, data.password)

    if not user:
        from litestar.exceptions import NotAuthorizedException
        raise NotAuthorizedException("用户名或密码错误")

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = AuthService.create_access_token(
        data={
            "user_id": user.id,
            "username": user.username,
            "role": user.role,
            "real_name": user.real_name
        },
        expires_delta=access_token_expires
    )

    return TokenResponse(
        access_token=access_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user={
            "id": user.id,
            "username": user.username,
            "real_name": user.real_name,
            "role": user.role,
            "role_name": Role.get_role_name(user.role),
            "department": user.department,
            "phone": user.phone,
            "email": user.email
        }
    )


@auth_router.get("/me", summary="获取当前用户信息", dependencies=[Dependency(require_any_role)])
async def get_current_user_info(
    current_user: Dict[str, Any] = Dependency(get_current_user)
) -> UserInfo:
    return UserInfo(
        id=current_user["user_id"],
        username=current_user["username"],
        real_name=current_user["real_name"],
        role=current_user["role"],
        role_name=Role.get_role_name(current_user["role"]),
        department=None,
        phone=None,
        email=None
    )


appointment_router = Router(path="/appointments", tags=["访客预约"])


@appointment_router.get("", summary="获取访客预约列表", dependencies=[Dependency(require_any_role)])
async def get_appointments(
    page: int = Parameter(default=1, ge=1),
    page_size: int = Parameter(default=20, ge=1, le=100),
    status: Optional[str] = Parameter(default=None),
    visitor_name: Optional[str] = Parameter(default=None),
    visitor_phone: Optional[str] = Parameter(default=None),
    host_department: Optional[str] = Parameter(default=None),
    host_name: Optional[str] = Parameter(default=None),
    visit_date_start: Optional[str] = Parameter(default=None),
    visit_date_end: Optional[str] = Parameter(default=None),
    batch_no: Optional[str] = Parameter(default=None),
    appointment_no: Optional[str] = Parameter(default=None),
    reception_confirm_status: Optional[str] = Parameter(default=None),
    departure_archive_status: Optional[str] = Parameter(default=None),
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> PaginatedResponse:
    from datetime import date as date_type

    filters = {}
    if status:
        filters["status"] = status
    if visitor_name:
        filters["visitor_name"] = visitor_name
    if visitor_phone:
        filters["visitor_phone"] = visitor_phone
    if host_department:
        filters["host_department"] = host_department
    if host_name:
        filters["host_name"] = host_name
    if visit_date_start:
        filters["visit_date_start"] = date_type.fromisoformat(visit_date_start)
    if visit_date_end:
        filters["visit_date_end"] = date_type.fromisoformat(visit_date_end)
    if batch_no:
        filters["batch_no"] = batch_no
    if appointment_no:
        filters["appointment_no"] = appointment_no
    if reception_confirm_status:
        filters["reception_confirm_status"] = reception_confirm_status
    if departure_archive_status:
        filters["departure_archive_status"] = departure_archive_status

    result = await VisitorService.get_appointment_list(
        db,
        current_role=current_user["role"],
        current_user_id=current_user["user_id"],
        filters=filters,
        page=page,
        page_size=page_size
    )

    return PaginatedResponse(**result)


@appointment_router.get("/statistics", summary="获取统计数据", dependencies=[Dependency(require_any_role)])
async def get_statistics(
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> StatisticsResponse:
    await StateService.check_overdue_appointments(db)
    stats = await VisitorService.get_statistics(
        db,
        current_role=current_user["role"],
        current_user_id=current_user["user_id"]
    )
    return StatisticsResponse(**stats)


@appointment_router.get("/{appointment_id:int}", summary="获取预约详情", dependencies=[Dependency(require_any_role)])
async def get_appointment(
    appointment_id: int,
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> Dict[str, Any]:
    result = await VisitorService.get_appointment_detail(
        db,
        appointment_id=appointment_id,
        current_role=current_user["role"],
        current_user_id=current_user["user_id"]
    )

    if not result:
        from litestar.exceptions import NotFoundException
        raise NotFoundException("预约记录不存在")

    return result


@appointment_router.post("", summary="创建访客预约", dependencies=[Dependency(require_any_role)])
async def create_appointment(
    data: VisitorAppointmentCreate,
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> Dict[str, Any]:
    if not can_operate(current_user["role"], Operation.CREATE):
        from litestar.exceptions import PermissionDeniedException
        role_name = Role.get_role_name(current_user["role"])
        raise PermissionDeniedException(detail=f"角色 {role_name} 无权创建预约")

    appointment = await VisitorService.create_appointment(
        db,
        appointment_data=data.model_dump(exclude_none=True),
        creator_id=current_user["user_id"],
        creator_role=current_user["role"]
    )

    return {"id": appointment.id, "appointment_no": appointment.appointment_no, "success": True}


@appointment_router.put("/{appointment_id:int}", summary="更新访客预约", dependencies=[Dependency(require_any_role)])
async def update_appointment(
    appointment_id: int,
    data: VisitorAppointmentUpdate,
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> Dict[str, Any]:
    try:
        appointment = await VisitorService.update_appointment(
            db,
            appointment_id=appointment_id,
            update_data=data.model_dump(exclude_none=True),
            operator_id=current_user["user_id"],
            operator_role=current_user["role"]
        )
    except ValueError as e:
        from litestar.exceptions import BadRequestException
        raise BadRequestException(detail=str(e))

    if not appointment:
        from litestar.exceptions import NotFoundException
        raise NotFoundException("预约记录不存在")

    return {"id": appointment.id, "version": appointment.version, "success": True}


@appointment_router.post("/{appointment_id:int}/transition", summary="状态流转", dependencies=[Dependency(require_any_role)])
async def transition_state(
    appointment_id: int,
    data: StateTransitionRequest,
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> Dict[str, Any]:
    from sqlalchemy import select
    from app.models import VisitorAppointment

    query = select(VisitorAppointment).where(VisitorAppointment.id == appointment_id)
    result = await db.execute(query)
    appointment = result.scalar_one_or_none()

    if not appointment:
        from litestar.exceptions import NotFoundException
        raise NotFoundException("预约记录不存在")

    if data.version is not None and data.version != appointment.version:
        from litestar.exceptions import BadRequestException
        raise BadRequestException(
            detail=f"版本冲突：当前版本为 {appointment.version}，您提交的版本为 {data.version}，请刷新后重试",
            extra={
                "error_type": ExceptionType.VERSION_CONFLICT,
                "server_version": appointment.version,
                "provided_version": data.version,
                "correction_role": current_user["role"]
            }
        )

    evidence_types = data.evidence_types or []

    is_valid, error_msg, error_detail = await StateService.validate_transition(
        db,
        appointment=appointment,
        target_status=data.target_status,
        current_role=current_user["role"],
        current_user_id=current_user["user_id"],
        evidence_types=evidence_types
    )

    if not is_valid:
        from litestar.exceptions import BadRequestException

        if error_detail and error_detail.get("error_type") == ExceptionType.STATUS_CONFLICT:
            pass
        else:
            exception = ExceptionReason(
                appointment_id=appointment.id,
                exception_type=error_detail.get("error_type", ExceptionType.INVALID_DATA) if error_detail else ExceptionType.INVALID_DATA,
                reason=error_msg,
                correction_advice=error_detail.get("correction_role", "") if error_detail else "",
                reporter_id=current_user["user_id"],
                reporter_name=current_user["real_name"],
                reporter_role=current_user["role"]
            )
            db.add(exception)
            await db.commit()

        raise BadRequestException(
            detail=error_msg,
            extra=error_detail or {}
        )

    evidence = data.evidence or {}
    if data.evidence_types:
        evidence["evidence_types"] = data.evidence_types

    appointment = await StateService.transition_state(
        db,
        appointment=appointment,
        target_status=data.target_status,
        operation=data.operation,
        handler_id=current_user["user_id"],
        handler_role=current_user["role"],
        handler_name=current_user["real_name"],
        remark=data.remark,
        evidence=evidence
    )

    from sqlalchemy import select as sa_select

    ledger_query = sa_select(VisitorLedger).where(
        VisitorLedger.appointment_id == appointment.id
    )
    ledger_result = await db.execute(ledger_query)
    ledger = ledger_result.scalar_one_or_none()
    if ledger:
        ledger.final_status = data.target_status
        ledger.processing_result = AppointmentStatus.get_status_name(data.target_status)
        if data.target_status == AppointmentStatus.RECEPTION_CONFIRMED:
            ledger.reception_confirm_status = "CONFIRMED"
        if data.target_status == AppointmentStatus.DEPARTURE_ARCHIVED:
            ledger.departure_archive_status = "ARCHIVED"

    await db.commit()

    return {
        "success": True,
        "appointment_id": appointment.id,
        "new_status": appointment.status,
        "new_status_name": AppointmentStatus.get_status_name(appointment.status),
        "version": appointment.version
    }


@appointment_router.post("/{appointment_id:int}/audit-remark", summary="添加审计备注", dependencies=[Dependency(require_any_role)])
async def add_audit_remark(
    appointment_id: int,
    data: AuditRemarkRequest,
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> Dict[str, Any]:
    valid_labels = get_audit_status_labels()
    if data.status_label not in valid_labels:
        from litestar.exceptions import BadRequestException
        raise BadRequestException(detail=f"状态标签必须是以下之一：{valid_labels}")

    from sqlalchemy import select
    from app.models import VisitorAppointment, AuditRemark

    query = select(VisitorAppointment).where(VisitorAppointment.id == appointment_id)
    result = await db.execute(query)
    appointment = result.scalar_one_or_none()

    if not appointment:
        from litestar.exceptions import NotFoundException
        raise NotFoundException("预约记录不存在")

    remark = AuditRemark(
        appointment_id=appointment_id,
        remark=data.remark,
        status_label=data.status_label,
        operator_id=current_user["user_id"],
        operator_name=current_user["real_name"],
        operator_role=current_user["role"]
    )
    db.add(remark)
    await db.commit()
    await db.refresh(remark)

    return {"id": remark.id, "success": True}


@appointment_router.get("/{appointment_id:int}/attachments", summary="获取附件列表", dependencies=[Dependency(require_any_role)])
async def get_attachments(
    appointment_id: int,
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> Dict[str, Any]:
    attachments = await VisitorService.get_attachments(db, appointment_id)
    return {
        "items": [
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
            for att in attachments
        ]
    }


@appointment_router.post("/{appointment_id:int}/attachments", summary="上传附件", dependencies=[Dependency(require_any_role)])
async def upload_attachment(
    appointment_id: int,
    data: Dict[str, Any] = Body(media_type=RequestEncodingType.MULTI_PART),
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> Dict[str, Any]:
    import os
    from litestar.datastructures import UploadFile

    file: UploadFile = data.get("file")
    evidence_type = data.get("evidence_type", EvidenceType.OTHER)
    is_required_str = data.get("is_required", "false")
    is_required = str(is_required_str).lower() == "true"

    if not file:
        from litestar.exceptions import BadRequestException
        raise BadRequestException(detail="请选择要上传的文件")

    file_name = file.filename or "attachment"
    file_content = await file.read()
    file_size = len(file_content)

    import hashlib
    file_hash = hashlib.md5(file_content).hexdigest()
    ext = os.path.splitext(file_name)[1]
    saved_name = f"{appointment_id}_{file_hash}{ext}"
    file_path = os.path.join(settings.BATCH_IMPORT_TEMP_DIR, saved_name)

    os.makedirs(os.path.dirname(file_path), exist_ok=True)
    with open(file_path, "wb") as f:
        f.write(file_content)

    try:
        attachment = await VisitorService.upload_attachment(
            db,
            appointment_id=appointment_id,
            file_name=file_name,
            file_path=file_path,
            file_type=file.content_type or "application/octet-stream",
            file_size=file_size,
            evidence_type=evidence_type,
            uploader_id=current_user["user_id"],
            is_required=is_required
        )
    except ValueError as e:
        from litestar.exceptions import BadRequestException
        raise BadRequestException(detail=str(e))

    return {
        "id": attachment.id,
        "appointment_id": attachment.appointment_id,
        "file_name": attachment.file_name,
        "file_path": attachment.file_path,
        "file_type": attachment.file_type,
        "file_size": attachment.file_size,
        "evidence_type": attachment.evidence_type,
        "evidence_type_name": EvidenceType.get_name(attachment.evidence_type),
        "uploader_id": attachment.uploader_id,
        "uploaded_at": attachment.uploaded_at.isoformat() if attachment.uploaded_at else None,
        "is_required": attachment.is_required,
        "is_valid": attachment.is_valid,
        "success": True
    }


batch_router = Router(path="/batch", tags=["批量处理"])


@batch_router.post("/import", summary="批量导入访客预约", dependencies=[Dependency(require_any_role)])
async def batch_import(
    data: Dict[str, Any] = Body(media_type=RequestEncodingType.MULTI_PART),
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> Dict[str, Any]:
    import os
    from litestar.datastructures import UploadFile

    if not can_operate(current_user["role"], Operation.BATCH_IMPORT):
        from litestar.exceptions import PermissionDeniedException
        role_name = Role.get_role_name(current_user["role"])
        raise PermissionDeniedException(detail=f"角色 {role_name} 无权批量导入")

    file: UploadFile = data.get("file")
    import_source = data.get("import_source", "批量导入")

    if not file:
        from litestar.exceptions import BadRequestException
        raise BadRequestException(detail="请选择要导入的文件")

    file_name = file.filename or "import.xlsx"
    batch_no = BatchImportService.generate_batch_no()
    file_path = os.path.join(settings.BATCH_IMPORT_TEMP_DIR, f"{batch_no}_{file_name}")

    content = await file.read()
    os.makedirs(os.path.dirname(file_path), exist_ok=True)
    with open(file_path, "wb") as f:
        f.write(content)

    result = await BatchImportService.import_batch(
        db,
        file_path=file_path,
        file_name=file_name,
        import_source=import_source,
        importer_id=current_user["user_id"],
        importer_name=current_user["real_name"],
        importer_role=current_user["role"]
    )

    if not result["success"]:
        from litestar.exceptions import BadRequestException
        raise BadRequestException(detail=result.get("message", "导入失败"), extra=result)

    return result


@batch_router.post("/process", summary="批量处理", dependencies=[Dependency(require_any_role)])
async def batch_process(
    data: BatchProcessRequest,
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> BatchProcessResponse:
    if not can_operate(current_user["role"], data.operation):
        from litestar.exceptions import PermissionDeniedException
        role_name = Role.get_role_name(current_user["role"])
        raise PermissionDeniedException(detail=f"角色 {role_name} 无权执行操作 {data.operation}")

    evidence = data.evidence or {}
    if data.evidence_types:
        evidence["evidence_types"] = data.evidence_types

    result = await BatchImportService.batch_process(
        db,
        appointment_ids=data.appointment_ids,
        operation=data.operation,
        target_status=data.target_status,
        handler_id=current_user["user_id"],
        handler_role=current_user["role"],
        handler_name=current_user["real_name"],
        remark=data.remark,
        evidence=evidence
    )

    return BatchProcessResponse(**result)


ledger_router = Router(path="/ledger", tags=["访客台账"])


@ledger_router.get("", summary="获取访客台账", dependencies=[Dependency(require_any_role)])
async def get_ledger(
    page: int = Parameter(default=1, ge=1),
    page_size: int = Parameter(default=20, ge=1, le=100),
    visitor_name: Optional[str] = Parameter(default=None),
    visitor_phone: Optional[str] = Parameter(default=None),
    host_department: Optional[str] = Parameter(default=None),
    final_status: Optional[str] = Parameter(default=None),
    visit_date_start: Optional[str] = Parameter(default=None),
    visit_date_end: Optional[str] = Parameter(default=None),
    batch_no: Optional[str] = Parameter(default=None),
    appointment_no: Optional[str] = Parameter(default=None),
    reception_confirm_status: Optional[str] = Parameter(default=None),
    departure_archive_status: Optional[str] = Parameter(default=None),
    import_source: Optional[str] = Parameter(default=None),
    current_user: Dict[str, Any] = Dependency(get_current_user),
    db: AsyncSession = Dependency(get_db)
) -> PaginatedResponse:
    from datetime import date as date_type

    filters = {}
    if visitor_name:
        filters["visitor_name"] = visitor_name
    if visitor_phone:
        filters["visitor_phone"] = visitor_phone
    if host_department:
        filters["host_department"] = host_department
    if final_status:
        filters["final_status"] = final_status
    if visit_date_start:
        filters["visit_date_start"] = date_type.fromisoformat(visit_date_start)
    if visit_date_end:
        filters["visit_date_end"] = date_type.fromisoformat(visit_date_end)
    if batch_no:
        filters["batch_no"] = batch_no
    if appointment_no:
        filters["appointment_no"] = appointment_no
    if reception_confirm_status:
        filters["reception_confirm_status"] = reception_confirm_status
    if departure_archive_status:
        filters["departure_archive_status"] = departure_archive_status
    if import_source:
        filters["import_source"] = import_source

    result = await VisitorService.get_ledger(
        db,
        filters=filters,
        page=page,
        page_size=page_size
    )

    return PaginatedResponse(**result)


api_router = Router(
    path="/api/v1",
    route_handlers=[
        auth_router,
        appointment_router,
        batch_router,
        ledger_router
    ]
)
