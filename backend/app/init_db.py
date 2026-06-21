from datetime import date, timedelta, datetime
import random

from .database import Base, engine, SessionLocal
from . import models


def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        _seed_users(db)
        _seed_harvest_records(db)
    finally:
        db.close()


def _seed_users(db):
    if db.query(models.User).first():
        return

    users = [
        models.User(
            username="field01",
            full_name="张大壮",
            role="田间管理员",
            phone="13800000001",
            department="东河种植大队",
        ),
        models.User(
            username="field02",
            full_name="李丰收",
            role="田间管理员",
            phone="13800000002",
            department="西河种植大队",
        ),
        models.User(
            username="tech01",
            full_name="王农技",
            role="农技员",
            phone="13900000001",
            department="农技服务中心",
        ),
        models.User(
            username="tech02",
            full_name="赵科学",
            role="农技员",
            phone="13900000002",
            department="农技服务中心",
        ),
        models.User(
            username="director01",
            full_name="陈主任",
            role="合作社主任",
            phone="13700000001",
            department="合作社管理委员会",
        ),
    ]
    db.add_all(users)
    db.commit()


def _seed_harvest_records(db):
    if db.query(models.HarvestRecord).first():
        return

    field_users = db.query(models.User).filter(models.User.role == "田间管理员").all()
    tech_users = db.query(models.User).filter(models.User.role == "农技员").all()
    director_users = db.query(models.User).filter(models.User.role == "合作社主任").all()

    crops = ["小麦", "水稻", "玉米", "大豆", "番茄", "黄瓜", "茄子", "青椒", "草莓", "西瓜"]
    fields = ["东河一号田", "东河二号田", "西河一号田", "西河二号田", "南坡试验田", "北洼丰产田"]
    priorities = ["高", "中", "低"]
    statuses = ["待签收", "异常回传", "签收完成"]
    current_roles = ["田间管理员", "农技员", "合作社主任"]

    today = date.today()
    rng = random.Random(42)

    for i in range(24):
        crop = rng.choice(crops)
        field = rng.choice(fields)
        fm = rng.choice(field_users)
        priority = rng.choice(priorities)

        status_idx = rng.randint(0, len(statuses) - 1)
        status = statuses[status_idx]
        if status == "异常回传":
            # 异常回传时，办理角色应回退到田间管理员，等待补正
            current_role = "田间管理员"
        else:
            current_role = current_roles[min(status_idx, len(current_roles) - 1)]

        offset = rng.randint(-15, 20)
        deadline = today + timedelta(days=offset)

        created_at = datetime.combine(deadline - timedelta(days=rng.randint(5, 25)), datetime.min.time())

        agri_tech = rng.choice(tech_users) if status != "待签收" else None
        director = rng.choice(director_users) if status == "签收完成" else None

        appointment_booked = status != "待签收"
        appointment_verified = status in ["异常回传", "签收完成"]
        warehousing_completed = status in ["异常回传", "签收完成"]
        warehousing_verified = status == "签收完成"
        handover_completed = status == "签收完成"
        handover_verified = status == "签收完成"

        acreage = round(rng.uniform(3.0, 50.0), 2)
        total_weight = round(acreage * rng.uniform(300, 800), 2)
        superior = round(total_weight * rng.uniform(0.5, 0.7), 2)
        normal = round(total_weight * rng.uniform(0.2, 0.4), 2)
        inferior = round(total_weight - superior - normal, 2)

        record = models.HarvestRecord(
            record_no=f"HS{today.strftime('%Y%m')}{i + 1:04d}",
            title=f"{field}{crop}采收-{deadline.strftime('%m月%d日')}",
            crop_type=crop,
            field_name=field,
            acreage=acreage,
            priority=priority,
            field_manager=fm.id,
            agri_tech=agri_tech.id if agri_tech else None,
            director=director.id if director else None,
            current_role=current_role,
            status=status,
            deadline=deadline,
            created_at=created_at,
            updated_at=created_at,
            appointment_booked=appointment_booked,
            appointment_verified=appointment_verified,
            warehousing_completed=warehousing_completed,
            warehousing_verified=warehousing_verified,
            handover_completed=handover_completed,
            handover_verified=handover_verified,
            appointment_date=deadline - timedelta(days=1),
            appointment_time="08:00-12:00",
            appointment_equipment=rng.choice(["联合收割机 x2", "小型收割机 x3", "人工采收组 x5"]),
            appointment_workers=rng.randint(5, 20),
            appointment_notes=f"{crop}成熟度良好，注意避开水田作业。",
            grade_superior=superior,
            grade_normal=normal,
            grade_inferior=inferior,
            warehouse_no=f"W{rng.randint(1, 8):02d}",
            warehousing_notes="水分检测合格，按标准分级入库。",
            buyer_name=rng.choice(["绿源食品有限公司", "丰收商贸", "城北大市场", "绿康配送中心"]),
            sale_weight=round(superior + normal * 0.9, 2),
            sale_unit_price=round(rng.uniform(2.5, 12.0), 2),
            handover_notes="现场点验无误，签字确认。",
            evidence_urls=[],
        )
        db.add(record)

    db.commit()

    records = db.query(models.HarvestRecord).all()
    for rec in records:
        fm_user = db.query(models.User).get(rec.field_manager)
        if fm_user:
            db.add(models.OperationLog(
                harvest_record_id=rec.id,
                operator_id=fm_user.id,
                operator_name=fm_user.full_name,
                operator_role=fm_user.role,
                action="发起采收记录",
                description=f"田间管理员 {fm_user.full_name} 发起采收记录：{rec.title}",
                evidence_urls=[],
                created_at=rec.created_at,
            ))

        if rec.agri_tech and rec.status != "待签收":
            tech_user = db.query(models.User).get(rec.agri_tech)
            if tech_user:
                db.add(models.OperationLog(
                    harvest_record_id=rec.id,
                    operator_id=tech_user.id,
                    operator_name=tech_user.full_name,
                    operator_role=tech_user.role,
                    action="处理采收预约与入库",
                    description=f"农技员 {tech_user.full_name} 完成采收预约核验与分级入库处理。",
                    evidence_urls=[],
                    created_at=rec.created_at + timedelta(hours=6),
                ))

        if rec.status == "异常回传":
            tech_user = db.query(models.User).get(rec.agri_tech)
            if tech_user:
                db.add(models.ExceptionLog(
                    harvest_record_id=rec.id,
                    reporter_id=tech_user.id,
                    reporter_name=tech_user.full_name,
                    reporter_role=tech_user.role,
                    reason=rng.choice([
                        "部分果实成熟度不足，建议延迟采收。",
                        "天气突变有降雨，采收设备无法进场。",
                        "分级后优等比例低于预期，需要重新检测。",
                    ]),
                    stage="分级入库",
                    evidence_urls=[],
                    created_at=rec.created_at + timedelta(hours=10),
                ))

        if rec.director and rec.status == "签收完成":
            dir_user = db.query(models.User).get(rec.director)
            if dir_user:
                db.add(models.OperationLog(
                    harvest_record_id=rec.id,
                    operator_id=dir_user.id,
                    operator_name=dir_user.full_name,
                    operator_role=dir_user.role,
                    action="确认签收完成",
                    description=f"合作社主任 {dir_user.full_name} 完成采收记录确认，流程结束。",
                    evidence_urls=[],
                    created_at=rec.created_at + timedelta(hours=20),
                ))

    db.commit()


if __name__ == "__main__":
    init_db()
    print("数据库初始化完成。")
