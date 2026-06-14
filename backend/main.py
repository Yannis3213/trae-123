import os
import shutil
from datetime import datetime, timedelta
from typing import List, Optional, Tuple
from fastapi import FastAPI, Depends, HTTPException, status, UploadFile, File, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import func, case, and_

from database import engine, get_db, Base
from models import (
    User, PurchaseOrder, OrderBook, Attachment, HandlingRecord,
    AuditNote, ExceptionRecord, UserRole, PurchaseOrderStatus, Priority
)
from schemas import (
    User as UserSchema, UserLogin, Token, PurchaseOrderCreate, PurchaseOrderUpdate,
    PurchaseOrder as PurchaseOrderSchema, PurchaseOrderListItem, PurchaseOrderAction,
    BatchPurchaseOrderAction, BatchResponse, BatchActionResult, StatisticsResponse,
    AuditNoteCreate, ExceptionRecordCreate
)
from auth import (
    get_current_user, verify_password, create_access_token, get_password_hash,
    require_roles, ACCESS_TOKEN_EXPIRE_MINUTES
)
from workflow import (
    validate_transition, get_available_actions, get_status_name, get_action_name,
    get_next_handler_role, STATUS_NAMES, TERMINAL_STATUSES, ROLE_NAMES_CN
)

Base.metadata.create_all(bind=engine)

UPLOAD_DIR = "attachments"
os.makedirs(UPLOAD_DIR, exist_ok=True)

app = FastAPI(title="图书馆图书采购单系统", version="1.0.0")

FRONTEND_PORT = 3105
BACKEND_PORT = 8105

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        f"http://localhost:{FRONTEND_PORT}",
        f"http://127.0.0.1:{FRONTEND_PORT}",
        f"http://0.0.0.0:{FRONTEND_PORT}",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_overdue_status(deadline: Optional[datetime]) -> Optional[str]:
    if not deadline:
        return None
    now = datetime.utcnow()
    if deadline < now:
        return "overdue"
    if deadline - now <= timedelta(days=3):
        return "approaching"
    return "normal"


def generate_order_no(db: Session) -> str:
    today = datetime.now().strftime("%Y%m%d")
    prefix = f"PO-{today}-"
    max_no = db.query(func.max(PurchaseOrder.order_no)).filter(
        PurchaseOrder.order_no.like(f"{prefix}%")
    ).scalar()
    if not max_no:
        return f"{prefix}001"
    seq = int(max_no.split("-")[-1]) + 1
    return f"{prefix}{seq:03d}"


def map_order_to_list_item(order: PurchaseOrder, current_user: User = None) -> PurchaseOrderListItem:
    available = []
    not_actionable = None

    if current_user:
        available = get_available_actions(order, current_user)
        if not available:
            if order.status in TERMINAL_STATUSES:
                not_actionable = f"订单已「{get_status_name(order.status)}」，流程结束"
            elif order.current_handler_id and order.current_handler_id != current_user.id:
                handler_name = order.current_handler.full_name if order.current_handler else "他人"
                not_actionable = f"当前处理人为「{handler_name}」，需由其处理"
            else:
                from workflow import ROLE_NAMES_CN
                not_actionable = f"当前角色「{ROLE_NAMES_CN.get(current_user.role, current_user.role.value)}」无权操作此状态的单据"

    return PurchaseOrderListItem(
        id=order.id,
        order_no=order.order_no,
        title=order.title,
        status=order.status,
        priority=order.priority,
        current_handler_id=order.current_handler_id,
        current_handler_name=order.current_handler.full_name if order.current_handler else None,
        responsible_person_id=order.responsible_person_id,
        responsible_person_name=order.responsible_person.full_name if order.responsible_person else None,
        deadline=order.deadline,
        exception_tag=order.exception_tag,
        has_attachment=order.has_attachment,
        has_evidence=order.has_evidence,
        book_count=order.book_count,
        total_amount=order.total_amount,
        version=order.version,
        created_at=order.created_at,
        updated_at=order.updated_at,
        overdue_status=get_overdue_status(order.deadline),
        available_actions=available,
        not_actionable_reason=not_actionable
    )


