import os
import base64
from datetime import datetime, timedelta
import uuid
from typing import List, Tuple, Optional, Dict
from sqlalchemy.orm import Session
from litestar.exceptions import (
    NotFoundException,
    PermissionDeniedException,
    ConflictException,
    BadRequestException,
)

from .models import (
    InspectionOrder,
    ProcessingRecord,
    Attachment,
    AuditLog,
    ImportBatch,
    BatchOperation,
)
from .schemas import (
    InspectionOrderCreate,
    InspectionOrderUpdate,
    StatusTransitionRequest,
    BatchOperationResponse,
    BatchOperationResult,
)
from .auth import (
    can_transition,
    get_allowed_handlers,
    get_password_hash,
    is_anomaly_order,
    filter_transitions_for_anomaly,
)
from .models import User


def create_user(db: Session, username: str, password: str, name: str, role: str) -> User:
    hashed_password = get_password_hash(password)
    db_user = User(
        username=username,
        name=name,
        role=role,
        hashed_password=hashed_password,
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


def create_attachment(
    db: Session,
    order_id: int,
    file_name: str,
    file_type: str,
    file_size: int,
    file_data: str,
    evidence_type: str,
    current_user: dict,
    expected_version: Optional[int] = None,
) -> Attachment:
    order = get_inspection_order(db, order_id)

    if expected_version is not None and order.version != expected_version:
        raise ConflictException(
            f"版本冲突：当前版本 {order.version}，提交版本 {expected_version}，请刷新后重试"
        )

    if order.current_handler != current_user["role"]:
        raise PermissionDeniedException(
            f"当前处理人为 {order.current_handler}，{current_user['role']} 无上传权限"
        )

    valid_statuses = ["待补正", "复核中"]
    if order.status not in valid_statuses:
        raise BadRequestException(
            f"状态为 {order.status} 的单据不允许上传附件，只能在 {valid_statuses} 状态下上传"
        )

    os.makedirs(os.path.join(os.path.dirname(__file__), "..", "data", "attachments"), exist_ok=True)
    file_ext = os.path.splitext(file_name)[1] or ".bin"
    stored_file_name = f"{uuid.uuid4().hex}{file_ext}"
    file_path = os.path.join("data", "attachments", stored_file_name)
    full_path = os.path.join(os.path.dirname(__file__), "..", file_path)

    try:
        file_bytes = base64.b64decode(file_data)
        with open(full_path, "wb") as f:
            f.write(file_bytes)
    except Exception as e:
        raise BadRequestException(f"文件保存失败: {str(e)}")

    db_attachment = Attachment(
        order_id=order_id,
        file_name=file_name,
        file_type=file_type,
        file_size=file_size,
        file_path=file_path,
        evidence_type=evidence_type,
        uploaded_by=current_user["username"],
    )
    db.add(db_attachment)
    db.flush()

    order.version += 1
    order.updated_at = datetime.utcnow()

    audit_log = AuditLog(
        order_id=order_id,
        operator_id=current_user["user_id"],
        operator_name=current_user["name"],
        operator_role=current_user["role"],
        action="上传附件",
        detail=f"上传 {evidence_type}：{file_name}",
    )
    db.add(audit_log)

    db.commit()
    db.refresh(db_attachment)
    return db_attachment


def delete_attachment(
    db: Session,
    attachment_id: int,
    current_user: dict,
) -> None:
    attachment = db.query(Attachment).filter(Attachment.id == attachment_id).first()
    if not attachment:
        raise NotFoundException(f"附件 {attachment_id} 不存在")

    order = get_inspection_order(db, attachment.order_id)

    if order.current_handler != current_user["role"]:
        raise PermissionDeniedException(
            f"当前处理人为 {order.current_handler}，{current_user['role']} 无删除权限"
        )

    if order.status not in ["待补正", "复核中"]:
        raise BadRequestException(
            f"状态为 {order.status} 的单据不允许删除附件"
        )

    try:
        full_path = os.path.join(os.path.dirname(__file__), "..", attachment.file_path)
        if os.path.exists(full_path):
            os.remove(full_path)
    except Exception:
        pass

    audit_log = AuditLog(
        order_id=attachment.order_id,
        operator_id=current_user["user_id"],
        operator_name=current_user["name"],
        operator_role=current_user["role"],
        action="删除附件",
        detail=f"删除 {attachment.evidence_type}：{attachment.file_name}",
    )
    db.add(audit_log)

    order.version += 1
    order.updated_at = datetime.utcnow()

    db.delete(attachment)
    db.commit()


def generate_order_no() -> str:
    timestamp = datetime.now().strftime("%Y%m%d%H%M%S")
    suffix = uuid.uuid4().hex[:6].upper()
    return f"INSP{timestamp}{suffix}"


def generate_batch_no(prefix: str = "BATCH") -> str:
    timestamp = datetime.now().strftime("%Y%m%d%H%M%S")
    suffix = uuid.uuid4().hex[:6].upper()
    return f"{prefix}{timestamp}{suffix}"


def create_inspection_order(
    db: Session,
    order_data: InspectionOrderCreate,
    current_user: dict,
    import_batch_no: Optional[str] = None,
    import_source: Optional[str] = None,
) -> InspectionOrder:
    order_no = order_data.order_no or generate_order_no()

    existing = (
        db.query(InspectionOrder)
        .filter(InspectionOrder.order_no == order_no)
        .filter(InspectionOrder.is_deleted == False)
        .first()
    )
    if existing:
        raise ConflictException(f"巡检单号 {order_no} 已存在")

    db_order = InspectionOrder(
        order_no=order_no,
        equipment_name=order_data.equipment_name,
        equipment_code=order_data.equipment_code,
        location=order_data.location,
        inspection_date=order_data.inspection_date,
        inspector=order_data.inspector,
        status="待补正",
        current_handler="会籍顾问",
        anomaly_type=order_data.anomaly_type,
        anomaly_description=order_data.anomaly_description,
        material_status=order_data.material_status,
        deadline=order_data.deadline,
        version=1,
        created_by=current_user["username"],
        import_batch_no=import_batch_no,
        import_source=import_source,
    )
    db.add(db_order)
    db.flush()

    record = ProcessingRecord(
        order_id=db_order.id,
        from_status="创建",
        to_status="待补正",
        action="创建巡检单",
        handler=current_user["name"],
        remark="系统自动创建",
    )
    db.add(record)

    audit_log = AuditLog(
        order_id=db_order.id,
        operator_id=current_user["user_id"],
        operator_name=current_user["name"],
        operator_role=current_user["role"],
        action="创建巡检单",
        detail=f"创建巡检单 {order_no}",
    )
    db.add(audit_log)

    db.commit()
    db.refresh(db_order)
    return db_order


def get_inspection_order(
    db: Session, order_id: int, include_deleted: bool = False
) -> InspectionOrder:
    query = db.query(InspectionOrder).filter(InspectionOrder.id == order_id)
    if not include_deleted:
        query = query.filter(InspectionOrder.is_deleted == False)
    order = query.first()
    if not order:
        raise NotFoundException(f"巡检单 {order_id} 不存在")
    return order


def list_inspection_orders(
    db: Session,
    status: Optional[str] = None,
    equipment_name: Optional[str] = None,
    current_handler: Optional[str] = None,
    skip: int = 0,
    limit: int = 100,
    include_deleted: bool = False,
) -> Tuple[List[InspectionOrder], int]:
    query = db.query(InspectionOrder)
    if not include_deleted:
        query = query.filter(InspectionOrder.is_deleted == False)
    if status:
        query = query.filter(InspectionOrder.status == status)
    if equipment_name:
        query = query.filter(
            InspectionOrder.equipment_name.contains(equipment_name)
        )
    if current_handler:
        query = query.filter(InspectionOrder.current_handler == current_handler)

    total = query.count()
    orders = (
        query.order_by(InspectionOrder.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return orders, total


def is_overdue(order: InspectionOrder) -> bool:
    if not order.deadline:
        return False
    if order.status == "办结":
        return False
    return datetime.utcnow() > order.deadline


def _check_required_evidence(
    db: Session, order: InspectionOrder, target_status: str
) -> Optional[str]:
    status_order = {"待补正": 1, "复核中": 2, "办结": 3}
    if status_order.get(target_status, 0) <= status_order.get(order.status, 99):
        return None

    attachments = (
        db.query(Attachment).filter(Attachment.order_id == order.id).all()
    )
    evidence_types = [a.evidence_type for a in attachments]

    if target_status == "复核中":
        if "巡检照片" not in evidence_types:
            return "缺少巡检照片证据"
        if "巡检记录" not in evidence_types:
            return "缺少巡检记录证据"

    if target_status == "办结":
        if "维修确认单" not in evidence_types:
            return "缺少维修确认单证据"
        if "验收照片" not in evidence_types:
            return "缺少验收照片证据"

    if order.material_status == "缺料":
        if "缺料证明" not in evidence_types:
            return "缺料状态下必须上传缺料证明"

    return None


def transition_status(
    db: Session,
    order_id: int,
    target_status: str,
    current_user: dict,
    remark: Optional[str] = None,
    expected_version: Optional[int] = None,
    anomaly_reason: Optional[str] = None,
) -> Tuple[bool, str, InspectionOrder]:
    order = get_inspection_order(db, order_id)
    current_status = order.status

    def _fail(msg: str, fail_action: str = "状态变更失败") -> Tuple[bool, str, InspectionOrder]:
        fail_audit = AuditLog(
            order_id=order.id,
            operator_id=current_user["user_id"],
            operator_name=current_user["name"],
            operator_role=current_user["role"],
            action=fail_action,
            detail=f"{current_status} → {target_status} 失败：{msg}",
        )
        db.add(fail_audit)
        db.flush()
        return False, msg, order

    if expected_version is not None and order.version != expected_version:
        return _fail(
            f"版本冲突：当前版本 {order.version}，提交版本 {expected_version}，请刷新后重试",
            "版本冲突",
        )

    if order.current_handler != current_user["role"] and target_status != "待补正":
        return _fail(f"当前处理人为 {order.current_handler}，{current_user['role']} 无操作权限", "处理人权限不足")

    if not can_transition(current_user["role"], current_status, target_status):
        return _fail(
            f"角色 {current_user['role']} 无法将状态从 {current_status} 变更为 {target_status}",
            "角色权限不足",
        )

    if is_anomaly_order(order) and target_status in ["办结"]:
        reasons = []
        if order.anomaly_type and order.anomaly_type.strip():
            reasons.append(f"存在异常({order.anomaly_type})")
        if order.material_status == "缺料":
            reasons.append("材料缺料")
        if is_overdue(order):
            reasons.append("单据已逾期")
        return _fail(
            f"异常单据不允许直接办结：{'，'.join(reasons)}，只能补正或退回",
            "异常单禁止办结",
        )

    evidence_error = _check_required_evidence(db, order, target_status)
    if evidence_error:
        return _fail(evidence_error, "证据缺失")

    if is_overdue(order) and target_status == "复核中":
        if not anomaly_reason:
            return _fail("单据已逾期，推进时必须填写异常原因", "逾期缺异常原因")

    if current_status == "待补正" and target_status == "复核中" and order.material_status == "缺料":
        if not anomaly_reason:
            return _fail("缺料状态下推进必须填写异常原因", "缺料缺异常原因")

    if (
        target_status == "复核中"
        and order.anomaly_type
        and order.anomaly_type.strip()
        and not anomaly_reason
    ):
        return _fail(
            f"存在异常({order.anomaly_type})，推进时必须填写异常原因",
            "异常缺异常原因",
        )

    order.status = target_status
    order.current_handler = get_allowed_handlers(target_status)
    order.version += 1
    order.updated_at = datetime.utcnow()

    action_map = {
        ("待补正", "复核中"): "提交复核",
        ("复核中", "待补正"): "退回补正",
        ("复核中", "办结"): "复核通过",
        ("待补正", "待补正"): "补正更新",
    }
    action = action_map.get((current_status, target_status), f"{current_status}→{target_status}")

    record = ProcessingRecord(
        order_id=order.id,
        from_status=current_status,
        to_status=target_status,
        action=action,
        handler=current_user["name"],
        remark=remark,
        anomaly_reason=anomaly_reason,
    )
    db.add(record)

    detail_parts = [f"状态变更：{current_status} → {target_status}", f"备注：{remark or '无'}"]
    if anomaly_reason:
        detail_parts.append(f"异常原因：{anomaly_reason}")
    audit_log = AuditLog(
        order_id=order.id,
        operator_id=current_user["user_id"],
        operator_name=current_user["name"],
        operator_role=current_user["role"],
        action=action,
        detail="，".join(detail_parts),
    )
    db.add(audit_log)

    db.commit()
    db.refresh(order)
    return True, "操作成功", order


def batch_transition_status(
    db: Session,
    request: StatusTransitionRequest,
    current_user: dict,
) -> BatchOperationResponse:
    batch_no = generate_batch_no("OP")
    results: List[BatchOperationResult] = []
    success_count = 0
    fail_count = 0

    version_map = request.version_map or {}

    for order_id in request.order_ids:
        try:
            order = get_inspection_order(db, order_id)
            expected_version = version_map.get(str(order_id))
            success, message, updated_order = transition_status(
                db=db,
                order_id=order_id,
                target_status=request.target_status,
                current_user=current_user,
                remark=request.remark,
                expected_version=expected_version,
                anomaly_reason=request.anomaly_reason,
            )

            if success:
                success_count += 1
            else:
                fail_count += 1

            results.append(
                BatchOperationResult(
                    order_id=order_id,
                    order_no=order.order_no,
                    success=success,
                    result_message=message,
                )
            )

            batch_op = BatchOperation(
                batch_no=batch_no,
                order_id=order_id,
                order_no=order.order_no,
                action=f"批量{request.target_status}",
                success=success,
                result_message=message,
                operator=current_user["username"],
            )
            db.add(batch_op)

        except Exception as e:
            fail_count += 1
            try:
                order = db.query(InspectionOrder).filter(InspectionOrder.id == order_id).first()
                order_no = order.order_no if order else f"未知单号({order_id})"
            except Exception:
                order_no = f"未知单号({order_id})"

            results.append(
                BatchOperationResult(
                    order_id=order_id,
                    order_no=order_no,
                    success=False,
                    result_message=str(e),
                )
            )

            batch_op = BatchOperation(
                batch_no=batch_no,
                order_id=order_id,
                order_no=order_no,
                action=f"批量{request.target_status}",
                success=False,
                result_message=str(e),
                operator=current_user["username"],
            )
            db.add(batch_op)

            fail_audit = AuditLog(
                order_id=order_id,
                operator_id=current_user["user_id"],
                operator_name=current_user["name"],
                operator_role=current_user["role"],
                action=f"批量操作异常",
                detail=f"批量变更到 {request.target_status} 异常：{str(e)}",
            )
            db.add(fail_audit)

    db.commit()

    audit_log = AuditLog(
        operator_id=current_user["user_id"],
        operator_name=current_user["name"],
        operator_role=current_user["role"],
        action=f"批量状态变更",
        detail=f"批量变更 {len(request.order_ids)} 条单据到 {request.target_status}，成功 {success_count} 条，失败 {fail_count} 条",
    )
    db.add(audit_log)
    db.commit()

    return BatchOperationResponse(
        batch_no=batch_no,
        action=f"批量{request.target_status}",
        total_count=len(request.order_ids),
        success_count=success_count,
        fail_count=fail_count,
        results=results,
    )


def update_inspection_order(
    db: Session,
    order_id: int,
    update_data: InspectionOrderUpdate,
    current_user: dict,
    expected_version: Optional[int] = None,
) -> InspectionOrder:
    order = get_inspection_order(db, order_id)

    if expected_version is not None and order.version != expected_version:
        raise ConflictException(
            f"版本冲突：当前版本 {order.version}，提交版本 {expected_version}，请刷新后重试"
        )

    if order.current_handler != current_user["role"]:
        raise PermissionDeniedException(
            f"当前处理人为 {order.current_handler}，{current_user['role']} 无修改权限"
        )

    if order.status != "待补正":
        raise ConflictException(
            f"状态为 {order.status} 的单据不允许修改，只能在「待补正」状态下修改"
        )

    update_dict = update_data.model_dump(exclude_unset=True)
    for field, value in update_dict.items():
        setattr(order, field, value)

    order.version += 1
    order.updated_at = datetime.utcnow()

    audit_log = AuditLog(
        order_id=order.id,
        operator_id=current_user["user_id"],
        operator_name=current_user["name"],
        operator_role=current_user["role"],
        action="修改巡检单",
        detail=f"修改字段：{list(update_dict.keys())}",
    )
    db.add(audit_log)

    db.commit()
    db.refresh(order)
    return order


def get_statistics(db: Session) -> Dict[str, int]:
    query = db.query(InspectionOrder).filter(InspectionOrder.is_deleted == False)

    total = query.count()
    pending = query.filter(InspectionOrder.status == "待补正").count()
    under_review = query.filter(InspectionOrder.status == "复核中").count()
    completed = query.filter(InspectionOrder.status == "办结").count()

    now = datetime.utcnow()
    overdue = (
        query.filter(InspectionOrder.deadline.isnot(None))
        .filter(InspectionOrder.deadline < now)
        .filter(InspectionOrder.status != "办结")
        .count()
    )

    return {
        "pending_correction": pending,
        "under_review": under_review,
        "completed": completed,
        "overdue": overdue,
        "total": total,
    }


def batch_import_orders(
    db: Session,
    orders_data: List[dict],
    current_user: dict,
    source: str,
) -> Tuple[ImportBatch, List[Dict[str, Any]]]:
    batch_no = generate_batch_no("IMP")
    success_count = 0
    fail_count = 0
    differences: List[Dict[str, Any]] = []
    results: List[Dict[str, Any]] = []

    existing_order_nos = {
        o.order_no
        for o in db.query(InspectionOrder).filter(InspectionOrder.is_deleted == False).all()
    }

    for idx, order_dict in enumerate(orders_data):
        try:
            if order_dict.get("order_no") and order_dict["order_no"] in existing_order_nos:
                differences.append(
                    {
                        "row": idx + 1,
                        "order_no": order_dict["order_no"],
                        "issue": "单号重复，线上已存在",
                        "type": "重复回填",
                    }
                )
                fail_count += 1
                results.append(
                    {
                        "row": idx + 1,
                        "success": False,
                        "order_no": order_dict.get("order_no", f"行{idx+1}"),
                        "message": "单号已存在，拒绝重复导入",
                    }
                )
                continue

            if order_dict.get("import_source") and order_dict.get("import_source") != source:
                differences.append(
                    {
                        "row": idx + 1,
                        "order_no": order_dict.get("order_no"),
                        "issue": f"来源冲突：导入来源 {source}，数据来源 {order_dict.get('import_source')}",
                        "type": "线上线下冲突",
                    }
                )
                fail_count += 1
                results.append(
                    {
                        "row": idx + 1,
                        "success": False,
                        "order_no": order_dict.get("order_no", f"行{idx+1}"),
                        "message": "数据来源冲突",
                    }
                )
                continue

            order_data = InspectionOrderCreate(**order_dict)
            order = create_inspection_order(
                db, order_data, current_user, batch_no, source
            )
            existing_order_nos.add(order.order_no)
            success_count += 1
            results.append(
                {
                    "row": idx + 1,
                    "success": True,
                    "order_no": order.order_no,
                    "message": "导入成功",
                    "id": order.id,
                }
            )

        except Exception as e:
            fail_count += 1
            results.append(
                {
                    "row": idx + 1,
                    "success": False,
                    "order_no": order_dict.get("order_no", f"行{idx+1}"),
                    "message": str(e),
                }
            )

    import_batch = ImportBatch(
        batch_no=batch_no,
        source=source,
        total_count=len(orders_data),
        success_count=success_count,
        fail_count=fail_count,
        difference_detail=str(differences) if differences else None,
        imported_by=current_user["username"],
    )
    db.add(import_batch)

    audit_log = AuditLog(
        operator_id=current_user["user_id"],
        operator_name=current_user["name"],
        operator_role=current_user["role"],
        action="批量导入",
        detail=f"批次 {batch_no}：总计 {len(orders_data)} 条，成功 {success_count} 条，失败 {fail_count} 条，来源：{source}",
    )
    db.add(audit_log)

    db.commit()
    db.refresh(import_batch)
    return import_batch, results


def init_demo_data(db: Session):
    if db.query(User).count() > 0:
        return

    consultant = create_user(
        db, "consultant", "123456", "张顾问", "会籍顾问"
    )
    trainer = create_user(
        db, "trainer", "123456", "李主管", "私教主管"
    )
    manager = create_user(
        db, "manager", "123456", "王经理", "门店经理"
    )

    now = datetime.utcnow()

    demo_orders = [
        {
            "order_no": "INSP-NORMAL-001",
            "equipment_name": "跑步机A01",
            "equipment_code": "TM-001",
            "location": "一楼有氧区",
            "inspection_date": now,
            "inspector": "张顾问",
            "material_status": "正常",
            "status_path": ["待补正"],
        },
        {
            "order_no": "INSP-MATERIAL-002",
            "equipment_name": "动感单车B03",
            "equipment_code": "SP-003",
            "location": "二楼单车房",
            "inspection_date": now - timedelta(days=1),
            "inspector": "张顾问",
            "material_status": "缺料",
            "anomaly_type": "配件缺失",
            "anomaly_description": "脚踏板防滑垫缺失，需要更换",
            "status_path": ["待补正"],
        },
        {
            "order_no": "INSP-OVERDUE-003",
            "equipment_name": "椭圆机C02",
            "equipment_code": "EL-002",
            "location": "一楼有氧区",
            "inspection_date": now - timedelta(days=5),
            "inspector": "张顾问",
            "material_status": "正常",
            "deadline": now - timedelta(days=1),
            "anomaly_type": "异响",
            "anomaly_description": "运动时轨道有异响",
            "status_path": ["待补正", "复核中"],
        },
        {
            "order_no": "INSP-RETURNED-004",
            "equipment_name": "史密斯架D01",
            "equipment_code": "SM-001",
            "location": "三楼力量区",
            "inspection_date": now - timedelta(days=2),
            "inspector": "张顾问",
            "material_status": "正常",
            "anomaly_type": "钢索磨损",
            "anomaly_description": "钢索有明显磨损痕迹",
            "status_path": ["待补正", "复核中", "待补正"],
        },
    ]

    for demo_data in demo_orders:
        status_path = demo_data.pop("status_path")

        order_create = InspectionOrderCreate(**demo_data)
        user_consultant = {
            "username": "consultant",
            "role": "会籍顾问",
            "user_id": consultant.id,
            "name": "张顾问",
        }
        order = create_inspection_order(db, order_create, user_consultant)

        current_status = "待补正"
        user_trainer = {
            "username": "trainer",
            "role": "私教主管",
            "user_id": trainer.id,
            "name": "李主管",
        }

        for target_status in status_path[1:]:
            if current_status == "待补正" and target_status == "复核中":
                photo_attach = Attachment(
                    order_id=order.id,
                    file_name="inspection_photo.jpg",
                    file_type="image/jpeg",
                    file_size=1024000,
                    file_path="/attachments/inspection_photo.jpg",
                    evidence_type="巡检照片",
                    uploaded_by="consultant",
                )
                record_attach = Attachment(
                    order_id=order.id,
                    file_name="inspection_record.pdf",
                    file_type="application/pdf",
                    file_size=204800,
                    file_path="/attachments/inspection_record.pdf",
                    evidence_type="巡检记录",
                    uploaded_by="consultant",
                )
                db.add(photo_attach)
                db.add(record_attach)
                db.flush()

                transition_status(
                    db, order.id, "复核中", user_consultant,
                    remark="提交审核",
                    anomaly_reason="初始提交" if order.material_status == "缺料" else None,
                )
                current_status = "复核中"

            elif current_status == "复核中" and target_status == "待补正":
                transition_status(
                    db, order.id, "待补正", user_trainer,
                    remark="巡检照片不清晰，需要重新拍摄",
                    anomaly_reason="证据不足",
                )
                current_status = "待补正"

    db.commit()
