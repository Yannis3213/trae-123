from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime, timedelta
import uuid

from .database import get_db
from .models import User, BaggageEvent, AuditTrail, BatchResult
from .schemas import (
    UserLogin, UserResponse, BaggageEventResponse, AuditTrailResponse,
    BatchProcessRequest, BatchProcessResponse, BatchResultItem,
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

def can_handle_event(user_role: str, queue_type: str) -> bool:
    role_queue_map = {
        "值机员": "值机员队列",
        "行李主管": "行李主管队列",
        "站点经理": "站点经理队列"
    }
    return role_queue_map.get(user_role) == queue_type

def validate_event_for_handling(event: BaggageEvent, user_role: str, expected_version: int) -> Optional[str]:
    if event.version != expected_version:
        return "旧版本"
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
        if version_error == "旧版本":
            raise HTTPException(status_code=409, detail=f"状态冲突：{version_error}，请刷新后重试")
        elif version_error == "越权":
            raise HTTPException(status_code=403, detail=f"越权操作：您无权处理此队列的事件单")

    old_status = event.status
    old_version = event.version

    if request.status == "核验失败":
        if not request.reject_reason:
            raise HTTPException(status_code=400, detail="核验失败必须填写退回原因")
        event.reject_reason = request.reject_reason
        event.audit_remark = request.remark

    if request.status == "核验完成":
        if event.is_overdue:
            raise HTTPException(status_code=400, detail="逾期单据不能直接核验完成，请先处理逾期问题")
        if not check_required_attachments(event):
            raise HTTPException(status_code=400, detail="缺证据：附件或处理结果不完整")
        if request.result:
            event.result = request.result

    event.status = request.status
    event.version = old_version + 1
    event.audit_remark = request.remark or event.audit_remark
    event.updated_at = datetime.utcnow()

    if current_user.role == "值机员" and request.status == "待核验":
        event.queue_type = "行李主管队列"
        event.current_handler = "李主管"
        event.current_handler_role = "行李主管"
    elif current_user.role == "行李主管" and request.status == "待核验":
        event.queue_type = "站点经理队列"
        event.current_handler = "王经理"
        event.current_handler_role = "站点经理"

    action_map = {
        "待核验": "提交核验",
        "核验失败": "核验驳回",
        "核验完成": "核验通过"
    }
    action = action_map.get(request.status, "状态更新")

    add_audit_trail(
        db, event.id, event.event_no, current_user.real_name,
        current_user.role, action, old_status, request.status,
        request.remark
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

    add_audit_trail(
        db, event.id, event.event_no, current_user.real_name,
        current_user.role, "补正材料", old_status, event.status,
        "更新材料：" + (update.audit_remark or "补充相关附件和结果")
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

    has_overdue = any(
        db.query(BaggageEvent).filter(
            BaggageEvent.id == item.event_id,
            BaggageEvent.is_overdue == True
        ).first() is not None
        for item in request.items
    )

    if has_overdue and request.action == "核验完成":
        raise HTTPException(
            status_code=400,
            detail="逾期单据不能整批放行，请先单独处理逾期单据"
        )

    for item in request.items:
        event = db.query(BaggageEvent).filter(BaggageEvent.id == item.event_id).first()
        if not event:
            fail_count += 1
            results.append(BatchResultItem(
                event_id=item.event_id,
                event_no="UNKNOWN",
                success=False,
                fail_reason="事件单不存在",
                fail_detail="未找到该事件单记录"
            ))
            continue

        version_error = validate_event_for_handling(event, current_user.role, item.version)
        if version_error:
            fail_count += 1
            results.append(BatchResultItem(
                event_id=item.event_id,
                event_no=event.event_no,
                success=False,
                fail_reason=version_error,
                fail_detail=f"{version_error}：无法处理此事件单"
            ))
            continue

        if request.action == "核验完成":
            if not check_required_attachments(event):
                fail_count += 1
                results.append(BatchResultItem(
                    event_id=item.event_id,
                    event_no=event.event_no,
                    success=False,
                    fail_reason="缺证据",
                    fail_detail="附件或处理结果不完整，无法通过核验"
                ))
                continue

        old_status = event.status
        event.status = request.action
        event.version += 1
        event.updated_at = datetime.utcnow()

        if request.action == "核验完成":
            if event.result:
                pass
        elif request.action == "核验失败":
            event.reject_reason = request.remark or "批量核验未通过"

        action_map = {
            "待核验": "批量提交核验",
            "核验失败": "批量核验驳回",
            "核验完成": "批量核验通过"
        }
        action = action_map.get(request.action, "批量状态更新")

        add_audit_trail(
            db, event.id, event.event_no, current_user.real_name,
            current_user.role, action, old_status, request.action,
            f"批次号：{batch_no}，备注：{request.remark or '无'}"
        )

        batch_result = BatchResult(
            batch_no=batch_no,
            event_id=event.id,
            event_no=event.event_no,
            success=True,
            operator=current_user.real_name,
            operator_role=current_user.role
        )
        db.add(batch_result)

        success_count += 1
        results.append(BatchResultItem(
            event_id=item.event_id,
            event_no=event.event_no,
            success=True
        ))

    db.commit()

    return BatchProcessResponse(
        batch_no=batch_no,
        total_count=len(request.items),
        success_count=success_count,
        fail_count=fail_count,
        results=results
    )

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
