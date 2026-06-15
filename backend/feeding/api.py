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

VALID_SUBMIT = {
    FeedingRecord.STATUS_DRAFT: {
        "next_status": FeedingRecord.STATUS_PENDING_REVIEW,
        "allowed_role": FeedingRecord.ROLE_POND_MANAGER,
        "next_handler_role": FeedingRecord.ROLE_WATER_ENGINEER,
        "label": "塘口管理员提交处理",
    },
    FeedingRecord.STATUS_PENDING_REVIEW: {
        "next_status": FeedingRecord.STATUS_ARCHIVED,
        "allowed_role": FeedingRecord.ROLE_WATER_ENGINEER,
        "next_handler_role": FeedingRecord.ROLE_BASE_DIRECTOR,
        "label": "水质工程师复核通过",
    },
}

VALID_RETURN = {
    FeedingRecord.STATUS_PENDING_REVIEW: {
        "return_status": FeedingRecord.STATUS_DRAFT,
        "allowed_role": FeedingRecord.ROLE_WATER_ENGINEER,
        "next_handler_role": FeedingRecord.ROLE_POND_MANAGER,
        "label": "水质工程师退回补正",
    },
}

VALID_ARCHIVE_CONFIRM = {
    "allowed_role": FeedingRecord.ROLE_BASE_DIRECTOR,
    "label": "基地负责人终审确认",
}


def _resolve_role(request: HttpRequest) -> tuple[str, User]:
    role = request.headers.get("X-Role", "")
    if role not in ROLE_MAP:
        role = "pond_manager"
    username = ROLE_USER_MAP.get(role, "zhangwei")
    user, _ = User.objects.get_or_create(username=username, defaults={"first_name": ROLE_MAP.get(role, "")})
    return role, user


def _enrich_record(record: FeedingRecord) -> dict:
    transitions = []
    for t in record.transitions.all().order_by("created_at"):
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
    for n in record.audit_notes.all().order_by("created_at"):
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


def _check_submit(record: FeedingRecord, role: str) -> tuple[bool, str, str]:
    config = VALID_SUBMIT.get(record.status)
    if not config:
        return False, "INVALID_STATUS", f"当前状态[{STATUS_MAP.get(record.status, record.status)}]不允许提交处理"
    if role != config["allowed_role"]:
        return False, "ROLE_MISMATCH", f"当前角色[{ROLE_MAP.get(role, role)}]无权处理此状态[{STATUS_MAP.get(record.status, record.status)}]的记录，需要[{ROLE_MAP.get(config['allowed_role'], config['allowed_role'])}]"
    if record.status == FeedingRecord.STATUS_DRAFT:
        if not record.attachments.exists():
            return False, "MISSING_ATTACHMENT", "草稿状态提交时必须上传至少一个附件"
    return True, "", ""


def _check_return(record: FeedingRecord, role: str) -> tuple[bool, str, str]:
    config = VALID_RETURN.get(record.status)
    if not config:
        return False, "INVALID_STATUS", f"当前状态[{STATUS_MAP.get(record.status, record.status)}]不允许退回"
    if role != config["allowed_role"]:
        return False, "ROLE_MISMATCH", f"当前角色[{ROLE_MAP.get(role, role)}]无权退回此状态[{STATUS_MAP.get(record.status, record.status)}]的记录，需要[{ROLE_MAP.get(config['allowed_role'], config['allowed_role'])}]"
    return True, "", ""


def _check_archive_confirm(record: FeedingRecord, role: str) -> tuple[bool, str, str]:
    if record.status != FeedingRecord.STATUS_ARCHIVED:
        return False, "INVALID_STATUS", f"当前状态[{STATUS_MAP.get(record.status, record.status)}]不是已归档，无法终审确认"
    if role != VALID_ARCHIVE_CONFIRM["allowed_role"]:
        return False, "ROLE_MISMATCH", f"当前角色[{ROLE_MAP.get(role, role)}]无权终审确认，需要[{ROLE_MAP.get(VALID_ARCHIVE_CONFIRM['allowed_role'], VALID_ARCHIVE_CONFIRM['allowed_role'])}]"
    return True, "", ""


@api.get("/me", response=UserInfo)
def get_current_user(request: HttpRequest):
    role, user = _resolve_role(request)
    return UserInfo(
        id=user.id,
        username=user.username,
        role=role,
        role_display=ROLE_MAP.get(role, role),
    )


