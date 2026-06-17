from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any

from litestar import Litestar, get, post, put, Controller
from litestar.config.cors import CORSConfig
from litestar.params import Parameter
from litestar.response import Response
from litestar.status_codes import HTTP_400_BAD_REQUEST, HTTP_401_UNAUTHORIZED, HTTP_403_FORBIDDEN, HTTP_404_NOT_FOUND
from sqlalchemy.orm import Session
from sqlalchemy import or_

from .db import (
    get_session, User, WorkOrder, RepairReport, MasterAcceptance,
    AcceptanceRevisit, AuditTrail, WorkOrderDiff, ImportBatch, init_db
)
from .schemas import (
    LoginRequest, UserResponse, WorkOrderListItem, WorkOrderDetailResponse,
    RepairReportResponse, MasterAcceptanceResponse, AcceptanceRevisitResponse,
    AuditTrailResponse, WorkOrderDiffResponse, UpdateRepairReportRequest,
    UpdateMasterAcceptanceRequest, UpdateAcceptanceRevisitRequest,
    WorkOrderTransitionRequest, ResolveDiffRequest, BatchImportResult, StatsResponse,
)
from .seed import seed_all


cors_config = CORSConfig(
    allow_origins=["http://localhost:3007"],
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    allow_credentials=True,
)


def check_acceptance_complete(ma: Optional[MasterAcceptance]) -> bool:
    if not ma:
        return False
    return all([
        ma.master_name,
        ma.accept_time,
        ma.diagnosis,
        ma.repair_plan,
        ma.photos_before and len(ma.photos_before) > 0,
        ma.is_complete is True,
    ])


def check_revisit_complete(ar: Optional[AcceptanceRevisit]) -> bool:
    if not ar:
        return False
    return all([
        ar.revisit_time,
        ar.result and ar.result == "pass",
        ar.photos_after and len(ar.photos_after) > 0,
        ar.tenant_signature,
        ar.feedback_score is not None,
    ])


def check_report_complete(rr: Optional[RepairReport]) -> bool:
    if not rr:
        return False
    return all([
        rr.facility_type,
        rr.facility_name,
        rr.fault_description,
        rr.photos and len(rr.photos) > 0,
        rr.contact_name,
        rr.contact_phone,
    ])


def get_user_name(db: Session, user_id: Optional[int]) -> Optional[str]:
    if not user_id:
        return None
    u = db.query(User).filter(User.id == user_id).first()
    return u.name if u else None


def get_current_user(db: Session, authorization: Optional[str]) -> Optional[User]:
    if not authorization or not authorization.startswith("token_"):
        return None
    parts = authorization.split("_")
    if len(parts) < 3:
        return None
    try:
        user_id = int(parts[1])
    except ValueError:
        return None
    return db.query(User).filter(User.id == user_id).first()


def require_role(user: Optional[User], allowed_roles: List[str]) -> Optional[Response]:
    if not user:
        return Response(
            content={"success": False, "message": "未登录或登录已过期"},
            status_code=HTTP_401_UNAUTHORIZED,
        )
    if user.role not in allowed_roles:
        return Response(
            content={"success": False, "message": f"权限不足，需要角色: {', '.join([User.ROLE_LABELS.get(r, r) for r in allowed_roles])}"},
            status_code=HTTP_403_FORBIDDEN,
        )
    return None


def enrich_work_order(db: Session, wo: WorkOrder) -> Dict[str, Any]:
    reporter_name = get_user_name(db, wo.reporter_id)
    coordinator_name = get_user_name(db, wo.coordinator_id)
    manager_name = get_user_name(db, wo.manager_id)

    data = {
        "id": wo.id,
        "order_no": wo.order_no,
        "apartment_no": wo.apartment_no,
        "facility_type": wo.facility_type,
        "facility_name": wo.facility_name,
        "description": wo.description,
        "priority": wo.priority,
        "priority_label": WorkOrder.PRIORITY_LABELS.get(wo.priority, wo.priority),
        "status": wo.status,
        "status_label": WorkOrder.STATUS_LABELS.get(wo.status, wo.status),
        "deadline": wo.deadline,
        "created_at": wo.created_at,
        "updated_at": wo.updated_at,
        "current_queue": wo.current_queue,
        "queue_label": WorkOrder.QUEUE_LABELS.get(wo.current_queue, wo.current_queue),
        "queue_owner": wo.queue_owner,
        "source_type": wo.source_type,
        "source_label": "批量导入" if wo.source_type == "imported" else "线上录入",
        "has_diff": wo.has_diff,
        "reporter_id": wo.reporter_id,
        "reporter_name": reporter_name,
        "coordinator_id": wo.coordinator_id,
        "coordinator_name": coordinator_name,
        "manager_id": wo.manager_id,
        "manager_name": manager_name,
        "responsible_id": wo.reporter_id if wo.current_queue == "rental" else (
            wo.coordinator_id if wo.current_queue == "coordination" else wo.manager_id
        ),
        "responsible_name": reporter_name if wo.current_queue == "rental" else (
            coordinator_name if wo.current_queue == "coordination" else manager_name
        ),
        "responsible_role": User.ROLE_LABELS.get(User.ROLE_RENTAL_SPECIALIST) if wo.current_queue == "rental" else (
            User.ROLE_LABELS.get(User.ROLE_MAINTENANCE_COORDINATOR) if wo.current_queue == "coordination"
            else User.ROLE_LABELS.get(User.ROLE_STORE_MANAGER)
        ),
    }
    if wo.import_batch_id:
        batch = db.query(ImportBatch).filter(ImportBatch.id == wo.import_batch_id).first()
        if batch:
            data["import_batch_no"] = batch.batch_no
            data["imported_by_name"] = get_user_name(db, batch.imported_by)

    data["report_incomplete"] = not check_report_complete(wo.repair_report)
    data["acceptance_incomplete"] = not check_acceptance_complete(wo.master_acceptance)
    data["revisit_incomplete"] = not check_revisit_complete(wo.acceptance_revisit)
    return data


