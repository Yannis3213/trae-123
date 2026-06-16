from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import desc, or_
from datetime import datetime, timedelta
from typing import Optional
import uuid

from database import engine, get_db, Base
import models
import schemas

Base.metadata.create_all(bind=engine)

app = FastAPI(title="广告代理公司-月底集中处理素材审核单系统")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3007"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def generate_order_no():
    return f"CL{datetime.now().strftime('%Y%m%d')}{uuid.uuid4().hex[:6].upper()}"


def get_urgency_info(deadline: datetime):
    now = datetime.now()
    is_overdue = now > deadline
    is_approaching = not is_overdue and (deadline - now) <= timedelta(days=1)
    
    if is_overdue:
        urgency_status = "逾期"
    elif is_approaching:
        urgency_status = "临期"
    else:
        urgency_status = "正常"
    
    return {
        "urgency_status": urgency_status,
        "is_overdue": is_overdue,
        "is_approaching_deadline": is_approaching
    }


def enrich_order_with_urgency(order):
    urgency = get_urgency_info(order.deadline)
    order_dict = {c.name: getattr(order, c.name) for c in order.__table__.columns}
    order_dict.update(urgency)
    return order_dict


def enrich_orders_with_audit(orders, db: Session):
    if not orders:
        return []
    
    order_ids = [o.id for o in orders]
    
    all_logs = db.query(models.AuditLog).filter(
        models.AuditLog.order_id.in_(order_ids)
    ).order_by(
        models.AuditLog.order_id,
        desc(models.AuditLog.created_at),
        desc(models.AuditLog.id)
    ).all()
    
    latest_audit = {}
    for log in all_logs:
        if log.order_id not in latest_audit:
            latest_audit[log.order_id] = {
                "last_audit_action": log.action,
                "last_audit_time": log.created_at.isoformat() if log.created_at else "",
                "last_audit_detail": log.detail,
                "last_audit_operator": log.operator,
                "last_audit_status_change": f"{log.previous_status}→{log.new_status}" if log.previous_status or log.new_status else "",
                "last_audit_changed_fields": log.changed_fields or ""
            }
    
    enriched = []
    for o in orders:
        d = enrich_order_with_urgency(o)
        audit_info = latest_audit.get(o.id, {
            "last_audit_action": "",
            "last_audit_time": "",
            "last_audit_detail": "",
            "last_audit_operator": "",
            "last_audit_status_change": "",
            "last_audit_changed_fields": ""
        })
        d.update(audit_info)
        enriched.append(d)
    
    return enriched


def can_perform_action(role: str, action: str, current_status: str) -> bool:
    role_actions = {
        "素材审核登记员": ["创建", "发起补正", "继续补正", "编辑", "查看"],
        "素材审核主管": ["办理", "退回补正", "查看"],
        "广告代理公司复核负责人": ["归档", "查看"],
    }
    
    if action == "查看":
        return True
    
    if action not in role_actions.get(role, []):
        return False
    
    status_transitions = {
        ("素材审核登记员", "发起补正"): ["复核中"],
        ("素材审核登记员", "继续补正"): ["待补正"],
        ("素材审核登记员", "编辑"): ["待补正", "复核中"],
        ("素材审核主管", "办理"): ["待补正"],
        ("素材审核主管", "退回补正"): ["复核中"],
        ("广告代理公司复核负责人", "归档"): ["复核中"],
    }
    
    if (role, action) in status_transitions:
        return current_status in status_transitions[(role, action)]
    
    return True


