import asyncio
import os
import sys
from datetime import datetime, timedelta
from passlib.context import CryptContext

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))

from app.core.database import engine, async_session_factory, Base
from app.models.user import User
from app.models.inspection import Inspection
from app.models.attachment import Attachment
from app.models.processing_record import ProcessingRecord
from app.models.audit_note import AuditNote
from app.models.exception_reason import ExceptionReason

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

DEMO_USERS = [
    {"username": "siyangyuan", "password": "123456", "role": "饲养员", "real_name": "李饲养"},
    {"username": "shouyizhuguan", "password": "123456", "role": "兽医主管", "real_name": "王兽医"},
    {"username": "changzhang", "password": "123456", "role": "场长", "real_name": "张场长"},
]


async def create_tables():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    print("✅ 数据库表创建完成")


async def create_demo_users():
    async with async_session_factory() as session:
        for user_data in DEMO_USERS:
            user = User(
                username=user_data["username"],
                password_hash=pwd_context.hash(user_data["password"]),
                role=user_data["role"],
                real_name=user_data["real_name"],
            )
            session.add(user)
        await session.commit()
    print("✅ 演示用户创建完成")


async def get_user_by_username(session, username: str) -> User:
    from sqlalchemy import select
    result = await session.execute(select(User).where(User.username == username))
    return result.scalar_one()


