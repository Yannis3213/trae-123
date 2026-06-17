from typing import Annotated, Optional, List, Dict, Any
from litestar import Router, post, get, put
from litestar.connection import Request
from litestar.datastructures import State
from litestar.params import Body
from litestar.exceptions import HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from app.database import get_db
from app.models import UpgradeComplaint, Evidence, OperationLog, ImportBatch, User
from app.schemas import (
    UpgradeComplaintResponse,
    UpgradeComplaintUpdate,
    ComplaintListGroupedResponse,
    UpgradePayload,
    TransferPayload,
    ConfirmPayload,
    RejectPayload,
    ResubmitPayload,
    BatchActionRequest,
    OperationLogResponse,
    EvidenceCreate,
    EvidenceResponse,
    StatResponse,
    RoleStats,
    StatItem,
)
from app.routers.auth import get_current_user
from datetime import datetime


def build_complaint_response(db: Session, c: UpgradeComplaint) -> UpgradeComplaintResponse:
    resp = UpgradeComplaintResponse.model_validate(c)
    if c.batch_id:
        batch = db.query(ImportBatch).filter(ImportBatch.id == c.batch_id).first()
        if batch:
            resp.batch_no = batch.batch_no
    ev_list = db.query(Evidence).filter(Evidence.complaint_id == c.id).all()
    resp.evidences = [EvidenceResponse.model_validate(ev) for ev in ev_list]
    ops = db.query(OperationLog).filter(OperationLog.complaint_id == c.id).order_by(OperationLog.created_at.desc()).all()
    op_resp = []
    for op in ops:
        or_ = OperationLogResponse.model_validate(op)
        user = db.query(User).filter(User.id == op.operator_id).first()
        if user:
            or_.operator_name = user.real_name
        op_resp.append(or_)
    resp.operations = op_resp
    return resp


STATUS_MAP = {
    "待提交": "pending_submit",
    "重新提交": "resubmitted",
    "待质检": "pending_quality",
    "已退回": "returned",
    "待复核": "pending_review",
    "主管退回": "supervisor_returned",
    "已完成": "completed",
}


@get("")
async def list_complaints(
    request: Request,
    state: State,
    role: Optional[str] = None,
    keyword: Optional[str] = None,
    status: Optional[str] = None,
    source: Optional[str] = None,
    batch_id: Optional[int] = None,
) -> ComplaintListGroupedResponse:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())

    query = db.query(UpgradeComplaint)

    if current_user.role == "agent":
        query = query.filter(UpgradeComplaint.status.in_(["待提交", "重新提交", "已退回"]))
    elif current_user.role == "supervisor":
        query = query.filter(UpgradeComplaint.status.in_(["待质检", "待复核", "主管退回", "重新提交"]))
    elif current_user.role == "manager":
        query = query.filter(UpgradeComplaint.status.in_(["待复核", "已完成", "主管退回"]))

    if role:
        if role == "agent":
            query = query.filter(UpgradeComplaint.status.in_(["待提交", "重新提交", "已退回"]))
        elif role == "supervisor":
            query = query.filter(UpgradeComplaint.status.in_(["待质检", "待复核", "主管退回"]))
        elif role == "manager":
            query = query.filter(UpgradeComplaint.status.in_(["待复核", "已完成", "主管退回"]))

    if status:
        query = query.filter(UpgradeComplaint.status == status)
    if source:
        query = query.filter(UpgradeComplaint.source == source)
    if batch_id:
        query = query.filter(UpgradeComplaint.batch_id == batch_id)
    if keyword:
        kw = f"%{keyword}%"
        query = query.filter(or_(
            UpgradeComplaint.customer_name.like(kw),
            UpgradeComplaint.customer_phone.like(kw),
            UpgradeComplaint.complaint_content.like(kw),
            UpgradeComplaint.complaint_no.like(kw),
        ))

    complaints = query.order_by(UpgradeComplaint.created_at.desc()).all()

    grouped = ComplaintListGroupedResponse()
    all_resp = []
    for c in complaints:
        resp = build_complaint_response(db, c)
        all_resp.append(resp)
        key = STATUS_MAP.get(c.status)
        if key:
            getattr(grouped, key).append(resp)
    grouped.all_items = all_resp
    grouped.total = len(all_resp)
    return grouped


