from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from typing import Optional, List

from database import get_db, engine, Base
from models import (
    User, WorkOrder, OperationLog, Appeal,
    RoleEnum, WorkOrderStatus, PriorityEnum,
    AbnormalType, AppealStatus
)
from schemas import (
    UserLogin, Token, UserResponse,
    WorkOrderCreate, WorkOrderUpdate, WorkOrderResponse, WorkOrderListResponse,
    OperationLogResponse,
    AppealCreate, AppealUpdate, AppealResponse,
    StatisticsResponse
)
from auth import (
    verify_password, create_access_token,
    get_current_user, require_role, hash_password
)

Base.metadata.create_all(bind=engine)

app = FastAPI(title="汽车4S店-历史记录追溯维修工单系统API")

origins = [
    "http://localhost:3002",
    "http://127.0.0.1:3002",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def generate_order_no(db: Session) -> str:
    prefix = "WO" + datetime.now().strftime("%Y%m")
    last_order = db.query(WorkOrder).filter(
        WorkOrder.order_no.like(f"{prefix}%")
    ).order_by(WorkOrder.order_no.desc()).first()
    if last_order:
        num = int(last_order.order_no[-3:]) + 1
    else:
        num = 1
    return f"{prefix}{num:03d}"


def log_operation(
    db: Session,
    work_order_id: int,
    user_id: int,
    action: str,
    old_status: Optional[str] = None,
    new_status: Optional[str] = None,
    details: str = ""
):
    log = OperationLog(
        work_order_id=work_order_id,
        user_id=user_id,
        action=action,
        old_status=old_status,
        new_status=new_status,
        details=details
    )
    db.add(log)


@app.post("/token", response_model=Token)
def login(login_data: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == login_data.username).first()
    if not user or not verify_password(login_data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="用户名或密码错误")

    access_token = create_access_token(data={"sub": user.username, "role": user.role.value})
    return Token(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse.model_validate(user)
    )


@app.get("/users/me", response_model=UserResponse)
def read_current_user(current_user: User = Depends(get_current_user)):
    return current_user


@app.get("/users", response_model=List[UserResponse])
def get_users(
    role: Optional[RoleEnum] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(User)
    if role:
        query = query.filter(User.role == role)
    return query.all()


@app.post("/work-orders", response_model=WorkOrderResponse)
def create_work_order(
    order: WorkOrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([RoleEnum.SERVICE_ADVISOR]))
):
    order_no = generate_order_no(db)
    db_order = WorkOrder(
        **order.model_dump(),
        order_no=order_no,
        status=WorkOrderStatus.DRAFT,
        created_by_id=current_user.id
    )
    db.add(db_order)
    db.flush()
    log_operation(
        db, db_order.id, current_user.id,
        "创建工单", None, WorkOrderStatus.DRAFT.value,
        f"服务顾问{current_user.full_name}创建维修工单"
    )
    db.commit()
    db.refresh(db_order)
    return db_order


@app.get("/work-orders", response_model=WorkOrderListResponse)
def list_work_orders(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[WorkOrderStatus] = None,
    priority: Optional[PriorityEnum] = None,
    assigned_to_id: Optional[int] = None,
    created_by_id: Optional[int] = None,
    abnormal_type: Optional[AbnormalType] = None,
    deadline_from: Optional[datetime] = None,
    deadline_to: Optional[datetime] = None,
    keyword: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(WorkOrder)

    if current_user.role == RoleEnum.SERVICE_ADVISOR:
        query = query.filter(WorkOrder.created_by_id == current_user.id)
    elif current_user.role == RoleEnum.TECHNICIAN:
        query = query.filter(WorkOrder.assigned_to_id == current_user.id)

    if status:
        query = query.filter(WorkOrder.status == status)
    if priority:
        query = query.filter(WorkOrder.priority == priority)
    if assigned_to_id:
        query = query.filter(WorkOrder.assigned_to_id == assigned_to_id)
    if created_by_id:
        query = query.filter(WorkOrder.created_by_id == created_by_id)
    if abnormal_type:
        query = query.filter(WorkOrder.abnormal_type == abnormal_type)
    if deadline_from:
        query = query.filter(WorkOrder.deadline >= deadline_from)
    if deadline_to:
        query = query.filter(WorkOrder.deadline <= deadline_to)
    if keyword:
        query = query.filter(
            (WorkOrder.plate_number.contains(keyword)) |
            (WorkOrder.customer_name.contains(keyword)) |
            (WorkOrder.order_no.contains(keyword))
        )

    total = query.count()
    items = query.order_by(WorkOrder.created_at.desc()) \
        .offset((page - 1) * page_size) \
        .limit(page_size) \
        .all()

    return WorkOrderListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size
    )


@app.get("/work-orders/{order_id}", response_model=WorkOrderResponse)
def get_work_order(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    order = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="维修工单不存在")

    if current_user.role == RoleEnum.SERVICE_ADVISOR and order.created_by_id != current_user.id:
        raise HTTPException(status_code=403, detail="无权查看此工单")
    if current_user.role == RoleEnum.TECHNICIAN and order.assigned_to_id != current_user.id:
        raise HTTPException(status_code=403, detail="无权查看此工单")

    return order


@app.put("/work-orders/{order_id}", response_model=WorkOrderResponse)
def update_work_order(
    order_id: int,
    update: WorkOrderUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    order = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="维修工单不存在")

    old_status = order.status.value

    if current_user.role == RoleEnum.SERVICE_ADVISOR:
        if order.created_by_id != current_user.id:
            raise HTTPException(status_code=403, detail="无权修改此工单")
        if order.status not in [WorkOrderStatus.DRAFT]:
            raise HTTPException(status_code=400, detail="只能修改草稿状态的工单")
    elif current_user.role == RoleEnum.TECHNICIAN:
        if order.assigned_to_id != current_user.id:
            raise HTTPException(status_code=403, detail="无权修改此工单")
        if order.status not in [WorkOrderStatus.DRAFT]:
            raise HTTPException(status_code=400, detail="只能处理草稿状态的工单")

    update_data = update.model_dump(exclude_unset=True)

    for key, value in update_data.items():
        setattr(order, key, value)

    action = "更新工单"
    new_status = order.status.value
    details = f"{current_user.full_name}更新了工单信息"

    if update.status and update.status == WorkOrderStatus.PENDING_REVIEW and current_user.role == RoleEnum.TECHNICIAN:
        if not order.repair_content or not order.evidence:
            raise HTTPException(
                status_code=400,
                detail="提交复核前请填写维修内容并上传证据"
            )
        order.repair_end_time = datetime.utcnow()
        action = "提交复核"
        details = f"维修技师{current_user.full_name}完成维修，提交复核"
        order.status = WorkOrderStatus.PENDING_REVIEW
        new_status = WorkOrderStatus.PENDING_REVIEW.value

    if update.abnormal_type and update.abnormal_type != AbnormalType.NORMAL:
        details += f"，标记异常：{update.abnormal_type.value}"

    log_operation(db, order.id, current_user.id, action, old_status, new_status, details)
    db.commit()
    db.refresh(order)
    return order


@app.post("/work-orders/{order_id}/submit-review", response_model=WorkOrderResponse)
def submit_for_review(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([RoleEnum.TECHNICIAN]))
):
    order = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="维修工单不存在")
    if order.assigned_to_id != current_user.id:
        raise HTTPException(status_code=403, detail="无权处理此工单")
    if order.status != WorkOrderStatus.DRAFT:
        raise HTTPException(status_code=400, detail="只能提交草稿状态的工单")
    if not order.repair_content or not order.evidence:
        raise HTTPException(
            status_code=400,
            detail="提交复核前请填写维修内容并上传证据"
        )

    old_status = order.status.value
    order.status = WorkOrderStatus.PENDING_REVIEW
    order.repair_end_time = datetime.utcnow()

    log_operation(
        db, order.id, current_user.id,
        "提交复核", old_status, WorkOrderStatus.PENDING_REVIEW.value,
        f"维修技师{current_user.full_name}完成维修，提交售后经理复核"
    )

    db.commit()
    db.refresh(order)
    return order


