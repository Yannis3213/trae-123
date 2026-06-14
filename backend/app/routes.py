import os
import shutil
from datetime import datetime, date
from typing import Optional, List
from litestar import Router, get, post, put, delete, Request
from litestar.params import Body
from litestar.exceptions import HTTPException, NotAuthorizedException, PermissionDeniedException
from litestar.datastructures import UploadFile
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_

from .config import settings
from .database import get_db
from .models import (
    User, ColdChainOutboundOrder, Attachment, ProcessingRecord,
    AuditRemark, ExceptionReason, OrderStatus, Role, ProcessingNode,
    Priority, WarningLevel, ExceptionTag
)
from .schemas import (
    LoginRequest, TokenResponse, UserResponse,
    ColdChainOutboundOrderCreate, ColdChainOutboundOrderUpdate,
    ColdChainOutboundOrderResponse, ColdChainOutboundOrderDetailResponse,
    OrderTransitionRequest, BatchProcessingRequest, BatchProcessingResponse,
    BatchProcessingResultItem, StatisticsResponse, ListResponse,
    AttachmentResponse, AuditRemarkCreate, AuditRemarkResponse,
    ProcessingRecordResponse, ExceptionReasonResponse
)
from .auth import (
    get_current_user, require_roles, verify_password, get_password_hash,
    create_access_token, validate_state_transition, validate_version,
    validate_handler, check_required_attachments
)
from .utils import (
    calculate_warning_level, advance_node, get_next_handler_for_role,
    get_role_visible_orders, create_exception_record, enrich_order_with_warning,
    is_correction_complete, resolve_all_exceptions, get_required_attachments_for_node,
    is_order_visible_to_user
)


# ============================================
# Auth Routes
# ============================================
@post("/api/auth/login")
async def login(data: LoginRequest = Body()) -> TokenResponse:
    db = next(get_db())
    user = db.query(User).filter(User.username == data.username).first()

    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="用户名或密码错误")

    access_token = create_access_token(data={"sub": user.username})

    return TokenResponse(
        access_token=access_token,
        user=UserResponse.model_validate(user)
    )


@get("/api/auth/me")
async def get_me(request: Request) -> UserResponse:
    user = await get_current_user(request)
    return UserResponse.model_validate(user)