@get("/stats/overview")
async def get_stats(request: Request, state: State) -> StatResponse:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())
    all_c = db.query(UpgradeComplaint).all()

    agent_statuses = ["待提交", "重新提交", "已退回"]
    supervisor_statuses = ["待质检", "待复核", "主管退回"]
    manager_statuses = ["待复核", "已完成"]

    agent_items = [c for c in all_c if c.status in agent_statuses]
    supervisor_items = [c for c in all_c if c.status in supervisor_statuses]
    manager_items = [c for c in all_c if c.status in manager_statuses]

    def make_role_stats(role: str, items: list, pending_statuses: list) -> RoleStats:
        total = len(items)
        pending = len([c for c in items if c.status in pending_statuses])
        completed = len([c for c in items if c.status == "已完成"])
        returned = len([c for c in items if "退回" in c.status])
        status_count = {}
        for c in items:
            status_count[c.status] = status_count.get(c.status, 0) + 1
        stat_items = [StatItem(label=k, value=v, key=STATUS_MAP.get(k, k)) for k, v in status_count.items()]
        return RoleStats(role=role, total=total, pending=pending, completed=completed, returned=returned, items=stat_items)

    agent_stats = make_role_stats("agent", agent_items, ["待提交", "重新提交"])
    supervisor_stats = make_role_stats("supervisor", supervisor_items, ["待质检", "待复核"])
    manager_stats = make_role_stats("manager", manager_items, ["待复核"])

    overall = {
        "total": len(all_c),
        "pendingSubmit": len([c for c in all_c if c.status == "待提交"]),
        "resubmitted": len([c for c in all_c if c.status == "重新提交"]),
        "pendingQuality": len([c for c in all_c if c.status == "待质检"]),
        "returned": len([c for c in all_c if c.status == "已退回"]),
        "pendingReview": len([c for c in all_c if c.status == "待复核"]),
        "supervisorReturned": len([c for c in all_c if c.status == "主管退回"]),
        "completed": len([c for c in all_c if c.status == "已完成"]),
        "totalAmount": sum(float(c.compensation_amount or 0) for c in all_c),
    }

    return StatResponse(agent=agent_stats, supervisor=supervisor_stats, manager=manager_stats, overall=overall)


@get("/{complaint_id:int}")
async def get_complaint_detail(
    request: Request,
    state: State,
    complaint_id: int,
) -> UpgradeComplaintResponse:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())
    c = db.query(UpgradeComplaint).filter(UpgradeComplaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="投诉单不存在")
    return build_complaint_response(db, c)


@put("/{complaint_id:int}")
async def update_complaint(
    request: Request,
    state: State,
    complaint_id: int,
    data: Annotated[UpgradeComplaintUpdate, Body()],
) -> UpgradeComplaintResponse:
    current_user = await get_current_user(request, state)
    if current_user.role not in ["agent", "supervisor"]:
        raise HTTPException(status_code=403, detail="无权修改")
    db: Session = next(get_db())
    c = db.query(UpgradeComplaint).filter(UpgradeComplaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="投诉单不存在")

    if c.status not in ["待提交", "重新提交", "待质检", "待复核"]:
        raise HTTPException(status_code=400, detail="当前状态不可修改")

    update_data = data.model_dump(exclude_unset=True)
    for k, v in update_data.items():
        if v is not None:
            setattr(c, k, v)

    op = OperationLog(
        complaint_id=c.id,
        operator_id=current_user.id,
        operator_role=current_user.role,
        action="修改基础信息",
        from_status=c.status,
        to_status=c.status,
        remark=f"修改字段: {', '.join(update_data.keys())}",
        extra_data=update_data,
    )
    db.add(op)
    db.commit()
    db.refresh(c)
    return build_complaint_response(db, c)


