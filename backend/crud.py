import json
from datetime import datetime, date
from typing import Optional, List, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import func, or_, and_

import models
import schemas
from models import OrderStatus, STATUS_COLORS, BatchItemStatus


def add_audit_trail(
    db: Session,
    order: models.TailGoodsOrder,
    user: models.User,
    action: str,
    old_status: Optional[str] = None,
    new_status: Optional[str] = None,
    remark: Optional[str] = None,
    evidence_url: Optional[str] = None
) -> models.AuditTrail:
    trail = models.AuditTrail(
        order_id=order.id,
        user_id=user.id,
        action=action,
        old_status=old_status,
        new_status=new_status,
        remark=remark,
        evidence_url=evidence_url
    )
    db.add(trail)
    db.flush()
    return trail


def to_order_out(order: models.TailGoodsOrder) -> schemas.TailGoodsOrderOut:
    out = schemas.TailGoodsOrderOut.model_validate(order)
    out.status_color = STATUS_COLORS.get(order.status, "gray")
    out.created_by_name = order.created_by.full_name if order.created_by else None
    out.processed_by_name = order.processed_by.full_name if order.processed_by else None
    out.reviewed_by_name = order.reviewed_by.full_name if order.reviewed_by else None
    trails = []
    for t in order.audit_trails:
        tout = schemas.AuditTrailOut.model_validate(t)
        tout.user_name = t.user.full_name if t.user else ""
        tout.user_role = models.ROLE_NAMES.get(t.user.role, "") if t.user else ""
        trails.append(tout)
    trails.sort(key=lambda x: x.created_at, reverse=True)
    out.audit_trails = trails
    return out


def get_order_stats(db: Session) -> dict:
    all_orders = db.query(models.TailGoodsOrder)
    total = all_orders.count()
    by_status = {}
    for s in [
        OrderStatus.DRAFT, OrderStatus.PENDING_AUDIT, OrderStatus.MATERIAL_MISSING,
        OrderStatus.OVERDUE, OrderStatus.RETURNED, OrderStatus.APPROVED,
        OrderStatus.PENDING_REVIEW, OrderStatus.REVIEW_APPROVED, OrderStatus.ARCHIVED,
        OrderStatus.CONFLICT
    ]:
        by_status[s] = all_orders.filter(models.TailGoodsOrder.status == s).count()
    return {
        "total": total,
        "by_status": by_status
    }


