import os
import json
import csv
import io
import shutil
from datetime import datetime
from typing import Optional, List
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, FileResponse
from starlette.routing import Route, Mount
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.staticfiles import StaticFiles
from pydantic import ValidationError

from .database import init_db, get_db_context
from .auth import AuthMiddleware, get_current_user
from .utils import (
    verify_password,
    create_access_token,
    generate_event_no,
    generate_import_batch_no,
    get_current_datetime,
)
from .models import (
    row_to_user,
    row_to_event,
    row_to_attachment,
    row_to_processing_record,
    row_to_audit_note,
    row_to_exception_reason,
    row_to_import_record,
)
from .schemas import (
    LoginRequest,
    LoginResponse,
    UserResponse,
    EventCreate,
    EventUpdate,
    EventResponse,
    EventDetailResponse,
    EventListResponse,
    AssignRequest,
    VisitRequest,
    ReviewRequest,
    ReturnRequest,
    BatchAssignRequest,
    BatchReviewRequest,
    SupplementRequest,
    ExceptionCreate,
    ExceptionResponse,
    AttachmentResponse,
    ProcessingRecordFullResponse,
    AuditNoteResponse,
    ImportRecordResponse,
)
from .seed_data import seed_all

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

init_db()
seed_all()

middleware = [
    Middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3009"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    ),
    Middleware(AuthMiddleware),
]


def get_user_name(conn, user_id: Optional[int]) -> Optional[str]:
    if not user_id:
        return None
    row = conn.execute("SELECT name FROM users WHERE id = ?", (user_id,)).fetchone()
    return row["name"] if row else None


def event_to_response(conn, event) -> dict:
    data = {
        "id": event.id,
        "event_no": event.event_no,
        "patient_name": event.patient_name,
        "patient_id": event.patient_id,
        "department": event.department,
        "event_type": event.event_type,
        "event_level": event.event_level,
        "event_date": event.event_date,
        "description": event.description,
        "status": event.status,
        "created_at": event.created_at,
        "updated_at": event.updated_at,
        "created_by": event.created_by,
        "current_handler": event.current_handler,
        "version": event.version,
        "is_overdue": event.is_overdue,
        "is_missing_material": event.is_missing_material,
        "conflict_flag": event.conflict_flag,
        "created_by_name": get_user_name(conn, event.created_by),
        "current_handler_name": get_user_name(conn, event.current_handler),
    }
    return data


async def health_check(request: Request):
    return JSONResponse({"status": "ok", "timestamp": get_current_datetime()})


async def login(request: Request):
    try:
        body = await request.json()
        login_data = LoginRequest(**body)
    except (json.JSONDecodeError, ValidationError) as e:
        return JSONResponse(
            status_code=400,
            content={"detail": f"请求数据错误: {str(e)}"}
        )

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE username = ?",
            (login_data.username,)
        ).fetchone()

        if not row or not verify_password(login_data.password, row["password_hash"]):
            return JSONResponse(
                status_code=401,
                content={"detail": "用户名或密码错误"}
            )

        user = row_to_user(row)
        access_token = create_access_token(data={"sub": str(user.id), "role": user.role})

        return JSONResponse({
            "access_token": access_token,
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "username": user.username,
                "role": user.role,
                "department": user.department,
                "name": user.name,
            }
        })


async def get_me(request: Request):
    user = get_current_user(request)
    return JSONResponse({
        "id": user.id,
        "username": user.username,
        "role": user.role,
        "department": user.department,
        "name": user.name,
    })


async def get_events(request: Request):
    user = get_current_user(request)
    page = int(request.query_params.get("page", 1))
    page_size = int(request.query_params.get("page_size", 20))
    status = request.query_params.get("status")
    department = request.query_params.get("department")
    keyword = request.query_params.get("keyword")

    offset = (page - 1) * page_size

    with get_db_context() as conn:
        query = "SELECT * FROM medical_events WHERE 1=1"
        params = []

        if user.role == "科室秘书":
            query += " AND created_by = ?"
            params.append(user.id)
        elif user.role == "质控医生":
            query += " AND (current_handler = ? OR status IN ('待分派', '已转办'))"
            params.append(user.id)

        if status:
            query += " AND status = ?"
            params.append(status)
        if department:
            query += " AND department = ?"
            params.append(department)
        if keyword:
            query += " AND (patient_name LIKE ? OR event_no LIKE ? OR description LIKE ?)"
            keyword_pattern = f"%{keyword}%"
            params.extend([keyword_pattern, keyword_pattern, keyword_pattern])

        count_query = query.replace("SELECT *", "SELECT COUNT(*) as cnt")
        total = conn.execute(count_query, params).fetchone()["cnt"]

        query += " ORDER BY created_at DESC LIMIT ? OFFSET ?"
        params.extend([page_size, offset])

        rows = conn.execute(query, params).fetchall()
        events = [row_to_event(row) for row in rows]
        items = [event_to_response(conn, e) for e in events]

        return JSONResponse({
            "items": items,
            "total": total,
            "page": page,
            "page_size": page_size,
        })


