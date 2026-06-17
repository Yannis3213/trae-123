import uuid
from sqlalchemy.orm import Session
from .models import TestDriveApplication, Evidence, ProcessRecord, AuditNote, ExceptionReason, User
from datetime import datetime, timedelta


def init_seed_data(db: Session):
    existing = db.query(TestDriveApplication).first()
    if existing:
        return

    users = [
        User(id="u1", username="advisor", password="advisor123", role="advisor", name="张服务顾问"),
        User(id="u2", username="technician", password="tech123", role="technician", name="李维修技师"),
        User(id="u3", username="manager", password="manager123", role="manager", name="王售后经理"),
    ]
    for u in users:
        if not db.query(User).filter(User.id == u.id).first():
            db.add(u)

    app1 = TestDriveApplication(
        id="app1",
        customer_name="陈先生",
        phone="13800138001",
        id_card="110101199001011234",
        car_model="宝马 325Li",
        test_drive_date="2026-06-20",
        test_drive_time="10:00",
        status="pending_review",
        created_by="u1",
        version=1,
    )
    app2 = TestDriveApplication(
        id="app2",
        customer_name="刘女士",
        phone="13800138002",
        id_card="110101199002022345",
        car_model="奔驰 C260L",
        test_drive_date="2026-06-20",
        test_drive_time="14:00",
        status="review_passed",
        created_by="u1",
        version=2,
    )
    app3 = TestDriveApplication(
        id="app3",
        customer_name="赵先生",
        phone="13800138003",
        id_card="110101199003033456",
        car_model="奥迪 A4L",
        test_drive_date="2026-06-21",
        test_drive_time="09:30",
        status="synced",
        created_by="u1",
        version=3,
    )
    app4 = TestDriveApplication(
        id="app4",
        customer_name="孙先生",
        phone="13800138004",
        id_card="110101199004044567",
        car_model="特斯拉 Model 3",
        test_drive_date="2026-06-21",
        test_drive_time="11:00",
        status="pending_review",
        created_by="u1",
        version=1,
        exception_reason="missing_evidence:缺少驾驶证扫描件",
    )
    app5 = TestDriveApplication(
        id="app5",
        customer_name="周女士",
        phone="13800138005",
        id_card="110101199005055678",
        car_model="比亚迪汉 EV",
        test_drive_date="2026-06-22",
        test_drive_time="15:00",
        status="pending_review",
        created_by="u1",
        version=1,
    )
    app6 = TestDriveApplication(
        id="app6",
        customer_name="吴先生",
        phone="13800138006",
        id_card="110101199006066789",
        car_model="蔚来 ET5",
        test_drive_date="2026-06-23",
        test_drive_time="10:30",
        status="review_passed",
        created_by="u1",
        version=3,
        exception_reason="missing_evidence:缺少风险告知书客户签字",
    )
    app7 = TestDriveApplication(
        id="app7",
        customer_name="郑女士",
        phone="13800138007",
        id_card="110101199007077890",
        car_model="小鹏 G6",
        test_drive_date="2026-06-24",
        test_drive_time="14:30",
        status="pending_review",
        created_by="u1",
        version=1,
        exception_reason="missing_evidence:缺少风险告知书签字",
    )

    db.add_all([app1, app2, app3, app4, app5, app6, app7])

    evidences = [
        Evidence(id="e1", application_id="app1", type="id_card", name="身份证正面.jpg", url="/static/evidence/id1.jpg"),
        Evidence(id="e2", application_id="app1", type="driving_license", name="驾驶证.jpg", url="/static/evidence/license1.jpg"),
        Evidence(id="e3", application_id="app2", type="id_card", name="身份证正面.jpg", url="/static/evidence/id2.jpg"),
        Evidence(id="e4", application_id="app2", type="driving_license", name="驾驶证.jpg", url="/static/evidence/license2.jpg"),
        Evidence(id="e5", application_id="app2", type="signature", name="风险告知书签字.png", url="/static/evidence/sign2.png"),
        Evidence(id="e6", application_id="app3", type="id_card", name="身份证正面.jpg", url="/static/evidence/id3.jpg"),
        Evidence(id="e7", application_id="app3", type="driving_license", name="驾驶证.jpg", url="/static/evidence/license3.jpg"),
        Evidence(id="e8", application_id="app3", type="signature", name="风险告知书签字.png", url="/static/evidence/sign3.png"),
        Evidence(id="e9", application_id="app4", type="id_card", name="身份证正面.jpg", url="/static/evidence/id4.jpg"),
        Evidence(id="e10", application_id="app5", type="id_card", name="身份证正面.jpg", url="/static/evidence/id5.jpg"),
        Evidence(id="e11", application_id="app5", type="driving_license", name="驾驶证.jpg", url="/static/evidence/license5.jpg"),
        Evidence(id="e12", application_id="app5", type="signature", name="风险告知书签字.png", url="/static/evidence/sign5.png"),
        Evidence(id="e13", application_id="app6", type="id_card", name="身份证正面.jpg", url="/static/evidence/id6.jpg"),
        Evidence(id="e14", application_id="app6", type="driving_license", name="驾驶证.jpg", url="/static/evidence/license6.jpg"),
        Evidence(id="e15", application_id="app7", type="id_card", name="身份证正面.jpg", url="/static/evidence/id7.jpg"),
        Evidence(id="e16", application_id="app7", type="driving_license", name="驾驶证.jpg", url="/static/evidence/license7.jpg"),
    ]
    db.add_all(evidences)

    records = [
        ProcessRecord(id="r1", application_id="app1", operator="张服务顾问", operator_role="advisor",
                      action="创建申请", to_status="pending_review", remark="客户主动到店预约试驾"),
        ProcessRecord(id="r2", application_id="app2", operator="张服务顾问", operator_role="advisor",
                      action="创建申请", to_status="pending_review", remark="线上预约客户"),
        ProcessRecord(id="r3", application_id="app2", operator="李维修技师", operator_role="technician",
                      action="确认客户信息", from_status="pending_review", to_status="review_passed",
                      remark="资料齐全，客户信息确认无误，已上传风险告知签字"),
        ProcessRecord(id="r4", application_id="app3", operator="张服务顾问", operator_role="advisor",
                      action="创建申请", to_status="pending_review", remark="老客户推荐"),
        ProcessRecord(id="r5", application_id="app3", operator="李维修技师", operator_role="technician",
                      action="确认客户信息", from_status="pending_review", to_status="review_passed", remark="已确认"),
        ProcessRecord(id="r6", application_id="app3", operator="王售后经理", operator_role="manager",
                      action="风险告知复核通过", from_status="review_passed", to_status="synced",
                      remark="已完成风险告知，可安排试驾"),
        ProcessRecord(id="r7", application_id="app4", operator="张服务顾问", operator_role="advisor",
                      action="创建申请", to_status="pending_review", remark="电话预约"),
        ProcessRecord(id="r8", application_id="app5", operator="张服务顾问", operator_role="advisor",
                      action="创建申请", to_status="pending_review", remark="APP预约"),
        ProcessRecord(id="r9", application_id="app6", operator="张服务顾问", operator_role="advisor",
                      action="创建申请", to_status="pending_review", remark="朋友推荐"),
        ProcessRecord(id="r10", application_id="app6", operator="李维修技师", operator_role="technician",
                      action="确认客户信息", from_status="pending_review", to_status="review_passed",
                      remark="资料齐全，确认通过，待补风险告知签字"),
        ProcessRecord(id="r12", application_id="app6", operator="王售后经理", operator_role="manager",
                      action="风险告知复核驳回", from_status="review_passed", to_status="review_passed",
                      remark="缺少风险告知签字，已通知服务顾问联系客户补签"),
        ProcessRecord(id="r11", application_id="app7", operator="张服务顾问", operator_role="advisor",
                      action="创建申请", to_status="pending_review", remark="展厅到店"),
    ]
    db.add_all(records)

    exceptions = [
        ExceptionReason(id="ex1", application_id="app4", reason_code="missing_evidence",
                        reason_detail="缺少驾驶证扫描件，无法确认客户驾驶资质", reported_by="李维修技师"),
        ExceptionReason(id="ex2", application_id="app7", reason_code="missing_evidence",
                        reason_detail="缺少风险告知书客户签字", reported_by="李维修技师"),
        ExceptionReason(id="ex3", application_id="app6", reason_code="missing_evidence",
                        reason_detail="缺少风险告知书客户签字，无法完成最终同步", reported_by="王售后经理"),
    ]
    db.add_all(exceptions)

    audit_notes = [
        AuditNote(id="n1", application_id="app3", author="王售后经理",
                  content="该客户为老客户，之前已购买过两台车，信用良好。试驾路线已提前安排销售顾问全程陪同。"),
        AuditNote(id="n2", application_id="app2", author="李维修技师",
                  content="客户询问了保修政策和保养费用，已详细解答。客户表示周末有活动，已告知。"),
        AuditNote(id="n3", application_id="app6", author="李维修技师",
                  content="客户信息确认无误，但客户表示下周出差，提醒尽快安排试驾。"),
        AuditNote(id="n4", application_id="app1", author="张服务顾问",
                  content="首次到店客户，对车型非常感兴趣，已留联系方式。"),
        AuditNote(id="n5", application_id="app5", author="王售后经理",
                  content="重点关注客户，竞品对比中，需要加强跟进。"),
    ]
    db.add_all(audit_notes)

    db.commit()
