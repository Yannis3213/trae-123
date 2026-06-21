from litestar import get, post, put
from litestar.params import Parameter
from litestar.connection import Request
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import Optional, Any
from datetime import datetime

from app.models import GroupOrder, Correction, ProcessRecord, Attachment, AuditNote, ExceptionReason, User
from app.database import SessionLocal
from app.auth import verify_password, generate_token, decode_token


def _get_db() -> Session:
    return SessionLocal()


def get_current_user(request: Request) -> dict:
    from litestar.exceptions import HTTPException
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="未提供认证令牌")
    token = auth[7:]
    payload = decode_token(token)
    if not payload or "user_id" not in payload:
        raise HTTPException(status_code=401, detail="无效的认证令牌")
    return payload


def require_role(*roles):
    from litestar.exceptions import HTTPException
    def guard(request: Request) -> dict:
        user = get_current_user(request)
        if user.get("role") not in roles:
            raise HTTPException(status_code=403, detail="权限不足")
        return user
    return guard


@post(path="/api/auth/login")
async def login(data: dict) -> dict:
    from litestar.exceptions import HTTPException
    db = _get_db()
    try:
        username = data.get("username", "")
        password = data.get("password", "")
        user = db.execute(select(User).where(User.username == username)).scalar_one_or_none()
        if not user or not verify_password(password, user.password_hash):
            raise HTTPException(status_code=401, detail="用户名或密码错误")
        token = generate_token(user.id, user.role)
        return {"token": token, "role": user.role, "display_name": user.display_name, "user_id": user.id}
    finally:
        db.close()


@get(path="/api/users/me")
async def get_me(request: Request) -> dict:
    from litestar.exceptions import HTTPException
    db = _get_db()
    try:
        user_info = get_current_user(request)
        user = db.execute(select(User).where(User.id == user_info["user_id"])).scalar_one_or_none()
        if not user:
            raise HTTPException(status_code=404, detail="用户不存在")
        return {"id": user.id, "username": user.username, "role": user.role, "display_name": user.display_name}
    finally:
        db.close()


@get(path="/api/orders")
async def list_orders(
    request: Request,
    status: Optional[str] = Parameter(query="status", default=None, required=False),
    keyword: Optional[str] = Parameter(query="keyword", default=None, required=False),
) -> dict:
    db = _get_db()
    try:
        current_user = get_current_user(request)
        query = select(GroupOrder)
        if status:
            query = query.where(GroupOrder.status == status)
        if keyword:
            query = query.where(
                (GroupOrder.order_no.contains(keyword)) |
                (GroupOrder.product_name.contains(keyword)) |
                (GroupOrder.community_name.contains(keyword))
            )
        query = query.order_by(GroupOrder.created_at.desc())
        orders = db.execute(query).scalars().all()
        result = []
        allowed_reasons = {"returned_correction", "status_conflict"}
        for o in orders:
            exc_list = db.execute(
                select(ExceptionReason).where(ExceptionReason.order_id == o.id)
            ).scalars().all()
            exc = exc_list[0] if exc_list else None
            has_allowed_exception = any(r.reason_type in allowed_reasons for r in exc_list)
            is_correctable = (
                o.status == "pending"
                and has_allowed_exception
                and o.created_by == current_user.get("user_id")
                and current_user.get("role") == "registrar"
            )
            result.append({
                "id": o.id,
                "order_no": o.order_no,
                "product_name": o.product_name,
                "quantity": o.quantity,
                "unit_price": o.unit_price,
                "total_amount": o.total_amount,
                "community_name": o.community_name,
                "leader_name": o.leader_name,
                "leader_phone": o.leader_phone,
                "status": o.status,
                "created_by": o.created_by,
                "created_at": o.created_at.isoformat() if o.created_at else None,
                "updated_at": o.updated_at.isoformat() if o.updated_at else None,
                "has_correction": o.has_correction,
                "exception_reason": exc.reason_type if exc else None,
                "is_correctable": is_correctable,
            })
        return {"orders": result, "total": len(result)}
    finally:
        db.close()


