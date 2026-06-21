from starlette.routing import Route
from starlette.requests import Request
from starlette.responses import JSONResponse
import json
from datetime import datetime
from typing import Optional

from app.database import get_connection
from app.auth import require_roles, get_current_user, require_authenticated


STATUS_MAP = {
    "pending_assign": "待分派",
    "transferred": "已转办",
    "correction_requested": "退回补正",
    "pending_review": "待复核",
    "followed_up": "已回访",
    "archived": "已归档",
}

ROLE_ACTIONS = {
    "prescription_registrar": ["request_correction", "resubmit", "supplement_record", "pick_drug", "confirm_pickup", "return_pickup"],
    "prescription_auditor": ["assign", "audit_pass", "audit_fail", "request_correction"],
    "chain_reviewer": ["archive", "reject_archive", "follow_up"],
    "regional_manager": ["view_all"],
    "store_clerk": ["supplement_record", "pick_drug", "confirm_pickup", "return_pickup"],
    "licensed_pharmacist": ["audit_view", "pick_drug"],
}


def _row_to_dict(row) -> dict:
    return {k: row[k] for k in row.keys()}


def _map_status(status: str) -> str:
    return STATUS_MAP.get(status, status)


def _get_allowed_actions(status: str, role: str) -> list:
    allowed = []
    if role == "prescription_registrar":
        if status == "correction_requested":
            allowed.extend(["resubmit", "supplement_record"])
        elif status == "pending_assign":
            allowed.extend(["supplement_record"])
    elif role == "prescription_auditor":
        if status == "pending_assign":
            allowed.extend(["assign", "request_correction"])
        elif status == "transferred":
            allowed.extend(["audit_pass", "audit_fail", "request_correction"])
    elif role == "chain_reviewer":
        if status == "pending_review":
            allowed.extend(["archive", "reject_archive"])
        elif status in ("followed_up", "archived"):
            allowed.extend(["follow_up"])
    elif role == "regional_manager":
        allowed = ["view_all"]
    elif role == "store_clerk":
        if status in ("pending_assign", "correction_requested"):
            allowed.extend(["supplement_record"])
        if status in ("transferred", "pending_review", "followed_up"):
            allowed.extend(["pick_drug"])
        if status in ("pending_review", "followed_up"):
            allowed.extend(["confirm_pickup"])
    elif role == "licensed_pharmacist":
        if status in ("transferred", "pending_review", "followed_up"):
            allowed.extend(["pick_drug", "audit_view"])
    return allowed


