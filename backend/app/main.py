import json
from datetime import datetime, timedelta
from typing import Optional
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse, PlainTextResponse
from starlette.routing import Route, Mount
from starlette.requests import Request

from .database import get_db
from .auth import (
    init_demo_users,
    verify_password,
    create_token,
    get_current_user,
    TOKEN_HEADER,
    active_tokens,
)
from .validation import (
    validate_transition,
    validate_version,
    check_materials_complete,
    log_action,
    STATUS_LABELS,
    ROLE_LABELS,
    EXCEPTION_TYPES,
)
from .demo_data import seed_demo_data


FRONTEND_PORT = 3010
BACKEND_PORT = 8010


def row_to_dict(row) -> dict:
    if row is None:
        return {}
    return {k: row[k] for k in row.keys()}


def rows_to_dict_list(rows) -> list:
    return [row_to_dict(r) for r in rows]


async def health_check(request: Request):
    return JSONResponse({
        "status": "ok",
        "service": "食品检测机构-批量导入后校验复检记录系统",
        "backend_port": BACKEND_PORT,
        "frontend_port": FRONTEND_PORT,
        "timestamp": datetime.now().isoformat(),
    })


async def login(request: Request):
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"success": False, "error": "请求格式错误"}, status_code=400)
    username = body.get("username", "")
    password = body.get("password", "")
    if not username or not password:
        return JSONResponse({"success": False, "error": "用户名和密码不能为空"}, status_code=400)
    with get_db() as conn:
        user_row = conn.execute(
            "SELECT * FROM users WHERE username = ?", (username,)
        ).fetchone()
    if not user_row:
        return JSONResponse({"success": False, "error": "用户不存在"}, status_code=401)
    if not verify_password(password, user_row["password_hash"]):
        return JSONResponse({"success": False, "error": "密码错误"}, status_code=401)
    user = row_to_dict(user_row)
    token = create_token(user)
    resp = JSONResponse({
        "success": True,
        "token": token,
        "user": {
            "id": user["id"],
            "username": user["username"],
            "real_name": user["real_name"],
            "role": user["role"],
            "role_label": ROLE_LABELS.get(user["role"], user["role"]),
        },
    })
    resp.set_cookie(TOKEN_HEADER, token, httponly=False, samesite="lax")
    return resp


async def logout(request: Request):
    user = get_current_user(request)
    token = request.headers.get(TOKEN_HEADER) or request.cookies.get(TOKEN_HEADER)
    if token and token in active_tokens:
        del active_tokens[token]
    resp = JSONResponse({"success": True})
    resp.delete_cookie(TOKEN_HEADER)
    return resp


async def me(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"success": False, "error": "未登录"}, status_code=401)
    return JSONResponse({
        "success": True,
        "user": {
            "username": user["username"],
            "real_name": user["real_name"],
            "role": user["role"],
            "role_label": ROLE_LABELS.get(user["role"], user["role"]),
        },
    })


async def list_records(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"success": False, "error": "未登录"}, status_code=401)
    qp = request.query_params
    status = qp.get("status")
    keyword = qp.get("keyword")
    batch_no = qp.get("batch_no")
    handler = qp.get("handler")
    exception_type = qp.get("exception_type")

    where_clauses = []
    params = []
    if status:
        where_clauses.append("status = ?")
        params.append(status)
    if batch_no:
        where_clauses.append("batch_no = ?")
        params.append(batch_no)
    if handler:
        where_clauses.append("current_handler = ?")
        params.append(handler)
    if exception_type:
        where_clauses.append("exception_type = ?")
        params.append(exception_type)
    if keyword:
        where_clauses.append(
            "(sample_name LIKE ? OR sample_code LIKE ? OR record_no LIKE ? OR applicant LIKE ?)"
        )
        kw = f"%{keyword}%"
        params.extend([kw, kw, kw, kw])

    sql = "SELECT * FROM review_records"
    if where_clauses:
        sql += " WHERE " + " AND ".join(where_clauses)
    sql += " ORDER BY id DESC"

    with get_db() as conn:
        rows = conn.execute(sql, params).fetchall()
        records = rows_to_dict_list(rows)
        for r in records:
            r["status_label"] = STATUS_LABELS.get(r["status"], r["status"])
            r["exception_type_label"] = EXCEPTION_TYPES.get(r["exception_type"], "")
            r["handler_name"] = r["current_handler"] or "未分配"
            att_count = conn.execute(
                "SELECT COUNT(*) as cnt FROM attachments WHERE record_id = ?", (r["id"],)
            ).fetchone()
            r["attachment_count"] = att_count["cnt"] if att_count else 0

    return JSONResponse({"success": True, "data": records})