def add_evidences(db: Session, complaint_id: int, user_id: int, ev_list: List[EvidenceCreate]) -> List[dict]:
    refs = []
    for ev in ev_list:
        evidence = Evidence(
            complaint_id=complaint_id,
            upload_by=user_id,
            evidence_type=ev.evidence_type,
            file_name=ev.file_name,
            file_url=ev.file_url,
            description=ev.description,
        )
        db.add(evidence)
        db.flush()
        refs.append({"id": evidence.id, "fileName": ev.file_name, "fileUrl": ev.file_url})
    return refs


@post("/{complaint_id:int}/upgrade")
async def upgrade_complaint(
    request: Request,
    state: State,
    complaint_id: int,
    data: Annotated[UpgradePayload, Body()],
) -> UpgradeComplaintResponse:
    current_user = await get_current_user(request, state)
    if current_user.role != "agent":
        raise HTTPException(status_code=403, detail="只有客服坐席可以发起投诉升级")
    db: Session = next(get_db())
    c = db.query(UpgradeComplaint).filter(UpgradeComplaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="投诉单不存在")
    if c.status not in ["待提交", "重新提交"]:
        raise HTTPException(status_code=400, detail="当前状态不可升级")

    from_status = c.status
    c.last_status = c.status
    c.status = "待质检"
    c.agent_submit_by = current_user.id
    c.agent_submit_at = datetime.now()
    c.agent_remark = data.remark

    refs = add_evidences(db, c.id, current_user.id, data.evidences)
    c.agent_evidence = refs

    op = OperationLog(
        complaint_id=c.id,
        operator_id=current_user.id,
        operator_role=current_user.role,
        action="发起升级",
        from_status=from_status,
        to_status="待质检",
        remark=data.remark,
        evidence_ref=refs,
    )
    db.add(op)
    db.commit()
    db.refresh(c)
    return build_complaint_response(db, c)


@post("/{complaint_id:int}/transfer")
async def transfer_complaint(
    request: Request,
    state: State,
    complaint_id: int,
    data: Annotated[TransferPayload, Body()],
) -> UpgradeComplaintResponse:
    current_user = await get_current_user(request, state)
    if current_user.role != "supervisor":
        raise HTTPException(status_code=403, detail="只有质检主管可以责任转派")
    db: Session = next(get_db())
    c = db.query(UpgradeComplaint).filter(UpgradeComplaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="投诉单不存在")
    if c.status not in ["待质检", "待复核", "重新提交"]:
        raise HTTPException(status_code=400, detail="当前状态不可转派")

    from_status = c.status
    c.last_status = c.status
    c.status = "待复核"
    c.supervisor_handle_by = current_user.id
    c.supervisor_handle_at = datetime.now()
    c.supervisor_result = data.result
    c.assigned_dept = data.assigned_dept
    c.assigned_handler = data.assigned_handler
    c.exception_reason = data.exception_reason
    c.supervisor_remark = data.remark

    refs = add_evidences(db, c.id, current_user.id, data.evidences)
    c.supervisor_evidence = refs

    op = OperationLog(
        complaint_id=c.id,
        operator_id=current_user.id,
        operator_role=current_user.role,
        action="责任转派",
        from_status=from_status,
        to_status="待复核",
        remark=data.remark,
        exception_reason=data.exception_reason,
        evidence_ref=refs,
        extra_data={
            "assignedDept": data.assigned_dept,
            "assignedHandler": data.assigned_handler,
            "result": data.result,
        },
    )
    db.add(op)
    db.commit()
    db.refresh(c)
    return build_complaint_response(db, c)