async def create_demo_inspections():
    async with async_session_factory() as session:
        siyangyuan = await get_user_by_username(session, "siyangyuan")
        shouyizhuguan = await get_user_by_username(session, "shouyizhuguan")
        changzhang = await get_user_by_username(session, "changzhang")

        now = datetime.now()

        demo_inspections = [
            {
                "inspection_no": "XJ202606001",
                "barn_no": "A-01",
                "inspector_id": siyangyuan.id,
                "inspection_date": now - timedelta(days=2),
                "status": "草稿",
                "current_handler_id": siyangyuan.id,
                "due_date": now + timedelta(days=1),
                "content": "A栋01号猪舍日常巡检，猪只健康状况良好",
                "feed_check": "饲料充足，无霉变",
                "water_check": "饮水正常，水压稳定",
                "health_check": "猪只精神状态良好，无异常症状",
                "environment_check": "通风良好，温度适宜",
                "version": 1,
            },
            {
                "inspection_no": "XJ202606002",
                "barn_no": "A-02",
                "inspector_id": siyangyuan.id,
                "inspection_date": now - timedelta(days=3),
                "status": "待核验",
                "current_handler_id": shouyizhuguan.id,
                "due_date": now - timedelta(days=1),
                "content": "A栋02号猪舍巡检，发现饲料储备不足",
                "feed_check": "饲料存量仅够1天，需要补充",
                "water_check": "饮水正常",
                "health_check": "猪只正常",
                "environment_check": "环境正常",
                "version": 2,
            },
            {
                "inspection_no": "XJ202606003",
                "barn_no": "B-01",
                "inspector_id": siyangyuan.id,
                "inspection_date": now - timedelta(days=5),
                "status": "待复核",
                "current_handler_id": changzhang.id,
                "due_date": now - timedelta(days=3),
                "content": "B栋01号猪舍巡检，兽医主管已核验通过",
                "feed_check": "饲料充足",
                "water_check": "饮水正常",
                "health_check": "猪只健康，已完成疫苗接种",
                "environment_check": "消毒工作已完成",
                "version": 3,
            },
            {
                "inspection_no": "XJ202606004",
                "barn_no": "B-02",
                "inspector_id": siyangyuan.id,
                "inspection_date": now - timedelta(days=10),
                "status": "已归档",
                "current_handler_id": None,
                "due_date": now - timedelta(days=7),
                "content": "B栋02号猪舍巡检，已完成全部流程",
                "feed_check": "饲料充足，质量合格",
                "water_check": "饮水系统运行正常",
                "health_check": "猪只健康状况良好",
                "environment_check": "环境指标达标",
                "version": 4,
            },
            {
                "inspection_no": "XJ202606005",
                "barn_no": "C-01",
                "inspector_id": siyangyuan.id,
                "inspection_date": now - timedelta(days=4),
                "status": "待核验",
                "current_handler_id": shouyizhuguan.id,
                "due_date": now - timedelta(days=2),
                "content": "C栋01号猪舍巡检，发现异常症状，缺料逾期",
                "feed_check": "饲料已用完，已逾期2天未补充",
                "water_check": "饮水正常",
                "health_check": "部分猪只出现食欲不振",
                "environment_check": "环境正常",
                "version": 2,
            },
            {
                "inspection_no": "XJ202606006",
                "barn_no": "C-02",
                "inspector_id": siyangyuan.id,
                "inspection_date": now - timedelta(days=6),
                "status": "核验中",
                "current_handler_id": shouyizhuguan.id,
                "due_date": now - timedelta(days=4),
                "content": "C栋02号猪舍巡检，兽医核验中，逾期未完成",
                "feed_check": "饲料充足",
                "water_check": "饮水正常",
                "health_check": "需要进一步采样检测",
                "environment_check": "环境正常",
                "version": 3,
            },
            {
                "inspection_no": "XJ202606007",
                "barn_no": "D-01",
                "inspector_id": siyangyuan.id,
                "inspection_date": now - timedelta(days=1),
                "status": "待核验",
                "current_handler_id": shouyizhuguan.id,
                "due_date": now + timedelta(days=5),
                "content": "D栋01号猪舍巡检，正常待核验",
                "feed_check": "饲料充足",
                "water_check": "饮水正常",
                "health_check": "猪只健康",
                "environment_check": "环境良好",
                "version": 2,
            },
            {
                "inspection_no": "XJ202606008",
                "barn_no": "D-02",
                "inspector_id": siyangyuan.id,
                "inspection_date": now - timedelta(days=7),
                "status": "已退回",
                "current_handler_id": siyangyuan.id,
                "due_date": now - timedelta(days=5),
                "content": "D栋02号猪舍巡检，场长退回需补正",
                "feed_check": "饲料检查记录不完整",
                "water_check": "饮水检查记录缺失",
                "health_check": "健康检查信息不详细",
                "environment_check": "环境检查未完成",
                "version": 4,
            },
            {
                "inspection_no": "XJ202606009",
                "barn_no": "E-01",
                "inspector_id": siyangyuan.id,
                "inspection_date": now - timedelta(days=2),
                "status": "待复核",
                "current_handler_id": changzhang.id,
                "due_date": now + timedelta(days=1),
                "content": "E栋01号猪舍巡检，兽医核验通过，待场长复核",
                "feed_check": "饲料充足，质量合格",
                "water_check": "饮水正常",
                "health_check": "猪只健康，无异常",
                "environment_check": "环境良好，消毒完成",
                "version": 3,
            },
            {
                "inspection_no": "XJ202606010",
                "barn_no": "E-02",
                "inspector_id": siyangyuan.id,
                "inspection_date": now - timedelta(days=8),
                "status": "待复核",
                "current_handler_id": changzhang.id,
                "due_date": now - timedelta(days=6),
                "content": "E栋02号猪舍巡检，逾期未复核，可测试批量推进",
                "feed_check": "饲料充足",
                "water_check": "饮水正常",
                "health_check": "猪只健康",
                "environment_check": "环境正常",
                "version": 3,
            },
        ]

        for insp_data in demo_inspections:
            insp = Inspection(**insp_data)
            session.add(insp)

        await session.flush()
        print("✅ 演示巡检单创建完成")

        await create_demo_attachments(session, demo_inspections, siyangyuan, shouyizhuguan, changzhang)
        await create_demo_processing_records(session, demo_inspections, siyangyuan, shouyizhuguan, changzhang)
        await create_demo_exception_reasons(session, demo_inspections, siyangyuan, shouyizhuguan, changzhang)
        await create_demo_audit_notes(session, demo_inspections, siyangyuan, shouyizhuguan, changzhang)

        await session.commit()


async def create_demo_attachments(session, inspections, siyangyuan, shouyizhuguan, changzhang):
    from sqlalchemy import select

    attachments = []
    for insp_data in inspections:
        result = await session.execute(
            select(Inspection).where(Inspection.inspection_no == insp_data["inspection_no"])
        )
        insp = result.scalar_one()

        if insp.status in ["待核验", "核验中", "待复核", "已归档", "已退回"]:
            attachments.append(Attachment(
                inspection_id=insp.id,
                file_name=f"{insp.inspection_no}_登记照片.jpg",
                file_path=f"/uploads/{insp.inspection_no}/register.jpg",
                file_type="image/jpeg",
                uploader_id=siyangyuan.id,
                evidence_type="登记证据",
            ))

        if insp.status in ["核验中", "待复核", "已归档"]:
            attachments.append(Attachment(
                inspection_id=insp.id,
                file_name=f"{insp.inspection_no}_核验报告.pdf",
                file_path=f"/uploads/{insp.inspection_no}/verify.pdf",
                file_type="application/pdf",
                uploader_id=shouyizhuguan.id,
                evidence_type="核验证据",
            ))

        if insp.status in ["已归档"]:
            attachments.append(Attachment(
                inspection_id=insp.id,
                file_name=f"{insp.inspection_no}_复核意见.pdf",
                file_path=f"/uploads/{insp.inspection_no}/review.pdf",
                file_type="application/pdf",
                uploader_id=changzhang.id,
                evidence_type="复核证据",
            ))

        if insp.status == "已退回" and insp.inspection_no == "XJ202606008":
            attachments.append(Attachment(
                inspection_id=insp.id,
                file_name=f"{insp.inspection_no}_退回补正说明.pdf",
                file_path=f"/uploads/{insp.inspection_no}/return.pdf",
                file_type="application/pdf",
                uploader_id=changzhang.id,
                evidence_type="复核证据",
            ))

    for att in attachments:
        session.add(att)

    await session.flush()
    print(f"✅ 演示附件创建完成，共 {len(attachments)} 条")