async def get_event(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        event = row_to_event(row)

        if user.role == "科室秘书" and event.created_by != user.id:
            return JSONResponse(
                status_code=403,
                content={"detail": "无权查看此事件单"}
            )

        event_data = event_to_response(conn, event)

        att_rows = conn.execute(
            "SELECT a.*, u.name as uploader_name FROM attachments a LEFT JOIN users u ON a.upload_by = u.id WHERE a.event_id = ? ORDER BY a.upload_at DESC",
            (event_id,)
        ).fetchall()
        attachments = []
        for r in att_rows:
            att = row_to_attachment(r)
            attachments.append({
                "id": att.id,
                "event_id": att.event_id,
                "file_name": att.file_name,
                "file_size": att.file_size,
                "upload_by": att.upload_by,
                "upload_at": att.upload_at,
                "upload_by_name": r["uploader_name"],
            })

        rec_rows = conn.execute(
            "SELECT pr.*, u.name as op_name, me.event_no, me.patient_name FROM processing_records pr LEFT JOIN users u ON pr.operator = u.id LEFT JOIN medical_events me ON pr.event_id = me.id WHERE pr.event_id = ? ORDER BY pr.created_at DESC",
            (event_id,)
        ).fetchall()
        records = []
        for r in rec_rows:
            rec = row_to_processing_record(r)
            records.append({
                "id": rec.id,
                "event_id": rec.event_id,
                "action": rec.action,
                "operator": rec.operator,
                "operator_role": rec.operator_role,
                "status_before": rec.status_before,
                "status_after": rec.status_after,
                "evidence": rec.evidence,
                "remark": rec.remark,
                "description": rec.description,
                "created_at": rec.created_at,
                "operator_name": r["op_name"],
                "event_no": r["event_no"],
                "patient_name": r["patient_name"],
            })

        note_rows = conn.execute(
            "SELECT an.*, u.name as author_name FROM audit_notes an LEFT JOIN users u ON an.author = u.id WHERE an.event_id = ? ORDER BY an.created_at DESC",
            (event_id,)
        ).fetchall()
        notes = []
        for r in note_rows:
            note = row_to_audit_note(r)
            notes.append({
                "id": note.id,
                "event_id": note.event_id,
                "note_type": note.note_type,
                "content": note.content,
                "author": note.author,
                "created_at": note.created_at,
                "author_name": r["author_name"],
            })

        exc_rows = conn.execute(
            "SELECT * FROM exception_reasons WHERE event_id = ? ORDER BY created_at DESC",
            (event_id,)
        ).fetchall()
        exceptions = [row_to_exception_reason(r).__dict__ for r in exc_rows]

        event_data.update({
            "attachments": attachments,
            "processing_records": records,
            "audit_notes": notes,
            "exceptions": exceptions,
        })

        return JSONResponse(event_data)


async def create_event(request: Request):
    user = get_current_user(request)
    if user.role != "科室秘书":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有科室秘书可以创建事件单"}
        )

    try:
        body = await request.json()
        event_data = EventCreate(**body)
    except (json.JSONDecodeError, ValidationError) as e:
        return JSONResponse(
            status_code=400,
            content={"detail": f"请求数据错误: {str(e)}"}
        )

    event_no = generate_event_no()
    now = get_current_datetime()

    with get_db_context() as conn:
        cursor = conn.execute(
            """
            INSERT INTO medical_events
            (event_no, patient_name, patient_id, department, event_type, event_level,
             event_date, description, status, created_at, updated_at, created_by, version)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event_no,
                event_data.patient_name,
                event_data.patient_id,
                event_data.department,
                event_data.event_type,
                event_data.event_level,
                event_data.event_date,
                event_data.description,
                "待分派",
                now,
                now,
                user.id,
                1,
            ),
        )
        event_id = cursor.lastrowid

        conn.execute(
            """
            INSERT INTO processing_records
            (event_id, action, operator, operator_role, status_before, status_after, evidence, remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (event_id, "创建", user.id, user.role, None, "待分派", "科室秘书创建事件单", None),
        )

        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()
        event = row_to_event(row)

        return JSONResponse(event_to_response(conn, event), status_code=201)


async def update_event(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    try:
        body = await request.json()
        update_data = EventUpdate(**body)
    except (json.JSONDecodeError, ValidationError) as e:
        return JSONResponse(
            status_code=400,
            content={"detail": f"请求数据错误: {str(e)}"}
        )

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        event = row_to_event(row)

        if user.role == "科室秘书" and event.created_by != user.id:
            return JSONResponse(
                status_code=403,
                content={"detail": "无权修改此事件单"}
            )

        current_version = event.version
        update_fields = []
        update_params = []

        update_dict = update_data.model_dump(exclude_unset=True)
        for field, value in update_dict.items():
            if field in ("status", "version"):
                continue
            update_fields.append(f"{field} = ?")
            update_params.append(value)

        update_fields.append("updated_at = ?")
        update_params.append(get_current_datetime())
        update_fields.append("version = version + 1")

        check_version = update_data.version if update_data.version is not None else current_version
        update_params.extend([event_id, check_version])

        result = conn.execute(
            f"""
            UPDATE medical_events
            SET {', '.join(update_fields)}
            WHERE id = ? AND version = ?
            """,
            update_params,
        )

        if result.rowcount == 0:
            conn.execute(
                "UPDATE medical_events SET conflict_flag = 1 WHERE id = ?",
                (event_id,)
            )
            conn.execute(
                """
                INSERT INTO exception_reasons
                (event_id, exception_type, reason, detail)
                VALUES (?, ?, ?, ?)
                """,
                (event_id, "并发冲突", "版本冲突", "乐观锁更新失败，存在并发编辑"),
            )
            return JSONResponse(
                status_code=409,
                content={"detail": "并发冲突，请刷新后重试"}
            )

        conn.execute(
            """
            INSERT INTO processing_records
            (event_id, action, operator, operator_role, evidence, remark)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (event_id, "补正", user.id, user.role, "更新事件单信息", None),
        )

        updated_row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()
        updated_event = row_to_event(updated_row)

        return JSONResponse(event_to_response(conn, updated_event))


async def delete_event(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    if user.role != "科室秘书":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有科室秘书可以删除事件单"}
        )

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        event = row_to_event(row)

        if event.created_by != user.id:
            return JSONResponse(
                status_code=403,
                content={"detail": "只能删除自己创建的事件单"}
            )

        if event.status != "待分派":
            return JSONResponse(
                status_code=400,
                content={"detail": "只能删除待分派状态的事件单"}
            )

        conn.execute("DELETE FROM medical_events WHERE id = ?", (event_id,))

        return JSONResponse({"message": "删除成功"})


async def supplement_event(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    if user.role != "科室秘书":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有科室秘书可以补正"}
        )

    try:
        body = await request.json()
        supplement_data = SupplementRequest(**body)
    except (json.JSONDecodeError, ValidationError) as e:
        return JSONResponse(
            status_code=400,
            content={"detail": f"请求数据错误: {str(e)}"}
        )

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        event = row_to_event(row)

        if event.created_by != user.id:
            return JSONResponse(
                status_code=403,
                content={"detail": "只能补正自己创建的事件单"}
            )

        if event.status not in ["已退回", "待分派"]:
            return JSONResponse(
                status_code=400,
                content={"detail": f"当前状态{event.status}不允许补正"}
            )

        original_status = event.status

        update_fields = []
        update_params = []

        supplement_dict = supplement_data.model_dump(exclude_unset=True)
        for field in ["patient_name", "patient_id", "department", "event_type", "event_level", "event_date", "description"]:
            if field in supplement_dict:
                update_fields.append(f"{field} = ?")
                update_params.append(supplement_dict[field])

        update_fields.append("status = ?")
        update_params.append("待分派")
        update_fields.append("is_missing_material = 0")
        update_fields.append("updated_at = ?")
        update_params.append(get_current_datetime())
        update_fields.append("version = version + 1")

        update_params.append(event_id)

        conn.execute(
            f"""
            UPDATE medical_events
            SET {', '.join(update_fields)}
            WHERE id = ?
            """,
            update_params,
        )

        conn.execute(
            """
            INSERT INTO processing_records
            (event_id, action, operator, operator_role, status_before, status_after, evidence, remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event_id,
                "补正",
                user.id,
                user.role,
                original_status,
                "待分派",
                supplement_data.evidence or "科室秘书补正事件单",
                supplement_data.remark,
            ),
        )

        conn.execute(
            """
            INSERT INTO audit_notes
            (event_id, note_type, content, author)
            VALUES (?, ?, ?, ?)
            """,
            (event_id, "补正说明", supplement_data.remark or "科室秘书提交补正", user.id),
        )

        if supplement_data.evidence:
            conn.execute(
                """
                INSERT INTO exception_reasons
                (event_id, exception_type, reason, detail)
                VALUES (?, ?, ?, ?)
                """,
                (event_id, "补正", supplement_data.evidence, supplement_data.remark),
            )

        updated_row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()
        updated_event = row_to_event(updated_row)

        return JSONResponse(event_to_response(conn, updated_event))


async def assign_event(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    if user.role != "质控医生":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有质控医生可以转办"}
        )

    try:
        body = await request.json()
        assign_data = AssignRequest(**body)
    except (json.JSONDecodeError, ValidationError) as e:
        return JSONResponse(
            status_code=400,
            content={"detail": f"请求数据错误: {str(e)}"}
        )

    with get_db_context() as conn:
        handler_row = conn.execute(
            "SELECT id, name, role FROM users WHERE id = ?",
            (assign_data.handler_id,)
        ).fetchone()

        if not handler_row:
            return JSONResponse(
                status_code=400,
                content={"detail": "指定的处理人不存在"}
            )

        if handler_row["role"] != "质控医生":
            return JSONResponse(
                status_code=400,
                content={"detail": "转办处理人必须是质控医生"}
            )

        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        event = row_to_event(row)

        if event.status not in ["待分派", "已退回"]:
            return JSONResponse(
                status_code=400,
                content={"detail": f"当前状态{event.status}不允许转办"}
            )

        current_version = event.version
        now = get_current_datetime()

        result = conn.execute(
            """
            UPDATE medical_events
            SET status = ?, current_handler = ?, updated_at = ?, version = version + 1, is_missing_material = 0
            WHERE id = ? AND version = ?
            """,
            ("已转办", assign_data.handler_id, now, event_id, current_version),
        )

        if result.rowcount == 0:
            return JSONResponse(
                status_code=409,
                content={"detail": "并发冲突，请刷新后重试"}
            )

        conn.execute(
            """
            INSERT INTO processing_records
            (event_id, action, operator, operator_role, status_before, status_after, evidence, remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event_id,
                "转办",
                user.id,
                user.role,
                event.status,
                "已转办",
                assign_data.evidence or f"转办给{handler_row['name']}({handler_row['role']})",
                assign_data.remark,
            ),
        )

        updated_row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()
        updated_event = row_to_event(updated_row)

        return JSONResponse(event_to_response(conn, updated_event))


async def visit_event(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    if user.role != "质控医生":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有质控医生可以回访"}
        )

    try:
        body = await request.json()
        visit_data = VisitRequest(**body)
    except (json.JSONDecodeError, ValidationError) as e:
        return JSONResponse(
            status_code=400,
            content={"detail": f"请求数据错误: {str(e)}"}
        )

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        event = row_to_event(row)

        if event.status != "已转办":
            return JSONResponse(
                status_code=400,
                content={"detail": f"当前状态{event.status}不允许回访"}
            )

        current_version = event.version
        now = get_current_datetime()

        result = conn.execute(
            """
            UPDATE medical_events
            SET status = ?, updated_at = ?, version = version + 1, description = COALESCE(?, description)
            WHERE id = ? AND version = ?
            """,
            ("已回访", now, visit_data.description, event_id, current_version),
        )

        if result.rowcount == 0:
            return JSONResponse(
                status_code=409,
                content={"detail": "并发冲突，请刷新后重试"}
            )

        conn.execute(
            """
            INSERT INTO processing_records
            (event_id, action, operator, operator_role, status_before, status_after, evidence, remark, description)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event_id,
                "回访",
                user.id,
                user.role,
                event.status,
                "已回访",
                visit_data.evidence or "完成患者回访和事件调查",
                visit_data.remark,
                visit_data.description,
            ),
        )

        conn.execute(
            """
            INSERT INTO audit_notes
            (event_id, note_type, content, author)
            VALUES (?, ?, ?, ?)
            """,
            (
                event_id,
                "回访记录",
                f"质控医生{user.name}完成回访。描述：{visit_data.description or '无'}；证据：{visit_data.evidence or '无'}；处理意见：{visit_data.remark or '无'}",
                user.id,
            ),
        )

        if visit_data.evidence:
            conn.execute(
                """
                UPDATE exception_reasons
                SET handled = 1, handled_at = ?
                WHERE event_id = ? AND handled = 0
                """,
                (now, event_id),
            )
            exc_rows = conn.execute(
                "SELECT exception_type FROM exception_reasons WHERE event_id = ? AND handled = 1 AND handled_at = ?",
                (event_id, now),
            ).fetchall()
            for exc in exc_rows:
                conn.execute(
                    """
                    INSERT INTO exception_reasons
                    (event_id, exception_type, reason, detail, handled, handled_at)
                    VALUES (?, ?, ?, ?, 1, ?)
                    """,
                    (
                        event_id,
                        "回访处理",
                        f"回访完成，异常已处理：{exc['exception_type']}",
                        f"回访描述：{visit_data.description or '无'}；回访证据：{visit_data.evidence or '无'}；处理意见：{visit_data.remark or '无'}",
                        now,
                    ),
                )

        updated_row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()
        updated_event = row_to_event(updated_row)

        return JSONResponse(event_to_response(conn, updated_event))


async def review_event(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    if user.role != "医务部主任":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有医务部主任可以复核归档"}
        )

    try:
        body = await request.json()
        review_data = ReviewRequest(**body)
    except (json.JSONDecodeError, ValidationError) as e:
        return JSONResponse(
            status_code=400,
            content={"detail": f"请求数据错误: {str(e)}"}
        )

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        event = row_to_event(row)

        if event.status != "已回访":
            return JSONResponse(
                status_code=400,
                content={"detail": f"当前状态{event.status}不允许复核归档"}
            )

        current_version = event.version
        now = get_current_datetime()

        result = conn.execute(
            """
            UPDATE medical_events
            SET status = ?, current_handler = ?, updated_at = ?, version = version + 1
            WHERE id = ? AND version = ?
            """,
            ("已归档", user.id, now, event_id, current_version),
        )

        if result.rowcount == 0:
            return JSONResponse(
                status_code=409,
                content={"detail": "并发冲突，请刷新后重试"}
            )

        conn.execute(
            """
            INSERT INTO processing_records
            (event_id, action, operator, operator_role, status_before, status_after, evidence, remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event_id,
                "复核",
                user.id,
                user.role,
                event.status,
                "已归档",
                review_data.evidence or "医务部主任审核通过，予以归档",
                review_data.remark,
            ),
        )

        conn.execute(
            """
            INSERT INTO audit_notes
            (event_id, note_type, content, author)
            VALUES (?, ?, ?, ?)
            """,
            (event_id, "复核意见", review_data.remark or "审核通过，予以归档", user.id),
        )

        updated_row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()
        updated_event = row_to_event(updated_row)

        return JSONResponse(event_to_response(conn, updated_event))


async def return_event(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    if user.role != "医务部主任":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有医务部主任可以退回"}
        )

    try:
        body = await request.json()
        return_data = ReturnRequest(**body)
    except (json.JSONDecodeError, ValidationError) as e:
        return JSONResponse(
            status_code=400,
            content={"detail": f"请求数据错误: {str(e)}"}
        )

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        event = row_to_event(row)

        if event.status not in ["已转办", "已回访"]:
            return JSONResponse(
                status_code=400,
                content={"detail": f"当前状态{event.status}不允许退回"}
            )

        current_version = event.version
        now = get_current_datetime()

        result = conn.execute(
            """
            UPDATE medical_events
            SET status = ?, current_handler = created_by, updated_at = ?, version = version + 1, is_missing_material = 1
            WHERE id = ? AND version = ?
            """,
            ("已退回", now, event_id, current_version),
        )

        if result.rowcount == 0:
            return JSONResponse(
                status_code=409,
                content={"detail": "并发冲突，请刷新后重试"}
            )

        conn.execute(
            """
            INSERT INTO processing_records
            (event_id, action, operator, operator_role, status_before, status_after, evidence, remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event_id,
                "退回",
                user.id,
                user.role,
                event.status,
                "已退回",
                return_data.evidence or "材料不齐全或信息不完整",
                f"退回原因: {return_data.reason}; {return_data.remark or ''}",
            ),
        )

        conn.execute(
            """
            INSERT INTO exception_reasons
            (event_id, exception_type, reason, detail)
            VALUES (?, ?, ?, ?)
            """,
            (event_id, "退回", return_data.reason, return_data.remark),
        )

        conn.execute(
            """
            INSERT INTO audit_notes
            (event_id, note_type, content, author)
            VALUES (?, ?, ?, ?)
            """,
            (event_id, "退回说明", return_data.reason, user.id),
        )

        updated_row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()
        updated_event = row_to_event(updated_row)

        return JSONResponse(event_to_response(conn, updated_event))


async def batch_assign(request: Request):
    user = get_current_user(request)

    if user.role != "质控医生":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有质控医生可以批量转办"}
        )

    try:
        body = await request.json()
        batch_data = BatchAssignRequest(**body)
    except (json.JSONDecodeError, ValidationError) as e:
        return JSONResponse(
            status_code=400,
            content={"detail": f"请求数据错误: {str(e)}"}
        )

    success_count = 0
    fail_count = 0
    results = []

    with get_db_context() as conn:
        handler_row = conn.execute(
            "SELECT id, name, role FROM users WHERE id = ?",
            (batch_data.handler_id,)
        ).fetchone()

        if not handler_row:
            return JSONResponse(
                status_code=400,
                content={"detail": "指定的处理人不存在"}
            )

        if handler_row["role"] != "质控医生":
            return JSONResponse(
                status_code=400,
                content={"detail": "批量转办处理人必须是质控医生"}
            )

        for event_id in batch_data.event_ids:
            try:
                row = conn.execute(
                    "SELECT * FROM medical_events WHERE id = ?",
                    (event_id,)
                ).fetchone()

                if not row:
                    fail_count += 1
                    results.append({"id": event_id, "success": False, "error": "事件单不存在"})
                    continue

                event = row_to_event(row)

                if event.status not in ["待分派", "已退回"]:
                    fail_count += 1
                    results.append({"id": event_id, "success": False, "error": f"状态{event.status}不允许转办"})
                    continue

                current_version = event.version
                now = get_current_datetime()

                result = conn.execute(
                    """
                    UPDATE medical_events
                    SET status = ?, current_handler = ?, updated_at = ?, version = version + 1, is_missing_material = 0
                    WHERE id = ? AND version = ?
                    """,
                    ("已转办", batch_data.handler_id, now, event_id, current_version),
                )

                if result.rowcount == 0:
                    fail_count += 1
                    results.append({"id": event_id, "success": False, "error": "并发冲突"})
                    continue

                conn.execute(
                    """
                    INSERT INTO processing_records
                    (event_id, action, operator, operator_role, status_before, status_after, evidence, remark)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        event_id,
                        "转办",
                        user.id,
                        user.role,
                        event.status,
                        "已转办",
                        f"批量转办给{handler_row['name']}({handler_row['role']})",
                        batch_data.remark,
                    ),
                )

                success_count += 1
                results.append({"id": event_id, "success": True})

            except Exception as e:
                fail_count += 1
                results.append({"id": event_id, "success": False, "error": str(e)})

        return JSONResponse({
            "success_count": success_count,
            "fail_count": fail_count,
            "results": results,
        })


async def batch_review(request: Request):
    user = get_current_user(request)

    if user.role != "医务部主任":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有医务部主任可以批量复核"}
        )

    try:
        body = await request.json()
        batch_data = BatchReviewRequest(**body)
    except (json.JSONDecodeError, ValidationError) as e:
        return JSONResponse(
            status_code=400,
            content={"detail": f"请求数据错误: {str(e)}"}
        )

    success_count = 0
    fail_count = 0
    results = []

    with get_db_context() as conn:
        for event_id in batch_data.event_ids:
            try:
                row = conn.execute(
                    "SELECT * FROM medical_events WHERE id = ?",
                    (event_id,)
                ).fetchone()

                if not row:
                    fail_count += 1
                    results.append({"id": event_id, "success": False, "error": "事件单不存在"})
                    continue

                event = row_to_event(row)

                if event.status != "已回访":
                    fail_count += 1
                    results.append({"id": event_id, "success": False, "error": f"状态{event.status}不允许归档"})
                    continue

                current_version = event.version
                now = get_current_datetime()

                result = conn.execute(
                    """
                    UPDATE medical_events
                    SET status = ?, current_handler = ?, updated_at = ?, version = version + 1
                    WHERE id = ? AND version = ?
                    """,
                    ("已归档", user.id, now, event_id, current_version),
                )

                if result.rowcount == 0:
                    fail_count += 1
                    results.append({"id": event_id, "success": False, "error": "并发冲突"})
                    continue

                conn.execute(
                    """
                    INSERT INTO processing_records
                    (event_id, action, operator, operator_role, status_before, status_after, evidence, remark)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        event_id,
                        "复核",
                        user.id,
                        user.role,
                        event.status,
                        "已归档",
                        "批量复核归档",
                        batch_data.remark,
                    ),
                )

                success_count += 1
                results.append({"id": event_id, "success": True})

            except Exception as e:
                fail_count += 1
                results.append({"id": event_id, "success": False, "error": str(e)})

        return JSONResponse({
            "success_count": success_count,
            "fail_count": fail_count,
            "results": results,
        })


