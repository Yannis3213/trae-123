import json
import uuid
from datetime import datetime
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, PlainTextResponse
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.routing import Route, Mount
from starlette.staticfiles import StaticFiles

from .database import init_db, transaction, get_connection
from .schemas import (
    LoginRequest, MaterialOrderCreate, MaterialOrderUpdate,
    BatchOperationRequest, ImportRetryRequest
)
from .auth import (
    AuthMiddleware, validate_role_action, row_to_dict, rows_to_dict_list,
    get_handler_by_status, ROLE_HANDLERS, ALL_STATUSES,
    list_visible_statuses, list_available_actions, can_edit,
    USERNAME_TO_ROLE
)

init_db()


async def health(request: Request):
    return JSONResponse({"status": "ok", "time": datetime.now().isoformat()})


async def login(request: Request):
    try:
        body = await request.json()
        data = LoginRequest(**body)
    except Exception as e:
        return JSONResponse({"detail": f"参数错误: {str(e)}"}, status_code=400)
    conn = get_connection()
    try:
        user = conn.execute(
            "SELECT id, username, full_name, role FROM users WHERE username = ? AND password = ?",
            (data.username, data.password)
        ).fetchone()
        if not user:
            return JSONResponse({"detail": "用户名或密码错误"}, status_code=401)
        return JSONResponse(row_to_dict(user))
    finally:
        conn.close()


async def current_user(request: Request):
    return JSONResponse(request.state.user)


def _list_orders_filter(user_role: str, status: str = None, keyword: str = None):
    visible = list_visible_statuses(user_role)
    sql = "SELECT * FROM material_orders WHERE 1=1"
    params = []
    if status and status in visible:
        sql += " AND status = ?"
        params.append(status)
    else:
        if visible:
            placeholders = ",".join(["?"] * len(visible))
            sql += f" AND status IN ({placeholders})"
            params.extend(visible)
    if keyword:
        sql += " AND (title LIKE ? OR order_no LIKE ?)"
        params.extend([f"%{keyword}%", f"%{keyword}%"])
    sql += " ORDER BY updated_at DESC, id DESC"
    return sql, params


async def list_orders(request: Request):
    user = request.state.user
    status = request.query_params.get("status")
    keyword = request.query_params.get("keyword")
    sql, params = _list_orders_filter(user["role"], status, keyword)
    conn = get_connection()
    try:
        rows = conn.execute(sql, params).fetchall()
        data = rows_to_dict_list(rows)
        for item in data:
            item["can_edit"] = can_edit(user["role"], item["status"], item.get("current_handler"))
            item["available_actions"] = list_available_actions(user["role"], item["status"], item.get("current_handler"))
        return JSONResponse({
            "list": data,
            "role": user["role"],
            "visible_statuses": list_visible_statuses(user["role"]),
        })
    finally:
        conn.close()


async def get_order(request: Request):
    user = request.state.user
    order_id = int(request.path_params["order_id"])
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM material_orders WHERE id = ?", (order_id,)).fetchone()
        if not row:
            return JSONResponse({"detail": "申请单不存在"}, status_code=404)
        visible = list_visible_statuses(user["role"])
        if row["status"] not in visible:
            return JSONResponse(
                {"detail": f"当前角色「{user['role']}」无权查看状态为「{row['status']}」的申请单"},
                status_code=403
            )
        trails = conn.execute(
            "SELECT * FROM audit_trails WHERE order_id = ? ORDER BY id ASC",
            (order_id,)
        ).fetchall()
        result = row_to_dict(row)
        result["audit_trails"] = rows_to_dict_list(trails)
        result["can_edit"] = can_edit(user["role"], row["status"], row["current_handler"])
        result["available_actions"] = list_available_actions(user["role"], row["status"], row["current_handler"])
        return JSONResponse(result)
    finally:
        conn.close()


