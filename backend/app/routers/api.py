from litestar import Router, get, post, put, delete, Request
from litestar.params import Parameter
from litestar.di import Provide
from litestar.exceptions import HTTPException, NotFoundException
from sqlalchemy.orm import Session
from typing import Optional, List

from ..database import get_db
from ..models import User, RoleEnum, Equipment, EquipmentBorrowOrder, OrderStatus, WarningLevel
from ..schemas import (
    LoginReq, TokenResp, UserInfo, EquipmentBrief, EquipmentDetail,
    OrderListItem, OrderDetail, OrderCreate, OrderProcessReq,
    BatchProcessReq, BatchProcessResult, WarningQueueItem, DashboardStats,
    ProcessingRecordResp, AuditNoteResp
)
from ..auth import AuthUser, verify_password, create_token
from ..services import (
    build_order_query, create_order, process_order, ProcessError,
    batch_process, get_warning_queue, push_overdue, get_stats,
    refresh_warning_levels, compute_order_permissions
)


@post("/login")
async def login(data: LoginReq, db: Session = Provide(get_db)) -> TokenResp:
    user = db.query(User).filter(User.username == data.username).first()
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="用户名或密码错误")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="账号已停用")
    token = create_token(user)
    return TokenResp(access_token=token, user=UserInfo.model_validate(user))


@get("/me")
async def get_me(request: Request) -> UserInfo:
    user = request.user
    return UserInfo.model_validate(user)


def auth_from_request(request: Request) -> AuthUser:
    u = request.user
    return AuthUser(u)


@get("/equipments")
async def list_equipments(
    request: Request,
    db: Session = Provide(get_db),
    keyword: Optional[str] = Parameter(default=None),
    category: Optional[str] = Parameter(default=None),
    only_available: bool = Parameter(default=False),
) -> List[EquipmentBrief]:
    q = db.query(Equipment)
    if keyword:
        kw = f"%{keyword}%"
        from sqlalchemy import or_
        q = q.filter(or_(Equipment.name.like(kw), Equipment.code.like(kw), Equipment.model.like(kw)))
    if category:
        q = q.filter(Equipment.category == category)
    if only_available:
        q = q.filter(Equipment.available_quantity > 0)
    return [EquipmentBrief.model_validate(e) for e in q.order_by(Equipment.code.asc()).all()]


@get("/equipments/{equipment_id:int}")
async def get_equipment(equipment_id: int, request: Request, db: Session = Provide(get_db)) -> EquipmentDetail:
    e = db.query(Equipment).filter(Equipment.id == equipment_id).first()
    if not e:
        raise NotFoundException("设备不存在")
    return EquipmentDetail.model_validate(e)


@get("/orders")
async def list_orders(
    request: Request,
    db: Session = Provide(get_db),
    status: Optional[str] = Parameter(default=None),
    keyword: Optional[str] = Parameter(default=None),
    warning: Optional[str] = Parameter(default=None),
    view_scope: str = Parameter(default="all", query="scope"),
    page: int = Parameter(default=1),
    page_size: int = Parameter(default=50),
) -> dict:
    user = auth_from_request(request)
    q = build_order_query(db, user, status, keyword, warning, view_scope)
    total = q.count()
    items = q.offset((page - 1) * page_size).limit(page_size).all()
    refresh_warning_levels(db)

    enriched_items: List[OrderListItem] = []
    for o in items:
        item = OrderListItem.model_validate(o)
        can_handle, available_actions = compute_order_permissions(o, user)
        item.can_handle = can_handle
        item.available_actions = available_actions
        enriched_items.append(item)

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": enriched_items,
    }


@get("/orders/{order_id:int}")
async def get_order_detail(order_id: int, request: Request, db: Session = Provide(get_db)) -> OrderDetail:
    user = auth_from_request(request)
    o = db.query(EquipmentBorrowOrder).filter(EquipmentBorrowOrder.id == order_id).first()
    if not o:
        raise NotFoundException("借用单不存在")

    role = user.role
    if role == RoleEnum.RECRUITER and o.created_by_id != user.id:
        raise HTTPException(status_code=403, detail="无权查看此单据")

    refresh_warning_levels(db)
    db.refresh(o)
    detail = OrderDetail.model_validate(o)
    can_handle, available_actions = compute_order_permissions(o, user)
    detail.can_handle = can_handle
    detail.available_actions = available_actions
    return detail


@post("/orders")
async def api_create_order(data: OrderCreate, request: Request, db: Session = Provide(get_db)) -> OrderDetail:
    user = auth_from_request(request)
    try:
        o = create_order(db, data, user)
        return OrderDetail.model_validate(o)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))


@post("/orders/{order_id:int}/process")
async def api_process_order(order_id: int, data: OrderProcessReq, request: Request,
                            db: Session = Provide(get_db)) -> OrderDetail:
    user = auth_from_request(request)
    try:
        o = process_order(db, order_id, data, user)
        return OrderDetail.model_validate(o)
    except ProcessError as e:
        raise HTTPException(status_code=400, detail=e.message, extra={"code": e.code})


@post("/orders/batch-process")
async def api_batch_process(data: BatchProcessReq, request: Request,
                            db: Session = Provide(get_db)) -> List[BatchProcessResult]:
    user = auth_from_request(request)
    return batch_process(db, data, user)


@get("/warning-queue")
async def api_warning_queue(
    request: Request,
    db: Session = Provide(get_db),
    level: Optional[str] = Parameter(default=None),
) -> List[WarningQueueItem]:
    user = auth_from_request(request)
    refresh_warning_levels(db)
    return get_warning_queue(db, user, level)


@post("/warning-queue/push-overdue")
async def api_push_overdue(
    data: dict, request: Request, db: Session = Provide(get_db)
) -> List[BatchProcessResult]:
    user = auth_from_request(request)
    order_ids = data.get("order_ids", [])
    return push_overdue(db, user, order_ids)


@get("/stats")
async def api_stats(request: Request, db: Session = Provide(get_db)) -> DashboardStats:
    user = auth_from_request(request)
    refresh_warning_levels(db)
    return get_stats(db, user)


@get("/orders/{order_id:int}/records")
async def api_order_records(order_id: int, request: Request,
                            db: Session = Provide(get_db)) -> List[ProcessingRecordResp]:
    o = db.query(EquipmentBorrowOrder).filter(EquipmentBorrowOrder.id == order_id).first()
    if not o:
        raise NotFoundException("借用单不存在")
    recs = sorted(o.processing_records, key=lambda r: r.processed_at)
    return [ProcessingRecordResp.model_validate(r) for r in recs]


@get("/orders/{order_id:int}/audit")
async def api_order_audit(order_id: int, request: Request,
                          db: Session = Provide(get_db)) -> List[AuditNoteResp]:
    o = db.query(EquipmentBorrowOrder).filter(EquipmentBorrowOrder.id == order_id).first()
    if not o:
        raise NotFoundException("借用单不存在")
    notes = sorted(o.audit_notes, key=lambda a: a.created_at)
    return [AuditNoteResp.model_validate(a) for a in notes]


api_router = Router(
    path="/api",
    route_handlers=[
        Router(path="/auth", route_handlers=[login, get_me]),
        list_equipments, get_equipment,
        list_orders, get_order_detail, api_create_order,
        api_process_order, api_batch_process,
        api_warning_queue, api_push_overdue,
        api_stats, api_order_records, api_order_audit,
    ],
)