async def import_events(request: Request):
    user = get_current_user(request)

    if user.role != "医务部主任":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有医务部主任可以批量导入"}
        )

    form = await request.form()
    file = form.get("file")
    import_type = form.get("import_type", "新增")

    if not file:
        return JSONResponse(
            status_code=400,
            content={"detail": "未上传文件"}
        )

    if import_type not in ["新增", "覆盖", "冲突"]:
        return JSONResponse(
            status_code=400,
            content={"detail": "import_type 必须是 新增、覆盖 或 冲突"}
        )

    content = await file.read()
    text_content = content.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text_content))

    batch_no = generate_import_batch_no()
    total_count = 0
    success_count = 0
    fail_count = 0
    fail_details = []

    with get_db_context() as conn:
        for idx, row in enumerate(reader, start=2):
            total_count += 1
            try:
                event_no = row.get("event_no", "").strip()
                if not event_no:
                    event_no = generate_event_no()

                patient_name = row.get("patient_name", "").strip()
                patient_id = row.get("patient_id", "").strip()
                department = row.get("department", "").strip()
                event_type = row.get("event_type", "").strip()
                event_level = row.get("event_level", "").strip()
                event_date = row.get("event_date", "").strip()
                description = row.get("description", "").strip()

                if not all([patient_name, patient_id, department, event_type, event_level, event_date]):
                    raise ValueError("必填字段不能为空")

                existing = conn.execute(
                    "SELECT id, version FROM medical_events WHERE event_no = ?",
                    (event_no,)
                ).fetchone()

                now = get_current_datetime()

                if existing:
                    if import_type == "新增":
                        raise ValueError(f"事件单号 {event_no} 已存在")
                    elif import_type == "冲突":
                        fail_detail_item = {
                            "row": idx,
                            "event_no": event_no,
                            "patient_name": patient_name,
                            "patient_id": patient_id,
                            "department": department,
                            "event_type": event_type,
                            "event_level": event_level,
                            "event_date": event_date,
                            "description": description,
                            "error": "冲突：事件单号已存在",
                        }
                        fail_details.append(fail_detail_item)
                        fail_count += 1

                        conn.execute(
                            """
                            UPDATE medical_events SET conflict_flag = 1 WHERE id = ?
                            """,
                            (existing["id"],),
                        )
                        conflict_description = (
                            f"原始行：患者{patient_name}({patient_id})，"
                            f"{department}，{event_type}/{event_level}，"
                            f"{event_date}；描述：{description or '无'}"
                        )
                        conn.execute(
                            """
                            INSERT INTO processing_records
                            (event_id, action, operator, operator_role, evidence, remark, description)
                            VALUES (?, ?, ?, ?, ?, ?, ?)
                            """,
                            (existing["id"], "导入冲突", user.id, user.role, f"批量导入冲突检测，批次：{batch_no}", f"行{idx}: 事件单号{event_no}已存在", conflict_description),
                        )
                        conn.execute(
                            """
                            INSERT INTO audit_notes
                            (event_id, note_type, content, author)
                            VALUES (?, ?, ?, ?)
                            """,
                            (existing["id"], "导入冲突", f"批次{batch_no}导入冲突：事件单号{event_no}已存在，行{idx}", user.id),
                        )
                        conn.execute(
                            """
                            INSERT INTO exception_reasons
                            (event_id, exception_type, reason, detail)
                            VALUES (?, ?, ?, ?)
                            """,
                            (existing["id"], "导入冲突", f"事件单号{event_no}已存在", f"批次{batch_no}，行{idx}，导入行原始数据：患者{patient_name}({patient_id})，{department}，{event_type}/{event_level}，{event_date}；描述：{description or '无'}"),
                        )
                        continue
                    elif import_type == "覆盖":
                        current_version = existing["version"]
                        result = conn.execute(
                            """
                            UPDATE medical_events
                            SET patient_name = ?, patient_id = ?, department = ?, event_type = ?,
                                event_level = ?, event_date = ?, description = ?, updated_at = ?,
                                version = version + 1, conflict_flag = 0
                            WHERE id = ? AND version = ?
                            """,
                            (
                                patient_name, patient_id, department, event_type,
                                event_level, event_date, description, now,
                                existing["id"], current_version,
                            ),
                        )
                        if result.rowcount == 0:
                            raise ValueError("并发冲突，更新失败")

                        conn.execute(
                            """
                            INSERT INTO processing_records
                            (event_id, action, operator, operator_role, status_before, status_after, evidence, remark)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                            """,
                            (existing["id"], "导入更新", user.id, user.role, None, None, f"批量导入覆盖，批次：{batch_no}", f"更新患者{patient_name}({patient_id})信息"),
                        )
                        conn.execute(
                            """
                            INSERT INTO audit_notes
                            (event_id, note_type, content, author)
                            VALUES (?, ?, ?, ?)
                            """,
                            (existing["id"], "导入更新", f"批次{batch_no}覆盖更新：患者{patient_name}，行{idx}", user.id),
                        )
                        success_count += 1
                else:
                    cursor = conn.execute(
                        """
                        INSERT INTO medical_events
                        (event_no, patient_name, patient_id, department, event_type, event_level,
                         event_date, description, status, created_at, updated_at, created_by, version)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            event_no, patient_name, patient_id, department, event_type, event_level,
                            event_date, description, "待分派", now, now, user.id, 1,
                        ),
                    )
                    event_id = cursor.lastrowid

                    conn.execute(
                        """
                        INSERT INTO processing_records
                        (event_id, action, operator, operator_role, status_before, status_after, evidence, remark)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (event_id, "导入创建", user.id, user.role, None, "待分派", f"批量导入新增，批次：{batch_no}", f"患者{patient_name}({patient_id})"),
                    )
                    success_count += 1

            except Exception as e:
                fail_count += 1
                fail_detail_item = {
                    "row": idx,
                    "event_no": row.get("event_no", ""),
                    "patient_name": row.get("patient_name", ""),
                    "patient_id": row.get("patient_id", ""),
                    "department": row.get("department", ""),
                    "event_type": row.get("event_type", ""),
                    "event_level": row.get("event_level", ""),
                    "event_date": row.get("event_date", ""),
                    "description": row.get("description", ""),
                    "error": str(e),
                }
                fail_details.append(fail_detail_item)

                existing_for_fail = conn.execute(
                    "SELECT id FROM medical_events WHERE event_no = ?",
                    (event_no,),
                ).fetchone()
                if existing_for_fail:
                    fail_description = (
                        f"原始行：患者{row.get('patient_name', '')}({row.get('patient_id', '')})，"
                        f"{row.get('department', '')}，{row.get('event_type', '')}/{row.get('event_level', '')}，"
                        f"{row.get('event_date', '')}；描述：{row.get('description', '') or '无'}"
                    )
                    conn.execute(
                        """
                        INSERT INTO processing_records
                        (event_id, action, operator, operator_role, evidence, remark, description)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (existing_for_fail["id"], "导入失败", user.id, user.role, f"批量导入失败，批次：{batch_no}", f"行{idx}: {str(e)}", fail_description),
                    )
                    conn.execute(
                        """
                        INSERT INTO audit_notes
                        (event_id, note_type, content, author)
                        VALUES (?, ?, ?, ?)
                        """,
                        (existing_for_fail["id"], "导入失败", f"批次{batch_no}导入失败：行{idx}，原因: {str(e)}", user.id),
                    )
                    conn.execute(
                        """
                        INSERT INTO exception_reasons
                        (event_id, exception_type, reason, detail)
                        VALUES (?, ?, ?, ?)
                        """,
                        (existing_for_fail["id"], "导入失败", str(e), f"批次{batch_no}，行{idx}，原始行：患者{patient_name}({patient_id})，{row.get('department', '')}，{row.get('event_type', '')}/{row.get('event_level', '')}，{row.get('event_date', '')}；描述：{row.get('description', '') or '无'}"),
                    )

        status = "成功" if fail_count == 0 else ("部分失败" if success_count > 0 else "失败")

        conn.execute(
            """
            INSERT INTO import_records
            (import_batch_no, file_name, total_count, success_count, fail_count,
             import_type, status, fail_details)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                batch_no,
                file.filename,
                total_count,
                success_count,
                fail_count,
                import_type,
                status,
                json.dumps(fail_details, ensure_ascii=False) if fail_details else None,
            ),
        )

        return JSONResponse({
            "import_batch_no": batch_no,
            "total_count": total_count,
            "success_count": success_count,
            "fail_count": fail_count,
            "status": status,
            "fail_details": fail_details,
        })


