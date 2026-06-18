from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from sqlalchemy.orm import Session
from sqlalchemy import func, Integer
from typing import List, Optional
from datetime import datetime, timedelta
import uuid

from .database import get_db
from .models import User, BaggageEvent, AuditTrail, BatchResult
from .schemas import (
    UserLogin, UserResponse, BaggageEventResponse, AuditTrailResponse,
    BatchProcessRequest, BatchProcessResponse, BatchResultItem,
    BatchResultResponse, BatchHistoryItem,
    StatusUpdateRequest, BaggageEventUpdate
)
from passlib.context import CryptContext

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBasic()

app = FastAPI(title="航空地服-月底集中处理行李事件单系统")

FRONTEND_PORT = 3005
BACKEND_PORT = 8005

origins = [
    f"http://localhost:{FRONTEND_PORT}",
    f"http://127.0.0.1:{FRONTEND_PORT}",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_current_user(credentials: HTTPBasicCredentials = Depends(security), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == credentials.username).first()
    if not user or not pwd_context.verify(credentials.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
            headers={"WWW-Authenticate": "Basic"},
        )
    return user

def add_audit_trail(db: Session, event_id: int, event_no: str, operator: str, 
                    operator_role: str, action: str, old_status: Optional[str], 
                    new_status: Optional[str], remark: Optional[str]):
    audit = AuditTrail(
        event_id=event_id,
        event_no=event_no,
        operator=operator,
        operator_role=operator_role,
        action=action,
        old_status=old_status,
        new_status=new_status,
        remark=remark
    )
    db.add(audit)

ROLLBACK_MAP = {
    "站点经理队列": ("行李主管队列", "李主管", "行李主管"),
    "行李主管队列": ("值机员队列", "张值机", "值机员"),
    "值机员队列": ("值机员队列", "张值机", "值机员"),
}

FORWARD_MAP = {
    "值机员": ("行李主管队列", "李主管", "行李主管"),
    "行李主管": ("站点经理队列", "王经理", "站点经理"),
}

def apply_rollback(event: BaggageEvent):
    target_queue, handler, role = ROLLBACK_MAP.get(
        event.queue_type, ("值机员队列", "张值机", "值机员")
    )
    event.rollback_queue = target_queue
    event.correction_handler = handler
    event.correction_handler_role = role
    event.queue_type = target_queue
    event.current_handler = handler
    event.current_handler_role = role

def apply_forward(event: BaggageEvent, user_role: str):
    target_queue, handler, role = FORWARD_MAP.get(
        user_role, ("站点经理队列", "王经理", "站点经理")
    )
    event.queue_type = target_queue
    event.current_handler = handler
    event.current_handler_role = role
    event.rollback_queue = None
    event.correction_handler = None
    event.correction_handler_role = None

def can_handle_event(user_role: str, queue_type: str) -> bool:
    role_queue_map = {
        "值机员": "值机员队列",
        "行李主管": "行李主管队列",
        "站点经理": "站点经理队列"
    }
    return role_queue_map.get(user_role) == queue_type

def validate_event_for_handling(event: BaggageEvent, user_role: str, expected_version: int) -> Optional[str]:
    if event.version != expected_version:
        return "状态冲突"
    if not can_handle_event(user_role, event.queue_type):
        return "越权"
    return None

def check_required_attachments(event: BaggageEvent) -> bool:
    if not event.attachments or len(event.attachments.strip()) == 0:
        return False
    if event.event_type == "赔付确认":
        if not event.result or "赔付" not in event.result:
            return False
    if event.event_type == "查找派单":
        if not event.result or len(event.result.strip()) < 10:
            return False
    return True

@app.post("/api/login", response_model=UserResponse)
def login(user_login: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == user_login.username).first()
    if not user or not pwd_context.verify(user_login.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误"
        )
    return user

@app.get("/api/events", response_model=List[BaggageEventResponse])
def get_events(
    queue_type: Optional[str] = None,
    status: Optional[str] = None,
    event_type: Optional[str] = None,
    is_overdue: Optional[bool] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    query = db.query(BaggageEvent)
    if queue_type:
        query = query.filter(BaggageEvent.queue_type == queue_type)
    if status:
        query = query.filter(BaggageEvent.status == status)
    if event_type:
        query = query.filter(BaggageEvent.event_type == event_type)
    if is_overdue is not None:
        query = query.filter(BaggageEvent.is_overdue == is_overdue)
    
    query = query.order_by(BaggageEvent.priority.desc(), BaggageEvent.deadline.asc())
    return query.all()

@app.get("/api/events/{event_id}", response_model=BaggageEventResponse)
def get_event_detail(
    event_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    event = db.query(BaggageEvent).filter(BaggageEvent.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="事件单不存在")
    return event

@app.get("/api/events/{event_id}/audit-trails", response_model=List[AuditTrailResponse])
def get_audit_trails(
    event_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    event = db.query(BaggageEvent).filter(BaggageEvent.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="事件单不存在")
    trails = db.query(AuditTrail).filter(AuditTrail.event_id == event_id).order_by(AuditTrail.timestamp.desc()).all()
    return trails

@app.put("/api/events/{event_id}/status", response_model=BaggageEventResponse)
def update_event_status(
    event_id: int,
    request: StatusUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    event = db.query(BaggageEvent).filter(BaggageEvent.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="事件单不存在")

    version_error = validate_event_for_handling(event, current_user.role, request.version)
    if version_error:
        if version_error == "状态冲突":
            raise HTTPException(status_code=409, detail=f"状态冲突：版本号不一致(v{event.version}≠v{request.version})，请刷新后重试")
        elif version_error == "越权":
            raise HTTPException(status_code=403, detail=f"越权操作：您({current_user.role})无权处理此队列({event.queue_type})的事件单")

    old_status = event.status
    old_version = event.version
    old_queue_type = event.queue_type

    if request.status == "核验失败":
        if not request.reject_reason:
            raise HTTPException(status_code=400, detail="核验失败必须填写退回原因")
        event.reject_reason = request.reject_reason
        event.audit_remark = request.remark
        event.abnormal_reason = request.reject_reason
        apply_rollback(event)

    if request.status == "核验完成":
        if event.is_overdue:
            event.abnormal_reason = "逾期"
            raise HTTPException(status_code=400, detail="逾期单据不能直接核验完成，请先处理逾期问题")
        if not check_required_attachments(event):
            event.abnormal_reason = "缺证据"
            raise HTTPException(status_code=400, detail="缺证据：附件或处理结果不完整")
        if request.result:
            event.result = request.result
        event.abnormal_reason = None

    if request.status == "待核验" and current_user.role in FORWARD_MAP:
        apply_forward(event, current_user.role)

    event.status = request.status
    event.version = old_version + 1
    event.audit_remark = request.remark or event.audit_remark
    event.updated_at = datetime.utcnow()

    action_map = {
        "待核验": "提交核验",
        "核验失败": "核验驳回",
        "核验完成": "核验通过"
    }
    action = action_map.get(request.status, "状态更新")

    audit_remark_parts = []
    if request.remark:
        audit_remark_parts.append(request.remark)
    if request.status == "核验失败":
        audit_remark_parts.append(f"回退队列：{event.rollback_queue}，补正责任人：{event.correction_handler}({event.correction_handler_role})")
        audit_remark_parts.append(f"异常原因：{event.abnormal_reason}")
    audit_remark_text = "；".join(audit_remark_parts) if audit_remark_parts else None

    add_audit_trail(
        db, event.id, event.event_no, current_user.real_name,
        current_user.role, action, old_status, request.status,
        audit_remark_text
    )

    db.commit()
    db.refresh(event)
    return event

@app.put("/api/events/{event_id}", response_model=BaggageEventResponse)
def update_event(
    event_id: int,
    update: BaggageEventUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    event = db.query(BaggageEvent).filter(BaggageEvent.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="事件单不存在")

    if not can_handle_event(current_user.role, event.queue_type):
        raise HTTPException(status_code=403, detail="越权操作：您无权编辑此队列的事件单")

    old_status = event.status

    if update.result:
        event.result = update.result
    if update.reject_reason:
        event.reject_reason = update.reject_reason
    if update.audit_remark:
        event.audit_remark = update.audit_remark
    if update.attachments:
        event.attachments = update.attachments
    if update.abnormal_tags:
        event.abnormal_tags = update.abnormal_tags

    event.version += 1
    event.updated_at = datetime.utcnow()

    if event.status == "核验失败":
        event.status = "待核验"
        event.abnormal_reason = None

    event.correction_handler = current_user.real_name
    event.correction_handler_role = current_user.role

    add_audit_trail(
        db, event.id, event.event_no, current_user.real_name,
        current_user.role, "补正材料", old_status, event.status,
        f"补正责任人：{current_user.real_name}({current_user.role})；更新材料：" + (update.audit_remark or "补充相关附件和结果")
    )

    db.commit()
    db.refresh(event)
    return event

@app.post("/api/batch/process", response_model=BatchProcessResponse)
def batch_process(
    request: BatchProcessRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    batch_no = f"BATCH-{datetime.now().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
    
    results: List[BatchResultItem] = []
    success_count = 0
    fail_count = 0

    for item in request.items:
        event = db.query(BaggageEvent).filter(BaggageEvent.id == item.event_id).first()
        if not event:
            fail_count += 1
            results.append(BatchResultItem(
                event_id=item.event_id,
                event_no="UNKNOWN",
                event_version=0,
                success=False,
                fail_reason="事件单不存在",
                fail_detail="未找到该事件单记录",
                rollback_queue=None,
                correction_handler=None,
                abnormal_reason="事件单不存在",
                audit_remark=request.remark
            ))
            batch_result_fail = BatchResult(
                batch_no=batch_no,
                event_id=item.event_id,
                event_no="UNKNOWN",
                event_version=0,
                success=False,
                fail_reason="事件单不存在",
                fail_detail="未找到该事件单记录",
                abnormal_reason="事件单不存在",
                operator=current_user.real_name,
                operator_role=current_user.role,
                audit_remark=request.remark
            )
            db.add(batch_result_fail)
            continue

        version_error = validate_event_for_handling(event, current_user.role, item.version)
        if version_error:
            fail_count += 1
            rollback_info = ROLLBACK_MAP.get(event.queue_type, ("值机员队列", "张值机", "值机员"))
            results.append(BatchResultItem(
                event_id=item.event_id,
                event_no=event.event_no,
                event_version=event.version,
                success=False,
                fail_reason=version_error,
                fail_detail=f"{version_error}：无法处理此事件单",
                rollback_queue=rollback_info[0],
                correction_handler=rollback_info[1],
                correction_handler_role=rollback_info[2],
                abnormal_reason=version_error,
                audit_remark=request.remark
            ))
            batch_result_fail = BatchResult(
                batch_no=batch_no,
                event_id=event.id,
                event_no=event.event_no,
                event_version=event.version,
                success=False,
                fail_reason=version_error,
                fail_detail=f"{version_error}：无法处理此事件单",
                rollback_queue=rollback_info[0],
                correction_handler=rollback_info[1],
                correction_handler_role=rollback_info[2],
                abnormal_reason=version_error,
                operator=current_user.real_name,
                operator_role=current_user.role,
                audit_remark=request.remark
            )
            db.add(batch_result_fail)
            continue

        if request.action == "核验完成":
            if event.is_overdue:
                fail_count += 1
                event.abnormal_reason = "逾期"
                event.audit_remark = (event.audit_remark + "；" if event.audit_remark else "") + f"批量核验失败[{batch_no}]：逾期(优先判定)，" + (request.remark or "逾期不能核验完成，需先处理逾期问题")
                rollback_info = ROLLBACK_MAP.get(event.queue_type, ("值机员队列", "张值机", "值机员"))
                results.append(BatchResultItem(
                    event_id=item.event_id,
                    event_no=event.event_no,
                    event_version=event.version,
                    success=False,
                    fail_reason="逾期",
                    fail_detail="逾期单据(优先判定)：逾期优先于缺证据，请先单独处理逾期问题",
                    rollback_queue=event.queue_type,
                    correction_handler=event.current_handler,
                    correction_handler_role=event.current_handler_role,
                    abnormal_reason="逾期",
                    audit_remark=request.remark
                ))
                batch_result_fail = BatchResult(
                    batch_no=batch_no,
                    event_id=event.id,
                    event_no=event.event_no,
                    event_version=event.version,
                    success=False,
                    fail_reason="逾期",
                    fail_detail="逾期单据(优先判定)：逾期优先于缺证据，请先单独处理逾期问题",
                    rollback_queue=event.queue_type,
                    correction_handler=event.current_handler,
                    correction_handler_role=event.current_handler_role,
                    abnormal_reason="逾期",
                    operator=current_user.real_name,
                    operator_role=current_user.role,
                    audit_remark=request.remark
                )
                db.add(batch_result_fail)
                add_audit_trail(
                    db, event.id, event.event_no, current_user.real_name,
                    current_user.role, "批量核验失败",
                    event.status, event.status,
                    f"批次号：{batch_no}；失败原因：逾期(优先判定)；备注：{request.remark or '无'}"
                )
                continue

            if not check_required_attachments(event):
                fail_count += 1
                event.abnormal_reason = "缺证据"
                event.audit_remark = (event.audit_remark + "；" if event.audit_remark else "") + f"批量核验失败[{batch_no}]：缺证据，" + (request.remark or "需补充附件和处理结果")
                rollback_info = ROLLBACK_MAP.get(event.queue_type, ("值机员队列", "张值机", "值机员"))
                results.append(BatchResultItem(
                    event_id=item.event_id,
                    event_no=event.event_no,
                    event_version=event.version,
                    success=False,
                    fail_reason="缺证据",
                    fail_detail="附件或处理结果不完整，无法通过核验",
                    rollback_queue=event.queue_type,
                    correction_handler=event.current_handler,
                    correction_handler_role=event.current_handler_role,
                    abnormal_reason="缺证据",
                    audit_remark=request.remark
                ))
                batch_result_fail = BatchResult(
                    batch_no=batch_no,
                    event_id=event.id,
                    event_no=event.event_no,
                    event_version=event.version,
                    success=False,
                    fail_reason="缺证据",
                    fail_detail="附件或处理结果不完整，无法通过核验",
                    rollback_queue=event.queue_type,
                    correction_handler=event.current_handler,
                    correction_handler_role=event.current_handler_role,
                    abnormal_reason="缺证据",
                    operator=current_user.real_name,
                    operator_role=current_user.role,
                    audit_remark=request.remark
                )
                db.add(batch_result_fail)
                add_audit_trail(
                    db, event.id, event.event_no, current_user.real_name,
                    current_user.role, "批量核验失败",
                    event.status, event.status,
                    f"批次号：{batch_no}；失败原因：缺证据；备注：{request.remark or '无'}"
                )
                continue

        old_status = event.status
        old_queue_type = event.queue_type
        event.status = request.action
        event.version += 1
        event.updated_at = datetime.utcnow()

        if request.action == "核验完成":
            event.abnormal_reason = None
        elif request.action == "核验失败":
            event.reject_reason = request.remark or "批量核验未通过"
            event.abnormal_reason = event.reject_reason
            apply_rollback(event)
        elif request.action == "待核验" and current_user.role in FORWARD_MAP:
            apply_forward(event, current_user.role)

        action_map = {
            "待核验": "批量提交核验",
            "核验失败": "批量核验驳回",
            "核验完成": "批量核验通过"
        }
        action = action_map.get(request.action, "批量状态更新")

        audit_remark_parts = [f"批次号：{batch_no}"]
        if request.remark:
            audit_remark_parts.append(f"备注：{request.remark}")
        if request.action == "核验失败":
            audit_remark_parts.append(f"回退队列：{event.rollback_queue}，补正责任人：{event.correction_handler}({event.correction_handler_role})")
            audit_remark_parts.append(f"异常原因：{event.abnormal_reason}")
        audit_remark_text = "；".join(audit_remark_parts)

        add_audit_trail(
            db, event.id, event.event_no, current_user.real_name,
            current_user.role, action, old_status, request.action,
            audit_remark_text
        )

        batch_result = BatchResult(
            batch_no=batch_no,
            event_id=event.id,
            event_no=event.event_no,
            event_version=event.version,
            success=True,
            rollback_queue=event.rollback_queue,
            correction_handler=event.correction_handler,
            correction_handler_role=event.correction_handler_role,
            abnormal_reason=event.abnormal_reason,
            operator=current_user.real_name,
            operator_role=current_user.role,
            audit_remark=request.remark
        )
        db.add(batch_result)

        success_count += 1
        results.append(BatchResultItem(
            event_id=item.event_id,
            event_no=event.event_no,
            event_version=event.version,
            success=True,
            rollback_queue=event.rollback_queue,
            correction_handler=event.correction_handler,
            correction_handler_role=event.correction_handler_role,
            abnormal_reason=event.abnormal_reason,
            audit_remark=request.remark
        ))

    db.commit()

    return BatchProcessResponse(
        batch_no=batch_no,
        total_count=len(request.items),
        success_count=success_count,
        fail_count=fail_count,
        results=results
    )

@app.get("/api/batch/history", response_model=List[BatchHistoryItem])
def get_batch_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    from sqlalchemy import func
    rows = (
        db.query(
            BatchResult.batch_no,
            BatchResult.operator,
            BatchResult.operator_role,
            BatchResult.audit_remark,
            func.min(BatchResult.created_at).label("created_at"),
            func.count(BatchResult.id).label("total_count"),
            func.sum(func.cast(BatchResult.success, Integer)).label("success_count"),
            func.sum(func.cast(~BatchResult.success, Integer)).label("fail_count"),
        )
        .group_by(
            BatchResult.batch_no,
            BatchResult.operator,
            BatchResult.operator_role,
            BatchResult.audit_remark,
        )
        .order_by(func.min(BatchResult.created_at).desc())
        .limit(50)
        .all()
    )

    action_map = {
        "批量提交核验": "批量提交核验",
        "批量核验驳回": "批量核验驳回",
        "批量核验通过": "批量核验通过",
        "批量核验失败": "批量核验失败",
    }

    history: List[BatchHistoryItem] = []
    for row in rows:
        batch_no = row.batch_no
        action = "批量处理"
        first_trail = (
            db.query(AuditTrail)
            .filter(AuditTrail.remark.contains(f"批次号：{batch_no}"))
            .order_by(AuditTrail.id.asc())
            .first()
        )
        if first_trail:
            raw_action = first_trail.action
            action = raw_action if raw_action in action_map.values() else raw_action

        history.append(BatchHistoryItem(
            batch_no=batch_no,
            operator=row.operator,
            operator_role=row.operator_role,
            action=action,
            total_count=row.total_count or 0,
            success_count=row.success_count or 0,
            fail_count=row.fail_count or 0,
            created_at=row.created_at,
            audit_remark=row.audit_remark,
        ))
    return history

@app.get("/api/batch/{batch_no}", response_model=List[BatchResultResponse])
def get_batch_detail(
    batch_no: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    rows = (
        db.query(BatchResult)
        .filter(BatchResult.batch_no == batch_no)
        .order_by(BatchResult.id.asc())
        .all()
    )
    return rows

@app.get("/api/stats")
def get_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    role_queue_map = {
        "值机员": "值机员队列",
        "行李主管": "行李主管队列",
        "站点经理": "站点经理队列"
    }
    queue_type = role_queue_map.get(current_user.role)
    
    total = db.query(BaggageEvent).filter(BaggageEvent.queue_type == queue_type).count()
    pending = db.query(BaggageEvent).filter(
        BaggageEvent.queue_type == queue_type,
        BaggageEvent.status == "待核验"
    ).count()
    failed = db.query(BaggageEvent).filter(
        BaggageEvent.queue_type == queue_type,
        BaggageEvent.status == "核验失败"
    ).count()
    completed = db.query(BaggageEvent).filter(
        BaggageEvent.queue_type == queue_type,
        BaggageEvent.status == "核验完成"
    ).count()
    overdue = db.query(BaggageEvent).filter(
        BaggageEvent.queue_type == queue_type,
        BaggageEvent.is_overdue == True
    ).count()

    return {
        "total": total,
        "pending": pending,
        "failed": failed,
        "completed": completed,
        "overdue": overdue,
        "queue_type": queue_type
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=BACKEND_PORT)