async def create_demo_processing_records(session, inspections, siyangyuan, shouyizhuguan, changzhang):
    from sqlalchemy import select

    records = []
    now = datetime.now()

    for insp_data in inspections:
        result = await session.execute(
            select(Inspection).where(Inspection.inspection_no == insp_data["inspection_no"])
        )
        insp = result.scalar_one()

        if insp.version >= 2:
            records.append(ProcessingRecord(
                inspection_id=insp.id,
                handler_id=siyangyuan.id,
                handler_role="饲养员",
                action="提交巡检单",
                from_status="草稿",
                to_status="待核验",
                remark="已完成现场巡检，提交核验",
                processed_at=insp.inspection_date + timedelta(hours=2),
                version=2,
            ))

        if insp.version >= 3 and insp.status != "待核验":
            records.append(ProcessingRecord(
                inspection_id=insp.id,
                handler_id=shouyizhuguan.id,
                handler_role="兽医主管",
                action="兽医核验",
                from_status="待核验",
                to_status="核验中" if insp.status == "核验中" else "待复核",
                remark="核验通过，提交场长复核" if insp.status != "核验中" else "核验中，需进一步检查",
                processed_at=insp.inspection_date + timedelta(days=1),
                version=3,
            ))

        if insp.version >= 4 and insp.status == "已归档":
            records.append(ProcessingRecord(
                inspection_id=insp.id,
                handler_id=changzhang.id,
                handler_role="场长",
                action="场长复核",
                from_status="待复核",
                to_status="已归档",
                remark="复核通过，归档保存",
                processed_at=insp.inspection_date + timedelta(days=3),
                version=4,
            ))

        if insp.status == "已退回":
            records.append(ProcessingRecord(
                inspection_id=insp.id,
                handler_id=changzhang.id,
                handler_role="场长",
                action="退回补正",
                from_status="待复核",
                to_status="已退回",
                remark="检查记录不完整，请补充完整后重新提交",
                processed_at=insp.inspection_date + timedelta(days=2),
                version=4,
            ))

    for record in records:
        session.add(record)

    await session.flush()
    print(f"✅ 演示处理记录创建完成，共 {len(records)} 条")


async def create_demo_exception_reasons(session, inspections, siyangyuan, shouyizhuguan, changzhang):
    from sqlalchemy import select

    exceptions = []

    for insp_data in inspections:
        result = await session.execute(
            select(Inspection).where(Inspection.inspection_no == insp_data["inspection_no"])
        )
        insp = result.scalar_one()

        if insp.inspection_no == "XJ202606002":
            exceptions.append(ExceptionReason(
                inspection_id=insp.id,
                exception_type="缺料",
                description="A栋02号猪舍饲料储备不足，仅够1天使用，需尽快补充",
                reported_by=siyangyuan.id,
                created_at=insp.inspection_date,
                resolved=False,
            ))

        if insp.inspection_no == "XJ202606003":
            exceptions.append(ExceptionReason(
                inspection_id=insp.id,
                exception_type="逾期",
                description="B栋01号猪舍巡检复核逾期，已超过截止日期3天",
                reported_by=shouyizhuguan.id,
                created_at=insp.due_date + timedelta(days=1),
                resolved=False,
            ))

        if insp.inspection_no == "XJ202606005":
            exceptions.append(ExceptionReason(
                inspection_id=insp.id,
                exception_type="缺料",
                description="C栋01号猪舍饲料已用完，已逾期2天未补充",
                reported_by=siyangyuan.id,
                created_at=insp.due_date,
                resolved=False,
            ))
            exceptions.append(ExceptionReason(
                inspection_id=insp.id,
                exception_type="逾期",
                description="C栋01号猪舍核验逾期，已超过截止日期2天",
                reported_by=shouyizhuguan.id,
                created_at=insp.due_date + timedelta(days=1),
                resolved=False,
            ))

        if insp.inspection_no == "XJ202606006":
            exceptions.append(ExceptionReason(
                inspection_id=insp.id,
                exception_type="逾期",
                description="C栋02号猪舍核验中状态逾期，已超过截止日期4天",
                reported_by=changzhang.id,
                created_at=insp.due_date + timedelta(days=1),
                resolved=False,
            ))

        if insp.inspection_no == "XJ202606008":
            exceptions.append(ExceptionReason(
                inspection_id=insp.id,
                exception_type="退回补正",
                description="D栋02号猪舍巡检单被退回，检查记录不完整，需补充饲料、饮水、健康、环境检查的详细记录",
                reported_by=changzhang.id,
                created_at=insp.due_date + timedelta(days=1),
                resolved=False,
            ))

        if insp.inspection_no == "XJ202606010":
            exceptions.append(ExceptionReason(
                inspection_id=insp.id,
                exception_type="逾期",
                description="E栋02号猪舍复核逾期，已超过截止日期6天",
                reported_by=shouyizhuguan.id,
                created_at=insp.due_date + timedelta(days=1),
                resolved=False,
            ))

    for exc in exceptions:
        session.add(exc)

    await session.flush()
    print(f"✅ 演示异常原因创建完成，共 {len(exceptions)} 条")


