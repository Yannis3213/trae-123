import json
import os
import glob
import shutil
from datetime import datetime, timedelta
from typing import Optional
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse, PlainTextResponse, FileResponse
from starlette.routing import Route, Mount
from starlette.requests import Request
from starlette.datastructures import UploadFile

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
    versions = body.get("versions", {})
    target_status = body.get("target_status")
    action = body.get("action", "批量状态变更")
    note = body.get("note", "")
    evidence = body.get("evidence", [])

    if not ids:
        return JSONResponse({"success": False, "error": "未选择记录"}, status_code=400)
    if target_status not in STATUS_LABELS:
        return JSONResponse({"success": False, "error": "目标状态无效", "exception_type": "status"}, status_code=400)

    batch_uuid = f"BULK-{datetime.now().strftime('%Y%m%d%H%M%S')}-{int(ids[0]) if ids else '0'}"

    results = []
    with get_db() as conn:
        for rid in ids:
            row = conn.execute(
                "SELECT * FROM review_records WHERE id = ?", (rid,)
            ).fetchone()
            if not row:
                results.append({"id": rid, "success": False, "error": "记录不存在",
                                "exception_type": "status", "exception_type_label": "状态问题",
                                "permission_ok": True, "status_ok": False,
                                "timeline_ok": True, "material_ok": True,
                                "version": 0})
                conn.execute(
                    """INSERT INTO processing_logs
                       (record_id, action, from_status, to_status, operator, operator_role, result,
                        exception_type, exception_reason, note)
                       VALUES (?, ?, NULL, NULL, ?, ?, 'failed', 'status', '记录不存在', ?)""",
                    (rid, f"[批量] {action} [{batch_uuid}]", user["username"], user["role"],
                     f"批量操作ID: {batch_uuid}"),
                )
                continue
            record = row_to_dict(row)

            submitted_version = versions.get(str(rid), versions.get(f"version_{rid}", record["version"]))
            ok, err = validate_version(record, submitted_version)
            if not ok:
                log_action(conn, rid, f"[批量] {action} [{batch_uuid}]",
                           record["status"], record["status"], user, "failed",
                           exception_type="status", exception_reason=err,
                           note=f"批量操作ID: {batch_uuid}")
                results.append({"id": rid, "record_no": record["record_no"], "success": False,
                                "error": err, "exception_type": "status",
                                "exception_type_label": "状态问题",
                                "permission_ok": True, "status_ok": False,
                                "timeline_ok": True, "material_ok": True,
                                "version": record["version"]})
                continue

            permission_ok = True
            status_ok = True
            timeline_ok = True
            material_ok = True
            ok, exc_type, exc_reason = validate_transition(record, target_status, user, evidence)

            if exc_type == "permission":
                permission_ok = False
            elif exc_type == "status":
                status_ok = False
            elif exc_type == "timeline":
                timeline_ok = False
            elif exc_type == "material":
                material_ok = False

            if not ok:
                log_action(conn, rid, f"[批量] {action} [{batch_uuid}]",
                           record["status"], record["status"], user, "failed",
                           exception_type=exc_type, exception_reason=exc_reason,
                           evidence="、".join(evidence) if evidence else None,
                           note=f"批量操作ID: {batch_uuid} | {note}")
                results.append({"id": rid, "record_no": record["record_no"], "success": False,
                                "error": f"[{EXCEPTION_TYPES.get(exc_type, '')}] {exc_reason}",
                                "exception_type": exc_type,
                                "exception_type_label": EXCEPTION_TYPES.get(exc_type, ""),
                                "permission_ok": permission_ok, "status_ok": status_ok,
                                "timeline_ok": timeline_ok, "material_ok": material_ok,
                                "version": record["version"]})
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
                conn, rid, f"[批量] {action} [{batch_uuid}]",
                record["status"], target_status, user, "success",
                evidence="、".join(evidence) if evidence else None,
                note=f"批量操作ID: {batch_uuid} | {note}",
            )
            if note:
                conn.execute(
                    "INSERT INTO audit_notes (record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)",
                    (rid, f"[批量操作] {note}", user["username"], user["role"]),
                )
            results.append({"id": rid, "record_no": record["record_no"], "success": True,
                            "next_handler": next_handler,
                            "permission_ok": True, "status_ok": True,
                            "timeline_ok": True, "material_ok": True,
                            "version": record["version"] + 1})

    success_count = sum(1 for r in results if r["success"])
    failed_count = len(results) - success_count
    return JSONResponse({
        "success": True,
        "batch_uuid": batch_uuid,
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
    batch_no_input = body.get("batch_no")
    reuse_mode = body.get("reuse_mode", "new")  # new: 新建批次号 / append: 追加到已有批次

    if not records_data:
        return JSONResponse({"success": False, "error": "导入数据为空"}, status_code=400)

    results = []
    with get_db() as conn:
        batch_no = batch_no_input
        batch_id = None
        is_append = False

        if batch_no_input:
            existing_batch = conn.execute(
                "SELECT * FROM import_batches WHERE batch_no = ?", (batch_no_input,)
            ).fetchone()
            if existing_batch:
                if reuse_mode == "append":
                    is_append = True
                    batch_id = existing_batch["id"]
                    batch_no = batch_no_input
                elif reuse_mode == "new":
                    date_str = datetime.now().strftime("%Y%m%d")
                    seq = 1
                    while True:
                        candidate = f"{batch_no_input}-{seq:02d}" if not batch_no_input.startswith("BATCH-") else f"BATCH-{date_str}-{seq:02d}"
                        exists = conn.execute(
                            "SELECT id FROM import_batches WHERE batch_no = ?", (candidate,)
                        ).fetchone()
                        if not exists:
                            batch_no = candidate
                            break
                        seq += 1
                        if seq > 99:
                            break
                else:
                    return JSONResponse({"success": False, "error": f"批次号 {batch_no_input} 已存在，请选择 reuse_mode (append/new)",
                                         "exception_type": "status", "existing_batch": dict(existing_batch)}, status_code=409)

        if not batch_no:
            date_str = datetime.now().strftime("%Y%m%d")
            seq = 1
            while True:
                candidate = f"BATCH-{date_str}-{seq:02d}"
                exists = conn.execute(
                    "SELECT id FROM import_batches WHERE batch_no = ?", (candidate,)
                ).fetchone()
                if not exists:
                    batch_no = candidate
                    break
                seq += 1
                if seq > 99:
                    break

        if not is_append:
            cur_batch = conn.execute(
                "INSERT INTO import_batches (batch_no, source, total_count, imported_by, remark) VALUES (?, ?, ?, ?, ?)",
                (batch_no, source, len(records_data), user["username"],
                 body.get("remark", f"来源: {source}, 模式: {'追加' if is_append else '新建'}")),
            )
            batch_id = cur_batch.lastrowid
        else:
            conn.execute(
                "UPDATE import_batches SET total_count = total_count + ?, imported_at = CURRENT_TIMESTAMP, remark = COALESCE(remark, '') || ? WHERE id = ?",
                (len(records_data), f" | 追加 {len(records_data)} 条（{datetime.now().strftime('%Y-%m-%d %H:%M')}）", batch_id),
            )

        import_offset = conn.execute(
            "SELECT COUNT(*) as cnt FROM import_batch_items WHERE batch_id = ?", (batch_id,)
        ).fetchone()["cnt"] if is_append else 0

        for idx_in_req, data in enumerate(records_data):
            absolute_row_idx = import_offset + idx_in_req + 1
            record_no = data.get("record_no") or f"FJ{datetime.now().strftime('%Y%m%d%H%M%S')}{(absolute_row_idx - 1):03d}"
            sample_code = data.get("sample_code", "")
            sample_name = data.get("sample_name", "")

            required = ["sample_name", "sample_code", "inspection_type", "original_result"]
            missing = [f for f in required if not data.get(f)]

            def insert_batch_item(status, err_msg, rec_id=None, extra_data=None):
                item_data = {
                    "row_idx": absolute_row_idx,
                    "record_no": record_no,
                    "sample_code": sample_code,
                    "sample_name": sample_name,
                    "raw_data": data,
                    "reuse_mode": reuse_mode,
                    "overwrite": data.get("overwrite", False),
                    **(extra_data or {}),
                }
                conn.execute(
                    """INSERT INTO import_batch_items
                       (batch_id, record_id, row_data, status, error_message, record_no, sample_code, row_idx)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (batch_id, rec_id, json.dumps(item_data, ensure_ascii=False),
                     status, err_msg, record_no, sample_code, absolute_row_idx),
                )

            if missing:
                err_msg = f"缺少必填字段: {', '.join(missing)}"
                insert_batch_item("failed", err_msg)
                results.append({"row": absolute_row_idx, "success": False, "record_no": record_no,
                                "sample_code": sample_code, "error": err_msg, "exception_type": "material",
                                "material_ok": False, "permission_ok": True, "status_ok": True})
                continue

            existing_by_no = conn.execute(
                "SELECT * FROM review_records WHERE record_no = ?", (record_no,)
            ).fetchone()

            if existing_by_no:
                if data.get("overwrite") is True:
                    old_batch = existing_by_no["batch_no"]
                    old_materials_complete = existing_by_no["materials_complete"]
                    new_materials_complete = int(data.get("materials_complete", 1))
                    if new_materials_complete == 0:
                        new_missing = "复检申请表、原始检测报告、样品留样记录、检测标准依据"
                    else:
                        new_missing = None
                    conn.execute(
                        """UPDATE review_records
                           SET sample_name=?, sample_code=?, applicant=?, inspection_type=?, original_result=?,
                               batch_no=?, source=?, materials_complete=?, missing_materials=?,
                               version=version+1, updated_at=CURRENT_TIMESTAMP, remark=COALESCE(remark, '') || ?
                           WHERE id=?""",
                        (data["sample_name"], data["sample_code"], data.get("applicant", ""),
                         data["inspection_type"], data["original_result"],
                         batch_no, source, new_materials_complete, new_missing,
                         f" | 批次 {batch_no} 覆盖更新（{datetime.now().strftime('%Y-%m-%d %H:%M')}）",
                         existing_by_no["id"]),
                    )
                    log_action(conn, existing_by_no["id"], "批量导入-覆盖更新",
                               existing_by_no["status"], existing_by_no["status"], user, "success",
                               note=f"批次: {batch_no}, 覆盖记录: {record_no}, 原批次: {old_batch}")
                    conn.execute(
                        "INSERT INTO audit_notes (record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)",
                        (existing_by_no["id"],
                         f"[批量导入覆盖] 批次 {batch_no} 覆盖原批次 {old_batch} 的数据；"
                         f"batch_no: {old_batch}→{batch_no}, source→{source}, "
                         f"materials_complete: {old_materials_complete}→{new_materials_complete}",
                         user["username"], user["role"]),
                    )
                    insert_batch_item("success", f"覆盖已有记录（原批次: {old_batch}）",
                                      existing_by_no["id"], {"action": "overwrite", "old_batch": old_batch})
                    results.append({"row": absolute_row_idx, "success": True, "record_no": record_no,
                                    "sample_code": sample_code, "id": existing_by_no["id"],
                                    "note": f"覆盖已存在记录（原批次: {old_batch}）",
                                    "action": "overwrite"})
                    continue
                else:
                    err_msg = f"记录编号 {record_no} 已存在（原批次: {existing_by_no['batch_no']}, 状态: {existing_by_no['status']}），可开启覆盖模式强制更新"
                    insert_batch_item("duplicate", err_msg, None,
                                      {"conflict_type": "record_no", "conflict_with": existing_by_no["record_no"],
                                       "old_batch": existing_by_no["batch_no"], "old_status": existing_by_no["status"]})
                    results.append({"row": absolute_row_idx, "success": False, "record_no": record_no,
                                    "sample_code": sample_code, "error": err_msg, "exception_type": "status",
                                    "conflict_type": "record_no", "conflict_with": existing_by_no["record_no"],
                                    "material_ok": True, "permission_ok": True, "status_ok": False})
                    continue

            conflict_by_code = conn.execute(
                """SELECT id, record_no, batch_no, status
                   FROM review_records
                   WHERE sample_code = ? AND status != 'reviewed' AND record_no != ?""",
                (sample_code, record_no),
            ).fetchone()
            if conflict_by_code:
                err_msg = f"样品编号 {sample_code} 与在办记录 {conflict_by_code['record_no']}（批次 {conflict_by_code['batch_no']}）线上线下冲突"
                insert_batch_item("conflict", err_msg, None,
                                  {"conflict_type": "sample_code", "conflict_with": conflict_by_code["record_no"],
                                   "conflict_batch": conflict_by_code["batch_no"], "conflict_status": conflict_by_code["status"]})
                results.append({"row": absolute_row_idx, "success": False, "record_no": record_no,
                                "sample_code": sample_code, "error": err_msg, "exception_type": "status",
                                "conflict_type": "sample_code", "conflict_with": conflict_by_code["record_no"],
                                "material_ok": True, "permission_ok": True, "status_ok": False})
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
            log_action(conn, record_id, "批量导入创建" if not is_append else "批量导入追加",
                       None, "pending", user, "success",
                       note=f"来源: {source}, 批次: {batch_no}, 行号: {absolute_row_idx}")
            insert_batch_item("success", None, record_id, {"action": "insert"})
            results.append({"row": absolute_row_idx, "success": True, "record_no": record_no,
                            "sample_code": sample_code, "id": record_id, "action": "insert"})

        success_count = sum(1 for r in results if r["success"])
        failed_count = len(results) - success_count
        conn.execute(
            """UPDATE import_batches
               SET success_count = (SELECT COUNT(*) FROM import_batch_items WHERE batch_id = ? AND status = 'success'),
                   failed_count = (SELECT COUNT(*) FROM import_batch_items WHERE batch_id = ? AND status IN ('failed', 'duplicate', 'conflict'))
               WHERE id = ?""",
            (batch_id, batch_id, batch_id),
        )

    return JSONResponse({
        "success": True,
        "batch_no": batch_no,
        "batch_id": batch_id,
        "is_append": is_append,
        "reuse_mode": reuse_mode,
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


ATTACHMENT_UPLOAD_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
    "attachments",
)


def _ensure_upload_dir():
    os.makedirs(ATTACHMENT_UPLOAD_DIR, exist_ok=True)
    with get_db() as conn:
        try:
            conn.execute("ALTER TABLE attachments ADD COLUMN category TEXT DEFAULT 'material'")
        except Exception:
            pass
        try:
            conn.execute("ALTER TABLE import_batch_items ADD COLUMN record_no TEXT")
        except Exception:
            pass
        try:
            conn.execute("ALTER TABLE import_batch_items ADD COLUMN sample_code TEXT")
        except Exception:
            pass
        try:
            conn.execute("ALTER TABLE import_batch_items ADD COLUMN row_idx INTEGER")
        except Exception:
            pass


def _refresh_materials_status(conn, record_id: int, user: dict) -> tuple:
    rows = conn.execute(
        "SELECT * FROM attachments WHERE record_id = ?", (record_id,)
    ).fetchall()
    atts = [{"filename": r["filename"], "category": r["category"]} for r in rows]
    complete, missing = check_materials_complete(atts)
    conn.execute(
        "UPDATE review_records SET materials_complete = ?, missing_materials = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        (1 if complete else 0, missing if not complete else None, record_id),
    )
    return complete, missing, atts


async def upload_attachment(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"success": False, "error": "未登录"}, status_code=401)
    record_id = request.path_params.get("id")

    try:
        form = await request.form()
    except Exception as e:
        return JSONResponse({"success": False, "error": f"表单解析失败: {e}"}, status_code=400)

    category = form.get("category", "material")
    note = form.get("note", "")
    files = form.getlist("files")

    if category not in ("material", "evidence"):
        return JSONResponse({"success": False, "error": "附件分类只能是 material 或 evidence", "exception_type": "status"}, status_code=400)
    if not files:
        return JSONResponse({"success": False, "error": "未选择文件", "exception_type": "material"}, status_code=400)

    _ensure_upload_dir()

    results = []
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM review_records WHERE id = ?", (record_id,)
        ).fetchone()
        if not row:
            return JSONResponse({"success": False, "error": "记录不存在"}, status_code=404)
        record = row_to_dict(row)

        if row["status"] == "reviewed":
            return JSONResponse({"success": False, "error": "已复查记录不可修改附件", "exception_type": "status"}, status_code=400)

        if user["role"] == "engineer" and row["current_handler"] != user["username"] and category != "evidence":
            return JSONResponse({"success": False, "error": "越权操作：仅可上传证据附件", "exception_type": "permission"}, status_code=403)

        if user["role"] == "director" and category != "evidence":
            return JSONResponse({"success": False, "error": "实验室主任仅可上传证据附件", "exception_type": "permission"}, status_code=403)

        for file_item in files:
            if isinstance(file_item, str):
                continue
            f: UploadFile = file_item
            file_size = 0
            safe_filename = f"{record_id}_{datetime.now().strftime('%Y%m%d%H%M%S')}_{os.path.basename(f.filename or 'file')}"
            file_path = os.path.join(ATTACHMENT_UPLOAD_DIR, safe_filename)
            try:
                with open(file_path, "wb") as out:
                    while True:
                        chunk = await f.read(8192)
                        if not chunk:
                            break
                        file_size += len(chunk)
                        out.write(chunk)
            except Exception as e:
                results.append({"filename": f.filename, "success": False, "error": f"写入失败: {e}"})
                continue

            cur = conn.execute(
                """INSERT INTO attachments
                   (record_id, filename, file_type, file_size, category, uploaded_by)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (record_id, f.filename, f.content_type, file_size, category, user["username"]),
            )
            att_id = cur.lastrowid
            results.append({"id": att_id, "filename": f.filename, "success": True,
                            "file_size": file_size, "category": category})

            action_label = "补充材料" if category == "material" else "上传证据"
            log_action(
                conn, record_id, action_label,
                record["status"], record["status"], user, "success",
                evidence=f.filename if category == "evidence" else None,
                note=f"附件: {f.filename}, 分类: {category}" + (f" | {note}" if note else ""),
            )

        audit_note = ""
        if category == "material":
            audit_note += f"[补充材料] 上传 {len([r for r in results if r['success']])} 个材料"
        else:
            audit_note += f"[证据附件] 上传 {len([r for r in results if r['success']])} 个证据"
        if note:
            audit_note += f" | {note}"
        conn.execute(
            "INSERT INTO audit_notes (record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)",
            (record_id, audit_note, user["username"], user["role"]),
        )

        complete, missing, atts = _refresh_materials_status(conn, record_id, user)

    success_count = sum(1 for r in results if r["success"])
    failed_count = len(results) - success_count

    return JSONResponse({
        "success": success_count > 0,
        "summary": {"total": len(results), "success": success_count, "failed": failed_count},
        "materials_complete": complete,
        "missing_materials": missing,
        "results": results,
    })


async def delete_attachment(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"success": False, "error": "未登录"}, status_code=401)
    record_id = request.path_params.get("id")
    attachment_id = request.path_params.get("att_id")

    with get_db() as conn:
        rec_row = conn.execute(
            "SELECT * FROM review_records WHERE id = ?", (record_id,)
        ).fetchone()
        if not rec_row:
            return JSONResponse({"success": False, "error": "记录不存在"}, status_code=404)
        if rec_row["status"] == "reviewed":
            return JSONResponse({"success": False, "error": "已复查记录不可删除附件", "exception_type": "status"}, status_code=400)

        att_row = conn.execute(
            "SELECT * FROM attachments WHERE id = ? AND record_id = ?", (attachment_id, record_id)
        ).fetchone()
        if not att_row:
            return JSONResponse({"success": False, "error": "附件不存在"}, status_code=404)

        if att_row["uploaded_by"] != user["username"] and user["role"] != "receiver":
            return JSONResponse({"success": False, "error": "仅上传者或收样员可删除附件", "exception_type": "permission"}, status_code=403)

        conn.execute("DELETE FROM attachments WHERE id = ?", (attachment_id,))

        file_path = os.path.join(ATTACHMENT_UPLOAD_DIR, f"{record_id}_*_{os.path.basename(att_row['filename'])}")
        try:
            for fp in glob.glob(file_path):
                os.remove(fp)
        except Exception:
            pass

        action_label = "删除材料" if att_row["category"] == "material" else "删除证据"
        log_action(
            conn, record_id, action_label,
            rec_row["status"], rec_row["status"], user, "success",
            note=f"附件: {att_row['filename']}, 分类: {att_row['category']}",
        )
        conn.execute(
            "INSERT INTO audit_notes (record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)",
            (record_id, f"[{action_label}] {att_row['filename']}", user["username"], user["role"]),
        )

        complete, missing, atts = _refresh_materials_status(conn, record_id, user)

    return JSONResponse({
        "success": True,
        "materials_complete": complete,
        "missing_materials": missing,
    })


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
    Route("/api/records/{id:int}/attachments", upload_attachment, methods=["POST"]),
    Route("/api/records/{id:int}/attachments/{att_id:int}", delete_attachment, methods=["DELETE"]),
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