@app.post("/work-orders/{order_id}/review", response_model=WorkOrderResponse)
def review_work_order(
    order_id: int,
    review_data: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([RoleEnum.SERVICE_MANAGER]))
):
    order = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="维修工单不存在")
    if order.status != WorkOrderStatus.PENDING_REVIEW:
        raise HTTPException(status_code=400, detail="只能复核待复核状态的工单")

    old_status = order.status.value
    approved = review_data.get("approved", False)
    review_comment = review_data.get("review_comment", "")

    if approved:
        order.status = WorkOrderStatus.ARCHIVED
        order.delivery_time = datetime.utcnow()
        order.review_comment = review_comment
        action = "复核通过"
        details = f"售后经理{current_user.full_name}复核通过，工单已归档"
    else:
        order.status = WorkOrderStatus.DRAFT
        order.abnormal_type = AbnormalType.RETURN_FOR_CORRECTION
        order.abnormal_reason = review_comment
        order.review_comment = review_comment
        action = "退回补正"
        details = f"售后经理{current_user.full_name}审核不通过，退回补正：{review_comment}"

    log_operation(db, order.id, current_user.id, action, old_status, order.status.value, details)
    db.commit()
    db.refresh(order)
    return order


@app.get("/work-orders/{order_id}/logs", response_model=List[OperationLogResponse])
def get_work_order_logs(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    order = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="维修工单不存在")

    if current_user.role == RoleEnum.SERVICE_ADVISOR and order.created_by_id != current_user.id:
        raise HTTPException(status_code=403, detail="无权查看此工单")
    if current_user.role == RoleEnum.TECHNICIAN and order.assigned_to_id != current_user.id:
        raise HTTPException(status_code=403, detail="无权查看此工单")

    logs = db.query(OperationLog).filter(
        OperationLog.work_order_id == order_id
    ).order_by(OperationLog.created_at.desc()).all()
    return logs