@app.post("/api/auth/login", response_model=Token)
async def login(
    request: Request,
    db: Session = Depends(get_db)
):
    content_type = request.headers.get("content-type", "")
    
    if "application/json" in content_type:
        body = await request.json()
        username = body.get("username")
        password = body.get("password")
    else:
        form = await request.form()
        username = form.get("username")
        password = form.get("password")
    
    if not username or not password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="用户名和密码不能为空"
        )
    
    user = db.query(User).filter(User.username == username).first()
    if not user or not verify_password(password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户已被禁用"
        )
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.username, "role": user.role.value},
        expires_delta=access_token_expires
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": UserSchema.model_validate(user)
    }


@app.get("/api/auth/me", response_model=UserSchema)
def read_current_user(current_user: User = Depends(get_current_user)):
    return current_user


@app.post("/api/users", response_model=UserSchema)
def create_user(
    username: str,
    password: str,
    full_name: str,
    role: UserRole,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DIRECTOR))
):
    db_user = db.query(User).filter(User.username == username).first()
    if db_user:
        raise HTTPException(status_code=400, detail="用户名已存在")
    hashed_pw = get_password_hash(password)
    db_user = User(
        username=username,
        hashed_password=hashed_pw,
        full_name=full_name,
        role=role
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


@app.get("/api/users", response_model=List[UserSchema])
def list_users(
    role: Optional[UserRole] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(User).filter(User.is_active == True)
    if role:
        query = query.filter(User.role == role)
    return query.all()


@app.post("/api/purchase-orders", response_model=PurchaseOrderSchema)
def create_purchase_order(
    order_data: PurchaseOrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.REGISTRAR))
):
    order_no = generate_order_no(db)

    book_count = sum(b.quantity for b in order_data.books)
    total_amount = sum(b.quantity * b.unit_price for b in order_data.books)

    db_order = PurchaseOrder(
        order_no=order_no,
        title=order_data.title,
        description=order_data.description,
        priority=order_data.priority,
        deadline=order_data.deadline,
        supplier=order_data.supplier,
        book_count=book_count,
        total_amount=total_amount,
        responsible_person_id=current_user.id,
        version=1
    )

    db.add(db_order)
    db.flush()

    for book in order_data.books:
        db_book = OrderBook(
            order_id=db_order.id,
            isbn=book.isbn,
            book_title=book.book_title,
            author=book.author,
            publisher=book.publisher,
            quantity=book.quantity,
            unit_price=book.unit_price
        )
        db.add(db_book)

    db_record = HandlingRecord(
        order_id=db_order.id,
        handler_id=current_user.id,
        action="创建采购单",
        from_status=None,
        to_status=PurchaseOrderStatus.DRAFT,
        result="success",
        version_before=None,
        version_after=1
    )
    db.add(db_record)

    db.commit()
    db.refresh(db_order)
    return db_order


def is_order_visible_to_user(order: PurchaseOrder, user: User) -> Tuple[bool, Optional[str]]:
    if user.role == UserRole.REGISTRAR:
        if order.responsible_person_id == user.id:
            return True, None
        if order.status == PurchaseOrderStatus.RETURNED_FOR_CORRECTION:
            if order.responsible_person_id is not None:
                return True, None
        return False, (
            f"此采购单责任人为「{order.responsible_person.full_name if order.responsible_person else '他人'}」，"
            f"非您的责任单。流通馆员仅可查看本人作为责任人的采购单，以及退回补正状态的单据。"
        )

    elif user.role == UserRole.REVIEWER:
        if order.status == PurchaseOrderStatus.PENDING_ACCEPT:
            return True, None
        if order.current_handler_id == user.id:
            return True, None
        visible_statuses_for_reviewer = {
            PurchaseOrderStatus.ACCEPTED,
            PurchaseOrderStatus.PURCHASING,
            PurchaseOrderStatus.DELIVERED,
            PurchaseOrderStatus.INSPECTION_PASSED,
        }
        if order.status in visible_statuses_for_reviewer:
            if order.current_handler_id == user.id or order.current_handler_id is None:
                return True, None
        return False, (
            f"此采购单「{get_status_name(order.status)}」状态当前处理人为「{order.current_handler.full_name if order.current_handler else '未分配'}」。"
            f"采编主管仅可查看待接单、本人作为当前处理人、以及流程中（已接单/采购中/已到馆/验收通过）的单据。"
        )

    elif user.role == UserRole.DIRECTOR:
        director_visible_statuses = {
            PurchaseOrderStatus.INSPECTION_PASSED,
            PurchaseOrderStatus.SHELVED,
            PurchaseOrderStatus.ARCHIVED,
            PurchaseOrderStatus.REJECTED,
        }
        if order.status in director_visible_statuses:
            return True, None
        if order.current_handler_id == user.id:
            return True, None
        if order.responsible_person_id == user.id:
            return True, None
        return False, (
            f"此采购单「{get_status_name(order.status)}」状态不属馆长复核范围。"
            f"图书馆复核负责人仅可查看验收通过、已上架、已归档、已拒绝，以及本人作为当前处理人的单据。"
        )

    return False, "无权访问此采购单"