# ============================================
# Cold Chain Outbound Order Routes
# ============================================
@get("/api/cold-chain-outbound-orders")
async def list_orders(
    request: Request,
    status: Optional[OrderStatus] = None,
    priority: Optional[Priority] = None,
    warning_level: Optional[WarningLevel] = None,
    exception_tag: Optional[ExceptionTag] = None,
    current_node: Optional[ProcessingNode] = None,
    responsible_person: Optional[str] = None,
    current_handler: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> ListResponse:
    if page < 1:
        raise HTTPException(status_code=400, detail="page 必须大于等于 1")
    if page_size < 1 or page_size > 100:
        raise HTTPException(status_code=400, detail="page_size 必须在 1 到 100 之间")
    user = await get_current_user(request)
    db = next(get_db())

    query = get_role_visible_orders(db, user.role, user.full_name)

    if status:
        query = query.filter(ColdChainOutboundOrder.status == status)
    if priority:
        query = query.filter(ColdChainOutboundOrder.priority == priority)
    if exception_tag:
        query = query.filter(ColdChainOutboundOrder.exception_tag == exception_tag)
    if current_node:
        query = query.filter(ColdChainOutboundOrder.current_node == current_node)
    if responsible_person:
        query = query.filter(ColdChainOutboundOrder.responsible_person == responsible_person)
    if current_handler:
        query = query.filter(ColdChainOutboundOrder.current_handler == current_handler)
    if search:
        query = query.filter(
            or_(
                ColdChainOutboundOrder.order_no.contains(search),
                ColdChainOutboundOrder.customer_name.contains(search),
                ColdChainOutboundOrder.product_name.contains(search)
            )
        )

    total = query.count()

    orders = query.order_by(
        ColdChainOutboundOrder.priority.desc(),
        ColdChainOutboundOrder.created_at.desc()
    ).offset((page - 1) * page_size).limit(page_size).all()

    enriched_orders = []
    for order in orders:
        enriched = enrich_order_with_warning(order)
        if warning_level and enriched.warning_level != warning_level:
            continue
        enriched_orders.append(ColdChainOutboundOrderResponse.model_validate(enriched))

    if warning_level:
        total = len(enriched_orders) + (page - 1) * page_size

    total_pages = (total + page_size - 1) // page_size

    return ListResponse(
        items=enriched_orders,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages
    )


@get("/api/cold-chain-outbound-orders/statistics")
async def get_statistics(request: Request) -> StatisticsResponse:
    user = await get_current_user(request)
    db = next(get_db())

    query = get_role_visible_orders(db, user.role, user.full_name)
    all_orders = query.all()

    enriched = [enrich_order_with_warning(o) for o in all_orders]

    total = len(enriched)
    pending_assignment = sum(1 for o in enriched if o.status == OrderStatus.PENDING_ASSIGNMENT)
    processing = sum(1 for o in enriched if o.status == OrderStatus.PROCESSING)
    closed = sum(1 for o in enriched if o.status == OrderStatus.CLOSED)
    normal = sum(1 for o in enriched if o.warning_level == WarningLevel.NORMAL)
    near_expiry = sum(1 for o in enriched if o.warning_level == WarningLevel.NEAR_EXPIRY)
    overdue = sum(1 for o in enriched if o.warning_level == WarningLevel.OVERDUE)
    my_pending = sum(1 for o in enriched
                      if o.current_handler == user.full_name and o.status != OrderStatus.CLOSED)

    return StatisticsResponse(
        total=total,
        pending_assignment=pending_assignment,
        processing=processing,
        closed=closed,
        normal=normal,
        near_expiry=near_expiry,
        overdue=overdue,
        my_pending=my_pending
    )


@get("/api/cold-chain-outbound-orders/{order_id:int}")
async def get_order_detail(
    request: Request,
    order_id: int,
) -> ColdChainOutboundOrderDetailResponse:
    user = await get_current_user(request)
    db = next(get_db())

    order = db.query(ColdChainOutboundOrder).filter(
        ColdChainOutboundOrder.id == order_id
    ).first()

    if not order:
        raise HTTPException(status_code=404, detail="冷链出库单不存在")

    if not is_order_visible_to_user(db, order, user.role, user.full_name):
        raise PermissionDeniedException("您无权访问此冷链出库单")

    order = enrich_order_with_warning(order)

    exception_reasons = db.query(ExceptionReason).filter(
        ExceptionReason.order_id == order_id
    ).order_by(ExceptionReason.created_at.desc()).all()

    return ColdChainOutboundOrderDetailResponse(
        id=order.id,
        order_no=order.order_no,
        customer_name=order.customer_name,
        product_name=order.product_name,
        quantity=order.quantity,
        temperature_requirement=order.temperature_requirement,
        priority=order.priority,
        status=order.status,
        current_node=order.current_node,
        responsible_person=order.responsible_person,
        current_handler=order.current_handler,
        deadline=order.deadline,
        exception_tag=order.exception_tag,
        exception_reason=order.exception_reason,
        version=order.version,
        created_by=order.created_by,
        created_at=order.created_at,
        updated_at=order.updated_at,
        warning_level=order.warning_level,
        attachments=[AttachmentResponse.model_validate(a) for a in order.attachments],
        processing_records=sorted(
            [ProcessingRecordResponse.model_validate(r) for r in order.processing_records],
            key=lambda x: x.created_at,
            reverse=True
        ),
        audit_remarks=sorted(
            [AuditRemarkResponse.model_validate(a) for a in order.audit_remarks],
            key=lambda x: x.created_at,
            reverse=True
        ),
        exception_reasons=[ExceptionReasonResponse.model_validate(e) for e in exception_reasons]
    )


@post("/api/cold-chain-outbound-orders")
async def create_order(
    request: Request,
    data: ColdChainOutboundOrderCreate = Body()
) -> ColdChainOutboundOrderResponse:
    user = await get_current_user(request)
    await require_roles((Role.WAREHOUSE_KEEPER,), user)

    db = next(get_db())

    existing = db.query(ColdChainOutboundOrder).filter(
        ColdChainOutboundOrder.order_no == data.order_no
    ).first()

    if existing:
        raise HTTPException(status_code=400, detail=f"出库单号 {data.order_no} 已存在")

    order = ColdChainOutboundOrder(
        order_no=data.order_no,
        customer_name=data.customer_name,
        product_name=data.product_name,
        quantity=data.quantity,
        temperature_requirement=data.temperature_requirement,
        priority=data.priority,
        status=OrderStatus.PENDING_ASSIGNMENT,
        current_node=data.current_node,
        responsible_person=data.responsible_person,
        deadline=data.deadline,
        exception_tag=data.exception_tag,
        exception_reason=data.exception_reason,
        created_by=user.full_name,
        version=1
    )

    db.add(order)

    record = ProcessingRecord(
        order_id=0,
        node=data.current_node,
        action="创建",
        from_status=None,
        to_status=OrderStatus.PENDING_ASSIGNMENT,
        handler=user.full_name,
        handler_role=user.role,
        result=f"创建冷链出库单 {data.order_no}"
    )
    order.processing_records.append(record)

    db.commit()
    db.refresh(order)

    order = enrich_order_with_warning(order)
    return ColdChainOutboundOrderResponse.model_validate(order)


@put("/api/cold-chain-outbound-orders/{order_id:int}")
async def update_order(
    request: Request,
    order_id: int,
    data: ColdChainOutboundOrderUpdate = Body()
) -> ColdChainOutboundOrderResponse:
    user = await get_current_user(request)
    await require_roles((Role.WAREHOUSE_KEEPER,), user)

    db = next(get_db())

    order = db.query(ColdChainOutboundOrder).filter(
        ColdChainOutboundOrder.id == order_id
    ).first()

    if not order:
        raise HTTPException(status_code=404, detail="冷链出库单不存在")

    if order.status != OrderStatus.PENDING_ASSIGNMENT:
        raise HTTPException(status_code=400, detail="只能修改待派发状态的单据")

    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(order, field, value)

    order.version += 1

    record = ProcessingRecord(
        order_id=order.id,
        node=order.current_node,
        action="修改",
        from_status=order.status,
        to_status=order.status,
        handler=user.full_name,
        handler_role=user.role,
        result=f"修改冷链出库单信息"
    )
    order.processing_records.append(record)

    db.commit()
    db.refresh(order)

    order = enrich_order_with_warning(order)
    return ColdChainOutboundOrderResponse.model_validate(order)


@post("/api/cold-chain-outbound-orders/transition")
async def transition_order(
    request: Request,
    data: OrderTransitionRequest = Body()
) -> ColdChainOutboundOrderDetailResponse:
    user = await get_current_user(request)
    db = next(get_db())

    order = db.query(ColdChainOutboundOrder).filter(
        ColdChainOutboundOrder.id == data.order_id
    ).first()

    if not order:
        raise HTTPException(status_code=404, detail="冷链出库单不存在")

    valid, msg = validate_version(order, data.current_version)
    if not valid:
        raise HTTPException(status_code=400, detail=msg)

    valid, msg = validate_handler(order, user)
    if not valid:
        raise PermissionDeniedException(msg)

    target_status = data.to_status
    error_messages = []

    if target_status:
        valid, msg = validate_state_transition(order, target_status, user.role)
        if not valid:
            error_messages.append(msg)

    from_status = order.status

    if (target_status == OrderStatus.PROCESSING and from_status == OrderStatus.PENDING_ASSIGNMENT) or target_status == OrderStatus.CLOSED:
        has_unresolved_exceptions = db.query(ExceptionReason).filter(
            ExceptionReason.order_id == order.id,
            ExceptionReason.resolved == False
        ).first() is not None
        
        if (order.exception_tag or has_unresolved_exceptions) and not data.correction_note and not error_messages:
            tag_value = order.exception_tag.value if order.exception_tag else '未解决的异常记录'
            error_messages.append(f"单据存在异常（{tag_value}），必须提交补正说明才能继续")

    if target_status == OrderStatus.PROCESSING and order.status == OrderStatus.PENDING_ASSIGNMENT and not error_messages:
        valid, msg = is_correction_complete(db, order)
        if not valid:
            error_messages.append(msg)

    if target_status and target_status != order.status and not error_messages:
        valid, msg, missing = check_required_attachments(order, target_status, user.role)
        if not valid:
            error_messages.append(msg)

    warning_level = calculate_warning_level(order.deadline, order.status if not target_status else target_status)
    if warning_level == WarningLevel.OVERDUE and target_status != OrderStatus.PENDING_ASSIGNMENT:
        error_messages.append("单据已逾期，必须先退回补正，不能直接推进")

    if error_messages:
        error_detail = "; ".join(error_messages)

        intercept_exception_tag = order.exception_tag
        if not intercept_exception_tag:
            if any("补正未完成" in msg or "缺少必填附件" in msg for msg in error_messages):
                intercept_exception_tag = ExceptionTag.MISSING_DOCUMENTS
            elif any("已逾期" in msg for msg in error_messages):
                intercept_exception_tag = ExceptionTag.OVERDUE
            elif any("状态流转" in msg for msg in error_messages):
                intercept_exception_tag = ExceptionTag.STATUS_CONFLICT

        if intercept_exception_tag:
            create_exception_record(
                db, order.id, intercept_exception_tag,
                f"{data.action}被拦截：{error_detail}",
                order.current_node, user.full_name
            )

        record = ProcessingRecord(
            order_id=order.id,
            node=order.current_node,
            action=f"{data.action}被拦截",
            from_status=from_status,
            to_status=target_status,
            handler=user.full_name,
            handler_role=user.role,
            exception_tag=intercept_exception_tag or order.exception_tag,
            result=f"操作被拦截，原因: {error_detail}"
        )
        order.processing_records.append(record)

        audit_remark = AuditRemark(
            order_id=order.id,
            remark=f"操作被拦截：{error_detail}",
            created_by=user.full_name,
            created_by_role=user.role
        )
        order.audit_remarks.append(audit_remark)

        order.version += 1
        db.commit()
        db.refresh(order)

        raise HTTPException(status_code=400, detail=error_detail)

    old_node = order.current_node

    if target_status:
        order.status = target_status

    action_description = data.action

    if data.return_reason:
        order.exception_tag = ExceptionTag.RETURN_CORRECTION
        order.exception_reason = data.return_reason
        create_exception_record(
            db, order.id, ExceptionTag.RETURN_CORRECTION,
            data.return_reason, order.current_node, user.full_name
        )
        order.current_handler = None
        
        audit_remark = AuditRemark(
            order_id=order.id,
            remark=f"退回补正，原因：{data.return_reason}",
            created_by=user.full_name,
            created_by_role=user.role
        )
        order.audit_remarks.append(audit_remark)

    elif target_status == OrderStatus.PROCESSING and from_status == OrderStatus.PENDING_ASSIGNMENT:
        next_handler = data.next_handler or get_next_handler_for_role(user.role)
        order.current_handler = next_handler
        
        resolve_all_exceptions(db, order.id, user.full_name, data.correction_note)
        order.exception_tag = None
        order.exception_reason = None
        
        correction_text = f"，补正说明：{data.correction_note}" if data.correction_note else ""
        audit_remark = AuditRemark(
            order_id=order.id,
            remark=f"派发至 {next_handler} 处理，补正完成，异常已解决{correction_text}",
            created_by=user.full_name,
            created_by_role=user.role
        )
        order.audit_remarks.append(audit_remark)
        
        if data.exception_tag:
            order.exception_tag = data.exception_tag
            order.exception_reason = data.exception_reason
            create_exception_record(
                db, order.id, data.exception_tag,
                data.exception_reason or "", order.current_node, user.full_name
            )

    elif target_status == OrderStatus.PROCESSING and from_status == OrderStatus.PROCESSING:
        order.current_node = advance_node(order.current_node)
        next_handler = data.next_handler or get_next_handler_for_role(user.role)
        order.current_handler = next_handler
        action_description = f"推进至{order.current_node.value}"
        
        audit_remark = AuditRemark(
            order_id=order.id,
            remark=f"推进节点至 {order.current_node.value}，交接给 {next_handler}",
            created_by=user.full_name,
            created_by_role=user.role
        )
        order.audit_remarks.append(audit_remark)

    elif target_status == OrderStatus.CLOSED:
        order.current_handler = None
        order.exception_tag = None
        order.exception_reason = None
        resolve_all_exceptions(db, order.id, user.full_name, data.correction_note)
        
        correction_text = f"补正说明：{data.correction_note}。" if data.correction_note else ""
        audit_remark = AuditRemark(
            order_id=order.id,
            remark=f"复核通过，单据关闭。{correction_text}{data.processing_result or ''}",
            created_by=user.full_name,
            created_by_role=user.role
        )
        order.audit_remarks.append(audit_remark)

    if data.exception_tag and not data.return_reason:
        order.exception_tag = data.exception_tag
        order.exception_reason = data.exception_reason
        create_exception_record(
            db, order.id, data.exception_tag,
            data.exception_reason or "", order.current_node, user.full_name
        )

    order.version += 1

    record = ProcessingRecord(
        order_id=order.id,
        node=old_node,
        action=action_description,
        from_status=from_status,
        to_status=target_status,
        handler=user.full_name,
        handler_role=user.role,
        result=data.processing_result,
        return_reason=data.return_reason,
        processing_result=data.processing_result,
        exception_tag=order.exception_tag if data.exception_tag or data.return_reason else None
    )
    order.processing_records.append(record)

    db.commit()
    db.refresh(order)
    order = enrich_order_with_warning(order)

    exception_reasons = db.query(ExceptionReason).filter(
        ExceptionReason.order_id == order.id
    ).order_by(ExceptionReason.created_at.desc()).all()

    return ColdChainOutboundOrderDetailResponse(
        id=order.id,
        order_no=order.order_no,
        customer_name=order.customer_name,
        product_name=order.product_name,
        quantity=order.quantity,
        temperature_requirement=order.temperature_requirement,
        priority=order.priority,
        status=order.status,
        current_node=order.current_node,
        responsible_person=order.responsible_person,
        current_handler=order.current_handler,
        deadline=order.deadline,
        exception_tag=order.exception_tag,
        exception_reason=order.exception_reason,
        version=order.version,
        created_by=order.created_by,
        created_at=order.created_at,
        updated_at=order.updated_at,
        warning_level=order.warning_level,
        attachments=[AttachmentResponse.model_validate(a) for a in order.attachments],
        processing_records=sorted(
            [ProcessingRecordResponse.model_validate(r) for r in order.processing_records],
            key=lambda x: x.created_at,
            reverse=True
        ),
        audit_remarks=sorted(
            [AuditRemarkResponse.model_validate(a) for a in order.audit_remarks],
            key=lambda x: x.created_at,
            reverse=True
        ),
        exception_reasons=[ExceptionReasonResponse.model_validate(e) for e in exception_reasons]
    )


@post("/api/cold-chain-outbound-orders/batch-process")
async def batch_process_orders(
    request: Request,
    data: BatchProcessingRequest = Body()
) -> BatchProcessingResponse:
    user = await get_current_user(request)
    db = next(get_db())

    results: List[BatchProcessingResultItem] = []
    success_count = 0
    failed_count = 0

    for item in data.items:
        order = db.query(ColdChainOutboundOrder).filter(
            ColdChainOutboundOrder.id == item.order_id
        ).first()

        if not order:
            results.append(BatchProcessingResultItem(
                order_id=item.order_id,
                order_no="未知",
                success=False,
                message="冷链出库单不存在"
            ))
            failed_count += 1
            continue

        order_no = order.order_no
        error_messages = []

        valid, msg = validate_version(order, item.current_version)
        if not valid:
            error_messages.append(msg)

        valid, msg = validate_handler(order, user)
        if not valid:
            error_messages.append(msg)

        target_status = item.to_status
        if target_status:
            valid, msg = validate_state_transition(order, target_status, user.role)
            if not valid:
                error_messages.append(msg)

        if (target_status == OrderStatus.PROCESSING and order.status == OrderStatus.PENDING_ASSIGNMENT) or target_status == OrderStatus.CLOSED:
            has_unresolved_exceptions = db.query(ExceptionReason).filter(
                ExceptionReason.order_id == order.id,
                ExceptionReason.resolved == False
            ).first() is not None
            
            if (order.exception_tag or has_unresolved_exceptions) and not item.correction_note and not error_messages:
                tag_value = order.exception_tag.value if order.exception_tag else '未解决的异常记录'
                error_messages.append(f"单据存在异常（{tag_value}），必须提交补正说明才能继续")

        if target_status == OrderStatus.PROCESSING and order.status == OrderStatus.PENDING_ASSIGNMENT:
            valid, msg = is_correction_complete(db, order)
            if not valid:
                error_messages.append(msg)

        if target_status and target_status != order.status and not error_messages:
            valid, msg, missing = check_required_attachments(order, target_status, user.role)
            if not valid:
                error_messages.append(msg)

        warning_level = calculate_warning_level(order.deadline, order.status if not target_status else target_status)
        if warning_level == WarningLevel.OVERDUE and target_status != OrderStatus.PENDING_ASSIGNMENT:
            error_messages.append("单据已逾期，必须先退回补正，不能直接推进")

        if error_messages:
            error_detail = "; ".join(error_messages)

            if item.return_reason:
                order.exception_tag = ExceptionTag.RETURN_CORRECTION
                order.exception_reason = item.return_reason
                create_exception_record(
                    db, order.id, ExceptionTag.RETURN_CORRECTION,
                    item.return_reason, order.current_node, user.full_name
                )

                record = ProcessingRecord(
                    order_id=order.id,
                    node=order.current_node,
                    action="退回补正(批量)",
                    from_status=order.status,
                    to_status=OrderStatus.PENDING_ASSIGNMENT,
                    handler=user.full_name,
                    handler_role=user.role,
                    return_reason=item.return_reason,
                    exception_tag=ExceptionTag.RETURN_CORRECTION,
                    result=f"批量处理失败，原因: {error_detail}"
                )
                order.processing_records.append(record)

                audit_remark = AuditRemark(
                    order_id=order.id,
                    remark=f"批量退回补正，原因：{item.return_reason}。拦截原因：{error_detail}",
                    created_by=user.full_name,
                    created_by_role=user.role
                )
                order.audit_remarks.append(audit_remark)

                order.status = OrderStatus.PENDING_ASSIGNMENT
                order.current_handler = None
                order.version += 1
                db.commit()
                db.refresh(order)
            else:
                intercept_exception_tag = order.exception_tag
                if not intercept_exception_tag:
                    if any("补正未完成" in msg or "缺少必填附件" in msg for msg in error_messages):
                        intercept_exception_tag = ExceptionTag.MISSING_DOCUMENTS
                    elif any("已逾期" in msg for msg in error_messages):
                        intercept_exception_tag = ExceptionTag.OVERDUE
                    elif any("状态流转" in msg for msg in error_messages):
                        intercept_exception_tag = ExceptionTag.STATUS_CONFLICT

                if intercept_exception_tag:
                    create_exception_record(
                        db, order.id, intercept_exception_tag,
                        f"批量处理被拦截：{error_detail}",
                        order.current_node, user.full_name
                    )

                record = ProcessingRecord(
                    order_id=order.id,
                    node=order.current_node,
                    action="批量处理拦截",
                    from_status=order.status,
                    to_status=order.status,
                    handler=user.full_name,
                    handler_role=user.role,
                    exception_tag=intercept_exception_tag or order.exception_tag,
                    result=f"批量处理被拦截，原因: {error_detail}"
                )
                order.processing_records.append(record)

                audit_remark = AuditRemark(
                    order_id=order.id,
                    remark=f"批量处理被拦截：{error_detail}",
                    created_by=user.full_name,
                    created_by_role=user.role
                )
                order.audit_remarks.append(audit_remark)

                order.version += 1
                db.commit()
                db.refresh(order)

            warning_level = calculate_warning_level(order.deadline, order.status)
            results.append(BatchProcessingResultItem(
                order_id=item.order_id,
                order_no=order_no,
                success=False,
                message="; ".join(error_messages),
                status=order.status,
                version=order.version,
                warning_level=warning_level,
                current_handler=order.current_handler
            ))
            failed_count += 1
            continue

        from_status = order.status
        old_node = order.current_node

        if target_status:
            order.status = target_status

        action_description = item.action

        if item.return_reason:
            order.exception_tag = ExceptionTag.RETURN_CORRECTION
            order.exception_reason = item.return_reason
            create_exception_record(
                db, order.id, ExceptionTag.RETURN_CORRECTION,
                item.return_reason, order.current_node, user.full_name
            )
            order.current_handler = None
            
            audit_remark = AuditRemark(
                order_id=order.id,
                remark=f"批量退回补正，原因：{item.return_reason}",
                created_by=user.full_name,
                created_by_role=user.role
            )
            order.audit_remarks.append(audit_remark)

        elif target_status == OrderStatus.PROCESSING and from_status == OrderStatus.PENDING_ASSIGNMENT:
            next_handler = item.next_handler or get_next_handler_for_role(user.role)
            order.current_handler = next_handler
            
            resolve_all_exceptions(db, order.id, user.full_name, item.correction_note)
            order.exception_tag = None
            order.exception_reason = None
            
            correction_text = f"，补正说明：{item.correction_note}" if item.correction_note else ""
            audit_remark = AuditRemark(
                order_id=order.id,
                remark=f"批量派发至 {next_handler} 处理，补正完成，异常已解决{correction_text}",
                created_by=user.full_name,
                created_by_role=user.role
            )
            order.audit_remarks.append(audit_remark)

        elif target_status == OrderStatus.PROCESSING and from_status == OrderStatus.PROCESSING:
            order.current_node = advance_node(order.current_node)
            next_handler = item.next_handler or get_next_handler_for_role(user.role)
            order.current_handler = next_handler
            action_description = f"推进至{order.current_node.value}"
            
            audit_remark = AuditRemark(
                order_id=order.id,
                remark=f"批量推进节点至 {order.current_node.value}，交接给 {next_handler}",
                created_by=user.full_name,
                created_by_role=user.role
            )
            order.audit_remarks.append(audit_remark)

        elif target_status == OrderStatus.CLOSED:
            order.current_handler = None
            order.exception_tag = None
            order.exception_reason = None
            resolve_all_exceptions(db, order.id, user.full_name, item.correction_note)
            
            correction_text = f"补正说明：{item.correction_note}。" if item.correction_note else ""
            audit_remark = AuditRemark(
                order_id=order.id,
                remark=f"批量复核通过，单据关闭。{correction_text}{item.processing_result or ''}",
                created_by=user.full_name,
                created_by_role=user.role
            )
            order.audit_remarks.append(audit_remark)

        order.version += 1

        record = ProcessingRecord(
            order_id=order.id,
            node=old_node,
            action=f"{action_description}(批量)",
            from_status=from_status,
            to_status=target_status,
            handler=user.full_name,
            handler_role=user.role,
            result=item.processing_result,
            return_reason=item.return_reason,
            processing_result=item.processing_result,
            exception_tag=order.exception_tag if item.exception_tag or item.return_reason else None
        )
        order.processing_records.append(record)

        db.commit()
        db.refresh(order)
        
        warning_level = calculate_warning_level(order.deadline, order.status)
        results.append(BatchProcessingResultItem(
            order_id=item.order_id,
            order_no=order_no,
            success=True,
            message=f"{action_description}成功",
            status=order.status,
            version=order.version,
            warning_level=warning_level,
            current_handler=order.current_handler
        ))
        success_count += 1

    return BatchProcessingResponse(
        total=len(data.items),
        success_count=success_count,
        failed_count=failed_count,
        results=results
    )


# ============================================
# Attachment Routes
# ============================================
@post("/api/cold-chain-outbound-orders/{order_id:int}/attachments")
async def upload_attachment(
    request: Request,
    order_id: int,
    file: UploadFile,
    node: ProcessingNode,
    is_required: bool = False,
) -> AttachmentResponse:
    user = await get_current_user(request)
    db = next(get_db())

    order = db.query(ColdChainOutboundOrder).filter(
        ColdChainOutboundOrder.id == order_id
    ).first()

    if not order:
        raise HTTPException(status_code=404, detail="冷链出库单不存在")

    if not is_order_visible_to_user(db, order, user.role, user.full_name):
        raise PermissionDeniedException("您无权操作此冷链出库单")

    if order.status == OrderStatus.CLOSED:
        raise HTTPException(status_code=400, detail="已关闭的单据不能上传附件")

    upload_dir = os.path.join(settings.UPLOAD_DIR, str(order_id))
    os.makedirs(upload_dir, exist_ok=True)

    file_path = os.path.join(upload_dir, file.filename)
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    file_size = os.path.getsize(file_path)

    attachment = Attachment(
        order_id=order_id,
        file_name=file.filename,
        file_path=file_path,
        file_type=file.content_type,
        file_size=file_size,
        uploaded_by=user.full_name,
        is_required=is_required,
        node=node
    )

    db.add(attachment)
    db.commit()
    db.refresh(attachment)

    record = ProcessingRecord(
        order_id=order.id,
        node=node,
        action="上传附件",
        from_status=order.status,
        to_status=order.status,
        handler=user.full_name,
        handler_role=user.role,
        result=f"上传附件: {file.filename}"
    )
    order.processing_records.append(record)
    order.version += 1
    db.commit()

    return AttachmentResponse.model_validate(attachment)


# ============================================
# Audit Remark Routes
# ============================================
@post("/api/cold-chain-outbound-orders/{order_id:int}/audit-remarks")
async def add_audit_remark(
    request: Request,
    order_id: int,
    data: AuditRemarkCreate = Body()
) -> AuditRemarkResponse:
    user = await get_current_user(request)
    db = next(get_db())

    order = db.query(ColdChainOutboundOrder).filter(
        ColdChainOutboundOrder.id == order_id
    ).first()

    if not order:
        raise HTTPException(status_code=404, detail="冷链出库单不存在")

    if not is_order_visible_to_user(db, order, user.role, user.full_name):
        raise PermissionDeniedException("您无权操作此冷链出库单")

    remark = AuditRemark(
        order_id=order_id,
        remark=data.remark,
        created_by=user.full_name,
        created_by_role=user.role
    )

    db.add(remark)
    db.commit()
    db.refresh(remark)

    return AuditRemarkResponse.model_validate(remark)


# ============================================
# Users Routes
# ============================================
@get("/api/users")
async def list_users(request: Request) -> List[UserResponse]:
    user = await get_current_user(request)
    db = next(get_db())

    users = db.query(User).all()
    return [UserResponse.model_validate(u) for u in users]


# ============================================
# Health Check
# ============================================
@get("/api/health")
async def health_check() -> dict:
    return {"status": "ok", "message": "冷链物流仓系统运行正常"}


# ============================================
# Register Router
# ============================================
api_router = Router(
    path="/",
    route_handlers=[
        login, get_me,
        list_orders, get_statistics, get_order_detail,
        create_order, update_order, transition_order, batch_process_orders,
        upload_attachment, add_audit_remark,
        list_users, health_check
    ]
)