@app.get("/statistics", response_model=StatisticsResponse)
def get_statistics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(WorkOrder)
    if current_user.role == RoleEnum.SERVICE_ADVISOR:
        query = query.filter(WorkOrder.created_by_id == current_user.id)
    elif current_user.role == RoleEnum.TECHNICIAN:
        query = query.filter(WorkOrder.assigned_to_id == current_user.id)

    total = query.count()
    draft_count = query.filter(WorkOrder.status == WorkOrderStatus.DRAFT).count()
    pending_review_count = query.filter(WorkOrder.status == WorkOrderStatus.PENDING_REVIEW).count()
    archived_count = query.filter(WorkOrder.status == WorkOrderStatus.ARCHIVED).count()

    abnormal_query = query.filter(WorkOrder.abnormal_type != AbnormalType.NORMAL)
    abnormal_count = abnormal_query.count()
    material_shortage_count = query.filter(
        WorkOrder.abnormal_type == AbnormalType.MATERIAL_SHORTAGE
    ).count()
    overtime_count = query.filter(
        WorkOrder.abnormal_type == AbnormalType.OVERTIME
    ).count()
    return_correction_count = query.filter(
        WorkOrder.abnormal_type == AbnormalType.RETURN_FOR_CORRECTION
    ).count()
    status_conflict_count = query.filter(
        WorkOrder.abnormal_type == AbnormalType.STATUS_CONFLICT
    ).count()

    appeal_query = db.query(Appeal).join(WorkOrder)
    if current_user.role == RoleEnum.SERVICE_ADVISOR:
        appeal_query = appeal_query.filter(WorkOrder.created_by_id == current_user.id)
    elif current_user.role == RoleEnum.TECHNICIAN:
        appeal_query = appeal_query.filter(Appeal.user_id == current_user.id)

    pending_appeals_count = appeal_query.filter(
        Appeal.status.in_([AppealStatus.SUBMITTED, AppealStatus.ACCEPTED, AppealStatus.REJECTED])
    ).count()

    return StatisticsResponse(
        total_orders=total,
        draft_count=draft_count,
        pending_review_count=pending_review_count,
        archived_count=archived_count,
        normal_count=total - abnormal_count,
        abnormal_count=abnormal_count,
        material_shortage_count=material_shortage_count,
        overtime_count=overtime_count,
        return_correction_count=return_correction_count,
        status_conflict_count=status_conflict_count,
        pending_appeals_count=pending_appeals_count
    )


