from fastapi import APIRouter, HTTPException, Query
from database import get_db
from schemas import (
    ApplicationCreate, ApplicationOut, ApplicationDetail,
    StatusTransition, AuditNoteCreate, ExceptionReasonCreate,
    CorrectionRequestCreate, SubmissionTrackingCreate, SubmissionTrackingUpdate,
    MaterialCreate, MaterialUpdate,
)
from constants import STATUS_DISPLAY
from utils import (
    validate_and_prepare_transition,
    write_processing_record,
    write_audit_note,
    write_exception_reason,
    write_status_change,
)

router = APIRouter(prefix="/api/applications", tags=["visa_applications"])


def _current_user(user_id: int):
    conn = get_db()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="用户不存在")
    return dict(row)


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
        from datetime import datetime, timedelta
        now_str = datetime.now().strftime("%Y-%m-%d")
        approaching_str = (datetime.now().replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=3)).strftime("%Y-%m-%d")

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

        write_processing_record(
            conn, app_id, "创建申请", None, "draft", user,
            f"新建{data.destination_country or ''}{data.visa_type or ''}签证申请"
        )
        write_audit_note(conn, app_id, user, f"创建签证申请 #{app_id}：{data.applicant_name} {data.destination_country}", "decision")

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

        result = validate_and_prepare_transition(conn, app_dict, user, data.target_status, data.version)
        if not result["ok"]:
            raise HTTPException(status_code=400, detail="；".join(result["errors"]))

        write_status_change(conn, app_id, data.target_status, result["next_handler_role"], result["next_handler_id"])

        write_processing_record(
            conn, app_id, result["action_label"],
            app_dict["status"], data.target_status, user, data.comment
        )
        write_audit_note(
            conn, app_id, user,
            f"{STATUS_DISPLAY.get(app_dict['status'], app_dict['status'])} → {STATUS_DISPLAY.get(data.target_status, data.target_status)}：{data.comment or '无备注'}",
            "decision"
        )

        if data.target_status == "returned_for_correction":
            write_exception_reason(
                conn, app_id, user, "status", "退回补正",
                data.comment or "需要补正材料或信息"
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
        from datetime import datetime
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        cursor = conn.execute(
            """INSERT INTO visa_materials
            (application_id, material_type, material_name, status, uploaded_at)
            VALUES (?, ?, ?, 'uploaded', ?)""",
            (app_id, data.material_type, data.material_name, now_str),
        )
        mat_id = cursor.lastrowid

        write_processing_record(
            conn, app_id, "添加材料", app["status"], app["status"], user,
            f"添加材料：{data.material_type} - {data.material_name}"
        )
        write_audit_note(
            conn, app_id, user,
            f"新增材料：{data.material_type}/{data.material_name}",
            "general"
        )

        conn.commit()
        return {"id": mat_id, "success": True}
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

        app = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        if not app:
            raise HTTPException(status_code=404, detail="签证申请不存在")

        from datetime import datetime
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        old_status = mat["status"]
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

            action_text = "更新材料"
            if data.status and old_status != data.status:
                status_label = {"uploaded": "已上传", "verified": "核验通过", "rejected": "核验驳回", "pending": "待上传"}
                action_text = f"材料状态变更：{status_label.get(old_status, old_status)} → {status_label.get(data.status, data.status)}"
                if data.status == "rejected":
                    write_exception_reason(
                        conn, app_id, user, "material", "材料核验驳回",
                        f"{mat['material_name']}：{data.remark or '不符合要求'}"
                    )

            write_processing_record(
                conn, app_id, action_text, app["status"], app["status"], user,
                f"{mat['material_name']}（{mat['material_type']}）"
            )
            write_audit_note(
                conn, app_id, user,
                f"材料变更：{mat['material_name']} {action_text}" + (f"（{data.remark}）" if data.remark else ""),
                "general"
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
        write_audit_note(conn, app_id, user, data.content, data.note_type)
        write_processing_record(
            conn, app_id, "添加备注", app["status"], app["status"], user,
            f"[{data.note_type}] {data.content}"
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
        write_exception_reason(conn, app_id, user, data.category, data.reason, data.detail)
        write_processing_record(
            conn, app_id, "记录异常", app["status"], app["status"], user,
            f"[{data.category}] {data.reason}：{data.detail or ''}"
        )
        write_audit_note(
            conn, app_id, user,
            f"异常记录：{data.reason}（{data.category}）{data.detail or ''}",
            "exception"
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
        write_processing_record(
            conn, app_id, "创建补正请求", app["status"], app["status"], user,
            f"原因：{data.reason}；需补正：{data.required_materials}"
        )
        write_audit_note(
            conn, app_id, user,
            f"补正请求：{data.reason}，需补正材料 {data.required_materials}",
            "correction"
        )
        write_exception_reason(
            conn, app_id, user, "material", "资料需要补正",
            f"{data.reason}；需补正：{data.required_materials}"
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
        app = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        if not app:
            raise HTTPException(status_code=404, detail="签证申请不存在")
        conn.execute(
            """INSERT INTO submission_tracking
            (application_id, submission_channel, submission_date, tracking_no, expected_result_date, remark)
            VALUES (?, ?, ?, ?, ?, ?)""",
            (app_id, data.submission_channel, data.submission_date,
             data.tracking_no, data.expected_result_date, data.remark),
        )
        write_processing_record(
            conn, app_id, "创建递交跟踪", app["status"], app["status"], user,
            f"渠道：{data.submission_channel}，跟踪号：{data.tracking_no or '-'}"
        )
        write_audit_note(
            conn, app_id, user,
            f"递交跟踪创建：{data.submission_channel} {data.tracking_no or ''} {data.remark or ''}",
            "general"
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
        app = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        sets = []
        params = []
        changes = []
        if data.submission_channel is not None and data.submission_channel != existing["submission_channel"]:
            sets.append("submission_channel = ?")
            params.append(data.submission_channel)
            changes.append(f"渠道变更为 {data.submission_channel}")
        if data.submission_date is not None and data.submission_date != existing["submission_date"]:
            sets.append("submission_date = ?")
            params.append(data.submission_date)
            changes.append(f"递交日期变更为 {data.submission_date}")
        if data.tracking_no is not None and data.tracking_no != existing["tracking_no"]:
            sets.append("tracking_no = ?")
            params.append(data.tracking_no)
            changes.append(f"跟踪号变更为 {data.tracking_no}")
        if data.expected_result_date is not None and data.expected_result_date != existing["expected_result_date"]:
            sets.append("expected_result_date = ?")
            params.append(data.expected_result_date)
            changes.append(f"预计出签日期变更为 {data.expected_result_date}")
        if data.actual_result_date is not None and data.actual_result_date != existing["actual_result_date"]:
            sets.append("actual_result_date = ?")
            params.append(data.actual_result_date)
            changes.append(f"实际出签日期变更为 {data.actual_result_date}")
        if data.result_status is not None and data.result_status != existing["result_status"]:
            sets.append("result_status = ?")
            params.append(data.result_status)
            changes.append(f"结果状态变更为 {data.result_status}")
        if data.remark is not None and data.remark != existing["remark"]:
            sets.append("remark = ?")
            params.append(data.remark)
            changes.append(f"备注：{data.remark}")
        if sets:
            params.append(app_id)
            conn.execute(
                f"UPDATE submission_tracking SET {', '.join(sets)} WHERE application_id = ?",
                params,
            )
            write_processing_record(
                conn, app_id, "更新递交跟踪", app["status"], app["status"], user,
                "；".join(changes)
            )
            write_audit_note(
                conn, app_id, user,
                f"递交跟踪更新：{'；'.join(changes)}",
                "general"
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
                detail=f"状态问题：版本冲突，当前版本为 {app_dict['version']}，提交版本为 {data.get('version')}"
            )

        allowed_fields = [
            "applicant_name", "nationality", "passport_no", "visa_type",
            "destination_country", "travel_date", "return_date", "priority", "deadline",
        ]
        sets = []
        params = []
        changed = []
        for field in allowed_fields:
            if field in data and data[field] is not None and data[field] != app_dict.get(field):
                sets.append(f"{field} = ?")
                params.append(data[field])
                changed.append(f"{field}: {app_dict.get(field)} → {data[field]}")
        if sets:
            sets.append("version = version + 1")
            sets.append("updated_at = datetime('now', 'localtime')")
            params.append(app_id)
            conn.execute(
                f"UPDATE visa_applications SET {', '.join(sets)} WHERE id = ?",
                params,
            )
            write_processing_record(
                conn, app_id, "修改申请信息", app_dict["status"], app_dict["status"], user,
                "；".join(changed)
            )
            write_audit_note(
                conn, app_id, user,
                f"申请信息修改：{'；'.join(changed)}",
                "general"
            )
            conn.commit()
        row = conn.execute("SELECT * FROM visa_applications WHERE id = ?", (app_id,)).fetchone()
        return dict(row)
    finally:
        conn.close()