async def get_imports(request: Request):
    user = get_current_user(request)

    if user.role != "医务部主任":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有医务部主任可以查看导入记录"}
        )

    with get_db_context() as conn:
        rows = conn.execute(
            "SELECT * FROM import_records ORDER BY created_at DESC"
        ).fetchall()
        records = []
        for r in rows:
            rec = row_to_import_record(r)
            records.append({
                "id": rec.id,
                "import_batch_no": rec.import_batch_no,
                "file_name": rec.file_name,
                "total_count": rec.total_count,
                "success_count": rec.success_count,
                "fail_count": rec.fail_count,
                "import_type": rec.import_type,
                "status": rec.status,
                "created_at": rec.created_at,
                "retry_count": rec.retry_count,
                "fail_details": json.loads(rec.fail_details) if rec.fail_details else None,
            })

        return JSONResponse(records)


async def retry_import(request: Request):
    import_id = int(request.path_params["id"])
    user = get_current_user(request)

    if user.role != "医务部主任":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有医务部主任可以重试导入"}
        )

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM import_records WHERE id = ?",
            (import_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "导入记录不存在"}
            )

        import_rec = row_to_import_record(row)

        if not import_rec.fail_details:
            return JSONResponse(
                status_code=400,
                content={"detail": "没有失败记录需要重试"}
            )

        fail_details = json.loads(import_rec.fail_details)
        success_count = 0
        remaining_fails = []

        for fail_item in fail_details:
            try:
                event_no = fail_item.get("event_no", "").strip()
                patient_name = fail_item.get("patient_name", "").strip()
                patient_id = fail_item.get("patient_id", "").strip()
                department = fail_item.get("department", "").strip()
                event_type = fail_item.get("event_type", "").strip()
                event_level = fail_item.get("event_level", "").strip()
                event_date = fail_item.get("event_date", "").strip()
                description = fail_item.get("description", "").strip()
                original_error = fail_item.get("error", "")

                if not event_no:
                    event_no = generate_event_no()

                existing = conn.execute(
                    "SELECT id, version FROM medical_events WHERE event_no = ?",
                    (event_no,)
                ).fetchone()

                if existing:
                    raise ValueError(f"事件单号 {event_no} 已存在")

                if not all([patient_name, patient_id, department, event_type, event_level, event_date]):
                    raise ValueError("必要信息缺失：patient_name, patient_id, department, event_type, event_level, event_date 均为必填")

                now = get_current_datetime()
                retry_description = (
                    f"原始行：患者{patient_name}({patient_id})，"
                    f"{department}，{event_type}/{event_level}，{event_date}；"
                    f"描述：{description or '无'}；原失败原因：{original_error}"
                )
                cursor = conn.execute(
                    """
                    INSERT INTO medical_events
                    (event_no, patient_name, patient_id, department, event_type, event_level,
                     event_date, description, status, created_at, updated_at, created_by, version)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        event_no,
                        patient_name,
                        patient_id,
                        department,
                        event_type,
                        event_level,
                        event_date,
                        description,
                        "待分派",
                        now,
                        now,
                        user.id,
                        1,
                    ),
                )
                event_id = cursor.lastrowid

                conn.execute(
                    """
                    INSERT INTO processing_records
                    (event_id, action, operator, operator_role, status_before, status_after, evidence, remark, description)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (event_id, "导入重试", user.id, user.role, None, "待分派", f"重试导入批次：{import_rec.import_batch_no}", f"原失败原因: {original_error}; 患者{patient_name}({patient_id})", retry_description),
                )

                conn.execute(
                    """
                    INSERT INTO audit_notes
                    (event_id, note_type, content, author)
                    VALUES (?, ?, ?, ?)
                    """,
                    (event_id, "导入重试", f"批次{import_rec.import_batch_no}重试导入成功：患者{patient_name}({patient_id})，原失败原因: {original_error}", user.id),
                )

                conn.execute(
                    """
                    INSERT INTO exception_reasons
                    (event_id, exception_type, reason, detail, handled, handled_at)
                    VALUES (?, ?, ?, ?, 1, ?)
                    """,
                    (
                        event_id,
                        "导入重试",
                        f"原失败原因：{original_error}",
                        f"批次{import_rec.import_batch_no}重试导入成功，原始行：患者{patient_name}({patient_id})，{department}，{event_type}/{event_level}，{event_date}；原描述：{description or '无'}",
                        now,
                    ),
                )

                success_count += 1

            except Exception as e:
                retry_error = str(e)
                fail_item["retry_error"] = retry_error
                remaining_fails.append(fail_item)

                existing_for_fail = conn.execute(
                    "SELECT id FROM medical_events WHERE event_no = ?",
                    (event_no,)
                ).fetchone()
                if existing_for_fail:
                    now = get_current_datetime()
                    conn.execute(
                        """
                        INSERT INTO processing_records
                        (event_id, action, operator, operator_role, evidence, remark)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (existing_for_fail["id"], "导入重试失败", user.id, user.role, f"重试导入批次：{import_rec.import_batch_no}", f"重试失败: {retry_error}"),
                    )
                    conn.execute(
                        """
                        INSERT INTO audit_notes
                        (event_id, note_type, content, author)
                        VALUES (?, ?, ?, ?)
                        """,
                        (existing_for_fail["id"], "导入重试失败", f"批次{import_rec.import_batch_no}重试失败：{retry_error}，患者{patient_name}", user.id),
                    )
                    conn.execute(
                        """
                        INSERT INTO exception_reasons
                        (event_id, exception_type, reason, detail)
                        VALUES (?, ?, ?, ?)
                        """,
                        (existing_for_fail["id"], "导入重试失败", retry_error, f"批次{import_rec.import_batch_no}，患者{patient_name}({patient_id})"),
                    )

        new_fail_count = len(remaining_fails)
        new_success_count = import_rec.success_count + success_count
        new_status = "成功" if new_fail_count == 0 else ("部分失败" if new_success_count > 0 else "失败")

        conn.execute(
            """
            UPDATE import_records
            SET success_count = ?, fail_count = ?, status = ?, retry_count = retry_count + 1,
                fail_details = ?, created_at = ?
            WHERE id = ?
            """,
            (
                new_success_count,
                new_fail_count,
                new_status,
                json.dumps(remaining_fails, ensure_ascii=False) if remaining_fails else None,
                get_current_datetime(),
                import_id,
            ),
        )

        return JSONResponse({
            "import_batch_no": import_rec.import_batch_no,
            "retry_success_count": success_count,
            "remaining_fail_count": new_fail_count,
            "total_success_count": new_success_count,
            "total_fail_count": new_fail_count,
            "status": new_status,
            "remaining_fails": remaining_fails,
        })


async def upload_attachment(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    if user.role != "科室秘书":
        return JSONResponse(
            status_code=403,
            content={"detail": "只有科室秘书可以上传附件"}
        )

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        event = row_to_event(row)

        if event.created_by != user.id:
            return JSONResponse(
                status_code=403,
                content={"detail": "只能为自己创建的事件单上传附件"}
            )

        form = await request.form()
        file = form.get("file")

        if not file:
            return JSONResponse(
                status_code=400,
                content={"detail": "未上传文件"}
            )

        event_dir = os.path.join(UPLOAD_DIR, str(event_id))
        os.makedirs(event_dir, exist_ok=True)

        file_path = os.path.join(event_dir, file.filename)
        content = await file.read()

        with open(file_path, "wb") as f:
            f.write(content)

        file_size = len(content)

        cursor = conn.execute(
            """
            INSERT INTO attachments
            (event_id, file_name, file_path, file_size, upload_by)
            VALUES (?, ?, ?, ?, ?)
            """,
            (event_id, file.filename, file_path, file_size, user.id),
        )

        att_id = cursor.lastrowid

        conn.execute(
            """
            INSERT INTO processing_records
            (event_id, action, operator, operator_role, evidence, remark)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (event_id, "补正", user.id, user.role, f"上传附件: {file.filename}", None),
        )

        conn.execute(
            """
            UPDATE medical_events
            SET is_missing_material = 0, updated_at = ?, version = version + 1
            WHERE id = ?
            """,
            (get_current_datetime(), event_id),
        )

        if event.status == "已退回":
            conn.execute(
                """
                UPDATE medical_events
                SET status = ?, updated_at = ?, version = version + 1
                WHERE id = ?
                """,
                ("待分派", get_current_datetime(), event_id),
            )

            conn.execute(
                """
                INSERT INTO processing_records
                (event_id, action, operator, operator_role, status_before, status_after, evidence, remark)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (event_id, "补正", user.id, user.role, "已退回", "待分派", "上传附件后状态变更", None),
            )

        att_row = conn.execute(
            "SELECT a.*, u.name as uploader_name FROM attachments a LEFT JOIN users u ON a.upload_by = u.id WHERE a.id = ?",
            (att_id,)
        ).fetchone()
        att = row_to_attachment(att_row)

        return JSONResponse({
            "id": att.id,
            "event_id": att.event_id,
            "file_name": att.file_name,
            "file_size": att.file_size,
            "upload_by": att.upload_by,
            "upload_at": att.upload_at,
            "upload_by_name": att_row["uploader_name"],
        }, status_code=201)


async def get_attachments(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        event = row_to_event(row)

        if user.role == "科室秘书" and event.created_by != user.id:
            return JSONResponse(
                status_code=403,
                content={"detail": "无权查看此事件单的附件"}
            )

        att_rows = conn.execute(
            "SELECT a.*, u.name as uploader_name FROM attachments a LEFT JOIN users u ON a.upload_by = u.id WHERE a.event_id = ? ORDER BY a.upload_at DESC",
            (event_id,)
        ).fetchall()

        attachments = []
        for r in att_rows:
            att = row_to_attachment(r)
            attachments.append({
                "id": att.id,
                "event_id": att.event_id,
                "file_name": att.file_name,
                "file_size": att.file_size,
                "upload_by": att.upload_by,
                "upload_at": att.upload_at,
                "upload_by_name": r["uploader_name"],
            })

        return JSONResponse(attachments)


async def get_exceptions(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        event = row_to_event(row)

        if user.role == "科室秘书" and event.created_by != user.id:
            return JSONResponse(
                status_code=403,
                content={"detail": "无权查看此事件单的异常记录"}
            )

        exc_rows = conn.execute(
            "SELECT * FROM exception_reasons WHERE event_id = ? ORDER BY created_at DESC",
            (event_id,)
        ).fetchall()

        exceptions = [row_to_exception_reason(r).__dict__ for r in exc_rows]
        return JSONResponse(exceptions)


async def create_exception(request: Request):
    event_id = int(request.path_params["id"])
    user = get_current_user(request)

    if user.role not in ["质控医生", "医务部主任"]:
        return JSONResponse(
            status_code=403,
            content={"detail": "只有质控医生或医务部主任可以添加异常记录"}
        )

    try:
        body = await request.json()
        exc_data = ExceptionCreate(**body)
    except (json.JSONDecodeError, ValidationError) as e:
        return JSONResponse(
            status_code=400,
            content={"detail": f"请求数据错误: {str(e)}"}
        )

    with get_db_context() as conn:
        row = conn.execute(
            "SELECT * FROM medical_events WHERE id = ?",
            (event_id,)
        ).fetchone()

        if not row:
            return JSONResponse(
                status_code=404,
                content={"detail": "事件单不存在"}
            )

        cursor = conn.execute(
            """
            INSERT INTO exception_reasons
            (event_id, exception_type, reason, detail)
            VALUES (?, ?, ?, ?)
            """,
            (event_id, exc_data.exception_type, exc_data.reason, exc_data.detail),
        )

        exc_id = cursor.lastrowid

        if exc_data.exception_type == "缺材料":
            conn.execute(
                "UPDATE medical_events SET is_missing_material = 1 WHERE id = ?",
                (event_id,)
            )
        elif exc_data.exception_type == "逾期":
            conn.execute(
                "UPDATE medical_events SET is_overdue = 1 WHERE id = ?",
                (event_id,)
            )
        elif exc_data.exception_type == "并发冲突":
            conn.execute(
                "UPDATE medical_events SET conflict_flag = 1 WHERE id = ?",
                (event_id,)
            )

        conn.execute(
            """
            INSERT INTO audit_notes
            (event_id, note_type, content, author)
            VALUES (?, ?, ?, ?)
            """,
            (event_id, "异常记录", f"{exc_data.exception_type}: {exc_data.reason}", user.id),
        )

        exc_row = conn.execute(
            "SELECT * FROM exception_reasons WHERE id = ?",
            (exc_id,)
        ).fetchone()
        exception = row_to_exception_reason(exc_row)

        return JSONResponse(exception.__dict__, status_code=201)


async def get_users(request: Request):
    user = get_current_user(request)

    with get_db_context() as conn:
        if user.role == "科室秘书":
            rows = conn.execute(
                "SELECT id, username, role, department, name FROM users WHERE role IN ('质控医生', '医务部主任') ORDER BY role"
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, username, role, department, name FROM users ORDER BY role"
            ).fetchall()

        users = [dict(r) for r in rows]
        return JSONResponse(users)


routes = [
    Route("/health", health_check, methods=["GET"]),
    Route("/api/auth/login", login, methods=["POST"]),
    Route("/api/auth/me", get_me, methods=["GET"]),
    Route("/api/users", get_users, methods=["GET"]),
    Route("/api/events", get_events, methods=["GET"]),
    Route("/api/events/{id:int}", get_event, methods=["GET"]),
    Route("/api/events", create_event, methods=["POST"]),
    Route("/api/events/{id:int}", update_event, methods=["PUT"]),
    Route("/api/events/{id:int}", delete_event, methods=["DELETE"]),
    Route("/api/events/{id:int}/assign", assign_event, methods=["POST"]),
    Route("/api/events/{id:int}/visit", visit_event, methods=["POST"]),
    Route("/api/events/{id:int}/review", review_event, methods=["POST"]),
    Route("/api/events/{id:int}/return", return_event, methods=["POST"]),
    Route("/api/events/{id:int}/supplement", supplement_event, methods=["POST"]),
    Route("/api/events/batch/assign", batch_assign, methods=["POST"]),
    Route("/api/events/batch/review", batch_review, methods=["POST"]),
    Route("/api/events/import", import_events, methods=["POST"]),
    Route("/api/imports", get_imports, methods=["GET"]),
    Route("/api/imports/{id:int}/retry", retry_import, methods=["POST"]),
    Route("/api/events/{id:int}/attachments", upload_attachment, methods=["POST"]),
    Route("/api/events/{id:int}/attachments", get_attachments, methods=["GET"]),
    Route("/api/events/{id:int}/exceptions", get_exceptions, methods=["GET"]),
    Route("/api/events/{id:int}/exceptions", create_exception, methods=["POST"]),
    Mount("/uploads", app=StaticFiles(directory=UPLOAD_DIR), name="uploads"),
]

app = Starlette(debug=True, routes=routes, middleware=middleware)