@post("/{complaint_id:int}/confirm")
async def confirm_complaint(
    request: Request,
    state: State,
    complaint_id: int,
    data: Annotated[ConfirmPayload, Body()],
) -> UpgradeComplaintResponse:
    current_user = await get_current_user(request, state)
    if current_user.role != "manager":
        raise HTTPException(status_code=403, detail="只有客服经理可以赔付确认")
    db: Session = next(get_db())
    c = db.query(UpgradeComplaint).filter(UpgradeComplaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="投诉单不存在")
    if c.status != "待复核":
        raise HTTPException(status_code=400, detail="当前状态不可确认")

    from_status = c.status
    c.last_status = c.status
    result = data.result
    if result == "赔付通过":
        c.status = "已完成"
    else:
        c.status = "主管退回"
    c.manager_confirm_by = current_user.id
    c.manager_confirm_at = datetime.now()
    c.manager_result = result
    c.compensation_amount = data.compensation_amount
    c.compensation_method = data.compensation_method
    c.manager_remark = data.remark

    refs = add_evidences(db, c.id, current_user.id, data.evidences)
    c.manager_evidence = refs

    op = OperationLog(
        complaint_id=c.id,
        operator_id=current_user.id,
        operator_role=current_user.role,
        action="赔付确认",
        from_status=from_status,
        to_status=c.status,
        remark=data.remark,
        evidence_ref=refs,
        extra_data={
            "compensationAmount": data.compensation_amount,
            "compensationMethod": data.compensation_method,
            "result": result,
        },
    )
    db.add(op)
    db.commit()
    db.refresh(c)
    return build_complaint_response(db, c)


@post("/{complaint_id:int}/reject")
async def reject_complaint(
    request: Request,
    state: State,
    complaint_id: int,
    data: Annotated[RejectPayload, Body()],
) -> UpgradeComplaintResponse:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())
    c = db.query(UpgradeComplaint).filter(UpgradeComplaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="投诉单不存在")

    from_status = c.status
    c.last_status = c.status

    if current_user.role == "supervisor":
        if c.status not in ["待质检"]:
            raise HTTPException(status_code=400, detail="当前状态主管不可退回")
        c.status = "已退回"
        action = "退回坐席"
    elif current_user.role == "manager":
        if c.status not in ["待复核"]:
            raise HTTPException(status_code=400, detail="当前状态经理不可退回")
        c.status = "主管退回"
        action = "退回主管"
    else:
        raise HTTPException(status_code=403, detail="无权退回")

    refs = add_evidences(db, c.id, current_user.id, data.evidences)

    op = OperationLog(
        complaint_id=c.id,
        operator_id=current_user.id,
        operator_role=current_user.role,
        action=action,
        from_status=from_status,
        to_status=c.status,
        remark=data.remark,
        evidence_ref=refs,
    )
    db.add(op)
    db.commit()
    db.refresh(c)
    return build_complaint_response(db, c)


@post("/{complaint_id:int}/resubmit")
async def resubmit_complaint(
    request: Request,
    state: State,
    complaint_id: int,
    data: Annotated[ResubmitPayload, Body()],
) -> UpgradeComplaintResponse:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())
    c = db.query(UpgradeComplaint).filter(UpgradeComplaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="投诉单不存在")

    from_status = c.status
    c.last_status = c.status

    if current_user.role == "agent":
        if c.status not in ["已退回"]:
            raise HTTPException(status_code=400, detail="坐席仅可重新提交已退回的投诉单")
        c.status = "重新提交"
        c.resubmit_count = (c.resubmit_count or 0) + 1
    elif current_user.role == "supervisor":
        if c.status not in ["主管退回"]:
            raise HTTPException(status_code=400, detail="主管仅可重新提交主管退回的投诉单")
        c.status = "待复核"
    else:
        raise HTTPException(status_code=403, detail="无权重新提交")

    refs = add_evidences(db, c.id, current_user.id, data.evidences)

    op = OperationLog(
        complaint_id=c.id,
        operator_id=current_user.id,
        operator_role=current_user.role,
        action="重新提交",
        from_status=from_status,
        to_status=c.status,
        remark=data.remark,
        evidence_ref=refs,
    )
    db.add(op)
    db.commit()
    db.refresh(c)
    return build_complaint_response(db, c)


