from datetime import datetime
from sqlalchemy.orm import Session, joinedload
from litestar.exceptions import NotAuthorizedException, PermissionDeniedException, HTTPException

from app.models import DispatchOrder, AuditLog, User
from app.schemas import DispatchOrderCreate, DispatchOrderUpdate, StatusUpdateRequest
from app.config import (
    STATUS_PENDING_SIGN,
    STATUS_ABNORMAL_RETURN,
    STATUS_SIGN_COMPLETED,
    MAIN_STATUS_ENTERPRISE_INTERNSHIP,
    MAIN_STATUS_POSITION_MATCH,
    MAIN_STATUS_RETURN_VISIT,
    MAIN_STATUS_COMPLETED,
    ACTION_CORRECT,
    ACTION_PROCESS,
    ACTION_ARCHIVE,
    ROLE_REGISTRAR,
    ROLE_AUDIT_SUPERVISOR,
    ROLE_SCHOOL_REVIEWER,
    QUEUE_ADMISSION_CONSULTANT,
    QUEUE_ACADEMIC_DIRECTOR,
    QUEUE_SCHOOL_ADMIN,
)


def validate_dispatch_fields(dispatch: DispatchOrder) -> list:
    errors = []
    if not dispatch.student_name:
        errors.append("学生姓名不能为空")
    if not dispatch.student_id:
        errors.append("学号不能为空")
    if not dispatch.enterprise_name:
        errors.append("企业名称不能为空")
    if not dispatch.position_name:
        errors.append("岗位名称不能为空")
    return errors


def validate_return_visit(dispatch: DispatchOrder) -> list:
    errors = []
    if dispatch.main_status == MAIN_STATUS_RETURN_VISIT or dispatch.main_status == MAIN_STATUS_COMPLETED:
        if not dispatch.return_visit_evidence:
            errors.append("缺回访评价证据：招生顾问提交的实习派遣单缺少回访评价材料")
        if not dispatch.return_visit_evaluation:
            errors.append("缺回访评价内容：需要填写企业对实习生的评价")
    return errors


def check_step_permission(user: User, dispatch: DispatchOrder) -> None:
    queue_step_map = {
        ROLE_REGISTRAR: ACTION_CORRECT,
        ROLE_AUDIT_SUPERVISOR: ACTION_PROCESS,
        ROLE_SCHOOL_REVIEWER: ACTION_ARCHIVE,
    }
    expected_step = queue_step_map.get(user.role)
    if expected_step and dispatch.current_step != expected_step:
        raise PermissionDeniedException(
            f"权限不足：该派遣单当前环节为[{dispatch.current_step}]，"
            f"您的角色[{user.role}]仅可处理[{expected_step}]环节的派遣单"
        )


def check_role_permission(user: User, action: str, dispatch: DispatchOrder = None) -> None:
    role_action_map = {
        ROLE_REGISTRAR: ["sign_receive", "abnormal_return", "correct", "update"],
        ROLE_AUDIT_SUPERVISOR: ["sign_receive", "abnormal_return", "sign_complete", "process", "update"],
        ROLE_SCHOOL_REVIEWER: ["sign_receive", "abnormal_return", "sign_complete", "archive", "update"],
    }
    allowed_actions = role_action_map.get(user.role, [])
    if action not in allowed_actions:
        raise PermissionDeniedException(f"角色[{user.role}]无权限执行操作[{action}]")

    if dispatch:
        check_step_permission(user, dispatch)


def check_queue_role_permission(user: User, queue_role: str) -> None:
    if user.queue_role != queue_role:
        raise PermissionDeniedException(
            f"您所属队列为[{user.queue_role}]，无权访问[{queue_role}]队列"
        )


def _set_handler_name(dispatch: DispatchOrder) -> DispatchOrder:
    if dispatch.handler_user:
        dispatch.handler_name = dispatch.handler_user.full_name
    elif dispatch.handler_id:
        dispatch.handler_name = f"用户#{dispatch.handler_id}"
    return dispatch


