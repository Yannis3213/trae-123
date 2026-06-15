from ninja import NinjaAPI
from django.shortcuts import get_object_or_404
from django.contrib.auth.models import User
from django.http import HttpRequest
from typing import Optional
from .models import FeedingRecord, FeedingAttachment, StateTransition, AuditNote
from .schemas import (
    FeedingRecordIn,
    FeedingRecordOut,
    FeedingRecordUpdate,
    FeedingRecordListOut,
    AttachmentIn,
    AttachmentOut,
    AuditNoteIn,
    AuditNoteOut,
    TransitionRequest,
    TransitionResult,
    UserInfo,
    ErrorResponse,
)

api = NinjaAPI(title="水产养殖基地-月底集中处理投喂记录系统", version="1.0.0")

STATUS_MAP = {
    "draft": "草稿",
    "pending_review": "待复核",
    "archived": "已归档",
}

CATEGORY_MAP = {
    "smooth": "顺利",
    "shortage": "缺料",
    "overtime": "超时",
    "returned": "退回补正",
    "conflict": "状态冲突",
}

ROLE_MAP = {
    "pond_manager": "塘口管理员",
    "water_engineer": "水质工程师",
    "base_director": "基地负责人",
}

ROLE_USER_MAP = {
    "pond_manager": "zhangwei",
    "water_engineer": "lishui",
    "base_director": "wangchang",
}

VALID_TRANSITIONS = {
    FeedingRecord.STATUS_DRAFT: {
        "next_status": FeedingRecord.STATUS_PENDING_REVIEW,
        "allowed_role": FeedingRecord.ROLE_POND_MANAGER,
        "next_handler_role": FeedingRecord.ROLE_WATER_ENGINEER,
    },
    FeedingRecord.STATUS_PENDING_REVIEW: {
        "next_status": FeedingRecord.STATUS_ARCHIVED,
        "allowed_role": FeedingRecord.ROLE_WATER_ENGINEER,
        "next_handler_role": FeedingRecord.ROLE_BASE_DIRECTOR,
    },
}

VALID_RETURN_TRANSITIONS = {
    FeedingRecord.STATUS_PENDING_REVIEW: {
        "return_status": FeedingRecord.STATUS_DRAFT,
        "allowed_role": FeedingRecord.ROLE_WATER_ENGINEER,
        "next_handler_role": FeedingRecord.ROLE_POND_MANAGER,
    },
}


def _get_role(user: User) -> str:
    profile = getattr(user, "feeding_role", None)
    if profile:
        return profile
    for role, username in ROLE_USER_MAP.items():
        if user.username == username:
            return role
    return "pond_manager"


def _enrich_record(record: FeedingRecord) -> dict:
    transitions = []
    for t in record.transitions.all():
        transitions.append({
            "id": t.id,
            "from_status": t.from_status,
            "to_status": t.to_status,
            "handler_role": t.handler_role,
            "handler_role_display": ROLE_MAP.get(t.handler_role, t.handler_role),
            "handler_name": t.handler.username if t.handler else None,
            "note": t.note,
            "created_at": t.created_at,
        })

    attachments = []
    for a in record.attachments.all():
        attachments.append({
            "id": a.id,
            "file_name": a.file_name,
            "file_type": a.file_type,
            "uploaded_by_name": a.uploaded_by.username if a.uploaded_by else None,
            "uploaded_at": a.uploaded_at,
        })

    audit_notes = []
    for n in record.audit_notes.all():
        audit_notes.append({
            "id": n.id,
            "role": n.role,
            "role_display": ROLE_MAP.get(n.role, n.role),
            "author_name": n.author.username if n.author else None,
            "content": n.content,
            "created_at": n.created_at,
        })

    return {
        "id": record.id,
        "pond_name": record.pond_name,
        "feeding_date": record.feeding_date,
        "feed_type": record.feed_type,
        "feed_quantity": float(record.feed_quantity),
        "status": record.status,
        "status_display": STATUS_MAP.get(record.status, record.status),
        "category": record.category,
        "category_display": CATEGORY_MAP.get(record.category, record.category),
        "current_handler_role": record.current_handler_role,
        "current_handler_role_display": ROLE_MAP.get(record.current_handler_role, record.current_handler_role),
        "current_handler_name": record.current_handler.username if record.current_handler else None,
        "is_urgent": record.is_urgent,
        "is_overdue": record.is_overdue,
        "version": record.version,
        "feeding_plan_summary": record.feeding_plan_summary,
        "execution_summary": record.execution_summary,
        "material_summary": record.material_summary,
        "created_by_name": record.created_by.username if record.created_by else None,
        "created_at": record.created_at,
        "updated_at": record.updated_at,
        "attachments": attachments,
        "transitions": transitions,
        "audit_notes": audit_notes,
    }


