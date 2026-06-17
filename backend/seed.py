import sys
import os
import json
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from database import Base, engine, SessionLocal
from models import (
    User, TailGoodsOrder, BatchImport, BatchImportItem,
    AuditTrail, Role, OrderStatus, ROLE_NAMES, BatchItemStatus
)
from auth import get_password_hash


def make_trail(db, order, user, action, old_status, new_status,
               remark=None, evidence_url=None, created_at_val=None):
    trail = AuditTrail(
        order_id=order.id,
        user_id=user.id,
        action=action,
        old_status=old_status,
        new_status=new_status,
        remark=remark,
        evidence_url=evidence_url,
        created_at=created_at_val or datetime.utcnow()
    )
    db.add(trail)
    db.flush()
    return trail


def seed():
    print("开始创建数据库表...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        existing_users = db.query(User).count()
        if existing_users > 0:
            print(f"检测到已有 {existing_users} 个用户，跳过用户创建")
        else:
            print("创建三类岗位演示账号...")
            users = [
                User(
                    username="dengji",
                    full_name="张登记",
                    hashed_password=get_password_hash("123456"),
                    role=Role.REGISTRAR,
                    created_at=datetime.utcnow() - timedelta(days=30)
                ),
                User(
                    username="shenhe",
                    full_name="李审核",
                    hashed_password=get_password_hash("123456"),
                    role=Role.AUDITOR,
                    created_at=datetime.utcnow() - timedelta(days=29)
                ),
                User(
                    username="fuhe",
                    full_name="王复核",
                    hashed_password=get_password_hash("123456"),
                    role=Role.REVIEWER,
                    created_at=datetime.utcnow() - timedelta(days=28)
                ),
            ]
            for u in users:
                db.add(u)
            db.flush()
            print("  账号已创建: dengji / 123456  (尾货处理登记员)")
            print("  账号已创建: shenhe / 123456  (尾货处理审核主管)")
            print("  账号已创建: fuhe   / 123456  (服装加工厂复核负责人)")
        db.commit()

        user_reg = db.query(User).filter(User.username == "dengji").first()
        user_aud = db.query(User).filter(User.username == "shenhe").first()
        user_rev = db.query(User).filter(User.username == "fuhe").first()

        existing_orders = db.query(TailGoodsOrder).count()
        if existing_orders > 0:
            print(f"检测到已有 {existing_orders} 个尾货处理单，跳过演示数据创建")
        else:
            print("创建演示数据 - 尾货处理单（含四类异常）...")
            today = datetime.utcnow()

            o1 = TailGoodsOrder(
                order_no="WH-2024-0001", style_no="FZ-A001",
                style_name="夏季女士连衣裙", fabric_type="纯棉",
                total_qty=500, tail_qty=23, unit_price="¥128.00",
                tail_reason="生产尾料裁剪误差，产生剩余面料制成23件成品尾货",
                evidence_url="https://img.example.com/wh001.jpg",
                status=OrderStatus.ARCHIVED, repair_plan="按尾货清仓方案处理",
                process_deadline=(today - timedelta(days=5)).date(),
                created_at=today - timedelta(days=20),
                updated_at=today - timedelta(days=5),
                registered_at=today - timedelta(days=18),
                audited_at=today - timedelta(days=12),
                reviewed_at=today - timedelta(days=8),
                archived_at=today - timedelta(days=5),
                created_by_id=user_reg.id, processed_by_id=user_aud.id,
                reviewed_by_id=user_rev.id, version=5
            )
            db.add(o1); db.flush()
            make_trail(db, o1, user_reg, "创建尾货处理单", None, OrderStatus.DRAFT,
                       remark="初始创建连衣裙尾货单",
                       created_at_val=today - timedelta(days=20))
            make_trail(db, o1, user_reg, "登记提交核验/发起补正",
                       OrderStatus.DRAFT, OrderStatus.PENDING_AUDIT,
                       remark="提交首次核验",
                       created_at_val=today - timedelta(days=18))
            make_trail(db, o1, user_aud, "主管核验通过-送复核",
                       OrderStatus.PENDING_AUDIT, OrderStatus.PENDING_REVIEW,
                       remark="核验通过，证据完整",
                       created_at_val=today - timedelta(days=12))
            make_trail(db, o1, user_rev, "复核通过",
                       OrderStatus.PENDING_REVIEW, OrderStatus.REVIEW_APPROVED,
                       remark="复核通过，符合尾货政策",
                       created_at_val=today - timedelta(days=8))
            make_trail(db, o1, user_rev, "复核归档完成",
                       OrderStatus.REVIEW_APPROVED, OrderStatus.ARCHIVED,
                       remark="归档完成",
                       created_at_val=today - timedelta(days=5))

            o2 = TailGoodsOrder(
                order_no="WH-2024-0015", style_no="FZ-B042",
                style_name="男士商务衬衫", fabric_type="涤棉混纺",
                total_qty=800, tail_qty=45, unit_price="¥89.00",
                tail_reason="客户订单取消部分数量，剩余在制产品转为尾货",
                evidence_url="https://img.example.com/wh015.jpg",
                status=OrderStatus.PENDING_REVIEW,
                repair_plan="进入尾货折扣渠道销售",
                process_deadline=(today + timedelta(days=3)).date(),
                created_at=today - timedelta(days=8),
                updated_at=today - timedelta(days=1),
                registered_at=today - timedelta(days=7),
                audited_at=today - timedelta(days=1),
                created_by_id=user_reg.id, processed_by_id=user_aud.id, version=5
            )
            db.add(o2); db.flush()
            make_trail(db, o2, user_reg, "创建尾货处理单", None, OrderStatus.DRAFT,
                       remark="创建衬衫尾货单",
                       created_at_val=today - timedelta(days=8))
            make_trail(db, o2, user_reg, "登记提交核验/发起补正",
                       OrderStatus.DRAFT, OrderStatus.PENDING_AUDIT,
                       remark="提交核验",
                       created_at_val=today - timedelta(days=7))
            make_trail(db, o2, user_aud, "主管标记缺材料",
                       OrderStatus.PENDING_AUDIT, OrderStatus.MATERIAL_MISSING,
                       remark="缺少客户取消订单证明函",
                       created_at_val=today - timedelta(days=5))
            make_trail(db, o2, user_reg, "登记提交核验/发起补正",
                       OrderStatus.MATERIAL_MISSING, OrderStatus.PENDING_AUDIT,
                       remark="补充客户取消函扫描件",
                       created_at_val=today - timedelta(days=3))
            make_trail(db, o2, user_aud, "主管核验通过-送复核",
                       OrderStatus.PENDING_AUDIT, OrderStatus.PENDING_REVIEW,
                       remark="材料完整，核验通过",
                       created_at_val=today - timedelta(days=1))

            o3 = TailGoodsOrder(
                order_no="WH-2024-0022", style_no="FZ-C108",
                style_name="儿童棉服外套", fabric_type="涤棉夹棉",
                total_qty=300, tail_qty=18, unit_price="¥156.00",
                tail_reason="尺码偏大，整批出货后剩余18件未销",
                evidence_url="https://img.example.com/wh022-1.jpg",
                status=OrderStatus.MATERIAL_MISSING,
                abnormal_reason="缺少尾货质检报告和吊牌回收证明",
                repair_plan="待补充质检报告",
                process_deadline=(today + timedelta(days=2)).date(),
                created_at=today - timedelta(days=4),
                updated_at=today - timedelta(hours=36),
                registered_at=today - timedelta(days=3),
                created_by_id=user_reg.id, processed_by_id=user_aud.id, version=3
            )
            db.add(o3); db.flush()
            make_trail(db, o3, user_reg, "创建尾货处理单", None, OrderStatus.DRAFT,
                       remark="创建儿童棉服尾货",
                       created_at_val=today - timedelta(days=4))
            make_trail(db, o3, user_reg, "登记提交核验/发起补正",
                       OrderStatus.DRAFT, OrderStatus.PENDING_AUDIT,
                       remark="提交核验",
                       created_at_val=today - timedelta(days=3))
            make_trail(db, o3, user_aud, "主管标记缺材料",
                       OrderStatus.PENDING_AUDIT, OrderStatus.MATERIAL_MISSING,
                       remark="缺少质检报告和吊牌回收证明，请补正",
                       created_at_val=today - timedelta(hours=36))

            o4 = TailGoodsOrder(
                order_no="WH-2024-0027", style_no="FZ-D215",
                style_name="女士风衣外套", fabric_type="防风涤纶",
                total_qty=200, tail_qty=32, unit_price="¥268.00",
                tail_reason="面料色差问题，客户拒收部分货物",
                evidence_url="https://img.example.com/wh027.jpg",
                status=OrderStatus.OVERDUE,
                abnormal_reason="超期未处理：登记员补正后未在24小时内完成核验",
                repair_plan="立即安排补正并重新走核验流程",
                process_deadline=(today - timedelta(days=1)).date(),
                created_at=today - timedelta(days=6),
                updated_at=today - timedelta(hours=10),
                registered_at=today - timedelta(days=5),
                processed_by_id=user_aud.id, created_by_id=user_reg.id, version=5
            )
            db.add(o4); db.flush()
            make_trail(db, o4, user_reg, "创建尾货处理单", None, OrderStatus.DRAFT,
                       remark="创建风衣尾货",
                       created_at_val=today - timedelta(days=6))
            make_trail(db, o4, user_reg, "登记提交核验/发起补正",
                       OrderStatus.DRAFT, OrderStatus.PENDING_AUDIT,
                       remark="提交核验",
                       created_at_val=today - timedelta(days=5))
            make_trail(db, o4, user_aud, "主管核验退回",
                       OrderStatus.PENDING_AUDIT, OrderStatus.RETURNED,
                       remark="色差证据不足，需补充面料对比照",
                       created_at_val=today - timedelta(days=3))
            make_trail(db, o4, user_reg, "登记提交核验/发起补正",
                       OrderStatus.RETURNED, OrderStatus.PENDING_AUDIT,
                       remark="补充了对比照片",
                       created_at_val=today - timedelta(days=2))
            make_trail(db, o4, user_aud, "主管标记逾期",
                       OrderStatus.PENDING_AUDIT, OrderStatus.OVERDUE,
                       remark="超过处理期限仍未闭环处理",
                       created_at_val=today - timedelta(hours=10))

            o5 = TailGoodsOrder(
                order_no="WH-2024-0031", style_no="FZ-E303",
                style_name="男士休闲西裤", fabric_type="毛涤混纺",
                total_qty=600, tail_qty=54, unit_price="¥198.00",
                tail_reason="腰头尺码偏差，质量抽检不合格部分转为尾货",
                evidence_url="https://img.example.com/wh031-old.jpg",
                status=OrderStatus.RETURNED,
                abnormal_reason="审核主管退回：证据照片不清晰，尾货原因与质检报告描述不一致",
                repair_plan="需重新拍摄清晰的证据照片，修正尾货原因描述",
                process_deadline=(today + timedelta(days=5)).date(),
                created_at=today - timedelta(days=2),
                updated_at=today - timedelta(hours=6),
                registered_at=today - timedelta(days=1),
                processed_by_id=user_aud.id, created_by_id=user_reg.id, version=3
            )
            db.add(o5); db.flush()
            make_trail(db, o5, user_reg, "创建尾货处理单", None, OrderStatus.DRAFT,
                       remark="创建西裤尾货",
                       created_at_val=today - timedelta(days=2))
            make_trail(db, o5, user_reg, "登记提交核验/发起补正",
                       OrderStatus.DRAFT, OrderStatus.PENDING_AUDIT,
                       remark="提交核验",
                       created_at_val=today - timedelta(days=1))
            make_trail(db, o5, user_aud, "主管核验退回",
                       OrderStatus.PENDING_AUDIT, OrderStatus.RETURNED,
                       remark="证据照片不清晰，描述与质检报告不一致，请补正",
                       evidence_url="https://img.example.com/review-remark-031.jpg",
                       created_at_val=today - timedelta(hours=6))

            o6 = TailGoodsOrder(
                order_no="WH-2024-0036", style_no="FZ-F412",
                style_name="针织羊毛衫", fabric_type="羊毛混纺",
                total_qty=400, tail_qty=28, unit_price="¥178.00",
                tail_reason="领口工艺变更，旧版工艺库存剩余28件",
                evidence_url="https://img.example.com/wh036.jpg",
                status=OrderStatus.CONFLICT,
                abnormal_reason="并发冲突：登记员与审核主管同时修改该单据，版本号不一致",
                repair_plan="由登记员确认最新版本后，重新发起补正流程",
                process_deadline=(today + timedelta(days=4)).date(),
                created_at=today - timedelta(days=1),
                updated_at=today - timedelta(hours=2),
                created_by_id=user_reg.id, processed_by_id=user_aud.id, version=4
            )
            db.add(o6); db.flush()
            make_trail(db, o6, user_reg, "创建尾货处理单", None, OrderStatus.DRAFT,
                       remark="创建羊毛衫尾货",
                       created_at_val=today - timedelta(days=1))
            make_trail(db, o6, user_reg, "登记提交核验/发起补正",
                       OrderStatus.DRAFT, OrderStatus.PENDING_AUDIT,
                       remark="提交核验",
                       created_at_val=today - timedelta(hours=20))
            make_trail(db, o6, user_aud, "主管核验通过-送复核",
                       OrderStatus.PENDING_AUDIT, OrderStatus.PENDING_REVIEW,
                       remark="核验通过",
                       created_at_val=today - timedelta(hours=5))
            make_trail(db, o6, user_aud, "主管标记并发冲突",
                       OrderStatus.PENDING_REVIEW, OrderStatus.CONFLICT,
                       remark="检测到登记员仍在修改，版本冲突，请登记员刷新后重新操作",
                       created_at_val=today - timedelta(hours=2))

            o7 = TailGoodsOrder(
                order_no="WH-2024-0041", style_no="FZ-G520",
                style_name="秋冬运动套装", fabric_type="速干弹力",
                total_qty=350, tail_qty=15, unit_price="¥228.00",
                tail_reason="印花位置偏差，剩余尾货",
                evidence_url="", status=OrderStatus.DRAFT,
                process_deadline=(today + timedelta(days=7)).date(),
                created_at=today - timedelta(hours=5),
                updated_at=today - timedelta(hours=5),
                created_by_id=user_reg.id, version=1
            )
            db.add(o7); db.flush()
            make_trail(db, o7, user_reg, "创建尾货处理单", None, OrderStatus.DRAFT,
                       remark="创建运动套装尾货（草稿）",
                       created_at_val=today - timedelta(hours=5))

            o8 = TailGoodsOrder(
                order_no="WH-2024-0018", style_no="FZ-H630",
                style_name="中老年加绒外套", fabric_type="摇粒绒",
                total_qty=450, tail_qty=31, unit_price="¥148.00",
                tail_reason="缝制线迹不符要求，剩余尾货",
                evidence_url="https://img.example.com/wh018.jpg",
                status=OrderStatus.REVIEW_APPROVED,
                repair_plan="进入尾货特卖渠道",
                process_deadline=(today + timedelta(days=1)).date(),
                created_at=today - timedelta(days=10),
                updated_at=today - timedelta(days=2),
                registered_at=today - timedelta(days=9),
                audited_at=today - timedelta(days=6),
                reviewed_at=today - timedelta(days=2),
                created_by_id=user_reg.id, processed_by_id=user_aud.id,
                reviewed_by_id=user_rev.id, version=4
            )
            db.add(o8); db.flush()
            make_trail(db, o8, user_reg, "创建尾货处理单", None, OrderStatus.DRAFT,
                       remark="创建中老年外套尾货",
                       created_at_val=today - timedelta(days=10))
            make_trail(db, o8, user_reg, "登记提交核验/发起补正",
                       OrderStatus.DRAFT, OrderStatus.PENDING_AUDIT,
                       remark="提交核验",
                       created_at_val=today - timedelta(days=9))
            make_trail(db, o8, user_aud, "主管核验通过-送复核",
                       OrderStatus.PENDING_AUDIT, OrderStatus.PENDING_REVIEW,
                       remark="核验通过",
                       created_at_val=today - timedelta(days=6))
            make_trail(db, o8, user_rev, "复核通过",
                       OrderStatus.PENDING_REVIEW, OrderStatus.REVIEW_APPROVED,
                       remark="复核通过，待归档",
                       created_at_val=today - timedelta(days=2))

            o9 = TailGoodsOrder(
                order_no="WH-2024-0045", style_no="FZ-J710",
                style_name="女士加绒牛仔裤", fabric_type="牛仔棉弹力",
                total_qty=550, tail_qty=38, unit_price="¥168.00",
                tail_reason="裤长尺寸超差，剩余尾货38条",
                evidence_url="https://img.example.com/wh045.jpg",
                status=OrderStatus.PENDING_AUDIT,
                repair_plan="待核验后决定处理方式",
                process_deadline=(today + timedelta(days=6)).date(),
                created_at=today - timedelta(hours=20),
                updated_at=today - timedelta(hours=16),
                registered_at=today - timedelta(hours=16),
                created_by_id=user_reg.id, version=2
            )
            db.add(o9); db.flush()
            make_trail(db, o9, user_reg, "创建尾货处理单", None, OrderStatus.DRAFT,
                       remark="创建牛仔裤尾货",
                       created_at_val=today - timedelta(hours=20))
            make_trail(db, o9, user_reg, "登记提交核验/发起补正",
                       OrderStatus.DRAFT, OrderStatus.PENDING_AUDIT,
                       remark="提交核验",
                       created_at_val=today - timedelta(hours=16))

            o10 = TailGoodsOrder(
                order_no="WH-2024-0048", style_no="FZ-K820",
                style_name="女士打底衫", fabric_type="莫代尔棉",
                total_qty=650, tail_qty=42, unit_price="¥68.00",
                tail_reason="领口变形，尾货处理",
                evidence_url="https://img.example.com/wh048.jpg",
                status=OrderStatus.APPROVED,
                repair_plan="进入工厂内购渠道",
                process_deadline=(today + timedelta(days=4)).date(),
                created_at=today - timedelta(days=3),
                updated_at=today - timedelta(hours=8),
                registered_at=today - timedelta(days=2),
                audited_at=today - timedelta(hours=8),
                created_by_id=user_reg.id, processed_by_id=user_aud.id, version=3
            )
            db.add(o10); db.flush()
            make_trail(db, o10, user_reg, "创建尾货处理单", None, OrderStatus.DRAFT,
                       remark="创建打底衫尾货",
                       created_at_val=today - timedelta(days=3))
            make_trail(db, o10, user_reg, "登记提交核验/发起补正",
                       OrderStatus.DRAFT, OrderStatus.PENDING_AUDIT,
                       remark="提交核验",
                       created_at_val=today - timedelta(days=2))
            make_trail(db, o10, user_aud, "主管核验通过-送复核",
                       OrderStatus.PENDING_AUDIT, OrderStatus.PENDING_REVIEW,
                       remark="核验通过，准备送复核",
                       created_at_val=today - timedelta(hours=8))

            ob1 = TailGoodsOrder(
                order_no="WH-BATCH-001", style_no="BZ-001",
                style_name="批量-羊绒围巾", fabric_type="羊毛",
                total_qty=1000, tail_qty=50, unit_price="¥88.00",
                tail_reason="批量导入：整单50条尾货围巾",
                evidence_url="https://img.example.com/batch001.jpg",
                status=OrderStatus.DRAFT,
                process_deadline=(today + timedelta(days=10)).date(),
                created_at=today - timedelta(days=2),
                updated_at=today - timedelta(days=2),
                created_by_id=user_reg.id, version=1
            )
            db.add(ob1); db.flush()
            make_trail(db, ob1, user_reg, "批量导入创建", None, OrderStatus.DRAFT,
                       remark="批次导入创建（新增）",
                       created_at_val=today - timedelta(days=2))

            ob2 = TailGoodsOrder(
                order_no="WH-BATCH-002", style_no="BZ-002",
                style_name="批量-棒球帽", fabric_type="棉",
                total_qty=500, tail_qty=25, unit_price="¥38.00",
                tail_reason="批量导入：订单取消剩余25顶帽子",
                evidence_url="https://img.example.com/batch002.jpg",
                status=OrderStatus.DRAFT,
                process_deadline=(today + timedelta(days=10)).date(),
                created_at=today - timedelta(days=2),
                updated_at=today - timedelta(days=2),
                created_by_id=user_reg.id, version=1
            )
            db.add(ob2); db.flush()
            make_trail(db, ob2, user_reg, "批量导入创建", None, OrderStatus.DRAFT,
                       remark="批次导入创建（新增）",
                       created_at_val=today - timedelta(days=2))

            ob3 = TailGoodsOrder(
                order_no="WH-BATCH-003", style_no="BZ-003",
                style_name="批量-皮手套", fabric_type="皮",
                total_qty=300, tail_qty=18, unit_price="¥128.00",
                tail_reason="批量导入：尺码不全18副手套",
                evidence_url="https://img.example.com/batch003.jpg",
                status=OrderStatus.DRAFT,
                process_deadline=(today + timedelta(days=10)).date(),
                created_at=today - timedelta(days=2),
                updated_at=today - timedelta(days=2),
                created_by_id=user_reg.id, version=1
            )
            db.add(ob3); db.flush()
            make_trail(db, ob3, user_reg, "批量导入创建", None, OrderStatus.DRAFT,
                       remark="批次导入创建（新增）",
                       created_at_val=today - timedelta(days=2))

            ob4 = TailGoodsOrder(
                order_no="WH-BATCH-004", style_no="BZ-004",
                style_name="批量-牛皮腰带", fabric_type="皮革",
                total_qty=400, tail_qty=22, unit_price="¥68.00",
                tail_reason="批量导入：金属扣色差22条腰带",
                evidence_url="https://img.example.com/batch004.jpg",
                status=OrderStatus.DRAFT,
                process_deadline=(today + timedelta(days=10)).date(),
                created_at=today - timedelta(days=3),
                updated_at=today - timedelta(days=2),
                created_by_id=user_reg.id, version=2
            )
            db.add(ob4); db.flush()
            make_trail(db, ob4, user_reg, "创建尾货处理单", None, OrderStatus.DRAFT,
                       remark="创建腰带尾货",
                       created_at_val=today - timedelta(days=3))
            make_trail(db, ob4, user_reg, "批量导入覆盖更新",
                       OrderStatus.DRAFT, OrderStatus.DRAFT,
                       remark="批次导入覆盖：更新尾货原因为金属扣色差",
                       created_at_val=today - timedelta(days=2))

            db.commit()
            print("  已创建 14 个尾货处理单（含 4 批量导入新增 + 1 批量导入覆盖 + 4 类异常）")

        existing_batches = db.query(BatchImport).count()
        if existing_batches > 0:
            print(f"检测到已有 {existing_batches} 个批次记录，跳过")
        else:
            print("创建批量导入演示批次...")
            today = datetime.utcnow()

            o1_ref = db.query(TailGoodsOrder).filter(TailGoodsOrder.order_no == "WH-2024-0001").first()
            o7_ref = db.query(TailGoodsOrder).filter(TailGoodsOrder.order_no == "WH-2024-0041").first()
            o8_ref = db.query(TailGoodsOrder).filter(TailGoodsOrder.order_no == "WH-2024-0018").first()
            ob1_ref = db.query(TailGoodsOrder).filter(TailGoodsOrder.order_no == "WH-BATCH-001").first()
            ob2_ref = db.query(TailGoodsOrder).filter(TailGoodsOrder.order_no == "WH-BATCH-002").first()
            ob3_ref = db.query(TailGoodsOrder).filter(TailGoodsOrder.order_no == "WH-BATCH-003").first()
            ob4_ref = db.query(TailGoodsOrder).filter(TailGoodsOrder.order_no == "WH-BATCH-004").first()

            demo_batch = BatchImport(
                batch_no="B" + datetime.now().strftime("%Y%m%d") + "001001",
                file_name="尾货处理单-12月第3周导入.xlsx.csv",
                total_count=8, success_count=5, fail_count=1,
                conflict_count=2, new_count=3, overwrite_count=2,
                status="部分完成", imported_at=today - timedelta(days=2),
                imported_by_id=user_reg.id
            )
            db.add(demo_batch); db.flush()

            batch_items_demo = [
                BatchImportItem(
                    batch_import_id=demo_batch.id, row_index=1,
                    order_no="WH-BATCH-001", status=BatchItemStatus.NEW,
                    order_id=ob1_ref.id if ob1_ref else None,
                    detail="新增成功，已创建单据（待登记）",
                    raw_data=json.dumps({"order_no":"WH-BATCH-001","style_no":"BZ-001","style_name":"批量-羊绒围巾","fabric_type":"羊毛","total_qty":1000,"tail_qty":50,"unit_price":"¥88.00","tail_reason":"批量导入：整单50条尾货围巾"}, ensure_ascii=False)),
                BatchImportItem(
                    batch_import_id=demo_batch.id, row_index=2,
                    order_no="WH-BATCH-002", status=BatchItemStatus.NEW,
                    order_id=ob2_ref.id if ob2_ref else None,
                    detail="新增成功，已创建单据（待登记）",
                    raw_data=json.dumps({"order_no":"WH-BATCH-002","style_no":"BZ-002","style_name":"批量-棒球帽","fabric_type":"棉","total_qty":500,"tail_qty":25,"unit_price":"¥38.00","tail_reason":"批量导入：订单取消剩余25顶帽子"}, ensure_ascii=False)),
                BatchImportItem(
                    batch_import_id=demo_batch.id, row_index=3,
                    order_no="WH-2024-0001", status=BatchItemStatus.CONFLICT,
                    order_id=o1_ref.id if o1_ref else None,
                    detail="单号 WH-2024-0001 已归档，不可覆盖，需先解除归档",
                    last_error="单号 WH-2024-0001 已归档，不可覆盖，需先解除归档",
                    retry_count=1,
                    raw_data=json.dumps({"order_no":"WH-2024-0001","style_no":"OVER","style_name":"覆盖失败-已归档"}, ensure_ascii=False)),
                BatchImportItem(
                    batch_import_id=demo_batch.id, row_index=4,
                    order_no="WH-BATCH-003", status=BatchItemStatus.NEW,
                    order_id=ob3_ref.id if ob3_ref else None,
                    detail="新增成功，已创建单据（待登记）",
                    raw_data=json.dumps({"order_no":"WH-BATCH-003","style_no":"BZ-003","style_name":"批量-皮手套","fabric_type":"皮","total_qty":300,"tail_qty":18,"unit_price":"¥128.00","tail_reason":"批量导入：尺码不全18副手套"}, ensure_ascii=False)),
                BatchImportItem(
                    batch_import_id=demo_batch.id, row_index=5,
                    order_no="WH-2024-0041", status=BatchItemStatus.OVERWRITE,
                    order_id=o7_ref.id if o7_ref else None,
                    detail="覆盖成功，已更新单据（待登记）",
                    raw_data=json.dumps({"order_no":"WH-2024-0041","tail_reason":"批量覆盖更新原因"}, ensure_ascii=False)),
                BatchImportItem(
                    batch_import_id=demo_batch.id, row_index=6,
                    order_no="WH-2024-0018", status=BatchItemStatus.CONFLICT,
                    order_id=o8_ref.id if o8_ref else None,
                    detail="单号 WH-2024-0018 复核通过待归档，不可覆盖",
                    last_error="单号 WH-2024-0018 复核通过待归档，不可覆盖",
                    retry_count=1,
                    raw_data=json.dumps({"order_no":"WH-2024-0018","style_no":"OVER2"}, ensure_ascii=False)),
                BatchImportItem(
                    batch_import_id=demo_batch.id, row_index=7,
                    order_no="WH-BATCH-004", status=BatchItemStatus.OVERWRITE,
                    order_id=ob4_ref.id if ob4_ref else None,
                    detail="覆盖成功，已更新单据（待登记）",
                    raw_data=json.dumps({"order_no":"WH-BATCH-004","style_no":"BZ-004","style_name":"批量-牛皮腰带","fabric_type":"皮革","total_qty":400,"tail_qty":22,"tail_reason":"批量导入：金属扣色差22条腰带"}, ensure_ascii=False)),
                BatchImportItem(
                    batch_import_id=demo_batch.id, row_index=8,
                    order_no="ROW8", status=BatchItemStatus.FAILED,
                    detail="缺少必填字段: order_no",
                    last_error="缺少尾货处理单号（order_no），无法创建单据",
                    retry_count=1,
                    raw_data=json.dumps({"style_no":"BZ-005","style_name":"缺少单号的行"}, ensure_ascii=False)),
            ]
            for item in batch_items_demo:
                db.add(item)
            db.flush()

            retry_batch = BatchImport(
                batch_no="B" + datetime.now().strftime("%Y%m%d") + "001001" + "-R1",
                file_name="尾货处理单-12月第3周导入.xlsx.csv (重试)",
                total_count=4, success_count=1, fail_count=1,
                conflict_count=2, new_count=0, overwrite_count=1,
                status="部分完成", imported_at=today - timedelta(days=1),
                imported_by_id=user_reg.id, retry_parent_id=demo_batch.id
            )
            db.add(retry_batch); db.flush()

            retry_items = [
                BatchImportItem(
                    batch_import_id=retry_batch.id, row_index=3,
                    order_no="WH-2024-0001", status=BatchItemStatus.CONFLICT,
                    order_id=o1_ref.id if o1_ref else None,
                    retry_count=1,
                    detail="重试冲突：单据已归档，不可覆盖",
                    last_error="重试冲突：单据已归档，不可覆盖，需先解除归档",
                    raw_data=json.dumps({"order_no":"WH-2024-0001","style_no":"OVER","style_name":"覆盖失败-已归档"}, ensure_ascii=False)),
                BatchImportItem(
                    batch_import_id=retry_batch.id, row_index=6,
                    order_no="WH-2024-0018", status=BatchItemStatus.CONFLICT,
                    order_id=o8_ref.id if o8_ref else None,
                    retry_count=1,
                    detail="重试冲突：单据复核通过待归档，不可覆盖",
                    last_error="重试冲突：单据复核通过待归档，不可覆盖",
                    raw_data=json.dumps({"order_no":"WH-2024-0018","style_no":"OVER2"}, ensure_ascii=False)),
                BatchImportItem(
                    batch_import_id=retry_batch.id, row_index=7,
                    order_no="WH-BATCH-004", status=BatchItemStatus.RETRIED,
                    order_id=ob4_ref.id if ob4_ref else None,
                    retry_count=1,
                    detail="重试覆盖成功，已更新单据（待登记）",
                    raw_data=json.dumps({"order_no":"WH-BATCH-004","style_no":"BZ-004","style_name":"批量-牛皮腰带","fabric_type":"皮革","total_qty":400,"tail_qty":22,"tail_reason":"重试覆盖更新"}, ensure_ascii=False)),
                BatchImportItem(
                    batch_import_id=retry_batch.id, row_index=8,
                    order_no="ROW8", status=BatchItemStatus.FAILED,
                    order_id=None,
                    retry_count=1,
                    detail="单号缺失或为占位号，重试仍无法创建尾货处理单",
                    last_error="重试失败：缺少合法尾货处理单号，禁止创建单据。缺少尾货处理单号（order_no），无法创建单据",
                    raw_data=json.dumps({"style_no":"BZ-005","style_name":"缺少单号的行"}, ensure_ascii=False)),
            ]
            for ri in retry_items:
                db.add(ri)
            db.commit()

            if ob4_ref is not None:
                make_trail(db, ob4_ref, user_reg, "批量重试覆盖更新",
                           OrderStatus.DRAFT, OrderStatus.DRAFT,
                           remark=f"重试批次 {retry_batch.batch_no} 覆盖更新尾货描述",
                           created_at_val=today - timedelta(days=1))
                db.commit()

            print("  已创建 2 个批量导入演示批次（含 1 个重试批次）")
            print("  【原始批次 Bxxx001001】:")
            print("  - 新增 3 条: WH-BATCH-001/002/003 → 均创建真实单据，order_id 关联，有审计轨迹")
            print("  - 覆盖 2 条: WH-2024-0041、WH-BATCH-004 → 均关联 order_id，有覆盖更新审计轨迹")
            print("  - 冲突 2 条: WH-2024-0001(已归档)、WH-2024-0018(复核通过) → 均关联 order_id 可查看，原因明确")
            print("  - 失败 1 条: ROW8 占位号 → order_id=None，不污染订单列表，retry_count=1")
            print("  【重试批次 Bxxx001001-R1】retry_parent_id 关联原始批次:")
            print("  - 重试冲突 2 条: WH-2024-0001(已归档)、WH-2024-0018(复核通过) → 均仍冲突，保留 order_id")
            print("  - 重试成功 1 条: WH-BATCH-004 覆盖更新 → 写入「批量重试覆盖更新」审计轨迹，order_id 关联")
            print("  - 重试失败 1 条: ROW8 → 明确说明缺少合法单号，禁止创建，order_id=None，不污染订单列表")

        print("\n" + "=" * 60)
        print("Seed 数据初始化完成！")
        print("=" * 60)
        print("三类岗位演示账号：")
        print("  尾货处理登记员:      dengji / 123456")
        print("  尾货处理审核主管:    shenhe / 123456")
        print("  服装加工厂复核负责人: fuhe  / 123456")
        print("四类异常演示数据：")
        print("  - 缺材料:   WH-2024-0022  (登记员入口补正)")
        print("  - 逾期:     WH-2024-0027  (登记员入口补正)")
        print("  - 退回:     WH-2024-0031  (登记员入口补正)")
        print("  - 并发冲突: WH-2024-0036  (登记员入口补正)")
        print("批量导入演示数据：")
        print("  - 新增 3 条: WH-BATCH-001/002/003")
        print("  - 覆盖 2 条: WH-2024-0041、WH-BATCH-004")
        print("  - 冲突 2 条: WH-2024-0001(已归档)、WH-2024-0018(复核通过)")
        print("  - 失败 1 条: 缺少单号")

    finally:
        db.close()


if __name__ == "__main__":
    seed()