@app.get("/api/purchase-orders", response_model=List[PurchaseOrderListItem])
def list_purchase_orders(
    status: Optional[PurchaseOrderStatus] = None,
    priority: Optional[Priority] = None,
    overdue_status: Optional[str] = Query(None, description="normal, approaching, overdue"),
    current_handler: Optional[int] = None,
    responsible_person: Optional[int] = None,
    has_exception: Optional[bool] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(PurchaseOrder)

    if current_user.role == UserRole.REGISTRAR:
        query = query.filter(
            (PurchaseOrder.responsible_person_id == current_user.id) |
            (PurchaseOrder.status == PurchaseOrderStatus.RETURNED_FOR_CORRECTION)
        )
    elif current_user.role == UserRole.REVIEWER:
        query = query.filter(
            (PurchaseOrder.status == PurchaseOrderStatus.PENDING_ACCEPT) |
            (PurchaseOrder.current_handler_id == current_user.id) |
            (
                (PurchaseOrder.status.in_({
                    PurchaseOrderStatus.ACCEPTED,
                    PurchaseOrderStatus.PURCHASING,
                    PurchaseOrderStatus.DELIVERED,
                    PurchaseOrderStatus.INSPECTION_PASSED,
                })) &
                (PurchaseOrder.current_handler_id == current_user.id)
            )
        )
    elif current_user.role == UserRole.DIRECTOR:
        query = query.filter(
            (PurchaseOrder.status.in_({
                PurchaseOrderStatus.INSPECTION_PASSED,
                PurchaseOrderStatus.SHELVED,
                PurchaseOrderStatus.ARCHIVED,
                PurchaseOrderStatus.REJECTED,
            })) |
            (PurchaseOrder.current_handler_id == current_user.id) |
            (PurchaseOrder.responsible_person_id == current_user.id)
        )

    if status:
        query = query.filter(PurchaseOrder.status == status)
    if priority:
        query = query.filter(PurchaseOrder.priority == priority)
    if current_handler:
        query = query.filter(PurchaseOrder.current_handler_id == current_handler)
    if responsible_person:
        query = query.filter(PurchaseOrder.responsible_person_id == responsible_person)
    if has_exception is not None:
        if has_exception:
            query = query.filter(PurchaseOrder.exception_tag.isnot(None))
        else:
            query = query.filter(PurchaseOrder.exception_tag.is_(None))
    if search:
        search_pattern = f"%{search}%"
        query = query.filter(
            (PurchaseOrder.order_no.like(search_pattern)) |
            (PurchaseOrder.title.like(search_pattern))
        )

    orders = query.order_by(PurchaseOrder.created_at.desc()).all()
    result = [map_order_to_list_item(o, current_user) for o in orders]

    if overdue_status:
        result = [r for r in result if r.overdue_status == overdue_status]

    return result


@app.get("/api/purchase-orders/{order_id}")
def get_purchase_order(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    order = db.query(PurchaseOrder).filter(PurchaseOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="采购单不存在")

    visible, not_visible_reason = is_order_visible_to_user(order, current_user)
    if not visible:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "NOT_VISIBLE",
                "detail": not_visible_reason,
                "remedy": "请使用具有相应权限的角色账号登录查看，或联系管理员配置数据可见范围"
            }
        )

    order_dict = PurchaseOrderSchema.model_validate(order).model_dump()

    order_dict["available_actions"] = get_available_actions(order, current_user)
    not_actionable = None
    if not order_dict["available_actions"]:
        if order.status in TERMINAL_STATUSES:
            not_actionable = f"订单已「{get_status_name(order.status)}」，流程结束"
        elif order.current_handler_id and order.current_handler_id != current_user.id:
            handler_name = order.current_handler.full_name if order.current_handler else "他人"
            not_actionable = f"当前处理人为「{handler_name}」，需由其处理"
        else:
            not_actionable = f"当前角色「{ROLE_NAMES_CN.get(current_user.role, current_user.role.value)}」无权操作此状态的单据"
    order_dict["not_actionable_reason"] = not_actionable
    order_dict["not_visible_reason"] = None

    return order_dict