async def create_order(request: Request):
    user = request.state.user
    if user["role"] != "登记员":
        return JSONResponse({"detail": "只有登记员可以新建素材申请单"}, status_code=403)
    try:
        body = await request.json()
        data = MaterialOrderCreate(**body)
    except Exception as e:
        return JSONResponse({"detail": f"参数错误: {str(e)}"}, status_code=400)
    with transaction() as conn:
        existing = conn.execute(
            "SELECT id FROM material_orders WHERE order_no = ?", (data.order_no,)
        ).fetchone()
        if existing:
            return JSONResponse({"detail": f"申请单号 {data.order_no} 已存在"}, status_code=400)
        cur = conn.execute(
            """INSERT INTO material_orders
               (order_no, title, copyright_material, auth_verification, usage_archive,
                status, current_handler, version, auditor_remark, created_by)
               VALUES (?, ?, ?, ?, ?, '草稿', ?, 1, ?, ?)""",
            (data.order_no, data.title, data.copyright_material,
             data.auth_verification, data.usage_archive,
             user["username"], data.auditor_remark, user["username"])
        )
        order_id = cur.lastrowid
        conn.execute(
            """INSERT INTO audit_trails
               (order_id, order_no, action, from_status, to_status, operator, operator_role, remark)
               VALUES (?, ?, '创建', NULL, '草稿', ?, ?, '素材申请单创建')""",
            (order_id, data.order_no, user["username"], user["role"])
        )
    conn2 = get_connection()
    try:
        row = conn2.execute("SELECT * FROM material_orders WHERE id = ?", (order_id,)).fetchone()
        return JSONResponse(row_to_dict(row))
    finally:
        conn2.close()


