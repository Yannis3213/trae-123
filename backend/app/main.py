from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any

from litestar import Litestar, get, post, put, Controller
from litestar.config.cors import CORSConfig
from litestar.params import Parameter
from litestar.response import Response
from litestar.status_codes import HTTP_400_BAD_REQUEST, HTTP_401_UNAUTHORIZED, HTTP_404_NOT_FOUND
from sqlalchemy.orm import Session
from sqlalchemy import or_

from .db import (
    get_session, User, WorkOrder, RepairReport, MasterAcceptance,
    AcceptanceRevisit, AuditTrail, WorkOrderDiff, ImportBatch
)
from .schemas import (
    LoginRequest, UserResponse, WorkOrderListItem, WorkOrderDetailResponse,
    RepairReportResponse, MasterAcceptanceResponse, AcceptanceRevisitResponse,
    AuditTrailResponse, WorkOrderDiffResponse, UpdateRepairReportRequest,
    UpdateMasterAcceptanceRequest, UpdateAcceptanceRevisitRequest,
    WorkOrderTransitionRequest, BatchImportResult, StatsResponse,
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


def enrich_work_order(db: Session, wo: WorkOrder) -> Dict[str, Any]:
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
        "has_diff": wo.has_diff,
        "reporter_name": get_user_name(db, wo.reporter_id),
        "coordinator_name": get_user_name(db, wo.coordinator_id),
        "manager_name": get_user_name(db, wo.manager_id),
    }
    if wo.import_batch_id:
        batch = db.query(ImportBatch).filter(ImportBatch.id == wo.import_batch_id).first()
        if batch:
            data["import_batch_no"] = batch.batch_no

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
            "token": f"token_{user.id}_{user.username}",
            "user": UserResponse(
                id=user.id,
                username=user.username,
                role=user.role,
                name=user.name,
                role_label=User.ROLE_LABELS.get(user.role, user.role),
            ).model_dump(),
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


