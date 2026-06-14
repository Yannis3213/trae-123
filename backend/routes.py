from __future__ import annotations
import hashlib
from datetime import datetime, timedelta
from typing import Optional

from litestar import get, post, put, delete, Request
from litestar.params import Dependency
from litestar.exceptions import HTTPException
from litestar.status_codes import HTTP_403_FORBIDDEN, HTTP_409_CONFLICT, HTTP_404_NOT_FOUND, HTTP_400_BAD_REQUEST
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from models import (
    RentBill, Attachment, ProcessingRecord, AuditNote, DemoUser,
    BillStatus, DueStatus, BillType, Role,
)
from schemas import (
    LoginRequest, LoginResponse, RentBillCreate, RentBillOut, RentBillListItem,
    ProcessAction, BatchProcessRequest, BatchProcessResponse, BatchProcessResultItem,
    AttachmentCreate, AttachmentOut, AuditNoteCreate, AuditNoteOut,
    ProcessingRecordOut, BillStats,
)


ROLE_TRANSITION_RULES = {
    Role.RENTAL_SPECIALIST: {
        BillStatus.PENDING_CORRECTION: [BillStatus.PROCESSING, BillStatus.REJECTED],
        BillStatus.REJECTED: [BillStatus.PENDING_CORRECTION],
    },
    Role.MAINTENANCE_COORDINATOR: {
        BillStatus.PROCESSING: [BillStatus.UNDER_REVIEW, BillStatus.PENDING_CORRECTION],
    },
    Role.STORE_MANAGER: {
        BillStatus.UNDER_REVIEW: [BillStatus.COMPLETED, BillStatus.PENDING_CORRECTION, BillStatus.REJECTED],
    },
}

NODE_DEADLINE_DAYS = {
    BillStatus.PENDING_CORRECTION: 3,
    BillStatus.PROCESSING: 5,
    BillStatus.UNDER_REVIEW: 3,
    BillStatus.REJECTED: 7,
    BillStatus.COMPLETED: 0,
}

EVIDENCE_REQUIRED = {
    BillStatus.PROCESSING: ["evidence_contract", "evidence_identity"],
    BillStatus.UNDER_REVIEW: ["evidence_contract", "evidence_payment", "evidence_identity"],
    BillStatus.COMPLETED: ["evidence_contract", "evidence_payment", "evidence_receipt", "evidence_identity"],
}

HEADER_ROLE = "X-Current-Role"
HEADER_USER = "X-Current-User"


def _get_headers(request) -> tuple[str, Role]:
    role_str = request.headers.get(HEADER_ROLE, "")
    user = request.headers.get(HEADER_USER, "")
    try:
        role = Role(role_str)
    except ValueError:
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=f"无效角色: {role_str}")
    return user, role


def _hash_password(pw: str) -> str:
    return hashlib.sha256(pw.encode()).hexdigest()


def _compute_due_status(due_date_str: str) -> DueStatus:
    try:
        due_date = datetime.strptime(due_date_str, "%Y-%m-%d")
    except ValueError:
        return DueStatus.NORMAL
    now = datetime.now()
    diff = (due_date - now).days
    if diff < 0:
        return DueStatus.OVERDUE
    elif diff <= 7:
        return DueStatus.APPROACHING
    return DueStatus.NORMAL


def _check_evidence(bill: RentBill, target_status: BillStatus) -> Optional[str]:
    required = EVIDENCE_REQUIRED.get(target_status, [])
    evidence_map = {
        "evidence_contract": bill.evidence_contract,
        "evidence_payment": bill.evidence_payment,
        "evidence_receipt": bill.evidence_receipt,
        "evidence_identity": bill.evidence_identity,
    }
    names = {
        "evidence_contract": "租赁合同",
        "evidence_payment": "缴费凭证",
        "evidence_receipt": "收据",
        "evidence_identity": "身份证明",
    }
    missing = [names[k] for k in required if not evidence_map.get(k)]
    if missing:
        return f"缺少必要证据: {', '.join(missing)}"
    return None


def _compute_node_deadline(status: BillStatus, base_time: datetime) -> Optional[datetime]:
    days = NODE_DEADLINE_DAYS.get(status)
    if days and days > 0:
        return base_time + timedelta(days=days)
    return None