async def get_record(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"success": False, "error": "未登录"}, status_code=401)
    record_id = request.path_params.get("id")
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM review_records WHERE id = ?", (record_id,)
        ).fetchone()
        if not row:
            return JSONResponse({"success": False, "error": "记录不存在"}, status_code=404)
        record = row_to_dict(row)
        record["status_label"] = STATUS_LABELS.get(record["status"], record["status"])
        record["exception_type_label"] = EXCEPTION_TYPES.get(record["exception_type"], "")

        atts = conn.execute(
            "SELECT * FROM attachments WHERE record_id = ? ORDER BY id", (record_id,)
        ).fetchall()
        record["attachments"] = rows_to_dict_list(atts)

        logs = conn.execute(
            "SELECT * FROM processing_logs WHERE record_id = ? ORDER BY id DESC", (record_id,)
        ).fetchall()
        record["logs"] = []
        for l in logs:
            ld = row_to_dict(l)
            ld["operator_role_label"] = ROLE_LABELS.get(ld["operator_role"], ld["operator_role"])
            ld["exception_type_label"] = EXCEPTION_TYPES.get(ld["exception_type"], "")
            record["logs"].append(ld)

        notes = conn.execute(
            "SELECT * FROM audit_notes WHERE record_id = ? ORDER BY id DESC", (record_id,)
        ).fetchall()
        record["audit_notes"] = []
        for n in notes:
            nd = row_to_dict(n)
            nd["operator_role_label"] = ROLE_LABELS.get(nd["operator_role"], nd["operator_role"])
            record["audit_notes"].append(nd)

    return JSONResponse({"success": True, "data": record})