def list_orders(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    status: Optional[str] = None,
    keyword: Optional[str] = None,
    business_line: Optional[str] = None,
) -> Tuple[List[schemas.TailGoodsOrderOut], int, dict]:
    query = db.query(models.TailGoodsOrder)

    if business_line == "register":
        query = query.filter(models.TailGoodsOrder.status.in_([
            OrderStatus.DRAFT, OrderStatus.MATERIAL_MISSING,
            OrderStatus.OVERDUE, OrderStatus.RETURNED, OrderStatus.CONFLICT
        ]))
    elif business_line == "audit":
        query = query.filter(models.TailGoodsOrder.status.in_([
            OrderStatus.PENDING_AUDIT, OrderStatus.APPROVED
        ]))
    elif business_line == "review":
        query = query.filter(models.TailGoodsOrder.status.in_([
            OrderStatus.PENDING_REVIEW, OrderStatus.REVIEW_APPROVED, OrderStatus.ARCHIVED
        ]))

    if status:
        query = query.filter(models.TailGoodsOrder.status == status)
    if keyword:
        kw = f"%{keyword}%"
        query = query.filter(or_(
            models.TailGoodsOrder.order_no.like(kw),
            models.TailGoodsOrder.style_no.like(kw),
            models.TailGoodsOrder.style_name.like(kw)
        ))

    total = query.count()
    items = (query
        .order_by(models.TailGoodsOrder.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all())
    outs = [to_order_out(o) for o in items]
    stats = get_order_stats(db)
    return outs, total, stats


def get_order(db: Session, order_id: int) -> Optional[schemas.TailGoodsOrderOut]:
    order = db.query(models.TailGoodsOrder).filter(models.TailGoodsOrder.id == order_id).first()
    return to_order_out(order) if order else None


def create_order(
    db: Session,
    data: schemas.TailGoodsOrderCreate,
    user: models.User
) -> schemas.TailGoodsOrderOut:
    existing = db.query(models.TailGoodsOrder).filter(models.TailGoodsOrder.order_no == data.order_no).first()
    if existing:
        raise ValueError(f"尾货处理单号 {data.order_no} 已存在")
    order = models.TailGoodsOrder(**data.model_dump())
    order.status = OrderStatus.DRAFT
    order.created_by_id = user.id
    order.created_at = datetime.utcnow()
    order.version = 1
    db.add(order)
    db.flush()
    add_audit_trail(db, order, user, "创建尾货处理单", None, OrderStatus.DRAFT,
                    remark=f"登记员创建尾货处理单 {order.order_no}")
    db.commit()
    db.refresh(order)
    return to_order_out(order)


def check_version_conflict(order: models.TailGoodsOrder, expected_version: Optional[int]) -> None:
    if expected_version is not None and order.version != expected_version:
        raise ValueError("并发冲突：该单据已被其他用户修改，请刷新后重试")


def submit_for_audit(
    db: Session,
    order_id: int,
    user: models.User,
    req: schemas.OrderActionRequest
) -> schemas.TailGoodsOrderOut:
    order = db.query(models.TailGoodsOrder).filter(models.TailGoodsOrder.id == order_id).first()
    if not order:
        raise ValueError("尾货处理单不存在")
    check_version_conflict(order, req.version)

    if order.status not in [OrderStatus.DRAFT, OrderStatus.MATERIAL_MISSING,
                            OrderStatus.OVERDUE, OrderStatus.RETURNED, OrderStatus.CONFLICT]:
        raise ValueError(f"当前状态「{order.status}」无法提交核验")

    if req.repair_plan:
        order.repair_plan = req.repair_plan
    if req.evidence_url:
        order.evidence_url = req.evidence_url

    old_status = order.status
    order.status = OrderStatus.PENDING_AUDIT
    order.registered_at = datetime.utcnow()
    order.version += 1
    add_audit_trail(db, order, user, "登记提交核验/发起补正", old_status, OrderStatus.PENDING_AUDIT,
                    remark=req.remark or "提交核验，发起补正流程",
                    evidence_url=req.evidence_url or order.evidence_url)
    db.commit()
    db.refresh(order)
    return to_order_out(order)


def auditor_process(
    db: Session,
    order_id: int,
    user: models.User,
    action: str,
    req: schemas.OrderActionRequest
) -> schemas.TailGoodsOrderOut:
    order = db.query(models.TailGoodsOrder).filter(models.TailGoodsOrder.id == order_id).first()
    if not order:
        raise ValueError("尾货处理单不存在")
    check_version_conflict(order, req.version)

    old_status = order.status
    if action == "approve":
        if order.status not in [OrderStatus.PENDING_AUDIT, OrderStatus.OVERDUE, OrderStatus.MATERIAL_MISSING]:
            raise ValueError(f"当前状态「{order.status}」无法核验通过")
        order.status = OrderStatus.PENDING_REVIEW
        order.audited_at = datetime.utcnow()
        order.processed_by_id = user.id
        act_name = "主管核验通过-送复核"
        if req.abnormal_reason:
            order.abnormal_reason = req.abnormal_reason
        if req.evidence_url:
            order.evidence_url = req.evidence_url
    elif action == "return":
        if order.status not in [OrderStatus.PENDING_AUDIT]:
            raise ValueError(f"当前状态「{order.status}」无法退回")
        order.status = OrderStatus.RETURNED
        order.processed_by_id = user.id
        act_name = "主管核验退回"
        order.abnormal_reason = req.abnormal_reason or "核验退回，需补正"
        if req.evidence_url:
            order.evidence_url = req.evidence_url
    elif action == "mark_missing":
        if order.status not in [OrderStatus.PENDING_AUDIT]:
            raise ValueError(f"当前状态「{order.status}」无法标记缺材料")
        order.status = OrderStatus.MATERIAL_MISSING
        order.processed_by_id = user.id
        act_name = "主管标记缺材料"
        order.abnormal_reason = req.abnormal_reason or "材料不完整"
        if req.evidence_url:
            order.evidence_url = req.evidence_url
    elif action == "mark_overdue":
        if order.status not in [OrderStatus.PENDING_AUDIT, OrderStatus.MATERIAL_MISSING]:
            raise ValueError(f"当前状态「{order.status}」无法标记逾期")
        order.status = OrderStatus.OVERDUE
        order.processed_by_id = user.id
        act_name = "主管标记逾期"
        order.abnormal_reason = req.abnormal_reason or "处理逾期"
        if req.evidence_url:
            order.evidence_url = req.evidence_url
    elif action == "mark_conflict":
        order.status = OrderStatus.CONFLICT
        order.processed_by_id = user.id
        act_name = "主管标记并发冲突"
        order.abnormal_reason = req.abnormal_reason or "多人同时操作导致并发冲突"
        if req.evidence_url:
            order.evidence_url = req.evidence_url
    else:
        raise ValueError(f"未知的审核操作: {action}")

    order.version += 1
    add_audit_trail(db, order, user, act_name, old_status, order.status,
                    remark=req.remark or order.abnormal_reason,
                    evidence_url=req.evidence_url or order.evidence_url)
    db.commit()
    db.refresh(order)
    return to_order_out(order)


def reviewer_process(
    db: Session,
    order_id: int,
    user: models.User,
    action: str,
    req: schemas.OrderActionRequest
) -> schemas.TailGoodsOrderOut:
    order = db.query(models.TailGoodsOrder).filter(models.TailGoodsOrder.id == order_id).first()
    if not order:
        raise ValueError("尾货处理单不存在")
    check_version_conflict(order, req.version)

    old_status = order.status
    if action == "approve":
        if order.status not in [OrderStatus.PENDING_REVIEW, OrderStatus.REVIEW_APPROVED]:
            raise ValueError(f"当前状态「{order.status}」无法复核通过")
        order.status = OrderStatus.REVIEW_APPROVED
        order.reviewed_at = datetime.utcnow()
        order.reviewed_by_id = user.id
        act_name = "复核通过"
    elif action == "archive":
        if order.status not in [OrderStatus.REVIEW_APPROVED]:
            raise ValueError(f"当前状态「{order.status}」无法归档")
        order.status = OrderStatus.ARCHIVED
        order.archived_at = datetime.utcnow()
        order.reviewed_by_id = user.id
        act_name = "复核归档完成"
    elif action == "return":
        if order.status not in [OrderStatus.PENDING_REVIEW]:
            raise ValueError(f"当前状态「{order.status}」无法退回")
        order.status = OrderStatus.RETURNED
        order.reviewed_by_id = user.id
        act_name = "复核退回-需补正"
        order.abnormal_reason = req.abnormal_reason or "复核不通过"
    else:
        raise ValueError(f"未知的复核操作: {action}")

    if req.evidence_url:
        order.evidence_url = req.evidence_url
    order.version += 1
    add_audit_trail(db, order, user, act_name, old_status, order.status,
                    remark=req.remark or order.abnormal_reason,
                    evidence_url=req.evidence_url or order.evidence_url)
    db.commit()
    db.refresh(order)
    return to_order_out(order)


def update_order_basic(
    db: Session,
    order_id: int,
    data: schemas.TailGoodsOrderUpdate,
    user: models.User
) -> schemas.TailGoodsOrderOut:
    order = db.query(models.TailGoodsOrder).filter(models.TailGoodsOrder.id == order_id).first()
    if not order:
        raise ValueError("尾货处理单不存在")
    check_version_conflict(order, data.version)

    update_data = data.model_dump(exclude_unset=True, exclude={"version"})
    if not update_data:
        return to_order_out(order)

    for k, v in update_data.items():
        setattr(order, k, v)
    order.version += 1
    add_audit_trail(db, order, user, "补正更新单据", order.status, order.status,
                    remark=f"登记员补正更新字段: {', '.join(update_data.keys())}",
                    evidence_url=data.evidence_url)
    db.commit()
    db.refresh(order)
    return to_order_out(order)


def batch_import_orders(
    db: Session,
    rows: List[dict],
    user: models.User,
    file_name: str,
    mode: str = "smart"
) -> schemas.BatchImportOut:
    batch_no = f"B{datetime.now().strftime('%Y%m%d%H%M%S%f')[:17]}{user.id:03d}"
    batch = models.BatchImport(
        batch_no=batch_no,
        file_name=file_name,
        total_count=len(rows),
        imported_by_id=user.id
    )
    db.add(batch)
    db.flush()

    success = 0
    fail = 0
    conflict = 0
    new_cnt = 0
    overwrite_cnt = 0

    for idx, row in enumerate(rows, start=1):
        order_no = str(row.get("order_no", "")).strip()
        if not order_no:
            fail += 1
            item = models.BatchImportItem(
                batch_import_id=batch.id,
                row_index=idx,
                order_no=f"ROW{idx}",
                status=BatchItemStatus.FAILED,
                detail="缺少必填字段: order_no",
                last_error="缺少尾货处理单号（order_no），无法创建单据",
                raw_data=json.dumps(row, ensure_ascii=False)
            )
            db.add(item)
            continue
        if order_no.upper().startswith("ROW"):
            fail += 1
            item = models.BatchImportItem(
                batch_import_id=batch.id,
                row_index=idx,
                order_no=order_no,
                status=BatchItemStatus.FAILED,
                detail=f"单号格式非法: {order_no}（占位号禁止创建真实单据）",
                last_error=f"占位号 {order_no} 不是合法尾货处理单号，禁止创建。请在 CSV 中使用 WH- 开头的规范单号。",
                raw_data=json.dumps(row, ensure_ascii=False)
            )
            db.add(item)
            continue

        existing = db.query(models.TailGoodsOrder).filter(
            models.TailGoodsOrder.order_no == order_no
        ).first()

        try:
            if existing and existing.status in [OrderStatus.ARCHIVED, OrderStatus.REVIEW_APPROVED]:
                conflict += 1
                if existing.status == OrderStatus.ARCHIVED:
                    detail_msg = f"单号 {order_no} 已归档，不可覆盖，需先解除归档"
                else:
                    detail_msg = f"单号 {order_no} 复核通过待归档，不可覆盖"
                item = models.BatchImportItem(
                    batch_import_id=batch.id,
                    row_index=idx,
                    order_no=order_no,
                    order_id=existing.id,
                    status=BatchItemStatus.CONFLICT,
                    detail=detail_msg,
                    last_error=detail_msg,
                    raw_data=json.dumps(row, ensure_ascii=False)
                )
                db.add(item)
                continue

            strategy = mode
            if mode == "smart":
                if existing is None:
                    strategy = "new"
                else:
                    strategy = "overwrite"

            if strategy == "new" and existing:
                conflict += 1
                detail_msg = f"单号 {order_no} 已存在（{existing.status}），新增模式下冲突"
                item = models.BatchImportItem(
                    batch_import_id=batch.id,
                    row_index=idx,
                    order_no=order_no,
                    order_id=existing.id,
                    status=BatchItemStatus.CONFLICT,
                    detail=detail_msg,
                    last_error=detail_msg,
                    raw_data=json.dumps(row, ensure_ascii=False)
                )
                db.add(item)
                continue

            if strategy == "new":
                order = models.TailGoodsOrder(
                    order_no=order_no,
                    style_no=str(row.get("style_no", "")),
                    style_name=str(row.get("style_name", "")),
                    fabric_type=row.get("fabric_type"),
                    total_qty=int(row.get("total_qty") or 0),
                    tail_qty=int(row.get("tail_qty") or 0),
                    unit_price=row.get("unit_price"),
                    tail_reason=str(row.get("tail_reason", "") or "批量导入"),
                    evidence_url=row.get("evidence_url"),
                    abnormal_reason=row.get("abnormal_reason"),
                    repair_plan=row.get("repair_plan"),
                    process_deadline=(
                        datetime.strptime(str(row["process_deadline"]), "%Y-%m-%d").date()
                        if row.get("process_deadline") else None
                    ),
                    status=OrderStatus.DRAFT,
                    created_by_id=user.id,
                    version=1
                )
                db.add(order)
                db.flush()
                add_audit_trail(db, order, user, "批量导入创建", None, OrderStatus.DRAFT,
                                remark=f"批次 {batch_no} 第 {idx} 行导入")
                new_cnt += 1
                success += 1
                item = models.BatchImportItem(
                    batch_import_id=batch.id,
                    row_index=idx,
                    order_no=order_no,
                    status=BatchItemStatus.NEW,
                    order_id=order.id,
                    detail="新增成功",
                    raw_data=json.dumps(row, ensure_ascii=False)
                )
                db.add(item)
            elif strategy == "overwrite" and existing:
                old_status = existing.status
                existing.style_no = str(row.get("style_no", existing.style_no))
                existing.style_name = str(row.get("style_name", existing.style_name))
                existing.fabric_type = row.get("fabric_type") or existing.fabric_type
                existing.total_qty = int(row.get("total_qty") or existing.total_qty)
                existing.tail_qty = int(row.get("tail_qty") or existing.tail_qty)
                existing.unit_price = row.get("unit_price") or existing.unit_price
                existing.tail_reason = str(row.get("tail_reason", "") or existing.tail_reason)
                if row.get("evidence_url"):
                    existing.evidence_url = row["evidence_url"]
                if row.get("abnormal_reason"):
                    existing.abnormal_reason = row["abnormal_reason"]
                if row.get("repair_plan"):
                    existing.repair_plan = row["repair_plan"]
                if row.get("process_deadline"):
                    existing.process_deadline = datetime.strptime(
                        str(row["process_deadline"]), "%Y-%m-%d"
                    ).date()
                existing.version += 1
                add_audit_trail(db, existing, user, "批量导入覆盖更新", old_status, old_status,
                                remark=f"批次 {batch_no} 第 {idx} 行覆盖")
                overwrite_cnt += 1
                success += 1
                item = models.BatchImportItem(
                    batch_import_id=batch.id,
                    row_index=idx,
                    order_no=order_no,
                    status=BatchItemStatus.OVERWRITE,
                    order_id=existing.id,
                    detail="覆盖成功",
                    raw_data=json.dumps(row, ensure_ascii=False)
                )
                db.add(item)
            else:
                fail += 1
                item = models.BatchImportItem(
                    batch_import_id=batch.id,
                    row_index=idx,
                    order_no=order_no,
                    status=BatchItemStatus.FAILED,
                    last_error=f"无法判断策略: {strategy}",
                    raw_data=json.dumps(row, ensure_ascii=False)
                )
                db.add(item)
        except Exception as e:
            fail += 1
            item = models.BatchImportItem(
                batch_import_id=batch.id,
                row_index=idx,
                order_no=order_no,
                status=BatchItemStatus.FAILED,
                last_error=str(e),
                raw_data=json.dumps(row, ensure_ascii=False)
            )
            db.add(item)

    batch.success_count = success
    batch.fail_count = fail
    batch.conflict_count = conflict
    batch.new_count = new_cnt
    batch.overwrite_count = overwrite_cnt
    batch.status = "完成" if fail == 0 and conflict == 0 else "部分完成"
    db.commit()
    db.refresh(batch)

    return build_batch_out(batch)


def build_batch_out(batch: models.BatchImport) -> schemas.BatchImportOut:
    out = schemas.BatchImportOut.model_validate(batch)
    return out


def list_batches(db: Session) -> Tuple[List[schemas.BatchImportOut], int]:
    batches = db.query(models.BatchImport).order_by(
        models.BatchImport.imported_at.desc()
    ).all()
    return [build_batch_out(b) for b in batches], len(batches)


def get_batch(db: Session, batch_id: int) -> Optional[schemas.BatchImportOut]:
    batch = db.query(models.BatchImport).filter(models.BatchImport.id == batch_id).first()
    return build_batch_out(batch) if batch else None


def retry_batch_items(
    db: Session,
    batch_id: int,
    item_ids: List[int],
    mode: str,
    user: models.User
) -> schemas.BatchImportOut:
    parent_batch = db.query(models.BatchImport).filter(models.BatchImport.id == batch_id).first()
    if not parent_batch:
        raise ValueError("批次不存在")

    new_batch_no = f"B{datetime.now().strftime('%Y%m%d%H%M%S%f')[:17]}R{user.id:03d}"
    new_batch = models.BatchImport(
        batch_no=new_batch_no,
        file_name=f"{parent_batch.file_name} (重试)",
        total_count=0,
        imported_by_id=user.id,
        retry_parent_id=batch_id
    )
    db.add(new_batch)
    db.flush()

    success = 0
    fail = 0
    conflict = 0
    new_cnt = 0
    overwrite_cnt = 0
    total = 0

    target_items = (db.query(models.BatchImportItem)
        .filter(models.BatchImportItem.batch_import_id == batch_id))
    if item_ids:
        target_items = target_items.filter(models.BatchImportItem.id.in_(item_ids))
    target_items = target_items.all()

    for orig_item in target_items:
        total += 1
        orig_item.retry_count = (orig_item.retry_count or 0) + 1
        try:
            row = json.loads(orig_item.raw_data or "{}")
            order_no = (orig_item.order_no or "").strip()

            if not order_no or order_no.upper().startswith("ROW"):
                fail += 1
                prev_err = orig_item.last_error or ""
                new_err = f"重试失败：缺少合法尾货处理单号，禁止创建单据。{prev_err}".strip()
                item = models.BatchImportItem(
                    batch_import_id=new_batch.id,
                    row_index=orig_item.row_index,
                    order_no=order_no or f"ROW{orig_item.row_index}",
                    status=BatchItemStatus.FAILED,
                    retry_count=orig_item.retry_count,
                    detail="单号缺失或为占位号，重试仍无法创建尾货处理单",
                    last_error=new_err,
                    raw_data=orig_item.raw_data
                )
                db.add(item)
                continue

            existing = db.query(models.TailGoodsOrder).filter(
                models.TailGoodsOrder.order_no == order_no
            ).first()

            if existing and existing.status in [OrderStatus.ARCHIVED, OrderStatus.REVIEW_APPROVED]:
                conflict += 1
                if existing.status == OrderStatus.ARCHIVED:
                    detail_msg = "重试冲突：单据已归档，不可覆盖"
                else:
                    detail_msg = "重试冲突：单据复核通过待归档，不可覆盖"
                item = models.BatchImportItem(
                    batch_import_id=new_batch.id,
                    row_index=orig_item.row_index,
                    order_no=order_no,
                    order_id=existing.id,
                    status=BatchItemStatus.CONFLICT,
                    retry_count=orig_item.retry_count,
                    detail=detail_msg,
                    last_error=detail_msg,
                    raw_data=orig_item.raw_data
                )
                db.add(item)
                continue

            strategy = mode
            if mode == "smart":
                if existing is None:
                    strategy = "new"
                else:
                    strategy = "overwrite"

            if strategy == "new" and existing:
                conflict += 1
                item = models.BatchImportItem(
                    batch_import_id=new_batch.id,
                    row_index=orig_item.row_index,
                    order_no=order_no,
                    order_id=existing.id,
                    status=BatchItemStatus.CONFLICT,
                    retry_count=orig_item.retry_count,
                    detail=f"重试新增失败: 单号已存在（{existing.status}）",
                    last_error=f"重试新增失败: 单号已存在（{existing.status}）",
                    raw_data=orig_item.raw_data
                )
                db.add(item)
                continue

            if strategy == "new":
                order = models.TailGoodsOrder(
                    order_no=order_no,
                    style_no=str(row.get("style_no", "")),
                    style_name=str(row.get("style_name", "")),
                    fabric_type=row.get("fabric_type"),
                    total_qty=int(row.get("total_qty") or 0),
                    tail_qty=int(row.get("tail_qty") or 0),
                    unit_price=row.get("unit_price"),
                    tail_reason=str(row.get("tail_reason", "") or "批量重试"),
                    status=OrderStatus.DRAFT,
                    created_by_id=user.id,
                    version=1
                )
                db.add(order)
                db.flush()
                add_audit_trail(db, order, user, "批量重试创建", None, OrderStatus.DRAFT,
                                remark=f"重试批次 {new_batch_no}")
                new_cnt += 1
                success += 1
                item = models.BatchImportItem(
                    batch_import_id=new_batch.id,
                    row_index=orig_item.row_index,
                    order_no=order_no,
                    status=BatchItemStatus.RETRIED,
                    order_id=order.id,
                    retry_count=orig_item.retry_count,
                    detail="重试新增成功",
                    raw_data=orig_item.raw_data
                )
                db.add(item)
            elif strategy == "overwrite":
                if existing:
                    old_status = existing.status
                    existing.style_no = str(row.get("style_no", existing.style_no))
                    existing.style_name = str(row.get("style_name", existing.style_name))
                    existing.fabric_type = row.get("fabric_type") or existing.fabric_type
                    existing.total_qty = int(row.get("total_qty") or existing.total_qty)
                    existing.tail_qty = int(row.get("tail_qty") or existing.tail_qty)
                    existing.tail_reason = str(row.get("tail_reason", "") or existing.tail_reason)
                    existing.version += 1
                    add_audit_trail(db, existing, user, "批量重试覆盖更新", old_status, old_status,
                                    remark=f"重试批次 {new_batch_no}")
                    overwrite_cnt += 1
                    success += 1
                    item = models.BatchImportItem(
                        batch_import_id=new_batch.id,
                        row_index=orig_item.row_index,
                        order_no=order_no,
                        status=BatchItemStatus.RETRIED,
                        order_id=existing.id,
                        retry_count=orig_item.retry_count,
                        detail="重试覆盖成功",
                        raw_data=orig_item.raw_data
                    )
                    db.add(item)
                else:
                    order = models.TailGoodsOrder(
                        order_no=order_no,
                        style_no=str(row.get("style_no", "")),
                        style_name=str(row.get("style_name", "")),
                        fabric_type=row.get("fabric_type"),
                        total_qty=int(row.get("total_qty") or 0),
                        tail_qty=int(row.get("tail_qty") or 0),
                        unit_price=row.get("unit_price"),
                        tail_reason=str(row.get("tail_reason", "") or "批量重试"),
                        status=OrderStatus.DRAFT,
                        created_by_id=user.id,
                        version=1
                    )
                    db.add(order)
                    db.flush()
                    add_audit_trail(db, order, user, "批量重试创建", None, OrderStatus.DRAFT,
                                    remark=f"重试批次 {new_batch_no}")
                    new_cnt += 1
                    success += 1
                    item = models.BatchImportItem(
                        batch_import_id=new_batch.id,
                        row_index=orig_item.row_index,
                        order_no=order_no,
                        status=BatchItemStatus.RETRIED,
                        order_id=order.id,
                        retry_count=orig_item.retry_count,
                        detail="重试新建成功",
                        raw_data=orig_item.raw_data
                    )
                    db.add(item)
        except Exception as e:
            fail += 1
            item = models.BatchImportItem(
                batch_import_id=new_batch.id,
                row_index=orig_item.row_index,
                order_no=orig_item.order_no,
                status=BatchItemStatus.FAILED,
                retry_count=orig_item.retry_count,
                last_error=str(e),
                raw_data=orig_item.raw_data
            )
            db.add(item)

    new_batch.total_count = total
    new_batch.success_count = success
    new_batch.fail_count = fail
    new_batch.conflict_count = conflict
    new_batch.new_count = new_cnt
    new_batch.overwrite_count = overwrite_cnt
    new_batch.status = "完成" if fail == 0 and conflict == 0 else "部分完成"
    db.commit()
    db.refresh(new_batch)
    return build_batch_out(new_batch)