def _check_permission(record: FeedingRecord, user: User, action: str) -> tuple[bool, str, str]:
    role = _get_role(user)
    transition_config = VALID_TRANSITIONS.get(record.status)

    if action == "submit":
        if not transition_config:
            return False, "INVALID_STATUS", f"当前状态[{STATUS_MAP.get(record.status, record.status)}]不允许提交处理"
        if role != transition_config["allowed_role"]:
            return False, "ROLE_MISMATCH", f"当前角色[{ROLE_MAP.get(role, role)}]无权处理此状态[{STATUS_MAP.get(record.status, record.status)}]的记录，需要[{ROLE_MAP.get(transition_config['allowed_role'], transition_config['allowed_role'])}]"
        if record.status == FeedingRecord.STATUS_DRAFT:
            has_attachment = record.attachments.exists()
            if not has_attachment:
                return False, "MISSING_ATTACHMENT", "草稿状态提交时必须上传至少一个附件"
        return True, "", ""

    elif action == "return":
        return_config = VALID_RETURN_TRANSITIONS.get(record.status)
        if not return_config:
            return False, "INVALID_STATUS", f"当前状态[{STATUS_MAP.get(record.status, record.status)}]不允许退回"
        if role != return_config["allowed_role"]:
            return False, "ROLE_MISMATCH", f"当前角色[{ROLE_MAP.get(role, role)}]无权退回此状态[{STATUS_MAP.get(record.status, record.status)}]的记录"
        return True, "", ""

    elif action == "archive_confirm":
        if record.status != FeedingRecord.STATUS_ARCHIVED:
            return False, "INVALID_STATUS", "只有已归档状态可以确认"
        if role != FeedingRecord.ROLE_BASE_DIRECTOR:
            return False, "ROLE_MISMATCH", "只有基地负责人可以确认归档"
        return True, "", ""

    return False, "UNKNOWN_ACTION", f"未知操作: {action}"


@api.get("/me", response=UserInfo)
def get_current_user(request: HttpRequest):
    user = request.user
    if not user.is_authenticated:
        user = User.objects.filter(username="zhangwei").first()
    role = _get_role(user)
    return UserInfo(
        id=user.id,
        username=user.username,
        role=role,
        role_display=ROLE_MAP.get(role, role),
    )


@api.get("/records", response=FeedingRecordListOut)
def list_records(request: HttpRequest, status: Optional[str] = None, category: Optional[str] = None):
    qs = FeedingRecord.objects.all()
    if status:
        qs = qs.filter(status=status)
    if category:
        qs = qs.filter(category=category)
    records = [r for r in qs.prefetch_related("attachments", "transitions", "audit_notes", "current_handler", "created_by")]
    items = [_enrich_record(r) for r in records]
    return FeedingRecordListOut(
        items=items,
        total=len(items),
        urgent_count=sum(1 for r in records if r.is_urgent),
        overdue_count=sum(1 for r in records if r.is_overdue),
    )


@api.get("/records/{record_id}", response=FeedingRecordOut)
def get_record(request: HttpRequest, record_id: int):
    record = get_object_or_404(FeedingRecord, pk=record_id)
    return _enrich_record(record)


