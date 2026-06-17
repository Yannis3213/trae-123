from __future__ import annotations

from datetime import datetime, timedelta
from typing import Optional, List
from enum import Enum

from litestar import Router, get, post, put, patch, delete, Request
from litestar.exceptions import HTTPException
from litestar.params import Parameter
from sqlalchemy import select, func, and_, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import async_session
from app.models import (
    AfterSaleOrder,
    OrderStatus,
    AfterSaleType,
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


def can_view_order(user: User, order: AfterSaleOrder) -> bool:
    return True


def can_edit_order(user: User, order: AfterSaleOrder) -> bool:
    if user.role == UserRole.HEAD_OF_OPERATIONS:
        return order.status in [OrderStatus.DRAFT, OrderStatus.RETURNED, OrderStatus.PENDING_CORRECTION]
    if user.role == UserRole.FULFILLMENT_SPECIALIST:
        return order.status == OrderStatus.PENDING_PROCESS and not order.fulfillment_verified
    if user.role == UserRole.CITY_MANAGER:
        return order.status == OrderStatus.PENDING_PROCESS and order.fulfillment_verified and not order.city_manager_confirmed
    if user.role == UserRole.AFTER_SALE_REGISTRAR:
        return order.status == OrderStatus.PENDING_CORRECTION
    if user.role == UserRole.AFTER_SALE_SUPERVISOR:
        return order.status == OrderStatus.PENDING_PROCESS and order.city_manager_confirmed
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


@get("/")
async def list_orders(
    request: Request,
    status: Optional[str] = Parameter(default=None),
    type: Optional[str] = Parameter(default=None),
    keyword: Optional[str] = Parameter(default=None),
    exception: Optional[str] = Parameter(default=None),
    page: int = Parameter(default=1),
    page_size: int = Parameter(default=20),
) -> OrderListResponse:
    user = await require_user(request)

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
                or_(
                    AfterSaleOrder.created_by == user.name,
                    AfterSaleOrder.status == OrderStatus.DRAFT,
                )
            )
        elif user.role == UserRole.AFTER_SALE_REGISTRAR:
            query = query.where(
                AfterSaleOrder.status.in_([OrderStatus.PENDING_CORRECTION])
            )
        elif user.role == UserRole.AFTER_SALE_SUPERVISOR:
            query = query.where(
                AfterSaleOrder.status.in_([OrderStatus.PENDING_PROCESS])
            )
        elif user.role == UserRole.PLATFORM_REVIEWER:
            query = query.where(
                AfterSaleOrder.status.in_([OrderStatus.PENDING_REVIEW, OrderStatus.ARCHIVED])
            )
        elif user.role == UserRole.FULFILLMENT_SPECIALIST:
            query = query.where(AfterSaleOrder.status == OrderStatus.PENDING_PROCESS)
        elif user.role == UserRole.CITY_MANAGER:
            query = query.where(AfterSaleOrder.status == OrderStatus.PENDING_PROCESS)

        count_query = select(func.count()).select_from(query.subquery())
        total_result = await session.execute(count_query)
        total = total_result.scalar_one()

        query = query.order_by(AfterSaleOrder.created_at.desc())
        query = query.offset((page - 1) * page_size).limit(page_size)

        result = await session.execute(query)
        orders = result.scalars().all()

        enriched = [enrich_order(o) for o in orders]

        if exception:
            enriched = [o for o in enriched if exception in o.exception_types]
            total = len(enriched)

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
    user = await require_user(request)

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
async def create_order(request: Request, data: AfterSaleOrderCreate) -> AfterSaleOrderSchema:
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

        if data.version is not None and data.version != order.version:
            raise HTTPException(status_code=409, detail="版本冲突，该工单已被其他人修改，请刷新后重试")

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
async def submit_order(request: Request, order_id: int, data: ActionRequest) -> AfterSaleOrderSchema:
    user = await require_user(request)

    async with async_session() as session:
        result = await session.execute(
            select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="工单不存在")

        if data.remark and data.version is not None and data.version != order.version:
            raise HTTPException(status_code=409, detail="版本冲突")

        if user.role == UserRole.HEAD_OF_OPERATIONS and order.status in [
            OrderStatus.DRAFT,
            OrderStatus.RETURNED,
            OrderStatus.PENDING_CORRECTION,
        ]:
            old_status = order.status
            order.status = OrderStatus.PENDING_PROCESS
            order.current_handler = "履约专员"
            order.version += 1
            if not order.deadline_at:
                order.deadline_at = datetime.utcnow() + timedelta(days=3)

            await add_audit_trail(
                session=session,
                order_id=order.id,
                action="提交审核",
                operator=user.name,
                operator_role=user.role,
                remark=data.remark or "团长运营提交售后工单",
                from_status=old_status,
                to_status=OrderStatus.PENDING_PROCESS,
            )
        else:
            raise HTTPException(status_code=403, detail="您没有权限提交此工单")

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
        if order.status != OrderStatus.PENDING_PROCESS:
            raise HTTPException(status_code=400, detail="当前状态不支持此操作")
        if order.fulfillment_verified:
            raise HTTPException(status_code=400, detail="已核验过")

        order.fulfillment_verified = True
        order.current_handler = "城市经理"
        order.version += 1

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
        if order.status != OrderStatus.PENDING_PROCESS or not order.fulfillment_verified:
            raise HTTPException(status_code=400, detail="当前状态不支持此操作")
        if order.city_manager_confirmed:
            raise HTTPException(status_code=400, detail="已确认过")

        order.city_manager_confirmed = True
        order.current_handler = "售后审核主管"
        order.version += 1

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
async def process_order(request: Request, order_id: int, data: ActionRequest) -> AfterSaleOrderSchema:
    user = await require_user(request)

    async with async_session() as session:
        result = await session.execute(
            select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="工单不存在")

        if user.role == UserRole.AFTER_SALE_SUPERVISOR and order.status == OrderStatus.PENDING_PROCESS:
            if not order.has_customer_service_evidence:
                raise HTTPException(
                    status_code=400,
                    detail="缺少客服回访证据，无法办理。请先退回补正或补充客服回访记录。",
                )

            old_status = order.status
            order.status = OrderStatus.PENDING_REVIEW
            order.current_handler = "平台复核负责人"
            order.version += 1

            await add_audit_trail(
                session=session,
                order_id=order.id,
                action="办理完成",
                operator=user.name,
                operator_role=user.role,
                remark=data.remark or "售后审核主管办理完成",
                from_status=old_status,
                to_status=OrderStatus.PENDING_REVIEW,
            )
        elif user.role == UserRole.AFTER_SALE_REGISTRAR and order.status == OrderStatus.PENDING_CORRECTION:
            old_status = order.status
            order.status = OrderStatus.PENDING_PROCESS
            order.current_handler = "售后审核主管"
            order.version += 1

            await add_audit_trail(
                session=session,
                order_id=order.id,
                action="补正完成",
                operator=user.name,
                operator_role=user.role,
                remark=data.remark or "补正材料已补充",
                from_status=old_status,
                to_status=OrderStatus.PENDING_PROCESS,
            )
        else:
            raise HTTPException(status_code=403, detail="您没有权限执行此操作")

        await session.commit()
        await session.refresh(order)
        return enrich_order(order)