def add_audit(db: Session, work_order_id: int, user_id: Optional[int], user_name: Optional[str],
              action: str, old_status: Optional[str], new_status: Optional[str], remark: str):
    trail = AuditTrail(
        work_order_id=work_order_id,
        user_id=user_id,
        user_name=user_name,
        action=action,
        old_status=old_status,
        new_status=new_status,
        remark=remark,
    )
    db.add(trail)


class AuthController(Controller):
    path = "/api/auth"

    @post("/login")
    async def login(self, data: LoginRequest, db: Session = next(get_session())) -> Response:
        user = db.query(User).filter(
            User.username == data.username,
            User.password == data.password
        ).first()
        if not user:
            return Response(
                content={"success": False, "message": "用户名或密码错误"},
                status_code=HTTP_401_UNAUTHORIZED,
            )
        return Response(content={
            "success": True,
            "data": {
                "token": f"token_{user.id}_{user.username}",
                "user": UserResponse(
                    id=user.id,
                    username=user.username,
                    role=user.role,
                    name=user.name,
                    role_label=User.ROLE_LABELS.get(user.role, user.role),
                ).model_dump(),
            }
        })

    @get("/users")
    async def list_users(self, db: Session = next(get_session())) -> List[UserResponse]:
        users = db.query(User).all()
        return [UserResponse(
            id=u.id,
            username=u.username,
            role=u.role,
            name=u.name,
            role_label=User.ROLE_LABELS.get(u.role, u.role),
        ) for u in users]

    @get("/me")
    async def get_me(
        self,
        authorization: Optional[str] = Parameter(header="authorization", default=None),
        db: Session = next(get_session()),
    ) -> Response:
        user = get_current_user(db, authorization)
        if not user:
            return Response(
                content={"success": False, "message": "未登录"},
                status_code=HTTP_401_UNAUTHORIZED,
            )
        return Response(content={
            "success": True,
            "user": UserResponse(
                id=user.id,
                username=user.username,
                role=user.role,
                name=user.name,
                role_label=User.ROLE_LABELS.get(user.role, user.role),
            ).model_dump(),
        })