class WorkOrdersController(Controller):
    path = "/api/work-orders"

    @get("/")
    async def list(
        self,
        status: Optional[str] = Parameter(query="status", default=None),
        priority: Optional[str] = Parameter(query="priority", default=None),
        current_queue: Optional[str] = Parameter(query="current_queue", default=None),
        coordinator_id: Optional[int] = Parameter(query="coordinator_id", default=None),
        reporter_id: Optional[int] = Parameter(query="reporter_id", default=None),
        deadline_from: Optional[str] = Parameter(query="deadline_from", default=None),
        deadline_to: Optional[str] = Parameter(query="deadline_to", default=None),
        keyword: Optional[str] = Parameter(query="keyword", default=None),
        db: Session = next(get_session()),
    ) -> List[WorkOrderListItem]:
        q = db.query(WorkOrder)
        if status:
            q = q.filter(WorkOrder.status == status)
        if priority:
            q = q.filter(WorkOrder.priority == priority)
        if current_queue:
            q = q.filter(WorkOrder.current_queue == current_queue)
        if coordinator_id:
            q = q.filter(WorkOrder.coordinator_id == coordinator_id)
        if reporter_id:
            q = q.filter(WorkOrder.reporter_id == reporter_id)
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
        return result

    @get("/stats")
    async def stats(self, db: Session = next(get_session())) -> StatsResponse:
        orders = db.query(WorkOrder).all()
        s = StatsResponse()
        s.total = len(orders)
        by_priority: Dict[str, int] = {}
        by_queue: Dict[str, int] = {}
        for wo in orders:
            if wo.status == WorkOrder.STATUS_PENDING_DISPATCH:
                s.pending_dispatch += 1
            elif wo.status == WorkOrder.STATUS_IN_PROGRESS:
                s.in_progress += 1
            elif wo.status == WorkOrder.STATUS_CLOSED:
                s.closed += 1
            lbl = WorkOrder.PRIORITY_LABELS.get(wo.priority, wo.priority)
            by_priority[lbl] = by_priority.get(lbl, 0) + 1
            qlbl = WorkOrder.QUEUE_LABELS.get(wo.current_queue, wo.current_queue)
            by_queue[qlbl] = by_queue.get(qlbl, 0) + 1
            if wo.has_diff:
                s.has_diff += 1
            if not check_acceptance_complete(wo.master_acceptance):
                s.incomplete_acceptance += 1
            if not check_revisit_complete(wo.acceptance_revisit):
                s.incomplete_revisit += 1
        s.by_priority = by_priority
        s.by_queue = by_queue
        return s

    @get("/{order_id:int}")
    async def detail(self, order_id: int, db: Session = next(get_session())) -> Response:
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
        enriched["diffs"] = [WorkOrderDiffResponse.model_validate(d).model_dump() for d in diffs]

        return Response(content={"success": True, "data": WorkOrderDetailResponse(**enriched).model_dump()})

    @post("/{order_id:int}/transition")
    async def transition(
        self,
        order_id: int,
        data: WorkOrderTransitionRequest,
        db: Session = next(get_session()),
    ) -> Response:
        wo = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
        if not wo:
            return Response(content={"success": False, "message": "工单不存在"}, status_code=HTTP_404_NOT_FOUND)

        old_status = wo.status
        target = data.target_status

        if old_status == WorkOrder.STATUS_PENDING_DISPATCH and target == WorkOrder.STATUS_IN_PROGRESS:
            if not check_report_complete(wo.repair_report):
                return Response(
                    content={"success": False, "message": "设施报修信息不完整，工单停留在租务队列"},
                    status_code=HTTP_400_BAD_REQUEST,
                )
            wo.status = WorkOrder.STATUS_IN_PROGRESS
            wo.current_queue = "coordination"
            wo.queue_owner = User.ROLE_LABELS[User.ROLE_MAINTENANCE_COORDINATOR]
            add_audit(db, wo.id, None, "系统", "dispatch", old_status, target,
                      data.remark or "维修协调员派发工单，进入处理中队列")

        elif old_status == WorkOrder.STATUS_IN_PROGRESS and target == WorkOrder.STATUS_CLOSED:
            if not check_acceptance_complete(wo.master_acceptance):
                return Response(
                    content={"success": False, "message": "师傅接单信息不完整，工单停留在协调队列"},
                    status_code=HTTP_400_BAD_REQUEST,
                )
            if not check_revisit_complete(wo.acceptance_revisit):
                return Response(
                    content={"success": False, "message": "验收回访信息不完整，工单停留在协调队列"},
                    status_code=HTTP_400_BAD_REQUEST,
                )
            wo.status = WorkOrder.STATUS_CLOSED
            wo.current_queue = "management"
            wo.queue_owner = User.ROLE_LABELS[User.ROLE_STORE_MANAGER]
            add_audit(db, wo.id, None, "系统", "close", old_status, target,
                      data.remark or "门店经理确认关闭工单")

        elif target == WorkOrder.STATUS_PENDING_DISPATCH:
            wo.status = WorkOrder.STATUS_PENDING_DISPATCH
            wo.current_queue = "rental"
            wo.queue_owner = User.ROLE_LABELS[User.ROLE_RENTAL_SPECIALIST]
            add_audit(db, wo.id, None, "系统", "revert", old_status, target,
                      data.remark or "工单退回租务队列")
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
        db: Session = next(get_session()),
    ) -> Response:
        wo = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
        if not wo:
            return Response(content={"success": False, "message": "工单不存在"}, status_code=HTTP_404_NOT_FOUND)

        rr = wo.repair_report if wo.repair_report else RepairReport(work_order_id=wo.id)
        if not wo.repair_report:
            db.add(rr)

        update_data = data.model_dump(exclude_unset=True)
        for k, v in update_data.items():
            setattr(rr, k, v)

        if check_report_complete(rr):
            rr.exception_note = None
        elif not rr.exception_note:
            rr.exception_note = "设施报修信息不完整"

        add_audit(db, wo.id, None, "系统", "update_report", wo.status, wo.status,
                  "更新设施报修信息")
        db.commit()
        return Response(content={"success": True, "message": "设施报修信息更新成功"})

    @put("/{order_id:int}/master-acceptance")
    async def update_master_acceptance(
        self,
        order_id: int,
        data: UpdateMasterAcceptanceRequest,
        db: Session = next(get_session()),
    ) -> Response:
        wo = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
        if not wo:
            return Response(content={"success": False, "message": "工单不存在"}, status_code=HTTP_404_NOT_FOUND)

        ma = wo.master_acceptance if wo.master_acceptance else MasterAcceptance(work_order_id=wo.id)
        if not wo.master_acceptance:
            db.add(ma)

        update_data = data.model_dump(exclude_unset=True)
        for k, v in update_data.items():
            setattr(ma, k, v)

        if check_acceptance_complete(ma):
            ma.exception_note = None
        elif not ma.exception_note:
            ma.exception_note = "师傅接单信息不完整"

        add_audit(db, wo.id, None, "系统", "update_acceptance", wo.status, wo.status,
                  "更新师傅接单信息")
        db.commit()
        return Response(content={"success": True, "message": "师傅接单信息更新成功"})

    @put("/{order_id:int}/acceptance-revisit")
    async def update_acceptance_revisit(
        self,
        order_id: int,
        data: UpdateAcceptanceRevisitRequest,
        db: Session = next(get_session()),
    ) -> Response:
        wo = db.query(WorkOrder).filter(WorkOrder.id == order_id).first()
        if not wo:
            return Response(content={"success": False, "message": "工单不存在"}, status_code=HTTP_404_NOT_FOUND)

        ar = wo.acceptance_revisit if wo.acceptance_revisit else AcceptanceRevisit(work_order_id=wo.id)
        if not wo.acceptance_revisit:
            db.add(ar)

        update_data = data.model_dump(exclude_unset=True)
        for k, v in update_data.items():
            setattr(ar, k, v)

        if check_revisit_complete(ar):
            ar.exception_note = None
        elif not ar.exception_note:
            ar.exception_note = "验收回访信息不完整"

        add_audit(db, wo.id, None, "系统", "update_revisit", wo.status, wo.status,
                  "更新验收回访信息")
        db.commit()
        return Response(content={"success": True, "message": "验收回访信息更新成功"})