async def create_demo_audit_notes(session, inspections, siyangyuan, shouyizhuguan, changzhang):
    from sqlalchemy import select

    notes = []
    now = datetime.now()

    for insp_data in inspections:
        result = await session.execute(
            select(Inspection).where(Inspection.inspection_no == insp_data["inspection_no"])
        )
        insp = result.scalar_one()

        if insp.inspection_no == "XJ202606002":
            notes.append(AuditNote(
                inspection_id=insp.id,
                note_type="异常备注",
                content="饲料供应商配送延迟，预计明天到货，已协调紧急调运",
                operator_id=shouyizhuguan.id,
                created_at=now - timedelta(days=1),
            ))

        if insp.inspection_no == "XJ202606005":
            notes.append(AuditNote(
                inspection_id=insp.id,
                note_type="内部备注",
                content="重点关注，缺料+逾期双重异常，已通知采购部门紧急处理",
                operator_id=changzhang.id,
                created_at=now - timedelta(days=1),
            ))

        if insp.inspection_no == "XJ202606008":
            notes.append(AuditNote(
                inspection_id=insp.id,
                note_type="退回原因",
                content="1. 饲料检查缺少品牌和质量检测记录\n2. 饮水检查缺少水质检测报告\n3. 健康检查缺少具体体温数据\n4. 环境检查缺少消毒记录",
                operator_id=changzhang.id,
                created_at=insp.due_date + timedelta(days=2),
            ))

        if insp.inspection_no == "XJ202606004":
            notes.append(AuditNote(
                inspection_id=insp.id,
                note_type="归档备注",
                content="所有检查项目齐全，证据完整，符合归档要求",
                operator_id=changzhang.id,
                created_at=insp.inspection_date + timedelta(days=4),
            ))

    for note in notes:
        session.add(note)

    await session.flush()
    print(f"✅ 演示审计备注创建完成，共 {len(notes)} 条")


async def main():
    print("🚀 开始初始化数据库...")
    os.makedirs(os.path.join(os.path.dirname(__file__), '..', 'data'), exist_ok=True)

    await create_tables()
    await create_demo_users()
    await create_demo_inspections()

    print("\n🎉 数据库初始化完成！")
    print("\n📋 演示账号：")
    print("  饲养员: siyangyuan / 123456")
    print("  兽医主管: shouyizhuguan / 123456")
    print("  场长: changzhang / 123456")
    print("\n📊 演示数据说明：")
    print("  XJ202606001 - 草稿状态（饲养员处理）")
    print("  XJ202606002 - 待核验（缺料异常，逾期）")
    print("  XJ202606003 - 待复核（逾期）")
    print("  XJ202606004 - 已归档（正常流转完成）")
    print("  XJ202606005 - 待核验（缺料+逾期双重异常）")
    print("  XJ202606006 - 核验中（逾期）")
    print("  XJ202606007 - 待核验（正常，临期）")
    print("  XJ202606008 - 已退回（退回补正）")
    print("  XJ202606009 - 待复核（正常，临期）")
    print("  XJ202606010 - 待复核（逾期，可测试批量推进）")


if __name__ == "__main__":
    asyncio.run(main())