@app.put("/api/purchase-orders/{order_id}", response_model=PurchaseOrderSchema)
def update_purchase_order(
    order_id: int,
    order_data: PurchaseOrderUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.REGISTRAR))
):
    order = db.query(PurchaseOrder).filter(PurchaseOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="采购单不存在")

    if order.status not in {PurchaseOrderStatus.DRAFT, PurchaseOrderStatus.RETURNED_FOR_CORRECTION}:
        raise HTTPException(
            status_code=400,
            detail=f"当前状态「{get_status_name(order.status)}」不允许编辑"
        )

    if order.responsible_person_id != current_user.id:
        raise HTTPException(status_code=403, detail="仅责任人可编辑此采购单")

    if order_data.title is not None:
        order.title = order_data.title
    if order_data.description is not None:
        order.description = order_data.description
    if order_data.priority is not None:
        order.priority = order_data.priority
    if order_data.deadline is not None:
        order.deadline = order_data.deadline
    if order_data.supplier is not None:
        order.supplier = order_data.supplier
    if order_data.return_reason is not None:
        order.return_reason = order_data.return_reason
    if order_data.inspection_result is not None:
        order.inspection_result = order_data.inspection_result
    if order_data.shelf_result is not None:
        order.shelf_result = order_data.shelf_result

    if order_data.books is not None:
        db.query(OrderBook).filter(OrderBook.order_id == order_id).delete()
        for book in order_data.books:
            db_book = OrderBook(
                order_id=order.id,
                isbn=book.isbn,
                book_title=book.book_title,
                author=book.author,
                publisher=book.publisher,
                quantity=book.quantity,
                unit_price=book.unit_price
            )
            db.add(db_book)
        order.book_count = sum(b.quantity for b in order_data.books)
        order.total_amount = sum(b.quantity * b.unit_price for b in order_data.books)

    order.version += 1

    db_record = HandlingRecord(
        order_id=order.id,
        handler_id=current_user.id,
        action="编辑采购单",
        from_status=order.status,
        to_status=order.status,
        result="success",
        version_before=order.version - 1,
        version_after=order.version
    )
    db.add(db_record)

    db.commit()
    db.refresh(order)
    return order


def check_evidence_from_attachments(db: Session, order_id: int, action: str) -> Tuple[bool, Optional[str]]:
    evidence_type_map = {
        "pass_inspection": "inspection",
        "confirm_shelved": "shelf",
        "archive": "archive",
    }
    required_type = evidence_type_map.get(action)
    if not required_type:
        return True, None

    evidence_names = {
        "inspection": "验收单（验收凭证）",
        "shelf": "上架单（上架凭证）",
        "archive": "归档清单（归档凭证）",
    }

    attachment = db.query(Attachment).filter(
        Attachment.order_id == order_id,
        Attachment.evidence_type == required_type
    ).first()

    if not attachment:
        return (
            False,
            (
                f"缺少必要凭证：{evidence_names[required_type]}（类型: {required_type}）。"
                f"请先在详情页上传对应类型的附件凭证，再执行此操作。"
            )
        )
    return True, None


def record_exception_and_audit(
    db: Session,
    order: PurchaseOrder,
    action: str,
    action_data: PurchaseOrderAction,
    from_status,
    target_status,
    current_user: User,
    version_before: int,
    version_after: int
):
    if action == "return_for_correction" and action_data.return_reason:
        order.return_reason = action_data.return_reason
        order.exception_tag = "退回补正"
        db_exception = ExceptionRecord(
            order_id=order.id,
            exception_type="return_for_correction",
            reason=action_data.return_reason,
            reported_by=current_user.id
        )
        db.add(db_exception)

    elif action == "fail_inspection" and action_data.return_reason:
        order.return_reason = action_data.return_reason
        order.exception_tag = "验收不通过"
        db_exception = ExceptionRecord(
            order_id=order.id,
            exception_type="inspection_failed",
            reason=action_data.return_reason,
            reported_by=current_user.id
        )
        db.add(db_exception)

    elif action == "reject" and action_data.return_reason:
        order.return_reason = action_data.return_reason
        order.exception_tag = "已拒绝"
        db_exception = ExceptionRecord(
            order_id=order.id,
            exception_type="rejected",
            reason=action_data.return_reason,
            reported_by=current_user.id
        )
        db.add(db_exception)

    elif action in {"pass_inspection", "confirm_shelved", "resubmit"}:
        if order.exception_tag in {"退回补正", "验收不通过"}:
            order.exception_tag = None
            unresolved = db.query(ExceptionRecord).filter(
                ExceptionRecord.order_id == order.id,
                ExceptionRecord.resolved == False
            ).all()
            for exc in unresolved:
                exc.resolved = True
                exc.resolved_at = datetime.utcnow()

    db_record = HandlingRecord(
        order_id=order.id,
        handler_id=current_user.id,
        action=get_action_name(action),
        from_status=from_status,
        to_status=target_status,
        result="success",
        notes=action_data.notes,
        return_reason=action_data.return_reason if action_data.return_reason else None,
        version_before=version_before,
        version_after=version_after
    )
    db.add(db_record)

    if action_data.audit_note:
        db_audit = AuditNote(
            order_id=order.id,
            author_id=current_user.id,
            content=action_data.audit_note
        )
        db.add(db_audit)