def _is_node_timeout(bill: RentBill) -> bool:
    if not bill.node_deadline:
        return False
    return datetime.utcnow() > bill.node_deadline


def _get_next_handler(to_status: BillStatus) -> tuple[Optional[str], Optional[Role]]:
    if to_status == BillStatus.PENDING_CORRECTION:
        return "zhangwei", Role.RENTAL_SPECIALIST
    elif to_status == BillStatus.PROCESSING:
        return "liuna", Role.MAINTENANCE_COORDINATOR
    elif to_status == BillStatus.UNDER_REVIEW:
        return "wangqiang", Role.STORE_MANAGER
    elif to_status == BillStatus.REJECTED:
        return "zhangwei", Role.RENTAL_SPECIALIST
    else:
        return None, None


@post("/api/login", status_code=200)
async def login(data: LoginRequest, session: AsyncSession = Dependency()) -> LoginResponse:
    result = await session.execute(
        select(DemoUser).where(DemoUser.username == data.username)
    )
    user = result.scalar_one_or_none()
    if not user or user.password != _hash_password(data.password):
        raise HTTPException(status_code=HTTP_400_BAD_REQUEST, detail="用户名或密码错误")
    return LoginResponse(username=user.username, display_name=user.display_name, role=user.role)


@get("/api/users/me", status_code=200)
async def get_current_user(request: Request, session: AsyncSession = Dependency()) -> LoginResponse:
    user, role = _get_headers(request)
    result = await session.execute(select(DemoUser).where(DemoUser.username == user))
    u = result.scalar_one_or_none()
    if not u:
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail="用户不存在")
    return LoginResponse(username=u.username, display_name=u.display_name, role=u.role)


@get("/api/bills", status_code=200)
async def list_bills(
    request: Request,
    status: Optional[str] = None,
    due_status: Optional[str] = None,
    bill_type: Optional[str] = None,
    role_queue: Optional[str] = None,
    keyword: Optional[str] = None,
    session: AsyncSession = Dependency(),
) -> list[RentBillListItem]:
    user, role = _get_headers(request)
    query = select(RentBill)

    if status:
        try:
            query = query.where(RentBill.status == BillStatus(status))
        except ValueError:
            pass

    if due_status:
        try:
            query = query.where(RentBill.due_status == DueStatus(due_status))
        except ValueError:
            pass

    if bill_type:
        try:
            query = query.where(RentBill.bill_type == BillType(bill_type))
        except ValueError:
            pass

    if role_queue:
        try:
            r = Role(role_queue)
            queue_statuses = {
                Role.RENTAL_SPECIALIST: [BillStatus.PENDING_CORRECTION, BillStatus.REJECTED],
                Role.MAINTENANCE_COORDINATOR: [BillStatus.PROCESSING],
                Role.STORE_MANAGER: [BillStatus.UNDER_REVIEW],
            }
            if r in queue_statuses:
                query = query.where(RentBill.status.in_(queue_statuses[r]))
        except ValueError:
            pass

    if keyword:
        query = query.where(
            (RentBill.tenant_name.contains(keyword)) |
            (RentBill.room_no.contains(keyword)) |
            (RentBill.bill_no.contains(keyword))
        )

    query = query.order_by(RentBill.updated_at.desc())
    result = await session.execute(query)
    bills = result.scalars().all()

    items = []
    for b in bills:
        new_due = _compute_due_status(b.due_date)
        if new_due != b.due_status:
            b.due_status = new_due
        if _is_node_timeout(b) and not b.timeout_responsible and b.current_handler:
            b.timeout_responsible = b.current_handler
        items.append(RentBillListItem(
            id=b.id,
            bill_no=b.bill_no,
            tenant_name=b.tenant_name,
            room_no=b.room_no,
            bill_type=b.bill_type,
            amount=b.amount,
            period_start=b.period_start,
            period_end=b.period_end,
            due_date=b.due_date,
            status=b.status,
            due_status=b.due_status,
            current_handler=b.current_handler,
            current_handler_role=b.current_handler_role,
            version=b.version,
            anomaly_reason=b.anomaly_reason,
            node_deadline=b.node_deadline,
            entered_status_at=b.entered_status_at,
            timeout_responsible=b.timeout_responsible,
            created_at=b.created_at,
            updated_at=b.updated_at,
        ))
    await session.commit()
    return items


