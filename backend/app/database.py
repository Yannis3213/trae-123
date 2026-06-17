from __future__ import annotations

from datetime import datetime, timedelta
from typing import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker

from app.config import DATABASE_URL
from app.models import (
    Base,
    User,
    UserRole,
    AfterSaleOrder,
    OrderStatus,
    AfterSaleType,
    AuditTrail,
)

engine = create_async_engine(DATABASE_URL, echo=False)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    async with async_session() as session:
        yield session


async def init_db() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with async_session() as session:
        from sqlalchemy import select

        result = await session.execute(select(User).limit(1))
        user_exists = result.scalar_one_or_none()

        if not user_exists:
            demo_users = [
                User(username="tuanzhang", name="张团长", role=UserRole.HEAD_OF_OPERATIONS),
                User(username="lvyue", name="李履约", role=UserRole.FULFILLMENT_SPECIALIST),
                User(username="chengshi", name="王城市", role=UserRole.CITY_MANAGER),
                User(username="dengji", name="赵登记", role=UserRole.AFTER_SALE_REGISTRAR),
                User(username="shenhe", name="钱审核", role=UserRole.AFTER_SALE_SUPERVISOR),
                User(username="fuhe", name="孙复核", role=UserRole.PLATFORM_REVIEWER),
            ]
            session.add_all(demo_users)
            await session.flush()

            now = datetime.utcnow()
            demo_orders = [
                AfterSaleOrder(
                    order_no="AS2026060001",
                    title="进口牛奶缺货替换申请",
                    type=AfterSaleType.OUT_OF_STOCK_REPLACE,
                    status=OrderStatus.PENDING_CORRECTION,
                    community_name="阳光花园小区",
                    group_leader="张团长",
                    customer_name="刘女士",
                    customer_phone="13800138001",
                    amount="128.50",
                    description="进口牛奶缺货，申请替换为国产牛奶",
                    has_customer_service_evidence=False,
                    missing_materials_reason="缺少客服回访记录截图，需补充客户确认替换的通话证据",
                    current_handler="赵登记",
                    created_by="张团长",
                    created_at=now - timedelta(days=3),
                    deadline_at=now + timedelta(days=2),
                    version=3,
                ),
                AfterSaleOrder(
                    order_no="AS2026060002",
                    title="西瓜质量问题退款",
                    type=AfterSaleType.REFUND,
                    status=OrderStatus.PENDING_PROCESS,
                    community_name="幸福里社区",
                    group_leader="张团长",
                    customer_name="陈先生",
                    customer_phone="13800138002",
                    amount="88.00",
                    description="西瓜不熟，申请全额退款",
                    has_customer_service_evidence=True,
                    customer_service_note="客服已电话回访确认，客户提供了照片证据",
                    current_handler="钱审核",
                    created_by="张团长",
                    created_at=now - timedelta(days=5),
                    deadline_at=now + timedelta(hours=8),
                    fulfillment_verified=True,
                    city_manager_confirmed=True,
                    version=4,
                ),
                AfterSaleOrder(
                    order_no="AS2026060003",
                    title="配送延迟客服回访",
                    type=AfterSaleType.CUSTOMER_SERVICE_FOLLOWUP,
                    status=OrderStatus.PENDING_REVIEW,
                    community_name="金色家园",
                    group_leader="李团长",
                    customer_name="周女士",
                    customer_phone="13800138003",
                    amount="0",
                    description="配送延迟2小时，需要客服回访安抚客户",
                    has_customer_service_evidence=True,
                    customer_service_note="已完成回访，客户表示理解，已赠送10元优惠券",
                    current_handler="孙复核",
                    created_by="张团长",
                    created_at=now - timedelta(days=10),
                    deadline_at=now - timedelta(days=1),
                    fulfillment_verified=True,
                    city_manager_confirmed=True,
                    version=5,
                ),
                AfterSaleOrder(
                    order_no="AS2026060004",
                    title="零食组合装退款申请",
                    type=AfterSaleType.REFUND,
                    status=OrderStatus.RETURNED,
                    community_name="翠苑小区",
                    group_leader="王团长",
                    customer_name="吴先生",
                    customer_phone="13800138004",
                    amount="156.00",
                    description="零食临期，申请全额退款",
                    has_customer_service_evidence=False,
                    missing_materials_reason="缺少商品生产日期照片和包装完整照片",
                    current_handler="张团长",
                    created_by="张团长",
                    created_at=now - timedelta(days=8),
                    deadline_at=now - timedelta(days=2),
                    fulfillment_verified=True,
                    city_manager_confirmed=False,
                    version=4,
                ),
                AfterSaleOrder(
                    order_no="AS2026060005",
                    title="生菜替换油麦菜",
                    type=AfterSaleType.OUT_OF_STOCK_REPLACE,
                    status=OrderStatus.DRAFT,
                    community_name="梅园社区",
                    group_leader="赵团长",
                    customer_name="郑女士",
                    customer_phone="13800138005",
                    amount="68.00",
                    description="生菜缺货，替换为油麦菜",
                    has_customer_service_evidence=False,
                    current_handler="张团长",
                    created_by="张团长",
                    created_at=now - timedelta(hours=5),
                    deadline_at=None,
                    version=1,
                ),
                AfterSaleOrder(
                    order_no="AS2026060006",
                    title="鸡蛋破损部分退款",
                    type=AfterSaleType.REFUND,
                    status=OrderStatus.ARCHIVED,
                    community_name="兰苑小区",
                    group_leader="钱团长",
                    customer_name="冯先生",
                    customer_phone="13800138006",
                    amount="32.00",
                    description="鸡蛋运输途中破损6枚，申请部分退款",
                    has_customer_service_evidence=True,
                    customer_service_note="客服回访确认，客户满意处理结果",
                    current_handler="",
                    created_by="张团长",
                    created_at=now - timedelta(days=20),
                    deadline_at=now - timedelta(days=15),
                    fulfillment_verified=True,
                    city_manager_confirmed=True,
                    version=6,
                ),
                AfterSaleOrder(
                    order_no="AS2026060007",
                    title="酸奶临期退款-逾期",
                    type=AfterSaleType.REFUND,
                    status=OrderStatus.PENDING_PROCESS,
                    community_name="樱花苑",
                    group_leader="张团长",
                    customer_name="林女士",
                    customer_phone="13800138007",
                    amount="45.00",
                    description="酸奶临期2天，申请退款",
                    has_customer_service_evidence=False,
                    current_handler="李履约",
                    created_by="张团长",
                    created_at=now - timedelta(days=7),
                    deadline_at=now - timedelta(days=1),
                    version=2,
                ),
                AfterSaleOrder(
                    order_no="AS2026060008",
                    title="水果礼盒缺货替换",
                    type=AfterSaleType.OUT_OF_STOCK_REPLACE,
                    status=OrderStatus.PENDING_PROCESS,
                    community_name="翰林府",
                    group_leader="张团长",
                    customer_name="高先生",
                    customer_phone="13800138008",
                    amount="199.00",
                    description="进口水果礼盒缺货，替换为国产精品礼盒",
                    has_customer_service_evidence=True,
                    customer_service_note="客户同意替换方案",
                    current_handler="王城市",
                    created_by="张团长",
                    created_at=now - timedelta(days=2),
                    deadline_at=now + timedelta(hours=20),
                    fulfillment_verified=True,
                    city_manager_confirmed=False,
                    version=3,
                ),
            ]
            session.add_all(demo_orders)
            await session.flush()

            extra_orders: list[AfterSaleOrder] = []
            extra_trails: list[AuditTrail] = []

            for i in range(1, 21):
                idx = 8 + i
                order_no = f"AS202606{idx:04d}"
                base_days = 15 + i

                if i <= 6:
                    status = OrderStatus.PENDING_PROCESS
                    handler = "钱审核"
                    fv = True
                    cmc = True
                    ev = i % 3 != 0
                    order_type = AfterSaleType.REFUND if i % 2 == 0 else AfterSaleType.OUT_OF_STOCK_REPLACE
                    deadline = now + timedelta(hours=6 + i * 2) if i <= 3 else now - timedelta(days=i - 3)
                    title = f"售后工单-{idx:03d}（待办理{'缺材料' if not ev else ''}）"
                    desc = f"第{idx}号售后工单，用于演示批量处理和异常筛选"

                    order = AfterSaleOrder(
                        order_no=order_no,
                        title=title,
                        type=order_type,
                        status=status,
                        community_name=f"示范小区-{i:02d}",
                        group_leader="张团长",
                        customer_name=f"客户{idx:03d}",
                        customer_phone=f"138001380{idx + 10:02d}",
                        amount=f"{30 + i * 7}.00",
                        description=desc,
                        has_customer_service_evidence=ev,
                        customer_service_note=("客服已回访确认" if ev else ""),
                        missing_materials_reason=("" if ev else "缺少客服回访记录和照片证据"),
                        current_handler=handler,
                        created_by="张团长",
                        created_at=now - timedelta(days=base_days),
                        deadline_at=deadline,
                        fulfillment_verified=fv,
                        city_manager_confirmed=cmc,
                        version=4,
                    )
                    extra_orders.append(order)

                elif i <= 12:
                    status = OrderStatus.PENDING_CORRECTION
                    handler = "赵登记"
                    order_type = AfterSaleType.REFUND if i % 2 == 0 else AfterSaleType.CUSTOMER_SERVICE_FOLLOWUP
                    deadline = now - timedelta(days=i - 10) if i > 10 else now + timedelta(days=i)
                    title = f"售后工单-{idx:03d}（待补正）"
                    desc = f"第{idx}号工单，因材料不足被退回补正"

                    order = AfterSaleOrder(
                        order_no=order_no,
                        title=title,
                        type=order_type,
                        status=status,
                        community_name=f"阳光社区-{i:02d}",
                        group_leader="张团长",
                        customer_name=f"客户{idx:03d}",
                        customer_phone=f"138001380{idx + 20:02d}",
                        amount=f"{50 + i * 5}.50",
                        description=desc,
                        has_customer_service_evidence=False,
                        missing_materials_reason="缺少客服回访截图、商品照片或物流凭证",
                        current_handler=handler,
                        created_by="张团长",
                        created_at=now - timedelta(days=base_days),
                        deadline_at=deadline,
                        version=3,
                    )
                    extra_orders.append(order)

                elif i <= 17:
                    status = OrderStatus.RETURNED
                    handler = "张团长"
                    order_type = AfterSaleType.REFUND
                    deadline = now - timedelta(days=5 + i)
                    title = f"售后工单-{idx:03d}（已退回）"
                    desc = f"第{idx}号工单，复核不通过已退回"

                    order = AfterSaleOrder(
                        order_no=order_no,
                        title=title,
                        type=order_type,
                        status=status,
                        community_name=f"幸福里-{i:02d}",
                        group_leader="张团长",
                        customer_name=f"客户{idx:03d}",
                        customer_phone=f"138001380{idx + 30:02d}",
                        amount=f"{80 + i * 3}.00",
                        description=desc,
                        has_customer_service_evidence=False,
                        missing_materials_reason="复核认为证据不足，需补充完整材料",
                        current_handler=handler,
                        created_by="张团长",
                        created_at=now - timedelta(days=base_days),
                        deadline_at=deadline,
                        fulfillment_verified=True,
                        city_manager_confirmed=True,
                        version=5,
                    )
                    extra_orders.append(order)

                else:
                    status = OrderStatus.PENDING_REVIEW
                    handler = "孙复核"
                    order_type = AfterSaleType.CUSTOMER_SERVICE_FOLLOWUP if i % 2 == 0 else AfterSaleType.REFUND
                    deadline = now - timedelta(days=i - 15)
                    title = f"售后工单-{idx:03d}（待复核）"
                    desc = f"第{idx}号工单，已完成办理等待复核"

                    order = AfterSaleOrder(
                        order_no=order_no,
                        title=title,
                        type=order_type,
                        status=status,
                        community_name=f"金色家园-{i:02d}",
                        group_leader="张团长",
                        customer_name=f"客户{idx:03d}",
                        customer_phone=f"138001380{idx + 40:02d}",
                        amount=f"{20 + i * 6}.00",
                        description=desc,
                        has_customer_service_evidence=True,
                        customer_service_note="客服回访完成，客户确认满意",
                        current_handler=handler,
                        created_by="张团长",
                        created_at=now - timedelta(days=base_days),
                        deadline_at=deadline,
                        fulfillment_verified=True,
                        city_manager_confirmed=True,
                        version=5,
                    )
                    extra_orders.append(order)

            session.add_all(extra_orders)
            await session.flush()

            base_order_id = 8
            for i, order in enumerate(extra_orders):
                oid = base_order_id + 1 + i

                extra_trails.append(AuditTrail(
                    order_id=oid,
                    action="创建工单",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    to_status=OrderStatus.DRAFT,
                    remark=f"批量演示数据：{order.title} - 初始创建",
                    created_at=order.created_at + timedelta(minutes=10),
                ))

                extra_trails.append(AuditTrail(
                    order_id=oid,
                    action="提交审核",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_PROCESS,
                    remark=f"批量演示数据：提交售后申请，金额 ¥{order.amount}",
                    created_at=order.created_at + timedelta(minutes=30),
                ))

                if order.fulfillment_verified:
                    extra_trails.append(AuditTrail(
                        order_id=oid,
                        action="履约专员核验",
                        operator="李履约",
                        operator_role=UserRole.FULFILLMENT_SPECIALIST,
                        remark="批量演示数据：履约核验通过，情况属实",
                        created_at=order.created_at + timedelta(days=1),
                    ))

                if order.city_manager_confirmed:
                    extra_trails.append(AuditTrail(
                        order_id=oid,
                        action="城市经理确认",
                        operator="王城市",
                        operator_role=UserRole.CITY_MANAGER,
                        remark="批量演示数据：城市经理确认，同意办理",
                        created_at=order.created_at + timedelta(days=1, hours=6),
                    ))

                if order.status == OrderStatus.PENDING_CORRECTION:
                    extra_trails.append(AuditTrail(
                        order_id=oid,
                        action="退回补正",
                        operator="钱审核",
                        operator_role=UserRole.AFTER_SALE_SUPERVISOR,
                        from_status=OrderStatus.PENDING_PROCESS,
                        to_status=OrderStatus.PENDING_CORRECTION,
                        remark=f"批量演示数据：材料不足退回补正 - {order.missing_materials_reason}",
                        created_at=order.created_at + timedelta(days=2),
                    ))

                if order.status == OrderStatus.PENDING_REVIEW:
                    extra_trails.append(AuditTrail(
                        order_id=oid,
                        action="办理完成",
                        operator="钱审核",
                        operator_role=UserRole.AFTER_SALE_SUPERVISOR,
                        from_status=OrderStatus.PENDING_PROCESS,
                        to_status=OrderStatus.PENDING_REVIEW,
                        remark="批量演示数据：售后审核主管办理完成，提交平台复核",
                        created_at=order.created_at + timedelta(days=3),
                    ))

                if order.status == OrderStatus.RETURNED:
                    extra_trails.append(AuditTrail(
                        order_id=oid,
                        action="办理完成",
                        operator="钱审核",
                        operator_role=UserRole.AFTER_SALE_SUPERVISOR,
                        from_status=OrderStatus.PENDING_PROCESS,
                        to_status=OrderStatus.PENDING_REVIEW,
                        remark="批量演示数据：售后审核通过，提交复核",
                        created_at=order.created_at + timedelta(days=2),
                    ))
                    extra_trails.append(AuditTrail(
                        order_id=oid,
                        action="复核退回",
                        operator="孙复核",
                        operator_role=UserRole.PLATFORM_REVIEWER,
                        from_status=OrderStatus.PENDING_REVIEW,
                        to_status=OrderStatus.RETURNED,
                        remark=f"批量演示数据：复核不通过退回 - {order.missing_materials_reason}",
                        created_at=order.created_at + timedelta(days=4),
                    ))

            session.add_all(extra_trails)

            trails = [
                AuditTrail(
                    order_id=1,
                    action="创建工单",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    to_status=OrderStatus.DRAFT,
                    remark="新建售后工单",
                    created_at=now - timedelta(days=3, hours=2),
                ),
                AuditTrail(
                    order_id=1,
                    action="提交审核",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_PROCESS,
                    remark="首次提交售后工单",
                    created_at=now - timedelta(days=3),
                ),
                AuditTrail(
                    order_id=1,
                    action="退回补正",
                    operator="钱审核",
                    operator_role=UserRole.AFTER_SALE_SUPERVISOR,
                    from_status=OrderStatus.PENDING_PROCESS,
                    to_status=OrderStatus.PENDING_CORRECTION,
                    remark="缺少客服回访证据，需补充客户确认材料",
                    created_at=now - timedelta(days=2),
                ),
                AuditTrail(
                    order_id=2,
                    action="创建工单",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    to_status=OrderStatus.DRAFT,
                    remark="新建售后工单",
                    created_at=now - timedelta(days=5, hours=3),
                ),
                AuditTrail(
                    order_id=2,
                    action="提交审核",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_PROCESS,
                    remark="水果质量问题退款申请",
                    created_at=now - timedelta(days=5),
                ),
                AuditTrail(
                    order_id=2,
                    action="履约专员核验",
                    operator="李履约",
                    operator_role=UserRole.FULFILLMENT_SPECIALIST,
                    remark="已核验商品确实存在质量问题",
                    created_at=now - timedelta(days=4),
                ),
                AuditTrail(
                    order_id=2,
                    action="城市经理确认",
                    operator="王城市",
                    operator_role=UserRole.CITY_MANAGER,
                    remark="情况属实，同意进入审核流程",
                    created_at=now - timedelta(days=3),
                ),
                AuditTrail(
                    order_id=3,
                    action="创建工单",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    to_status=OrderStatus.DRAFT,
                    remark="新建客服回访工单",
                    created_at=now - timedelta(days=10, hours=2),
                ),
                AuditTrail(
                    order_id=3,
                    action="提交审核",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_PROCESS,
                    remark="配送延迟需回访",
                    created_at=now - timedelta(days=10),
                ),
                AuditTrail(
                    order_id=3,
                    action="履约专员核验",
                    operator="李履约",
                    operator_role=UserRole.FULFILLMENT_SPECIALIST,
                    remark="配送延迟情况属实",
                    created_at=now - timedelta(days=9),
                ),
                AuditTrail(
                    order_id=3,
                    action="城市经理确认",
                    operator="王城市",
                    operator_role=UserRole.CITY_MANAGER,
                    remark="同意进行客服回访",
                    created_at=now - timedelta(days=8),
                ),
                AuditTrail(
                    order_id=3,
                    action="办理完成",
                    operator="钱审核",
                    operator_role=UserRole.AFTER_SALE_SUPERVISOR,
                    from_status=OrderStatus.PENDING_PROCESS,
                    to_status=OrderStatus.PENDING_REVIEW,
                    remark="客服已完成回访并记录",
                    created_at=now - timedelta(days=2),
                ),
                AuditTrail(
                    order_id=4,
                    action="创建工单",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    to_status=OrderStatus.DRAFT,
                    remark="新建售后工单",
                    created_at=now - timedelta(days=8, hours=2),
                ),
                AuditTrail(
                    order_id=4,
                    action="提交审核",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_PROCESS,
                    remark="零食临期退款申请",
                    created_at=now - timedelta(days=8),
                ),
                AuditTrail(
                    order_id=4,
                    action="履约专员核验",
                    operator="李履约",
                    operator_role=UserRole.FULFILLMENT_SPECIALIST,
                    remark="商品确实临近保质期",
                    created_at=now - timedelta(days=7),
                ),
                AuditTrail(
                    order_id=4,
                    action="复核退回",
                    operator="孙复核",
                    operator_role=UserRole.PLATFORM_REVIEWER,
                    from_status=OrderStatus.PENDING_REVIEW,
                    to_status=OrderStatus.RETURNED,
                    remark="材料不足，缺少生产日期照片证据，请补充后重新提交",
                    created_at=now - timedelta(days=3),
                ),
                AuditTrail(
                    order_id=6,
                    action="创建工单",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    to_status=OrderStatus.DRAFT,
                    remark="新建售后工单",
                    created_at=now - timedelta(days=20, hours=2),
                ),
                AuditTrail(
                    order_id=6,
                    action="提交审核",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_PROCESS,
                    remark="鸡蛋破损退款",
                    created_at=now - timedelta(days=20),
                ),
                AuditTrail(
                    order_id=6,
                    action="履约专员核验",
                    operator="李履约",
                    operator_role=UserRole.FULFILLMENT_SPECIALIST,
                    remark="核验破损情况属实",
                    created_at=now - timedelta(days=19),
                ),
                AuditTrail(
                    order_id=6,
                    action="城市经理确认",
                    operator="王城市",
                    operator_role=UserRole.CITY_MANAGER,
                    remark="同意退款处理",
                    created_at=now - timedelta(days=18),
                ),
                AuditTrail(
                    order_id=6,
                    action="办理完成",
                    operator="钱审核",
                    operator_role=UserRole.AFTER_SALE_SUPERVISOR,
                    from_status=OrderStatus.PENDING_PROCESS,
                    to_status=OrderStatus.PENDING_REVIEW,
                    remark="客服回访确认，办理完成",
                    created_at=now - timedelta(days=17),
                ),
                AuditTrail(
                    order_id=6,
                    action="归档",
                    operator="孙复核",
                    operator_role=UserRole.PLATFORM_REVIEWER,
                    from_status=OrderStatus.PENDING_REVIEW,
                    to_status=OrderStatus.ARCHIVED,
                    remark="复核通过，已归档",
                    created_at=now - timedelta(days=15),
                ),
                AuditTrail(
                    order_id=7,
                    action="创建工单",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    to_status=OrderStatus.DRAFT,
                    remark="新建售后工单",
                    created_at=now - timedelta(days=7, hours=1),
                ),
                AuditTrail(
                    order_id=7,
                    action="提交审核",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_PROCESS,
                    remark="酸奶临期退款申请",
                    created_at=now - timedelta(days=7),
                ),
                AuditTrail(
                    order_id=8,
                    action="创建工单",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    to_status=OrderStatus.DRAFT,
                    remark="新建售后工单",
                    created_at=now - timedelta(days=2, hours=2),
                ),
                AuditTrail(
                    order_id=8,
                    action="提交审核",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_PROCESS,
                    remark="水果礼盒缺货替换",
                    created_at=now - timedelta(days=2),
                ),
                AuditTrail(
                    order_id=8,
                    action="履约专员核验",
                    operator="李履约",
                    operator_role=UserRole.FULFILLMENT_SPECIALIST,
                    remark="已核验，客户同意替换方案",
                    created_at=now - timedelta(days=1),
                ),
            ]
            session.add_all(trails)

        await session.commit()
