from typing import List, Optional, Dict, Any
from datetime import datetime
from litestar import Router, get, post, put, patch, Request
from litestar.params import Query
from litestar.di import Provide
from sqlalchemy.orm import Session

from .database import get_db
from .models import User, AuditLog, ProcessingRecord, ImportBatch, BatchOperation
from .schemas import (
    LoginRequest,
    TokenResponse,
    UserInfo,
    InspectionOrderCreate,
    InspectionOrderUpdate,
    InspectionOrderResponse,
    InspectionOrderDetailResponse,
    StatusTransitionRequest,
    BatchOperationResponse,
    StatisticsResponse,
    ImportBatchResponse,
    ProcessingRecordResponse,
    AuditLogResponse,
    AttachmentUploadRequest,
    AttachmentResponse,
)
from .services import (
    create_inspection_order,
    get_inspection_order,
    list_inspection_orders,
    update_inspection_order,
    transition_status,
    batch_transition_status,
    get_statistics,
    is_overdue,
    batch_import_orders,
    create_attachment,
    delete_attachment,
)
from .auth import (
    create_access_token,
    get_current_user,
    verify_password,
)
from .config import settings


@post("/api/auth/login")
async def login(
    request: Request, data: LoginRequest, db: Session
) -> TokenResponse:
    user = db.query(User).filter(User.username == data.username).first()
    if not user or not verify_password(data.password, user.hashed_password):
        from litestar.exceptions import NotAuthorizedException

        raise NotAuthorizedException("用户名或密码错误")

    access_token = create_access_token(
        data={
            "sub": user.username,
            "role": user.role,
            "user_id": user.id,
            "name": user.name,
        }
    )

    audit_log = AuditLog(
        operator_id=user.id,
        operator_name=user.name,
        operator_role=user.role,
        action="登录",
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
        detail="用户登录系统",
    )
    db.add(audit_log)
    db.commit()

    return TokenResponse(
        access_token=access_token,
        user=UserInfo(id=user.id, username=user.username, name=user.name, role=user.role),
    )


@get("/api/auth/me")
async def get_me(request: Request, db: Session) -> UserInfo:
    current_user = get_current_user(request)
    return UserInfo(
        id=current_user["user_id"],
        username=current_user["username"],
        name=current_user["name"],
        role=current_user["role"],
    )


@post("/api/inspection-orders")
async def create_order(
    request: Request, data: InspectionOrderCreate, db: Session
) -> InspectionOrderResponse:
    current_user = get_current_user(request)
    if current_user["role"] != "会籍顾问":
        from litestar.exceptions import PermissionDeniedException
        raise PermissionDeniedException("只有会籍顾问可以创建巡检单")

    order = create_inspection_order(db, data, current_user)
    return InspectionOrderResponse(
        id=order.id,
        order_no=order.order_no,
        equipment_name=order.equipment_name,
        equipment_code=order.equipment_code,
        location=order.location,
        inspection_date=order.inspection_date,
        inspector=order.inspector,
        status=order.status,
        current_handler=order.current_handler,
        anomaly_type=order.anomaly_type,
        anomaly_description=order.anomaly_description,
        material_status=order.material_status,
        deadline=order.deadline,
        version=order.version,
        created_by=order.created_by,
        created_at=order.created_at,
        updated_at=order.updated_at,
        import_batch_no=order.import_batch_no,
        import_source=order.import_source,
        is_overdue=is_overdue(order),
    )


@get("/api/inspection-orders")
async def list_orders(
    request: Request,
    db: Session,
    status: Optional[str] = Query(default=None),
    equipment_name: Optional[str] = Query(default=None),
    current_handler: Optional[str] = Query(default=None),
    skip: int = Query(default=0),
    limit: int = Query(default=100),
) -> Dict[str, Any]:
    get_current_user(request)
    orders, total = list_inspection_orders(
        db, status, equipment_name, current_handler, skip, limit
    )
    return {
        "items": [
            InspectionOrderResponse(
                id=o.id,
                order_no=o.order_no,
                equipment_name=o.equipment_name,
                equipment_code=o.equipment_code,
                location=o.location,
                inspection_date=o.inspection_date,
                inspector=o.inspector,
                status=o.status,
                current_handler=o.current_handler,
                anomaly_type=o.anomaly_type,
                anomaly_description=o.anomaly_description,
                material_status=o.material_status,
                deadline=o.deadline,
                version=o.version,
                created_by=o.created_by,
                created_at=o.created_at,
                updated_at=o.updated_at,
                import_batch_no=o.import_batch_no,
                import_source=o.import_source,
                is_overdue=is_overdue(o),
            )
            for o in orders
        ],
        "total": total,
        "skip": skip,
        "limit": limit,
    }