async def create_record(request: Request):
    user = get_current_user(request)
    if not user or user["role"] != "receiver":
        return JSONResponse({"success": False, "error": "仅收样员可创建复检记录", "exception_type": "permission"}, status_code=403)
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"success": False, "error": "请求格式错误"}, status_code=400)

    required = ["sample_name", "sample_code", "inspection_type", "original_result"]
    for f in required:
        if not body.get(f):
            return JSONResponse({"success": False, "error": f"缺少必填字段: {f}", "exception_type": "material"}, status_code=400)

    record_no = body.get("record_no") or f"FJ{datetime.now().strftime('%Y%m%d%H%M%S')}"

    with get_db() as conn:
        existing = conn.execute(
            "SELECT id FROM review_records WHERE record_no = ?", (record_no,)
        ).fetchone()
        if existing:
            return JSONResponse({"success": False, "error": f"记录编号 {record_no} 已存在，请勿重复提交", "exception_type": "status"}, status_code=409)

        deadline = body.get("deadline") or (datetime.now() + timedelta(days=7)).isoformat()
        cur = conn.execute(
            """INSERT INTO review_records
               (batch_no, record_no, sample_name, sample_code, source, applicant,
                applicant_dept, inspection_type, original_result, review_result,
                status, current_handler, deadline, materials_complete, missing_materials,
                created_by, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                body.get("batch_no"), record_no, body["sample_name"], body["sample_code"],
                body.get("source", "手动录入"), body.get("applicant"), body.get("applicant_dept"),
                body["inspection_type"], body["original_result"], body.get("review_result", ""),
                "pending", user["username"], deadline,
                int(body.get("materials_complete", 1)), body.get("missing_materials", ""),
                user["username"], body.get("remark", ""),
            ),
        )
        record_id = cur.lastrowid
        log_action(conn, record_id, "创建复检记录", None, "pending", user, "success", note=body.get("remark", "手动创建"))

    return JSONResponse({"success": True, "data": {"id": record_id, "record_no": record_no}})


async def update_record(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"success": False, "error": "未登录"}, status_code=401)
    record_id = request.path_params.get("id")
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"success": False, "error": "请求格式错误"}, status_code=400)

    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM review_records WHERE id = ?", (record_id,)
        ).fetchone()
        if not row:
            return JSONResponse({"success": False, "error": "记录不存在"}, status_code=404)
        record = row_to_dict(row)

        ok, err = validate_version(record, body.get("version", record["version"]))
        if not ok:
            log_action(conn, record_id, "更新记录", record["status"], record["status"], user, "failed",
                       exception_type="status", exception_reason=err)
            return JSONResponse({"success": False, "error": err, "exception_type": "status"}, status_code=409)

        if record["status"] == "reviewed":
            return JSONResponse({"success": False, "error": "已复查记录不可修改", "exception_type": "status"}, status_code=400)

        if user["role"] == "engineer" and record["current_handler"] != user["username"]:
            return JSONResponse({"success": False, "error": "越权操作：非当前处理人", "exception_type": "permission"}, status_code=403)
        if user["role"] == "receiver" and record["created_by"] != user["username"] and record["current_handler"] != user["username"]:
            return JSONResponse({"success": False, "error": "越权操作：仅创建人或当前处理人可修改", "exception_type": "permission"}, status_code=403)

        updates = []
        params = []
        for field in ["sample_name", "sample_code", "applicant", "applicant_dept",
                      "inspection_type", "original_result", "review_result", "deadline",
                      "materials_complete", "missing_materials", "remark", "exception_type", "exception_reason"]:
            if field in body:
                updates.append(f"{field} = ?")
                params.append(body[field])
        if updates:
            updates.append("version = version + 1")
            updates.append("updated_at = CURRENT_TIMESTAMP")
            params.append(record_id)
            conn.execute(f"UPDATE review_records SET {', '.join(updates)} WHERE id = ?", params)
            log_action(conn, record_id, "更新记录信息", record["status"], record["status"], user, "success", note=f"更新字段: {', '.join([u.split(' ')[0] for u in updates if '=' in u])}")

    return JSONResponse({"success": True})


async def transition_status(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"success": False, "error": "未登录"}, status_code=401)
    record_id = request.path_params.get("id")
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"success": False, "error": "请求格式错误"}, status_code=400)

    target_status = body.get("target_status")
    action = body.get("action", "状态变更")
    note = body.get("note", "")
    evidence = body.get("evidence", [])
    submitted_version = body.get("version", 1)

    if target_status not in STATUS_LABELS:
        return JSONResponse({"success": False, "error": "目标状态无效", "exception_type": "status"}, status_code=400)

    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM review_records WHERE id = ?", (record_id,)
        ).fetchone()
        if not row:
            return JSONResponse({"success": False, "error": "记录不存在"}, status_code=404)
        record = row_to_dict(row)

        ok, err = validate_version(record, submitted_version)
        if not ok:
            log_action(conn, record_id, action, record["status"], record["status"], user, "failed",
                       exception_type="status", exception_reason=err)
            return JSONResponse({"success": False, "error": err, "exception_type": "status"}, status_code=409)

        ok, exc_type, exc_reason = validate_transition(record, target_status, user, evidence)
        if not ok:
            log_action(conn, record_id, action, record["status"], record["status"], user, "failed",
                       exception_type=exc_type, exception_reason=exc_reason, evidence="、".join(evidence) if evidence else None, note=note)
            label = EXCEPTION_TYPES.get(exc_type, "")
            return JSONResponse({
                "success": False,
                "error": f"[{label}] {exc_reason}",
                "exception_type": exc_type,
                "exception_reason": exc_reason,
            }, status_code=400)

        handler_map = {
            "pending": {"receiver": "jiance", "engineer": "zhuren", "director": None},
            "exception": {"receiver": "shouyang", "engineer": "shouyang", "director": "shouyang"},
            "reviewed": {"director": None},
        }
        next_handler = handler_map.get(target_status, {}).get(user["role"])

        exc_updates = ""
        exc_params = []
        if target_status == "exception":
            exc_updates = ", exception_type = ?, exception_reason = ?"
            exc_params = [exc_type or body.get("exception_type"), exc_reason or body.get("exception_reason", note)]
        elif target_status != "exception":
            exc_updates = ", exception_type = NULL, exception_reason = NULL"

        conn.execute(
            f"""UPDATE review_records
                SET status = ?, current_handler = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
                {exc_updates}
                WHERE id = ?""",
            [target_status, next_handler, *exc_params, record_id],
        )

        log_action(
            conn, record_id, action, record["status"], target_status, user, "success",
            evidence="、".join(evidence) if evidence else None, note=note,
        )

        if note:
            conn.execute(
                "INSERT INTO audit_notes (record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)",
                (record_id, note, user["username"], user["role"]),
            )

    return JSONResponse({"success": True, "target_status": target_status, "next_handler": next_handler})


async def batch_transition(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"success": False, "error": "未登录"}, status_code=401)
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"success": False, "error": "请求格式错误"}, status_code=400)

    ids = body.get("ids", [])
    target_status = body.get("target_status")
    action = body.get("action", "批量状态变更")
    note = body.get("note", "")
    evidence = body.get("evidence", [])

    if not ids:
        return JSONResponse({"success": False, "error": "未选择记录"}, status_code=400)
    if target_status not in STATUS_LABELS:
        return JSONResponse({"success": False, "error": "目标状态无效", "exception_type": "status"}, status_code=400)

    results = []
    with get_db() as conn:
        for rid in ids:
            row = conn.execute(
                "SELECT * FROM review_records WHERE id = ?", (rid,)
            ).fetchone()
            if not row:
                results.append({"id": rid, "success": False, "error": "记录不存在", "exception_type": "status"})
                continue
            record = row_to_dict(row)

            ok, err = validate_version(record, body.get(f"version_{rid}", record["version"]))
            if not ok:
                log_action(conn, rid, action, record["status"], record["status"], user, "failed",
                           exception_type="status", exception_reason=err)
                results.append({"id": rid, "record_no": record["record_no"], "success": False,
                                "error": err, "exception_type": "status",
                                "exception_type_label": "状态问题"})
                continue

            ok, exc_type, exc_reason = validate_transition(record, target_status, user, evidence)
            if not ok:
                log_action(conn, rid, action, record["status"], record["status"], user, "failed",
                           exception_type=exc_type, exception_reason=exc_reason,
                           evidence="、".join(evidence) if evidence else None, note=note)
                results.append({"id": rid, "record_no": record["record_no"], "success": False,
                                "error": f"[{EXCEPTION_TYPES.get(exc_type, '')}] {exc_reason}",
                                "exception_type": exc_type,
                                "exception_type_label": EXCEPTION_TYPES.get(exc_type, "")})
                continue

            handler_map = {
                "pending": {"receiver": "jiance", "engineer": "zhuren", "director": None},
                "exception": {"receiver": "shouyang", "engineer": "shouyang", "director": "shouyang"},
                "reviewed": {"director": None},
            }
            next_handler = handler_map.get(target_status, {}).get(user["role"])

            exc_updates = ""
            exc_params = []
            if target_status == "exception":
                exc_updates = ", exception_type = ?, exception_reason = ?"
                exc_params = [exc_type or "status", exc_reason or note or "批量标记异常"]
            elif target_status != "exception":
                exc_updates = ", exception_type = NULL, exception_reason = NULL"

            conn.execute(
                f"""UPDATE review_records
                    SET status = ?, current_handler = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
                    {exc_updates}
                    WHERE id = ?""",
                [target_status, next_handler, *exc_params, rid],
            )
            log_action(
                conn, rid, action, record["status"], target_status, user, "success",
                evidence="、".join(evidence) if evidence else None, note=note,
            )
            results.append({"id": rid, "record_no": record["record_no"], "success": True,
                            "next_handler": next_handler})

    success_count = sum(1 for r in results if r["success"])
    failed_count = len(results) - success_count
    return JSONResponse({
        "success": True,
        "summary": {"total": len(results), "success": success_count, "failed": failed_count},
        "results": results,
    })


async def import_batch(request: Request):
    user = get_current_user(request)
    if not user or user["role"] != "receiver":
        return JSONResponse({"success": False, "error": "仅收样员可批量导入", "exception_type": "permission"}, status_code=403)
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"success": False, "error": "请求格式错误"}, status_code=400)

    records_data = body.get("records", [])
    source = body.get("source", "离线台账导入")
    batch_no = body.get("batch_no") or f"BATCH-{datetime.now().strftime('%Y%m%d-%H%M%S')}"

    if not records_data:
        return JSONResponse({"success": False, "error": "导入数据为空"}, status_code=400)

    results = []
    with get_db() as conn:
        cur_batch = conn.execute(
            "INSERT INTO import_batches (batch_no, source, total_count, imported_by) VALUES (?, ?, ?, ?)",
            (batch_no, source, len(records_data), user["username"]),
        )
        batch_id = cur_batch.lastrowid

        for idx, data in enumerate(records_data):
            record_no = data.get("record_no") or f"FJ{datetime.now().strftime('%Y%m%d%H%M%S')}{idx:03d}"
            required = ["sample_name", "sample_code", "inspection_type", "original_result"]
            missing = [f for f in required if not data.get(f)]
            if missing:
                conn.execute(
                    "INSERT INTO import_batch_items (batch_id, row_data, status, error_message) VALUES (?, ?, ?, ?)",
                    (batch_id, json.dumps(data, ensure_ascii=False), "failed", f"缺少必填字段: {', '.join(missing)}"),
                )
                results.append({"row": idx, "success": False, "record_no": record_no,
                                "error": f"缺少必填字段: {', '.join(missing)}", "exception_type": "material"})
                continue

            existing = conn.execute(
                "SELECT id FROM review_records WHERE record_no = ?", (record_no,)
            ).fetchone()
            conflict_reason = None
            if existing:
                if data.get("overwrite") is True:
                    conn.execute(
                        "UPDATE review_records SET sample_name=?, sample_code=?, applicant=?, inspection_type=?, original_result=?, version=version+1 WHERE id=?",
                        (data["sample_name"], data["sample_code"], data.get("applicant", ""),
                         data["inspection_type"], data["original_result"], existing["id"]),
                    )
                    conn.execute(
                        "INSERT INTO import_batch_items (batch_id, record_id, row_data, status, error_message) VALUES (?, ?, ?, ?, ?)",
                        (batch_id, existing["id"], json.dumps(data, ensure_ascii=False), "success", "覆盖导入"),
                    )
                    results.append({"row": idx, "success": True, "record_no": record_no, "note": "覆盖已存在记录"})
                    continue
                else:
                    conflict_reason = f"记录编号 {record_no} 已存在（可开启覆盖模式强制更新）"
                    conn.execute(
                        "INSERT INTO import_batch_items (batch_id, row_data, status, error_message) VALUES (?, ?, ?, ?)",
                        (batch_id, json.dumps(data, ensure_ascii=False), "duplicate", conflict_reason),
                    )
                    results.append({"row": idx, "success": False, "record_no": record_no,
                                    "error": conflict_reason, "exception_type": "status"})
                    continue

            if data.get("sample_code"):
                dup_code = conn.execute(
                    "SELECT id, record_no FROM review_records WHERE sample_code = ? AND status != 'reviewed'",
                    (data["sample_code"],)
                ).fetchone()
                if dup_code:
                    conflict_reason = f"样品编号 {data['sample_code']} 与在办记录 {dup_code['record_no']} 冲突（线上线下冲突）"
                    conn.execute(
                        "INSERT INTO import_batch_items (batch_id, row_data, status, error_message) VALUES (?, ?, ?, ?)",
                        (batch_id, json.dumps(data, ensure_ascii=False), "conflict", conflict_reason),
                    )
                    results.append({"row": idx, "success": False, "record_no": record_no,
                                    "error": conflict_reason, "exception_type": "status"})
                    continue

            deadline = data.get("deadline") or (datetime.now() + timedelta(days=7)).isoformat()
            cur = conn.execute(
                """INSERT INTO review_records
                   (batch_no, record_no, sample_name, sample_code, source, applicant,
                    applicant_dept, inspection_type, original_result, status, current_handler,
                    deadline, materials_complete, created_by, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    batch_no, record_no, data["sample_name"], data["sample_code"],
                    source, data.get("applicant", ""), data.get("applicant_dept", ""),
                    data["inspection_type"], data["original_result"],
                    "pending", user["username"], deadline,
                    int(data.get("materials_complete", 1)), user["username"],
                    data.get("remark", f"批量导入 - 批次 {batch_no}"),
                ),
            )
            record_id = cur.lastrowid
            log_action(conn, record_id, "批量导入创建", None, "pending", user, "success",
                       note=f"来源: {source}, 批次: {batch_no}")
            conn.execute(
                "INSERT INTO import_batch_items (batch_id, record_id, row_data, status) VALUES (?, ?, ?, ?)",
                (batch_id, record_id, json.dumps(data, ensure_ascii=False), "success"),
            )
            results.append({"row": idx, "success": True, "record_no": record_no, "id": record_id})

        success_count = sum(1 for r in results if r["success"])
        failed_count = len(results) - success_count
        conn.execute(
            "UPDATE import_batches SET success_count = ?, failed_count = ? WHERE id = ?",
            (success_count, failed_count, batch_id),
        )

    return JSONResponse({
        "success": True,
        "batch_no": batch_no,
        "summary": {"total": len(results), "success": success_count, "failed": failed_count},
        "results": results,
    })


