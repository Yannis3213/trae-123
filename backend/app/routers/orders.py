from fastapi import APIRouter, Depends, HTTPException, Query, Header
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime

from ..database import get_db
from .. import schemas, auth, services, models

router = APIRouter(prefix="/api/orders", tags=["抢修工单"])


@router.post("", response_model=schemas.RepairOrderDetailResponse)
async def create_order(
    data: schemas.RepairOrderCreate,
    db: Session = Depends(get_db),
    current_user=Depends(auth.get_current_user),
):
    return services.create_order(db, data, current_user)


@router.get("", response_model=schemas.RepairOrderListWithCount)
async def list_orders(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    keyword: Optional[str] = None,
    status: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    warning_level: Optional[str] = Query(None),
    assigned_to_id: Optional[int] = None,
    created_by_id: Optional[int] = None,
    role_queue: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    deadline_from: Optional[datetime] = None,
    deadline_to: Optional[datetime] = None,
    db: Session = Depends(get_db),
    current_user=Depends(auth.get_current_user),
):
    status_list = None
    if status:
        status_list = [
            models.OrderStatusEnum(s) for s in status.split(",") if s
        ]
    priority_list = None
    if priority:
        priority_list = [
            models.PriorityEnum(s) for s in priority.split(",") if s
        ]
    warning_list = None
    if warning_level:
        warning_list = [
            models.WarningLevelEnum(s) for s in warning_level.split(",") if s
        ]

    query = schemas.RepairOrderQuery(
        page=page,
        page_size=page_size,
        keyword=keyword,
        status=status_list,
        priority=priority_list,
        warning_level=warning_list,
        assigned_to_id=assigned_to_id,
        created_by_id=created_by_id,
        role_queue=role_queue,
        date_from=date_from,
        date_to=date_to,
        deadline_from=deadline_from,
        deadline_to=deadline_to,
    )
    return services.query_orders(db, query, current_user)


@router.get("/stats", response_model=schemas.DashboardStats)
async def get_stats(
    db: Session = Depends(get_db),
    current_user=Depends(auth.get_current_user),
):
    return services.get_dashboard_stats(db, current_user)


@router.get("/{order_id}", response_model=schemas.RepairOrderDetailResponse)
async def get_order(
    order_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(auth.get_current_user),
):
    detail = services.get_order_detail(db, order_id, current_user)
    if not detail:
        raise HTTPException(status_code=404, detail="工单不存在")
    return detail


@router.put("/{order_id}", response_model=schemas.RepairOrderDetailResponse)
async def update_order(
    order_id: int,
    data: schemas.RepairOrderUpdate,
    x_expected_version: Optional[int] = Header(None),
    db: Session = Depends(get_db),
    current_user=Depends(auth.get_current_user),
):
    result, err = services.update_order(
        db, order_id, data, current_user, expected_version=x_expected_version
    )
    if err and err.startswith("CONFLICT"):
        raise HTTPException(status_code=409, detail=err)
    if err:
        raise HTTPException(status_code=400, detail=err)
    if not result:
        raise HTTPException(status_code=404, detail="工单不存在")
    return result


@router.post("/batch", response_model=schemas.BatchResult)
async def batch_action(
    action_data: schemas.BatchAction,
    db: Session = Depends(get_db),
    current_user=Depends(auth.get_current_user),
):
    return services.batch_process(db, action_data, current_user)
