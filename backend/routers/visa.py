from fastapi import APIRouter, HTTPException, Query
from database import get_db
from schemas import (
    ApplicationCreate, ApplicationOut, ApplicationDetail,
    StatusTransition, AuditNoteCreate, ExceptionReasonCreate,
    CorrectionRequestCreate, SubmissionTrackingCreate, SubmissionTrackingUpdate,
    MaterialCreate, MaterialUpdate,
)
from constants import STATUS_FLOW, ROLE_ORDER, ROLE_DISPLAY, STATUS_DISPLAY
from datetime import datetime

router = APIRouter(prefix="/api/applications", tags=["visa_applications"])


def _current_user(user_id: int):
    conn = get_db()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="用户不存在")
    return dict(row)


def _validate_transition(app, user, target_status, version):
    errors = []
    current_status = app["status"]
    user_role = user["role"]

    if app["version"] != version:
        errors.append(f"版本冲突：当前版本为 {app['version']}，提交版本为 {version}")

    if current_status not in STATUS_FLOW:
        errors.append(f"当前状态 {current_status} 不允许任何操作")
    elif user_role not in STATUS_FLOW.get(current_status, {}):
        errors.append(f"权限问题：角色 {ROLE_DISPLAY.get(user_role, user_role)} 无权在状态 {STATUS_DISPLAY.get(current_status, current_status)} 下操作")
    elif target_status not in STATUS_FLOW[current_status].get(user_role, []):
        allowed = STATUS_FLOW[current_status].get(user_role, [])
        errors.append(f"状态问题：当前状态 {STATUS_DISPLAY.get(current_status, current_status)} 下，{ROLE_DISPLAY.get(user_role, user_role)} 只能变更为 {[STATUS_DISPLAY.get(s, s) for s in allowed]}，不能变更为 {STATUS_DISPLAY.get(target_status, target_status)}")

    if app["current_handler_id"] and app["current_handler_id"] != user["id"]:
        if user_role not in STATUS_FLOW.get(current_status, {}):
            errors.append(f"权限问题：当前处理人不是您（当前处理人ID: {app['current_handler_id']}）")

    return errors


def _check_required_materials(conn, application_id, visa_type):
    from constants import REQUIRED_MATERIALS_BY_TYPE
    required = REQUIRED_MATERIALS_BY_TYPE.get(visa_type, [])
    if not required:
        return []
    materials = conn.execute(
        "SELECT material_name, status FROM visa_materials WHERE application_id = ?",
        (application_id,),
    ).fetchall()
    material_map = {m["material_name"]: m["status"] for m in materials}
    missing = []
    for req in required:
        if req not in material_map or material_map[req] in ("pending", "rejected"):
            missing.append(req)
    return missing