def update_current_handler_after_action(
    db: Session,
    order: PurchaseOrder,
    action: str,
    target_status,
    current_user: User
):
    if action == "accept":
        order.current_handler_id = current_user.id
    elif action in {"submit", "resubmit"}:
        reviewer = db.query(User).filter(User.role == UserRole.REVIEWER, User.is_active == True).first()
        if reviewer:
            order.current_handler_id = reviewer.id
    elif action == "archive":
        order.current_handler_id = None
    elif target_status == PurchaseOrderStatus.SHELVED:
        director = db.query(User).filter(User.role == UserRole.DIRECTOR, User.is_active == True).first()
        if director:
            order.current_handler_id = director.id
    elif target_status == PurchaseOrderStatus.INSPECTION_PASSED:
        director = db.query(User).filter(User.role == UserRole.DIRECTOR, User.is_active == True).first()
        if director:
            order.current_handler_id = director.id


@app.post("/api/purchase-orders/{order_id}/action")
def execute_order_action(
    order_id: int,
    action_data: PurchaseOrderAction,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    order = db.query(PurchaseOrder).filter(PurchaseOrder.id == order_id).first()
    if not order:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "NOT_FOUND",
                "detail": "采购单不存在，请检查订单ID",
                "remedy": "请刷新列表或检查订单ID是否正确"
            }
        )

    valid, error_msg, target_status, required_role = validate_transition(order, action_data.action, current_user)
    if not valid:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "PERMISSION_DENIED",
                "detail": error_msg,
                "required_role": required_role,
                "remedy": f"请联系「{required_role}」处理" if required_role else "请检查操作权限、当前处理人和订单状态"
            }
        )

    if action_data.version != order.version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "VERSION_CONFLICT",
                "detail": f"版本冲突：当前订单已被他人修改，当前版本 v{order.version}，您提交的是 v{action_data.version}",
                "current_version": order.version,
                "submitted_version": action_data.version,
                "remedy": "请关闭弹窗，刷新详情页获取最新数据后重试操作"
            }
        )

    actions_requiring_evidence = {"pass_inspection", "confirm_shelved", "archive"}
    if action_data.action in actions_requiring_evidence:
        has_evidence_db, evidence_error = check_evidence_from_attachments(db, order.id, action_data.action)
        if not has_evidence_db:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "MISSING_EVIDENCE",
                    "detail": evidence_error,
                    "remedy": "请在详情页「附件」区域上传对应类型的凭证文件后重试"
                }
            )

    overdue_status = get_overdue_status(order.deadline)
    if overdue_status == "overdue" and action_data.action not in {"return_for_correction", "reject"}:
        existing_overdue = db.query(ExceptionRecord).filter(
            ExceptionRecord.order_id == order.id,
            ExceptionRecord.exception_type == "overdue",
            ExceptionRecord.resolved == False
        ).first()
        if not existing_overdue:
            db_exception = ExceptionRecord(
                order_id=order.id,
                exception_type="overdue",
                reason=(
                    f"订单截止时间 {order.deadline.strftime('%Y-%m-%d %H:%M')} 已逾期，"
                    f"当前执行操作「{get_action_name(action_data.action)}」需先补正逾期说明"
                ),
                reported_by=current_user.id
            )
            db.add(db_exception)
            db_record = HandlingRecord(
                order_id=order.id,
                handler_id=current_user.id,
                action="逾期拦截",
                from_status=order.status,
                to_status=order.status,
                result="blocked",
                notes=f"截止时间已逾期，操作「{get_action_name(action_data.action)}」被系统拦截",
                version_before=order.version,
                version_after=order.version
            )
            db.add(db_record)
            db.commit()

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "OVERDUE_BLOCKED",
                    "detail": (
                        f"订单已逾期（截止: {order.deadline.strftime('%Y-%m-%d %H:%M')}），"
                        f"当前处理人「{order.current_handler.full_name if order.current_handler else '未指定'}」"
                        f"需先补正逾期说明，或退回修改截止时间"
                    ),
                    "required_role": (
                        order.current_handler.full_name
                        if order.current_handler
                        else ROLE_NAMES_CN.get(UserRole.REGISTRAR, "登记员")
                    ),
                    "remedy": "请退回补正修改截止时间，或联系当前处理人补正逾期说明后重试"
                }
            )

    version_before = order.version
    from_status = order.status

    if target_status:
        order.status = target_status

    order.version += 1

    record_exception_and_audit(
        db=db,
        order=order,
        action=action_data.action,
        action_data=action_data,
        from_status=from_status,
        target_status=target_status,
        current_user=current_user,
        version_before=version_before,
        version_after=order.version
    )

    update_current_handler_after_action(
        db=db,
        order=order,
        action=action_data.action,
        target_status=target_status,
        current_user=current_user
    )

    db.commit()
    db.refresh(order)

    return {
        "success": True,
        "order_id": order.id,
        "order_no": order.order_no,
        "status": order.status.value,
        "status_name": get_status_name(order.status),
        "version": order.version,
        "version_before": version_before,
        "version_after": order.version,
        "action": action_data.action,
        "action_name": get_action_name(action_data.action),
        "from_status": from_status.value,
        "from_status_name": get_status_name(from_status),
        "to_status": target_status.value if target_status else from_status.value,
        "to_status_name": get_status_name(target_status) if target_status else get_status_name(from_status),
        "current_handler_id": order.current_handler_id,
        "current_handler_name": order.current_handler.full_name if order.current_handler else None,
        "exception_tag": order.exception_tag
    }