@get("/api/inspection-orders/{order_id:int}")
async def get_order(
    request: Request, order_id: int, db: Session
) -> InspectionOrderDetailResponse:
    get_current_user(request)
    order = get_inspection_order(db, order_id)

    attachments_resp = []
    for a in order.attachments:
        attachments_resp.append({
            "id": a.id,
            "order_id": a.order_id,
            "file_name": a.file_name,
            "file_type": a.file_type,
            "file_size": a.file_size,
            "evidence_type": a.evidence_type,
            "uploaded_by": a.uploaded_by,
            "created_at": a.created_at,
        })

    records_resp = []
    for r in sorted(order.processing_records, key=lambda x: x.created_at, reverse=True):
        records_resp.append({
            "id": r.id,
            "order_id": r.order_id,
            "from_status": r.from_status,
            "to_status": r.to_status,
            "action": r.action,
            "handler": r.handler,
            "remark": r.remark,
            "anomaly_reason": r.anomaly_reason,
            "created_at": r.created_at,
        })

    return InspectionOrderDetailResponse(
        id=order.id,
        order_no=order.order_no,
        equipment_name=order.equipment_name,
        equipment_code=order.equipment_code,
        location=order.location,
        inspection_date=order.inspection_date,
        inspector=order.inspector,
        status=order.status,
        current_handler=order.current_handler,
        anomaly_type=order.anomaly_type,
        anomaly_description=order.anomaly_description,
        material_status=order.material_status,
        deadline=order.deadline,
        version=order.version,
        created_by=order.created_by,
        created_at=order.created_at,
        updated_at=order.updated_at,
        import_batch_no=order.import_batch_no,
        import_source=order.import_source,
        is_overdue=is_overdue(order),
        attachments=attachments_resp,
        processing_records=records_resp,
    )


@put("/api/inspection-orders/{order_id:int}")
async def update_order(
    request: Request,
    order_id: int,
    data: InspectionOrderUpdate,
    db: Session,
    version: Optional[int] = Query(default=None),
) -> InspectionOrderResponse:
    current_user = get_current_user(request)
    order = update_inspection_order(db, order_id, data, current_user, version)
    return InspectionOrderResponse(
        id=order.id,
        order_no=order.order_no,
        equipment_name=order.equipment_name,
        equipment_code=order.equipment_code,
        location=order.location,
        inspection_date=order.inspection_date,
        inspector=order.inspector,
        status=order.status,
        current_handler=order.current_handler,
        anomaly_type=order.anomaly_type,
        anomaly_description=order.anomaly_description,
        material_status=order.material_status,
        deadline=order.deadline,
        version=order.version,
        created_by=order.created_by,
        created_at=order.created_at,
        updated_at=order.updated_at,
        import_batch_no=order.import_batch_no,
        import_source=order.import_source,
        is_overdue=is_overdue(order),
    )