@api.post("/records", response=FeedingRecordOut)
def create_record(request: HttpRequest, payload: FeedingRecordIn):
    user = request.user
    if not user.is_authenticated:
        user = User.objects.filter(username="zhangwei").first()
    role = _get_role(user)
    record = FeedingRecord.objects.create(
        pond_name=payload.pond_name,
        feeding_date=payload.feeding_date,
        feed_type=payload.feed_type,
        feed_quantity=payload.feed_quantity,
        category=payload.category,
        current_handler_role=role,
        current_handler=user,
        feeding_plan_summary=payload.feeding_plan_summary,
        execution_summary=payload.execution_summary,
        material_summary=payload.material_summary,
        is_urgent=payload.is_urgent,
        is_overdue=payload.is_overdue,
        created_by=user,
    )
    return _enrich_record(record)


@api.put("/records/{record_id}", response=FeedingRecordOut)
def update_record(request: HttpRequest, record_id: int, payload: FeedingRecordUpdate):
    user = request.user
    if not user.is_authenticated:
        user = User.objects.filter(username="zhangwei").first()
    record = get_object_or_404(FeedingRecord, pk=record_id)
    role = _get_role(user)

    if record.status != FeedingRecord.STATUS_DRAFT:
        allowed = False
        if record.status == FeedingRecord.STATUS_PENDING_REVIEW and record.category == FeedingRecord.CATEGORY_RETURNED:
            if role == FeedingRecord.ROLE_POND_MANAGER:
                allowed = True
        if not allowed:
            return _enrich_record(record)

    update_data = payload.dict(exclude_unset=True)
    for key, value in update_data.items():
        setattr(record, key, value)
    record.version += 1
    record.save()
    return _enrich_record(record)


@api.post("/records/{record_id}/submit", response=TransitionResult)
def submit_record(request: HttpRequest, record_id: int, payload: TransitionRequest):
    user = request.user
    if not user.is_authenticated:
        user = User.objects.filter(username="zhangwei").first()
    record = get_object_or_404(FeedingRecord, pk=record_id)
    role = _get_role(user)

    ok, error_code, error_msg = _check_permission(record, user, "submit")
    if not ok:
        AuditNote.objects.create(
            record=record,
            role=role,
            author=user,
            content=f"[权限校验失败] {error_msg}",
        )
        return TransitionResult(success=False, error=error_msg, error_code=error_code)

    transition_config = VALID_TRANSITIONS[record.status]
    old_status = record.status
    new_status = transition_config["next_status"]

    StateTransition.objects.create(
        record=record,
        from_status=old_status,
        to_status=new_status,
        handler_role=role,
        handler=user,
        note=payload.note,
    )

    record.status = new_status
    record.current_handler_role = transition_config["next_handler_role"]
    next_user = User.objects.filter(username=ROLE_USER_MAP.get(transition_config["next_handler_role"], "")).first()
    record.current_handler = next_user
    record.version += 1
    record.save()

    if payload.note:
        AuditNote.objects.create(
            record=record,
            role=role,
            author=user,
            content=payload.note,
        )

    return TransitionResult(success=True, record=_enrich_record(record))


@api.post("/records/{record_id}/return", response=TransitionResult)
def return_record(request: HttpRequest, record_id: int, payload: TransitionRequest):
    user = request.user
    if not user.is_authenticated:
        user = User.objects.filter(username="lishui").first()
    record = get_object_or_404(FeedingRecord, pk=record_id)
    role = _get_role(user)

    ok, error_code, error_msg = _check_permission(record, user, "return")
    if not ok:
        AuditNote.objects.create(
            record=record,
            role=role,
            author=user,
            content=f"[退回校验失败] {error_msg}",
        )
        return TransitionResult(success=False, error=error_msg, error_code=error_code)

    return_config = VALID_RETURN_TRANSITIONS[record.status]
    old_status = record.status
    new_status = return_config["return_status"]

    StateTransition.objects.create(
        record=record,
        from_status=old_status,
        to_status=new_status,
        handler_role=role,
        handler=user,
        note=f"[退回补正] {payload.note}",
    )

    record.status = new_status
    record.category = FeedingRecord.CATEGORY_RETURNED
    record.current_handler_role = return_config["next_handler_role"]
    next_user = User.objects.filter(username=ROLE_USER_MAP.get(return_config["next_handler_role"], "")).first()
    record.current_handler = next_user
    record.version += 1
    record.save()

    AuditNote.objects.create(
        record=record,
        role=role,
        author=user,
        content=f"[退回补正] {payload.note}",
    )

    return TransitionResult(success=True, record=_enrich_record(record))