def create_audit_log(db: Session, order_id: int, action: str, operator: str, 
                     role: str, detail: str = "", previous_status: str = "", 
                     new_status: str = "", changed_fields: str = ""):
    log = models.AuditLog(
        order_id=order_id,
        action=action,
        operator=operator,
        role=role,
        detail=detail,
        previous_status=previous_status,
        new_status=new_status,
        changed_fields=changed_fields
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return log


@app.get("/api/orders", response_model=schemas.PaginatedResponse)
def list_orders(
    status: Optional[str] = None,
    urgency: Optional[str] = None,
    keyword: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db)
):
    query = db.query(models.MaterialReviewOrder)
    
    if status:
        query = query.filter(models.MaterialReviewOrder.status == status)
    
    if keyword:
        query = query.filter(
            or_(
                models.MaterialReviewOrder.title.contains(keyword),
                models.MaterialReviewOrder.order_no.contains(keyword),
                models.MaterialReviewOrder.client_name.contains(keyword)
            )
        )
    
    total = query.count()
    
    orders = query.order_by(desc(models.MaterialReviewOrder.created_at)) \
        .offset((page - 1) * page_size) \
        .limit(page_size) \
        .all()
    
    enriched_orders = enrich_orders_with_audit(orders, db)
    
    if urgency:
        enriched_orders = [o for o in enriched_orders if o["urgency_status"] == urgency]
        total = len(enriched_orders)
    
    return {
        "items": enriched_orders,
        "total": total,
        "page": page,
        "page_size": page_size
    }


@app.get("/api/orders/grouped")
def get_grouped_orders(db: Session = Depends(get_db)):
    orders = db.query(models.MaterialReviewOrder).order_by(desc(models.MaterialReviewOrder.created_at)).all()
    enriched = enrich_orders_with_audit(orders, db)
    
    status_groups = {
        "待补正": [],
        "复核中": [],
        "办结": []
    }
    
    urgency_groups = {
        "正常": [],
        "临期": [],
        "逾期": []
    }
    
    for o in enriched:
        status_groups[o["status"].value if hasattr(o["status"], 'value') else o["status"]].append(o)
        urgency_groups[o["urgency_status"]].append(o)
    
    return {
        "status_groups": status_groups,
        "urgency_groups": urgency_groups,
        "all_orders": enriched
    }


@app.get("/api/orders/{order_id}", response_model=schemas.MaterialReviewOrderDetail)
def get_order(order_id: int, db: Session = Depends(get_db)):
    order = db.query(models.MaterialReviewOrder).filter(models.MaterialReviewOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="素材审核单不存在")
    enriched = enrich_orders_with_audit([order], db)
    return enriched[0] if enriched else enrich_order_with_urgency(order)


@app.post("/api/orders", response_model=schemas.MaterialReviewOrderDetail)
def create_order(order: schemas.MaterialReviewOrderCreate, db: Session = Depends(get_db)):
    new_order = models.MaterialReviewOrder(
        order_no=generate_order_no(),
        title=order.title,
        client_name=order.client_name,
        ad_type=order.ad_type,
        status=models.ReviewStatus.UNDER_REVIEW,
        evidence=order.evidence,
        anomaly_reason=order.anomaly_reason,
        deadline=order.deadline
    )
    db.add(new_order)
    db.commit()
    db.refresh(new_order)
    
    create_audit_log(
        db, new_order.id, "创建",
        "系统", "素材审核登记员",
        f"创建素材审核单: {new_order.title}",
        "", new_order.status.value,
        "status,evidence,anomaly_reason"
    )
    
    enriched = enrich_orders_with_audit([new_order], db)
    return enriched[0] if enriched else enrich_order_with_urgency(new_order)


