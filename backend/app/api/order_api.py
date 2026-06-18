from datetime import datetime, timedelta
from typing import Optional, List

from litestar import Router, get, post, put, delete, Request
from litestar.controller import Controller
from litestar.di import Provide
from litestar.exceptions import NotAuthorizedException, NotFoundException, PermissionDeniedException
from sqlalchemy import or_, and_, func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_user_role_label, check_role
from app.core.config import (
    ROLE_REGISTRAR,
    ROLE_SUPERVISOR,
    ROLE_MANAGER,
    STATUS_PENDING,
    STATUS_PROCESSING,
    STATUS_CLOSED,
    DEADLINE_DAYS,
    EXCEPTION_TYPES,
    WARNING_NORMAL,
    WARNING_APPROACHING,
    WARNING_OVERDUE,
    ROLE_LABELS,
)
from app.core.utils import compute_warning, user_name, add_audit, allowed_actions
from app.models.models import VerificationOrder, AuditLog, User
from app.schemas.schemas import (
    OrderCreate,
    OrderUpdate,
    OrderAssign,
    OrderProgress,
    OrderSimple,
    OrderDetail,
    AuditLogInfo,
    OrderListResponse,
    DashboardStats,
    BatchActionRequest,
    BatchResult,
)


class OrderController(Controller):
    path = "/orders"
    dependencies = {"db": Provide(get_db)}

    def _build_simple(self, o: VerificationOrder) -> OrderSimple:
        return OrderSimple(
            id=o.id,
            order_no=o.order_no,
            client_name=o.client_name,
            client_account=o.client_account,
            exception_type=o.exception_type,
            status=o.status,
            warning=compute_warning(o.deadline_at, o.status),
            created_at=o.created_at,
            deadline_at=o.deadline_at,
            current_handler_name=user_name(o.current_handler),
            registrar_name=user_name(o.registrar),
            supervisor_name=user_name(o.supervisor),
        )

    def _filter_by_role(self, query, user: User, scope: str):
        role = user.role
        if role == ROLE_REGISTRAR:
            if scope == "my_pending":
                query = query.filter(
                    VerificationOrder.registrar_id == user.id,
                    VerificationOrder.current_handler_id == user.id,
                    VerificationOrder.status == STATUS_PROCESSING,
                )
            elif scope == "my_done":
                query = query.filter(
                    VerificationOrder.registrar_id == user.id,
                    VerificationOrder.status != STATUS_PENDING,
                )
            else:
                query = query.filter(VerificationOrder.registrar_id == user.id)
        elif role == ROLE_SUPERVISOR:
            if scope == "my_pending":
                query = query.filter(
                    VerificationOrder.supervisor_id == user.id,
                    VerificationOrder.current_handler_id == user.id,
                    VerificationOrder.status == STATUS_PROCESSING,
                )
            elif scope == "my_done":
                query = query.filter(
                    VerificationOrder.supervisor_id == user.id,
                    VerificationOrder.status != STATUS_PENDING,
                )
            else:
                query = query.filter(
                    or_(
                        VerificationOrder.supervisor_id == user.id,
                        VerificationOrder.status == STATUS_PENDING,
                    )
                )
        else:
            if scope == "pending":
                query = query.filter(VerificationOrder.status == STATUS_PENDING)
            elif scope == "processing":
                query = query.filter(VerificationOrder.status == STATUS_PROCESSING)
            elif scope == "closed":
                query = query.filter(VerificationOrder.status == STATUS_CLOSED)
        return query

    @get("/exception_types", tags=["交易核查单"])
    async def list_exception_types(self, request: Request) -> dict:
        return {"exception_types": EXCEPTION_TYPES}

    @get("/statuses", tags=["交易核查单"])
    async def list_statuses(self, request: Request) -> dict:
        return {"statuses": [STATUS_PENDING, STATUS_PROCESSING, STATUS_CLOSED]}

    @get("/stats", tags=["交易核查单"])
    async def stats(self, request: Request, db: Session) -> DashboardStats:
        user: User = request.state.current_user
        all_orders = db.query(VerificationOrder).all()
        if user.role == ROLE_REGISTRAR:
            orders = [o for o in all_orders if o.registrar_id == user.id or o.created_by == user.id]
        elif user.role == ROLE_SUPERVISOR:
            orders = [o for o in all_orders if o.supervisor_id == user.id or o.status == STATUS_PENDING or o.registrar is not None]
        else:
            orders = all_orders

        total = len(orders)
        pending = sum(1 for o in orders if o.status == STATUS_PENDING)
        processing = sum(1 for o in orders if o.status == STATUS_PROCESSING)
        closed = sum(1 for o in orders if o.status == STATUS_CLOSED)
        normal = sum(1 for o in orders if compute_warning(o.deadline_at, o.status) == WARNING_NORMAL)
        approaching = sum(1 for o in orders if compute_warning(o.deadline_at, o.status) == WARNING_APPROACHING)
        overdue = sum(1 for o in orders if compute_warning(o.deadline_at, o.status) == WARNING_OVERDUE)
        my_pending = 0
        if user.role == ROLE_REGISTRAR:
            my_pending = sum(
                1 for o in orders
                if o.status == STATUS_PROCESSING
                and o.current_handler_id == user.id
                and not o.supervisor_id
            )
        elif user.role == ROLE_SUPERVISOR:
            my_pending = sum(
                1 for o in orders
                if o.status == STATUS_PROCESSING
                and o.current_handler_id == user.id
                and o.supervisor_id == user.id
                and not o.manager_id
            )
        elif user.role == ROLE_MANAGER:
            my_pending = sum(
                1 for o in orders
                if o.status == STATUS_PROCESSING
                and o.current_handler_id == user.id
                and o.manager_id == user.id
            )

        return DashboardStats(
            total_count=total,
            pending_count=pending,
            processing_count=processing,
            closed_count=closed,
            normal_count=normal,
            approaching_count=approaching,
            overdue_count=overdue,
            my_pending=my_pending,
        )

    @get("/", tags=["交易核查单"])
    async def list_orders(
        self,
        request: Request,
        db: Session,
        scope: str = "all",
        keyword: str = "",
        status: Optional[str] = None,
        exception_type: Optional[str] = None,
        warning: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> OrderListResponse:
        user: User = request.state.current_user
        query = db.query(VerificationOrder)
        query = self._filter_by_role(query, user, scope)

        if keyword:
            kw = f"%{keyword}%"
            query = query.filter(
                or_(
                    VerificationOrder.order_no.ilike(kw),
                    VerificationOrder.client_name.ilike(kw),
                    VerificationOrder.client_account.ilike(kw),
                    VerificationOrder.exception_reason.ilike(kw),
                )
            )
        if status:
            query = query.filter(VerificationOrder.status == status)
        if exception_type:
            query = query.filter(VerificationOrder.exception_type == exception_type)

        all_items = query.order_by(VerificationOrder.created_at.desc()).all()

        if warning:
            all_items = [o for o in all_items if compute_warning(o.deadline_at, o.status) == warning]

        total = len(all_items)
        start = (page - 1) * page_size
        end = start + page_size
        items = all_items[start:end]

        return OrderListResponse(
            total=total,
            items=[self._build_simple(o) for o in items],
        )

    def _build_detail(self, o: VerificationOrder, user: User) -> OrderDetail:
        logs = sorted(o.audit_logs, key=lambda x: x.created_at, reverse=True)
        return OrderDetail(
            id=o.id,
            order_no=o.order_no,
            client_name=o.client_name,
            client_account=o.client_account,
            exception_type=o.exception_type,
            exception_reason=o.exception_reason,
            status=o.status,
            warning=compute_warning(o.deadline_at, o.status),
            evidence=o.evidence,
            registrar_remark=o.registrar_remark or "",
            supervisor_remark=o.supervisor_remark or "",
            manager_remark=o.manager_remark or "",
            version=o.version,
            created_at=o.created_at,
            deadline_at=o.deadline_at,
            updated_at=o.updated_at,
            created_by_name=user_name(o.creator),
            registrar_name=user_name(o.registrar),
            supervisor_name=user_name(o.supervisor),
            manager_name=user_name(o.manager),
            current_handler_name=user_name(o.current_handler),
            current_handler_role=o.current_handler.role if o.current_handler else "",
            can_actions=allowed_actions(o, user),
            audit_logs=[
                AuditLogInfo(
                    id=l.id,
                    order_id=l.order_id,
                    operator_name=l.operator_name,
                    operator_role=l.operator_role,
                    operator_role_label=ROLE_LABELS.get(l.operator_role, l.operator_role),
                    action=l.action,
                    from_status=l.from_status,
                    to_status=l.to_status,
                    remark=l.remark,
                    created_at=l.created_at,
                )
                for l in logs
            ],
        )

    def _get_order_or_404(self, db: Session, order_id: int) -> VerificationOrder:
        o = db.query(VerificationOrder).filter(VerificationOrder.id == order_id).first()
        if not o:
            raise NotFoundException("交易核查单不存在")
        return o

    @get("/{order_id:int}", tags=["交易核查单"])
    async def get_order(self, request: Request, db: Session, order_id: int) -> OrderDetail:
        user: User = request.state.current_user
        o = self._get_order_or_404(db, order_id)

        role = user.role
        if role == ROLE_REGISTRAR and o.registrar_id != user.id and o.created_by != user.id:
            raise PermissionDeniedException("您无权查看该交易核查单")
        if role == ROLE_SUPERVISOR and o.supervisor_id != user.id and o.status != STATUS_PENDING and o.registrar_id is None:
            if o.created_by != user.id:
                raise PermissionDeniedException("您无权查看该交易核查单")

        return self._build_detail(o, user)

    @post("/", tags=["交易核查单"])
    async def create_order(self, request: Request, db: Session, data: OrderCreate) -> OrderDetail:
        user: User = request.state.current_user
        if user.role == ROLE_REGISTRAR:
            raise PermissionDeniedException("理财顾问（登记员）无权限创建交易核查单，仅主管/经理可创建")
        now = datetime.now()
        counter = (db.query(func.count(VerificationOrder.id)).scalar() or 0) + 1
        order_no = f"V{now.year}{counter:03d}"
        order = VerificationOrder(
            order_no=order_no,
            client_name=data.client_name,
            client_account=data.client_account,
            exception_type=data.exception_type,
            exception_reason=data.exception_reason or "",
            evidence=data.evidence or "",
            status=STATUS_PENDING,
            created_by=user.id,
            current_handler_id=None,
            version=1,
            deadline_at=now + timedelta(days=DEADLINE_DAYS),
        )
        db.add(order)
        db.flush()
        add_audit(
            db, order, user,
            action="创建交易核查单",
            from_status="", to_status=STATUS_PENDING,
            remark=f"创建人：{user.full_name}，异常类型：{data.exception_type}",
        )

        if data.registrar_id and user.role in (ROLE_MANAGER, ROLE_SUPERVISOR):
            target = db.query(User).filter(User.id == data.registrar_id, User.role == ROLE_REGISTRAR).first()
            if target:
                order.registrar_id = target.id
                order.current_handler_id = target.id
                order.status = STATUS_PROCESSING
                order.version += 1
                add_audit(
                    db, order, user,
                    action="派发任务",
                    from_status=STATUS_PENDING, to_status=STATUS_PROCESSING,
                    remark=f"派发至理财顾问：{target.full_name}",
                )

        db.commit()
        db.refresh(order)
        return self._build_detail(order, user)

    @put("/{order_id:int}", tags=["交易核查单"])
    async def update_order(self, request: Request, db: Session, order_id: int, data: OrderUpdate) -> OrderDetail:
        user: User = request.state.current_user
        o = db.query(VerificationOrder).filter(VerificationOrder.id == order_id).first()
        if not o:
            raise NotFoundException("交易核查单不存在")

        if o.status == STATUS_CLOSED:
            raise PermissionDeniedException("交易核查单已归档关闭，不可再编辑")

        changed = False
        audit_remark = []

        if user.role in (ROLE_MANAGER, ROLE_SUPERVISOR):
            if data.client_name is not None and data.client_name != o.client_name:
                o.client_name = data.client_name; changed = True; audit_remark.append(f"客户姓名→{data.client_name}")
            if data.client_account is not None and data.client_account != o.client_account:
                o.client_account = data.client_account; changed = True; audit_remark.append(f"资金账号→{data.client_account}")
            if data.exception_type is not None and data.exception_type != o.exception_type:
                o.exception_type = data.exception_type; changed = True; audit_remark.append(f"异常类型→{data.exception_type}")
            if data.exception_reason is not None and data.exception_reason != o.exception_reason:
                o.exception_reason = data.exception_reason; changed = True; audit_remark.append("异常说明已更新")
            if data.evidence is not None and data.evidence != o.evidence:
                o.evidence = data.evidence; changed = True; audit_remark.append("证据材料已更新")

        if user.role == ROLE_REGISTRAR:
            if o.status != STATUS_PROCESSING:
                raise PermissionDeniedException("登记员仅可在处理中状态编辑")
            if o.current_handler_id != user.id:
                raise PermissionDeniedException("当前非您处理，无法编辑")
            if o.registrar_id != user.id:
                raise PermissionDeniedException("您不是该核查单的登记员，无法编辑")
            if data.registrar_remark is not None and data.registrar_remark != o.registrar_remark:
                o.registrar_remark = data.registrar_remark; changed = True; audit_remark.append("理财顾问补正记录已更新")
            if data.evidence is not None and data.evidence != o.evidence:
                o.evidence = data.evidence; changed = True; audit_remark.append("证据材料已补正")

        if user.role == ROLE_SUPERVISOR:
            if o.current_handler_id != user.id or o.supervisor_id != user.id:
                raise PermissionDeniedException("当前非您审核，无法编辑合规意见")
            if data.supervisor_remark is not None and data.supervisor_remark != o.supervisor_remark:
                o.supervisor_remark = data.supervisor_remark; changed = True; audit_remark.append("合规专员审核意见已更新")

        if user.role == ROLE_MANAGER:
            if o.current_handler_id != user.id or o.manager_id != user.id:
                raise PermissionDeniedException("当前非您复核，无法编辑经理意见")
            if data.manager_remark is not None and data.manager_remark != o.manager_remark:
                o.manager_remark = data.manager_remark; changed = True; audit_remark.append("营业部经理复核意见已更新")

        if changed:
            o.version += 1
            o.updated_at = datetime.now()
            add_audit(
                db, o, user,
                action="更新交易核查单",
                from_status=o.status, to_status=o.status,
                remark="；".join(audit_remark) if audit_remark else "更新基础信息",
            )
            db.commit()
            db.refresh(o)
        return self._build_detail(o, user)

    @post("/{order_id:int}/assign", tags=["交易核查单"])
    async def assign_order(self, request: Request, db: Session, order_id: int, data: OrderAssign) -> OrderDetail:
        user: User = request.state.current_user
        check_role(user, (ROLE_MANAGER, ROLE_SUPERVISOR))
        o = db.query(VerificationOrder).filter(VerificationOrder.id == order_id).first()
        if not o:
            raise NotFoundException("交易核查单不存在")
        if o.status != STATUS_PENDING:
            raise PermissionDeniedException(f"当前状态为「{o.status}」，仅「待派发」状态可派发任务")
        target = db.query(User).filter(User.id == data.registrar_id, User.role == ROLE_REGISTRAR).first()
        if not target:
            raise NotFoundException("目标理财顾问不存在")
        from_status = o.status
        o.registrar_id = target.id
        o.current_handler_id = target.id
        o.status = STATUS_PROCESSING
        o.version += 1
        add_audit(
            db, o, user,
            action="派发任务",
            from_status=from_status, to_status=o.status,
            remark=f"派发至理财顾问：{target.full_name}，责任人：{target.full_name}",
        )
        db.commit()
        db.refresh(o)
        return self._build_detail(o, user)

    @post("/{order_id:int}/submit-supervisor", tags=["交易核查单"])
    async def submit_to_supervisor(self, request: Request, db: Session, order_id: int, data: OrderProgress) -> OrderDetail:
        user: User = request.state.current_user
        check_role(user, (ROLE_REGISTRAR,))
        o = db.query(VerificationOrder).filter(VerificationOrder.id == order_id).first()
        if not o:
            raise NotFoundException("交易核查单不存在")
        if o.status != STATUS_PROCESSING:
            raise PermissionDeniedException(f"当前状态为「{o.status}」，仅「处理中」可提交审核")
        if o.current_handler_id != user.id:
            raise PermissionDeniedException("当前非您处理，无法提交合规审核")
        if o.registrar_id != user.id:
            raise PermissionDeniedException("您不是该核查单的登记员，无法提交")
        if o.supervisor_id:
            raise PermissionDeniedException("该核查单已提交合规审核，请勿重复提交")
        if not o.registrar_remark and not data.remark:
            raise PermissionDeniedException("提交合规审核前，请先填写补正记录或备注说明")
        supervisors = db.query(User).filter(User.role == ROLE_SUPERVISOR).all()
        if not supervisors:
            raise NotFoundException("暂无合规专员，请联系管理员")
        target = supervisors[0]
        if data.remark:
            o.registrar_remark = (o.registrar_remark or "") + ("\n" if o.registrar_remark else "") + data.remark
        o.supervisor_id = target.id
        o.current_handler_id = target.id
        o.version += 1
        o.updated_at = datetime.now()
        add_audit(
            db, o, user,
            action="提交合规审核",
            from_status=STATUS_PROCESSING, to_status=STATUS_PROCESSING,
            remark=f"提交给合规专员：{target.full_name}，责任人变更为：{target.full_name}" + (f"，备注：{data.remark}" if data.remark else ""),
        )
        db.commit()
        db.refresh(o)
        return self._build_detail(o, user)

    @post("/{order_id:int}/reject-registrar", tags=["交易核查单"])
    async def reject_to_registrar(self, request: Request, db: Session, order_id: int, data: OrderProgress) -> OrderDetail:
        user: User = request.state.current_user
        check_role(user, (ROLE_SUPERVISOR,))
        o = db.query(VerificationOrder).filter(VerificationOrder.id == order_id).first()
        if not o:
            raise NotFoundException("交易核查单不存在")
        if o.status != STATUS_PROCESSING:
            raise PermissionDeniedException(f"当前状态为「{o.status}」，仅「处理中」可退回")
        if o.current_handler_id != user.id or o.supervisor_id != user.id:
            raise PermissionDeniedException("当前非您审核，无法退回理财顾问")
        if not o.registrar_id:
            raise PermissionDeniedException("没有可退回的理财顾问，该核查单尚未派发登记员")
        if not data.remark:
            raise PermissionDeniedException("退回理财顾问时必须填写退回原因")
        o.supervisor_remark = (o.supervisor_remark or "") + ("\n" if o.supervisor_remark else "") + "[退回]" + data.remark
        target_id = o.registrar_id
        o.supervisor_id = None
        o.manager_id = None
        o.current_handler_id = target_id
        o.version += 1
        o.updated_at = datetime.now()
        registrar_name = user_name(o.registrar)
        add_audit(
            db, o, user,
            action="退回理财顾问补正",
            from_status=STATUS_PROCESSING, to_status=STATUS_PROCESSING,
            remark=f"退回登记员：{registrar_name}，原因：{data.remark}，责任人变更为：{registrar_name}",
        )
        db.commit()
        db.refresh(o)
        return self._build_detail(o, user)

    @post("/{order_id:int}/submit-manager", tags=["交易核查单"])
    async def submit_to_manager(self, request: Request, db: Session, order_id: int, data: OrderProgress) -> OrderDetail:
        user: User = request.state.current_user
        check_role(user, (ROLE_SUPERVISOR,))
        o = db.query(VerificationOrder).filter(VerificationOrder.id == order_id).first()
        if not o:
            raise NotFoundException("交易核查单不存在")
        if o.status != STATUS_PROCESSING:
            raise PermissionDeniedException(f"当前状态为「{o.status}」，仅「处理中」可提交经理复核")
        if o.current_handler_id != user.id or o.supervisor_id != user.id:
            raise PermissionDeniedException("当前非您审核，无法提交营业部经理复核")
        if o.manager_id:
            raise PermissionDeniedException("该核查单已提交经理复核，请勿重复提交")
        if not o.supervisor_remark and not data.remark:
            raise PermissionDeniedException("提交经理复核前，请先填写审核意见或备注说明")
        managers = db.query(User).filter(User.role == ROLE_MANAGER).all()
        if not managers:
            raise NotFoundException("暂无营业部经理，请联系管理员")
        target = managers[0]
        if data.remark:
            o.supervisor_remark = (o.supervisor_remark or "") + ("\n" if o.supervisor_remark else "") + data.remark
        o.manager_id = target.id
        o.current_handler_id = target.id
        o.version += 1
        o.updated_at = datetime.now()
        add_audit(
            db, o, user,
            action="提交经理复核",
            from_status=STATUS_PROCESSING, to_status=STATUS_PROCESSING,
            remark=f"提交给营业部经理：{target.full_name}，责任人变更为：{target.full_name}" + (f"，备注：{data.remark}" if data.remark else ""),
        )
        db.commit()
        db.refresh(o)
        return self._build_detail(o, user)

    @post("/{order_id:int}/reject-supervisor", tags=["交易核查单"])
    async def reject_to_supervisor(self, request: Request, db: Session, order_id: int, data: OrderProgress) -> OrderDetail:
        user: User = request.state.current_user
        check_role(user, (ROLE_MANAGER,))
        o = db.query(VerificationOrder).filter(VerificationOrder.id == order_id).first()
        if not o:
            raise NotFoundException("交易核查单不存在")
        if o.status != STATUS_PROCESSING:
            raise PermissionDeniedException(f"当前状态为「{o.status}」，仅「处理中」可退回")
        if o.current_handler_id != user.id or o.manager_id != user.id:
            raise PermissionDeniedException("当前非您复核，无法退回合规专员")
        if not o.supervisor_id:
            raise PermissionDeniedException("没有可退回的合规专员，该核查单尚未分配合规审核")
        if not data.remark:
            raise PermissionDeniedException("退回合规专员时必须填写退回原因")
        o.manager_remark = (o.manager_remark or "") + ("\n" if o.manager_remark else "") + "[退回]" + data.remark
        target_id = o.supervisor_id
        o.manager_id = None
        o.current_handler_id = target_id
        o.version += 1
        o.updated_at = datetime.now()
        supervisor_name = user_name(o.supervisor)
        add_audit(
            db, o, user,
            action="退回合规专员",
            from_status=STATUS_PROCESSING, to_status=STATUS_PROCESSING,
            remark=f"退回合规专员：{supervisor_name}，原因：{data.remark}，责任人变更为：{supervisor_name}",
        )
        db.commit()
        db.refresh(o)
        return self._build_detail(o, user)

    @post("/{order_id:int}/archive", tags=["交易核查单"])
    async def archive_order(self, request: Request, db: Session, order_id: int, data: OrderProgress) -> OrderDetail:
        user: User = request.state.current_user
        check_role(user, (ROLE_MANAGER,))
        o = db.query(VerificationOrder).filter(VerificationOrder.id == order_id).first()
        if not o:
            raise NotFoundException("交易核查单不存在")
        if o.status != STATUS_PROCESSING:
            raise PermissionDeniedException(f"当前状态为「{o.status}」，仅「处理中」可归档")
        if o.current_handler_id != user.id or o.manager_id != user.id:
            raise PermissionDeniedException("当前非您复核，无法归档")
        if not o.registrar_remark:
            raise PermissionDeniedException("登记员尚未填写补正记录，不可归档")
        if not o.supervisor_remark:
            raise PermissionDeniedException("合规专员尚未填写审核意见，不可归档")
        if data.remark:
            o.manager_remark = (o.manager_remark or "") + ("\n" if o.manager_remark else "") + data.remark
        from_status = o.status
        o.status = STATUS_CLOSED
        o.current_handler_id = None
        o.version += 1
        o.updated_at = datetime.now()
        add_audit(
            db, o, user,
            action="复核归档",
            from_status=from_status, to_status=STATUS_CLOSED,
            remark="核查完整，予以归档关闭。" + (f"备注：{data.remark}" if data.remark else ""),
        )
        db.commit()
        db.refresh(o)
        return self._build_detail(o, user)

    @post("/batch", tags=["交易核查单"])
    async def batch_action(self, request: Request, db: Session, data: BatchActionRequest) -> BatchResult:
        user: User = request.state.current_user
        success = 0
        failed = 0
        failed_items = []
        for oid in data.ids:
            try:
                o = db.query(VerificationOrder).filter(VerificationOrder.id == oid).first()
                if not o:
                    failed += 1
                    failed_items.append({"id": oid, "reason": "不存在"})
                    continue
                if data.action == "assign" and user.role in (ROLE_MANAGER, ROLE_SUPERVISOR):
                    if o.status != STATUS_PENDING:
                        raise PermissionDeniedException(f"状态为「{o.status}」，非待派发不可派发")
                    if not data.target_id:
                        raise PermissionDeniedException("未指定理财顾问")
                    target = db.query(User).filter(User.id == data.target_id, User.role == ROLE_REGISTRAR).first()
                    if not target:
                        raise NotFoundException("理财顾问不存在")
                    from_status = o.status
                    o.registrar_id = target.id
                    o.current_handler_id = target.id
                    o.status = STATUS_PROCESSING
                    o.version += 1
                    add_audit(db, o, user, action="批量派发", from_status=from_status, to_status=STATUS_PROCESSING,
                              remark=f"派发至{target.full_name}，责任人：{target.full_name}" + (f"，{data.remark}" if data.remark else ""))
                elif data.action == "archive" and user.role == ROLE_MANAGER:
                    if o.status != STATUS_PROCESSING:
                        raise PermissionDeniedException(f"状态为「{o.status}」，不可归档")
                    if o.manager_id != user.id or o.current_handler_id != user.id:
                        raise PermissionDeniedException("非您复核的核查单不可归档")
                    if not o.registrar_remark or not o.supervisor_remark:
                        raise PermissionDeniedException("登记员/合规专员记录不完整，不可归档")
                    from_status = o.status
                    o.status = STATUS_CLOSED
                    o.current_handler_id = None
                    o.version += 1
                    add_audit(db, o, user, action="批量归档", from_status=from_status, to_status=STATUS_CLOSED,
                              remark=data.remark or "批量复核归档")
                else:
                    raise PermissionDeniedException("不支持的批量操作或权限不足")
                success += 1
            except Exception as e:
                failed += 1
                failed_items.append({"id": oid, "reason": str(e)})
        db.commit()
        return BatchResult(success=success, failed=failed, failed_items=failed_items)

    @get("/{order_id:int}/audit", tags=["交易核查单"])
    async def get_audit_logs(self, request: Request, db: Session, order_id: int) -> List[AuditLogInfo]:
        user: User = request.state.current_user
        o = db.query(VerificationOrder).filter(VerificationOrder.id == order_id).first()
        if not o:
            raise NotFoundException("交易核查单不存在")
        logs = db.query(AuditLog).filter(AuditLog.order_id == order_id).order_by(AuditLog.created_at.desc()).all()
        return [
            AuditLogInfo(
                id=l.id,
                order_id=l.order_id,
                operator_name=l.operator_name,
                operator_role=l.operator_role,
                operator_role_label=ROLE_LABELS.get(l.operator_role, l.operator_role),
                action=l.action,
                from_status=l.from_status,
                to_status=l.to_status,
                remark=l.remark,
                created_at=l.created_at,
            )
            for l in logs
        ]


order_router = Router(path="/api", route_handlers=[OrderController])