class WorkOrdersController(Controller):
    path = "/api/work-orders"

    @get("/")
    async def list(
        self,
        status: Optional[str] = Parameter(query="status", default=None),
        priority: Optional[str] = Parameter(query="priority", default=None),
        current_queue: Optional[str] = Parameter(query="current_queue", default=None),
        responsible_id: Optional[int] = Parameter(query="responsible_id", default=None),
        reporter_id: Optional[int] = Parameter(query="reporter_id", default=None),
        coordinator_id: Optional[int] = Parameter(query="coordinator_id", default=None),
        manager_id: Optional[int] = Parameter(query="manager_id", default=None),
        deadline_from: Optional[str] = Parameter(query="deadline_from", default=None),
        deadline_to: Optional[str] = Parameter(query="deadline_to", default=None),
        keyword: Optional[str] = Parameter(query="keyword", default=None),
        authorization: Optional[str] = Parameter(header="authorization", default=None),
        db: Session = next(get_session()),
    ) -> Response:
        user = get_current_user(db, authorization)
        if not user:
            return Response(
                content={"success": False, "message": "未登录"},
                status_code=HTTP_401_UNAUTHORIZED,
            )

        q = db.query(WorkOrder)

        if current_queue:
            q = q.filter(WorkOrder.current_queue == current_queue)
        else:
            if user.role == User.ROLE_RENTAL_SPECIALIST:
                q = q.filter(WorkOrder.current_queue == "rental")
            elif user.role == User.ROLE_MAINTENANCE_COORDINATOR:
                q = q.filter(WorkOrder.current_queue == "coordination")
            elif user.role == User.ROLE_STORE_MANAGER:
                q = q.filter(WorkOrder.current_queue == "management")

        if status:
            q = q.filter(WorkOrder.status == status)
        if priority:
            q = q.filter(WorkOrder.priority == priority)
        if responsible_id:
            if current_queue == "rental" or (not current_queue and user.role == User.ROLE_RENTAL_SPECIALIST):
                q = q.filter(WorkOrder.reporter_id == responsible_id)
            elif current_queue == "coordination" or (not current_queue and user.role == User.ROLE_MAINTENANCE_COORDINATOR):
                q = q.filter(WorkOrder.coordinator_id == responsible_id)
            else:
                q = q.filter(WorkOrder.manager_id == responsible_id)
        if reporter_id:
            q = q.filter(WorkOrder.reporter_id == reporter_id)
        if coordinator_id:
            q = q.filter(WorkOrder.coordinator_id == coordinator_id)
        if manager_id:
            q = q.filter(WorkOrder.manager_id == manager_id)
        if deadline_from:
            q = q.filter(WorkOrder.deadline >= datetime.fromisoformat(deadline_from))
        if deadline_to:
            q = q.filter(WorkOrder.deadline <= datetime.fromisoformat(deadline_to))
        if keyword:
            like = f"%{keyword}%"
            q = q.filter(or_(
                WorkOrder.order_no.like(like),
                WorkOrder.apartment_no.like(like),
                WorkOrder.facility_name.like(like),
                WorkOrder.description.like(like),
            ))

        orders = q.order_by(WorkOrder.created_at.desc()).all()
        result = []
        for wo in orders:
            enriched = enrich_work_order(db, wo)
            result.append(WorkOrderListItem(**enriched))
        return Response(content={
            "success": True,
            "data": [r.model_dump() for r in result],
        })

    @get("/stats")
    async def stats(
        self,
        authorization: Optional[str] = Parameter(header="authorization", default=None),
        db: Session = next(get_session()),
    ) -> Response:
        user = get_current_user(db, authorization)
        if not user:
            return Response(
                content={"success": False, "message": "未登录"},
                status_code=HTTP_401_UNAUTHORIZED,
            )

        q = db.query(WorkOrder)
        if user.role == User.ROLE_RENTAL_SPECIALIST:
            q = q.filter(WorkOrder.current_queue == "rental")
        elif user.role == User.ROLE_MAINTENANCE_COORDINATOR:
            q = q.filter(WorkOrder.current_queue == "coordination")
        elif user.role == User.ROLE_STORE_MANAGER:
            q = q.filter(WorkOrder.current_queue == "management")

        orders = q.all()
        s = StatsResponse()
        s.total = len(orders)
        by_priority: Dict[str, int] = {}
        by_queue: Dict[str, int] = {}
        by_status_label: Dict[str, int] = {}
        by_priority_label: Dict[str, int] = {}
        by_queue_label: Dict[str, int] = {}

        for wo in orders:
            if wo.status == WorkOrder.STATUS_PENDING_DISPATCH:
                s.pending_dispatch += 1
            elif wo.status == WorkOrder.STATUS_IN_PROGRESS:
                s.in_progress += 1
            elif wo.status == WorkOrder.STATUS_CLOSED:
                s.closed += 1

            by_priority[wo.priority] = by_priority.get(wo.priority, 0) + 1
            by_queue[wo.current_queue] = by_queue.get(wo.current_queue, 0) + 1

            plbl = WorkOrder.PRIORITY_LABELS.get(wo.priority, wo.priority)
            by_priority_label[plbl] = by_priority_label.get(plbl, 0) + 1

            slbl = WorkOrder.STATUS_LABELS.get(wo.status, wo.status)
            by_status_label[slbl] = by_status_label.get(slbl, 0) + 1

            qlbl = WorkOrder.QUEUE_LABELS.get(wo.current_queue, wo.current_queue)
            by_queue_label[qlbl] = by_queue_label.get(qlbl, 0) + 1

            if wo.has_diff:
                s.has_diff += 1
            if not check_acceptance_complete(wo.master_acceptance):
                s.incomplete_acceptance += 1
            if not check_revisit_complete(wo.acceptance_revisit):
                s.incomplete_revisit += 1
            if not check_report_complete(wo.repair_report):
                s.incomplete_report += 1

        s.by_priority = by_priority
        s.by_queue = by_queue
        s.by_status_label = by_status_label
        s.by_priority_label = by_priority_label
        s.by_queue_label = by_queue_label

        return Response(content={
            "success": True,
            "data": s.model_dump(),
        })

    @get("/{order_id:int}")
    async def detail(
        self,
        order_id: int,
        authorization: Optional[str] = Parameter(header="authorization", default=None),
        db: Session = next(get_session()),
    ) -> Response:
        user = get_current_user(db, authorization)
        if not user:
            return Response(
                content={"success": False, "message": "未登录"},
                status_code=HTTP_401_UNAUTHORIZED,
            )

        wo = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
        if not wo:
            return Response(content={"success": False, "message": "工单不存在"}, status_code=HTTP_404_NOT_FOUND)

        enriched = enrich_work_order(db, wo)
        enriched["repair_report"] = RepairReportResponse.model_validate(wo.repair_report).model_dump() if wo.repair_report else None
        enriched["master_acceptance"] = MasterAcceptanceResponse.model_validate(wo.master_acceptance).model_dump() if wo.master_acceptance else None
        enriched["acceptance_revisit"] = AcceptanceRevisitResponse.model_validate(wo.acceptance_revisit).model_dump() if wo.acceptance_revisit else None

        trails = db.query(AuditTrail).filter(AuditTrail.work_order_id == wo.id).order_by(AuditTrail.created_at.desc()).all()
        enriched["audit_trails"] = [AuditTrailResponse.model_validate(t).model_dump() for t in trails]

        diffs = db.query(WorkOrderDiff).filter(WorkOrderDiff.work_order_id == wo.id).all()
        enriched["diffs"] = []
        for d in diffs:
            d_dict = WorkOrderDiffResponse.model_validate(d).model_dump()
            d_dict["resolved_by_name"] = get_user_name(db, d.resolved_by)
            enriched["diffs"].append(d_dict)

        enriched["allowed_actions"] = {
            "can_dispatch": (
                user.role == User.ROLE_RENTAL_SPECIALIST
                and wo.status == WorkOrder.STATUS_PENDING_DISPATCH
            ),
            "can_submit_to_manager": (
                user.role == User.ROLE_MAINTENANCE_COORDINATOR
                and wo.status == WorkOrder.STATUS_IN_PROGRESS
                and wo.current_queue == "coordination"
            ),
            "can_close": (
                user.role == User.ROLE_STORE_MANAGER
                and wo.status == WorkOrder.STATUS_IN_PROGRESS
                and wo.current_queue == "management"
            ),
            "can_revert": (
                (user.role == User.ROLE_MAINTENANCE_COORDINATOR 
                 and wo.status == WorkOrder.STATUS_IN_PROGRESS 
                 and wo.current_queue == "coordination")
                or (user.role == User.ROLE_STORE_MANAGER 
                    and wo.status == WorkOrder.STATUS_IN_PROGRESS 
                    and wo.current_queue == "management")
            ),
            "can_edit_report": (
                user.role == User.ROLE_RENTAL_SPECIALIST
                and wo.status == WorkOrder.STATUS_PENDING_DISPATCH
            ),
            "can_edit_acceptance": (
                user.role == User.ROLE_MAINTENANCE_COORDINATOR
                and wo.status == WorkOrder.STATUS_IN_PROGRESS
                and wo.current_queue == "coordination"
            ),
            "can_edit_revisit": (
                user.role == User.ROLE_STORE_MANAGER
                and wo.status == WorkOrder.STATUS_IN_PROGRESS
                and wo.current_queue == "management"
            ),
            "can_resolve_diff": (
                user.role in [User.ROLE_MAINTENANCE_COORDINATOR, User.ROLE_STORE_MANAGER]
            ),
        }

        return Response(content={"success": True, "data": WorkOrderDetailResponse(**enriched).model_dump()})

    @post("/{order_id:int}/transition")
    async def transition(
        self,
        order_id: int,
        data: WorkOrderTransitionRequest,
        authorization: Optional[str] = Parameter(header="authorization", default=None),
        db: Session = next(get_session()),
    ) -> Response:
        user = get_current_user(db, authorization)
        if not user:
            return Response(
                content={"success": False, "message": "未登录"},
                status_code=HTTP_401_UNAUTHORIZED,
            )

        wo = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
        if not wo:
            return Response(content={"success": False, "message": "工单不存在"}, status_code=HTTP_404_NOT_FOUND)

        old_status = wo.status
        target = data.target_status

        if old_status == WorkOrder.STATUS_PENDING_DISPATCH and target == WorkOrder.STATUS_IN_PROGRESS:
            if err := require_role(user, [User.ROLE_RENTAL_SPECIALIST]):
                return err
            if not check_report_complete(wo.repair_report):
                return Response(
                    content={"success": False, "message": "设施报修信息不完整，工单停留在租务队列"},
                    status_code=HTTP_400_BAD_REQUEST,
                )
            wo.status = WorkOrder.STATUS_IN_PROGRESS
            wo.current_queue = "coordination"
            wo.queue_owner = User.ROLE_LABELS[User.ROLE_MAINTENANCE_COORDINATOR]
            wo.coordinator_id = user.id
            add_audit(db, wo.id, user.id, user.name, "dispatch", old_status, target,
                      data.remark or f"{user.name} 派发工单，进入协调队列")

        elif old_status == WorkOrder.STATUS_IN_PROGRESS and wo.current_queue == "coordination" and target == "submit_to_manager":
            if err := require_role(user, [User.ROLE_MAINTENANCE_COORDINATOR]):
                return err
            if not check_acceptance_complete(wo.master_acceptance):
                return Response(
                    content={"success": False, "message": "师傅接单信息不完整，工单停留在协调队列"},
                    status_code=HTTP_400_BAD_REQUEST,
                )
            manager = db.query(User).filter(User.role == User.ROLE_STORE_MANAGER).first()
            wo.current_queue = "management"
            wo.queue_owner = User.ROLE_LABELS[User.ROLE_STORE_MANAGER]
            wo.manager_id = manager.id if manager else None
            add_audit(db, wo.id, user.id, user.name, "submit_to_manager", old_status, old_status,
                      data.remark or f"{user.name} 提交工单至经理队列，等待验收回访")

        elif old_status == WorkOrder.STATUS_IN_PROGRESS and wo.current_queue == "management" and target == WorkOrder.STATUS_CLOSED:
            if err := require_role(user, [User.ROLE_STORE_MANAGER]):
                return err
            if not check_acceptance_complete(wo.master_acceptance):
                return Response(
                    content={"success": False, "message": "师傅接单信息不完整，工单停留在经理队列"},
                    status_code=HTTP_400_BAD_REQUEST,
                )
            if not check_revisit_complete(wo.acceptance_revisit):
                return Response(
                    content={"success": False, "message": "验收回访信息不完整，工单停留在经理队列"},
                    status_code=HTTP_400_BAD_REQUEST,
                )
            wo.status = WorkOrder.STATUS_CLOSED
            wo.current_queue = "management"
            wo.queue_owner = User.ROLE_LABELS[User.ROLE_STORE_MANAGER]
            wo.manager_id = user.id
            add_audit(db, wo.id, user.id, user.name, "close", old_status, target,
                      data.remark or f"{user.name} 确认关闭工单")

        elif target == WorkOrder.STATUS_PENDING_DISPATCH:
            if err := require_role(user, [User.ROLE_MAINTENANCE_COORDINATOR]):
                return err
            if old_status != WorkOrder.STATUS_IN_PROGRESS or wo.current_queue != "coordination":
                return Response(
                    content={"success": False, "message": "协调员仅可将协调队列处理中工单退回租务队列"},
                    status_code=HTTP_400_BAD_REQUEST,
                )
            wo.status = WorkOrder.STATUS_PENDING_DISPATCH
            wo.current_queue = "rental"
            wo.queue_owner = User.ROLE_LABELS[User.ROLE_RENTAL_SPECIALIST]
            add_audit(db, wo.id, user.id, user.name, "revert", old_status, target,
                      data.remark or f"{user.name} 退回工单至租务队列")

        elif target == "revert_to_coordination":
            if err := require_role(user, [User.ROLE_STORE_MANAGER]):
                return err
            if old_status != WorkOrder.STATUS_IN_PROGRESS or wo.current_queue != "management":
                return Response(
                    content={"success": False, "message": "经理仅可将经理队列处理中工单退回协调队列"},
                    status_code=HTTP_400_BAD_REQUEST,
                )
            wo.current_queue = "coordination"
            wo.queue_owner = User.ROLE_LABELS[User.ROLE_MAINTENANCE_COORDINATOR]
            add_audit(db, wo.id, user.id, user.name, "revert_to_coordination", old_status, old_status,
                      data.remark or f"{user.name} 退回工单至协调队列")
        else:
            return Response(
                content={"success": False, "message": f"不支持的状态转换: {old_status} -> {target}"},
                status_code=HTTP_400_BAD_REQUEST,
            )

        db.commit()
        return Response(content={"success": True, "message": "状态更新成功"})

    @put("/{order_id:int}/repair-report")
    async def update_repair_report(
        self,
        order_id: int,
        data: UpdateRepairReportRequest,
        authorization: Optional[str] = Parameter(header="authorization", default=None),
        db: Session = next(get_session()),
    ) -> Response:
        user = get_current_user(db, authorization)
        if err := require_role(user, [User.ROLE_RENTAL_SPECIALIST]):
            return err

        wo = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
        if not wo:
            return Response(content={"success": False, "message": "工单不存在"}, status_code=HTTP_404_NOT_FOUND)
        if wo.status != WorkOrder.STATUS_PENDING_DISPATCH or wo.current_queue != "rental":
            return Response(
                content={"success": False, "message": "仅租务队列待派发工单可编辑设施报修信息"},
                status_code=HTTP_400_BAD_REQUEST,
            )

        rr = wo.repair_report if wo.repair_report else RepairReport(work_order_id=wo.id)
        if not wo.repair_report:
            db.add(rr)
            rr.reporter_id = user.id

        update_data = data.model_dump(exclude_unset=True)
        user_exception_note = update_data.pop("exception_note", None)
        for k, v in update_data.items():
            setattr(rr, k, v)

        if user_exception_note is not None:
            rr.exception_note = user_exception_note
        elif check_report_complete(rr):
            rr.exception_note = None
        else:
            rr.exception_note = "设施报修信息不完整"

        wo.reporter_id = user.id

        add_audit(db, wo.id, user.id, user.name, "update_report", wo.status, wo.status,
                  f"{user.name} 更新设施报修信息")
        db.commit()
        return Response(content={"success": True, "message": "设施报修信息更新成功"})

    @put("/{order_id:int}/master-acceptance")
    async def update_master_acceptance(
        self,
        order_id: int,
        data: UpdateMasterAcceptanceRequest,
        authorization: Optional[str] = Parameter(header="authorization", default=None),
        db: Session = next(get_session()),
    ) -> Response:
        user = get_current_user(db, authorization)
        if err := require_role(user, [User.ROLE_MAINTENANCE_COORDINATOR]):
            return err

        wo = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
        if not wo:
            return Response(content={"success": False, "message": "工单不存在"}, status_code=HTTP_404_NOT_FOUND)
        if wo.status != WorkOrder.STATUS_IN_PROGRESS or wo.current_queue != "coordination":
            return Response(
                content={"success": False, "message": "仅协调队列处理中工单可编辑师傅接单信息"},
                status_code=HTTP_400_BAD_REQUEST,
            )

        ma = wo.master_acceptance if wo.master_acceptance else MasterAcceptance(work_order_id=wo.id)
        if not wo.master_acceptance:
            db.add(ma)

        update_data = data.model_dump(exclude_unset=True)
        user_exception_note = update_data.pop("exception_note", None)
        for k, v in update_data.items():
            setattr(ma, k, v)

        if user_exception_note is not None:
            ma.exception_note = user_exception_note
        elif check_acceptance_complete(ma):
            ma.exception_note = None
        else:
            ma.exception_note = "师傅接单信息不完整"

        wo.coordinator_id = user.id

        add_audit(db, wo.id, user.id, user.name, "update_acceptance", wo.status, wo.status,
                  f"{user.name} 更新师傅接单信息")
        db.commit()
        return Response(content={"success": True, "message": "师傅接单信息更新成功"})

    @put("/{order_id:int}/acceptance-revisit")
    async def update_acceptance_revisit(
        self,
        order_id: int,
        data: UpdateAcceptanceRevisitRequest,
        authorization: Optional[str] = Parameter(header="authorization", default=None),
        db: Session = next(get_session()),
    ) -> Response:
        user = get_current_user(db, authorization)
        if err := require_role(user, [User.ROLE_STORE_MANAGER]):
            return err

        wo = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
        if not wo:
            return Response(content={"success": False, "message": "工单不存在"}, status_code=HTTP_404_NOT_FOUND)
        if wo.status != WorkOrder.STATUS_IN_PROGRESS or wo.current_queue != "management":
            return Response(
                content={"success": False, "message": "仅经理队列处理中工单可编辑验收回访信息"},
                status_code=HTTP_400_BAD_REQUEST,
            )

        ar = wo.acceptance_revisit if wo.acceptance_revisit else AcceptanceRevisit(work_order_id=wo.id)
        if not wo.acceptance_revisit:
            db.add(ar)
            ar.inspector_id = user.id

        update_data = data.model_dump(exclude_unset=True)
        user_exception_note = update_data.pop("exception_note", None)
        for k, v in update_data.items():
            setattr(ar, k, v)

        if user_exception_note is not None:
            ar.exception_note = user_exception_note
        elif check_revisit_complete(ar):
            ar.exception_note = None
        else:
            ar.exception_note = "验收回访信息不完整"

        wo.manager_id = user.id

        add_audit(db, wo.id, user.id, user.name, "update_revisit", wo.status, wo.status,
                  f"{user.name} 更新验收回访信息")
        db.commit()
        return Response(content={"success": True, "message": "验收回访信息更新成功"})

    @put("/{order_id:int}/diffs/{diff_id:int}/resolve")
    async def resolve_diff(
        self,
        order_id: int,
        diff_id: int,
        data: ResolveDiffRequest,
        authorization: Optional[str] = Parameter(header="authorization", default=None),
        db: Session = next(get_session()),
    ) -> Response:
        user = get_current_user(db, authorization)
        if err := require_role(user, [User.ROLE_MAINTENANCE_COORDINATOR, User.ROLE_STORE_MANAGER]):
            return err

        diff = db.query(WorkOrderDiff).filter(
            WorkOrderDiff.id == diff_id,
            WorkOrderDiff.work_order_id == order_id,
        ).first()
        if not diff:
            return Response(content={"success": False, "message": "差异记录不存在"}, status_code=HTTP_404_NOT_FOUND)

        if data.resolution not in ["keep_online", "use_imported"]:
            return Response(
                content={"success": False, "message": "无效的处理方式"},
                status_code=HTTP_400_BAD_REQUEST,
            )

        wo = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
        if data.resolution == "use_imported" and wo:
            field_map = {
                "facility_type": "facility_type",
                "facility_name": "facility_name",
                "description": "description",
                "priority": "priority",
            }
            if diff.field_name in field_map:
                setattr(wo, field_map[diff.field_name], diff.imported_value)

        diff.resolved = True
        diff.resolved_by = user.id
        diff.resolved_at = datetime.now()
        diff.resolution = data.resolution
        diff.resolution_note = data.resolution_note

        wo = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
        if wo:
            remaining = db.query(WorkOrderDiff).filter(
                WorkOrderDiff.work_order_id == order_id,
                WorkOrderDiff.resolved == False,
            ).count()
            if remaining == 0:
                wo.has_diff = False

        resolution_label = "保留线上值" if data.resolution == "keep_online" else "使用导入值"
        add_audit(db, order_id, user.id, user.name, "resolve_diff", wo.status if wo else None, wo.status if wo else None,
                  f"{user.name} 处理字段[{diff.field_label or diff.field_name}]差异: {resolution_label}。{data.resolution_note or ''}")

        db.commit()
        return Response(content={"success": True, "message": "差异处理成功"})