async def list_batches(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"success": False, "error": "未登录"}, status_code=401)
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM import_batches ORDER BY id DESC").fetchall()
        batches = rows_to_dict_list(rows)
        for b in batches:
            items = conn.execute(
                "SELECT * FROM import_batch_items WHERE batch_id = ?", (b["id"],)
            ).fetchall()
            b["items"] = rows_to_dict_list(items)
    return JSONResponse({"success": True, "data": batches})


async def get_statistics(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"success": False, "error": "未登录"}, status_code=401)
    with get_db() as conn:
        total = conn.execute("SELECT COUNT(*) as cnt FROM review_records").fetchone()["cnt"]
        pending = conn.execute("SELECT COUNT(*) as cnt FROM review_records WHERE status='pending'").fetchone()["cnt"]
        exception = conn.execute("SELECT COUNT(*) as cnt FROM review_records WHERE status='exception'").fetchone()["cnt"]
        reviewed = conn.execute("SELECT COUNT(*) as cnt FROM review_records WHERE status='reviewed'").fetchone()["cnt"]
        material_issues = conn.execute("SELECT COUNT(*) as cnt FROM review_records WHERE exception_type='material'").fetchone()["cnt"]
        timeline_issues = conn.execute("SELECT COUNT(*) as cnt FROM review_records WHERE exception_type='timeline'").fetchone()["cnt"]
        overdue = conn.execute(
            "SELECT COUNT(*) as cnt FROM review_records WHERE deadline < datetime('now') AND status != 'reviewed'"
        ).fetchone()["cnt"]
        by_role = {}
        for role in ["receiver", "engineer", "director"]:
            cnt = conn.execute(
                "SELECT COUNT(*) as cnt FROM review_records WHERE current_handler IN (SELECT username FROM users WHERE role=?)",
                (role,),
            ).fetchone()["cnt"]
            by_role[role] = {"count": cnt, "label": ROLE_LABELS[role]}
    return JSONResponse({
        "success": True,
        "data": {
            "total": total,
            "pending": pending,
            "exception": exception,
            "reviewed": reviewed,
            "material_issues": material_issues,
            "timeline_issues": timeline_issues,
            "overdue": overdue,
            "by_handler_role": by_role,
            "status_labels": STATUS_LABELS,
            "exception_labels": EXCEPTION_TYPES,
        },
    })


