import os
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from app.database import SessionLocal, Base, engine
from app import models, auth
from app.models import (
    RoleEnum, OrderStatusEnum, PriorityEnum, WarningLevelEnum
)


def seed_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        users_data = [
            {
                "username": "window01",
                "full_name": "张小窗（窗口人员）",
                "password": "123456",
                "role": RoleEnum.WINDOW_STAFF,
                "phone": "13800000001",
            },
            {
                "username": "meter01",
                "full_name": "李抄表（抄表主管）",
                "password": "123456",
                "role": RoleEnum.METER_SUPERVISOR,
                "phone": "13800000002",
            },
            {
                "username": "manager01",
                "full_name": "王营业（营业经理）",
                "password": "123456",
                "role": RoleEnum.BUSINESS_MANAGER,
                "phone": "13800000003",
            },
            {
                "username": "window02",
                "full_name": "赵服务（窗口人员）",
                "password": "123456",
                "role": RoleEnum.WINDOW_STAFF,
                "phone": "13800000004",
            },
        ]

        users = []
        for u in users_data:
            user = models.User(
                username=u["username"],
                full_name=u["full_name"],
                hashed_password=auth.get_password_hash(u["password"]),
                role=u["role"],
                phone=u["phone"],
                is_active=True,
            )
            db.add(user)
            users.append(user)
        db.flush()

        window1, meter1, manager1, window2 = users[0], users[1], users[2], users[3]
        now = datetime.now(timezone.utc)

        def make_order(
            no_suffix,
            status,
            creator,
            assignee,
            priority,
            hours_from_now_deadline,
            user_name,
            user_phone,
            user_address,
            leak_type,
            leak_location,
            report_desc,
            report_source="电话报修",
            repair_team=None,
            repair_result=None,
            visit_result=None,
            user_satisfaction=None,
        ):
            deadline = now + timedelta(hours=hours_from_now_deadline)
            order = models.RepairOrder(
                order_no=f"QX{datetime.now().strftime('%Y%m%d')}{no_suffix:04d}",
                status=status,
                priority=priority,
                created_by_id=creator.id,
                assigned_to_id=assignee.id if assignee else None,
                deadline=deadline,
                report_source=report_source,
                user_name=user_name,
                user_phone=user_phone,
                user_address=user_address,
                leak_type=leak_type,
                leak_location=leak_location,
                report_desc=report_desc,
                report_time=now - timedelta(hours=2),
                repair_team=repair_team,
                repair_result=repair_result,
                visit_result=visit_result,
                user_satisfaction=user_satisfaction,
            )

            if status in [
                OrderStatusEnum.DISPATCHED,
                OrderStatusEnum.REPAIRING,
                OrderStatusEnum.REPAIR_COMPLETED,
            ]:
                order.dispatched_at = now - timedelta(hours=1)
                order.dispatch_note = "请尽快处理"

            if status in [OrderStatusEnum.REPAIRING, OrderStatusEnum.REPAIR_COMPLETED]:
                order.repair_start_time = now - timedelta(minutes=30)
                order.repair_materials = "DN25水表1只,密封垫2个"
                order.repair_cost = "180元"

            if status == OrderStatusEnum.REPAIR_COMPLETED:
                order.repair_end_time = now - timedelta(minutes=10)

            if status in [
                OrderStatusEnum.VISIT_COMPLETED,
                OrderStatusEnum.PENDING_REVIEW,
                OrderStatusEnum.ARCHIVED,
            ]:
                order.repair_start_time = now - timedelta(hours=3)
                order.repair_end_time = now - timedelta(hours=2)
                order.repair_materials = "DN25水表1只,密封垫2个"
                order.repair_cost = "180元"
                order.visited_at = now - timedelta(hours=1)

            if status == OrderStatusEnum.PENDING_REVIEW:
                order.review_note = "材料齐全，待经理复核"

            if status == OrderStatusEnum.ARCHIVED:
                order.archived_at = now - timedelta(minutes=30)
                order.reviewed_at = now - timedelta(minutes=30)
                order.review_note = "复核通过，予以归档"

            if status == OrderStatusEnum.RETURNED:
                order.return_reason = "抢修结果描述不清晰，请补正现场照片和详细说明"
                order.abnormal_reason = "证据不足"

            return order

        orders = []

        orders.append(make_order(
            1, OrderStatusEnum.DRAFT, window1, None,
            PriorityEnum.HIGH, 48,
            "刘大爷", "13912345678", "朝阳区光华路甲8号院3号楼2单元501",
            "水表漏水", "楼道入户水表处",
            "用户反映水表玻璃破裂向外渗水，已临时关闭表前阀",
        ))

        orders.append(make_order(
            2, OrderStatusEnum.DRAFT, window2, None,
            PriorityEnum.MEDIUM, 72,
            "陈女士", "13622334455", "海淀区中关村南大街5号院7号楼101",
            "水龙头漏水", "厨房洗菜池水龙头",
            "水龙头接口处持续滴水，约10滴/分钟",
            report_source="微信公众号",
        ))

        orders.append(make_order(
            11, OrderStatusEnum.PENDING_DISPATCH, window1, None,
            PriorityEnum.URGENT, 4,
            "王师傅", "13500001111", "西城区金融街15号院2号楼地下车库",
            "主管道爆裂", "地下车库B2层消防主管道",
            "主管道接口爆裂，水柱喷射约1米高，车库已有积水，需紧急处理",
        ))
        orders[-1].abnormal_reason = "高优先级，需立即处理"

        orders.append(make_order(
            12, OrderStatusEnum.PENDING_DISPATCH, window2, None,
            PriorityEnum.HIGH, 12,
            "阳光物业", "010-88887777", "东城区东直门外大街48号院",
            "消防栓漏水", "小区东门入口消防栓",
            "物业巡检发现消防栓底部渗水，地面已有明显水迹",
        ))

        orders.append(make_order(
            21, OrderStatusEnum.DISPATCHED, window1, meter1,
            PriorityEnum.HIGH, 8,
            "李老师", "13700008888", "丰台区方庄芳城园一区9号楼4单元302",
            "厕所漏水", "卫生间马桶进水管",
            "马桶进水管老化破裂，漏水较多，已临时关闭总阀",
            repair_team="第一抢修组",
        ))

        orders.append(make_order(
            22, OrderStatusEnum.REPAIRING, window2, meter1,
            PriorityEnum.MEDIUM, -2,
            "张奶奶", "13600009999", "石景山区鲁谷路74号院5号楼1单元102",
            "热水器漏水", "阳台热水器泄压阀",
            "热水器泄压阀持续流水，已通知厂家但建议先上门检查",
            repair_team="第二抢修组",
            repair_result="正在排查原因",
        ))
        orders[-1].abnormal_reason = "已逾期2小时"

        orders.append(make_order(
            31, OrderStatusEnum.REPAIR_COMPLETED, window1, meter1,
            PriorityEnum.MEDIUM, 24,
            "周先生", "13800007777", "通州区新华大街99号院1号楼803",
            "水管漏水", "厨房水槽下方冷水管",
            "水槽下水管接口松脱，橱柜内积水",
            repair_team="第一抢修组",
            repair_result="重新紧固软管接口，缠绕生料带，测试无漏水",
        ))

        orders.append(make_order(
            32, OrderStatusEnum.REPAIR_COMPLETED, window2, meter1,
            PriorityEnum.LOW, -5,
            "吴阿姨", "13500006666", "昌平区回龙观龙泽苑西区12号楼3单元",
            "滴水", "卫生间面盆龙头",
            "面盆龙头关闭后仍有轻微滴水现象",
            repair_team="第三抢修组",
            repair_result="更换龙头阀芯，测试正常",
        ))
        orders[-1].abnormal_reason = "已经逾期，尚未回访"

        orders.append(make_order(
            41, OrderStatusEnum.VISIT_COMPLETED, window1, meter1,
            PriorityEnum.MEDIUM, 24,
            "郑先生", "13900005555", "大兴区黄村西大街65号院4号楼201",
            "水表故障", "厨房内入户水表",
            "水表指针不转，已持续3天",
            repair_team="第二抢修组",
            repair_result="更换同型号水表一只，已铅封",
            visit_result="正常",
            user_satisfaction=5,
        ))
        orders[-1].visit_remark = "用户表示满意，水表运转正常"

        orders.append(make_order(
            51, OrderStatusEnum.PENDING_REVIEW, window1, meter1,
            PriorityEnum.HIGH, 36,
            "钱女士", "13700004444", "朝阳区建国路88号SOHO现代城A座1208",
            "暖气管漏水", "卫生间暖气支管接口",
            "暖气试水时发现接口处渗水",
            report_source="热线96116",
            repair_team="第一抢修组",
            repair_result="更换橡胶垫片，加压测试无渗漏",
            visit_result="满意",
            user_satisfaction=5,
        ))
        orders[-1].visit_remark = "用户对抢修速度和服务态度都非常满意"

        orders.append(make_order(
            52, OrderStatusEnum.PENDING_REVIEW, window2, meter1,
            PriorityEnum.MEDIUM, -10,
            "孙先生", "13600003333", "海淀区学院路15号院家属楼6号楼",
            "屋顶渗水", "厨房天花板上方主水管",
            "厨房天花板渗水，怀疑上层住户主水管问题",
            repair_team="第二抢修组",
            repair_result="维修上层主水管沙眼，配合防水处理",
            visit_result="基本满意",
            user_satisfaction=3,
        ))
        orders[-1].abnormal_reason = "临期，截止前10小时提交复核"
        orders[-1].visit_remark = "用户担心后续是否还会渗水，需要观察"

        orders.append(make_order(
            61, OrderStatusEnum.RETURNED, window2, meter1,
            PriorityEnum.HIGH, 48,
            "冯女士", "13800002222", "西城区月坛南街12号院8号楼4门601",
            "下水管道返水", "厨房水槽下水口",
            "水槽下水速度变慢并偶尔返水，怀疑主管堵塞",
            repair_team="第三抢修组",
            repair_result="高压水枪疏通管道",
            visit_result="待观察",
            user_satisfaction=2,
        ))
        orders[-1].visit_remark = "用户担心管道老化，建议更换"

        orders.append(make_order(
            71, OrderStatusEnum.ARCHIVED, window1, meter1,
            PriorityEnum.MEDIUM, 72,
            "褚大爷", "13500001111", "丰台区南三环中路67号院2号楼",
            "水表自转", "户内总水表",
            "不用水时水表仍缓慢转动，怀疑暗漏",
            repair_team="第一抢修组",
            repair_result="检查马桶水箱进水阀老化，更换后正常",
            visit_result="满意",
            user_satisfaction=5,
        ))
        orders[-1].visit_remark = "三天后再次确认水表正常，无异常"

        orders.append(make_order(
            72, OrderStatusEnum.ARCHIVED, window2, meter1,
            PriorityEnum.LOW, 120,
            "卫女士", "13700009999", "石景山区古城大街1号院11号楼",
            "淋浴头漏水", "卫生间淋浴龙头",
            "淋浴开关关闭后仍从喷头滴水",
            report_source="APP报修",
            repair_team="第二抢修组",
            repair_result="清洗淋浴龙头过滤网、更换阀芯",
            visit_result="非常满意",
            user_satisfaction=5,
        ))
        orders[-1].visit_remark = "用户对抢修人员的专业态度高度评价"

        for o in orders:
            db.add(o)
        db.flush()

        demo_evidences = []
        for i, o in enumerate(orders[:6]):
            demo_evidences.append(models.Evidence(
                order_id=o.id,
                evidence_type="photo",
                file_name=f"现场照片_{o.order_no}_1.jpg",
                file_url=f"/static/evidences/photo_{i+1}.jpg",
                description="报漏时现场拍摄",
                stage="report",
                uploaded_by=o.created_by_id,
            ))
        for e in demo_evidences:
            db.add(e)

        db.flush()

        def op(o, op_name, user, detail, stage=None, old=None, new=None):
            return models.OperationLog(
                order_id=o.id,
                operator_id=user.id,
                operation=op_name,
                stage=stage,
                old_status=old,
                new_status=new,
                detail=detail,
                created_at=now - timedelta(minutes=5),
            )

        logs = []
        for o in orders:
            logs.append(op(o, "创建工单", o.created_by, "录入报漏报修信息",
                            "report", None, OrderStatusEnum.DRAFT.value))

            if o.status == OrderStatusEnum.ARCHIVED:
                logs.append(op(o, "提交派单", o.created_by, "信息齐全提交派单",
                                "report", OrderStatusEnum.DRAFT.value,
                                OrderStatusEnum.PENDING_DISPATCH.value))
                logs.append(op(o, "派单", meter1, f"指派{o.repair_team}上门",
                                "dispatch", OrderStatusEnum.PENDING_DISPATCH.value,
                                OrderStatusEnum.DISPATCHED.value))
                logs.append(op(o, "开始抢修", meter1, "抢修人员到达现场",
                                "dispatch", OrderStatusEnum.DISPATCHED.value,
                                OrderStatusEnum.REPAIRING.value))
                logs.append(op(o, "抢修完成", meter1, o.repair_result or "处理完毕",
                                "dispatch", OrderStatusEnum.REPAIRING.value,
                                OrderStatusEnum.REPAIR_COMPLETED.value))
                logs.append(op(o, "回访完成", o.created_by,
                                f"满意度{o.user_satisfaction}分",
                                "visit", OrderStatusEnum.REPAIR_COMPLETED.value,
                                OrderStatusEnum.VISIT_COMPLETED.value))
                logs.append(op(o, "提交复核", o.created_by, "提交营业经理复核",
                                "visit", OrderStatusEnum.VISIT_COMPLETED.value,
                                OrderStatusEnum.PENDING_REVIEW.value))
                logs.append(op(o, "归档", manager1, o.review_note or "复核通过",
                                "review", OrderStatusEnum.PENDING_REVIEW.value,
                                OrderStatusEnum.ARCHIVED.value))

            elif o.status == OrderStatusEnum.PENDING_REVIEW:
                logs.append(op(o, "提交派单", o.created_by, "信息齐全提交派单",
                                "report", OrderStatusEnum.DRAFT.value,
                                OrderStatusEnum.PENDING_DISPATCH.value))
                logs.append(op(o, "派单", meter1, f"指派{o.repair_team}",
                                "dispatch", OrderStatusEnum.PENDING_DISPATCH.value,
                                OrderStatusEnum.DISPATCHED.value))
                logs.append(op(o, "抢修完成", meter1, o.repair_result or "",
                                "dispatch", OrderStatusEnum.REPAIRING.value,
                                OrderStatusEnum.REPAIR_COMPLETED.value))
                logs.append(op(o, "回访完成", o.created_by,
                                f"满意度{o.user_satisfaction}分",
                                "visit", OrderStatusEnum.REPAIR_COMPLETED.value,
                                OrderStatusEnum.VISIT_COMPLETED.value))
                logs.append(op(o, "提交复核", o.created_by, "等待经理复核",
                                "visit", OrderStatusEnum.VISIT_COMPLETED.value,
                                OrderStatusEnum.PENDING_REVIEW.value))

            elif o.status == OrderStatusEnum.RETURNED:
                logs.append(op(o, "提交派单", o.created_by, "",
                                "report", OrderStatusEnum.DRAFT.value,
                                OrderStatusEnum.PENDING_DISPATCH.value))
                logs.append(op(o, "派单", meter1, f"指派{o.repair_team}",
                                "dispatch", OrderStatusEnum.PENDING_DISPATCH.value,
                                OrderStatusEnum.DISPATCHED.value))
                logs.append(op(o, "抢修完成", meter1, o.repair_result or "",
                                "dispatch", OrderStatusEnum.REPAIRING.value,
                                OrderStatusEnum.REPAIR_COMPLETED.value))
                logs.append(op(o, "回访完成", o.created_by,
                                f"满意度{o.user_satisfaction}分",
                                "visit", OrderStatusEnum.REPAIR_COMPLETED.value,
                                OrderStatusEnum.VISIT_COMPLETED.value))
                logs.append(op(o, "提交复核", o.created_by, "",
                                "visit", OrderStatusEnum.VISIT_COMPLETED.value,
                                OrderStatusEnum.PENDING_REVIEW.value))
                logs.append(op(o, "退回工单", manager1, o.return_reason or "",
                                "review", OrderStatusEnum.PENDING_REVIEW.value,
                                OrderStatusEnum.RETURNED.value))

            elif o.status in [OrderStatusEnum.REPAIR_COMPLETED,
                              OrderStatusEnum.VISIT_COMPLETED]:
                logs.append(op(o, "提交派单", o.created_by, "",
                                "report", OrderStatusEnum.DRAFT.value,
                                OrderStatusEnum.PENDING_DISPATCH.value))
                logs.append(op(o, "派单", meter1, f"指派{o.repair_team}",
                                "dispatch", OrderStatusEnum.PENDING_DISPATCH.value,
                                OrderStatusEnum.DISPATCHED.value))
                logs.append(op(o, "开始抢修", meter1, "",
                                "dispatch", OrderStatusEnum.DISPATCHED.value,
                                OrderStatusEnum.REPAIRING.value))
                logs.append(op(o, "抢修完成", meter1, o.repair_result or "",
                                "dispatch", OrderStatusEnum.REPAIRING.value,
                                OrderStatusEnum.REPAIR_COMPLETED.value))
                if o.status == OrderStatusEnum.VISIT_COMPLETED:
                    logs.append(op(o, "回访完成", o.created_by,
                                    f"满意度{o.user_satisfaction}分",
                                    "visit", OrderStatusEnum.REPAIR_COMPLETED.value,
                                    OrderStatusEnum.VISIT_COMPLETED.value))

            elif o.status in [OrderStatusEnum.DISPATCHED,
                              OrderStatusEnum.REPAIRING]:
                logs.append(op(o, "提交派单", o.created_by, "",
                                "report", OrderStatusEnum.DRAFT.value,
                                OrderStatusEnum.PENDING_DISPATCH.value))
                logs.append(op(o, "派单", meter1, f"指派{o.repair_team or '班组'}",
                                "dispatch", OrderStatusEnum.PENDING_DISPATCH.value,
                                OrderStatusEnum.DISPATCHED.value))
                if o.status == OrderStatusEnum.REPAIRING:
                    logs.append(op(o, "开始抢修", meter1, "已到达现场",
                                    "dispatch", OrderStatusEnum.DISPATCHED.value,
                                    OrderStatusEnum.REPAIRING.value))

            elif o.status == OrderStatusEnum.PENDING_DISPATCH:
                logs.append(op(o, "提交派单", o.created_by, "等待抄表主管派单",
                                "report", OrderStatusEnum.DRAFT.value,
                                OrderStatusEnum.PENDING_DISPATCH.value))

        for log in logs:
            db.add(log)

        db.commit()
        print("=" * 60)
        print("  SQLite seed 完成")
        print("=" * 60)
        print(f"  创建用户: {len(users)} 个")
        print(f"  创建工单: {len(orders)} 条")
        print(f"  创建证据: {len(demo_evidences)} 条")
        print(f"  创建操作记录: {len(logs)} 条")
        print("")
        print("  演示账号（密码均为 123456）：")
        for u in users_data:
            role_cn = {
                "window_staff": "窗口人员",
                "meter_supervisor": "抄表主管",
                "business_manager": "营业经理",
            }[u["role"].value]
            print(f"    - {u['username']:12s}  {u['full_name']}（{role_cn}）")
        print("")
        print("  四类演示数据：")
        print("    1. 草稿/待派单：  窗口人员队列 —— 入口数据录入补正")
        print("    2. 派单/抢修中：  抄表主管队列 —— 过程核对与派单")
        print("    3. 回访/待复核：  多角色衔接 —— 跨阶段流转")
        print("    4. 退回/已归档：  营业经理队列 —— 结果确认闭环")
        print("")
        print("  失败样例（含四类典型错误）：")
        print("    - 缺材料(missing_materials)：草稿缺少用户电话/地址，批量归档触发")
        print("    - 逾期(overdue)：截止时间为负的工单（已逾期2~10小时）")
        print("    - 退回(returned)：营业经理退回工单，附退回原因")
        print("    - 并发冲突(conflict)：更新时使用 X-Expected-Version 头校验")
        print("=" * 60)

    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
