from fastapi import FastAPI, Depends, HTTPException, Header, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_, desc
from datetime import datetime, timedelta
from typing import Optional, List

from .database import get_db, engine, Base
from . import models, schemas
from .models import RoleEnum, OrderStatusEnum, WarningLevelEnum, ArchiveStatusEnum, ResponsiblePostEnum

Base.metadata.create_all(bind=engine)

app = FastAPI(title="服装加工厂-月底集中处理面料采购单系统", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3006"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_user_from_header(x_role: str, x_username: str, db: Session):
    user = db.query(models.User).filter(
        models.User.username == x_username,
        models.User.role == x_role
    ).first()
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在或角色不匹配")
    return user


def check_warning_level(order: models.FabricPurchaseOrder):
    if not order.deadline:
        order.warning_level = WarningLevelEnum.NORMAL
        return
    now = datetime.utcnow()
    if order.status in [OrderStatusEnum.VERIFICATION_COMPLETED, OrderStatusEnum.ARCHIVED]:
        order.warning_level = WarningLevelEnum.NORMAL
        return
    delta = order.deadline - now
    if delta.days < 0:
        order.warning_level = WarningLevelEnum.OVERDUE
    elif delta.days <= 2:
        order.warning_level = WarningLevelEnum.APPROACHING
    else:
        order.warning_level = WarningLevelEnum.NORMAL


def update_responsible_post(order: models.FabricPurchaseOrder, status: OrderStatusEnum, db: Session):
    post_map = {
        OrderStatusEnum.PENDING_VERIFICATION: ResponsiblePostEnum.FABRIC_SUPERVISOR,
        OrderStatusEnum.SUPPLEMENT_REQUIRED: ResponsiblePostEnum.FABRIC_REGISTRAR,
        OrderStatusEnum.VERIFICATION_FAILED: ResponsiblePostEnum.FABRIC_SUPERVISOR,
        OrderStatusEnum.PENDING_CUTTING_RECEIPT: ResponsiblePostEnum.FABRIC_REGISTRAR,
        OrderStatusEnum.PENDING_FOLLOWER_CONFIRM: ResponsiblePostEnum.ORDER_FOLLOWER,
        OrderStatusEnum.PENDING_PATTERN_CONFIRM: ResponsiblePostEnum.PATTERN_SUPERVISOR,
        OrderStatusEnum.PENDING_FINAL_ARCHIVE: ResponsiblePostEnum.FACTORY_REVIEWER,
        OrderStatusEnum.VERIFICATION_COMPLETED: ResponsiblePostEnum.FACTORY_REVIEWER,
        OrderStatusEnum.ARCHIVED: None,
    }
    order.responsible_post = post_map.get(status)

    if order.responsible_post:
        post_user = db.query(models.User).filter(
            models.User.role == order.responsible_post.value
        ).first()
        if post_user:
            order.current_handler = post_user.username
            order.current_handler_name = post_user.name


def add_processing_record(db: Session, order_id: int, action: str, handler: str,
                          handler_role: str, from_status: str, to_status: str,
                          opinion: str = None, remark: str = None):
    record = models.ProcessingRecord(
        order_id=order_id,
        action=action,
        handler=handler,
        handler_role=handler_role,
        from_status=from_status,
        to_status=to_status,
        opinion=opinion,
        remark=remark
    )
    db.add(record)


def add_audit_remark(db: Session, order_id: int, content: str, created_by: str):
    remark = models.AuditRemark(
        order_id=order_id,
        content=content,
        created_by=created_by
    )
    db.add(remark)


def add_exception_reason(db: Session, order_id: int, reason_type: str, description: str,
                         related_module: str, created_by: str):
    exc = models.ExceptionReason(
        order_id=order_id,
        reason_type=reason_type,
        description=description,
        related_module=related_module,
        created_by=created_by
    )
    db.add(exc)


def validate_required_evidence(order: models.FabricPurchaseOrder) -> List[str]:
    missing = []
    if not order.fabric_purchase_data:
        missing.append("面辅料采购资料缺失")
    if not order.arrival_inspection_data:
        missing.append("到料检验资料缺失")
    if not order.registration_data:
        missing.append("面料采购单登记资料缺失")
    return missing


def validate_cutting_evidence(order: models.FabricPurchaseOrder, action: str = None) -> List[str]:
    missing = []
    has_receipt = order.cutting_receipt_data or len(order.cutting_receipts) > 0
    
    if not has_receipt:
        missing.append("裁剪领用证据缺失")
        return missing
    
    if action in ["follower_confirm_pass", "pattern_confirm_pass", "final_archive"]:
        latest_receipt = max(order.cutting_receipts, key=lambda r: r.created_at) if order.cutting_receipts else None
        
        if not latest_receipt:
            missing.append("裁剪领用证据缺失")
            return missing
        
        if action in ["pattern_confirm_pass", "final_archive"]:
            if not latest_receipt.confirmed_by_follower:
                missing.append("跟单员尚未确认")
        
        if action == "final_archive":
            if not latest_receipt.confirmed_by_pattern:
                missing.append("版房主管尚未确认")
    
    return missing


ROLE_PERMISSIONS = {
    RoleEnum.FABRIC_REGISTRAR: ["create", "view", "supplement", "list_own", "cutting_receipt"],
    RoleEnum.FABRIC_SUPERVISOR: ["view", "verify", "reject", "batch_process", "list_all"],
    RoleEnum.ORDER_FOLLOWER: ["view", "follower_confirm", "list_all"],
    RoleEnum.PATTERN_SUPERVISOR: ["view", "pattern_confirm", "list_all"],
    RoleEnum.FACTORY_REVIEWER: ["view", "final_review", "archive", "batch_process", "list_all"],
}

STATUS_TRANSITIONS = {
    OrderStatusEnum.PENDING_VERIFICATION: {
        "verify_pass": {
            "target": OrderStatusEnum.PENDING_CUTTING_RECEIPT,
            "allowed_roles": [RoleEnum.FABRIC_SUPERVISOR],
            "action_name": "核验通过"
        },
        "verify_fail": {
            "target": OrderStatusEnum.VERIFICATION_FAILED,
            "allowed_roles": [RoleEnum.FABRIC_SUPERVISOR],
            "action_name": "核验失败"
        },
        "supplement": {
            "target": OrderStatusEnum.SUPPLEMENT_REQUIRED,
            "allowed_roles": [RoleEnum.FABRIC_SUPERVISOR],
            "action_name": "退回补正"
        }
    },
    OrderStatusEnum.VERIFICATION_FAILED: {
        "supplement": {
            "target": OrderStatusEnum.SUPPLEMENT_REQUIRED,
            "allowed_roles": [RoleEnum.FABRIC_SUPERVISOR],
            "action_name": "退回补正"
        },
        "start_cutting_process": {
            "target": OrderStatusEnum.PENDING_CUTTING_RECEIPT,
            "allowed_roles": [RoleEnum.FABRIC_SUPERVISOR],
            "action_name": "启动裁剪领用流程"
        },
        "final_review_pass": {
            "target": OrderStatusEnum.VERIFICATION_COMPLETED,
            "allowed_roles": [RoleEnum.FACTORY_REVIEWER],
            "action_name": "复核通过"
        },
        "final_review_fail": {
            "target": OrderStatusEnum.VERIFICATION_FAILED,
            "allowed_roles": [RoleEnum.FACTORY_REVIEWER],
            "action_name": "复核失败"
        }
    },
    OrderStatusEnum.SUPPLEMENT_REQUIRED: {
        "submit_supplement": {
            "target": OrderStatusEnum.PENDING_VERIFICATION,
            "allowed_roles": [RoleEnum.FABRIC_REGISTRAR],
            "action_name": "补正提交"
        }
    },
    OrderStatusEnum.PENDING_CUTTING_RECEIPT: {
        "submit_cutting_receipt": {
            "target": OrderStatusEnum.PENDING_FOLLOWER_CONFIRM,
            "allowed_roles": [RoleEnum.FABRIC_REGISTRAR],
            "action_name": "提交裁剪领用证据"
        }
    },
    OrderStatusEnum.PENDING_FOLLOWER_CONFIRM: {
        "follower_confirm_pass": {
            "target": OrderStatusEnum.PENDING_PATTERN_CONFIRM,
            "allowed_roles": [RoleEnum.ORDER_FOLLOWER],
            "action_name": "跟单员确认"
        },
        "follower_confirm_fail": {
            "target": OrderStatusEnum.PENDING_CUTTING_RECEIPT,
            "allowed_roles": [RoleEnum.ORDER_FOLLOWER],
            "action_name": "跟单员退回"
        }
    },
    OrderStatusEnum.PENDING_PATTERN_CONFIRM: {
        "pattern_confirm_pass": {
            "target": OrderStatusEnum.PENDING_FINAL_ARCHIVE,
            "allowed_roles": [RoleEnum.PATTERN_SUPERVISOR],
            "action_name": "版房主管确认"
        },
        "pattern_confirm_fail": {
            "target": OrderStatusEnum.PENDING_CUTTING_RECEIPT,
            "allowed_roles": [RoleEnum.PATTERN_SUPERVISOR],
            "action_name": "版房主管退回"
        }
    },
    OrderStatusEnum.PENDING_FINAL_ARCHIVE: {
        "final_archive": {
            "target": OrderStatusEnum.ARCHIVED,
            "allowed_roles": [RoleEnum.FACTORY_REVIEWER],
            "action_name": "厂长复核归档"
        },
        "final_archive_fail": {
            "target": OrderStatusEnum.PENDING_CUTTING_RECEIPT,
            "allowed_roles": [RoleEnum.FACTORY_REVIEWER],
            "action_name": "厂长退回"
        }
    },
    OrderStatusEnum.VERIFICATION_COMPLETED: {
        "archive": {
            "target": OrderStatusEnum.ARCHIVED,
            "allowed_roles": [RoleEnum.FACTORY_REVIEWER],
            "action_name": "归档"
        }
    },
    OrderStatusEnum.ARCHIVED: {}
}

CAN_VIEW_ALL_ROLES = [
    RoleEnum.FABRIC_SUPERVISOR,
    RoleEnum.ORDER_FOLLOWER,
    RoleEnum.PATTERN_SUPERVISOR,
    RoleEnum.FACTORY_REVIEWER
]


@app.get("/api/users")
def list_users(db: Session = Depends(get_db)):
    users = db.query(models.User).all()
    return [schemas.UserResponse.model_validate(u) for u in users]


@app.get("/api/users/current")
def get_current_user_info(x_role: str = Header(...), x_username: str = Header(...), db: Session = Depends(get_db)):
    user = get_user_from_header(x_role, x_username, db)
    return schemas.UserResponse.model_validate(user)


@app.get("/api/orders")
def list_orders(
    status: Optional[str] = None,
    warning_level: Optional[str] = None,
    keyword: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    x_role: str = Header(...),
    x_username: str = Header(...),
    db: Session = Depends(get_db)
):
    user = get_user_from_header(x_role, x_username, db)

    query = db.query(models.FabricPurchaseOrder)

    if user.role == RoleEnum.FABRIC_REGISTRAR:
        query = query.filter(models.FabricPurchaseOrder.created_by == x_username)

    if status:
        query = query.filter(models.FabricPurchaseOrder.status == status)
    if warning_level:
        query = query.filter(models.FabricPurchaseOrder.warning_level == warning_level)
    if keyword:
        query = query.filter(
            or_(
                models.FabricPurchaseOrder.order_no.contains(keyword),
                models.FabricPurchaseOrder.fabric_name.contains(keyword),
                models.FabricPurchaseOrder.supplier.contains(keyword)
            )
        )

    total = query.count()
    orders = query.order_by(desc(models.FabricPurchaseOrder.created_at)) \
        .offset((page - 1) * page_size) \
        .limit(page_size) \
        .all()

    for order in orders:
        check_warning_level(order)
    db.commit()

    return schemas.OrderListResponse(
        total=total,
        items=[schemas.FabricPurchaseOrderResponse.model_validate(o) for o in orders],
        page=page,
        page_size=page_size
    )


@app.get("/api/orders/{order_id}")
def get_order(
    order_id: int,
    x_role: str = Header(...),
    x_username: str = Header(...),
    db: Session = Depends(get_db)
):
    user = get_user_from_header(x_role, x_username, db)

    order = db.query(models.FabricPurchaseOrder).filter(
        models.FabricPurchaseOrder.id == order_id
    ).first()
    if not order:
        raise HTTPException(status_code=404, detail="采购单不存在")

    if user.role == RoleEnum.FABRIC_REGISTRAR and order.created_by != x_username:
        raise HTTPException(status_code=403, detail="无权查看此采购单")

    check_warning_level(order)
    update_responsible_post(order, order.status, db)
    db.commit()
    db.refresh(order)

    return schemas.FabricPurchaseOrderResponse.model_validate(order)


@app.post("/api/orders")
def create_order(
    order_data: schemas.FabricPurchaseOrderCreate,
    x_role: str = Header(...),
    x_username: str = Header(...),
    db: Session = Depends(get_db)
):
    user = get_user_from_header(x_role, x_username, db)

    if user.role != RoleEnum.FABRIC_REGISTRAR:
        raise HTTPException(status_code=403, detail="只有面料采购登记员可以创建采购单")

    existing = db.query(models.FabricPurchaseOrder).filter(
        models.FabricPurchaseOrder.order_no == order_data.order_no
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="采购单号已存在")

    order = models.FabricPurchaseOrder(
        **order_data.model_dump(),
        status=OrderStatusEnum.PENDING_VERIFICATION,
        version=1,
        archive_status=ArchiveStatusEnum.NOT_ARCHIVED,
        created_by=x_username
    )

    check_warning_level(order)
    update_responsible_post(order, OrderStatusEnum.PENDING_VERIFICATION, db)
    db.add(order)
    db.flush()

    add_processing_record(
        db, order.id, "创建", x_username, user.role.value,
        None, OrderStatusEnum.PENDING_VERIFICATION.value,
        "创建面料采购单"
    )
    add_audit_remark(db, order.id, f"采购单由 {user.name} 创建", x_username)

    db.commit()
    db.refresh(order)

    return schemas.FabricPurchaseOrderResponse.model_validate(order)


@app.post("/api/orders/{order_id}/status")
def update_order_status(
    order_id: int,
    request: schemas.StatusUpdateRequest,
    x_role: str = Header(...),
    x_username: str = Header(...),
    db: Session = Depends(get_db)
):
    user = get_user_from_header(x_role, x_username, db)

    order = db.query(models.FabricPurchaseOrder).filter(
        models.FabricPurchaseOrder.id == order_id
    ).first()
    if not order:
        raise HTTPException(status_code=404, detail="采购单不存在")

    if order.version != request.version:
        raise HTTPException(status_code=409, detail="版本冲突，请刷新后重试")

    current_status = order.status
    transitions = STATUS_TRANSITIONS.get(current_status, {})
    transition = transitions.get(request.action)

    if not transition:
        raise HTTPException(status_code=400, detail=f"当前状态不支持操作: {request.action}")

    if user.role not in transition["allowed_roles"]:
        raise HTTPException(status_code=403, detail="无权执行此操作")

    if user.role == RoleEnum.FABRIC_REGISTRAR and order.created_by != x_username:
        raise HTTPException(status_code=403, detail="无权操作此采购单")

    if request.action in ["verify_pass", "final_review_pass"]:
        missing = validate_required_evidence(order)
        if missing:
            add_exception_reason(
                db, order.id, "资料缺失",
                "、".join(missing), "资料校验", x_username
            )
            db.commit()
            raise HTTPException(status_code=400, detail=f"资料不完整: {', '.join(missing)}")

    if request.action == "submit_cutting_receipt":
        missing_cutting = validate_cutting_evidence(order, request.action)
        if missing_cutting:
            add_exception_reason(
                db, order.id, "裁剪证据缺失",
                "、".join(missing_cutting), "裁剪领用", x_username
            )
            db.commit()
            raise HTTPException(status_code=400, detail=f"裁剪领用证据不完整: {', '.join(missing_cutting)}")

    if request.action == "follower_confirm_pass":
        missing_cutting = validate_cutting_evidence(order, request.action)
        if missing_cutting:
            add_exception_reason(
                db, order.id, "跟单确认失败",
                "、".join(missing_cutting), "裁剪领用", x_username
            )
            db.commit()
            raise HTTPException(status_code=400, detail=f"跟单确认失败: {', '.join(missing_cutting)}")
        latest_receipt = max(order.cutting_receipts, key=lambda r: r.created_at)
        latest_receipt.confirmed_by_follower = 1
        latest_receipt.follower_confirmed_at = datetime.utcnow()
        latest_receipt.follower_confirmed_by = x_username
        add_audit_remark(db, order.id, f"{user.name} (跟单员) 确认了裁剪领用证据", x_username)

    if request.action == "pattern_confirm_pass":
        missing_cutting = validate_cutting_evidence(order, request.action)
        if missing_cutting:
            add_exception_reason(
                db, order.id, "版房确认失败",
                "、".join(missing_cutting), "裁剪领用", x_username
            )
            db.commit()
            raise HTTPException(status_code=400, detail=f"版房确认失败: {', '.join(missing_cutting)}")
        latest_receipt = max(order.cutting_receipts, key=lambda r: r.created_at)
        latest_receipt.confirmed_by_pattern = 1
        latest_receipt.pattern_confirmed_at = datetime.utcnow()
        latest_receipt.pattern_confirmed_by = x_username
        add_audit_remark(db, order.id, f"{user.name} (版房主管) 确认了裁剪领用证据", x_username)

    if request.action == "final_archive":
        missing_cutting = validate_cutting_evidence(order, request.action)
        if missing_cutting:
            add_exception_reason(
                db, order.id, "归档失败",
                "、".join(missing_cutting), "裁剪领用", x_username
            )
            db.commit()
            raise HTTPException(status_code=400, detail=f"归档失败: {', '.join(missing_cutting)}")

    check_warning_level(order)
    if order.warning_level == WarningLevelEnum.OVERDUE:
        if request.action not in ["supplement", "submit_supplement", "submit_cutting_receipt"]:
            raise HTTPException(status_code=400, detail="采购单已超期，仅允许补正操作")

    from_status = order.status.value
    to_status = transition["target"].value
    target_enum = transition["target"]
    order.status = target_enum
    order.version += 1
    order.last_handler = x_username
    order.last_handler_name = user.name
    order.last_opinion = request.opinion

    if target_enum == OrderStatusEnum.ARCHIVED:
        order.archive_status = ArchiveStatusEnum.ARCHIVED
    elif target_enum == OrderStatusEnum.PENDING_FINAL_ARCHIVE:
        order.archive_status = ArchiveStatusEnum.PENDING_ARCHIVE

    if request.action == "verify_fail" and request.opinion:
        add_exception_reason(
            db, order.id, "核验失败",
            request.opinion, "核验", x_username
        )

    if request.action == "supplement" and request.opinion:
        add_exception_reason(
            db, order.id, "退回补正",
            request.opinion, "补正", x_username
        )

    if request.action == "submit_supplement":
        for exc in order.exception_reasons:
            if exc.resolved == 0 and exc.related_module == "补正":
                exc.resolved = 1
                exc.resolved_at = datetime.utcnow()

    update_responsible_post(order, target_enum, db)

    add_processing_record(
        db, order.id, transition["action_name"], x_username, user.role.value,
        from_status, to_status, request.opinion, request.remark
    )
    add_audit_remark(
        db, order.id,
        f"{user.name} 执行了 {transition['action_name']} 操作",
        x_username
    )

    check_warning_level(order)
    db.commit()
    db.refresh(order)

    return schemas.FabricPurchaseOrderResponse.model_validate(order)


@app.post("/api/orders/{order_id}/supplement")
def supplement_order(
    order_id: int,
    request: schemas.SupplementRequest,
    x_role: str = Header(...),
    x_username: str = Header(...),
    db: Session = Depends(get_db)
):
    user = get_user_from_header(x_role, x_username, db)

    order = db.query(models.FabricPurchaseOrder).filter(
        models.FabricPurchaseOrder.id == order_id
    ).first()
    if not order:
        raise HTTPException(status_code=404, detail="采购单不存在")

    if order.version != request.version:
        raise HTTPException(status_code=409, detail="版本冲突，请刷新后重试")

    if user.role != RoleEnum.FABRIC_REGISTRAR:
        raise HTTPException(status_code=403, detail="只有面料采购登记员可以补正")

    if order.created_by != x_username:
        raise HTTPException(status_code=403, detail="无权补正此采购单")

    if order.status not in [OrderStatusEnum.SUPPLEMENT_REQUIRED, OrderStatusEnum.VERIFICATION_FAILED]:
        raise HTTPException(status_code=400, detail="当前状态不允许补正")

    module = request.module
    if module == "fabric_purchase":
        order.fabric_purchase_data = request.data
    elif module == "arrival_inspection":
        order.arrival_inspection_data = request.data
    elif module == "registration":
        order.registration_data = request.data
    else:
        raise HTTPException(status_code=400, detail="无效的模块")

    order.version += 1

    add_audit_remark(
        db, order.id,
        f"{user.name} 补正了 {module} 模块资料",
        x_username
    )
    add_exception_reason(
        db, order.id, "补正资料",
        f"补正模块: {module}", module, x_username
    )

    db.commit()
    db.refresh(order)

    return schemas.FabricPurchaseOrderResponse.model_validate(order)


@app.post("/api/orders/{order_id}/cutting-receipt")
def create_cutting_receipt(
    order_id: int,
    receipt_data: schemas.CuttingReceiptCreate,
    x_role: str = Header(...),
    x_username: str = Header(...),
    db: Session = Depends(get_db)
):
    user = get_user_from_header(x_role, x_username, db)

    order = db.query(models.FabricPurchaseOrder).filter(
        models.FabricPurchaseOrder.id == order_id
    ).first()
    if not order:
        raise HTTPException(status_code=404, detail="采购单不存在")

    original_status = order.status.value
    original_version = order.version

    if order.version != receipt_data.version:
        add_exception_reason(
            db, order.id, "版本冲突",
            f"原状态: {original_status}, 原版本: v{original_version}, 提交版本: v{receipt_data.version}, 当前版本: v{order.version}",
            "裁剪领用补录", x_username
        )
        add_processing_record(
            db, order.id, "补录裁剪领用证据", x_username, user.role.value,
            original_status, original_status,
            f"失败: 版本冲突（原v{original_version}，提交v{receipt_data.version}）",
            "版本冲突"
        )
        add_audit_remark(
            db, order.id,
            f"{user.name} 补录裁剪领用证据失败：版本冲突（原状态:{original_status} 原v{original_version}→提交v{receipt_data.version}）",
            x_username
        )
        db.commit()
        raise HTTPException(status_code=409, detail="版本冲突，请刷新后重试")

    if user.role not in [RoleEnum.FABRIC_REGISTRAR]:
        add_exception_reason(
            db, order.id, "越权操作",
            f"原状态: {original_status}, 角色 {user.role.value} 无权补录裁剪领用证据",
            "裁剪领用补录", x_username
        )
        add_processing_record(
            db, order.id, "补录裁剪领用证据", x_username, user.role.value,
            original_status, original_status,
            f"失败: 角色越权（{user.role.value}）",
            "权限校验"
        )
        add_audit_remark(
            db, order.id,
            f"{user.name} 补录裁剪领用证据失败：角色越权（原状态:{original_status} 角色:{user.role.value}）",
            x_username
        )
        db.commit()
        raise HTTPException(status_code=403, detail="只有面料采购登记员可以补录裁剪领用证据")

    if order.created_by != x_username:
        add_exception_reason(
            db, order.id, "越权操作",
            f"原状态: {original_status}, 非创建人 {x_username} 无权操作此采购单（创建人:{order.created_by}）",
            "裁剪领用补录", x_username
        )
        add_processing_record(
            db, order.id, "补录裁剪领用证据", x_username, user.role.value,
            original_status, original_status,
            f"失败: 非创建人无权操作（创建人:{order.created_by}）",
            "权限校验"
        )
        add_audit_remark(
            db, order.id,
            f"{user.name} 补录裁剪领用证据失败：非创建人无权操作（原状态:{original_status} 创建人:{order.created_by}）",
            x_username
        )
        db.commit()
        raise HTTPException(status_code=403, detail="无权操作此采购单")

    if order.current_handler and order.current_handler != x_username:
        handler_name = order.current_handler_name or order.current_handler
        add_exception_reason(
            db, order.id, "越权操作",
            f"原状态: {original_status}, 当前处理人为 {handler_name}，非 {x_username}",
            "裁剪领用补录", x_username
        )
        add_processing_record(
            db, order.id, "补录裁剪领用证据", x_username, user.role.value,
            original_status, original_status,
            f"失败: 当前处理人为 {handler_name}",
            "权限校验"
        )
        add_audit_remark(
            db, order.id,
            f"{user.name} 补录裁剪领用证据失败：当前处理人为 {handler_name}（原状态:{original_status}）",
            x_username
        )
        db.commit()
        raise HTTPException(status_code=403, detail=f"当前处理人为 {handler_name}，您无权操作")

    allowed_statuses = [
        OrderStatusEnum.PENDING_CUTTING_RECEIPT,
        OrderStatusEnum.VERIFICATION_FAILED,
        OrderStatusEnum.PENDING_FOLLOWER_CONFIRM,
        OrderStatusEnum.PENDING_PATTERN_CONFIRM
    ]
    if order.status not in allowed_statuses:
        add_exception_reason(
            db, order.id, "状态冲突",
            f"原状态: {original_status} 不允许补录，允许状态: {[s.value for s in allowed_statuses]}",
            "裁剪领用补录", x_username
        )
        add_processing_record(
            db, order.id, "补录裁剪领用证据", x_username, user.role.value,
            original_status, original_status,
            f"失败: 状态冲突（{original_status} 不允许补录）",
            "状态校验"
        )
        add_audit_remark(
            db, order.id,
            f"{user.name} 补录裁剪领用证据失败：状态冲突（原状态:{original_status} 不允许补录）",
            x_username
        )
        db.commit()
        raise HTTPException(status_code=400, detail="当前状态不允许补录裁剪领用证据")

    missing_fields = []
    if not receipt_data.receipt_no or not str(receipt_data.receipt_no).strip():
        missing_fields.append("裁剪领用单号")
    if not receipt_data.cutting_quantity or int(receipt_data.cutting_quantity) <= 0:
        missing_fields.append("领用数量(>0)")
    if not receipt_data.received_by or not str(receipt_data.received_by).strip():
        missing_fields.append("领用人")
    if not receipt_data.warehouse_keeper or not str(receipt_data.warehouse_keeper).strip():
        missing_fields.append("仓库管理员")

    if missing_fields:
        missing_str = "、".join(missing_fields)
        add_exception_reason(
            db, order.id, "资料缺失",
            f"原状态: {original_status}, 缺失必填字段: {missing_str}",
            "裁剪领用补录", x_username
        )
        add_processing_record(
            db, order.id, "补录裁剪领用证据", x_username, user.role.value,
            original_status, original_status,
            f"失败: 缺失字段（{missing_str}）",
            "资料校验"
        )
        add_audit_remark(
            db, order.id,
            f"{user.name} 补录裁剪领用证据失败：缺失必填字段（原状态:{original_status} 缺失:{missing_str}）",
            x_username
        )
        db.commit()
        raise HTTPException(
            status_code=400,
            detail=f"请填写必填字段：{missing_str}"
        )

    is_repeat = False
    if len(order.cutting_receipts) > 0:
        latest = max(order.cutting_receipts, key=lambda r: r.created_at)
        if (latest.receipt_no == str(receipt_data.receipt_no).strip() and
            latest.cutting_quantity == int(receipt_data.cutting_quantity) and
            latest.received_by == str(receipt_data.received_by).strip() and
            latest.warehouse_keeper == str(receipt_data.warehouse_keeper).strip()):
            is_repeat = True

    if is_repeat and order.status in [OrderStatusEnum.PENDING_CUTTING_RECEIPT]:
        add_exception_reason(
            db, order.id, "重复补录",
            f"原状态: {original_status}, 相同记录已存在（单号:{receipt_data.receipt_no} 数量:{receipt_data.cutting_quantity} 领用人:{receipt_data.received_by}）",
            "裁剪领用补录", x_username
        )
        add_processing_record(
            db, order.id, "补录裁剪领用证据", x_username, user.role.value,
            original_status, original_status,
            f"失败: 重复补录（单号:{receipt_data.receipt_no}）",
            "重复校验"
        )
        add_audit_remark(
            db, order.id,
            f"{user.name} 补录裁剪领用证据失败：重复补录（原状态:{original_status} 单号:{receipt_data.receipt_no}）",
            x_username
        )
        db.commit()
        raise HTTPException(status_code=400, detail="相同内容的裁剪领用证据已存在，请勿重复补录")

    receipt_no_clean = str(receipt_data.receipt_no).strip()
    qty_clean = int(receipt_data.cutting_quantity)
    received_by_clean = str(receipt_data.received_by).strip()
    warehouse_clean = str(receipt_data.warehouse_keeper).strip()
    pattern_clean = str(receipt_data.pattern_room_remark).strip() if receipt_data.pattern_room_remark else None
    remark_clean = str(receipt_data.remark).strip() if receipt_data.remark else None

    receipt = models.CuttingReceipt(
        receipt_no=receipt_no_clean,
        cutting_quantity=qty_clean,
        cutting_unit=receipt_data.cutting_unit or "米",
        received_by=received_by_clean,
        received_by_name=received_by_clean,
        received_at=receipt_data.received_at,
        warehouse_keeper=warehouse_clean,
        pattern_room_remark=pattern_clean,
        remark=remark_clean,
        order_id=order_id,
        created_by=x_username,
        created_by_name=user.name
    )
    db.add(receipt)
    db.flush()

    if remark_clean:
        order.cutting_receipt_data = remark_clean

    order.version += 1

    add_audit_remark(
        db, order.id,
        f"{user.name} 补录裁剪领用证据（原状态:{original_status} 单号:{receipt_no_clean} 数量:{qty_clean}）",
        x_username
    )
    add_processing_record(
        db, order.id, "补录裁剪领用证据", x_username, user.role.value,
        original_status, order.status.value,
        f"单号:{receipt_no_clean} 数量:{qty_clean} 领用人:{received_by_clean} 仓管:{warehouse_clean}",
        "裁剪领用补录"
    )
    add_exception_reason(
        db, order.id, "补录资料",
        f"原状态: {original_status}, 补录裁剪领用证据: {receipt_no_clean}, 数量:{qty_clean}, 领用人:{received_by_clean}, 仓管:{warehouse_clean}",
        "裁剪领用补录", x_username
    )

    db.commit()
    db.refresh(order)

    return schemas.FabricPurchaseOrderResponse.model_validate(order)


@app.post("/api/batch/process")
def batch_process(
    request: schemas.BatchProcessRequest,
    x_role: str = Header(...),
    x_username: str = Header(...),
    db: Session = Depends(get_db)
):
    user = get_user_from_header(x_role, x_username, db)

    if user.role not in [RoleEnum.FABRIC_SUPERVISOR, RoleEnum.FACTORY_REVIEWER, 
                         RoleEnum.ORDER_FOLLOWER, RoleEnum.PATTERN_SUPERVISOR]:
        raise HTTPException(status_code=403, detail="无权批量处理")

    results = []
    success_count = 0
    failed_count = 0

    for item in request.items:
        order = db.query(models.FabricPurchaseOrder).filter(
            models.FabricPurchaseOrder.id == item.id
        ).first()

        if not order:
            results.append(schemas.BatchResultItem(id=item.id, success=False, message="采购单不存在"))
            failed_count += 1
            continue

        from_status = order.status.value

        def add_failure_record(reason_type, message, module):
            add_exception_reason(db, order.id, reason_type, message, module, x_username)
            add_processing_record(
                db, order.id, f"批量{transition['action_name'] if 'transition' in locals() else request.action}", 
                x_username, user.role.value,
                from_status, from_status, f"失败: {message}", "批量处理"
            )
            add_audit_remark(
                db, order.id,
                f"{user.name} 批量处理失败: {message}",
                x_username
            )

        def make_failure_result(message):
            return schemas.BatchResultItem(
                id=item.id, order_no=order.order_no, success=False, message=message,
                status=order.status.value, current_handler=order.current_handler,
                current_handler_name=order.current_handler_name,
                responsible_post=order.responsible_post.value if order.responsible_post else None
            )

        if order.version != item.version:
            add_failure_record("版本冲突", "版本冲突", "批量处理")
            results.append(make_failure_result("版本冲突"))
            failed_count += 1
            continue

        current_status = order.status
        transitions = STATUS_TRANSITIONS.get(current_status, {})
        transition = transitions.get(request.action)

        if not transition:
            add_failure_record("状态不支持", f"当前状态不支持操作", "批量处理")
            results.append(make_failure_result("当前状态不支持操作"))
            failed_count += 1
            continue

        if user.role not in transition["allowed_roles"]:
            add_failure_record("无权操作", "无权执行此操作", "批量处理")
            results.append(make_failure_result("无权执行此操作"))
            failed_count += 1
            continue

        missing = validate_required_evidence(order)
        if request.action in ["verify_pass", "final_review_pass"] and missing:
            msg = f"资料不完整: {', '.join(missing)}"
            add_failure_record("批量处理资料缺失", "、".join(missing), "批量处理")
            results.append(make_failure_result(msg))
            failed_count += 1
            continue

        if request.action == "submit_cutting_receipt":
            missing_cutting = validate_cutting_evidence(order, request.action)
            if missing_cutting:
                msg = f"裁剪证据不完整: {', '.join(missing_cutting)}"
                add_failure_record("裁剪证据缺失", "、".join(missing_cutting), "批量处理")
                results.append(make_failure_result(msg))
                failed_count += 1
                continue

        if request.action == "follower_confirm_pass":
            missing_cutting = validate_cutting_evidence(order, request.action)
            if missing_cutting:
                msg = f"跟单确认失败: {', '.join(missing_cutting)}"
                add_failure_record("跟单确认失败", "、".join(missing_cutting), "批量处理")
                results.append(make_failure_result(msg))
                failed_count += 1
                continue
            latest_receipt = max(order.cutting_receipts, key=lambda r: r.created_at)
            latest_receipt.confirmed_by_follower = 1
            latest_receipt.follower_confirmed_at = datetime.utcnow()
            latest_receipt.follower_confirmed_by = x_username

        if request.action == "pattern_confirm_pass":
            missing_cutting = validate_cutting_evidence(order, request.action)
            if missing_cutting:
                msg = f"版房确认失败: {', '.join(missing_cutting)}"
                add_failure_record("版房确认失败", "、".join(missing_cutting), "批量处理")
                results.append(make_failure_result(msg))
                failed_count += 1
                continue
            latest_receipt = max(order.cutting_receipts, key=lambda r: r.created_at)
            latest_receipt.confirmed_by_pattern = 1
            latest_receipt.pattern_confirmed_at = datetime.utcnow()
            latest_receipt.pattern_confirmed_by = x_username

        if request.action == "final_archive":
            missing_cutting = validate_cutting_evidence(order, request.action)
            if missing_cutting:
                msg = f"归档失败: {', '.join(missing_cutting)}"
                add_failure_record("归档失败", "、".join(missing_cutting), "批量处理")
                results.append(make_failure_result(msg))
                failed_count += 1
                continue

        check_warning_level(order)
        if order.warning_level == WarningLevelEnum.OVERDUE and request.action not in ["supplement", "submit_supplement", "submit_cutting_receipt"]:
            add_failure_record("超期未处理", "已超期，不允许批量推进", "批量处理")
            results.append(make_failure_result("已超期，不允许批量推进"))
            failed_count += 1
            continue

        to_status = transition["target"].value
        target_enum = transition["target"]
        order.status = target_enum
        order.version += 1
        order.last_handler = x_username
        order.last_handler_name = user.name
        order.last_opinion = request.opinion

        if target_enum == OrderStatusEnum.ARCHIVED:
            order.archive_status = ArchiveStatusEnum.ARCHIVED
        elif target_enum == OrderStatusEnum.PENDING_FINAL_ARCHIVE:
            order.archive_status = ArchiveStatusEnum.PENDING_ARCHIVE

        update_responsible_post(order, target_enum, db)

        add_processing_record(
            db, order.id, f"批量{transition['action_name']}", x_username, user.role.value,
            from_status, to_status, request.opinion, "批量处理"
        )
        add_audit_remark(
            db, order.id,
            f"{user.name} 批量执行了 {transition['action_name']} 操作",
            x_username
        )

        check_warning_level(order)
        results.append(schemas.BatchResultItem(
            id=item.id, order_no=order.order_no, success=True, message="处理成功",
            status=order.status.value, current_handler=order.current_handler,
            current_handler_name=order.current_handler_name,
            responsible_post=order.responsible_post.value if order.responsible_post else None
        ))
        success_count += 1

    db.commit()

    return schemas.BatchProcessResponse(
        total=len(request.items),
        success_count=success_count,
        failed_count=failed_count,
        results=results
    )


@app.get("/api/statistics")
def get_statistics(
    x_role: str = Header(...),
    x_username: str = Header(...),
    db: Session = Depends(get_db)
):
    user = get_user_from_header(x_role, x_username, db)

    query = db.query(models.FabricPurchaseOrder)

    if user.role == RoleEnum.FABRIC_REGISTRAR:
        query = query.filter(models.FabricPurchaseOrder.created_by == x_username)

    orders = query.all()
    for o in orders:
        check_warning_level(o)
    db.commit()

    stats = {
        "total": len(orders),
        "pending_verification": sum(1 for o in orders if o.status == OrderStatusEnum.PENDING_VERIFICATION),
        "verification_failed": sum(1 for o in orders if o.status == OrderStatusEnum.VERIFICATION_FAILED),
        "verification_completed": sum(1 for o in orders if o.status == OrderStatusEnum.VERIFICATION_COMPLETED),
        "supplement_required": sum(1 for o in orders if o.status == OrderStatusEnum.SUPPLEMENT_REQUIRED),
        "pending_cutting_receipt": sum(1 for o in orders if o.status == OrderStatusEnum.PENDING_CUTTING_RECEIPT),
        "pending_follower_confirm": sum(1 for o in orders if o.status == OrderStatusEnum.PENDING_FOLLOWER_CONFIRM),
        "pending_pattern_confirm": sum(1 for o in orders if o.status == OrderStatusEnum.PENDING_PATTERN_CONFIRM),
        "pending_final_archive": sum(1 for o in orders if o.status == OrderStatusEnum.PENDING_FINAL_ARCHIVE),
        "archived": sum(1 for o in orders if o.status == OrderStatusEnum.ARCHIVED),
        "normal": sum(1 for o in orders if o.warning_level == WarningLevelEnum.NORMAL),
        "approaching": sum(1 for o in orders if o.warning_level == WarningLevelEnum.APPROACHING),
        "overdue": sum(1 for o in orders if o.warning_level == WarningLevelEnum.OVERDUE),
    }

    return stats


@app.post("/api/seed")
def seed_data(db: Session = Depends(get_db)):
    existing = db.query(models.User).first()
    if existing:
        return {"message": "已存在种子数据"}

    users = [
        models.User(username="registrar1", name="张登记", role=RoleEnum.FABRIC_REGISTRAR),
        models.User(username="supervisor1", name="李主管", role=RoleEnum.FABRIC_SUPERVISOR),
        models.User(username="follower1", name="赵跟单", role=RoleEnum.ORDER_FOLLOWER),
        models.User(username="pattern1", name="孙版房", role=RoleEnum.PATTERN_SUPERVISOR),
        models.User(username="reviewer1", name="王厂长", role=RoleEnum.FACTORY_REVIEWER),
    ]
    db.add_all(users)
    db.flush()

    now = datetime.utcnow()
    orders_data = [
        {
            "order_no": "FP202606001",
            "fabric_name": "纯棉平纹布",
            "fabric_type": "梭织",
            "quantity": 500,
            "unit": "米",
            "supplier": "绍兴纺织厂",
            "expected_date": now + timedelta(days=5),
            "deadline": now + timedelta(days=7),
            "fabric_purchase_data": "采购合同: HT202606001\n单价: 25元/米\n金额: 12500元",
            "arrival_inspection_data": "检验报告: QC202606001\n克重: 180g\n幅宽: 150cm\n合格率: 98%",
            "registration_data": "登记人: 张登记\n登记日期: 2026-06-10\n用途: 夏季T恤",
            "status": OrderStatusEnum.PENDING_VERIFICATION,
            "created_by": "registrar1"
        },
        {
            "order_no": "FP202606002",
            "fabric_name": "涤纶雪纺",
            "fabric_type": "梭织",
            "quantity": 800,
            "unit": "米",
            "supplier": "杭州丝绸厂",
            "expected_date": now + timedelta(days=3),
            "deadline": now + timedelta(days=1),
            "fabric_purchase_data": "采购合同: HT202606002\n单价: 32元/米\n金额: 25600元",
            "arrival_inspection_data": None,
            "registration_data": "登记人: 张登记\n登记日期: 2026-06-12\n用途: 连衣裙",
            "status": OrderStatusEnum.PENDING_VERIFICATION,
            "created_by": "registrar1"
        },
        {
            "order_no": "FP202606003",
            "fabric_name": "针织棉毛布",
            "fabric_type": "针织",
            "quantity": 300,
            "unit": "米",
            "supplier": "东莞针织厂",
            "expected_date": now - timedelta(days=1),
            "deadline": now - timedelta(days=2),
            "fabric_purchase_data": "采购合同: HT202606003\n单价: 45元/米\n金额: 13500元",
            "arrival_inspection_data": "检验报告: QC202606003\n克重: 220g\n幅宽: 180cm\n合格率: 95%",
            "registration_data": "登记人: 张登记\n登记日期: 2026-06-08\n用途: 卫衣",
            "status": OrderStatusEnum.VERIFICATION_FAILED,
            "created_by": "registrar1",
            "last_handler": "supervisor1",
            "last_handler_name": "李主管",
            "last_opinion": "面料色差超标，需要供应商确认"
        },
        {
            "order_no": "FP202606004",
            "fabric_name": "亚麻混纺",
            "fabric_type": "梭织",
            "quantity": 600,
            "unit": "米",
            "supplier": "江苏亚麻厂",
            "expected_date": now + timedelta(days=10),
            "deadline": now + timedelta(days=14),
            "fabric_purchase_data": "采购合同: HT202606004\n单价: 58元/米\n金额: 34800元",
            "arrival_inspection_data": "检验报告: QC202606004\n亚麻含量: 55%\n幅宽: 145cm\n合格率: 97%",
            "registration_data": "登记人: 张登记\n登记日期: 2026-06-05\n用途: 西装裤",
            "cutting_receipt_data": "裁剪领用单号: CL202606004\n领用数量: 550米\n领用人: 裁剪车间王师傅\n仓库管理员: 刘仓管",
            "status": OrderStatusEnum.PENDING_FOLLOWER_CONFIRM,
            "created_by": "registrar1",
            "last_handler": "registrar1",
            "last_handler_name": "张登记",
            "last_opinion": "已提交裁剪领用证据，请跟单员确认"
        },
        {
            "order_no": "FP202606005",
            "fabric_name": "真丝缎面",
            "fabric_type": "梭织",
            "quantity": 200,
            "unit": "米",
            "supplier": "苏州丝绸厂",
            "expected_date": now + timedelta(days=2),
            "deadline": now + timedelta(days=3),
            "fabric_purchase_data": None,
            "arrival_inspection_data": None,
            "registration_data": "登记人: 张登记\n登记日期: 2026-06-14\n用途: 高端礼服",
            "status": OrderStatusEnum.SUPPLEMENT_REQUIRED,
            "created_by": "registrar1",
            "last_handler": "supervisor1",
            "last_handler_name": "李主管",
            "last_opinion": "缺少采购合同和检验报告，请补正"
        },
        {
            "order_no": "FP202606006",
            "fabric_name": "毛呢面料",
            "fabric_type": "梭织",
            "quantity": 400,
            "unit": "米",
            "supplier": "内蒙古毛纺厂",
            "expected_date": now - timedelta(days=5),
            "deadline": now - timedelta(days=1),
            "fabric_purchase_data": "采购合同: HT202606006\n单价: 120元/米\n金额: 48000元",
            "arrival_inspection_data": "检验报告: QC202606006\n克重: 380g\n幅宽: 150cm\n合格率: 96%",
            "registration_data": "登记人: 张登记\n登记日期: 2026-06-01\n用途: 冬季大衣",
            "cutting_receipt_data": "裁剪领用单号: CL202606006\n领用数量: 380米\n领用人: 裁剪车间李师傅\n仓库管理员: 刘仓管\n版房备注: 已完成排料",
            "status": OrderStatusEnum.PENDING_PATTERN_CONFIRM,
            "created_by": "registrar1",
            "last_handler": "follower1",
            "last_handler_name": "赵跟单",
            "last_opinion": "跟单确认数量正确，请版房主管确认"
        },
        {
            "order_no": "FP202606007",
            "fabric_name": "牛仔布",
            "fabric_type": "梭织",
            "quantity": 1000,
            "unit": "米",
            "supplier": "广州牛仔布厂",
            "expected_date": now - timedelta(days=10),
            "deadline": now - timedelta(days=5),
            "fabric_purchase_data": "采购合同: HT202606007\n单价: 38元/米\n金额: 38000元",
            "arrival_inspection_data": "检验报告: QC202606007\n盎司: 10oz\n幅宽: 160cm\n合格率: 99%",
            "registration_data": "登记人: 张登记\n登记日期: 2026-05-28\n用途: 牛仔裤",
            "cutting_receipt_data": "裁剪领用单号: CL202606007\n领用数量: 950米\n领用人: 裁剪车间张师傅\n仓库管理员: 刘仓管\n版房备注: 排料完成，损耗率5%",
            "status": OrderStatusEnum.PENDING_FINAL_ARCHIVE,
            "archive_status": ArchiveStatusEnum.PENDING_ARCHIVE,
            "created_by": "registrar1",
            "last_handler": "pattern1",
            "last_handler_name": "孙版房",
            "last_opinion": "版房确认裁剪领用无误，提交厂长复核归档"
        },
    ]

    for idx, data in enumerate(orders_data):
        order = models.FabricPurchaseOrder(
            order_no=data["order_no"],
            fabric_name=data["fabric_name"],
            fabric_type=data["fabric_type"],
            quantity=data["quantity"],
            unit=data["unit"],
            supplier=data["supplier"],
            expected_date=data["expected_date"],
            deadline=data["deadline"],
            fabric_purchase_data=data.get("fabric_purchase_data"),
            arrival_inspection_data=data.get("arrival_inspection_data"),
            registration_data=data.get("registration_data"),
            cutting_receipt_data=data.get("cutting_receipt_data"),
            status=data["status"],
            archive_status=data.get("archive_status", ArchiveStatusEnum.NOT_ARCHIVED),
            version=1,
            last_handler=data.get("last_handler"),
            last_handler_name=data.get("last_handler_name"),
            last_opinion=data.get("last_opinion"),
            created_by=data["created_by"]
        )
        db.add(order)
        db.flush()

        update_responsible_post(order, data["status"], db)

        add_processing_record(
            db, order.id, "创建", data["created_by"], RoleEnum.FABRIC_REGISTRAR.value,
            None, OrderStatusEnum.PENDING_VERIFICATION.value,
            "创建面料采购单"
        )

        if data["status"] == OrderStatusEnum.VERIFICATION_FAILED:
            add_processing_record(
                db, order.id, "核验失败", "supervisor1", RoleEnum.FABRIC_SUPERVISOR.value,
                OrderStatusEnum.PENDING_VERIFICATION.value, OrderStatusEnum.VERIFICATION_FAILED.value,
                data["last_opinion"]
            )
            add_exception_reason(
                db, order.id, "核验失败", data["last_opinion"], "核验", "supervisor1"
            )

        if data["status"] == OrderStatusEnum.SUPPLEMENT_REQUIRED:
            add_processing_record(
                db, order.id, "退回补正", "supervisor1", RoleEnum.FABRIC_SUPERVISOR.value,
                OrderStatusEnum.PENDING_VERIFICATION.value, OrderStatusEnum.SUPPLEMENT_REQUIRED.value,
                data["last_opinion"]
            )
            add_exception_reason(
                db, order.id, "退回补正", data["last_opinion"], "补正", "supervisor1"
            )

        if data["status"] == OrderStatusEnum.PENDING_FOLLOWER_CONFIRM:
            add_processing_record(
                db, order.id, "核验通过", "supervisor1", RoleEnum.FABRIC_SUPERVISOR.value,
                OrderStatusEnum.PENDING_VERIFICATION.value, OrderStatusEnum.PENDING_CUTTING_RECEIPT.value,
                "核验通过，进入裁剪领用流程"
            )
            add_processing_record(
                db, order.id, "提交裁剪领用证据", "registrar1", RoleEnum.FABRIC_REGISTRAR.value,
                OrderStatusEnum.PENDING_CUTTING_RECEIPT.value, OrderStatusEnum.PENDING_FOLLOWER_CONFIRM.value,
                data["last_opinion"]
            )

        if data["status"] == OrderStatusEnum.PENDING_PATTERN_CONFIRM:
            add_processing_record(
                db, order.id, "核验通过", "supervisor1", RoleEnum.FABRIC_SUPERVISOR.value,
                OrderStatusEnum.PENDING_VERIFICATION.value, OrderStatusEnum.PENDING_CUTTING_RECEIPT.value,
                "核验通过"
            )
            add_processing_record(
                db, order.id, "提交裁剪领用证据", "registrar1", RoleEnum.FABRIC_REGISTRAR.value,
                OrderStatusEnum.PENDING_CUTTING_RECEIPT.value, OrderStatusEnum.PENDING_FOLLOWER_CONFIRM.value,
                "已提交裁剪领用证据"
            )
            add_processing_record(
                db, order.id, "跟单员确认", "follower1", RoleEnum.ORDER_FOLLOWER.value,
                OrderStatusEnum.PENDING_FOLLOWER_CONFIRM.value, OrderStatusEnum.PENDING_PATTERN_CONFIRM.value,
                data["last_opinion"]
            )

        if data["status"] == OrderStatusEnum.PENDING_FINAL_ARCHIVE:
            add_processing_record(
                db, order.id, "核验通过", "supervisor1", RoleEnum.FABRIC_SUPERVISOR.value,
                OrderStatusEnum.PENDING_VERIFICATION.value, OrderStatusEnum.PENDING_CUTTING_RECEIPT.value,
                "核验通过"
            )
            add_processing_record(
                db, order.id, "提交裁剪领用证据", "registrar1", RoleEnum.FABRIC_REGISTRAR.value,
                OrderStatusEnum.PENDING_CUTTING_RECEIPT.value, OrderStatusEnum.PENDING_FOLLOWER_CONFIRM.value,
                "已提交裁剪领用证据"
            )
            add_processing_record(
                db, order.id, "跟单员确认", "follower1", RoleEnum.ORDER_FOLLOWER.value,
                OrderStatusEnum.PENDING_FOLLOWER_CONFIRM.value, OrderStatusEnum.PENDING_PATTERN_CONFIRM.value,
                "跟单确认无误"
            )
            add_processing_record(
                db, order.id, "版房主管确认", "pattern1", RoleEnum.PATTERN_SUPERVISOR.value,
                OrderStatusEnum.PENDING_PATTERN_CONFIRM.value, OrderStatusEnum.PENDING_FINAL_ARCHIVE.value,
                data["last_opinion"]
            )

        check_warning_level(order)

    receipt1 = models.CuttingReceipt(
        order_id=4,
        receipt_no="CL202606004",
        cutting_quantity=550,
        cutting_unit="米",
        received_by="王师傅",
        received_by_name="王师傅",
        received_at=now - timedelta(days=1),
        warehouse_keeper="刘仓管",
        pattern_room_remark="待排料",
        remark="裁剪领用单号: CL202606004\n领用数量: 550米",
        created_by="registrar1",
        created_by_name="张登记",
        confirmed_by_follower=0,
        confirmed_by_pattern=0
    )
    receipt2 = models.CuttingReceipt(
        order_id=6,
        receipt_no="CL202606006",
        cutting_quantity=380,
        cutting_unit="米",
        received_by="李师傅",
        received_by_name="李师傅",
        received_at=now - timedelta(days=3),
        warehouse_keeper="刘仓管",
        pattern_room_remark="已完成排料",
        remark="裁剪领用单号: CL202606006\n领用数量: 380米",
        created_by="registrar1",
        created_by_name="张登记",
        confirmed_by_follower=1,
        follower_confirmed_at=now - timedelta(days=2),
        follower_confirmed_by="follower1",
        confirmed_by_pattern=0
    )
    receipt3 = models.CuttingReceipt(
        order_id=7,
        receipt_no="CL202606007",
        cutting_quantity=950,
        cutting_unit="米",
        received_by="张师傅",
        received_by_name="张师傅",
        received_at=now - timedelta(days=8),
        warehouse_keeper="刘仓管",
        pattern_room_remark="排料完成，损耗率5%",
        remark="裁剪领用单号: CL202606007\n领用数量: 950米",
        created_by="registrar1",
        created_by_name="张登记",
        confirmed_by_follower=1,
        follower_confirmed_at=now - timedelta(days=7),
        follower_confirmed_by="follower1",
        confirmed_by_pattern=1,
        pattern_confirmed_at=now - timedelta(days=6),
        pattern_confirmed_by="pattern1"
    )
    db.add_all([receipt1, receipt2, receipt3])

    attachment1 = models.Attachment(
        order_id=1,
        file_name="采购合同HT202606001.pdf",
        file_type="pdf",
        file_size=102400,
        category="fabric_purchase",
        uploaded_by="registrar1"
    )
    attachment2 = models.Attachment(
        order_id=1,
        file_name="检验报告QC202606001.pdf",
        file_type="pdf",
        file_size=204800,
        category="arrival_inspection",
        uploaded_by="registrar1"
    )
    db.add_all([attachment1, attachment2])

    db.commit()

    return {"message": "种子数据初始化成功", "users": 5, "orders": 7, "cutting_receipts": 3}