@router.get("", response_model=list[ApplicationOut])
def list_applications(
    user_id: int = Query(..., description="当前用户ID"),
    status: str | None = None,
    priority: str | None = None,
    handler_id: int | None = None,
    deadline_from: str | None = None,
    deadline_to: str | None = None,
    search: str | None = None,
):
    conn = get_db()
    try:
        clauses = []
        params = []
        if status:
            clauses.append("status = ?")
            params.append(status)
        if priority:
            clauses.append("priority = ?")
            params.append(priority)
        if handler_id:
            clauses.append("(current_handler_id = ? OR created_by = ?)")
            params.extend([handler_id, handler_id])
        if deadline_from:
            clauses.append("deadline >= ?")
            params.append(deadline_from)
        if deadline_to:
            clauses.append("deadline <= ?")
            params.append(deadline_to)
        if search:
            clauses.append("(applicant_name LIKE ? OR passport_no LIKE ? OR destination_country LIKE ?)")
            s = f"%{search}%"
            params.extend([s, s, s])
        where = " WHERE " + " AND ".join(clauses) if clauses else ""
        rows = conn.execute(
            f"SELECT * FROM visa_applications{where} ORDER BY deadline ASC, priority DESC",
            params,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@router.get("/expiry-groups")
def get_expiry_groups(user_id: int = Query(...)):
    conn = get_db()
    try:
        now_str = datetime.now().strftime("%Y-%m-%d")
        approaching = (datetime.now().replace(hour=0, minute=0, second=0, microsecond=0))
        from datetime import timedelta
        approaching_str = (approaching + timedelta(days=3)).strftime("%Y-%m-%d")

        normal = conn.execute(
            "SELECT * FROM visa_applications WHERE deadline > ? AND status NOT IN ('archived') ORDER BY deadline ASC",
            (approaching_str,),
        ).fetchall()
        approaching_rows = conn.execute(
            "SELECT * FROM visa_applications WHERE deadline > ? AND deadline <= ? AND status NOT IN ('archived') ORDER BY deadline ASC",
            (now_str, approaching_str),
        ).fetchall()
        overdue = conn.execute(
            "SELECT * FROM visa_applications WHERE deadline <= ? AND status NOT IN ('archived') ORDER BY deadline ASC",
            (now_str,),
        ).fetchall()
        return {
            "normal": [dict(r) for r in normal],
            "approaching": [dict(r) for r in approaching_rows],
            "overdue": [dict(r) for r in overdue],
        }
    finally:
        conn.close()


@router.get("/{app_id}", response_model=ApplicationDetail)
def get_application(app_id: int, user_id: int = Query(...)):
    conn = get_db()
    try:
        app = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        if not app:
            raise HTTPException(status_code=404, detail="签证申请不存在")
        app_dict = dict(app)

        materials = conn.execute(
            "SELECT * FROM visa_materials WHERE application_id = ?", (app_id,)
        ).fetchall()
        app_dict["materials"] = [dict(m) for m in materials]

        records = conn.execute(
            "SELECT * FROM processing_records WHERE application_id = ? ORDER BY created_at ASC",
            (app_id,),
        ).fetchall()
        app_dict["processing_records"] = [dict(r) for r in records]

        notes = conn.execute(
            "SELECT * FROM audit_notes WHERE application_id = ? ORDER BY created_at DESC",
            (app_id,),
        ).fetchall()
        app_dict["audit_notes"] = [dict(n) for n in notes]

        exceptions = conn.execute(
            "SELECT * FROM exception_reasons WHERE application_id = ? ORDER BY created_at DESC",
            (app_id,),
        ).fetchall()
        app_dict["exception_reasons"] = [dict(e) for e in exceptions]

        tracking = conn.execute(
            "SELECT * FROM submission_tracking WHERE application_id = ?", (app_id,)
        ).fetchone()
        app_dict["submission_tracking"] = dict(tracking) if tracking else None

        corrections = conn.execute(
            "SELECT * FROM correction_requests WHERE application_id = ? ORDER BY created_at DESC",
            (app_id,),
        ).fetchall()
        app_dict["correction_requests"] = [dict(c) for c in corrections]

        return app_dict
    finally:
        conn.close()


@router.post("", response_model=ApplicationOut, status_code=201)
def create_application(data: ApplicationCreate, user_id: int = Query(...)):
    user = _current_user(user_id)
    if user["role"] != "scheduler":
        raise HTTPException(status_code=403, detail="权限问题：只有计调专员可以创建签证申请")

    conn = get_db()
    try:
        cursor = conn.execute(
            """INSERT INTO visa_applications
            (applicant_name, nationality, passport_no, visa_type, destination_country,
             travel_date, return_date, priority, status, current_handler_role,
             current_handler_id, deadline, created_by, version)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', 'scheduler', ?, ?, ?, 1)""",
            (data.applicant_name, data.nationality, data.passport_no, data.visa_type,
             data.destination_country, data.travel_date, data.return_date, data.priority,
             user["id"], data.deadline, user["id"]),
        )
        app_id = cursor.lastrowid

        for mat in data.materials:
            conn.execute(
                """INSERT INTO visa_materials
                (application_id, material_type, material_name, status)
                VALUES (?, ?, ?, 'pending')""",
                (app_id, mat.material_type, mat.material_name),
            )

        conn.execute(
            """INSERT INTO processing_records
            (application_id, action, from_status, to_status, operator_id, operator_role, comment)
            VALUES (?, '创建申请', NULL, 'draft', ?, 'scheduler', ?)""",
            (app_id, user["id"], f"新建{data.destination_country or ''}{data.visa_type or ''}签证申请"),
        )

        conn.commit()
        row = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        return dict(row)
    finally:
        conn.close()


@router.post("/{app_id}/transition")
def transition_status(app_id: int, data: StatusTransition, user_id: int = Query(...)):
    user = _current_user(user_id)
    conn = get_db()
    try:
        app = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        if not app:
            raise HTTPException(status_code=404, detail="签证申请不存在")
        app_dict = dict(app)

        errors = _validate_transition(app_dict, user, data.target_status, data.version)
        if errors:
            raise HTTPException(status_code=400, detail="；".join(errors))

        if data.target_status in ("pending_verification", "verification_passed") and data.target_status != "returned_for_correction":
            missing = _check_required_materials(conn, app_id, app_dict.get("visa_type"))
            if missing and data.target_status == "verification_passed":
                for mat_name in missing:
                    conn.execute(
                        """INSERT INTO exception_reasons
                        (application_id, category, reason, detail, created_by, created_at, resolved)
                        VALUES (?, 'material', '缺少必要材料', ?, ?, ?, 0)""",
                        (app_id, f"缺少材料: {mat_name}", mat_name, user["id"], datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
                    )
                raise HTTPException(
                    status_code=400,
                    detail=f"材料问题：缺少必要材料 {missing}，无法通过核验",
                )

        next_handler_role = None
        next_handler_id = None
        if data.target_status == "pending_verification":
            next_handler_role = "guide_supervisor"
            next_handler_id = conn.execute(
                "SELECT id FROM users WHERE role = 'guide_supervisor' LIMIT 1"
            ).fetchone()
            next_handler_id = next_handler_id["id"] if next_handler_id else None
        elif data.target_status == "pending_review":
            next_handler_role = "ops_manager"
            next_handler_id = conn.execute(
                "SELECT id FROM users WHERE role = 'ops_manager' LIMIT 1"
            ).fetchone()
            next_handler_id = next_handler_id["id"] if next_handler_id else None
        elif data.target_status == "returned_for_correction":
            next_handler_role = "scheduler"
            next_handler_id = app_dict["created_by"]
        elif data.target_status == "archived":
            next_handler_role = None
            next_handler_id = None
        elif data.target_status in ("draft", "submitted"):
            next_handler_role = "scheduler"
            next_handler_id = app_dict["created_by"]
        elif data.target_status in ("verification_failed", "review_rejected"):
            next_handler_role = user["role"]
            next_handler_id = user["id"]

        conn.execute(
            """UPDATE visa_applications
            SET status = ?, current_handler_role = ?, current_handler_id = ?,
                version = version + 1, updated_at = datetime('now', 'localtime')
            WHERE id = ?""",
            (data.target_status, next_handler_role, next_handler_id, app_id),
        )

        action_map = {
            "submitted": "提交申请",
            "pending_verification": "开始核验",
            "verification_passed": "核验通过",
            "verification_failed": "核验失败",
            "pending_review": "开始复核",
            "review_passed": "复核通过",
            "review_rejected": "复核驳回",
            "archived": "归档",
            "returned_for_correction": "退回补正",
        }

        conn.execute(
            """INSERT INTO processing_records
            (application_id, action, from_status, to_status, operator_id, operator_role, comment)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (app_id, action_map.get(data.target_status, data.target_status),
             app_dict["status"], data.target_status, user["id"], user["role"], data.comment),
        )

        if data.target_status == "returned_for_correction":
            conn.execute(
                """INSERT INTO exception_reasons
                (application_id, category, reason, detail, created_by, created_at, resolved)
                VALUES (?, 'status', '退回补正', ?, ?, ?, 0)""",
                (app_id, data.comment or "需要补正", user["id"], datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
            )

        conn.commit()
        return {"success": True, "new_status": data.target_status, "version": app_dict["version"] + 1}
    finally:
        conn.close()


@router.post("/{app_id}/materials")
def add_material(app_id: int, data: MaterialCreate, user_id: int = Query(...)):
    user = _current_user(user_id)
    conn = get_db()
    try:
        app = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        if not app:
            raise HTTPException(status_code=404, detail="签证申请不存在")
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        cursor = conn.execute(
            """INSERT INTO visa_materials
            (application_id, material_type, material_name, status, uploaded_at)
            VALUES (?, ?, ?, 'uploaded', ?)""",
            (app_id, data.material_type, data.material_name, now_str),
        )
        conn.commit()
        return {"id": cursor.lastrowid, "success": True}
    finally:
        conn.close()


@router.put("/{app_id}/materials/{material_id}")
def update_material(app_id: int, material_id: int, data: MaterialUpdate, user_id: int = Query(...)):
    user = _current_user(user_id)
    conn = get_db()
    try:
        mat = conn.execute(
            "SELECT * FROM visa_materials WHERE id = ? AND application_id = ?",
            (material_id, app_id),
        ).fetchone()
        if not mat:
            raise HTTPException(status_code=404, detail="材料不存在")

        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        sets = []
        params = []
        if data.status is not None:
            if data.status == "verified" and user["role"] not in ("guide_supervisor", "ops_manager"):
                raise HTTPException(status_code=403, detail="权限问题：只有导游主管和运营负责人可以核验材料")
            if data.status == "verified":
                sets.extend(["status = ?", "verified_at = ?", "verified_by = ?"])
                params.extend([data.status, now_str, user["id"]])
            else:
                sets.append("status = ?")
                params.append(data.status)
        if data.remark is not None:
            sets.append("remark = ?")
            params.append(data.remark)
        if data.file_path is not None:
            sets.append("file_path = ?")
            params.append(data.file_path)

        if sets:
            params.append(material_id)
            conn.execute(
                f"UPDATE visa_materials SET {', '.join(sets)} WHERE id = ?",
                params,
            )
            conn.commit()
        return {"success": True}
    finally:
        conn.close()


@router.post("/{app_id}/audit-notes")
def add_audit_note(app_id: int, data: AuditNoteCreate, user_id: int = Query(...)):
    user = _current_user(user_id)
    conn = get_db()
    try:
        app = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        if not app:
            raise HTTPException(status_code=404, detail="签证申请不存在")
        conn.execute(
            """INSERT INTO audit_notes
            (application_id, author_id, author_role, content, note_type)
            VALUES (?, ?, ?, ?, ?)""",
            (app_id, user["id"], user["role"], data.content, data.note_type),
        )
        conn.commit()
        return {"success": True}
    finally:
        conn.close()


@router.post("/{app_id}/exceptions")
def add_exception(app_id: int, data: ExceptionReasonCreate, user_id: int = Query(...)):
    user = _current_user(user_id)
    conn = get_db()
    try:
        app = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        if not app:
            raise HTTPException(status_code=404, detail="签证申请不存在")
        conn.execute(
            """INSERT INTO exception_reasons
            (application_id, category, reason, detail, created_by)
            VALUES (?, ?, ?, ?, ?)""",
            (app_id, data.category, data.reason, data.detail, user["id"]),
        )
        conn.commit()
        return {"success": True}
    finally:
        conn.close()


@router.post("/{app_id}/corrections")
def add_correction_request(app_id: int, data: CorrectionRequestCreate, user_id: int = Query(...)):
    user = _current_user(user_id)
    conn = get_db()
    try:
        app = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        if not app:
            raise HTTPException(status_code=404, detail="签证申请不存在")
        conn.execute(
            """INSERT INTO correction_requests
            (application_id, requested_by, requested_by_role, reason, required_materials, status, deadline)
            VALUES (?, ?, ?, ?, ?, 'pending', ?)""",
            (app_id, user["id"], user["role"], data.reason, data.required_materials, data.deadline),
        )
        conn.commit()
        return {"success": True}
    finally:
        conn.close()


@router.post("/{app_id}/submission-tracking")
def create_submission_tracking(app_id: int, data: SubmissionTrackingCreate, user_id: int = Query(...)):
    user = _current_user(user_id)
    conn = get_db()
    try:
        existing = conn.execute(
            "SELECT id FROM submission_tracking WHERE application_id = ?", (app_id,)
        ).fetchone()
        if existing:
            raise HTTPException(status_code=400, detail="该申请已有递交跟踪记录，请使用更新接口")
        conn.execute(
            """INSERT INTO submission_tracking
            (application_id, submission_channel, submission_date, tracking_no, expected_result_date, remark)
            VALUES (?, ?, ?, ?, ?, ?)""",
            (app_id, data.submission_channel, data.submission_date,
             data.tracking_no, data.expected_result_date, data.remark),
        )
        conn.commit()
        return {"success": True}
    finally:
        conn.close()


@router.put("/{app_id}/submission-tracking")
def update_submission_tracking(app_id: int, data: SubmissionTrackingUpdate, user_id: int = Query(...)):
    user = _current_user(user_id)
    conn = get_db()
    try:
        existing = conn.execute(
            "SELECT * FROM submission_tracking WHERE application_id = ?", (app_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="递交跟踪记录不存在")
        sets = []
        params = []
        if data.submission_channel is not None:
            sets.append("submission_channel = ?")
            params.append(data.submission_channel)
        if data.submission_date is not None:
            sets.append("submission_date = ?")
            params.append(data.submission_date)
        if data.tracking_no is not None:
            sets.append("tracking_no = ?")
            params.append(data.tracking_no)
        if data.expected_result_date is not None:
            sets.append("expected_result_date = ?")
            params.append(data.expected_result_date)
        if data.actual_result_date is not None:
            sets.append("actual_result_date = ?")
            params.append(data.actual_result_date)
        if data.result_status is not None:
            sets.append("result_status = ?")
            params.append(data.result_status)
        if data.remark is not None:
            sets.append("remark = ?")
            params.append(data.remark)
        if sets:
            params.append(app_id)
            conn.execute(
                f"UPDATE submission_tracking SET {', '.join(sets)} WHERE application_id = ?",
                params,
            )
            conn.commit()
        return {"success": True}
    finally:
        conn.close()


@router.put("/{app_id}")
def update_application(app_id: int, data: dict, user_id: int = Query(...)):
    user = _current_user(user_id)
    conn = get_db()
    try:
        app = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        if not app:
            raise HTTPException(status_code=404, detail="签证申请不存在")
        app_dict = dict(app)

        if app_dict["status"] not in ("draft", "returned_for_correction", "verification_failed"):
            if user["role"] == "scheduler":
                raise HTTPException(
                    status_code=403,
                    detail=f"权限问题：当前状态 {STATUS_DISPLAY.get(app_dict['status'], app_dict['status'])} 下计调专员无法修改申请"
                )

        if data.get("version") != app_dict["version"]:
            raise HTTPException(
                status_code=409,
                detail=f"版本冲突：当前版本为 {app_dict['version']}，提交版本为 {data.get('version')}"
            )

        allowed_fields = [
            "applicant_name", "nationality", "passport_no", "visa_type",
            "destination_country", "travel_date", "return_date", "priority", "deadline",
        ]
        sets = []
        params = []
        for field in allowed_fields:
            if field in data and data[field] is not None:
                sets.append(f"{field} = ?")
                params.append(data[field])
        if sets:
            sets.append("version = version + 1")
            sets.append("updated_at = datetime('now', 'localtime')")
            params.append(app_id)
            conn.execute(
                f"UPDATE visa_applications SET {', '.join(sets)} WHERE id = ?",
                params,
            )
            conn.commit()
        row = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        return dict(row)
    finally:
        conn.close()
