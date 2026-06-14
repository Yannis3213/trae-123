from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models import (
    User, Role, Status, ReleaseApplication, AuditLog
)
from app.schemas import AuditLogResponse
from app.core.response import success, fail

router = APIRouter(prefix="/audit-logs", tags=["审计日志管理"])


@router.get("/application/{application_id}")
def get_audit_logs_by_application(
    application_id: int,
    action: Optional[str] = Query(None, description="按操作类型筛选"),
    is_success: Optional[bool] = Query(None, description="按是否成功筛选"),
    start_time: Optional[datetime] = Query(None, description="开始时间"),
    end_time: Optional[datetime] = Query(None, description="结束时间"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(ReleaseApplication).filter(
        ReleaseApplication.id == application_id
    ).first()
    if not app:
        return fail("申请不存在", 404)
    if current_user.role in [Role.PM_ASSISTANT, Role.DEV_LEAD, Role.DELIVERY_MGR]:
        if current_user.role == Role.PM_ASSISTANT:
            if app.project_manager != current_user.full_name:
                if app.status != Status.PENDING_CORRECTION:
                    return fail("无权查看此申请的审计日志", 403)
        elif current_user.role == Role.DEV_LEAD:
            if app.dev_lead_id != current_user.id:
                return fail("无权查看此申请的审计日志", 403)
        elif current_user.role == Role.DELIVERY_MGR:
            if app.delivery_mgr_id != current_user.id:
                return fail("无权查看此申请的审计日志", 403)
    query = db.query(AuditLog).filter(
        AuditLog.application_id == application_id
    )
    if action:
        query = query.filter(AuditLog.action.like(f"%{action}%"))
    if is_success is not None:
        query = query.filter(AuditLog.is_success == is_success)
    if start_time:
        query = query.filter(AuditLog.operated_at >= start_time)
    if end_time:
        query = query.filter(AuditLog.operated_at <= end_time)
    logs = query.order_by(AuditLog.operated_at.asc()).all()
    data = [AuditLogResponse.model_validate(log).model_dump() for log in logs]
    return success(data=data)


@router.get("")
def list_audit_logs(
    application_id: Optional[int] = Query(None, description="申请ID"),
    operator_id: Optional[int] = Query(None, description="操作人ID"),
    apply_no: Optional[str] = Query(None, description="申请单号模糊搜索"),
    action: Optional[str] = Query(None, description="操作类型"),
    is_success: Optional[bool] = Query(None, description="是否成功"),
    start_time: Optional[datetime] = Query(None, description="开始时间"),
    end_time: Optional[datetime] = Query(None, description="结束时间"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role not in [
        Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER
    ]:
        return fail("只有登记员、审核主管、复核负责人可以查看全部审计日志", 403)
    query = db.query(AuditLog)
    if application_id:
        query = query.filter(AuditLog.application_id == application_id)
    if operator_id:
        query = query.filter(AuditLog.operator_id == operator_id)
    if apply_no:
        app_subq = db.query(ReleaseApplication.id).filter(
            ReleaseApplication.apply_no.like(f"%{apply_no}%")
        ).subquery()
        query = query.filter(AuditLog.application_id.in_(app_subq))
    if action:
        query = query.filter(AuditLog.action.like(f"%{action}%"))
    if is_success is not None:
        query = query.filter(AuditLog.is_success == is_success)
    if start_time:
        query = query.filter(AuditLog.operated_at >= start_time)
    if end_time:
        query = query.filter(AuditLog.operated_at <= end_time)
    logs = (
        query.order_by(AuditLog.operated_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    data = [AuditLogResponse.model_validate(log).model_dump() for log in logs]
    return success(data=data)


@router.get("/failures")
def get_failure_logs(
    application_id: Optional[int] = Query(None, description="按申请筛选失败记录"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role not in [
        Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER
    ]:
        return fail("无权限查看失败日志", 403)
    query = db.query(AuditLog).filter(
        AuditLog.is_success == False
    )
    if application_id:
        query = query.filter(AuditLog.application_id == application_id)
    logs = (
        query.order_by(AuditLog.operated_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    data = [AuditLogResponse.model_validate(log).model_dump() for log in logs]
    return success(data=data)