@post("/api/inspection-orders/{order_id:int}/transition")
async def transition_order(
    request: Request,
    order_id: int,
    db: Session,
    target_status: str = Query(),
    remark: Optional[str] = Query(default=None),
    version: Optional[int] = Query(default=None),
    anomaly_reason: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    current_user = get_current_user(request)
    success, message, order = transition_status(
        db, order_id, target_status, current_user, remark, version, anomaly_reason
    )
    return {
        "success": success,
        "message": message,
        "order": InspectionOrderResponse(
            id=order.id,
            order_no=order.order_no,
            equipment_name=order.equipment_name,
            equipment_code=order.equipment_code,
            location=order.location,
            inspection_date=order.inspection_date,
            inspector=order.inspector,
            status=order.status,
            current_handler=order.current_handler,
            anomaly_type=order.anomaly_type,
            anomaly_description=order.anomaly_description,
            material_status=order.material_status,
            deadline=order.deadline,
            version=order.version,
            created_by=order.created_by,
            created_at=order.created_at,
            updated_at=order.updated_at,
            import_batch_no=order.import_batch_no,
            import_source=order.import_source,
            is_overdue=is_overdue(order),
        ) if success else None,
    }


@post("/api/inspection-orders/batch-transition")
async def batch_transition(
    request: Request, data: StatusTransitionRequest, db: Session
) -> BatchOperationResponse:
    current_user = get_current_user(request)
    return batch_transition_status(db, data, current_user)


@post("/api/inspection-orders/batch-import")
async def batch_import(
    request: Request,
    db: Session,
    data: List[Dict[str, Any]],
    source: str = Query(default="离线台账导入"),
) -> Dict[str, Any]:
    current_user = get_current_user(request)
    import_batch, results = batch_import_orders(db, data, current_user, source)

    orders_data = []
    for r in results:
        if r["success"]:
            order = get_inspection_order(db, r["id"])
            orders_data.append(
                InspectionOrderResponse(
                    id=order.id,
                    order_no=order.order_no,
                    equipment_name=order.equipment_name,
                    equipment_code=order.equipment_code,
                    location=order.location,
                    inspection_date=order.inspection_date,
                    inspector=order.inspector,
                    status=order.status,
                    current_handler=order.current_handler,
                    anomaly_type=order.anomaly_type,
                    anomaly_description=order.anomaly_description,
                    material_status=order.material_status,
                    deadline=order.deadline,
                    version=order.version,
                    created_by=order.created_by,
                    created_at=order.created_at,
                    updated_at=order.updated_at,
                    import_batch_no=order.import_batch_no,
                    import_source=order.import_source,
                    is_overdue=is_overdue(order),
                )
            )

    return {
        "batch": ImportBatchResponse(
            id=import_batch.id,
            batch_no=import_batch.batch_no,
            source=import_batch.source,
            total_count=import_batch.total_count,
            success_count=import_batch.success_count,
            fail_count=import_batch.fail_count,
            difference_detail=import_batch.difference_detail,
            imported_by=import_batch.imported_by,
            created_at=import_batch.created_at,
        ),
        "results": results,
        "orders": orders_data,
    }


@get("/api/statistics")
async def get_stats(request: Request, db: Session) -> StatisticsResponse:
    get_current_user(request)
    stats = get_statistics(db)
    return StatisticsResponse(**stats)


@get("/api/audit-logs")
async def list_audit_logs(
    request: Request,
    db: Session,
    order_id: Optional[int] = Query(default=None),
    skip: int = Query(default=0),
    limit: int = Query(default=100),
) -> Dict[str, Any]:
    get_current_user(request)
    query = db.query(AuditLog).order_by(AuditLog.created_at.desc())
    if order_id:
        query = query.filter(AuditLog.order_id == order_id)
    total = query.count()
    logs = query.offset(skip).limit(limit).all()
    return {
        "items": [
            AuditLogResponse(
                id=l.id,
                order_id=l.order_id,
                operator_name=l.operator_name,
                operator_role=l.operator_role,
                action=l.action,
                detail=l.detail,
                created_at=l.created_at,
            )
            for l in logs
        ],
        "total": total,
    }


@get("/api/processing-records")
async def list_processing_records(
    request: Request,
    db: Session,
    order_id: Optional[int] = Query(default=None),
) -> List[ProcessingRecordResponse]:
    get_current_user(request)
    query = db.query(ProcessingRecord).order_by(ProcessingRecord.created_at.desc())
    if order_id:
        query = query.filter(ProcessingRecord.order_id == order_id)
    records = query.all()
    return [
        ProcessingRecordResponse(
            id=r.id,
            order_id=r.order_id,
            from_status=r.from_status,
            to_status=r.to_status,
            action=r.action,
            handler=r.handler,
            remark=r.remark,
            anomaly_reason=r.anomaly_reason,
            created_at=r.created_at,
        )
        for r in records
    ]


@get("/api/import-batches")
async def list_import_batches(
    request: Request,
    db: Session,
    skip: int = Query(default=0),
    limit: int = Query(default=50),
) -> Dict[str, Any]:
    get_current_user(request)
    query = db.query(ImportBatch).order_by(ImportBatch.created_at.desc())
    total = query.count()
    batches = query.offset(skip).limit(limit).all()
    return {
        "items": [
            ImportBatchResponse(
                id=b.id,
                batch_no=b.batch_no,
                source=b.source,
                total_count=b.total_count,
                success_count=b.success_count,
                fail_count=b.fail_count,
                difference_detail=b.difference_detail,
                imported_by=b.imported_by,
                created_at=b.created_at,
            )
            for b in batches
        ],
        "total": total,
    }


@get("/api/batch-operations")
async def list_batch_operations(
    request: Request,
    db: Session,
    batch_no: Optional[str] = Query(default=None),
    skip: int = Query(default=0),
    limit: int = Query(default=100),
) -> Dict[str, Any]:
    get_current_user(request)
    query = db.query(BatchOperation).order_by(BatchOperation.created_at.desc())
    if batch_no:
        query = query.filter(BatchOperation.batch_no == batch_no)
    total = query.count()
    operations = query.offset(skip).limit(limit).all()
    return {
        "items": [
            {
                "id": op.id,
                "batch_no": op.batch_no,
                "order_id": op.order_id,
                "order_no": op.order_no,
                "action": op.action,
                "success": op.success,
                "result_message": op.result_message,
                "operator": op.operator,
                "created_at": op.created_at,
            }
            for op in operations
        ],
        "total": total,
    }


@post("/api/inspection-orders/{order_id:int}/attachments")
async def upload_attachment(
    request: Request,
    order_id: int,
    data: AttachmentUploadRequest,
    db: Session,
) -> AttachmentResponse:
    current_user = get_current_user(request)
    attachment = create_attachment(
        db,
        order_id=order_id,
        file_name=data.file_name,
        file_type=data.file_type,
        file_size=data.file_size,
        file_data=data.file_data,
        evidence_type=data.evidence_type,
        current_user=current_user,
        expected_version=data.expected_version,
    )
    return AttachmentResponse(
        id=attachment.id,
        order_id=attachment.order_id,
        file_name=attachment.file_name,
        file_type=attachment.file_type,
        file_size=attachment.file_size,
        evidence_type=attachment.evidence_type,
        uploaded_by=attachment.uploaded_by,
        created_at=attachment.created_at,
    )


@get("/api/inspection-orders/{order_id:int}/attachments")
async def list_attachments(
    request: Request,
    order_id: int,
    db: Session,
) -> List[AttachmentResponse]:
    get_current_user(request)
    order = get_inspection_order(db, order_id)
    return [
        AttachmentResponse(
            id=a.id,
            order_id=a.order_id,
            file_name=a.file_name,
            file_type=a.file_type,
            file_size=a.file_size,
            evidence_type=a.evidence_type,
            uploaded_by=a.uploaded_by,
            created_at=a.created_at,
        )
        for a in order.attachments
    ]


@post("/api/attachments/{attachment_id:int}/delete")
async def remove_attachment(
    request: Request,
    attachment_id: int,
    db: Session,
) -> Dict[str, Any]:
    current_user = get_current_user(request)
    delete_attachment(db, attachment_id, current_user)
    return {"success": True, "message": "删除成功"}


api_router = Router(
    path="",
    route_handlers=[
        login,
        get_me,
        create_order,
        list_orders,
        get_order,
        update_order,
        transition_order,
        batch_transition,
        batch_import,
        get_stats,
        list_audit_logs,
        list_processing_records,
        list_import_batches,
        list_batch_operations,
        upload_attachment,
        list_attachments,
        remove_attachment,
    ],
    dependencies={"db": Provide(get_db)},
)