@app.post("/appeals", response_model=AppealResponse)
def create_appeal(
    appeal: AppealCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([RoleEnum.TECHNICIAN, RoleEnum.SERVICE_ADVISOR]))
):
    order = db.query(WorkOrder).filter(WorkOrder.id == appeal.work_order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="维修工单不存在")

    if current_user.role == RoleEnum.TECHNICIAN and order.assigned_to_id != current_user.id:
        raise HTTPException(status_code=403, detail="无权申诉此工单")
    if current_user.role == RoleEnum.SERVICE_ADVISOR and order.created_by_id != current_user.id:
        raise HTTPException(status_code=403, detail="无权申诉此工单")

    db_appeal = Appeal(
        **appeal.model_dump(),
        user_id=current_user.id,
        status=AppealStatus.SUBMITTED
    )
    db.add(db_appeal)
    order.abnormal_type = appeal.appeal_type
    log_operation(
        db, appeal.work_order_id, current_user.id,
        "提交申诉", None, None,
        f"{current_user.full_name}提交异常申诉：{appeal.appeal_type.value} - {appeal.reason}"
    )
    db.commit()
    db.refresh(db_appeal)
    return db_appeal


@app.get("/appeals", response_model=List[AppealResponse])
def list_appeals(
    status: Optional[AppealStatus] = None,
    work_order_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Appeal).join(WorkOrder)

    if current_user.role == RoleEnum.SERVICE_ADVISOR:
        query = query.filter(WorkOrder.created_by_id == current_user.id)
    elif current_user.role == RoleEnum.TECHNICIAN:
        query = query.filter(Appeal.user_id == current_user.id)

    if status:
        query = query.filter(Appeal.status == status)
    if work_order_id:
        query = query.filter(Appeal.work_order_id == work_order_id)

    return query.order_by(Appeal.created_at.desc()).all()