@get("/{complaint_id:int}/operations")
async def list_operations(
    request: Request,
    state: State,
    complaint_id: int,
) -> List[OperationLogResponse]:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())
    c = db.query(UpgradeComplaint).filter(UpgradeComplaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="投诉单不存在")
    ops = db.query(OperationLog).filter(OperationLog.complaint_id == complaint_id).order_by(OperationLog.created_at.desc()).all()
    result = []
    for op in ops:
        or_ = OperationLogResponse.model_validate(op)
        user = db.query(User).filter(User.id == op.operator_id).first()
        if user:
            or_.operator_name = user.real_name
        result.append(or_)
    return result


def process_batch_ids(db: Session, ids: List[int]) -> List[UpgradeComplaint]:
    items = db.query(UpgradeComplaint).filter(UpgradeComplaint.id.in_(ids)).all()
    if not items:
        raise HTTPException(status_code=404, detail="未找到符合条件的投诉单")
    return items


@post("/batch-upgrade")
async def batch_upgrade(
    request: Request,
    state: State,
    data: Annotated[BatchActionRequest, Body()],
) -> Dict[str, Any]:
    current_user = await get_current_user(request, state)
    if current_user.role != "agent":
        raise HTTPException(status_code=403, detail="只有客服坐席可以批量升级")
    db: Session = next(get_db())
    items = process_batch_ids(db, data.ids)
    payload = data.payload or {}
    remark = payload.get("remark")
    ev_list_payload = payload.get("evidences", [])
    ev_list = [EvidenceCreate(**e) for e in ev_list_payload]

    success = 0
    failed = 0
    for c in items:
        if c.status not in ["待提交", "重新提交"]:
            failed += 1
            continue
        from_status = c.status
        c.last_status = c.status
        c.status = "待质检"
        c.agent_submit_by = current_user.id
        c.agent_submit_at = datetime.now()
        c.agent_remark = remark
        refs = add_evidences(db, c.id, current_user.id, ev_list)
        c.agent_evidence = refs
        db.add(OperationLog(
            complaint_id=c.id,
            operator_id=current_user.id,
            operator_role=current_user.role,
            action="批量升级",
            from_status=from_status,
            to_status="待质检",
            remark=remark,
            evidence_ref=refs,
        ))
        success += 1
    db.commit()
    return {"success": success, "failed": failed, "total": len(items)}


@post("/batch-transfer")
async def batch_transfer(
    request: Request,
    state: State,
    data: Annotated[BatchActionRequest, Body()],
) -> Dict[str, Any]:
    current_user = await get_current_user(request, state)
    if current_user.role != "supervisor":
        raise HTTPException(status_code=403, detail="只有质检主管可以批量转派")
    db: Session = next(get_db())
    items = process_batch_ids(db, data.ids)
    payload = data.payload or {}
    remark = payload.get("remark")
    assigned_dept = payload.get("assignedDept")
    assigned_handler = payload.get("assignedHandler")
    exception_reason = payload.get("exceptionReason")
    result = payload.get("result", "转派处理")
    ev_list_payload = payload.get("evidences", [])
    ev_list = [EvidenceCreate(**e) for e in ev_list_payload]

    success = 0
    failed = 0
    for c in items:
        if c.status not in ["待质检", "待复核", "重新提交"]:
            failed += 1
            continue
        from_status = c.status
        c.last_status = c.status
        c.status = "待复核"
        c.supervisor_handle_by = current_user.id
        c.supervisor_handle_at = datetime.now()
        c.supervisor_result = result
        c.assigned_dept = assigned_dept
        c.assigned_handler = assigned_handler
        c.exception_reason = exception_reason
        c.supervisor_remark = remark
        refs = add_evidences(db, c.id, current_user.id, ev_list)
        c.supervisor_evidence = refs
        db.add(OperationLog(
            complaint_id=c.id,
            operator_id=current_user.id,
            operator_role=current_user.role,
            action="批量转派",
            from_status=from_status,
            to_status="待复核",
            remark=remark,
            exception_reason=exception_reason,
            evidence_ref=refs,
            extra_data={"assignedDept": assigned_dept, "assignedHandler": assigned_handler, "result": result},
        ))
        success += 1
    db.commit()
    return {"success": success, "failed": failed, "total": len(items)}