@get(path="/api/orders/{order_id:str}")
async def get_order(request: Request, order_id: str) -> dict:
    from litestar.exceptions import HTTPException
    db = _get_db()
    try:
        current_user = get_current_user(request)
        order = db.execute(select(GroupOrder).where(GroupOrder.id == order_id)).scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="订单不存在")

        corrections = db.execute(
            select(Correction).where(Correction.order_id == order_id)
        ).scalars().all()

        process_records = db.execute(
            select(ProcessRecord).where(ProcessRecord.order_id == order_id).order_by(ProcessRecord.performed_at)
        ).scalars().all()

        attachments = db.execute(
            select(Attachment).where(Attachment.order_id == order_id)
        ).scalars().all()

        audit_notes = db.execute(
            select(AuditNote).where(AuditNote.order_id == order_id).order_by(AuditNote.created_at)
        ).scalars().all()

        exception_reasons = db.execute(
            select(ExceptionReason).where(ExceptionReason.order_id == order_id)
        ).scalars().all()

        exc = exception_reasons[0] if exception_reasons else None

        allowed_reasons = {"returned_correction", "status_conflict"}
        has_allowed_exception = any(r.reason_type in allowed_reasons for r in exception_reasons)
        is_correctable = (
            order.status == "pending"
            and has_allowed_exception
            and order.created_by == current_user.get("user_id")
            and current_user.get("role") == "registrar"
        )

        return {
            "id": order.id,
            "order_no": order.order_no,
            "product_name": order.product_name,
            "quantity": order.quantity,
            "unit_price": order.unit_price,
            "total_amount": order.total_amount,
            "community_name": order.community_name,
            "leader_name": order.leader_name,
            "leader_phone": order.leader_phone,
            "status": order.status,
            "created_by": order.created_by,
            "created_at": order.created_at.isoformat() if order.created_at else None,
            "updated_at": order.updated_at.isoformat() if order.updated_at else None,
            "has_correction": order.has_correction,
            "exception_reason": exc.reason_type if exc else None,
            "is_correctable": is_correctable,
            "corrections": [
                {
                    "id": c.id,
                    "order_id": c.order_id,
                    "field_name": c.field_name,
                    "original_value": c.original_value,
                    "corrected_value": c.corrected_value,
                    "corrected_by": c.corrected_by,
                    "corrected_at": c.corrected_at.isoformat() if c.corrected_at else None,
                    "reason": c.reason,
                }
                for c in corrections
            ],
            "process_records": [
                {
                    "id": p.id,
                    "order_id": p.order_id,
                    "action": p.action,
                    "actor": p.actor,
                    "actor_role": p.actor_role,
                    "performed_at": p.performed_at.isoformat() if p.performed_at else None,
                    "remark": p.remark,
                }
                for p in process_records
            ],
            "attachments": [
                {
                    "id": a.id,
                    "order_id": a.order_id,
                    "file_name": a.file_name,
                    "file_path": a.file_path,
                    "uploaded_by": a.uploaded_by,
                    "uploaded_at": a.uploaded_at.isoformat() if a.uploaded_at else None,
                }
                for a in attachments
            ],
            "audit_notes": [
                {
                    "id": n.id,
                    "order_id": n.order_id,
                    "content": n.content,
                    "created_by": n.created_by,
                    "created_at": n.created_at.isoformat() if n.created_at else None,
                }
                for n in audit_notes
            ],
            "exception_reasons": [
                {
                    "id": e.id,
                    "order_id": e.order_id,
                    "reason_type": e.reason_type,
                    "description": e.description,
                    "created_by": e.created_by,
                    "created_at": e.created_at.isoformat() if e.created_at else None,
                }
                for e in exception_reasons
            ],
        }
    finally:
        db.close()


@post(path="/api/orders")
async def create_order(request: Request, data: dict) -> dict:
    from litestar.exceptions import HTTPException
    import uuid
    user = require_role("registrar")(request)
    db = _get_db()
    try:
        order_no = f"GO{datetime.utcnow().strftime('%Y%m%d%H%M%S')}{str(uuid.uuid4())[:4].upper()}"
        order = GroupOrder(
            order_no=order_no,
            product_name=data["product_name"],
            quantity=data["quantity"],
            unit_price=data["unit_price"],
            total_amount=data["quantity"] * data["unit_price"],
            community_name=data["community_name"],
            leader_name=data["leader_name"],
            leader_phone=data["leader_phone"],
            status="pending",
            created_by=user["user_id"],
            has_correction=False,
        )
        db.add(order)
        db.flush()
        pr = ProcessRecord(
            order_id=order.id,
            action="create",
            actor=user["user_id"],
            actor_role=user["role"],
            remark="登记员发起团购订单",
        )
        db.add(pr)
        db.commit()
        db.refresh(order)
        return {"id": order.id, "order_no": order.order_no, "status": order.status}
    except Exception as e:
        db.rollback()
        raise e
    finally:
        db.close()


