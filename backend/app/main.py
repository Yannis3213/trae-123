from fastapi import FastAPI, Depends, HTTPException, Header, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_, desc
from datetime import datetime, timedelta
from typing import Optional, List

from .database import get_db, engine, Base
from . import models, schemas
from .models import RoleEnum, OrderStatusEnum, WarningLevelEnum

Base.metadata.create_all(bind=engine)

app = FastAPI(title="服装加工厂-月底集中处理面料采购单系统", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3006"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_current_user(x_role: str = Header(...), x_username: str = Header(...), db: Session = Depends(get_db)):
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
    if order.status == OrderStatusEnum.VERIFICATION_COMPLETED:
        order.warning_level = WarningLevelEnum.NORMAL
        return
    delta = order.deadline - now
    if delta.days < 0:
        order.warning_level = WarningLevelEnum.OVERDUE
    elif delta.days <= 2:
        order.warning_level = WarningLevelEnum.APPROACHING
    else:
        order.warning_level = WarningLevelEnum.NORMAL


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


ROLE_PERMISSIONS = {
    RoleEnum.FABRIC_REGISTRAR: ["create", "view", "supplement", "list_own"],
    RoleEnum.FABRIC_SUPERVISOR: ["view", "verify", "reject", "batch_process", "list_all"],
    RoleEnum.FACTORY_REVIEWER: ["view", "final_review", "archive", "batch_process", "list_all"],
}

STATUS_TRANSITIONS = {
    OrderStatusEnum.PENDING_VERIFICATION: {
        "verify_pass": {
            "target": OrderStatusEnum.VERIFICATION_COMPLETED,
            "allowed_roles": [RoleEnum.FABRIC_SUPERVISOR, RoleEnum.FACTORY_REVIEWER],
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
    OrderStatusEnum.VERIFICATION_COMPLETED: {
        "archive": {
            "target": OrderStatusEnum.VERIFICATION_COMPLETED,
            "allowed_roles": [RoleEnum.FACTORY_REVIEWER],
            "action_name": "归档"
        }
    }
}


@app.get("/api/users")
def list_users(db: Session = Depends(get_db)):
    users = db.query(models.User).all()
    return [schemas.UserResponse.model_validate(u) for u in users]


@app.get("/api/users/current")
def get_current_user_info(x_role: str = Header(...), x_username: str = Header(...), db: Session = Depends(get_db)):
    user = db.query(models.User).filter(
        models.User.username == x_username,
        models.User.role == x_role
    ).first()
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在")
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
    user = db.query(models.User).filter(
        models.User.username == x_username,
        models.User.role == x_role
    ).first()
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在")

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
    user = db.query(models.User).filter(
        models.User.username == x_username,
        models.User.role == x_role
    ).first()
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在")

    order = db.query(models.FabricPurchaseOrder).filter(
        models.FabricPurchaseOrder.id == order_id
    ).first()
    if not order:
        raise HTTPException(status_code=404, detail="采购单不存在")

    if user.role == RoleEnum.FABRIC_REGISTRAR and order.created_by != x_username:
        raise HTTPException(status_code=403, detail="无权查看此采购单")

    check_warning_level(order)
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
    user = db.query(models.User).filter(
        models.User.username == x_username,
        models.User.role == x_role
    ).first()
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在")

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
        current_handler=None,
        created_by=x_username
    )

    check_warning_level(order)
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
    user = db.query(models.User).filter(
        models.User.username == x_username,
        models.User.role == x_role
    ).first()
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在")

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

    check_warning_level(order)
    if order.warning_level == WarningLevelEnum.OVERDUE:
        if request.action not in ["supplement", "submit_supplement"]:
            raise HTTPException(status_code=400, detail="采购单已超期，仅允许补正操作")

    from_status = order.status.value
    to_status = transition["target"].value
    order.status = transition["target"]
    order.version += 1
    order.last_handler = x_username
    order.last_opinion = request.opinion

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
            if exc.resolved == 0:
                exc.resolved = 1
                exc.resolved_at = datetime.utcnow()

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
    user = db.query(models.User).filter(
        models.User.username == x_username,
        models.User.role == x_role
    ).first()
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在")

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


@app.post("/api/batch/process")
def batch_process(
    request: schemas.BatchProcessRequest,
    x_role: str = Header(...),
    x_username: str = Header(...),
    db: Session = Depends(get_db)
):
    user = db.query(models.User).filter(
        models.User.username == x_username,
        models.User.role == x_role
    ).first()
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在")

    if user.role not in [RoleEnum.FABRIC_SUPERVISOR, RoleEnum.FACTORY_REVIEWER]:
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

        if order.version != item.version:
            results.append(schemas.BatchResultItem(id=item.id, success=False, message="版本冲突"))
            failed_count += 1
            continue

        current_status = order.status
        transitions = STATUS_TRANSITIONS.get(current_status, {})
        transition = transitions.get(request.action)

        if not transition:
            results.append(schemas.BatchResultItem(id=item.id, success=False, message=f"当前状态不支持操作"))
            failed_count += 1
            continue

        if user.role not in transition["allowed_roles"]:
            results.append(schemas.BatchResultItem(id=item.id, success=False, message="无权执行此操作"))
            failed_count += 1
            continue

        missing = validate_required_evidence(order)
        if request.action in ["verify_pass", "final_review_pass"] and missing:
            results.append(schemas.BatchResultItem(id=item.id, success=False, message=f"资料不完整: {', '.join(missing)}"))
            add_exception_reason(db, order.id, "批量处理资料缺失", "、".join(missing), "批量处理", x_username)
            failed_count += 1
            continue

        check_warning_level(order)
        if order.warning_level == WarningLevelEnum.OVERDUE and request.action not in ["supplement"]:
            results.append(schemas.BatchResultItem(id=item.id, success=False, message="已超期，不允许批量推进"))
            failed_count += 1
            continue

        from_status = order.status.value
        to_status = transition["target"].value
        order.status = transition["target"]
        order.version += 1
        order.last_handler = x_username
        order.last_opinion = request.opinion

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
        results.append(schemas.BatchResultItem(id=item.id, success=True, message="处理成功"))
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
    user = db.query(models.User).filter(
        models.User.username == x_username,
        models.User.role == x_role
    ).first()
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在")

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
            "status": OrderStatusEnum.VERIFICATION_COMPLETED,
            "created_by": "registrar1",
            "last_handler": "supervisor1",
            "last_opinion": "核验通过，质量合格"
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
            "last_opinion": "缺少采购合同和检验报告，请补正"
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
            status=data["status"],
            version=1,
            last_handler=data.get("last_handler"),
            last_opinion=data.get("last_opinion"),
            created_by=data["created_by"]
        )
        db.add(order)
        db.flush()

        add_processing_record(
            db, order.id, "创建", data["created_by"], RoleEnum.FABRIC_REGISTRAR.value,
            None, data["status"].value, "创建面料采购单"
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

        if data["status"] == OrderStatusEnum.VERIFICATION_COMPLETED:
            add_processing_record(
                db, order.id, "核验通过", "supervisor1", RoleEnum.FABRIC_SUPERVISOR.value,
                OrderStatusEnum.PENDING_VERIFICATION.value, OrderStatusEnum.VERIFICATION_COMPLETED.value,
                data["last_opinion"]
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

        check_warning_level(order)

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

    return {"message": "种子数据初始化成功", "users": 3, "orders": 5}