@post("/batch-confirm")
async def batch_confirm(
    request: Request,
    state: State,
    data: Annotated[BatchActionRequest, Body()],
) -> Dict[str, Any]:
    current_user = await get_current_user(request, state)
    if current_user.role != "manager":
        raise HTTPException(status_code=403, detail="只有客服经理可以批量确认")
    db: Session = next(get_db())
    items = process_batch_ids(db, data.ids)
    payload = data.payload or {}
    remark = payload.get("remark")
    result = payload.get("result", "赔付通过")
    compensation_amount = float(payload.get("compensationAmount", 0) or 0)
    compensation_method = payload.get("compensationMethod")
    ev_list_payload = payload.get("evidences", [])
    ev_list = [EvidenceCreate(**e) for e in ev_list_payload]

    success = 0
    failed = 0
    for c in items:
        if c.status != "待复核":
            failed += 1
            continue
        from_status = c.status
        c.last_status = c.status
        c.status = "已完成" if result == "赔付通过" else "主管退回"
        c.manager_confirm_by = current_user.id
        c.manager_confirm_at = datetime.now()
        c.manager_result = result
        c.compensation_amount = compensation_amount
        c.compensation_method = compensation_method
        c.manager_remark = remark
        refs = add_evidences(db, c.id, current_user.id, ev_list)
        c.manager_evidence = refs
        db.add(OperationLog(
            complaint_id=c.id,
            operator_id=current_user.id,
            operator_role=current_user.role,
            action="批量确认",
            from_status=from_status,
            to_status=c.status,
            remark=remark,
            evidence_ref=refs,
            extra_data={"compensationAmount": compensation_amount, "compensationMethod": compensation_method, "result": result},
        ))
        success += 1
    db.commit()
    return {"success": success, "failed": failed, "total": len(items)}


@post("/batch-reject")
async def batch_reject(
    request: Request,
    state: State,
    data: Annotated[BatchActionRequest, Body()],
) -> Dict[str, Any]:
    current_user = await get_current_user(request, state)
    db: Session = next(get_db())
    items = process_batch_ids(db, data.ids)
    payload = data.payload or {}
    remark = payload.get("remark")
    ev_list_payload = payload.get("evidences", [])
    ev_list = [EvidenceCreate(**e) for e in ev_list_payload]

    success = 0
    failed = 0
    for c in items:
        from_status = c.status
        c.last_status = c.status
        action = None
        if current_user.role == "supervisor":
            if c.status not in ["待质检"]:
                failed += 1
                continue
            c.status = "已退回"
            action = "批量退回坐席"
        elif current_user.role == "manager":
            if c.status not in ["待复核"]:
                failed += 1
                continue
            c.status = "主管退回"
            action = "批量退回主管"
        else:
            raise HTTPException(status_code=403, detail="无权批量退回")
        refs = add_evidences(db, c.id, current_user.id, ev_list)
        db.add(OperationLog(
            complaint_id=c.id,
            operator_id=current_user.id,
            operator_role=current_user.role,
            action=action,
            from_status=from_status,
            to_status=c.status,
            remark=remark,
            evidence_ref=refs,
        ))
        success += 1
    db.commit()
    return {"success": success, "failed": failed, "total": len(items)}


complaints_router = Router(
    path="/api/complaints",
    route_handlers=[
        list_complaints,
        get_stats,
        get_complaint_detail,
        update_complaint,
        upgrade_complaint,
        transfer_complaint,
        confirm_complaint,
        reject_complaint,
        resubmit_complaint,
        list_operations,
        batch_upgrade,
        batch_transfer,
        batch_confirm,
        batch_reject,
    ],
    tags=["投诉单管理"],
)