@require_authenticated
async def list_orders(request: Request):
    user = request.state.user
    role = user["role"]
    user_id = user["user_id"]

    params = request.query_params
    status_filter = params.get("status")
    keyword = params.get("keyword", "").strip()
    page = int(params.get("page", "1"))
    page_size = int(params.get("page_size", "20"))
    offset = (page - 1) * page_size

    where_clauses = []
    where_args = []

    if status_filter:
        statuses = [s.strip() for s in status_filter.split(",") if s.strip()]
        if statuses:
            placeholders = ",".join("?" for _ in statuses)
            where_clauses.append(f"po.status IN ({placeholders})")
            where_args.extend(statuses)

    if keyword:
        where_clauses.append(
            "(po.order_no LIKE ? OR po.patient_name LIKE ? OR po.patient_phone LIKE ?)"
        )
        like_term = f"%{keyword}%"
        where_args.extend([like_term, like_term, like_term])

    if role in ("store_clerk", "licensed_pharmacist", "prescription_registrar"):
        with get_connection() as conn:
            urow = conn.execute("SELECT store_id FROM users WHERE id = ?", (user_id,)).fetchone()
            if urow and urow["store_id"]:
                where_clauses.append("po.store_id = ?")
                where_args.append(urow["store_id"])

    where_sql = " AND ".join(where_clauses) if where_clauses else "1=1"

    with get_connection() as conn:
        total = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM prescription_orders po WHERE {where_sql}",
            where_args,
        ).fetchone()["cnt"]

        rows = conn.execute(
            f"""SELECT po.*, s.name AS store_name
                FROM prescription_orders po
                LEFT JOIN stores s ON po.store_id = s.id
                WHERE {where_sql}
                ORDER BY po.created_at DESC
                LIMIT ? OFFSET ?""",
            where_args + [page_size, offset],
        ).fetchall()

        results = []
        for row in rows:
            item = _row_to_dict(row)
            item["status_label"] = _map_status(item["status"])
            item["allowed_actions"] = _get_allowed_actions(item["status"], role)
            item["created_at"] = item["created_at"]
            item["updated_at"] = item["updated_at"]
            results.append(item)

        status_stats = conn.execute(
            """SELECT status, COUNT(*) AS cnt FROM prescription_orders GROUP BY status"""
        ).fetchall()
        stats = {s["status"]: s["cnt"] for s in status_stats}
        total_pending = (
            stats.get("pending_assign", 0)
            + stats.get("transferred", 0)
            + stats.get("correction_requested", 0)
            + stats.get("pending_review", 0)
        )

        return JSONResponse(
            {
                "list": results,
                "total": total,
                "page": page,
                "page_size": page_size,
                "stats": {
                    "pending_assign": stats.get("pending_assign", 0),
                    "transferred": stats.get("transferred", 0),
                    "correction_requested": stats.get("correction_requested", 0),
                    "pending_review": stats.get("pending_review", 0),
                    "followed_up": stats.get("followed_up", 0),
                    "archived": stats.get("archived", 0),
                    "total_pending": total_pending,
                    "total_all": total,
                },
            }
        )


@require_authenticated
async def order_detail(request: Request):
    user = request.state.user
    role = user["role"]

    order_id = request.path_params["order_id"]
    with get_connection() as conn:
        row = conn.execute(
            """SELECT po.*, s.name AS store_name, s.address AS store_address, s.region AS store_region
               FROM prescription_orders po
               LEFT JOIN stores s ON po.store_id = s.id
               WHERE po.id = ?""",
            (order_id,),
        ).fetchone()
        if not row:
            return JSONResponse({"error": "处方订单不存在"}, status_code=404)

        order = _row_to_dict(row)
        order["status_label"] = _map_status(order["status"])
        order["allowed_actions"] = _get_allowed_actions(order["status"], role)

        items = conn.execute(
            """SELECT pi.*, u.real_name AS picked_by_name
               FROM prescription_items pi
               LEFT JOIN users u ON pi.picked_by = u.id
               WHERE pi.order_id = ?
               ORDER BY pi.id""",
            (order_id,),
        ).fetchall()
        order["items"] = [_row_to_dict(r) for r in items]

        original_records = conn.execute(
            """SELECT pr.*, u.real_name AS submitter_name
               FROM prescription_records pr
               LEFT JOIN users u ON pr.submitted_by = u.id
               WHERE pr.order_id = ? AND pr.is_supplementary = 0
               ORDER BY pr.submitted_at""",
            (order_id,),
        ).fetchall()
        order["original_records"] = [_row_to_dict(r) for r in original_records]

        supplementary_records = conn.execute(
            """SELECT pr.*, u.real_name AS submitter_name
               FROM prescription_records pr
               LEFT JOIN users u ON pr.submitted_by = u.id
               WHERE pr.order_id = ? AND pr.is_supplementary = 1
               ORDER BY pr.submitted_at""",
            (order_id,),
        ).fetchall()
        order["supplementary_records"] = [_row_to_dict(r) for r in supplementary_records]

        corrections = conn.execute(
            """SELECT cr.*, u1.real_name AS requester_name, u2.real_name AS resolver_name
               FROM correction_requests cr
               LEFT JOIN users u1 ON cr.requested_by = u1.id
               LEFT JOIN users u2 ON cr.resolved_by = u2.id
               WHERE cr.order_id = ?
               ORDER BY cr.created_at DESC""",
            (order_id,),
        ).fetchall()
        order["corrections"] = [_row_to_dict(r) for r in corrections]

        follow_ups = conn.execute(
            """SELECT fu.*, u.real_name AS contactor_name
               FROM follow_up_records fu
               LEFT JOIN users u ON fu.contacted_by = u.id
               WHERE fu.order_id = ?
               ORDER BY fu.created_at DESC""",
            (order_id,),
        ).fetchall()
        order["follow_ups"] = [_row_to_dict(r) for r in follow_ups]

        pickup = conn.execute(
            """SELECT cp.*, u.real_name AS handler_name
               FROM customer_pickups cp
               LEFT JOIN users u ON cp.picked_by = u.id
               WHERE cp.order_id = ?""",
            (order_id,),
        ).fetchone()
        order["pickup"] = _row_to_dict(pickup) if pickup else None

        if role in ("regional_manager", "prescription_auditor", "chain_reviewer", "licensed_pharmacist"):
            clerk_actions = conn.execute(
                """SELECT at.*, u.real_name AS operator_name
                   FROM audit_trails at
                   LEFT JOIN users u ON at.operator_id = u.id
                   WHERE at.order_id = ? AND u.role IN ('store_clerk', 'prescription_registrar')
                   ORDER BY at.created_at""",
                (order_id,),
            ).fetchall()
            pharmacist_actions = conn.execute(
                """SELECT at.*, u.real_name AS operator_name
                   FROM audit_trails at
                   LEFT JOIN users u ON at.operator_id = u.id
                   WHERE at.order_id = ? AND u.role = 'licensed_pharmacist'
                   ORDER BY at.created_at""",
                (order_id,),
            ).fetchall()
            order["clerk_audit_trails"] = [_row_to_dict(r) for r in clerk_actions]
            order["pharmacist_audit_trails"] = [_row_to_dict(r) for r in pharmacist_actions]

        return JSONResponse(order)