class BatchImportController(Controller):
    path = "/api/batch-import"

    @post("/upload")
    async def upload(
        self,
        data: Dict[str, Any],
        authorization: Optional[str] = Parameter(header="authorization", default=None),
        db: Session = next(get_session()),
    ) -> Response:
        user = get_current_user(db, authorization)
        if not user:
            return Response(
                content={"success": False, "message": "未登录"},
                status_code=HTTP_401_UNAUTHORIZED,
            )

        records = data.get("records", [])
        filename = data.get("filename", "import.json")

        batch_no = f"BATCH{datetime.now().strftime('%Y%m%d%H%M%S')}"
        errors: List[str] = []
        success_count = 0

        batch = ImportBatch(
            batch_no=batch_no,
            filename=filename,
            total_count=len(records),
            imported_by=user.id,
            errors=[],
        )
        db.add(batch)
        db.flush()

        for idx, rec in enumerate(records):
            try:
                order_no = rec.get("order_no") or f"WO{datetime.now().strftime('%Y%m%d')}{idx + 1000:04d}"
                existing = db.query(WorkOrder).filter(WorkOrder.order_no == order_no).first()

                priority = (rec.get("priority") or "medium").lower()
                if priority not in WorkOrder.PRIORITY_LABELS:
                    priority = "medium"

                wo = WorkOrder(
                    order_no=order_no,
                    apartment_no=rec.get("apartment_no", "未知"),
                    facility_type=rec.get("facility_type", "其他"),
                    facility_name=rec.get("facility_name", "未知设施"),
                    description=rec.get("description", ""),
                    priority=priority,
                    status=WorkOrder.STATUS_PENDING_DISPATCH,
                    current_queue="rental",
                    queue_owner=User.ROLE_LABELS[User.ROLE_RENTAL_SPECIALIST],
                    deadline=datetime.now() + timedelta(days=3),
                    source_type="imported",
                    import_batch_id=batch.id,
                    has_diff=bool(rec.get("has_diff")),
                    reporter_id=user.id,
                )
                db.add(wo)
                db.flush()

                db.add(RepairReport(
                    work_order_id=wo.id,
                    reporter_id=user.id,
                    facility_type=wo.facility_type,
                    facility_name=wo.facility_name,
                    fault_description=wo.description,
                    photos=rec.get("photos", []),
                    contact_name=rec.get("contact_name"),
                    contact_phone=rec.get("contact_phone"),
                ))

                diff_fields = rec.get("diffs", [])
                if diff_fields:
                    for d in diff_fields:
                        db.add(WorkOrderDiff(
                            work_order_id=wo.id,
                            field_name=d.get("field_name", ""),
                            field_label=d.get("field_label", d.get("field_name", "")),
                            online_value=d.get("online_value"),
                            imported_value=d.get("imported_value"),
                        ))
                    wo.has_diff = True

                add_audit(db, wo.id, user.id, user.name, "import", None, wo.status,
                          f"批次 {batch_no} 批量导入，操作人：{user.name}")

                if existing:
                    labels = {
                        "facility_type": "设施类型",
                        "facility_name": "设施名称",
                        "description": "故障描述",
                        "priority": "优先级",
                    }
                    for field in ["facility_type", "facility_name", "description", "priority"]:
                        old_val = str(getattr(existing, field) or "")
                        new_val = str(getattr(wo, field) or "")
                        if old_val != new_val:
                            db.add(WorkOrderDiff(
                                work_order_id=existing.id,
                                field_name=field,
                                field_label=labels.get(field, field),
                                online_value=old_val,
                                imported_value=new_val,
                            ))
                            existing.has_diff = True

                success_count += 1
            except Exception as e:
                errors.append(f"第{idx + 1}行: {str(e)}")

        batch.success_count = success_count
        batch.fail_count = len(errors)
        batch.errors = errors
        db.commit()

        result = BatchImportResult(
            batch_no=batch_no,
            filename=filename,
            total_count=len(records),
            success_count=success_count,
            fail_count=len(errors),
            errors=errors,
            imported_at=datetime.now(),
            imported_by=user.id,
            imported_by_name=user.name,
        )
        return Response(content={"success": True, "data": result.model_dump()})

    @get("/batches")
    async def list_batches(
        self,
        authorization: Optional[str] = Parameter(header="authorization", default=None),
        db: Session = next(get_session()),
    ) -> Response:
        user = get_current_user(db, authorization)
        if not user:
            return Response(
                content={"success": False, "message": "未登录"},
                status_code=HTTP_401_UNAUTHORIZED,
            )
        batches = db.query(ImportBatch).order_by(ImportBatch.imported_at.desc()).all()
        return Response(content={
            "success": True,
            "data": [{
                "id": b.id,
                "batch_no": b.batch_no,
                "filename": b.filename,
                "total_count": b.total_count,
                "success_count": b.success_count,
                "fail_count": b.fail_count,
                "errors": b.errors,
                "imported_at": b.imported_at.isoformat() if b.imported_at else None,
                "imported_by": b.imported_by,
                "imported_by_name": get_user_name(db, b.imported_by),
                "status": b.status,
                "status_label": "已完成" if b.status == "completed" else "处理中",
            } for b in batches],
        })