@api.get("/roles", response=list[dict])
def list_roles(request: HttpRequest):
    return [{"role": r, "label": l, "username": ROLE_USER_MAP[r]} for r, l in ROLE_MAP.items()]


@api.get("/records", response=FeedingRecordListOut)
def list_records(request: HttpRequest, status: Optional[str] = None, category: Optional[str] = None):
    qs = FeedingRecord.objects.all()
    if status:
        qs = qs.filter(status=status)
    if category:
        qs = qs.filter(category=category)
    records = list(qs.prefetch_related("attachments", "transitions", "audit_notes", "current_handler", "created_by"))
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
    role, user = _resolve_role(request)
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
    role, user = _resolve_role(request)
    record = get_object_or_404(FeedingRecord, pk=record_id)

    if record.status != FeedingRecord.STATUS_DRAFT:
        if not (record.status == FeedingRecord.STATUS_DRAFT and record.category == FeedingRecord.CATEGORY_RETURNED and role == FeedingRecord.ROLE_POND_MANAGER):
            return _enrich_record(record)

    update_data = payload.dict(exclude_unset=True)
    for key, value in update_data.items():
        setattr(record, key, value)
    record.version += 1
    record.save()

    AuditNote.objects.create(
        record=record,
        role=role,
        author=user,
        content=f"[补正修改] 字段: {', '.join(update_data.keys())}",
    )

    return _enrich_record(record)


@api.post("/records/{record_id}/submit", response=TransitionResult)
def submit_record(request: HttpRequest, record_id: int, payload: TransitionRequest):
    role, user = _resolve_role(request)
    record = get_object_or_404(FeedingRecord, pk=record_id)

    ok, error_code, error_msg = _check_submit(record, role)
    if not ok:
        AuditNote.objects.create(
            record=record,
            role=role,
            author=user,
            content=f"[权限校验失败·提交] {error_msg}",
        )
        return TransitionResult(success=False, error=error_msg, error_code=error_code)

    config = VALID_SUBMIT[record.status]
    old_status = record.status
    new_status = config["next_status"]

    StateTransition.objects.create(
        record=record,
        from_status=old_status,
        to_status=new_status,
        handler_role=role,
        handler=user,
        note=payload.note or config["label"],
    )

    record.status = new_status
    record.current_handler_role = config["next_handler_role"]
    next_user = User.objects.filter(username=ROLE_USER_MAP.get(config["next_handler_role"], "")).first()
    record.current_handler = next_user
    record.version += 1
    record.save()

    if payload.note:
        AuditNote.objects.create(
            record=record,
            role=role,
            author=user,
            content=f"[{config['label']}] {payload.note}",
        )

    return TransitionResult(success=True, record=_enrich_record(record))


@api.post("/records/{record_id}/return", response=TransitionResult)
def return_record(request: HttpRequest, record_id: int, payload: TransitionRequest):
    role, user = _resolve_role(request)
    record = get_object_or_404(FeedingRecord, pk=record_id)

    ok, error_code, error_msg = _check_return(record, role)
    if not ok:
        AuditNote.objects.create(
            record=record,
            role=role,
            author=user,
            content=f"[权限校验失败·退回] {error_msg}",
        )
        return TransitionResult(success=False, error=error_msg, error_code=error_code)

    if not payload.note or not payload.note.strip():
        AuditNote.objects.create(
            record=record,
            role=role,
            author=user,
            content="[权限校验失败·退回] 退回补正必须填写原因",
        )
        return TransitionResult(success=False, error="退回补正必须填写原因", error_code="MISSING_REASON")

    config = VALID_RETURN[record.status]
    old_status = record.status
    new_status = config["return_status"]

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
    record.current_handler_role = config["next_handler_role"]
    next_user = User.objects.filter(username=ROLE_USER_MAP.get(config["next_handler_role"], "")).first()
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
    role, user = _resolve_role(request)
    record = get_object_or_404(FeedingRecord, pk=record_id)

    ok, error_code, error_msg = _check_archive_confirm(record, role)
    if not ok:
        AuditNote.objects.create(
            record=record,
            role=role,
            author=user,
            content=f"[权限校验失败·终审] {error_msg}",
        )
        return TransitionResult(success=False, error=error_msg, error_code=error_code)

    StateTransition.objects.create(
        record=record,
        from_status=record.status,
        to_status=record.status,
        handler_role=role,
        handler=user,
        note=f"[基地负责人终审确认] {payload.note}" if payload.note else "[基地负责人终审确认]",
    )

    AuditNote.objects.create(
        record=record,
        role=role,
        author=user,
        content=f"[基地负责人终审确认] {payload.note}" if payload.note else "[基地负责人终审确认] 确认归档完成",
    )

    record.version += 1
    record.save()

    return TransitionResult(success=True, record=_enrich_record(record))