@app.post("/api/purchase-orders/batch-action", response_model=BatchResponse)
def batch_execute_action(
    batch_data: BatchPurchaseOrderAction,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    results = []
    success_count = 0
    failed_count = 0

    version_map = batch_data.version_map or {}
    actions_requiring_evidence = {"pass_inspection", "confirm_shelved", "archive"}

    for order_id in batch_data.order_ids:
        order = db.query(PurchaseOrder).filter(PurchaseOrder.id == order_id).first()
        if not order:
            results.append({
                "order_id": order_id,
                "order_no": "UNKNOWN",
                "success": False,
                "code": "NOT_FOUND",
                "message": "采购单不存在",
                "remedy": "请刷新列表检查订单ID是否正确"
            })
            failed_count += 1
            continue

        valid, error_msg, target_status, required_role = validate_transition(order, batch_data.action, current_user)
        if not valid:
            results.append({
                "order_id": order_id,
                "order_no": order.order_no,
                "success": False,
                "code": "PERMISSION_DENIED",
                "message": error_msg,
                "required_role": required_role,
                "remedy": f"请联系「{required_role}」处理" if required_role else "请检查操作权限、当前处理人和订单状态",
                "status": order.status.value,
                "status_name": get_status_name(order.status),
                "version": order.version
            })
            failed_count += 1
            continue

        expected_version = version_map.get(str(order_id), order.version)
        if expected_version != order.version:
            results.append({
                "order_id": order_id,
                "order_no": order.order_no,
                "success": False,
                "code": "VERSION_CONFLICT",
                "message": f"版本冲突：当前版本 v{order.version}，提交版本 v{expected_version}",
                "remedy": "请关闭批量弹窗，刷新列表获取最新数据后重试",
                "status": order.status.value,
                "status_name": get_status_name(order.status),
                "version": order.version
            })
            failed_count += 1
            continue

        if batch_data.action in actions_requiring_evidence:
            has_evidence_db, evidence_error = check_evidence_from_attachments(db, order.id, batch_data.action)
            if not has_evidence_db:
                results.append({
                    "order_id": order_id,
                    "order_no": order.order_no,
                    "success": False,
                    "code": "MISSING_EVIDENCE",
                    "message": evidence_error,
                    "remedy": "请进入详情页「附件」区域上传对应类型的凭证文件后再批量处理",
                    "status": order.status.value,
                    "status_name": get_status_name(order.status),
                    "version": order.version
                })
                failed_count += 1
                continue

        overdue_status = get_overdue_status(order.deadline)
        if overdue_status == "overdue" and batch_data.action not in {"return_for_correction", "reject"}:
            existing_overdue = db.query(ExceptionRecord).filter(
                ExceptionRecord.order_id == order.id,
                ExceptionRecord.exception_type == "overdue",
                ExceptionRecord.resolved == False
            ).first()
            if not existing_overdue:
                db_exception = ExceptionRecord(
                    order_id=order.id,
                    exception_type="overdue",
                    reason=(
                        f"批量处理：订单截止时间 {order.deadline.strftime('%Y-%m-%d %H:%M')} 已逾期，"
                        f"当前操作「{get_action_name(batch_data.action)}」被拦截"
                    ),
                    reported_by=current_user.id
                )
                db.add(db_exception)
                db_record = HandlingRecord(
                    order_id=order.id,
                    handler_id=current_user.id,
                    action="批量-逾期拦截",
                    from_status=order.status,
                    to_status=order.status,
                    result="blocked",
                    notes=f"截止时间已逾期，批量操作「{get_action_name(batch_data.action)}」被系统拦截",
                    version_before=order.version,
                    version_after=order.version
                )
                db.add(db_record)
                db.commit()

            handler_name = (
                order.current_handler.full_name
                if order.current_handler
                else ROLE_NAMES_CN.get(UserRole.REGISTRAR, "登记员")
            )
            results.append({
                "order_id": order_id,
                "order_no": order.order_no,
                "success": False,
                "code": "OVERDUE_BLOCKED",
                "message": (
                    f"订单已逾期（截止: {order.deadline.strftime('%Y-%m-%d %H:%M')}），"
                    f"需由「{handler_name}」补正逾期说明或退回修改截止时间"
                ),
                "required_role": handler_name,
                "remedy": "请逐条进入详情页，退回补正修改截止时间，或联系当前处理人补正逾期说明",
                "status": order.status.value,
                "status_name": get_status_name(order.status),
                "version": order.version
            })
            failed_count += 1
            continue

        version_before = order.version
        from_status = order.status

        if target_status:
            order.status = target_status
        order.version += 1

        class FakeActionData:
            def __init__(self, action, notes, audit_note, return_reason=None, has_evidence=False):
                self.action = action
                self.notes = notes
                self.audit_note = audit_note
                self.return_reason = return_reason
                self.has_evidence = has_evidence

        fake_data = FakeActionData(
            action=batch_data.action,
            notes=batch_data.notes,
            audit_note=getattr(batch_data, 'audit_note', None)
        )
        record_exception_and_audit(
            db=db,
            order=order,
            action=batch_data.action,
            action_data=fake_data,
            from_status=from_status,
            target_status=target_status,
            current_user=current_user,
            version_before=version_before,
            version_after=order.version
        )
        update_current_handler_after_action(
            db=db,
            order=order,
            action=batch_data.action,
            target_status=target_status,
            current_user=current_user
        )

        results.append({
            "order_id": order_id,
            "order_no": order.order_no,
            "success": True,
            "code": "OK",
            "message": f"操作成功：{get_action_name(batch_data.action)}",
            "status": order.status.value,
            "status_name": get_status_name(order.status),
            "version": order.version,
            "version_before": version_before,
            "version_after": order.version
        })
        success_count += 1

    db.commit()

    return {
        "total": len(batch_data.order_ids),
        "success_count": success_count,
        "failed_count": failed_count,
        "results": results
    }


@app.get("/api/purchase-orders/{order_id}/available-actions")
def get_available_actions_api(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    order = db.query(PurchaseOrder).filter(PurchaseOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="采购单不存在")

    actions = get_available_actions(order, current_user)
    return {
        "order_id": order_id,
        "current_status": order.status.value,
        "current_status_name": get_status_name(order.status),
        "available_actions": [
            {"action": a, "name": get_action_name(a)} for a in actions
        ]
    }


@app.post("/api/purchase-orders/{order_id}/attachments")
def upload_attachment(
    order_id: int,
    file: UploadFile = File(...),
    evidence_type: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    order = db.query(PurchaseOrder).filter(PurchaseOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="采购单不存在")

    if order.status in TERMINAL_STATUSES:
        raise HTTPException(status_code=400, detail="已归档/拒绝的订单不可上传附件")

    os.makedirs(f"{UPLOAD_DIR}/{order_id}", exist_ok=True)
    file_path = f"{UPLOAD_DIR}/{order_id}/{datetime.now().strftime('%Y%m%d%H%M%S')}_{file.filename}"

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    file_size = os.path.getsize(file_path)

    db_attachment = Attachment(
        order_id=order_id,
        filename=file.filename,
        file_path=file_path,
        file_size=file_size,
        uploaded_by=current_user.id,
        evidence_type=evidence_type
    )
    db.add(db_attachment)

    order.has_attachment = True
    if evidence_type in {"inspection", "shelf", "archive"}:
        order.has_evidence = True

    db_record = HandlingRecord(
        order_id=order_id,
        handler_id=current_user.id,
        action="上传附件",
        from_status=order.status,
        to_status=order.status,
        result="success",
        notes=f"上传附件：{file.filename}"
    )
    db.add(db_record)

    db.commit()
    db.refresh(db_attachment)

    return {"id": db_attachment.id, "filename": file.filename, "file_path": file_path}


@app.get("/api/attachments/{attachment_id}/download")
def download_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    attachment = db.query(Attachment).filter(Attachment.id == attachment_id).first()
    if not attachment:
        raise HTTPException(status_code=404, detail="附件不存在")
    if not os.path.exists(attachment.file_path):
        raise HTTPException(status_code=404, detail="文件不存在")
    return FileResponse(attachment.file_path, filename=attachment.filename)


@app.post("/api/purchase-orders/{order_id}/audit-notes")
def add_audit_note(
    order_id: int,
    note_data: AuditNoteCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    order = db.query(PurchaseOrder).filter(PurchaseOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="采购单不存在")

    db_note = AuditNote(
        order_id=order_id,
        author_id=current_user.id,
        content=note_data.content
    )
    db.add(db_note)
    db.commit()
    db.refresh(db_note)
    return db_note


@app.get("/api/statistics", response_model=StatisticsResponse)
def get_statistics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(PurchaseOrder)

    total = query.count()

    status_counts = {}
    for status_enum in PurchaseOrderStatus:
        status_counts[status_enum.value] = query.filter(PurchaseOrder.status == status_enum).count()

    now = datetime.utcnow()
    approaching_cutoff = now + timedelta(days=3)

    normal = query.filter(
        PurchaseOrder.deadline.isnot(None),
        PurchaseOrder.deadline > approaching_cutoff
    ).count()

    approaching = query.filter(
        PurchaseOrder.deadline.isnot(None),
        PurchaseOrder.deadline <= approaching_cutoff,
        PurchaseOrder.deadline > now
    ).count()

    overdue = query.filter(
        PurchaseOrder.deadline.isnot(None),
        PurchaseOrder.deadline <= now
    ).count()

    return StatisticsResponse(
        total=total,
        draft=status_counts.get("draft", 0),
        pending_accept=status_counts.get("pending_accept", 0),
        accepted=status_counts.get("accepted", 0),
        purchasing=status_counts.get("purchasing", 0),
        delivered=status_counts.get("delivered", 0),
        inspection_passed=status_counts.get("inspection_passed", 0),
        shelved=status_counts.get("shelved", 0),
        archived=status_counts.get("archived", 0),
        rejected=status_counts.get("rejected", 0),
        returned_for_correction=status_counts.get("returned_for_correction", 0),
        normal=normal,
        approaching=approaching,
        overdue=overdue
    )


@app.get("/api/workflow/config")
def get_workflow_config(current_user: User = Depends(get_current_user)):
    return {
        "statuses": [
            {"value": s.value, "label": get_status_name(s)}
            for s in PurchaseOrderStatus
        ],
        "priorities": [
            {"value": p.value, "label": {"low": "低", "medium": "中", "high": "高", "urgent": "紧急"}[p.value]}
            for p in Priority
        ],
        "roles": [
            {"value": r.value, "label": {
                "registrar": "图书采购登记员",
                "reviewer": "图书采购审核主管",
                "director": "图书馆复核负责人"
            }[r.value]}
            for r in UserRole
        ]
    }


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "library-purchase-system"}