async def add_audit_note(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"success": False, "error": "未登录"}, status_code=401)
    record_id = request.path_params.get("id")
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"success": False, "error": "请求格式错误"}, status_code=400)
    note = body.get("note", "")
    if not note.strip():
        return JSONResponse({"success": False, "error": "备注内容不能为空", "exception_type": "material"}, status_code=400)
    with get_db() as conn:
        conn.execute(
            "INSERT INTO audit_notes (record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)",
            (record_id, note.strip(), user["username"], user["role"]),
        )
    return JSONResponse({"success": True})


middleware = [
    Middleware(
        CORSMiddleware,
        allow_origins=[
            f"http://localhost:{FRONTEND_PORT}",
            f"http://127.0.0.1:{FRONTEND_PORT}",
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
]

routes = [
    Route("/", health_check, methods=["GET"]),
    Route("/api/health", health_check, methods=["GET"]),
    Route("/api/auth/login", login, methods=["POST"]),
    Route("/api/auth/logout", logout, methods=["POST"]),
    Route("/api/auth/me", me, methods=["GET"]),
    Route("/api/records", list_records, methods=["GET"]),
    Route("/api/records", create_record, methods=["POST"]),
    Route("/api/records/{id:int}", get_record, methods=["GET"]),
    Route("/api/records/{id:int}", update_record, methods=["PUT"]),
    Route("/api/records/{id:int}/transition", transition_status, methods=["POST"]),
    Route("/api/records/batch-transition", batch_transition, methods=["POST"]),
    Route("/api/records/{id:int}/audit-notes", add_audit_note, methods=["POST"]),
    Route("/api/import", import_batch, methods=["POST"]),
    Route("/api/batches", list_batches, methods=["GET"]),
    Route("/api/statistics", get_statistics, methods=["GET"]),
]

app = Starlette(routes=routes, middleware=middleware, debug=True)


def on_startup() -> None:
    from .database import init_db
    init_db()
    init_demo_users()
    seed_demo_data()
    print(f"食品检测机构复检记录系统已启动")
    print(f"  后端端口: {BACKEND_PORT}")
    print(f"  前端端口: {FRONTEND_PORT}")
    print(f"  CORS 白名单: http://localhost:{FRONTEND_PORT}, http://127.0.0.1:{FRONTEND_PORT}")


app.add_event_handler("startup", on_startup)