def get_dispatch_list(
    db: Session,
    status: str = None,
    main_status: str = None,
    current_step: str = None,
    keyword: str = None,
    batch_id: int = None,
    page: int = 1,
    page_size: int = 20,
    user: User = None,
) -> tuple:
    query = db.query(DispatchOrder).options(joinedload(DispatchOrder.handler_user))

    if user:
        queue_step_map = {
            ROLE_REGISTRAR: ACTION_CORRECT,
            ROLE_AUDIT_SUPERVISOR: ACTION_PROCESS,
            ROLE_SCHOOL_REVIEWER: ACTION_ARCHIVE,
        }
        step = queue_step_map.get(user.role)
        if step:
            query = query.filter(DispatchOrder.current_step == step)

    if status:
        query = query.filter(DispatchOrder.status == status)
    if main_status:
        query = query.filter(DispatchOrder.main_status == main_status)
    if current_step:
        query = query.filter(DispatchOrder.current_step == current_step)
    if batch_id:
        query = query.filter(DispatchOrder.batch_id == batch_id)
    if keyword:
        like = f"%{keyword}%"
        query = query.filter(
            (DispatchOrder.order_no.like(like))
            | (DispatchOrder.student_name.like(like))
            | (DispatchOrder.enterprise_name.like(like))
            | (DispatchOrder.student_id.like(like))
        )

    total = query.count()
    items = (
        query.order_by(DispatchOrder.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    items = [_set_handler_name(item) for item in items]
    return items, total


def get_dispatch_by_id(db: Session, dispatch_id: int) -> DispatchOrder:
    dispatch = (
        db.query(DispatchOrder)
        .options(joinedload(DispatchOrder.handler_user))
        .filter(DispatchOrder.id == dispatch_id)
        .first()
    )
    if dispatch:
        _set_handler_name(dispatch)
    return dispatch


def get_dispatch_by_order_no(db: Session, order_no: str) -> DispatchOrder:
    return db.query(DispatchOrder).filter(DispatchOrder.order_no == order_no).first()


def create_dispatch(db: Session, data: DispatchOrderCreate, user: User = None) -> DispatchOrder:
    dispatch = DispatchOrder(**data.model_dump())
    dispatch.status = STATUS_PENDING_SIGN
    dispatch.main_status = MAIN_STATUS_ENTERPRISE_INTERNSHIP
    dispatch.current_step = ACTION_CORRECT
    dispatch.version = 1
    if user:
        dispatch.handler_id = user.id
    db.add(dispatch)
    db.commit()
    db.refresh(dispatch)

    add_audit_log(
        db=db,
        dispatch_id=dispatch.id,
        user_id=user.id if user else None,
        action="create",
        action_label="创建实习派遣单",
        previous_status=None,
        new_status=dispatch.status,
        previous_main_status=None,
        new_main_status=dispatch.main_status,
        remark="新建实习派遣单",
        version=1,
    )
    return dispatch


def update_dispatch(db: Session, dispatch_id: int, data: DispatchOrderUpdate, user: User = None) -> DispatchOrder:
    dispatch = get_dispatch_by_id(db, dispatch_id)
    if not dispatch:
        return None

    if user:
        check_role_permission(user, "update", dispatch)

    old_version = dispatch.version
    dispatch.version += 1

    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(dispatch, field, value)

    dispatch.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(dispatch)

    add_audit_log(
        db=db,
        dispatch_id=dispatch.id,
        user_id=user.id if user else None,
        action="update",
        action_label="编辑实习派遣单",
        previous_status=dispatch.status,
        new_status=dispatch.status,
        previous_main_status=dispatch.main_status,
        new_main_status=dispatch.main_status,
        remark=f"更新派遣单信息，版本从 {old_version} 升级到 {dispatch.version}，操作人角色：{user.role if user else '未知'}",
        version=dispatch.version,
    )
    return dispatch


def advance_main_status(dispatch: DispatchOrder) -> str:
    flow = [
        MAIN_STATUS_ENTERPRISE_INTERNSHIP,
        MAIN_STATUS_POSITION_MATCH,
        MAIN_STATUS_RETURN_VISIT,
        MAIN_STATUS_COMPLETED,
    ]
    if dispatch.main_status not in flow:
        return MAIN_STATUS_ENTERPRISE_INTERNSHIP
    idx = flow.index(dispatch.main_status)
    if idx < len(flow) - 1:
        return flow[idx + 1]
    return dispatch.main_status


def process_status_action(
    db: Session,
    dispatch_id: int,
    action_data: StatusUpdateRequest,
    user: User,
    user_role: str,
    expected_version: int = None,
) -> DispatchOrder:
    dispatch = get_dispatch_by_id(db, dispatch_id)
    if not dispatch:
        return None

    if expected_version is not None and dispatch.version != expected_version:
        raise HTTPException(
            status_code=409,
            detail=f"并发冲突：派遣单已被其他用户更新，当前版本 v{dispatch.version}，您操作的是 v{expected_version}，请刷新后重试"
        )

    check_role_permission(user, action_data.action, dispatch)

    prev_status = dispatch.status
    prev_main = dispatch.main_status
    prev_step = dispatch.current_step
    old_version = dispatch.version
    dispatch.version += 1

    action = action_data.action
    action_label_map = {
        "sign_receive": "签收",
        "abnormal_return": "异常回传",
        "sign_complete": "签收完成",
        "submit": "提交",
        "reject": "退回",
        "archive": "归档",
        "correct": "补正",
        "process": "办理",
    }
    action_label = action_label_map.get(action, action)

    if action == "correct":
        dispatch.status = STATUS_PENDING_SIGN
        dispatch.main_status = MAIN_STATUS_ENTERPRISE_INTERNSHIP
        dispatch.current_step = ACTION_CORRECT
        dispatch.abnormal_reason = action_data.abnormal_reason or dispatch.abnormal_reason

    elif action == "process":
        dispatch.status = STATUS_PENDING_SIGN
        if dispatch.main_status == MAIN_STATUS_ENTERPRISE_INTERNSHIP:
            dispatch.main_status = MAIN_STATUS_POSITION_MATCH
        elif dispatch.main_status == MAIN_STATUS_RETURN_VISIT:
            pass
        dispatch.current_step = ACTION_PROCESS
        if action_data.return_visit_evidence:
            dispatch.return_visit_evidence = action_data.return_visit_evidence
        if action_data.return_visit_evaluation:
            dispatch.return_visit_evaluation = action_data.return_visit_evaluation

    elif action == "archive":
        dispatch.status = STATUS_SIGN_COMPLETED
        dispatch.main_status = MAIN_STATUS_COMPLETED
        dispatch.current_step = ACTION_ARCHIVE

    elif action == "abnormal_return":
        dispatch.status = STATUS_ABNORMAL_RETURN
        if action_data.abnormal_reason:
            dispatch.abnormal_reason = action_data.abnormal_reason
        else:
            errors = validate_return_visit(dispatch)
            if errors:
                dispatch.abnormal_reason = "；".join(errors)

    elif action == "sign_complete":
        dispatch.status = STATUS_SIGN_COMPLETED
        if dispatch.main_status == MAIN_STATUS_RETURN_VISIT:
            dispatch.main_status = MAIN_STATUS_COMPLETED

    elif action == "sign_receive":
        dispatch.status = STATUS_PENDING_SIGN
        dispatch.handler_id = user.id

    if action_data.return_visit_evidence:
        dispatch.return_visit_evidence = action_data.return_visit_evidence
    if action_data.return_visit_evaluation:
        dispatch.return_visit_evaluation = action_data.return_visit_evaluation
    if action_data.abnormal_reason:
        dispatch.abnormal_reason = action_data.abnormal_reason

    dispatch.handler_id = user.id
    dispatch.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(dispatch)

    role_label_map = {
        ROLE_REGISTRAR: "实习派遣登记员",
        ROLE_AUDIT_SUPERVISOR: "实习派遣审核主管",
        ROLE_SCHOOL_REVIEWER: "职业技能学校复核负责人",
    }
    role_label = role_label_map.get(user.role, user.role)

    add_audit_log(
        db=db,
        dispatch_id=dispatch.id,
        user_id=user.id,
        action=action,
        action_label=action_label,
        previous_status=prev_status,
        new_status=dispatch.status,
        previous_main_status=prev_main,
        new_main_status=dispatch.main_status,
        remark=(
            f"{role_label} [{user.full_name}] 执行操作：{action_label}，"
            f"版本 {old_version} → {dispatch.version}，"
            f"环节 {prev_step} → {dispatch.current_step}"
            + (f"，备注：{action_data.remark}" if action_data.remark else "")
        ),
        version=dispatch.version,
    )
    return dispatch


def add_audit_log(
    db: Session,
    dispatch_id: int,
    user_id: int,
    action: str,
    action_label: str,
    previous_status: str,
    new_status: str,
    previous_main_status: str,
    new_main_status: str,
    remark: str,
    version: int,
):
    log = AuditLog(
        dispatch_id=dispatch_id,
        user_id=user_id,
        action=action,
        action_label=action_label,
        previous_status=previous_status,
        new_status=new_status,
        previous_main_status=previous_main_status,
        new_main_status=new_main_status,
        remark=remark,
        version=version,
    )
    db.add(log)
    db.commit()
    return log


def get_audit_logs(db: Session, dispatch_id: int = None, user_id: int = None, limit: int = 100):
    query = db.query(AuditLog)
    if dispatch_id:
        query = query.filter(AuditLog.dispatch_id == dispatch_id)
    if user_id:
        query = query.filter(AuditLog.user_id == user_id)
    return query.order_by(AuditLog.id.desc()).limit(limit).all()


def get_queue_list(
    db: Session,
    queue_role: str,
    status: str = None,
    keyword: str = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple:
    from app.config import (
        ROLE_REGISTRAR,
        ROLE_AUDIT_SUPERVISOR,
        ROLE_SCHOOL_REVIEWER,
        QUEUE_ADMISSION_CONSULTANT,
        QUEUE_ACADEMIC_DIRECTOR,
        QUEUE_SCHOOL_ADMIN,
    )

    queue_step_map = {
        QUEUE_ADMISSION_CONSULTANT: ACTION_CORRECT,
        QUEUE_ACADEMIC_DIRECTOR: ACTION_PROCESS,
        QUEUE_SCHOOL_ADMIN: ACTION_ARCHIVE,
    }
    step = queue_step_map.get(queue_role)
    query = db.query(DispatchOrder).options(joinedload(DispatchOrder.handler_user))

    if step:
        query = query.filter(DispatchOrder.current_step == step)

    if queue_role == QUEUE_ADMISSION_CONSULTANT:
        pass
    elif queue_role == QUEUE_ACADEMIC_DIRECTOR:
        pass
    elif queue_role == QUEUE_SCHOOL_ADMIN:
        pass

    if status:
        query = query.filter(DispatchOrder.status == status)

    if keyword:
        like = f"%{keyword}%"
        query = query.filter(
            (DispatchOrder.order_no.like(like))
            | (DispatchOrder.student_name.like(like))
            | (DispatchOrder.enterprise_name.like(like))
        )

    total = query.count()
    items = (
        query.order_by(DispatchOrder.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    items = [_set_handler_name(item) for item in items]
    return items, total


def get_queue_stats(db: Session, queue_role: str) -> dict:
    from app.config import (
        QUEUE_ADMISSION_CONSULTANT,
        QUEUE_ACADEMIC_DIRECTOR,
        QUEUE_SCHOOL_ADMIN,
        ACTION_CORRECT,
        ACTION_PROCESS,
        ACTION_ARCHIVE,
    )
    queue_step_map = {
        QUEUE_ADMISSION_CONSULTANT: ACTION_CORRECT,
        QUEUE_ACADEMIC_DIRECTOR: ACTION_PROCESS,
        QUEUE_SCHOOL_ADMIN: ACTION_ARCHIVE,
    }
    step = queue_step_map.get(queue_role)
    query = db.query(DispatchOrder)
    if step:
        query = query.filter(DispatchOrder.current_step == step)

    total = query.count()
    pending = query.filter(DispatchOrder.status == STATUS_PENDING_SIGN).count()
    abnormal = query.filter(DispatchOrder.status == STATUS_ABNORMAL_RETURN).count()
    completed = query.filter(DispatchOrder.status == STATUS_SIGN_COMPLETED).count()

    return {
        "total": total,
        "pending_sign": pending,
        "abnormal_return": abnormal,
        "sign_completed": completed,
    }
