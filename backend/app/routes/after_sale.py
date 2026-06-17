from __future__ import annotations

from datetime import datetime, timedelta
from typing import Optional, List

from litestar import Router, get, post, put, Request
from litestar.exceptions import HTTPException
from sqlalchemy import select, func, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import async_session
from app.models import (
    AfterSaleOrder,
    OrderStatus,
    UserRole,
    AuditTrail,
    User,
    ExceptionType,
)
from app.schemas import (
    AfterSaleOrderCreate,
    AfterSaleOrderUpdate,
    AfterSaleOrderSchema,
    AuditTrailSchema,
    OrderDetailResponse,
    OrderListResponse,
    ActionRequest,
    BatchActionRequest,
    BatchResult,
    BatchResultItem,
)
from app.routes.auth import require_user


def enrich_order(order: AfterSaleOrder) -> AfterSaleOrderSchema:
    schema = AfterSaleOrderSchema.model_validate(order)
    now = datetime.utcnow()
    exception_types: List[str] = []

    if order.deadline_at:
        schema.is_overdue = order.deadline_at < now and order.status not in [
            OrderStatus.ARCHIVED,
            OrderStatus.DRAFT,
        ]
        schema.is_near_deadline = (
            not schema.is_overdue
            and order.deadline_at - now < timedelta(days=1)
            and order.status not in [OrderStatus.ARCHIVED, OrderStatus.DRAFT]
        )
        if schema.is_overdue:
            exception_types.append(ExceptionType.OVERDUE.value)
    else:
        schema.is_overdue = False
        schema.is_near_deadline = False

    if not order.has_customer_service_evidence and order.status not in [
        OrderStatus.DRAFT,
        OrderStatus.ARCHIVED,
    ]:
        exception_types.append(ExceptionType.MISSING_MATERIALS.value)

    if order.status == OrderStatus.RETURNED:
        exception_types.append(ExceptionType.RETURNED.value)

    schema.exception_types = exception_types
    return schema


def check_version(order: AfterSaleOrder, version: Optional[int]) -> None:
    if version is not None and version != order.version:
        raise HTTPException(
            status_code=409,
            detail="并发冲突：该工单已被其他人修改，当前版本号不匹配，请刷新后重试",
        )


def can_edit_order(user: User, order: AfterSaleOrder) -> bool:
    if user.role == UserRole.HEAD_OF_OPERATIONS:
        return order.status in [
            OrderStatus.DRAFT,
            OrderStatus.RETURNED,
            OrderStatus.PENDING_CORRECTION,
        ]
    if user.role == UserRole.FULFILLMENT_SPECIALIST:
        return (
            order.status == OrderStatus.PENDING_PROCESS
            and not order.fulfillment_verified
            and not order.city_manager_confirmed
        )
    if user.role == UserRole.CITY_MANAGER:
        return (
            order.status == OrderStatus.PENDING_PROCESS
            and order.fulfillment_verified
            and not order.city_manager_confirmed
        )
    if user.role == UserRole.AFTER_SALE_REGISTRAR:
        return order.status == OrderStatus.PENDING_CORRECTION
    if user.role == UserRole.AFTER_SALE_SUPERVISOR:
        return (
            order.status == OrderStatus.PENDING_PROCESS
            and order.fulfillment_verified
            and order.city_manager_confirmed
        )
    if user.role == UserRole.PLATFORM_REVIEWER:
        return order.status == OrderStatus.PENDING_REVIEW
    return False


def can_process_batch(user: User, order: AfterSaleOrder) -> bool:
    if user.role == UserRole.AFTER_SALE_SUPERVISOR:
        return (
            order.status == OrderStatus.PENDING_PROCESS
            and order.fulfillment_verified
            and order.city_manager_confirmed
            and order.has_customer_service_evidence
        )
    if user.role == UserRole.PLATFORM_REVIEWER:
        return order.status == OrderStatus.PENDING_REVIEW
    return False