@get("/api/bills/stats", status_code=200)
async def get_stats(request: Request, session: AsyncSession = Dependency()) -> BillStats:
    _get_headers(request)
    result = await session.execute(select(RentBill))
    bills = result.scalars().all()

    stats = BillStats(total=len(bills))
    for b in bills:
        new_due = _compute_due_status(b.due_date)
        if new_due != b.due_status:
            b.due_status = new_due
        if b.status == BillStatus.PENDING_CORRECTION:
            stats.pending_correction += 1
        elif b.status == BillStatus.PROCESSING:
            stats.processing += 1
        elif b.status == BillStatus.UNDER_REVIEW:
            stats.under_review += 1
        elif b.status == BillStatus.COMPLETED:
            stats.completed += 1
        elif b.status == BillStatus.REJECTED:
            stats.rejected += 1

        if b.due_status == DueStatus.NORMAL:
            stats.normal += 1
        elif b.due_status == DueStatus.APPROACHING:
            stats.approaching += 1
        elif b.due_status == DueStatus.OVERDUE:
            stats.overdue += 1

    await session.commit()
    return stats


@get("/api/bills/{bill_id:int}", status_code=200)
async def get_bill(bill_id: int, request: Request, session: AsyncSession = Dependency()) -> RentBillOut:
    _get_headers(request)
    result = await session.execute(
        select(RentBill).where(RentBill.id == bill_id)
    )
    bill = result.scalar_one_or_none()
    if not bill:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail="账单不存在")

    new_due = _compute_due_status(bill.due_date)
    if new_due != bill.due_status:
        bill.due_status = new_due

    if _is_node_timeout(bill) and not bill.timeout_responsible and bill.current_handler:
        bill.timeout_responsible = bill.current_handler

    return await _get_full_bill_out(bill, session)


async def _get_full_bill_out(bill: RentBill, session: AsyncSession) -> RentBillOut:
    attachments_result = await session.execute(
        select(Attachment).where(Attachment.bill_id == bill.id)
    )
    records_result = await session.execute(
        select(ProcessingRecord).where(ProcessingRecord.bill_id == bill.id).order_by(ProcessingRecord.created_at.desc())
    )
    notes_result = await session.execute(
        select(AuditNote).where(AuditNote.bill_id == bill.id).order_by(AuditNote.created_at.desc())
    )

    return RentBillOut(
        id=bill.id,
        bill_no=bill.bill_no,
        tenant_name=bill.tenant_name,
        room_no=bill.room_no,
        bill_type=bill.bill_type,
        amount=bill.amount,
        period_start=bill.period_start,
        period_end=bill.period_end,
        due_date=bill.due_date,
        status=bill.status,
        due_status=bill.due_status,
        current_handler=bill.current_handler,
        current_handler_role=bill.current_handler_role,
        version=bill.version,
        evidence_contract=bill.evidence_contract,
        evidence_payment=bill.evidence_payment,
        evidence_receipt=bill.evidence_receipt,
        evidence_identity=bill.evidence_identity,
        anomaly_reason=bill.anomaly_reason,
        node_deadline=bill.node_deadline,
        entered_status_at=bill.entered_status_at,
        timeout_responsible=bill.timeout_responsible,
        created_at=bill.created_at,
        updated_at=bill.updated_at,
        attachments=[AttachmentOut(
            id=a.id, bill_id=a.bill_id, filename=a.filename,
            file_type=a.file_type, evidence_type=a.evidence_type,
            uploaded_by=a.uploaded_by, uploaded_at=a.uploaded_at,
        ) for a in attachments_result.scalars().all()],
        processing_records=[ProcessingRecordOut(
            id=r.id, bill_id=r.bill_id, handler_name=r.handler_name,
            handler_role=r.handler_role, action=r.action,
            from_status=r.from_status, to_status=r.to_status,
            remark=r.remark, anomaly_reason=r.anomaly_reason,
            version_at_action=r.version_at_action, node_deadline=r.node_deadline,
            created_at=r.created_at,
        ) for r in records_result.scalars().all()],
        audit_notes=[AuditNoteOut(
            id=n.id, bill_id=n.bill_id, author_name=n.author_name,
            author_role=n.author_role, content=n.content, created_at=n.created_at,
        ) for n in notes_result.scalars().all()],
    )


