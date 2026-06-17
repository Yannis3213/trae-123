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
                    title="6月第三批缺货替换申请",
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
                    version=2,
                ),
                AfterSaleOrder(
                    order_no="AS2026060002",
                    title="水果质量问题退款",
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
                    deadline_at=now + timedelta(hours=12),
                    fulfillment_verified=True,
                    city_manager_confirmed=True,
                    version=3,
                ),
                AfterSaleOrder(
                    order_no="AS2026060003",
                    title="客服回访跟进-配送延迟",
                    type=AfterSaleType.CUSTOMER_SERVICE_FOLLOWUP,
                    status=OrderStatus.PENDING_REVIEW,
                    community_name="金色家园",
                    group_leader="李团长",
                    customer_name="周女士",
                    customer_phone="13800138003",
                    amount="0",
                    description="配送延迟2小时，需要客服回访安抚客户",
                    has_customer_service_evidence=True,
                    customer_service_note="已完成回访，客户表示理解，已赠送优惠券",
                    current_handler="孙复核",
                    created_by="张团长",
                    created_at=now - timedelta(days=10),
                    deadline_at=now - timedelta(days=1),
                    fulfillment_verified=True,
                    version=4,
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
                    description="零食临期，申请退款",
                    has_customer_service_evidence=False,
                    missing_materials_reason="缺少商品生产日期照片证明",
                    current_handler="赵登记",
                    created_by="张团长",
                    created_at=now - timedelta(days=8),
                    deadline_at=now - timedelta(days=3),
                    version=3,
                ),
                AfterSaleOrder(
                    order_no="AS2026060005",
                    title="蔬菜包替换申请",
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
                    title="已完成-鸡蛋破损退款",
                    type=AfterSaleType.REFUND,
                    status=OrderStatus.ARCHIVED,
                    community_name="兰苑小区",
                    group_leader="钱团长",
                    customer_name="冯先生",
                    customer_phone="13800138006",
                    amount="32.00",
                    description="鸡蛋运输途中破损，申请部分退款",
                    has_customer_service_evidence=True,
                    customer_service_note="客服回访确认，客户满意处理结果",
                    current_handler="",
                    created_by="张团长",
                    created_at=now - timedelta(days=20),
                    deadline_at=now - timedelta(days=15),
                    fulfillment_verified=True,
                    city_manager_confirmed=True,
                    version=5,
                ),
            ]
            session.add_all(demo_orders)
            await session.flush()

            trails = [
                AuditTrail(
                    order_id=1,
                    action="提交售后申请",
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
                    action="提交售后申请",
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
                    action="提交回访任务",
                    operator="张团长",
                    operator_role=UserRole.HEAD_OF_OPERATIONS,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_PROCESS,
                    remark="配送延迟需回访",
                    created_at=now - timedelta(days=10),
                ),
                AuditTrail(
                    order_id=3,
                    action="完成办理",
                    operator="钱审核",
                    operator_role=UserRole.AFTER_SALE_SUPERVISOR,
                    from_status=OrderStatus.PENDING_PROCESS,
                    to_status=OrderStatus.PENDING_REVIEW,
                    remark="客服已完成回访并记录",
                    created_at=now - timedelta(days=2),
                ),
            ]
            session.add_all(trails)

        await session.commit()