@api.post("/records/{record_id}/attachments", response=AttachmentOut)
def add_attachment(request: HttpRequest, record_id: int, payload: AttachmentIn):
    role, user = _resolve_role(request)
    record = get_object_or_404(FeedingRecord, pk=record_id)
    attachment = FeedingAttachment.objects.create(
        record=record,
        file_name=payload.file_name,
        file_type=payload.file_type,
        file_content=payload.file_content,
        uploaded_by=user,
    )
    AuditNote.objects.create(
        record=record,
        role=role,
        author=user,
        content=f"[上传附件] {payload.file_name}",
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
    role, user = _resolve_role(request)
    record = get_object_or_404(FeedingRecord, pk=record_id)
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
    for role_key, username in ROLE_USER_MAP.items():
        user, created = User.objects.get_or_create(
            username=username,
            defaults={"first_name": ROLE_MAP.get(role_key, username)},
        )
        if created:
            user.set_password("admin123")
            user.save()
        users_created.append({"username": username, "role": role_key, "created": created})

    if FeedingRecord.objects.count() > 0:
        return {
            "status": "skipped",
            "message": "数据已存在，跳过种子初始化",
            "users": users_created,
            "record_count": FeedingRecord.objects.count(),
        }

    pm = User.objects.get(username="zhangwei")
    we = User.objects.get(username="lishui")
    bd = User.objects.get(username="wangchang")

    seeds = [
        dict(pond_name="1号塘", feeding_date="2026-06-15", feed_type="配合饲料A", feed_quantity=150, category="smooth", status="draft", current_handler_role="pond_manager", current_handler=pm, is_urgent=False, is_overdue=False, feeding_plan_summary="按计划投喂配合饲料A，总量150kg", execution_summary="实际投喂完成率100%", material_summary="用料核算：150kg配合饲料A，成本约4500元", created_by=pm),
        dict(pond_name="2号塘", feeding_date="2026-06-14", feed_type="配合饲料B", feed_quantity=200, category="shortage", status="pending_review", current_handler_role="water_engineer", current_handler=we, is_urgent=True, is_overdue=False, feeding_plan_summary="计划投喂配合饲料B 250kg，因库存不足调整为200kg", execution_summary="缺料50kg，已申请补货", material_summary="用料核算：200kg配合饲料B，缺口50kg待补", created_by=pm),
        dict(pond_name="3号塘", feeding_date="2026-06-13", feed_type="鲜活饵料", feed_quantity=80, category="overtime", status="pending_review", current_handler_role="water_engineer", current_handler=we, is_urgent=False, is_overdue=True, feeding_plan_summary="计划下午2点投喂鲜活饵料80kg", execution_summary="因设备故障延迟至下午5点投喂，超时3小时", material_summary="用料核算：80kg鲜活饵料，成本约6400元", created_by=pm),
        dict(pond_name="4号塘", feeding_date="2026-06-12", feed_type="配合饲料C", feed_quantity=120, category="returned", status="draft", current_handler_role="pond_manager", current_handler=pm, is_urgent=True, is_overdue=False, feeding_plan_summary="投喂计划已退回，需补正后重新提交", execution_summary="水质工程师退回：投喂量与水质监测数据不符", material_summary="用料核算：待补正", created_by=pm),
        dict(pond_name="5号塘", feeding_date="2026-06-11", feed_type="配合饲料A", feed_quantity=180, category="conflict", status="archived", current_handler_role="base_director", current_handler=bd, is_urgent=False, is_overdue=False, feeding_plan_summary="计划投喂配合饲料A 180kg", execution_summary="系统并发操作导致状态冲突，已手动修复", material_summary="用料核算：180kg配合饲料A，成本约5400元", created_by=pm),
    ]

    created_records = []
    for data in seeds:
        record = FeedingRecord.objects.create(**data)

        FeedingAttachment.objects.create(
            record=record,
            file_name=f"投喂记录_{record.pond_name}_{record.feeding_date}.pdf",
            file_type="application/pdf",
            file_content="",
            uploaded_by=pm,
        )
        FeedingAttachment.objects.create(
            record=record,
            file_name=f"水质报告_{record.pond_name}_{record.feeding_date}.xlsx",
            file_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            file_content="",
            uploaded_by=we if record.status != "draft" else pm,
        )

        AuditNote.objects.create(
            record=record,
            role="pond_manager",
            author=pm,
            content=f"[创建记录] 塘口{record.pond_name}，{record.feed_type} {record.feed_quantity}kg",
        )

        created_records.append({"id": record.id, "pond_name": record.pond_name, "category": record.category})

    r1 = FeedingRecord.objects.get(pond_name="1号塘")
    AuditNote.objects.create(record=r1, role="pond_manager", author=pm, content="[草稿编辑] 填写投喂计划和执行登记")

    r2 = FeedingRecord.objects.get(pond_name="2号塘")
    StateTransition.objects.create(record=r2, from_status="draft", to_status="pending_review", handler_role="pond_manager", handler=pm, note="塘口管理员提交处理")
    AuditNote.objects.create(record=r2, role="pond_manager", author=pm, content="[提交处理] 缺料情况已标注，提交水质工程师复核")
    AuditNote.objects.create(record=r2, role="water_engineer", author=we, content="[复核中] 缺料50kg需要确认补货计划")

    r3 = FeedingRecord.objects.get(pond_name="3号塘")
    StateTransition.objects.create(record=r3, from_status="draft", to_status="pending_review", handler_role="pond_manager", handler=pm, note="塘口管理员提交处理")
    AuditNote.objects.create(record=r3, role="pond_manager", author=pm, content="[提交处理] 超时3小时已记录，提交水质工程师复核")
    AuditNote.objects.create(record=r3, role="water_engineer", author=we, content="[复核中] 超时原因需核实，水质影响评估中")

    r4 = FeedingRecord.objects.get(pond_name="4号塘")
    StateTransition.objects.create(record=r4, from_status="draft", to_status="pending_review", handler_role="pond_manager", handler=pm, note="塘口管理员首次提交")
    StateTransition.objects.create(record=r4, from_status="pending_review", to_status="draft", handler_role="water_engineer", handler=we, note="[退回补正] 投喂量与水质监测数据不符，请核实后重新提交")
    AuditNote.objects.create(record=r4, role="pond_manager", author=pm, content="[创建记录] 4号塘投喂配合饲料C 120kg")
    AuditNote.objects.create(record=r4, role="water_engineer", author=we, content="[退回补正] 投喂量与水质监测数据不符，请核实后重新提交")
    AuditNote.objects.create(record=r4, role="pond_manager", author=pm, content="[收到退回] 准备补正投喂数据")

    r5 = FeedingRecord.objects.get(pond_name="5号塘")
    StateTransition.objects.create(record=r5, from_status="draft", to_status="pending_review", handler_role="pond_manager", handler=pm, note="塘口管理员提交处理")
    StateTransition.objects.create(record=r5, from_status="pending_review", to_status="archived", handler_role="water_engineer", handler=we, note="水质工程师复核通过")
    StateTransition.objects.create(record=r5, from_status="archived", to_status="archived", handler_role="base_director", handler=bd, note="基地负责人终审确认")
    AuditNote.objects.create(record=r5, role="pond_manager", author=pm, content="[创建记录] 5号塘投喂配合饲料A 180kg")
    AuditNote.objects.create(record=r5, role="water_engineer", author=we, content="[复核通过] 水质指标正常，投喂量合理")
    AuditNote.objects.create(record=r5, role="water_engineer", author=we, content="[状态冲突修复] 并发操作导致重复提交，已手动修复状态")
    AuditNote.objects.create(record=r5, role="base_director", author=bd, content="[基地负责人终审确认] 确认归档完成，状态冲突已修复")

    for rec, ver in [("1号塘", 2), ("2号塘", 2), ("3号塘", 2), ("4号塘", 3), ("5号塘", 4)]:
        r = FeedingRecord.objects.get(pond_name=rec)
        r.version = ver
        r.save(update_fields=["version"])

    return {
        "status": "success",
        "message": "种子数据创建成功",
        "users": users_created,
        "records": created_records,
        "record_count": len(created_records),
    }