def can_return_batch(user: User, order: AfterSaleOrder) -> bool:
    if user.role == UserRole.AFTER_SALE_SUPERVISOR:
        return (
            order.status == OrderStatus.PENDING_PROCESS
            and order.fulfillment_verified
            and order.city_manager_confirmed
        )
    if user.role == UserRole.PLATFORM_REVIEWER:
        return order.status == OrderStatus.PENDING_REVIEW
    return False


async def add_audit_trail(
    session: AsyncSession,
    order_id: int,
    action: str,
    operator: str,
    operator_role: UserRole,
    remark: str = "",
    from_status: Optional[OrderStatus] = None,
    to_status: Optional[OrderStatus] = None,
) -> None:
    trail = AuditTrail(
        order_id=order_id,
        action=action,
        operator=operator,
        operator_role=operator_role,
        remark=remark,
        from_status=from_status,
        to_status=to_status,
    )
    session.add(trail)


async def update_status_and_audit(
    session: AsyncSession,
    order: AfterSaleOrder,
    new_status: OrderStatus,
    new_handler: str,
    action: str,
    operator_name: str,
    operator_role: UserRole,
    remark: str = "",
    extra_updates: Optional[dict] = None,
) -> None:
    old_status = order.status
    order.status = new_status
    order.current_handler = new_handler
    order.version += 1
    order.updated_at = datetime.utcnow()

    if extra_updates:
        for key, value in extra_updates.items():
            setattr(order, key, value)

    await add_audit_trail(
        session=session,
        order_id=order.id,
        action=action,
        operator=operator_name,
        operator_role=operator_role,
        remark=remark,
        from_status=old_status,
        to_status=new_status,
    )