@api.post("/records/{record_id}/archive-confirm", response=TransitionResult)
def archive_confirm(request: HttpRequest, record_id: int, payload: TransitionRequest):
    user = request.user
    if not user.is_authenticated:
        user = User.objects.filter(username="wangchang").first()
    record = get_object_or_404(FeedingRecord, pk=record_id)
    role = _get_role(user)

    ok, error_code, error_msg = _check_permission(record, user, "archive_confirm")
    if not ok:
        return TransitionResult(success=False, error=error_msg, error_code=error_code)

    AuditNote.objects.create(
        record=record,
        role=role,
        author=user,
        content=f"[基地负责人确认归档] {payload.note}",
    )
    record.version += 1
    record.save()

    return TransitionResult(success=True, record=_enrich_record(record))


@api.post("/records/{record_id}/attachments", response=AttachmentOut)
def add_attachment(request: HttpRequest, record_id: int, payload: AttachmentIn):
    user = request.user
    if not user.is_authenticated:
        user = User.objects.filter(username="zhangwei").first()
    record = get_object_or_404(FeedingRecord, pk=record_id)
    attachment = FeedingAttachment.objects.create(
        record=record,
        file_name=payload.file_name,
        file_type=payload.file_type,
        file_content=payload.file_content,
        uploaded_by=user,
    )
    return {
        "id": attachment.id,
        "file_name": attachment.file_name,
        "file_type": attachment.file_type,
        "uploaded_by_name": user.username,
        "uploaded_at": attachment.uploaded_at,
    }


@api.post("/records/{record_id}/audit-notes", response=AuditNoteOut)
def add_audit_note(request: HttpRequest, record_id: int, payload: AuditNoteIn):
    user = request.user
    if not user.is_authenticated:
        user = User.objects.filter(username="zhangwei").first()
    record = get_object_or_404(FeedingRecord, pk=record_id)
    role = _get_role(user)
    note = AuditNote.objects.create(
        record=record,
        role=role,
        author=user,
        content=payload.content,
    )
    return {
        "id": note.id,
        "role": note.role,
        "role_display": ROLE_MAP.get(note.role, note.role),
        "author_name": user.username,
        "content": note.content,
        "created_at": note.created_at,
    }