@post("/{order_id:int}/return")
async def return_order(request: Request, order_id: int, data: ActionRequest) -> AfterSaleOrderSchema:
    user = await require_user(request)

    async with async_session() as session:
        result = await session.execute(
            select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
        )
        order = result.scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="工单不存在")

        old_status = order.status

        if user.role == UserRole.AFTER_SALE_SUPERVISOR and order.status == OrderStatus.PENDING_PROCESS:
            order.status = OrderStatus.PENDING_CORRECTION
            order.current_handler = "售后登记员"
            order.missing_materials_reason = data.missing_reason or "材料不完整，请补充"
            order.version += 1

            await add_audit_trail(
                session=session,
                order_id=order.id,
                action="退回补正",
                operator=user.name,
                operator_role=user.role,
                remark=data.remark or data.missing_reason or "材料不完整，退回补正",
                from_status=old_status,
                to_status=OrderStatus.PENDING_CORRECTION,
            )
        elif user.role == UserRole.PLATFORM_REVIEWER and order.status == OrderStatus.PENDING_REVIEW:
            order.status = OrderStatus.RETURNED
            order.current_handler = "团长运营"
            order.version += 1

            await add_audit_trail(
                session=session,
                order_id=order.id,
                action="复核退回",
                operator=user.name,
                operator_role=user.role,
                remark=data.remark or "复核不通过，退回",
                from_status=old_status,
                to_status=OrderStatus.RETURNED,
            )
        else:
            raise HTTPException(status_code=403, detail="您没有权限执行此操作")

        await session.commit()
        await session.refresh(order)
        return enrich_order(order)


