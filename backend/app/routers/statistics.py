from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, and_, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models import (
    User, Role, Status, ReleaseApplication, ProcessRecord
)
from app.schemas import (
    DashboardStatisticsResponse, StatusDistributionItem,
    RoleQueueItem, TimeoutStatistics, ReleaseApplicationResponse
)
from app.core.response import success, fail

router = APIRouter(prefix="/statistics", tags=["统计仪表盘"])


def count_by_status(db: Session, status_val: Status) -> int:
    return db.query(func.count(ReleaseApplication.id)).filter(
        ReleaseApplication.status == status_val
    ).scalar() or 0


def count_timeout_total(db: Session) -> int:
    now = datetime.utcnow()
    return db.query(func.count(ReleaseApplication.id)).filter(
        and_(
            ReleaseApplication.deadline.isnot(None),
            ReleaseApplication.deadline < now,
            ReleaseApplication.status != Status.COMPLETED
        )
    ).scalar() or 0


def count_timeout_by_status(db: Session, status_val: Status) -> int:
    now = datetime.utcnow()
    return db.query(func.count(ReleaseApplication.id)).filter(
        and_(
            ReleaseApplication.status == status_val,
            ReleaseApplication.deadline.isnot(None),
            ReleaseApplication.deadline < now
        )
    ).scalar() or 0


@router.get("/dashboard")
def get_dashboard_statistics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    total_applications = db.query(
        func.count(ReleaseApplication.id)
    ).scalar() or 0
    status_distribution = []
    for s in [Status.PENDING_CORRECTION, Status.REVIEWING, Status.COMPLETED]:
        count = count_by_status(db, s)
        status_distribution.append(
            StatusDistributionItem(status=s, count=count)
        )
    role = current_user.role
    role_queues = []
    if role in [Role.REGISTRAR, Role.PM_ASSISTANT]:
        pc_count = db.query(func.count(ReleaseApplication.id)).filter(
            ReleaseApplication.status == Status.PENDING_CORRECTION
        ).scalar() or 0
        role_queues.append(
            RoleQueueItem(
                role=Role.PM_ASSISTANT,
                queue_name="待补正队列",
                count=pc_count
            )
        )
    if role in [Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER, Role.DEV_LEAD]:
        reviewing_count = db.query(func.count(ReleaseApplication.id)).filter(
            ReleaseApplication.status == Status.REVIEWING
        ).scalar() or 0
        role_queues.append(
            RoleQueueItem(
                role=Role.DEV_LEAD,
                queue_name="复核中队列",
                count=reviewing_count
            )
        )
    if role in [Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER, Role.DELIVERY_MGR]:
        completed_count = db.query(func.count(ReleaseApplication.id)).filter(
            ReleaseApplication.status == Status.COMPLETED
        ).scalar() or 0
        role_queues.append(
            RoleQueueItem(
                role=Role.DELIVERY_MGR,
                queue_name="已办结队列",
                count=completed_count
            )
        )
    if role == Role.DEV_LEAD:
        my_reviewing = db.query(func.count(ReleaseApplication.id)).filter(
            and_(
                ReleaseApplication.dev_lead_id == current_user.id,
                ReleaseApplication.status == Status.REVIEWING
            )
        ).scalar() or 0
        role_queues.append(
            RoleQueueItem(
                role=Role.DEV_LEAD,
                queue_name="我的复核队列",
                count=my_reviewing
            )
        )
    if role == Role.DELIVERY_MGR:
        my_all = db.query(func.count(ReleaseApplication.id)).filter(
            ReleaseApplication.delivery_mgr_id == current_user.id
        ).scalar() or 0
        role_queues.append(
            RoleQueueItem(
                role=Role.DELIVERY_MGR,
                queue_name="我的项目总数",
                count=my_all
            )
        )
    if role == Role.PM_ASSISTANT:
        my_pc = db.query(func.count(ReleaseApplication.id)).filter(
            and_(
                ReleaseApplication.project_manager == current_user.full_name,
                ReleaseApplication.status == Status.PENDING_CORRECTION
            )
        ).scalar() or 0
        role_queues.append(
            RoleQueueItem(
                role=Role.PM_ASSISTANT,
                queue_name="我的待补正",
                count=my_pc
            )
        )
    timeout_total = count_timeout_total(db)
    reviewing_timeout = count_timeout_by_status(db, Status.REVIEWING)
    pending_correction_timeout = count_timeout_by_status(
        db, Status.PENDING_CORRECTION
    )
    timeout_statistics = TimeoutStatistics(
        total_timeout=timeout_total,
        reviewing_timeout=reviewing_timeout,
        pending_correction_timeout=pending_correction_timeout
    )
    recent_applications_query = db.query(ReleaseApplication)
    if role == Role.PM_ASSISTANT:
        recent_applications_query = recent_applications_query.filter(
            or_(
                ReleaseApplication.project_manager == current_user.full_name,
                ReleaseApplication.status == Status.PENDING_CORRECTION
            )
        )
    elif role == Role.DEV_LEAD:
        recent_applications_query = recent_applications_query.filter(
            and_(
                ReleaseApplication.dev_lead_id == current_user.id,
                ReleaseApplication.status == Status.REVIEWING
            )
        )
    elif role == Role.DELIVERY_MGR:
        recent_applications_query = recent_applications_query.filter(
            ReleaseApplication.delivery_mgr_id == current_user.id
        )
    recent_apps = (
        recent_applications_query
        .order_by(ReleaseApplication.updated_at.desc())
        .limit(10)
        .all()
    )
    recent_resp = []
    for app in recent_apps:
        resp = ReleaseApplicationResponse.model_validate(app)
        resp.attachments_count = len(app.attachments) if app.attachments else 0
        recent_resp.append(resp.model_dump())
    data = DashboardStatisticsResponse(
        total_applications=total_applications,
        status_distribution=status_distribution,
        role_queues=role_queues,
        timeout_statistics=timeout_statistics,
        recent_applications=recent_resp
    ).model_dump()
    return success(data=data)