@post("/api/bills", status_code=201)
async def create_bill(data: RentBillCreate, request: Request, session: AsyncSession = Dependency()) -> RentBillOut:
    user, role = _get_headers(request)
    if role != Role.RENTAL_SPECIALIST:
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail="仅租务专员可登记账单")

    count_result = await session.execute(select(func.count(RentBill.id)))
    count = count_result.scalar() or 0
    bill_no = f"RB-2026-{count + 1:03d}"

    due_status = _compute_due_status(data.due_date)

    now = datetime.utcnow()
    bill = RentBill(
        bill_no=bill_no,
        tenant_name=data.tenant_name,
        room_no=data.room_no,
        bill_type=data.bill_type,
        amount=data.amount,
        period_start=data.period_start,
        period_end=data.period_end,
        due_date=data.due_date,
        status=BillStatus.PENDING_CORRECTION,
        due_status=due_status,
        current_handler=user,
        current_handler_role=role,
        version=1,
        evidence_contract=data.evidence_contract,
        evidence_payment=data.evidence_payment,
        evidence_receipt=data.evidence_receipt,
        evidence_identity=data.evidence_identity,
        node_deadline=_compute_node_deadline(BillStatus.PENDING_CORRECTION, now),
        entered_status_at=now,
    )
    session.add(bill)
    await session.flush()

    record = ProcessingRecord(
        bill_id=bill.id,
        handler_name=user,
        handler_role=role,
        action="create",
        from_status=None,
        to_status=BillStatus.PENDING_CORRECTION,
        remark="账单登记创建",
        anomaly_reason=None,
        version_at_action=bill.version,
        node_deadline=bill.node_deadline,
    )
    session.add(record)

    note = AuditNote(
        bill_id=bill.id,
        author_name=user,
        author_role=role,
        content=f"租金账单登记创建，单号：{bill_no}，金额：¥{data.amount:.2f}",
    )
    session.add(note)

    await session.flush()
    return await _get_full_bill_out(bill, session)


@post("/api/bills/{bill_id:int}/process", status_code=200)
async def process_bill(bill_id: int, data: ProcessAction, request: Request, session: AsyncSession = Dependency()) -> RentBillOut:
    user, role = _get_headers(request)

    result = await session.execute(select(RentBill).where(RentBill.id == bill_id))
    bill = result.scalar_one_or_none()
    if not bill:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail="账单不存在")

    if data.version != bill.version:
        raise HTTPException(
            status_code=HTTP_409_CONFLICT,
            detail=f"版本冲突：当前版本为{bill.version}，提交版本为{data.version}，请刷新后重试",
        )

    allowed = ROLE_TRANSITION_RULES.get(role, {})
    if bill.status not in allowed:
        raise HTTPException(
            status_code=HTTP_403_FORBIDDEN,
            detail=f"角色{role.value}无权处理状态为{bill.status.value}的账单",
        )
    if data.to_status not in allowed[bill.status]:
        raise HTTPException(
            status_code=HTTP_403_FORBIDDEN,
            detail=f"角色{role.value}不可将账单从{bill.status.value}流转至{data.to_status.value}",
        )

    if bill.current_handler and bill.current_handler != user:
        if bill.status not in [BillStatus.PENDING_CORRECTION, BillStatus.REJECTED]:
            raise HTTPException(
                status_code=HTTP_403_FORBIDDEN,
                detail=f"当前处理人为{bill.current_handler}，您无权操作此账单",
            )

    is_timeout_before = _is_node_timeout(bill)
    if is_timeout_before and not bill.timeout_responsible and bill.current_handler:
        bill.timeout_responsible = bill.current_handler

    if data.evidence_contract is not None:
        bill.evidence_contract = data.evidence_contract
    if data.evidence_payment is not None:
        bill.evidence_payment = data.evidence_payment
    if data.evidence_receipt is not None:
        bill.evidence_receipt = data.evidence_receipt
    if data.evidence_identity is not None:
        bill.evidence_identity = data.evidence_identity

    if data.to_status in [BillStatus.PROCESSING, BillStatus.UNDER_REVIEW, BillStatus.COMPLETED]:
        missing = _check_evidence(bill, data.to_status)
        if missing:
            raise HTTPException(status_code=HTTP_400_BAD_REQUEST, detail=missing)

    old_status = bill.status
    bill.status = data.to_status
    bill.version += 1
    bill.updated_at = datetime.utcnow()

    now = datetime.utcnow()
    bill.entered_status_at = now
    bill.node_deadline = _compute_node_deadline(data.to_status, now)
    if data.to_status == BillStatus.COMPLETED:
        bill.node_deadline = None
        bill.timeout_responsible = None

    next_handler, next_role = _get_next_handler(data.to_status)
    bill.current_handler = next_handler
    bill.current_handler_role = next_role

    if data.anomaly_reason:
        bill.anomaly_reason = data.anomaly_reason
    elif data.to_status != BillStatus.REJECTED:
        bill.anomaly_reason = None

    timeout_remark = None
    if is_timeout_before and bill.timeout_responsible:
        timeout_remark = f"超时处理，节点责任：{bill.timeout_responsible}"

    record = ProcessingRecord(
        bill_id=bill.id,
        handler_name=user,
        handler_role=role,
        action=data.action,
        from_status=old_status,
        to_status=data.to_status,
        remark=data.remark,
        anomaly_reason=data.anomaly_reason or timeout_remark,
        version_at_action=bill.version,
        node_deadline=bill.node_deadline,
    )
    session.add(record)

    action_labels = {
        "submit": "提交处理",
        "verify": "核验通过",
        "approve": "复核归档",
        "return": "退回补正",
        "reject": "退回",
        "resubmit": "重新补正",
        "batch_process": "批量处理",
    }
    status_labels = {
        BillStatus.PENDING_CORRECTION: "待补正",
        BillStatus.PROCESSING: "处理中",
        BillStatus.UNDER_REVIEW: "复核中",
        BillStatus.COMPLETED: "办结",
        BillStatus.REJECTED: "已退回",
    }
    label = action_labels.get(data.action, data.action)
    from_l = status_labels.get(old_status, old_status.value if old_status else "无")
    to_l = status_labels.get(data.to_status, data.to_status.value)
    note_content = f"{label}：{from_l} → {to_l}"
    if data.remark:
        note_content += f"，备注：{data.remark}"
    if data.anomaly_reason:
        note_content += f"，异常：{data.anomaly_reason}"
    note = AuditNote(
        bill_id=bill.id,
        author_name=user,
        author_role=role,
        content=note_content,
    )
    session.add(note)

    await session.flush()
    return await _get_full_bill_out(bill, session)