@require_roles("prescription_registrar", "store_clerk")
async def add_record(request: Request):
    user = request.state.user
    order_id = request.path_params["order_id"]
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "请求格式错误"}, status_code=400)

    record_type = body.get("record_type", "")
    source = body.get("source", "")
    content = body.get("content", "")
    is_supplementary = int(body.get("is_supplementary", 1))

    if not record_type or not content:
        return JSONResponse({"error": "记录类型和内容不能为空"}, status_code=400)

    with get_connection() as conn:
        conn.execute(
            """INSERT INTO prescription_records
               (order_id, record_type, source, content, submitted_by, is_supplementary)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (order_id, record_type, source or "补录资料", content, user["user_id"], is_supplementary),
        )
        conn.execute(
            """INSERT INTO audit_trails
               (order_id, action, from_status, to_status, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                order_id,
                "add_record",
                None,
                None,
                user["user_id"],
                user["real_name"],
                f"添加{'补录' if is_supplementary else '原始'}记录：{record_type}",
            ),
        )
        conn.execute(
            "UPDATE prescription_orders SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (order_id,),
        )
        return JSONResponse({"ok": True, "message": "记录添加成功"})


@require_roles("prescription_registrar", "prescription_auditor", "chain_reviewer", "store_clerk", "licensed_pharmacist")
async def update_status(request: Request):
    user = request.state.user
    order_id = request.path_params["order_id"]
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "请求格式错误"}, status_code=400)

    action = body.get("action", "")
    remark = body.get("remark", "")
    role = user["role"]

    status_transitions = {
        ("prescription_auditor", "assign"): ("pending_assign", "transferred"),
        ("prescription_auditor", "audit_pass"): ("transferred", "pending_review"),
        ("prescription_auditor", "audit_fail"): ("transferred", "correction_requested"),
        ("prescription_auditor", "request_correction"): (None, "correction_requested"),
        ("prescription_registrar", "resubmit"): ("correction_requested", "pending_assign"),
        ("chain_reviewer", "archive"): ("pending_review", "followed_up"),
        ("chain_reviewer", "reject_archive"): ("pending_review", "transferred"),
        ("chain_reviewer", "follow_up"): (None, None),
        ("store_clerk", "confirm_pickup"): ("pending_review", "followed_up"),
        ("store_clerk", "return_pickup"): (None, "pending_review"),
    }

    transition = status_transitions.get((role, action))
    if not transition and action not in ("pick_drug", "audit_view"):
        return JSONResponse({"error": "无权限或非法操作"}, status_code=403)

    from_expected, to_status = (None, None) if action in ("pick_drug", "audit_view") else transition

    with get_connection() as conn:
        current = conn.execute(
            "SELECT status FROM prescription_orders WHERE id = ?", (order_id,)
        ).fetchone()
        if not current:
            return JSONResponse({"error": "处方订单不存在"}, status_code=404)

        if from_expected and current["status"] != from_expected:
            return JSONResponse(
                {"error": f"状态不匹配，当前状态为{_map_status(current['status'])}"},
                status_code=400,
            )

        from_status = current["status"]

        action_labels = {
            "assign": "分派办理",
            "audit_pass": "审核通过",
            "audit_fail": "审核不通过",
            "request_correction": "退回补正",
            "resubmit": "重新提交",
            "archive": "复核归档",
            "reject_archive": "复核驳回",
            "follow_up": "回访登记",
            "pick_drug": "药品拣配",
            "confirm_pickup": "确认取药",
            "return_pickup": "退回取药",
            "audit_view": "审核查看",
        }

        if action == "pick_drug":
            item_id = body.get("item_id")
            if not item_id:
                return JSONResponse({"error": "药品明细ID不能为空"}, status_code=400)
            conn.execute(
                "UPDATE prescription_items SET is_picked = 1, picked_at = CURRENT_TIMESTAMP, picked_by = ? WHERE id = ? AND order_id = ?",
                (user["user_id"], item_id, order_id),
            )
            from_status = current["status"]
            to_status = from_status
        elif action == "confirm_pickup":
            pickup_time = body.get("pickup_time", datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
            conn.execute(
                """INSERT INTO customer_pickups
                   (order_id, picked_by, pickup_time, verified_by_phone, verified_by_id_card, handed_over)
                   VALUES (?, ?, ?, 1, 1, 1)""",
                (order_id, user["user_id"], pickup_time),
            )
            from_status = current["status"]
        elif action == "return_pickup":
            conn.execute(
                "UPDATE customer_pickups SET is_returned = 1, returned_at = CURRENT_TIMESTAMP, return_reason = ? WHERE order_id = ?",
                (remark or "用户退回", order_id),
            )
            from_status = current["status"]
            to_status = "pending_review"
        elif action == "request_correction" and role == "prescription_auditor":
            correction_desc = body.get("correction_description", "")
            conn.execute(
                """INSERT INTO correction_requests
                   (order_id, requested_by, request_type, description)
                   VALUES (?, ?, ?, ?)""",
                (order_id, user["user_id"], "audit_requested", correction_desc or remark or "资料不齐"),
            )
            to_status = "correction_requested"
        elif action == "follow_up":
            contact_method = body.get("contact_method", "电话")
            contact_result = body.get("contact_result", "")
            if not contact_result:
                return JSONResponse({"error": "回访结果不能为空"}, status_code=400)
            conn.execute(
                """INSERT INTO follow_up_records
                   (order_id, contacted_by, contact_method, contact_result, remark)
                   VALUES (?, ?, ?, ?, ?)""",
                (order_id, user["user_id"], contact_method, contact_result, remark),
            )
        elif to_status:
            update_fields = ["updated_at = CURRENT_TIMESTAMP"]
            update_args = []
            if role == "prescription_registrar" and action == "resubmit":
                update_fields.append("registrar_id = ?")
                update_args.append(user["user_id"])
            elif role == "prescription_auditor" and action in ("assign", "audit_pass", "audit_fail"):
                update_fields.append("auditor_id = ?")
                update_args.append(user["user_id"])
                update_fields.append("current_handler_id = ?")
                update_args.append(user["user_id"])
            elif role == "chain_reviewer" and action == "archive":
                update_fields.append("reviewer_id = ?")
                update_args.append(user["user_id"])
            elif role == "store_clerk" and action == "confirm_pickup":
                update_fields.append("pickup_completed = 1")
            update_fields.append("status = ?")
            update_args.append(to_status)
            update_args.append(order_id)
            conn.execute(
                f"UPDATE prescription_orders SET {', '.join(update_fields)} WHERE id = ?",
                update_args,
            )

        conn.execute(
            """INSERT INTO audit_trails
               (order_id, action, from_status, to_status, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                order_id,
                action,
                from_status,
                to_status or from_status,
                user["user_id"],
                user["real_name"],
                f"{action_labels.get(action, action)}: {remark}" if remark else action_labels.get(action, action),
            ),
        )

        return JSONResponse({"ok": True, "message": "操作成功"})


async def batch_result(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"error": "未登录"}, status_code=401)
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "请求格式错误"}, status_code=400)

    order_ids = body.get("order_ids", [])
    operation = body.get("operation", "")
    remark = body.get("remark", "")

    if not order_ids:
        return JSONResponse({"error": "请选择处方订单"}, status_code=400)

    role = user["role"]
    allowed_ops = {
        "prescription_auditor": ["batch_assign"],
        "chain_reviewer": ["batch_archive"],
    }
    if operation not in allowed_ops.get(role, []):
        return JSONResponse({"error": "无权限执行批量操作"}, status_code=403)

    results = []
    with get_connection() as conn:
        for oid in order_ids:
            row = conn.execute(
                "SELECT id, order_no, status FROM prescription_orders WHERE id = ?", (oid,)
            ).fetchone()
            if not row:
                results.append({"id": oid, "success": False, "message": "订单不存在"})
                continue

            success = False
            message = ""
            if operation == "batch_assign" and role == "prescription_auditor" and row["status"] == "pending_assign":
                conn.execute(
                    "UPDATE prescription_orders SET status = 'transferred', auditor_id = ?, current_handler_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                    (user["user_id"], user["user_id"], oid),
                )
                conn.execute(
                    """INSERT INTO audit_trails
                       (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (oid, "batch_assign", "pending_assign", "transferred", user["user_id"], user["real_name"], remark or "批量分派"),
                )
                success = True
                message = "已分派"
            elif operation == "batch_archive" and role == "chain_reviewer" and row["status"] == "pending_review":
                conn.execute(
                    "UPDATE prescription_orders SET status = 'followed_up', reviewer_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                    (user["user_id"], oid),
                )
                conn.execute(
                    """INSERT INTO audit_trails
                       (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (oid, "batch_archive", "pending_review", "followed_up", user["user_id"], user["real_name"], remark or "批量归档"),
                )
                success = True
                message = "已归档"
            else:
                message = f"当前状态 {_map_status(row['status'])} 不允许此操作"

            results.append(
                {"id": oid, "order_no": row["order_no"], "success": success, "message": message}
            )

    return JSONResponse({"results": results})


routes = [
    Route("/", list_orders, methods=["GET"]),
    Route("/{order_id:int}", order_detail, methods=["GET"]),
    Route("/{order_id:int}/record", add_record, methods=["POST"]),
    Route("/{order_id:int}/status", update_status, methods=["POST"]),
    Route("/batch", batch_result, methods=["POST"]),
]