@router.get("/status-distribution")
def get_status_distribution(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    result = []
    for s in [Status.PENDING_CORRECTION, Status.REVIEWING, Status.COMPLETED]:
        count = count_by_status(db, s)
        result.append({
            "status": s.value,
            "status_cn": (
                "待补正" if s == Status.PENDING_CORRECTION
                else "复核中" if s == Status.REVIEWING
                else "已办结"
            ),
            "count": count
        })
    return success(data=result)


@router.get("/my-queue-count")
def get_my_queue_count(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    role = current_user.role
    result = {
        "role": role.value,
        "queues": {}
    }
    if role == Role.REGISTRAR:
        result["queues"]["pending_correction"] = count_by_status(
            db, Status.PENDING_CORRECTION
        )
        result["queues"]["reviewing"] = count_by_status(
            db, Status.REVIEWING
        )
    elif role in [Role.AUDITOR, Role.REVIEWER]:
        result["queues"]["reviewing"] = count_by_status(
            db, Status.REVIEWING
        )
    elif role == Role.PM_ASSISTANT:
        result["queues"]["my_pending_correction"] = (
            db.query(func.count(ReleaseApplication.id)).filter(
                and_(
                    ReleaseApplication.project_manager == current_user.full_name,
                    ReleaseApplication.status == Status.PENDING_CORRECTION
                )
            ).scalar() or 0
        )
        result["queues"]["all_pending_correction"] = count_by_status(
            db, Status.PENDING_CORRECTION
        )
    elif role == Role.DEV_LEAD:
        result["queues"]["my_reviewing"] = (
            db.query(func.count(ReleaseApplication.id)).filter(
                and_(
                    ReleaseApplication.dev_lead_id == current_user.id,
                    ReleaseApplication.status == Status.REVIEWING
                )
            ).scalar() or 0
        )
    elif role == Role.DELIVERY_MGR:
        result["queues"]["my_all"] = (
            db.query(func.count(ReleaseApplication.id)).filter(
                ReleaseApplication.delivery_mgr_id == current_user.id
            ).scalar() or 0
        )
        result["queues"]["my_pending_correction"] = (
            db.query(func.count(ReleaseApplication.id)).filter(
                and_(
                    ReleaseApplication.delivery_mgr_id == current_user.id,
                    ReleaseApplication.status == Status.PENDING_CORRECTION
                )
            ).scalar() or 0
        )
        result["queues"]["my_reviewing"] = (
            db.query(func.count(ReleaseApplication.id)).filter(
                and_(
                    ReleaseApplication.delivery_mgr_id == current_user.id,
                    ReleaseApplication.status == Status.REVIEWING
                )
            ).scalar() or 0
        )
        result["queues"]["my_completed"] = (
            db.query(func.count(ReleaseApplication.id)).filter(
                and_(
                    ReleaseApplication.delivery_mgr_id == current_user.id,
                    ReleaseApplication.status == Status.COMPLETED
                )
            ).scalar() or 0
        )
    return success(data=result)


@router.get("/timeout-statistics")
def get_timeout_statistics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    now = datetime.utcnow()
    total = db.query(ReleaseApplication).filter(
        and_(
            ReleaseApplication.deadline.isnot(None),
            ReleaseApplication.deadline < now,
            ReleaseApplication.status != Status.COMPLETED
        )
    ).all()
    timeout_list = []
    for app in total[:50]:
        timeout_list.append({
            "id": app.id,
            "apply_no": app.apply_no,
            "project_name": app.project_name,
            "status": app.status.value,
            "deadline": (
                app.deadline.strftime("%Y-%m-%d %H:%M:%S")
                if app.deadline else None
            ),
            "overdue_hours": (
                int((now - app.deadline).total_seconds() // 3600)
                if app.deadline else 0
            )
        })
    data = {
        "total_timeout": len(total),
        "reviewing_timeout": count_timeout_by_status(db, Status.REVIEWING),
        "pending_correction_timeout": count_timeout_by_status(
            db, Status.PENDING_CORRECTION
        ),
        "timeout_list": timeout_list
    }
    return success(data=data)