@get("/")
async def list_orders(
    request: Request,
    status: Optional[str] = None,
    type: Optional[str] = None,
    keyword: Optional[str] = None,
    exception: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> OrderListResponse:
    user = await require_user(request)
    now = datetime.utcnow()

    async with async_session() as session:
        query = select(AfterSaleOrder)

        if status:
            query = query.where(AfterSaleOrder.status == status)
        if type:
            query = query.where(AfterSaleOrder.type == type)
        if keyword:
            like = f"%{keyword}%"
            query = query.where(
                or_(
                    AfterSaleOrder.order_no.like(like),
                    AfterSaleOrder.title.like(like),
                    AfterSaleOrder.customer_name.like(like),
                    AfterSaleOrder.community_name.like(like),
                )
            )

        if user.role == UserRole.HEAD_OF_OPERATIONS:
            query = query.where(
                AfterSaleOrder.created_by == user.name,
                AfterSaleOrder.status.in_([
                    OrderStatus.DRAFT,
                    OrderStatus.RETURNED,
                    OrderStatus.PENDING_CORRECTION,
                ])
            )
        elif user.role == UserRole.AFTER_SALE_REGISTRAR:
            query = query.where(AfterSaleOrder.status == OrderStatus.PENDING_CORRECTION)
        elif user.role == UserRole.AFTER_SALE_SUPERVISOR:
            query = query.where(
                AfterSaleOrder.status == OrderStatus.PENDING_PROCESS,
                AfterSaleOrder.fulfillment_verified.is_(True),
                AfterSaleOrder.city_manager_confirmed.is_(True),
            )
        elif user.role == UserRole.PLATFORM_REVIEWER:
            query = query.where(
                AfterSaleOrder.status.in_([OrderStatus.PENDING_REVIEW, OrderStatus.ARCHIVED])
            )
        elif user.role == UserRole.FULFILLMENT_SPECIALIST:
            query = query.where(
                AfterSaleOrder.status == OrderStatus.PENDING_PROCESS,
                AfterSaleOrder.fulfillment_verified.is_(False),
                AfterSaleOrder.city_manager_confirmed.is_(False),
            )
        elif user.role == UserRole.CITY_MANAGER:
            query = query.where(
                AfterSaleOrder.status == OrderStatus.PENDING_PROCESS,
                AfterSaleOrder.fulfillment_verified.is_(True),
                AfterSaleOrder.city_manager_confirmed.is_(False),
            )

        if exception == ExceptionType.MISSING_MATERIALS.value:
            query = query.where(
                AfterSaleOrder.has_customer_service_evidence.is_(False),
                AfterSaleOrder.status.not_in([OrderStatus.DRAFT, OrderStatus.ARCHIVED]),
            )
        elif exception == ExceptionType.OVERDUE.value:
            query = query.where(
                AfterSaleOrder.deadline_at.isnot(None),
                AfterSaleOrder.deadline_at < now,
                AfterSaleOrder.status.not_in([OrderStatus.DRAFT, OrderStatus.ARCHIVED]),
            )
        elif exception == ExceptionType.RETURNED.value:
            query = query.where(AfterSaleOrder.status == OrderStatus.RETURNED)

        count_query = select(func.count()).select_from(query.subquery())
        total_result = await session.execute(count_query)
        total = total_result.scalar_one()

        query = query.order_by(AfterSaleOrder.created_at.desc())
        query = query.offset((page - 1) * page_size).limit(page_size)

        result = await session.execute(query)
        orders = result.scalars().all()

        enriched = [enrich_order(o) for o in orders]

        overdue_count = sum(1 for o in enriched if o.is_overdue)
        near_count = sum(1 for o in enriched if o.is_near_deadline)

        return OrderListResponse(
            items=enriched,
            total=total,
            overdue_count=overdue_count,
            near_deadline_count=near_count,
        )


@get("/{order_id:int}")
async def get_order_detail(request: Request, order_id: int) -> OrderDetailResponse:
    _ = await require_user(request)

    async with async_session() as session:
        result = await session.execute(
            select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="工单不存在")

        trails_result = await session.execute(
            select(AuditTrail)
            .where(AuditTrail.order_id == order_id)
            .order_by(AuditTrail.created_at.desc())
        )
        trails = trails_result.scalars().all()

        return OrderDetailResponse(
            order=enrich_order(order),
            audit_trails=[AuditTrailSchema.model_validate(t) for t in trails],
        )


@post("/")
async def create_order(
    request: Request, data: AfterSaleOrderCreate
) -> AfterSaleOrderSchema:
    user = await require_user(request)

    async with async_session() as session:
        max_no_result = await session.execute(
            select(func.max(AfterSaleOrder.order_no))
        )
        max_no = max_no_result.scalar_one() or "AS2026060000"
        num = int(max_no[2:]) + 1
        new_no = f"AS{num:08d}"

        order = AfterSaleOrder(
            order_no=new_no,
            title=data.title,
            type=data.type,
            status=OrderStatus.DRAFT,
            community_name=data.community_name,
            group_leader=data.group_leader,
            customer_name=data.customer_name,
            customer_phone=data.customer_phone,
            amount=data.amount,
            description=data.description,
            has_customer_service_evidence=data.has_customer_service_evidence,
            customer_service_note=data.customer_service_note,
            missing_materials_reason=data.missing_materials_reason,
            current_handler=user.name,
            created_by=user.name,
            deadline_at=data.deadline_at,
        )
        session.add(order)
        await session.flush()

        await add_audit_trail(
            session=session,
            order_id=order.id,
            action="创建工单",
            operator=user.name,
            operator_role=user.role,
            remark="新建售后工单",
            to_status=OrderStatus.DRAFT,
        )

        await session.commit()
        await session.refresh(order)
        return enrich_order(order)


@put("/{order_id:int}")
async def update_order(
    request: Request, order_id: int, data: AfterSaleOrderUpdate
) -> AfterSaleOrderSchema:
    user = await require_user(request)

    async with async_session() as session:
        result = await session.execute(
            select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="工单不存在")

        check_version(order, data.version)

        if not can_edit_order(user, order):
            raise HTTPException(status_code=403, detail="您没有权限编辑此工单")

        update_data = data.model_dump(exclude_unset=True)
        update_data.pop("version", None)

        for field, value in update_data.items():
            if hasattr(order, field):
                setattr(order, field, value)

        order.version += 1
        order.updated_at = datetime.utcnow()

        await add_audit_trail(
            session=session,
            order_id=order.id,
            action="更新信息",
            operator=user.name,
            operator_role=user.role,
            remark="更新工单信息",
        )

        await session.commit()
        await session.refresh(order)
        return enrich_order(order)


@post("/{order_id:int}/submit")
async def submit_order(
    request: Request, order_id: int, data: ActionRequest
) -> AfterSaleOrderSchema:
    user = await require_user(request)
    if user.role != UserRole.HEAD_OF_OPERATIONS:
        raise HTTPException(status_code=403, detail="只有团长运营可以提交工单")

    async with async_session() as session:
        result = await session.execute(
            select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="工单不存在")

        check_version(order, data.version)

        if order.status not in [
            OrderStatus.DRAFT,
            OrderStatus.RETURNED,
            OrderStatus.PENDING_CORRECTION,
        ]:
            raise HTTPException(status_code=400, detail="当前状态不支持提交")

        extra = {}
        if not order.deadline_at:
            extra["deadline_at"] = datetime.utcnow() + timedelta(days=3)

        await update_status_and_audit(
            session=session,
            order=order,
            new_status=OrderStatus.PENDING_PROCESS,
            new_handler="履约专员",
            action="提交审核",
            operator_name=user.name,
            operator_role=user.role,
            remark=data.remark or "团长运营提交售后工单",
            extra_updates=extra,
        )

        await session.commit()
        await session.refresh(order)
        return enrich_order(order)


@post("/{order_id:int}/verify-fulfillment")
async def verify_fulfillment(
    request: Request, order_id: int, data: ActionRequest
) -> AfterSaleOrderSchema:
    user = await require_user(request)
    if user.role != UserRole.FULFILLMENT_SPECIALIST:
        raise HTTPException(status_code=403, detail="只有履约专员可以核验")

    async with async_session() as session:
        result = await session.execute(
            select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="工单不存在")

        check_version(order, data.version)

        if order.status != OrderStatus.PENDING_PROCESS:
            raise HTTPException(status_code=400, detail="当前状态不支持此操作")
        if order.fulfillment_verified:
            raise HTTPException(status_code=400, detail="已核验过，请勿重复操作")

        order.fulfillment_verified = True
        order.current_handler = "城市经理"
        order.version += 1
        order.updated_at = datetime.utcnow()

        await add_audit_trail(
            session=session,
            order_id=order.id,
            action="履约专员核验",
            operator=user.name,
            operator_role=user.role,
            remark=data.remark or "履约专员核验通过",
        )

        await session.commit()
        await session.refresh(order)
        return enrich_order(order)


@post("/{order_id:int}/city-confirm")
async def city_manager_confirm(
    request: Request, order_id: int, data: ActionRequest
) -> AfterSaleOrderSchema:
    user = await require_user(request)
    if user.role != UserRole.CITY_MANAGER:
        raise HTTPException(status_code=403, detail="只有城市经理可以确认")

    async with async_session() as session:
        result = await session.execute(
            select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="工单不存在")

        check_version(order, data.version)

        if order.status != OrderStatus.PENDING_PROCESS or not order.fulfillment_verified:
            raise HTTPException(status_code=400, detail="当前状态不支持此操作")
        if order.city_manager_confirmed:
            raise HTTPException(status_code=400, detail="已确认过，请勿重复操作")

        order.city_manager_confirmed = True
        order.current_handler = "售后审核主管"
        order.version += 1
        order.updated_at = datetime.utcnow()

        await add_audit_trail(
            session=session,
            order_id=order.id,
            action="城市经理确认",
            operator=user.name,
            operator_role=user.role,
            remark=data.remark or "城市经理确认通过",
        )

        await session.commit()
        await session.refresh(order)
        return enrich_order(order)


@post("/{order_id:int}/process")
async def process_order(
    request: Request, order_id: int, data: ActionRequest
) -> AfterSaleOrderSchema:
    user = await require_user(request)

    async with async_session() as session:
        result = await session.execute(
            select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="工单不存在")

        check_version(order, data.version)

        if user.role == UserRole.AFTER_SALE_SUPERVISOR:
            if order.status != OrderStatus.PENDING_PROCESS or not order.city_manager_confirmed:
                raise HTTPException(status_code=400, detail="当前状态不支持办理操作")

            if not order.has_customer_service_evidence:
                raise HTTPException(
                    status_code=400,
                    detail="缺少客服回访证据，无法办理。请先退回补正，补充客服回访记录后再办理。",
                )

            await update_status_and_audit(
                session=session,
                order=order,
                new_status=OrderStatus.PENDING_REVIEW,
                new_handler="平台复核负责人",
                action="办理完成",
                operator_name=user.name,
                operator_role=user.role,
                remark=data.remark or "售后审核主管办理完成",
            )
        elif user.role == UserRole.AFTER_SALE_REGISTRAR:
            if order.status != OrderStatus.PENDING_CORRECTION:
                raise HTTPException(status_code=400, detail="当前状态不支持补正操作")

            await update_status_and_audit(
                session=session,
                order=order,
                new_status=OrderStatus.PENDING_PROCESS,
                new_handler="售后审核主管",
                action="补正完成",
                operator_name=user.name,
                operator_role=user.role,
                remark=data.remark or "补正材料已补充完成",
            )
        else:
            raise HTTPException(status_code=403, detail="您没有权限执行此操作")

        await session.commit()
        await session.refresh(order)
        return enrich_order(order)


@post("/{order_id:int}/return")
async def return_order(
    request: Request, order_id: int, data: ActionRequest
) -> AfterSaleOrderSchema:
    user = await require_user(request)

    async with async_session() as session:
        result = await session.execute(
            select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="工单不存在")

        check_version(order, data.version)

        if user.role == UserRole.AFTER_SALE_SUPERVISOR:
            if order.status != OrderStatus.PENDING_PROCESS or not order.city_manager_confirmed:
                raise HTTPException(status_code=400, detail="当前状态不支持退回操作")

            missing_reason = data.missing_reason or "材料不完整，请补充"
            await update_status_and_audit(
                session=session,
                order=order,
                new_status=OrderStatus.PENDING_CORRECTION,
                new_handler="售后登记员",
                action="退回补正",
                operator_name=user.name,
                operator_role=user.role,
                remark=data.remark or missing_reason,
                extra_updates={"missing_materials_reason": missing_reason},
            )
        elif user.role == UserRole.PLATFORM_REVIEWER:
            if order.status != OrderStatus.PENDING_REVIEW:
                raise HTTPException(status_code=400, detail="当前状态不支持退回操作")

            await update_status_and_audit(
                session=session,
                order=order,
                new_status=OrderStatus.RETURNED,
                new_handler="团长运营",
                action="复核退回",
                operator_name=user.name,
                operator_role=user.role,
                remark=data.remark or "复核不通过，退回",
            )
        else:
            raise HTTPException(status_code=403, detail="您没有权限执行此操作")

        await session.commit()
        await session.refresh(order)
        return enrich_order(order)


@post("/{order_id:int}/archive")
async def archive_order(
    request: Request, order_id: int, data: ActionRequest
) -> AfterSaleOrderSchema:
    user = await require_user(request)
    if user.role != UserRole.PLATFORM_REVIEWER:
        raise HTTPException(status_code=403, detail="只有平台复核负责人可以归档")

    async with async_session() as session:
        result = await session.execute(
            select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="工单不存在")

        check_version(order, data.version)

        if order.status != OrderStatus.PENDING_REVIEW:
            raise HTTPException(status_code=400, detail="只有待复核的工单可以归档")

        await update_status_and_audit(
            session=session,
            order=order,
            new_status=OrderStatus.ARCHIVED,
            new_handler="",
            action="归档",
            operator_name=user.name,
            operator_role=user.role,
            remark=data.remark or "复核通过，已归档",
        )

        await session.commit()
        await session.refresh(order)
        return enrich_order(order)


@post("/batch/process")
async def batch_process(request: Request, data: BatchActionRequest) -> BatchResult:
    user = await require_user(request)
    result = BatchResult()
    items = data.get_items()

    async with async_session() as session:
        for item in items:
            detail = BatchResultItem(id=item.id)
            try:
                order_result = await session.execute(
                    select(AfterSaleOrder).where(AfterSaleOrder.id == item.id)
                )
                order = order_result.scalar_one_or_none()
                if not order:
                    detail.success = False
                    detail.error_type = "not_found"
                    detail.error_message = "工单不存在"
                    result.failed_ids.append(item.id)
                    result.errors.append({"id": item.id, "error": detail.error_message})
                    result.details.append(detail)
                    continue

                detail.order_no = order.order_no

                try:
                    check_version(order, item.version)
                except HTTPException as e:
                    if e.status_code == 409:
                        await add_audit_trail(
                            session=session,
                            order_id=order.id,
                            action="批量办理-并发冲突",
                            operator=user.name,
                            operator_role=user.role,
                            remark=f"版本号不匹配，期望 v{order.version}，传入 v{item.version}",
                            from_status=order.status,
                            to_status=order.status,
                        )
                        detail.success = False
                        detail.error_type = "conflict"
                        detail.error_message = "并发冲突：版本号不匹配"
                        result.failed_ids.append(item.id)
                        result.errors.append({"id": item.id, "error": detail.error_message})
                        result.details.append(detail)
                        continue
                    raise

                if not can_process_batch(user, order):
                    await add_audit_trail(
                        session=session,
                        order_id=order.id,
                        action="批量办理-失败",
                        operator=user.name,
                        operator_role=user.role,
                        remark="状态或权限不满足办理条件",
                        from_status=order.status,
                        to_status=order.status,
                    )
                    detail.success = False
                    detail.error_type = "permission"
                    detail.error_message = "状态不支持办理或缺少材料"
                    result.failed_ids.append(item.id)
                    result.errors.append({"id": item.id, "error": detail.error_message})
                    result.details.append(detail)
                    continue

                if user.role == UserRole.AFTER_SALE_SUPERVISOR:
                    await update_status_and_audit(
                        session,
                        order,
                        OrderStatus.PENDING_REVIEW,
                        "平台复核负责人",
                        "批量办理",
                        user.name,
                        user.role,
                        data.remark or "批量办理通过",
                    )
                    detail.success = True
                    result.success_ids.append(item.id)
                elif user.role == UserRole.PLATFORM_REVIEWER:
                    await update_status_and_audit(
                        session,
                        order,
                        OrderStatus.ARCHIVED,
                        "",
                        "批量归档",
                        user.name,
                        user.role,
                        data.remark or "批量归档",
                    )
                    detail.success = True
                    result.success_ids.append(item.id)
                else:
                    detail.success = False
                    detail.error_type = "permission"
                    detail.error_message = "无权限操作"
                    result.failed_ids.append(item.id)
                    result.errors.append({"id": item.id, "error": detail.error_message})

                result.details.append(detail)
            except Exception as e:
                detail.success = False
                detail.error_type = "error"
                detail.error_message = str(e)
                result.failed_ids.append(item.id)
                result.errors.append({"id": item.id, "error": str(e)})
                result.details.append(detail)

        await session.commit()

    return result


@post("/batch/return")
async def batch_return(request: Request, data: BatchActionRequest) -> BatchResult:
    user = await require_user(request)
    result = BatchResult()
    items = data.get_items()

    async with async_session() as session:
        for item in items:
            detail = BatchResultItem(id=item.id)
            try:
                order_result = await session.execute(
                    select(AfterSaleOrder).where(AfterSaleOrder.id == item.id)
                )
                order = order_result.scalar_one_or_none()
                if not order:
                    detail.success = False
                    detail.error_type = "not_found"
                    detail.error_message = "工单不存在"
                    result.failed_ids.append(item.id)
                    result.errors.append({"id": item.id, "error": detail.error_message})
                    result.details.append(detail)
                    continue

                detail.order_no = order.order_no

                try:
                    check_version(order, item.version)
                except HTTPException as e:
                    if e.status_code == 409:
                        await add_audit_trail(
                            session=session,
                            order_id=order.id,
                            action="批量退回-并发冲突",
                            operator=user.name,
                            operator_role=user.role,
                            remark=f"版本号不匹配，期望 v{order.version}，传入 v{item.version}",
                            from_status=order.status,
                            to_status=order.status,
                        )
                        detail.success = False
                        detail.error_type = "conflict"
                        detail.error_message = "并发冲突：版本号不匹配"
                        result.failed_ids.append(item.id)
                        result.errors.append({"id": item.id, "error": detail.error_message})
                        result.details.append(detail)
                        continue
                    raise

                if not can_return_batch(user, order):
                    await add_audit_trail(
                        session=session,
                        order_id=order.id,
                        action="批量退回-失败",
                        operator=user.name,
                        operator_role=user.role,
                        remark="状态或权限不满足退回条件",
                        from_status=order.status,
                        to_status=order.status,
                    )
                    detail.success = False
                    detail.error_type = "permission"
                    detail.error_message = "状态不支持退回"
                    result.failed_ids.append(item.id)
                    result.errors.append({"id": item.id, "error": detail.error_message})
                    result.details.append(detail)
                    continue

                missing_reason = data.missing_reason or "材料不完整"
                if user.role == UserRole.AFTER_SALE_SUPERVISOR:
                    await update_status_and_audit(
                        session,
                        order,
                        OrderStatus.PENDING_CORRECTION,
                        "售后登记员",
                        "批量退回补正",
                        user.name,
                        user.role,
                        data.remark or missing_reason,
                        {"missing_materials_reason": missing_reason},
                    )
                    detail.success = True
                    result.success_ids.append(item.id)
                elif user.role == UserRole.PLATFORM_REVIEWER:
                    await update_status_and_audit(
                        session,
                        order,
                        OrderStatus.RETURNED,
                        "团长运营",
                        "批量复核退回",
                        user.name,
                        user.role,
                        data.remark or "复核不通过，退回",
                    )
                    detail.success = True
                    result.success_ids.append(item.id)
                else:
                    detail.success = False
                    detail.error_type = "permission"
                    detail.error_message = "无权限操作"
                    result.failed_ids.append(item.id)
                    result.errors.append({"id": item.id, "error": detail.error_message})

                result.details.append(detail)
            except Exception as e:
                detail.success = False
                detail.error_type = "error"
                detail.error_message = str(e)
                result.failed_ids.append(item.id)
                result.errors.append({"id": item.id, "error": str(e)})
                result.details.append(detail)

        await session.commit()

    return result


after_sale_router = Router(
    path="/api/after-sale",
    route_handlers=[
        list_orders,
        get_order_detail,
        create_order,
        update_order,
        submit_order,
        verify_fulfillment,
        city_manager_confirm,
        process_order,
        return_order,
        archive_order,
        batch_process,
        batch_return,
    ],
)