@app.put("/api/orders/{order_id}", response_model=schemas.MaterialReviewOrderDetail)
def update_order(order_id: int, update_data: schemas.MaterialReviewOrderUpdate, 
                 operator: str = Query(...), role: str = Query(...),
                 db: Session = Depends(get_db)):
    order = db.query(models.MaterialReviewOrder).filter(models.MaterialReviewOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="素材审核单不存在")
    
    if not can_perform_action(role, "编辑", order.status.value):
        raise HTTPException(status_code=403, detail=f"{role} 无权限编辑当前状态的审核单")
    
    old_status = order.status.value
    update_dict = update_data.model_dump(exclude_unset=True)
    
    for key, value in update_dict.items():
        setattr(order, key, value)
    
    db.commit()
    db.refresh(order)
    
    changed_fields_list = list(update_dict.keys())
    changed_fields = ",".join(changed_fields_list) if changed_fields_list else ""
    
    create_audit_log(
        db, order.id, "编辑",
        operator, role,
        f"编辑审核单信息: {', '.join(update_dict.keys())}",
        old_status, order.status.value,
        changed_fields
    )
    
    enriched = enrich_orders_with_audit([order], db)
    return enriched[0] if enriched else enrich_order_with_urgency(order)


@app.post("/api/orders/{order_id}/status", response_model=schemas.MaterialReviewOrderDetail)
def update_status(order_id: int, request: schemas.StatusUpdateRequest, 
                  db: Session = Depends(get_db)):
    order = db.query(models.MaterialReviewOrder).filter(models.MaterialReviewOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="素材审核单不存在")
    
    old_status = order.status.value
    old_evidence = order.evidence or ""
    old_anomaly = order.anomaly_reason or ""
    
    new_status_enum = request.new_status
    
    if old_status == new_status_enum.value:
        raise HTTPException(status_code=400, detail="状态未变更")
    
    action_map = {
        ("复核中", "待补正"): None,
        ("待补正", "复核中"): ("办理", "素材审核主管"),
        ("复核中", "办结"): ("归档", "广告代理公司复核负责人"),
    }
    
    transition = (old_status, new_status_enum.value)
    
    if old_status == "待补正" and new_status_enum.value == "办结":
        raise HTTPException(
            status_code=400,
            detail="待补正状态不可直接办结，需先由主管办理变更为复核中，再由复核负责人归档"
        )
    
    if transition == ("复核中", "待补正"):
        if request.role == "素材审核登记员":
            expected_action = "发起补正"
            expected_role = "素材审核登记员"
        elif request.role == "素材审核主管":
            expected_action = "退回补正"
            expected_role = "素材审核主管"
        else:
            raise HTTPException(
                status_code=403,
                detail="只有素材审核登记员可发起补正，或素材审核主管可退回补正"
            )
    elif transition not in action_map or action_map[transition] is None:
        raise HTTPException(status_code=400, detail=f"不允许从 {old_status} 变更为 {new_status_enum.value}")
    else:
        expected_action, expected_role = action_map[transition]
    
    if request.role != expected_role:
        raise HTTPException(
            status_code=403, 
            detail=f"只有 {expected_role} 可以执行{expected_action}操作"
        )
    
    order.status = new_status_enum
    
    evidence_changed = request.evidence and request.evidence != old_evidence
    anomaly_changed = request.anomaly_reason and request.anomaly_reason != old_anomaly
    
    if evidence_changed:
        order.evidence = request.evidence
    if anomaly_changed:
        order.anomaly_reason = request.anomaly_reason
    
    db.commit()
    db.refresh(order)
    
    detail_parts = []
    if evidence_changed:
        detail_parts.append("更新证据")
    if anomaly_changed:
        detail_parts.append(f"异常原因: {request.anomaly_reason}")
    detail = f"{expected_action}" + (f"（{', '.join(detail_parts)}）" if detail_parts else "")
    
    changed_fields_list = ["status"]
    if evidence_changed:
        changed_fields_list.append("evidence")
    if anomaly_changed:
        changed_fields_list.append("anomaly_reason")
    changed_fields = ",".join(changed_fields_list)
    
    create_audit_log(
        db, order.id, expected_action,
        request.operator, request.role,
        detail,
        old_status, new_status_enum.value,
        changed_fields
    )
    
    enriched = enrich_orders_with_audit([order], db)
    return enriched[0] if enriched else enrich_order_with_urgency(order)