@api.get("/seed", response=dict)
def seed_data(request: HttpRequest):
    users_created = []
    for username, role in ROLE_USER_MAP.items():
        user, created = User.objects.get_or_create(
            username=username,
            defaults={"first_name": ROLE_MAP.get(role, username)},
        )
        if created:
            user.set_password("admin123")
            user.save()
        users_created.append({"username": username, "role": role, "created": created})

    if FeedingRecord.objects.count() > 0:
        return {"message": "数据已存在，跳过种子", "users": users_created}

    pond_manager = User.objects.get(username="zhangwei")
    water_engineer = User.objects.get(username="lishui")
    base_director = User.objects.get(username="wangchang")

    seed_records = [
        {
            "pond_name": "1号塘",
            "feeding_date": "2026-06-15",
            "feed_type": "配合饲料A",
            "feed_quantity": 150.00,
            "category": "smooth",
            "status": "draft",
            "current_handler_role": "pond_manager",
            "current_handler": pond_manager,
            "is_urgent": False,
            "is_overdue": False,
            "feeding_plan_summary": "按计划投喂配合饲料A，总量150kg",
            "execution_summary": "实际投喂完成率100%",
            "material_summary": "用料核算：150kg配合饲料A，成本约4500元",
            "created_by": pond_manager,
        },
        {
            "pond_name": "2号塘",
            "feeding_date": "2026-06-14",
            "feed_type": "配合饲料B",
            "feed_quantity": 200.00,
            "category": "shortage",
            "status": "pending_review",
            "current_handler_role": "water_engineer",
            "current_handler": water_engineer,
            "is_urgent": True,
            "is_overdue": False,
            "feeding_plan_summary": "计划投喂配合饲料B 250kg，因库存不足调整为200kg",
            "execution_summary": "缺料50kg，已申请补货",
            "material_summary": "用料核算：200kg配合饲料B，缺口50kg待补",
            "created_by": pond_manager,
        },
        {
            "pond_name": "3号塘",
            "feeding_date": "2026-06-13",
            "feed_type": "鲜活饵料",
            "feed_quantity": 80.00,
            "category": "overtime",
            "status": "pending_review",
            "current_handler_role": "water_engineer",
            "current_handler": water_engineer,
            "is_urgent": False,
            "is_overdue": True,
            "feeding_plan_summary": "计划下午2点投喂鲜活饵料80kg",
            "execution_summary": "因设备故障延迟至下午5点投喂，超时3小时",
            "material_summary": "用料核算：80kg鲜活饵料，成本约6400元",
            "created_by": pond_manager,
        },
        {
            "pond_name": "4号塘",
            "feeding_date": "2026-06-12",
            "feed_type": "配合饲料C",
            "feed_quantity": 120.00,
            "category": "returned",
            "status": "draft",
            "current_handler_role": "pond_manager",
            "current_handler": pond_manager,
            "is_urgent": True,
            "is_overdue": False,
            "feeding_plan_summary": "投喂计划已退回，需补正后重新提交",
            "execution_summary": "水质工程师退回：投喂量与水质监测数据不符",
            "material_summary": "用料核算：待补正",
            "created_by": pond_manager,
        },
        {
            "pond_name": "5号塘",
            "feeding_date": "2026-06-11",
            "feed_type": "配合饲料A",
            "feed_quantity": 180.00,
            "category": "conflict",
            "status": "archived",
            "current_handler_role": "base_director",
            "current_handler": base_director,
            "is_urgent": False,
            "is_overdue": False,
            "feeding_plan_summary": "计划投喂配合饲料A 180kg",
            "execution_summary": "系统并发操作导致状态冲突，已手动修复",
            "material_summary": "用料核算：180kg配合饲料A，成本约5400元",
            "created_by": pond_manager,
        },
    ]

    created_records = []
    for data in seed_records:
        record = FeedingRecord.objects.create(**data)
        FeedingAttachment.objects.create(
            record=record,
            file_name=f"投喂记录_{record.pond_name}_{record.feeding_date}.pdf",
            file_type="application/pdf",
            file_content="",
            uploaded_by=pond_manager,
        )
        created_records.append({"id": record.id, "pond_name": record.pond_name, "category": record.category})

    for record_data in seed_records[:2]:
        record = FeedingRecord.objects.get(pond_name=record_data["pond_name"], feeding_date=record_data["feeding_date"])
        if record_data["status"] == "pending_review":
            StateTransition.objects.create(
                record=record,
                from_status="draft",
                to_status="pending_review",
                handler_role="pond_manager",
                handler=pond_manager,
                note="塘口管理员提交处理",
            )

    conflict_record = FeedingRecord.objects.get(pond_name="5号塘", feeding_date="2026-06-11")
    StateTransition.objects.create(
        record=conflict_record,
        from_status="draft",
        to_status="pending_review",
        handler_role="pond_manager",
        handler=pond_manager,
        note="塘口管理员提交处理",
    )
    StateTransition.objects.create(
        record=conflict_record,
        from_status="pending_review",
        to_status="archived",
        handler_role="water_engineer",
        handler=water_engineer,
        note="水质工程师复核通过",
    )
    AuditNote.objects.create(
        record=conflict_record,
        role="base_director",
        author=base_director,
        content="基地负责人确认归档，状态冲突已修复",
    )

    return {"message": "种子数据创建成功", "users": users_created, "records": created_records}