@post("/api/bills/batch-process", status_code=200)
async def batch_process(data: BatchProcessRequest, request: Request, session: AsyncSession = Dependency()) -> BatchProcessResponse:
    user, role = _get_headers(request)
    results: list[BatchProcessResultItem] = []
    success_count = 0
    fail_count = 0

    for action in data.actions:
        try:
            result = await session.execute(select(RentBill).where(RentBill.id == action.bill_id))
            bill = result.scalar_one_or_none()

            if not bill:
                results.append(BatchProcessResultItem(
                    bill_id=action.bill_id, bill_no="N/A", success=False,
                    reason="账单不存在",
                ))
                fail_count += 1
                continue

            if action.version != bill.version:
                results.append(BatchProcessResultItem(
                    bill_id=action.bill_id, bill_no=bill.bill_no, success=False,
                    reason=f"版本冲突：当前版本{bill.version}，提交版本{action.version}",
                ))
                fail_count += 1
                continue

            allowed = ROLE_TRANSITION_RULES.get(role, {})
            if bill.status not in allowed:
                results.append(BatchProcessResultItem(
                    bill_id=action.bill_id, bill_no=bill.bill_no, success=False,
                    reason=f"角色无权处理状态为{bill.status.value}的账单",
                ))
                fail_count += 1
                continue

            if action.to_status not in allowed.get(bill.status, []):
                results.append(BatchProcessResultItem(
                    bill_id=action.bill_id, bill_no=bill.bill_no, success=False,
                    reason=f"不可将账单从{bill.status.value}流转至{action.to_status.value}",
                ))
                fail_count += 1
                continue

            if bill.current_handler and bill.current_handler != user and bill.status not in [BillStatus.PENDING_CORRECTION, BillStatus.REJECTED]:
                results.append(BatchProcessResultItem(
                    bill_id=action.bill_id, bill_no=bill.bill_no, success=False,
                    reason=f"当前处理人为{bill.current_handler}，您无权操作",
                ))
                fail_count += 1
                continue

            is_timeout_before = _is_node_timeout(bill)
            if is_timeout_before and not bill.timeout_responsible and bill.current_handler:
                bill.timeout_responsible = bill.current_handler

            if action.evidence_contract is not None:
                bill.evidence_contract = action.evidence_contract
            if action.evidence_payment is not None:
                bill.evidence_payment = action.evidence_payment
            if action.evidence_receipt is not None:
                bill.evidence_receipt = action.evidence_receipt
            if action.evidence_identity is not None:
                bill.evidence_identity = action.evidence_identity

            if action.to_status in [BillStatus.PROCESSING, BillStatus.UNDER_REVIEW, BillStatus.COMPLETED]:
                missing = _check_evidence(bill, action.to_status)
                if missing:
                    results.append(BatchProcessResultItem(
                        bill_id=action.bill_id, bill_no=bill.bill_no, success=False,
                        reason=missing,
                    ))
                    fail_count += 1
                    continue

            old_status = bill.status
            bill.status = action.to_status
            bill.version += 1
            now = datetime.utcnow()
            bill.updated_at = now
            bill.entered_status_at = now
            bill.node_deadline = _compute_node_deadline(action.to_status, now)
            if action.to_status == BillStatus.COMPLETED:
                bill.node_deadline = None
                bill.timeout_responsible = None

            next_handler, next_role = _get_next_handler(action.to_status)
            bill.current_handler = next_handler
            bill.current_handler_role = next_role

            if action.anomaly_reason:
                bill.anomaly_reason = action.anomaly_reason
            elif action.to_status != BillStatus.REJECTED:
                bill.anomaly_reason = None

            timeout_remark = None
            if is_timeout_before and bill.timeout_responsible:
                timeout_remark = f"超时处理，节点责任：{bill.timeout_responsible}"

            record = ProcessingRecord(
                bill_id=bill.id,
                handler_name=user,
                handler_role=role,
                action=action.action,
                from_status=old_status,
                to_status=action.to_status,
                remark=action.remark,
                anomaly_reason=action.anomaly_reason or timeout_remark,
                version_at_action=bill.version,
                node_deadline=bill.node_deadline,
            )
            session.add(record)

            batch_status_labels = {
                BillStatus.PENDING_CORRECTION: "待补正",
                BillStatus.PROCESSING: "处理中",
                BillStatus.UNDER_REVIEW: "复核中",
                BillStatus.COMPLETED: "办结",
                BillStatus.REJECTED: "已退回",
            }
            from_l = batch_status_labels.get(old_status, old_status.value)
            to_l = batch_status_labels.get(action.to_status, action.to_status.value)
            note_content = f"批量处理：{from_l} → {to_l}"
            if action.remark:
                note_content += f"，备注：{action.remark}"
            if action.anomaly_reason:
                note_content += f"，异常：{action.anomaly_reason}"
            batch_note = AuditNote(
                bill_id=bill.id,
                author_name=user,
                author_role=role,
                content=note_content,
            )
            session.add(batch_note)

            results.append(BatchProcessResultItem(
                bill_id=action.bill_id, bill_no=bill.bill_no, success=True,
                new_status=bill.status, new_version=bill.version,
            ))
            success_count += 1

        except Exception as e:
            results.append(BatchProcessResultItem(
                bill_id=action.bill_id, bill_no="N/A", success=False,
                reason=str(e),
            ))
            fail_count += 1

    await session.flush()
    return BatchProcessResponse(
        total=len(data.actions),
        success_count=success_count,
        fail_count=fail_count,
        results=results,
    )