def _apply_update(conn, order_id, data: MaterialOrderUpdate, user, action_name):
    row = conn.execute("SELECT * FROM material_orders WHERE id = ?", (order_id,)).fetchone()
    if not row:
        return None, "申请单不存在", 404
    visible = list_visible_statuses(user["role"])
    if row["status"] not in visible:
        return None, f"当前角色「{user['role']}」无权修改状态为「{row['status']}」的申请单", 403
    if not can_edit(user["role"], row["status"], row["current_handler"]):
        handler_role = USERNAME_TO_ROLE.get(row["current_handler"], row["current_handler"]) if row["current_handler"] else "未指定"
        return None, f"当前角色「{user['role']}」对由「{handler_role}」处理中的申请单无编辑权限", 403
    fields = {}
    if data.title is not None:
        fields["title"] = data.title
    if data.copyright_material is not None:
        fields["copyright_material"] = data.copyright_material
    if data.auth_verification is not None:
        fields["auth_verification"] = data.auth_verification
    if data.usage_archive is not None:
        fields["usage_archive"] = data.usage_archive
    if data.auditor_remark is not None:
        fields["auditor_remark"] = data.auditor_remark
    fields["version"] = row["version"] + 1
    fields["updated_at"] = datetime.now().isoformat(sep=" ", timespec="seconds")
    sets = ", ".join(f"{k} = ?" for k in fields.keys())
    conn.execute(f"UPDATE material_orders SET {sets} WHERE id = ?",
                 list(fields.values()) + [order_id])
    conn.execute(
        """INSERT INTO audit_trails
           (order_id, order_no, action, from_status, to_status, operator, operator_role, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (order_id, row["order_no"], action_name, row["status"], row["status"],
         user["username"], user["role"], data.auditor_remark or action_name)
    )
    return row, None, 200


async def update_order(request: Request):
    user = request.state.user
    order_id = int(request.path_params["order_id"])
    try:
        body = await request.json()
        data = MaterialOrderUpdate(**body)
    except Exception as e:
        return JSONResponse({"detail": f"参数错误: {str(e)}"}, status_code=400)
    with transaction() as conn:
        row, err, code = _apply_update(conn, order_id, data, user, "保存修改")
        if err:
            return JSONResponse({"detail": err}, status_code=code)
    conn2 = get_connection()
    try:
        result = conn2.execute("SELECT * FROM material_orders WHERE id = ?", (order_id,)).fetchone()
        d = row_to_dict(result)
        d["can_edit"] = can_edit(user["role"], d["status"], d["current_handler"])
        d["available_actions"] = list_available_actions(user["role"], d["status"], d["current_handler"])
        return JSONResponse(d)
    finally:
        conn2.close()


async def process_action(request: Request):
    user = request.state.user
    order_id = int(request.path_params["order_id"])
    action = request.path_params["action"]
    try:
        body = await request.json()
        data = MaterialOrderUpdate(**body) if body else MaterialOrderUpdate()
    except Exception:
        data = MaterialOrderUpdate()
    with transaction() as conn:
        row = conn.execute("SELECT * FROM material_orders WHERE id = ?", (order_id,)).fetchone()
        if not row:
            return JSONResponse({"detail": "申请单不存在"}, status_code=404)
        visible = list_visible_statuses(user["role"])
        if row["status"] not in visible:
            return JSONResponse(
                {"detail": f"当前角色「{user['role']}」无权处理状态为「{row['status']}」的申请单"},
                status_code=403
            )
        ok, next_status, action_name, next_handler = validate_role_action(
            user["role"], row["status"], action, row["current_handler"]
        )
        if not ok:
            error_msg = next_handler or f"当前用户({user['role']})无法对状态为「{row['status']}」的申请单执行「{action}」"
            return JSONResponse(
                {"detail": error_msg},
                status_code=400
            )
        fields = {}
        if data.title is not None:
            fields["title"] = data.title
        if data.copyright_material is not None:
            fields["copyright_material"] = data.copyright_material
        if data.auth_verification is not None:
            fields["auth_verification"] = data.auth_verification
        if data.usage_archive is not None:
            fields["usage_archive"] = data.usage_archive
        if data.auditor_remark is not None:
            fields["auditor_remark"] = data.auditor_remark
        fields["status"] = next_status
        fields["version"] = row["version"] + 1
        fields["current_handler"] = next_handler
        fields["updated_at"] = datetime.now().isoformat(sep=" ", timespec="seconds")
        sets = ", ".join(f"{k} = ?" for k in fields.keys())
        conn.execute(f"UPDATE material_orders SET {sets} WHERE id = ?",
                     list(fields.values()) + [order_id])
        conn.execute(
            """INSERT INTO audit_trails
               (order_id, order_no, action, from_status, to_status, operator, operator_role, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (order_id, row["order_no"], action_name, row["status"], next_status,
             user["username"], user["role"], data.auditor_remark or action_name)
        )
    conn2 = get_connection()
    try:
        result = conn2.execute("SELECT * FROM material_orders WHERE id = ?", (order_id,)).fetchone()
        d = row_to_dict(result)
        d["can_edit"] = can_edit(user["role"], d["status"], d["current_handler"])
        d["available_actions"] = list_available_actions(user["role"], d["status"], d["current_handler"])
        return JSONResponse(d)
    finally:
        conn2.close()


async def batch_action(request: Request):
    user = request.state.user
    try:
        body = await request.json()
        data = BatchOperationRequest(**body)
    except Exception as e:
        return JSONResponse({"detail": f"参数错误: {str(e)}"}, status_code=400)
    results = []
    success = 0
    failed = 0
    with transaction() as conn:
        for oid in data.ids:
            row = conn.execute("SELECT * FROM material_orders WHERE id = ?", (oid,)).fetchone()
            if not row:
                failed += 1
                results.append({"id": oid, "order_no": f"#{oid}", "success": False, "message": "申请单不存在"})
                continue
            visible = list_visible_statuses(user["role"])
            if row["status"] not in visible:
                failed += 1
                results.append({
                    "id": oid, "order_no": row["order_no"],
                    "success": False,
                    "message": f"角色「{user['role']}」无权处理状态为「{row['status']}」的申请单"
                })
                continue
            ok, next_status, action_name, next_handler = validate_role_action(
                user["role"], row["status"], data.action, row["current_handler"]
            )
            if not ok:
                failed += 1
                error_msg = next_handler or f"状态「{row['status']}」不支持操作「{data.action}」"
                results.append({
                    "id": oid, "order_no": row["order_no"],
                    "success": False,
                    "message": error_msg
                })
                continue
            conn.execute(
                "UPDATE material_orders SET status = ?, current_handler = ?, version = version + 1, updated_at = ? WHERE id = ?",
                (next_status, next_handler,
                 datetime.now().isoformat(sep=" ", timespec="seconds"), oid)
            )
            conn.execute(
                """INSERT INTO audit_trails
                   (order_id, order_no, action, from_status, to_status, operator, operator_role, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (oid, row["order_no"], action_name or data.action, row["status"], next_status,
                 user["username"], user["role"], data.remark or "批量操作")
            )
            success += 1
            results.append({"id": oid, "order_no": row["order_no"], "success": True, "message": action_name or data.action})
    return JSONResponse({
        "total": len(data.ids), "success": success, "failed": failed, "results": results
    })


async def list_audit_trails(request: Request):
    order_id = request.query_params.get("order_id")
    sql = "SELECT * FROM audit_trails WHERE 1=1"
    params = []
    if order_id:
        sql += " AND order_id = ?"
        params.append(int(order_id))
    sql += " ORDER BY id DESC LIMIT 200"
    conn = get_connection()
    try:
        rows = conn.execute(sql, params).fetchall()
        return JSONResponse(rows_to_dict_list(rows))
    finally:
        conn.close()


async def import_orders(request: Request):
    user = request.state.user
    if user["role"] != "登记员":
        return JSONResponse({"detail": "只有登记员可以批量导入素材申请单"}, status_code=403)
    mode = request.query_params.get("mode", "skip_conflict")
    try:
        body = await request.json()
        rows = body.get("rows", [])
    except Exception:
        return JSONResponse({"detail": "参数错误"}, status_code=400)
    batch_no = f"BATCH-{datetime.now().strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:4].upper()}"
    results = []
    total = len(rows)
    success_count = 0
    failed_count = 0
    conflict_count = 0
    with transaction() as conn:
        cur = conn.execute(
            "INSERT INTO import_batches (batch_no, total_count, created_by) VALUES (?, ?, ?)",
            (batch_no, total, user["username"])
        )
        batch_id = cur.lastrowid
        for idx, item in enumerate(rows):
            order_no = item.get("order_no")
            title = item.get("title")
            if not order_no or not title:
                failed_count += 1
                conn.execute(
                    """INSERT INTO import_records
                       (batch_id, order_no, row_index, status, result_type, error_message, payload, retry_count)
                       VALUES (?, ?, ?, 'failed', 'invalid', '必填字段缺失：缺少title', ?, 0)""",
                    (batch_id, order_no or f"ROW{idx}", idx, json.dumps(item, ensure_ascii=False))
                )
                results.append({"order_no": order_no or f"ROW{idx}", "success": False, "message": "必填字段缺失", "type": "invalid"})
                continue
            existing = conn.execute(
                "SELECT * FROM material_orders WHERE order_no = ?", (order_no,)
            ).fetchone()
            if existing:
                if mode == "error_on_conflict":
                    conflict_count += 1
                    conn.execute(
                        """INSERT INTO import_records
                           (batch_id, order_no, row_index, status, result_type, error_message, payload, retry_count)
                           VALUES (?, ?, ?, 'failed', 'conflict', '申请单号已存在（冲突）', ?, 0)""",
                        (batch_id, order_no, idx, json.dumps(item, ensure_ascii=False))
                    )
                    results.append({"order_no": order_no, "success": False, "message": "申请单号已存在（冲突）", "type": "conflict"})
                    continue
                elif mode == "skip_conflict":
                    conflict_count += 1
                    conn.execute(
                        """INSERT INTO import_records
                           (batch_id, order_no, row_index, status, result_type, error_message, payload, retry_count)
                           VALUES (?, ?, ?, 'skipped', 'conflict', '已跳过冲突（单号已存在）', ?, 0)""",
                        (batch_id, order_no, idx, json.dumps(item, ensure_ascii=False))
                    )
                    results.append({"order_no": order_no, "success": False, "message": "已跳过冲突（单号已存在）", "type": "conflict"})
                    continue
                elif mode == "overwrite":
                    try:
                        conn.execute(
                            """UPDATE material_orders SET
                               title = ?, copyright_material = ?, auth_verification = ?, usage_archive = ?,
                               version = version + 1, updated_at = ?
                               WHERE order_no = ?""",
                            (title, item.get("copyright_material"), item.get("auth_verification"),
                             item.get("usage_archive"),
                             datetime.now().isoformat(sep=" ", timespec="seconds"), order_no)
                        )
                        conn.execute(
                            """INSERT INTO audit_trails
                               (order_id, order_no, action, from_status, to_status, operator, operator_role, remark)
                               VALUES (?, ?, '批量导入覆盖', ?, ?, ?, ?, ?)""",
                            (existing["id"], order_no, existing["status"], existing["status"],
                             user["username"], user["role"], f"批量覆盖更新，批次：{batch_no}")
                        )
                        conn.execute(
                            """INSERT INTO import_records
                               (batch_id, order_no, row_index, status, result_type, error_message, payload, retry_count)
                               VALUES (?, ?, ?, 'success', 'overwrite', NULL, ?, 0)""",
                            (batch_id, order_no, idx, json.dumps(item, ensure_ascii=False))
                        )
                        success_count += 1
                        results.append({"id": existing["id"], "order_no": order_no, "success": True, "message": "覆盖更新成功", "type": "overwrite"})
                    except Exception as e:
                        failed_count += 1
                        conn.execute(
                            """INSERT INTO import_records
                               (batch_id, order_no, row_index, status, result_type, error_message, payload, retry_count)
                               VALUES (?, ?, ?, 'failed', 'error', ?, ?, 0)""",
                            (batch_id, order_no, idx, str(e), json.dumps(item, ensure_ascii=False))
                        )
                        results.append({"order_no": order_no, "success": False, "message": str(e), "type": "error"})
                    continue
            try:
                cur = conn.execute(
                    """INSERT INTO material_orders
                       (order_no, title, copyright_material, auth_verification, usage_archive,
                        status, current_handler, version, auditor_remark, created_by)
                       VALUES (?, ?, ?, ?, ?, '草稿', ?, 1, NULL, ?)""",
                    (order_no, title, item.get("copyright_material"),
                     item.get("auth_verification"), item.get("usage_archive"),
                     user["username"], user["username"])
                )
                new_id = cur.lastrowid
                conn.execute(
                    """INSERT INTO audit_trails
                       (order_id, order_no, action, from_status, to_status, operator, operator_role, remark)
                       VALUES (?, ?, '批量导入创建', NULL, '草稿', ?, ?, ?)""",
                    (new_id, order_no, user["username"], user["role"], f"批次：{batch_no}")
                )
                conn.execute(
                    """INSERT INTO import_records
                       (batch_id, order_no, row_index, status, result_type, error_message, payload, retry_count)
                       VALUES (?, ?, ?, 'success', 'new', NULL, ?, 0)""",
                    (batch_id, order_no, idx, json.dumps(item, ensure_ascii=False))
                )
                success_count += 1
                results.append({"id": new_id, "order_no": order_no, "success": True, "message": "新建成功", "type": "new"})
            except Exception as e:
                failed_count += 1
                conn.execute(
                    """INSERT INTO import_records
                       (batch_id, order_no, row_index, status, result_type, error_message, payload, retry_count)
                       VALUES (?, ?, ?, 'failed', 'error', ?, ?, 0)""",
                    (batch_id, order_no, idx, str(e), json.dumps(item, ensure_ascii=False))
                )
                results.append({"order_no": order_no, "success": False, "message": str(e), "type": "error"})
        conn.execute(
            "UPDATE import_batches SET success_count = ?, failed_count = ?, conflict_count = ? WHERE id = ?",
            (success_count, failed_count, conflict_count, batch_id)
        )
    return JSONResponse({
        "batch_id": batch_id, "batch_no": batch_no,
        "total_count": total, "success_count": success_count,
        "failed_count": failed_count, "conflict_count": conflict_count,
        "records": results
    })


async def list_import_batches(request: Request):
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM import_batches ORDER BY id DESC LIMIT 50"
        ).fetchall()
        return JSONResponse(rows_to_dict_list(rows))
    finally:
        conn.close()


async def list_import_records(request: Request):
    batch_id = request.query_params.get("batch_id")
    sql = "SELECT * FROM import_records WHERE 1=1"
    params = []
    if batch_id:
        sql += " AND batch_id = ?"
        params.append(int(batch_id))
    sql += " ORDER BY id DESC LIMIT 500"
    conn = get_connection()
    try:
        rows = conn.execute(sql, params).fetchall()
        return JSONResponse(rows_to_dict_list(rows))
    finally:
        conn.close()


async def retry_import(request: Request):
    user = request.state.user
    if user["role"] != "登记员":
        return JSONResponse({"detail": "只有登记员可以重试导入"}, status_code=403)
    try:
        body = await request.json()
        data = ImportRetryRequest(**body)
    except Exception as e:
        return JSONResponse({"detail": f"参数错误: {str(e)}"}, status_code=400)
    results = []
    success_count = 0
    failed_count = 0
    conflict_count = 0
    batch_delta = {}
    now_str = datetime.now().isoformat(sep=" ", timespec="seconds")
    with transaction() as conn:
        for rid in data.record_ids:
            rec = conn.execute("SELECT * FROM import_records WHERE id = ?", (rid,)).fetchone()
            if not rec:
                results.append({"order_no": f"REC#{rid}", "success": False, "message": "记录不存在", "type": "error"})
                failed_count += 1
                continue
            original_error = rec["error_message"] or ""
            original_status = rec["status"]
            original_result_type = rec["result_type"] or "error"
            batch_id = rec["batch_id"]
            try:
                payload = json.loads(rec["payload"]) if rec["payload"] else {}
            except Exception:
                payload = {}
            order_no = payload.get("order_no") or rec["order_no"]
            title = payload.get("title")

            if not order_no or not title:
                new_error = f"{original_error} → 重试失败：必填字段缺失" if original_error else "重试失败：必填字段缺失"
                conn.execute(
                    """UPDATE import_records SET retry_count = retry_count + 1,
                       status = 'failed', result_type = 'invalid', error_message = ?, updated_at = ?
                       WHERE id = ?""",
                    (new_error, now_str, rid)
                )
                results.append({"order_no": order_no, "success": False, "message": new_error, "type": "invalid"})
                failed_count += 1
                if batch_id not in batch_delta:
                    batch_delta[batch_id] = {"success": 0, "failed": 0, "conflict": 0}
                batch_delta[batch_id]["failed"] += 1
                continue

            existing = conn.execute(
                "SELECT * FROM material_orders WHERE order_no = ?", (order_no,)
            ).fetchone()

            if existing and data.mode == "skip_conflict":
                new_error = f"{original_error} → 重试跳过：已跳过冲突" if original_error else "重试跳过：已跳过冲突"
                conn.execute(
                    """UPDATE import_records SET retry_count = retry_count + 1,
                       status = 'skipped', result_type = 'conflict', error_message = ?, updated_at = ?
                       WHERE id = ?""",
                    (new_error, now_str, rid)
                )
                results.append({"order_no": order_no, "success": False, "message": new_error, "type": "conflict"})
                conflict_count += 1
                if batch_id not in batch_delta:
                    batch_delta[batch_id] = {"success": 0, "failed": 0, "conflict": 0}
                batch_delta[batch_id]["conflict"] += 1
                continue

            try:
                if existing:
                    conn.execute(
                        """UPDATE material_orders SET
                           title = ?, copyright_material = ?, auth_verification = ?, usage_archive = ?,
                           version = version + 1, updated_at = ?
                           WHERE order_no = ?""",
                        (title, payload.get("copyright_material"), payload.get("auth_verification"),
                         payload.get("usage_archive"), now_str, order_no)
                    )
                    conn.execute(
                        """INSERT INTO audit_trails
                           (order_id, order_no, action, from_status, to_status, operator, operator_role, remark)
                           VALUES (?, ?, '导入重试覆盖', ?, ?, ?, ?, ?)""",
                        (existing["id"], order_no, existing["status"], existing["status"],
                         user["username"], user["role"],
                         f"重试记录ID：{rid}，分支：覆盖，原结果：{original_result_type}/{original_status}→overwrite/success")
                    )
                    new_result_type = "overwrite"
                else:
                    cur = conn.execute(
                        """INSERT INTO material_orders
                           (order_no, title, copyright_material, auth_verification, usage_archive,
                            status, current_handler, version, auditor_remark, created_by)
                           VALUES (?, ?, ?, ?, ?, '草稿', ?, 1, NULL, ?)""",
                        (order_no, title, payload.get("copyright_material"),
                         payload.get("auth_verification"), payload.get("usage_archive"),
                         user["username"], user["username"])
                    )
                    conn.execute(
                        """INSERT INTO audit_trails
                           (order_id, order_no, action, from_status, to_status, operator, operator_role, remark)
                           VALUES (?, ?, '导入重试创建', NULL, '草稿', ?, ?, ?)""",
                        (cur.lastrowid, order_no, user["username"], user["role"],
                         f"重试记录ID：{rid}，分支：新增，原结果：{original_result_type}/{original_status}→new/success")
                    )
                    new_result_type = "new"

                new_error = f"{original_error} → 重试成功" if original_error else "重试成功"
                conn.execute(
                    """UPDATE import_records SET retry_count = retry_count + 1,
                       status = 'success', result_type = ?, error_message = ?, updated_at = ?
                       WHERE id = ?""",
                    (new_result_type, new_error, now_str, rid)
                )
                success_count += 1
                results.append({"order_no": order_no, "success": True, "message": new_error, "type": new_result_type})
                if batch_id not in batch_delta:
                    batch_delta[batch_id] = {"success": 0, "failed": 0, "conflict": 0}
                batch_delta[batch_id]["success"] += 1
            except Exception as e:
                new_error = f"{original_error} → 重试失败：{str(e)}" if original_error else f"重试失败：{str(e)}"
                conn.execute(
                    """UPDATE import_records SET retry_count = retry_count + 1,
                       status = 'failed', result_type = 'error', error_message = ?, updated_at = ?
                       WHERE id = ?""",
                    (new_error, now_str, rid)
                )
                results.append({"order_no": order_no, "success": False, "message": new_error, "type": "error"})
                failed_count += 1
                if batch_id not in batch_delta:
                    batch_delta[batch_id] = {"success": 0, "failed": 0, "conflict": 0}
                batch_delta[batch_id]["failed"] += 1

        for bid, delta in batch_delta.items():
            conn.execute(
                """UPDATE import_batches SET
                   success_count = success_count + ?,
                   failed_count = failed_count + ?,
                   conflict_count = conflict_count + ?
                   WHERE id = ?""",
                (delta["success"], delta["failed"], delta["conflict"], bid)
            )

    return JSONResponse({
        "total": len(data.record_ids), "success": success_count,
        "failed": failed_count, "conflict": conflict_count, "results": results
    })


async def role_config(request: Request):
    user = request.state.user
    role = user["role"]
    all_actions = {}
    for status in ALL_STATUSES:
        acts = list_available_actions(role, status)
        if acts:
            all_actions[status] = acts
    return JSONResponse({
        "role": role,
        "role_handler_label": ROLE_HANDLERS.get(role),
        "all_statuses": ALL_STATUSES,
        "visible_statuses": list_visible_statuses(role),
        "actions_by_status": all_actions,
        "role_handlers": ROLE_HANDLERS,
    })


routes = [
    Route("/", endpoint=health),
    Route("/api/health", endpoint=health),
    Route("/api/login", endpoint=login, methods=["POST"]),
    Route("/api/me", endpoint=current_user),
    Route("/api/role-config", endpoint=role_config),
    Route("/api/orders", endpoint=list_orders),
    Route("/api/orders", endpoint=create_order, methods=["POST"]),
    Route("/api/orders/{order_id:int}", endpoint=get_order),
    Route("/api/orders/{order_id:int}", endpoint=update_order, methods=["PUT"]),
    Route("/api/orders/{order_id:int}/action/{action}", endpoint=process_action, methods=["POST"]),
    Route("/api/orders/batch-action", endpoint=batch_action, methods=["POST"]),
    Route("/api/audit-trails", endpoint=list_audit_trails),
    Route("/api/import", endpoint=import_orders, methods=["POST"]),
    Route("/api/import/batches", endpoint=list_import_batches),
    Route("/api/import/records", endpoint=list_import_records),
    Route("/api/import/retry", endpoint=retry_import, methods=["POST"]),
]

middleware = [
    Middleware(CORSMiddleware,
               allow_origins=["*"],
               allow_methods=["*"],
               allow_headers=["*"],
               expose_headers=["*"]),
    Middleware(AuthMiddleware),
]

app = Starlette(routes=routes, middleware=middleware)