@app.post("/api/orders/{order_id}/continue-correction", response_model=schemas.MaterialReviewOrderDetail)
def continue_correction(order_id: int, request: schemas.ContinueCorrectionRequest, 
                        db: Session = Depends(get_db)):
    order = db.query(models.MaterialReviewOrder).filter(models.MaterialReviewOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="素材审核单不存在")
    
    if order.status.value != "待补正":
        raise HTTPException(status_code=400, detail="只有待补正状态的审核单可以继续补正")
    
    if request.role != "素材审核登记员":
        raise HTTPException(status_code=403, detail="只有素材审核登记员可以执行继续补正操作")
    
    old_evidence = order.evidence or ""
    old_anomaly = order.anomaly_reason or ""
    
    evidence_changed = request.evidence and request.evidence != old_evidence
    anomaly_changed = request.anomaly_reason and request.anomaly_reason != old_anomaly
    
    if not evidence_changed and not anomaly_changed:
        raise HTTPException(status_code=400, detail="未提供更新内容，请补充证据材料或异常说明")
    
    if evidence_changed:
        order.evidence = request.evidence
    if anomaly_changed:
        order.anomaly_reason = request.anomaly_reason
    
    db.commit()
    db.refresh(order)
    
    detail_parts = []
    if evidence_changed:
        detail_parts.append("更新证据材料")
    if anomaly_changed:
        detail_parts.append("更新异常说明")
    detail = "继续补正（" + "、".join(detail_parts) + "）"
    
    changed_fields_list = []
    if evidence_changed:
        changed_fields_list.append("evidence")
    if anomaly_changed:
        changed_fields_list.append("anomaly_reason")
    changed_fields = ",".join(changed_fields_list)
    
    create_audit_log(
        db, order.id, "继续补正",
        request.operator, request.role,
        detail,
        "待补正", "待补正",
        changed_fields
    )
    
    enriched = enrich_orders_with_audit([order], db)
    return enriched[0] if enriched else enrich_order_with_urgency(order)


@app.post("/api/orders/batch-status")
def batch_update_status(request: schemas.BatchUpdateRequest, 
                        db: Session = Depends(get_db)):
    results = []
    failed = []
    
    for order_id in request.order_ids:
        try:
            order = db.query(models.MaterialReviewOrder).filter(models.MaterialReviewOrder.id == order_id).first()
            if not order:
                failed.append({"id": order_id, "error": "素材审核单不存在"})
                continue
            
            old_status = order.status.value
            old_evidence = order.evidence or ""
            old_anomaly = order.anomaly_reason or ""
            
            new_status_enum = request.new_status
            
            if old_status == new_status_enum.value:
                failed.append({"id": order_id, "error": "状态未变更"})
                continue
            
            transition = (old_status, new_status_enum.value)
            
            if old_status == "待补正" and new_status_enum.value == "办结":
                failed.append({"id": order_id, "error": "待补正不可直接办结，需先办理变更为复核中"})
                continue
            
            valid_transitions = {
                ("复核中", "待补正"),
                ("待补正", "复核中"),
                ("复核中", "办结"),
            }
            
            if transition not in valid_transitions:
                failed.append({"id": order_id, "error": f"不允许从 {old_status} 变更为 {new_status_enum.value}"})
                continue
            
            if transition == ("复核中", "待补正"):
                if request.role == "素材审核登记员":
                    expected_action = "发起补正"
                    expected_role = "素材审核登记员"
                elif request.role == "素材审核主管":
                    expected_action = "退回补正"
                    expected_role = "素材审核主管"
                else:
                    failed.append({"id": order_id, "error": "只有登记员可发起补正或主管可退回补正"})
                    continue
            elif transition == ("待补正", "复核中"):
                expected_action = "办理"
                expected_role = "素材审核主管"
            elif transition == ("复核中", "办结"):
                expected_action = "归档"
                expected_role = "广告代理公司复核负责人"
            else:
                failed.append({"id": order_id, "error": "不允许的状态变更"})
                continue
            
            if request.role != expected_role:
                failed.append({"id": order_id, "error": f"只有 {expected_role} 可以执行此操作"})
                continue
            
            order.status = new_status_enum
            
            evidence_changed = request.evidence and request.evidence != old_evidence
            anomaly_changed = request.anomaly_reason and request.anomaly_reason != old_anomaly
            
            if evidence_changed:
                order.evidence = request.evidence
            if anomaly_changed:
                order.anomaly_reason = request.anomaly_reason
            
            db.commit()
            db.refresh(order)
            
            changed_fields_list = ["status"]
            if evidence_changed:
                changed_fields_list.append("evidence")
            if anomaly_changed:
                changed_fields_list.append("anomaly_reason")
            changed_fields = ",".join(changed_fields_list)
            
            detail_parts = []
            if evidence_changed:
                detail_parts.append("更新证据")
            if anomaly_changed:
                detail_parts.append("更新异常原因")
            detail = f"批量操作：{expected_action}" + (f"（{', '.join(detail_parts)}）" if detail_parts else "")
            
            create_audit_log(
                db, order.id, f"批量{expected_action}",
                request.operator, request.role,
                detail,
                old_status, new_status_enum.value,
                changed_fields
            )
            
            results.append({"id": order_id, "success": True})
            
        except Exception as e:
            db.rollback()
            failed.append({"id": order_id, "error": str(e)})
    
    return {"success_count": len(results), "failed_count": len(failed), "failed": failed}