@put(path="/api/orders/{order_id:str}/correct")
async def correct_order(request: Request, order_id: str, data: dict) -> dict:
    from litestar.exceptions import HTTPException
    user = require_role("registrar")(request)
    db = _get_db()
    try:
        order = db.execute(select(GroupOrder).where(GroupOrder.id == order_id)).scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="订单不存在")

        if order.status != "pending":
            raise HTTPException(status_code=400, detail="仅待审核状态的订单可补正")

        exc_reasons = db.execute(
            select(ExceptionReason).where(ExceptionReason.order_id == order_id)
        ).scalars().all()
        allowed_reasons = {"returned_correction", "status_conflict"}
        has_allowed_exception = any(r.reason_type in allowed_reasons for r in exc_reasons)
        if not has_allowed_exception:
            raise HTTPException(status_code=400, detail="仅存在退回补正或状态冲突异常的订单可补正")

        if order.created_by != user["user_id"]:
            raise HTTPException(status_code=403, detail="仅订单登记员可补正此订单")

        corrections_data = data.get("corrections", [])
        for c in corrections_data:
            field_name = c["field_name"]
            corrected_value = c["corrected_value"]
            reason = c.get("reason", "")
            original_value = getattr(order, field_name, "")
            correction = Correction(
                order_id=order_id,
                field_name=field_name,
                original_value=str(original_value),
                corrected_value=str(corrected_value),
                corrected_by=user["user_id"],
                reason=reason,
            )
            db.add(correction)

        order.has_correction = True
        order.updated_at = datetime.utcnow()
        pr = ProcessRecord(
            order_id=order_id,
            action="correct",
            actor=user["user_id"],
            actor_role=user["role"],
            remark=f"登记员提交补正，提交{len(corrections_data)}个字段的补录记录，原记录保留不变",
        )
        db.add(pr)
        db.commit()
        return {"id": order.id, "status": order.status}
    except Exception as e:
        db.rollback()
        raise e
    finally:
        db.close()


@put(path="/api/orders/{order_id:str}/audit")
async def audit_order(request: Request, order_id: str, data: dict) -> dict:
    from litestar.exceptions import HTTPException
    user = require_role("auditor")(request)
    db = _get_db()
    try:
        order = db.execute(select(GroupOrder).where(GroupOrder.id == order_id)).scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="订单不存在")
        if order.status != "pending":
            raise HTTPException(status_code=400, detail="只能审核待审核状态的订单")

        action_type = data.get("action", "approve")
        remark = data.get("remark", "")

        if action_type == "approve":
            order.status = "approved"
            order.updated_at = datetime.utcnow()
            pr = ProcessRecord(
                order_id=order_id,
                action="audit_approve",
                actor=user["user_id"],
                actor_role=user["role"],
                remark=remark or "审核主管审核通过",
            )
            db.add(pr)
        elif action_type == "reject":
            reason_type = data.get("reason_type", "returned_correction")
            description = data.get("description", "退回补正")
            order.status = "pending"
            order.updated_at = datetime.utcnow()
            exc = ExceptionReason(
                order_id=order_id,
                reason_type=reason_type,
                description=description,
                created_by=user["user_id"],
            )
            db.add(exc)
            pr = ProcessRecord(
                order_id=order_id,
                action="audit_reject",
                actor=user["user_id"],
                actor_role=user["role"],
                remark=remark or f"审核主管退回，原因：{description}，状态保持待审核",
            )
            db.add(pr)
        else:
            raise HTTPException(status_code=400, detail="无效的审核操作")

        db.commit()
        return {"id": order.id, "status": order.status}
    except Exception as e:
        db.rollback()
        raise e
    finally:
        db.close()


@put(path="/api/orders/{order_id:str}/review")
async def review_order(request: Request, order_id: str, data: dict) -> dict:
    from litestar.exceptions import HTTPException
    user = require_role("reviewer")(request)
    db = _get_db()
    try:
        order = db.execute(select(GroupOrder).where(GroupOrder.id == order_id)).scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="订单不存在")
        if order.status != "approved":
            raise HTTPException(status_code=400, detail="只能复核审核通过的订单")

        action_type = data.get("action", "approve")
        remark = data.get("remark", "")

        if action_type == "approve":
            order.status = "synced"
            order.updated_at = datetime.utcnow()
            pr = ProcessRecord(
                order_id=order_id,
                action="review_approve",
                actor=user["user_id"],
                actor_role=user["role"],
                remark=remark or "复核负责人复核通过，已归档同步",
            )
            db.add(pr)
        elif action_type == "reject":
            reason_type = data.get("reason_type", "returned_correction")
            description = data.get("description", "复核退回补正")
            order.status = "pending"
            order.updated_at = datetime.utcnow()
            exc = ExceptionReason(
                order_id=order_id,
                reason_type=reason_type,
                description=description,
                created_by=user["user_id"],
            )
            db.add(exc)
            pr = ProcessRecord(
                order_id=order_id,
                action="review_reject",
                actor=user["user_id"],
                actor_role=user["role"],
                remark=remark or f"复核负责人退回，原因：{description}，状态回到待审核",
            )
            db.add(pr)
        else:
            raise HTTPException(status_code=400, detail="无效的复核操作")

        db.commit()
        return {"id": order.id, "status": order.status}
    except Exception as e:
        db.rollback()
        raise e
    finally:
        db.close()