@post("/api/bills/{bill_id:int}/attachments", status_code=201)
async def add_attachment(bill_id: int, data: AttachmentCreate, request: Request, session: AsyncSession = Dependency()) -> RentBillOut:
    user, role = _get_headers(request)
    result = await session.execute(select(RentBill).where(RentBill.id == bill_id))
    bill = result.scalar_one_or_none()
    if not bill:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail="账单不存在")

    att = Attachment(
        bill_id=bill_id,
        filename=data.filename,
        file_type=data.file_type,
        evidence_type=data.evidence_type,
        uploaded_by=user,
    )
    session.add(att)

    evidence_names = {
        "contract": "租赁合同",
        "payment": "缴费凭证",
        "receipt": "收据",
        "identity": "身份证明",
    }
    ev_name = evidence_names.get(data.evidence_type, "其他")
    if data.evidence_type == "contract":
        bill.evidence_contract = True
    elif data.evidence_type == "payment":
        bill.evidence_payment = True
    elif data.evidence_type == "receipt":
        bill.evidence_receipt = True
    elif data.evidence_type == "identity":
        bill.evidence_identity = True

    bill.updated_at = datetime.utcnow()

    note = AuditNote(
        bill_id=bill_id,
        author_name=user,
        author_role=role,
        content=f"上传附件：{data.filename}，补充{ev_name}证据链",
    )
    session.add(note)

    await session.flush()
    return await _get_full_bill_out(bill, session)