class HealthController(Controller):
    path = "/api"

    @get("/health")
    async def health(self) -> Dict[str, Any]:
        return {"status": "ok", "time": datetime.now().isoformat()}

    @get("/openapi.json")
    async def openapi_schema(self) -> Dict[str, Any]:
        from .schemas import (
            LoginRequest, UserResponse, WorkOrderListItem, WorkOrderDetailResponse,
            RepairReportResponse, MasterAcceptanceResponse, AcceptanceRevisitResponse,
            AuditTrailResponse, WorkOrderDiffResponse, UpdateRepairReportRequest,
            UpdateMasterAcceptanceRequest, UpdateAcceptanceRevisitRequest,
            WorkOrderTransitionRequest, ResolveDiffRequest, BatchImportResult, StatsResponse,
            AllowedActions,
        )

        def model_to_schema(cls: type) -> Dict[str, Any]:
            schema = cls.model_json_schema()
            return schema

        paths: Dict[str, Any] = {}

        paths["/api/auth/login"] = {
            "post": {
                "tags": ["认证"],
                "summary": "登录",
                "requestBody": {"content": {"application/json": {"schema": model_to_schema(LoginRequest)}}},
                "responses": {"200": {"description": "成功返回 token 和 user"}},
            },
        }
        paths["/api/auth/users"] = {
            "get": {"tags": ["认证"], "summary": "获取所有用户列表", "responses": {"200": {"description": "用户列表"}}},
        }
        paths["/api/auth/me"] = {
            "get": {"tags": ["认证"], "summary": "获取当前登录用户", "responses": {"200": {"description": "当前用户"}}},
        }

        paths["/api/work-orders/"] = {
            "get": {
                "tags": ["工单"],
                "summary": "获取工单列表（按登录角色自动过滤队列）",
                "parameters": [
                    {"name": "status", "in": "query", "schema": {"type": "string"}},
                    {"name": "priority", "in": "query", "schema": {"type": "string"}},
                    {"name": "current_queue", "in": "query", "schema": {"type": "string"}},
                    {"name": "responsible_id", "in": "query", "schema": {"type": "integer"}},
                    {"name": "deadline_from", "in": "query", "schema": {"type": "string"}},
                    {"name": "deadline_to", "in": "query", "schema": {"type": "string"}},
                    {"name": "keyword", "in": "query", "schema": {"type": "string"}},
                ],
                "responses": {"200": {"description": "工单列表"}},
            },
        }
        paths["/api/work-orders/stats"] = {
            "get": {"tags": ["工单"], "summary": "获取工单统计（按登录角色自动过滤队列）", "responses": {"200": {"description": "统计信息"}}},
        }
        paths["/api/work-orders/{order_id}"] = {
            "get": {
                "tags": ["工单"],
                "summary": "获取工单详情（包含 allowed_actions 权限来源）",
                "parameters": [{"name": "order_id", "in": "path", "required": True, "schema": {"type": "integer"}}],
                "responses": {"200": {"description": "工单详情"}},
            },
        }
        paths["/api/work-orders/{order_id}/transition"] = {
            "post": {
                "tags": ["工单流转"],
                "summary": "工单状态流转（派发/提交经理/关闭/退回）",
                "parameters": [{"name": "order_id", "in": "path", "required": True, "schema": {"type": "integer"}}],
                "requestBody": {"content": {"application/json": {"schema": model_to_schema(WorkOrderTransitionRequest)}}},
                "responses": {"200": {"description": "流转成功或错误信息"}},
            },
        }
        paths["/api/work-orders/{order_id}/repair-report"] = {
            "put": {
                "tags": ["工单编辑"],
                "summary": "编辑设施报修信息（仅租务队列+租务专员）",
                "parameters": [{"name": "order_id", "in": "path", "required": True, "schema": {"type": "integer"}}],
                "requestBody": {"content": {"application/json": {"schema": model_to_schema(UpdateRepairReportRequest)}}},
                "responses": {"200": {"description": "更新成功或错误信息"}},
            },
        }
        paths["/api/work-orders/{order_id}/master-acceptance"] = {
            "put": {
                "tags": ["工单编辑"],
                "summary": "编辑师傅接单信息（仅协调队列+协调员）",
                "parameters": [{"name": "order_id", "in": "path", "required": True, "schema": {"type": "integer"}}],
                "requestBody": {"content": {"application/json": {"schema": model_to_schema(UpdateMasterAcceptanceRequest)}}},
                "responses": {"200": {"description": "更新成功或错误信息"}},
            },
        }
        paths["/api/work-orders/{order_id}/acceptance-revisit"] = {
            "put": {
                "tags": ["工单编辑"],
                "summary": "编辑验收回访信息（仅经理队列+门店经理）",
                "parameters": [{"name": "order_id", "in": "path", "required": True, "schema": {"type": "integer"}}],
                "requestBody": {"content": {"application/json": {"schema": model_to_schema(UpdateAcceptanceRevisitRequest)}}},
                "responses": {"200": {"description": "更新成功或错误信息"}},
            },
        }
        paths["/api/work-orders/{order_id}/diffs/{diff_id}/resolve"] = {
            "put": {
                "tags": ["差异处理"],
                "summary": "处理字段差异（保留线上值 / 使用导入值）",
                "parameters": [
                    {"name": "order_id", "in": "path", "required": True, "schema": {"type": "integer"}},
                    {"name": "diff_id", "in": "path", "required": True, "schema": {"type": "integer"}},
                ],
                "requestBody": {"content": {"application/json": {"schema": model_to_schema(ResolveDiffRequest)}}},
                "responses": {"200": {"description": "处理成功或错误信息"}},
            },
        }

        paths["/api/batch-import/upload"] = {
            "post": {"tags": ["批量导入"], "summary": "批量导入工单", "responses": {"200": {"description": "导入结果"}}},
        }
        paths["/api/batch-import/batches"] = {
            "get": {"tags": ["批量导入"], "summary": "获取导入批次列表", "responses": {"200": {"description": "批次列表"}}},
        }

        schemas: Dict[str, Any] = {
            "LoginRequest": model_to_schema(LoginRequest),
            "UserResponse": model_to_schema(UserResponse),
            "WorkOrderListItem": model_to_schema(WorkOrderListItem),
            "WorkOrderDetailResponse": model_to_schema(WorkOrderDetailResponse),
            "RepairReportResponse": model_to_schema(RepairReportResponse),
            "MasterAcceptanceResponse": model_to_schema(MasterAcceptanceResponse),
            "AcceptanceRevisitResponse": model_to_schema(AcceptanceRevisitResponse),
            "AuditTrailResponse": model_to_schema(AuditTrailResponse),
            "WorkOrderDiffResponse": model_to_schema(WorkOrderDiffResponse),
            "UpdateRepairReportRequest": model_to_schema(UpdateRepairReportRequest),
            "UpdateMasterAcceptanceRequest": model_to_schema(UpdateMasterAcceptanceRequest),
            "UpdateAcceptanceRevisitRequest": model_to_schema(UpdateAcceptanceRevisitRequest),
            "WorkOrderTransitionRequest": model_to_schema(WorkOrderTransitionRequest),
            "ResolveDiffRequest": model_to_schema(ResolveDiffRequest),
            "BatchImportResult": model_to_schema(BatchImportResult),
            "StatsResponse": model_to_schema(StatsResponse),
            "AllowedActions": model_to_schema(AllowedActions),
        }

        return {
            "openapi": "3.1.0",
            "info": {
                "title": "长租公寓 · 批量导入后校验维修工单系统 API",
                "version": "1.0.0",
                "description": (
                    "维修工单办理闭环 API：\n"
                    "- 队列流转：租务队列 → 协调队列 → 经理队列 → 已关闭\n"
                    "- 验收回访信息不齐时，工单停留在经理队列，无法关闭\n"
                    "- 经理队列允许：经理编辑验收回访、关闭工单、退回协调队列\n"
                    "- allowed_actions 字段为前端按钮显示、权限控制的唯一来源\n"
                ),
            },
            "servers": [{"url": "http://localhost:8007"}],
            "paths": paths,
            "components": {"schemas": schemas},
            "tags": [
                {"name": "认证"},
                {"name": "工单"},
                {"name": "工单流转"},
                {"name": "工单编辑"},
                {"name": "差异处理"},
                {"name": "批量导入"},
            ],
        }


def on_startup():
    init_db()
    seed_all()


app = Litestar(
    route_handlers=[
        AuthController,
        WorkOrdersController,
        BatchImportController,
        HealthController,
    ],
    cors_config=cors_config,
    on_startup=[on_startup],
)