@post(path="/api/orders/{order_id:str}/attachments")
async def upload_attachment(request: Request, order_id: str, data: dict) -> dict:
    from litestar.exceptions import HTTPException
    user = get_current_user(request)
    if user["role"] not in ("registrar", "auditor"):
        raise HTTPException(status_code=403, detail="权限不足")

    db = _get_db()
    try:
        order = db.execute(select(GroupOrder).where(GroupOrder.id == order_id)).scalar_one_or_none()
        if not order:
            raise HTTPException(status_code=404, detail="订单不存在")

        file_name = data.get("file_name", "unknown")
        file_path = data.get("file_path", f"/uploads/{order_id}/{file_name}")

        attachment = Attachment(
            order_id=order_id,
            file_name=file_name,
            file_path=file_path,
            uploaded_by=user["user_id"],
        )
        db.add(attachment)
        pr = ProcessRecord(
            order_id=order_id,
            action="upload_attachment",
            actor=user["user_id"],
            actor_role=user["role"],
            remark=f"上传附件：{file_name}",
        )
        db.add(pr)
        db.commit()
        db.refresh(attachment)
        return {"id": attachment.id, "file_name": file_name}
    except Exception as e:
        db.rollback()
        raise e
    finally:
        db.close()


@get(path="/api/orders/{order_id:str}/attachments")
async def get_attachments(request: Request, order_id: str) -> dict:
    db = _get_db()
    try:
        get_current_user(request)
        attachments = db.execute(
            select(Attachment).where(Attachment.order_id == order_id)
        ).scalars().all()
        return {
            "attachments": [
                {
                    "id": a.id,
                    "order_id": a.order_id,
                    "file_name": a.file_name,
                    "file_path": a.file_path,
                    "uploaded_by": a.uploaded_by,
                    "uploaded_at": a.uploaded_at.isoformat() if a.uploaded_at else None,
                }
                for a in attachments
            ]
        }
    finally:
        db.close()


@post(path="/api/orders/{order_id:str}/audit-notes")
async def add_audit_note(request: Request, order_id: str, data: dict) -> dict:
    from litestar.exceptions import HTTPException
    user = get_current_user(request)
    if user["role"] not in ("auditor", "reviewer"):
        raise HTTPException(status_code=403, detail="权限不足")

    content = data.get("content", "")
    if not content:
        raise HTTPException(status_code=400, detail="审计备注不能为空")

    db = _get_db()
    try:
        note = AuditNote(
            order_id=order_id,
            content=content,
            created_by=user["user_id"],
        )
        db.add(note)
        pr = ProcessRecord(
            order_id=order_id,
            action="add_audit_note",
            actor=user["user_id"],
            actor_role=user["role"],
            remark="添加审计备注",
        )
        db.add(pr)
        db.commit()
        db.refresh(note)
        return {"id": note.id}
    except Exception as e:
        db.rollback()
        raise e
    finally:
        db.close()


@post(path="/api/orders/{order_id:str}/exceptions")
async def mark_exception(request: Request, order_id: str, data: dict) -> dict:
    from litestar.exceptions import HTTPException
    user = require_role("auditor")(request)

    reason_type = data.get("reason_type", "")
    description = data.get("description", "")
    if reason_type not in ("missing_evidence", "overdue", "returned_correction", "status_conflict"):
        raise HTTPException(status_code=400, detail="无效的异常类型")

    db = _get_db()
    try:
        exc = ExceptionReason(
            order_id=order_id,
            reason_type=reason_type,
            description=description,
            created_by=user["user_id"],
        )
        db.add(exc)
        pr = ProcessRecord(
            order_id=order_id,
            action="mark_exception",
            actor=user["user_id"],
            actor_role=user["role"],
            remark=f"标记异常：{reason_type} - {description}",
        )
        db.add(pr)
        db.commit()
        db.refresh(exc)
        return {"id": exc.id}
    except Exception as e:
        db.rollback()
        raise e
    finally:
        db.close()