@post("/{order_id:int}/archive")
async def archive_order(request: Request, order_id: int, data: ActionRequest) -> AfterSaleOrderSchema:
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
        if order.status != OrderStatus.PENDING_REVIEW:
            raise HTTPException(status_code=400, detail="只有待复核的工单可以归档")

        old_status = order.status
        order.status = OrderStatus.ARCHIVED
        order.current_handler = ""
        order.version += 1

        await add_audit_trail(
            session=session,
            order_id=order.id,
            action="归档",
            operator=user.name,
            operator_role=user.role,
            remark=data.remark or "复核通过，已归档",
            from_status=old_status,
            to_status=OrderStatus.ARCHIVED,
        )

        await session.commit()
        await session.refresh(order)
        return enrich_order(order)


@post("/batch/process")
async def batch_process(request: Request, data: BatchActionRequest) -> BatchResult:
    user = await require_user(request)
    result = BatchResult()

    async with async_session() as session:
        for order_id in data.ids:
            try:
                order_result = await session.execute(
                    select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
                )
                order = order_result.scalar_one_or_none()
                if not order:
                    result.failed_ids.append(order_id)
                    result.errors.append({"id": order_id, "error": "工单不存在"})
                    continue

                if user.role == UserRole.AFTER_SALE_SUPERVISOR and order.status == OrderStatus.PENDING_PROCESS:
                    if not order.has_customer_service_evidence:
                        result.failed_ids.append(order_id)
                        result.errors.append({"id": order_id, "error": "缺少客服回访证据"})
                        continue

                    order.status = OrderStatus.PENDING_REVIEW
                    order.current_handler = "平台复核负责人"
                    order.version += 1
                    await add_audit_trail(
                        session, order.id, "批量办理", user.name, user.role,
                        data.remark or "批量办理通过", OrderStatus.PENDING_PROCESS, OrderStatus.PENDING_REVIEW
                    )
                    result.success_ids.append(order_id)
                elif user.role == UserRole.PLATFORM_REVIEWER and order.status == OrderStatus.PENDING_REVIEW:
                    order.status = OrderStatus.ARCHIVED
                    order.current_handler = ""
                    order.version += 1
                    await add_audit_trail(
                        session, order.id, "批量归档", user.name, user.role,
                        data.remark or "批量归档", OrderStatus.PENDING_REVIEW, OrderStatus.ARCHIVED
                    )
                    result.success_ids.append(order_id)
                else:
                    result.failed_ids.append(order_id)
                    result.errors.append({"id": order_id, "error": "状态不支持此操作"})
            except Exception as e:
                result.failed_ids.append(order_id)
                result.errors.append({"id": order_id, "error": str(e)})

        await session.commit()

    return result


@post("/batch/return")
async def batch_return(request: Request, data: BatchActionRequest) -> BatchResult:
    user = await require_user(request)
    result = BatchResult()

    async with async_session() as session:
        for order_id in data.ids:
            try:
                order_result = await session.execute(
                    select(AfterSaleOrder).where(AfterSaleOrder.id == order_id)
                )
                order = order_result.scalar_one_or_none()
                if not order:
                    result.failed_ids.append(order_id)
                    result.errors.append({"id": order_id, "error": "工单不存在"})
                    continue

                if user.role == UserRole.AFTER_SALE_SUPERVISOR and order.status == OrderStatus.PENDING_PROCESS:
                    order.status = OrderStatus.PENDING_CORRECTION
                    order.current_handler = "售后登记员"
                    order.missing_materials_reason = data.missing_reason or "材料不完整"
                    order.version += 1
                    await add_audit_trail(
                        session, order.id, "批量退回补正", user.name, user.role,
                        data.remark or data.missing_reason or "批量退回",
                        OrderStatus.PENDING_PROCESS, OrderStatus.PENDING_CORRECTION
                    )
                    result.success_ids.append(order_id)
                else:
                    result.failed_ids.append(order_id)
                    result.errors.append({"id": order_id, "error": "状态不支持此操作"})
            except Exception as e:
                result.failed_ids.append(order_id)
                result.errors.append({"id": order_id, "error": str(e)})

        await session.commit()

    return result


after_sale_router = Router(path="/api/after-sale", route_handlers=[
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
])