class BatchImportController(Controller):
    path = "/api/batch-import"

    @post("/upload")
    async def upload(
        self,
        data: Dict[str, Any],
        db: Session = next(get_session()),
    ) -> Response:
        records = data.get("records", [])
        filename = data.get("filename", "import.json")

        batch_no = f"BATCH{datetime.now().strftime('%Y%m%d%H%M%S')}"
        errors: List[str] = []
        success_count = 0

        batch = ImportBatch(
            batch_no=batch_no,
            filename=filename,
            total_count=len(records),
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
                )
                db.add(wo)
                db.flush()

                db.add(RepairReport(
                    work_order_id=wo.id,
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

                add_audit(db, wo.id, None, "系统", "import", None, wo.status,
                          f"批次 {batch_no} 批量导入")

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
        )
        return Response(content={"success": True, "data": result.model_dump()})

    @get("/batches")
    async def list_batches(self, db: Session = next(get_session())) -> List[Dict[str, Any]]:
        batches = db.query(ImportBatch).order_by(ImportBatch.imported_at.desc()).all()
        return [{
            "id": b.id,
            "batch_no": b.batch_no,
            "filename": b.filename,
            "total_count": b.total_count,
            "success_count": b.success_count,
            "fail_count": b.fail_count,
            "errors": b.errors,
            "imported_at": b.imported_at.isoformat() if b.imported_at else None,
            "status": b.status,
        } for b in batches]


class HealthController(Controller):
    path = "/api"

    @get("/health")
    async def health(self) -> Dict[str, Any]:
        return {"status": "ok", "time": datetime.now().isoformat()}


app = Litestar(
    route_handlers=[
        AuthController,
        WorkOrdersController,
        BatchImportController,
        HealthController,
    ],
    cors_config=cors_config,
    on_startup=[seed_all],
)