@post("/api/bills/{bill_id:int}/audit-notes", status_code=201)
async def add_audit_note(bill_id: int, data: AuditNoteCreate, request: Request, session: AsyncSession = Dependency()) -> RentBillOut:
    user, role = _get_headers(request)
    result = await session.execute(select(RentBill).where(RentBill.id == bill_id))
    bill = result.scalar_one_or_none()
    if not bill:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail="账单不存在")

    note = AuditNote(
        bill_id=bill_id,
        author_name=user,
        author_role=role,
        content=data.content,
    )
    session.add(note)
    bill.updated_at = datetime.utcnow()
    await session.flush()
    return await _get_full_bill_out(bill, session)


@put("/api/bills/{bill_id:int}/overdue-push", status_code=200)
async def overdue_push(bill_id: int, request: Request, session: AsyncSession = Dependency()) -> RentBillOut:
    user, role = _get_headers(request)
    if role not in [Role.MAINTENANCE_COORDINATOR, Role.STORE_MANAGER]:
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail="仅维修协调员或门店经理可推进逾期账单")

    result = await session.execute(select(RentBill).where(RentBill.id == bill_id))
    bill = result.scalar_one_or_none()
    if not bill:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail="账单不存在")

    if bill.due_status != DueStatus.OVERDUE:
        raise HTTPException(status_code=HTTP_400_BAD_REQUEST, detail="仅逾期账单可强制推进")

    allowed = ROLE_TRANSITION_RULES.get(role, {})
    if bill.status not in allowed:
        raise HTTPException(status_code=HTTP_403_FORBIDDEN, detail=f"角色无权处理状态为{bill.status.value}的逾期账单")

    old_handler = bill.current_handler
    if not bill.timeout_responsible and old_handler:
        bill.timeout_responsible = old_handler
    timeout_reason = f"节点超时，责任人为{bill.timeout_responsible or old_handler}"

    old_status = bill.status
    next_status = allowed[bill.status][0]
    bill.status = next_status
    bill.version += 1
    now = datetime.utcnow()
    bill.updated_at = now
    bill.entered_status_at = now
    bill.node_deadline = _compute_node_deadline(next_status, now)
    if next_status == BillStatus.COMPLETED:
        bill.node_deadline = None
        bill.timeout_responsible = None
    bill.anomaly_reason = f"逾期强制推进：{timeout_reason}"

    next_handler, next_role = _get_next_handler(next_status)
    bill.current_handler = next_handler
    bill.current_handler_role = next_role

    record = ProcessingRecord(
        bill_id=bill.id,
        handler_name=user,
        handler_role=role,
        action="overdue_push",
        from_status=old_status,
        to_status=next_status,
        remark="逾期强制推进",
        anomaly_reason=bill.anomaly_reason,
        version_at_action=bill.version,
        node_deadline=bill.node_deadline,
    )
    session.add(record)

    status_labels = {
        BillStatus.PENDING_CORRECTION: "待补正",
        BillStatus.PROCESSING: "处理中",
        BillStatus.UNDER_REVIEW: "复核中",
        BillStatus.COMPLETED: "办结",
        BillStatus.REJECTED: "已退回",
    }
    from_l = status_labels.get(old_status, old_status.value)
    to_l = status_labels.get(next_status, next_status.value)
    note = AuditNote(
        bill_id=bill.id,
        author_name=user,
        author_role=role,
        content=f"逾期强制推进：{from_l} → {to_l}，{timeout_reason}",
    )
    session.add(note)

    await session.flush()
    return await _get_full_bill_out(bill, session)