@app.get("/api/orders/{order_id}/audit-logs")
def get_audit_logs(order_id: int, db: Session = Depends(get_db)):
    logs = db.query(models.AuditLog).filter(models.AuditLog.order_id == order_id) \
        .order_by(desc(models.AuditLog.created_at)).all()
    return logs


@app.get("/api/audit-logs")
def list_audit_logs(
    keyword: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db)
):
    query = db.query(models.AuditLog)
    
    if keyword:
        query = query.filter(
            or_(
                models.AuditLog.action.contains(keyword),
                models.AuditLog.operator.contains(keyword),
                models.AuditLog.detail.contains(keyword)
            )
        )
    
    total = query.count()
    logs = query.order_by(desc(models.AuditLog.created_at)) \
        .offset((page - 1) * page_size) \
        .limit(page_size) \
        .all()
    
    return {"items": logs, "total": total, "page": page, "page_size": page_size}


@app.get("/api/statistics")
def get_statistics(db: Session = Depends(get_db)):
    orders = db.query(models.MaterialReviewOrder).all()
    enriched = [enrich_order_with_urgency(o) for o in orders]
    
    return {
        "total": len(enriched),
        "pending_correction": sum(1 for o in enriched if (o["status"].value if hasattr(o["status"], 'value') else o["status"]) == "待补正"),
        "under_review": sum(1 for o in enriched if (o["status"].value if hasattr(o["status"], 'value') else o["status"]) == "复核中"),
        "completed": sum(1 for o in enriched if (o["status"].value if hasattr(o["status"], 'value') else o["status"]) == "办结"),
        "normal": sum(1 for o in enriched if o["urgency_status"] == "正常"),
        "approaching_deadline": sum(1 for o in enriched if o["urgency_status"] == "临期"),
        "overdue": sum(1 for o in enriched if o["urgency_status"] == "逾期"),
    }


@app.get("/api/users")
def list_users(db: Session = Depends(get_db)):
    users = db.query(models.User).all()
    return [{"id": u.id, "username": u.username, "name": u.name, "role": u.role} for u in users]