@app.get("/appeals/{appeal_id}", response_model=AppealResponse)
def get_appeal(
    appeal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    appeal = db.query(Appeal).filter(Appeal.id == appeal_id).first()
    if not appeal:
        raise HTTPException(status_code=404, detail="申诉不存在")
    return appeal


@app.put("/appeals/{appeal_id}", response_model=AppealResponse)
def update_appeal(
    appeal_id: int,
    update: AppealUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    appeal = db.query(Appeal).filter(Appeal.id == appeal_id).first()
    if not appeal:
        raise HTTPException(status_code=404, detail="申诉不存在")

    old_status = appeal.status.value
    update_data = update.model_dump(exclude_unset=True)

    order = db.query(WorkOrder).filter(WorkOrder.id == appeal.work_order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="关联工单不存在")

    order_old_status = order.status.value
    order_new_status = order.status.value

    if current_user.role == RoleEnum.SERVICE_MANAGER:
        if update.status == AppealStatus.ACCEPTED:
            appeal.status = AppealStatus.ACCEPTED
            appeal.handler_comment = update.handler_comment or "已受理，正在核实"
            order.abnormal_type = appeal.appeal_type
            order.abnormal_reason = appeal.reason
            log_operation(
                db, appeal.work_order_id, current_user.id,
                "受理申诉", old_status, AppealStatus.ACCEPTED.value,
                f"售后经理{current_user.full_name}受理申诉，工单标记异常：{appeal.appeal_type.value}，原因：{appeal.reason[:60]}"
            )

        elif update.status == AppealStatus.REJECTED:
            if not update.handler_comment:
                raise HTTPException(status_code=400, detail="驳回时必须填写补正意见")
            appeal.status = AppealStatus.REJECTED
            appeal.handler_comment = update.handler_comment
            order.abnormal_type = AbnormalType.RETURN_FOR_CORRECTION
            order.abnormal_reason = update.handler_comment
            if order.status == WorkOrderStatus.PENDING_REVIEW:
                order.status = WorkOrderStatus.DRAFT
                order_old_status = WorkOrderStatus.PENDING_REVIEW.value
                order_new_status = WorkOrderStatus.DRAFT.value
            log_operation(
                db, appeal.work_order_id, current_user.id,
                "驳回申诉", order_old_status, order_new_status,
                f"售后经理{current_user.full_name}驳回申诉，退回补正：{update.handler_comment}"
            )

        elif update.status == AppealStatus.RESOLVED:
            appeal.status = AppealStatus.RESOLVED
            appeal.handler_comment = update.handler_comment or "申诉已解决"
            order_new_status = order_old_status

            if appeal.appeal_type == AbnormalType.STATUS_CONFLICT:
                if order.status == WorkOrderStatus.DRAFT:
                    order.status = WorkOrderStatus.PENDING_REVIEW
                    order_new_status = WorkOrderStatus.PENDING_REVIEW.value
                order.abnormal_type = AbnormalType.NORMAL
                order.abnormal_reason = None
                detail_msg = f"申诉已解决，状态冲突已消除，工单恢复正常流转"
            elif appeal.appeal_type == AbnormalType.MATERIAL_SHORTAGE:
                if order.status == WorkOrderStatus.DRAFT:
                    order.status = WorkOrderStatus.PENDING_REVIEW
                    order_new_status = WorkOrderStatus.PENDING_REVIEW.value
                order.abnormal_type = AbnormalType.NORMAL
                order.abnormal_reason = None
                detail_msg = f"申诉已解决，缺料问题已处理，物料到位，可继续流转"
            elif appeal.appeal_type == AbnormalType.OVERTIME:
                order.abnormal_type = AbnormalType.NORMAL
                order.abnormal_reason = None
                detail_msg = f"申诉已解决，超时原因已核实，异常标记已清除"
            elif appeal.appeal_type == AbnormalType.RETURN_FOR_CORRECTION:
                if order.status == WorkOrderStatus.DRAFT:
                    order.status = WorkOrderStatus.PENDING_REVIEW
                    order_new_status = WorkOrderStatus.PENDING_REVIEW.value
                order.abnormal_type = AbnormalType.NORMAL
                order.abnormal_reason = None
                detail_msg = f"申诉已解决，补正内容已核实，工单恢复待复核"
            else:
                order.abnormal_type = AbnormalType.NORMAL
                order.abnormal_reason = None
                detail_msg = f"申诉已解决：{appeal.appeal_type.value}"

            log_operation(
                db, appeal.work_order_id, current_user.id,
                "申诉办结", order_old_status, order_new_status,
                detail_msg
            )

    else:
        if appeal.status not in [AppealStatus.REJECTED, AppealStatus.SUBMITTED]:
            raise HTTPException(status_code=400, detail="当前状态无法修改申诉")
        if appeal.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="无权修改此申诉")

        if update.correction_content and appeal.status == AppealStatus.REJECTED:
            appeal.correction_content = update.correction_content
            appeal.status = AppealStatus.RESUBMITTED
            if update.reason:
                appeal.reason = update.reason
            if update.appeal_type:
                appeal.appeal_type = update.appeal_type
                order.abnormal_type = update.appeal_type
            order_old_status = order.status.value
            order_new_status = order.status.value
            if order.status == WorkOrderStatus.DRAFT:
                order.status = WorkOrderStatus.PENDING_REVIEW
                order_new_status = WorkOrderStatus.PENDING_REVIEW.value
                order.abnormal_type = AbnormalType.NORMAL if not update.appeal_type else update.appeal_type
                order.abnormal_reason = None if not update.appeal_type else None
            log_operation(
                db, appeal.work_order_id, current_user.id,
                "再次提交", order_old_status, order_new_status,
                f"{current_user.full_name}补正后再次提交申诉，补正内容：{update.correction_content}"
            )
        else:
            for key, value in update_data.items():
                setattr(appeal, key, value)

    db.commit()
    db.refresh(appeal)
    db.refresh(order)
    return appeal


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8002)