@app.post("/api/login")
def login(request: schemas.LoginRequest, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(
        models.User.username == request.username,
        models.User.password == request.password
    ).first()
    
    if not user:
        raise HTTPException(status_code=401, detail="用户名或密码错误")
    
    return {
        "id": user.id,
        "username": user.username,
        "name": user.name,
        "role": user.role,
        "token": f"mock-token-{user.id}-{uuid.uuid4().hex}"
    }


@app.get("/api/permissions")
def get_permissions(role: str = Query(...), status: str = Query(...)):
    actions = ["查看"]
    
    if role == "素材审核登记员" and status == "复核中":
        actions.append("发起补正")
        actions.append("编辑")
    
    if role == "素材审核登记员" and status == "待补正":
        actions.append("继续补正")
        actions.append("编辑")
    
    if role == "素材审核主管" and status == "待补正":
        actions.append("办理")
    
    if role == "素材审核主管" and status == "复核中":
        actions.append("退回补正")
    
    if role == "广告代理公司复核负责人" and status == "复核中":
        actions.append("归档")
    
    return {"role": role, "status": status, "allowed_actions": actions}


def init_demo_data():
    from database import SessionLocal
    db = SessionLocal()
    
    existing_users = db.query(models.User).count()
    if existing_users > 0:
        db.close()
        return
    
    users = [
        models.User(username="registrar", name="张登记", role="素材审核登记员", password="123456"),
        models.User(username="supervisor", name="李主管", role="素材审核主管", password="123456"),
        models.User(username="reviewer", name="王复核", role="广告代理公司复核负责人", password="123456"),
    ]
    db.add_all(users)
    
    now = datetime.now()
    orders_data = [
        {
            "title": "某品牌618促销广告素材审核",
            "client_name": "某某品牌有限公司",
            "ad_type": "信息流广告",
            "status": models.ReviewStatus.UNDER_REVIEW,
            "evidence": "素材包含品牌logo、产品图、促销文案",
            "anomaly_reason": "",
            "deadline": now + timedelta(days=3)
        },
        {
            "title": "新品发布会宣传视频审核",
            "client_name": "某某科技公司",
            "ad_type": "视频广告",
            "status": models.ReviewStatus.PENDING_CORRECTION,
            "evidence": "视频初稿已提交，已补充产品检测报告封面",
            "anomaly_reason": "缺少产品质量检测报告",
            "deadline": now + timedelta(hours=12)
        },
        {
            "title": "双11预售活动素材审核",
            "client_name": "某某电商平台",
            "ad_type": "横幅广告",
            "status": models.ReviewStatus.UNDER_REVIEW,
            "evidence": "主视觉稿、价格信息、活动规则",
            "anomaly_reason": "",
            "deadline": now - timedelta(days=1)
        },
        {
            "title": "年度品牌形象广告审核",
            "client_name": "某某集团",
            "ad_type": "品牌广告",
            "status": models.ReviewStatus.COMPLETED,
            "evidence": "全套品牌物料，已通过全部审核",
            "anomaly_reason": "",
            "deadline": now - timedelta(days=5)
        },
        {
            "title": "夏季新品上市推广素材",
            "client_name": "某某服饰公司",
            "ad_type": "信息流广告",
            "status": models.ReviewStatus.UNDER_REVIEW,
            "evidence": "模特图、产品详情图",
            "anomaly_reason": "",
            "deadline": now + timedelta(days=7)
        },
        {
            "title": "门店开业促销广告",
            "client_name": "某某连锁企业",
            "ad_type": "本地推广",
            "status": models.ReviewStatus.PENDING_CORRECTION,
            "evidence": "开业海报初稿，已修正地址信息",
            "anomaly_reason": "地址信息不准确，需补正；缺少营业时间",
            "deadline": now - timedelta(days=2)
        },
        {
            "title": "某汽车品牌年中大促审核单",
            "client_name": "某某汽车销售公司",
            "ad_type": "视频广告",
            "status": models.ReviewStatus.PENDING_CORRECTION,
            "evidence": "视频分镜脚本，已补充安全免责声明",
            "anomaly_reason": "缺少安全免责声明；价格标注不清晰",
            "deadline": now + timedelta(hours=6)
        },
        {
            "title": "某食品企业节日礼盒推广",
            "client_name": "某某食品公司",
            "ad_type": "信息流广告",
            "status": models.ReviewStatus.UNDER_REVIEW,
            "evidence": "礼盒包装图、配料表截图",
            "anomaly_reason": "",
            "deadline": now + timedelta(days=2)
        },
    ]
    
    for i, o in enumerate(orders_data):
        order = models.MaterialReviewOrder(
            order_no=f"CL2026061{i+1:03d}{uuid.uuid4().hex[:4].upper()}",
            **o
        )
        db.add(order)
        db.flush()
        
        db.add(models.AuditLog(
            order_id=order.id, action="创建",
            operator="系统初始化", role="素材审核登记员",
            detail=f"创建审核单: {order.title}",
            previous_status="", new_status="复核中",
            changed_fields="status,evidence,anomaly_reason"
        ))
        
        if o["status"].value == "待补正" and i == 1:
            db.add(models.AuditLog(
                order_id=order.id, action="发起补正",
                operator="张登记", role="素材审核登记员",
                detail="发现问题: 缺少产品质量检测报告",
                previous_status="复核中", new_status="待补正",
                changed_fields="status,anomaly_reason"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="继续补正",
                operator="张登记", role="素材审核登记员",
                detail="继续补正（更新证据材料）",
                previous_status="待补正", new_status="待补正",
                changed_fields="evidence"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="继续补正",
                operator="张登记", role="素材审核登记员",
                detail="继续补正（更新证据材料、更新异常说明）",
                previous_status="待补正", new_status="待补正",
                changed_fields="evidence,anomaly_reason"
            ))
        
        if o["status"].value == "待补正" and i == 5:
            db.add(models.AuditLog(
                order_id=order.id, action="退回补正",
                operator="李主管", role="素材审核主管",
                detail="退回补正（异常原因: 地址信息错误需核实，营业时间缺失）",
                previous_status="复核中", new_status="待补正",
                changed_fields="status,anomaly_reason"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="继续补正",
                operator="张登记", role="素材审核登记员",
                detail="继续补正（更新证据材料）",
                previous_status="待补正", new_status="待补正",
                changed_fields="evidence"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="继续补正",
                operator="张登记", role="素材审核登记员",
                detail="继续补正（更新证据材料、更新异常说明）",
                previous_status="待补正", new_status="待补正",
                changed_fields="evidence,anomaly_reason"
            ))
        
        if o["status"].value == "待补正" and i == 6:
            db.add(models.AuditLog(
                order_id=order.id, action="发起补正",
                operator="张登记", role="素材审核登记员",
                detail="发现问题: 缺少安全免责声明；价格标注不清晰",
                previous_status="复核中", new_status="待补正",
                changed_fields="status,anomaly_reason"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="继续补正",
                operator="张登记", role="素材审核登记员",
                detail="继续补正（更新证据材料）",
                previous_status="待补正", new_status="待补正",
                changed_fields="evidence"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="状态冲突-拒绝",
                operator="系统", role="系统",
                detail="登记员尝试将待补正审核单直接办结，被系统拒绝：待补正状态不可直接办结",
                previous_status="待补正", new_status="待补正",
                changed_fields=""
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="继续补正",
                operator="张登记", role="素材审核登记员",
                detail="继续补正（更新证据材料、更新异常说明）",
                previous_status="待补正", new_status="待补正",
                changed_fields="evidence,anomaly_reason"
            ))
        
        if o["status"].value == "复核中" and i == 0:
            db.add(models.AuditLog(
                order_id=order.id, action="退回补正",
                operator="李主管", role="素材审核主管",
                detail="退回补正（异常原因: 品牌logo尺寸不符规范）",
                previous_status="复核中", new_status="待补正",
                changed_fields="status,anomaly_reason"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="继续补正",
                operator="张登记", role="素材审核登记员",
                detail="继续补正（更新证据材料、更新异常说明）",
                previous_status="待补正", new_status="待补正",
                changed_fields="evidence,anomaly_reason"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="办理",
                operator="李主管", role="素材审核主管",
                detail="审核通过，品牌logo已修正（更新证据材料）",
                previous_status="待补正", new_status="复核中",
                changed_fields="status,evidence"
            ))
        
        if o["status"].value == "复核中" and i == 2:
            db.add(models.AuditLog(
                order_id=order.id, action="发起补正",
                operator="张登记", role="素材审核登记员",
                detail="发现问题: 价格信息缺少有效期限说明",
                previous_status="复核中", new_status="待补正",
                changed_fields="status,anomaly_reason"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="继续补正",
                operator="张登记", role="素材审核登记员",
                detail="继续补正（更新证据材料）",
                previous_status="待补正", new_status="待补正",
                changed_fields="evidence"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="办理",
                operator="李主管", role="素材审核主管",
                detail="审核通过，价格信息已补充",
                previous_status="待补正", new_status="复核中",
                changed_fields="status,evidence"
            ))
        
        if o["status"].value == "复核中" and i == 4:
            db.add(models.AuditLog(
                order_id=order.id, action="退回补正",
                operator="李主管", role="素材审核主管",
                detail="退回补正（异常原因: 模特授权书过期）",
                previous_status="复核中", new_status="待补正",
                changed_fields="status,anomaly_reason"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="继续补正",
                operator="张登记", role="素材审核登记员",
                detail="继续补正（更新证据材料、更新异常说明）",
                previous_status="待补正", new_status="待补正",
                changed_fields="evidence,anomaly_reason"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="办理",
                operator="李主管", role="素材审核主管",
                detail="审核通过，模特授权书已更新",
                previous_status="待补正", new_status="复核中",
                changed_fields="status,evidence"
            ))
        
        if o["status"].value == "复核中" and i == 7:
            db.add(models.AuditLog(
                order_id=order.id, action="退回补正",
                operator="李主管", role="素材审核主管",
                detail="退回补正（异常原因: 配料表截图模糊需重新拍摄）",
                previous_status="复核中", new_status="待补正",
                changed_fields="status,anomaly_reason"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="继续补正",
                operator="张登记", role="素材审核登记员",
                detail="继续补正（更新证据材料）",
                previous_status="待补正", new_status="待补正",
                changed_fields="evidence"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="办理",
                operator="李主管", role="素材审核主管",
                detail="审核通过，配料表截图已重新拍摄",
                previous_status="待补正", new_status="复核中",
                changed_fields="status,evidence"
            ))
        
        if o["status"].value == "办结":
            db.add(models.AuditLog(
                order_id=order.id, action="发起补正",
                operator="张登记", role="素材审核登记员",
                detail="发现问题: 品牌色值需确认",
                previous_status="复核中", new_status="待补正",
                changed_fields="status,anomaly_reason"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="继续补正",
                operator="张登记", role="素材审核登记员",
                detail="继续补正（更新证据材料、更新异常说明）",
                previous_status="待补正", new_status="待补正",
                changed_fields="evidence,anomaly_reason"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="办理",
                operator="李主管", role="素材审核主管",
                detail="审核通过，补正材料齐全",
                previous_status="待补正", new_status="复核中",
                changed_fields="status,evidence"
            ))
            db.add(models.AuditLog(
                order_id=order.id, action="归档",
                operator="王复核", role="广告代理公司复核负责人",
                detail="复核无误，予以归档",
                previous_status="复核中", new_status="办结",
                changed_fields="status"
            ))
    
    db.commit()
    db.close()


@app.on_event("startup")
async def startup_event():
    init_demo_data()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8007)
