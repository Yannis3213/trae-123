from starlette.routing import Route
from starlette.requests import Request
from starlette.responses import JSONResponse
import json

from app.database import get_connection
from app.auth import require_roles, get_current_user


def _row_to_dict(row) -> dict:
    return {k: row[k] for k in row.keys()}


@require_roles("prescription_auditor", "licensed_pharmacist", "chain_reviewer", "regional_manager")
async def prescription_review_list(request: Request):
    user = request.state.user
    with get_connection() as conn:
        rows = conn.execute(
            """SELECT po.id, po.order_no, po.patient_name, po.diagnosis, po.status,
                      po.prescribing_doctor, po.prescribing_hospital, po.prescribing_date,
                      po.is_missing_evidence, po.is_overdue, po.has_status_conflict,
                      s.name AS store_name, po.created_at
               FROM prescription_orders po
               LEFT JOIN stores s ON po.store_id = s.id
               WHERE po.status IN ('transferred', 'pending_review', 'correction_requested')
               ORDER BY po.updated_at DESC
               LIMIT 100"""
        ).fetchall()
        results = []
        for r in rows:
            item = _row_to_dict(r)
            items = conn.execute(
                "SELECT COUNT(*) AS cnt FROM prescription_items WHERE order_id = ?", (r["id"],)
            ).fetchone()
            item["drug_count"] = items["cnt"]
            results.append(item)
        return JSONResponse({"list": results})


@require_roles("prescription_auditor")
async def prescription_review_submit(request: Request):
    user = request.state.user
    order_id = request.path_params["order_id"]
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "请求格式错误"}, status_code=400)

    passed = body.get("passed", True)
    remark = body.get("remark", "")

    with get_connection() as conn:
        current = conn.execute(
            "SELECT status FROM prescription_orders WHERE id = ?", (order_id,)
        ).fetchone()
        if not current:
            return JSONResponse({"error": "处方订单不存在"}, status_code=404)
        if current["status"] != "transferred":
            return JSONResponse({"error": "当前状态不允许审核"}, status_code=400)

        to_status = "pending_review" if passed else "correction_requested"
        conn.execute(
            "UPDATE prescription_orders SET status = ?, auditor_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (to_status, user["user_id"], order_id),
        )
        conn.execute(
            """INSERT INTO audit_trails
               (order_id, action, from_status, to_status, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (order_id, "audit_pass" if passed else "audit_fail", "transferred", to_status, user["user_id"], user["real_name"], remark or ("审核通过" if passed else "审核不通过")),
        )
        if not passed:
            conn.execute(
                """INSERT INTO correction_requests
                   (order_id, requested_by, request_type, description)
                   VALUES (?, ?, ?, ?)""",
                (order_id, user["user_id"], "audit_rejection", remark or "审核不通过"),
            )
        return JSONResponse({"ok": True, "message": "审核提交成功"})


@require_roles("licensed_pharmacist", "store_clerk", "prescription_registrar")
async def drug_picking_list(request: Request):
    user = request.state.user
    with get_connection() as conn:
        rows = conn.execute(
            """SELECT po.id, po.order_no, po.patient_name, po.status,
                      po.total_amount, s.name AS store_name
               FROM prescription_orders po
               LEFT JOIN stores s ON po.store_id = s.id
               WHERE po.status IN ('transferred', 'pending_review', 'followed_up')
               ORDER BY po.updated_at DESC
               LIMIT 100"""
        ).fetchall()
        results = []
        for r in rows:
            item = _row_to_dict(r)
            items = conn.execute(
                "SELECT COUNT(*) AS total, SUM(is_picked) AS picked FROM prescription_items WHERE order_id = ?",
                (r["id"],),
            ).fetchone()
            item["total_items"] = items["total"] or 0
            item["picked_items"] = items["picked"] or 0
            results.append(item)
        return JSONResponse({"list": results})


async def drug_picking_detail(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"error": "未登录"}, status_code=401)
    order_id = request.path_params["order_id"]
    with get_connection() as conn:
        order = conn.execute(
            "SELECT id, order_no, patient_name, status, total_amount FROM prescription_orders WHERE id = ?",
            (order_id,),
        ).fetchone()
        if not order:
            return JSONResponse({"error": "处方订单不存在"}, status_code=404)
        items = conn.execute(
            """SELECT pi.*, u.real_name AS picked_by_name
               FROM prescription_items pi
               LEFT JOIN users u ON pi.picked_by = u.id
               WHERE pi.order_id = ?
               ORDER BY pi.id""",
            (order_id,),
        ).fetchall()
        return JSONResponse(
            {
                "order": _row_to_dict(order),
                "items": [_row_to_dict(r) for r in items],
            }
        )


@require_roles("licensed_pharmacist", "store_clerk", "prescription_registrar")
async def drug_picking_mark(request: Request):
    user = request.state.user
    item_id = request.path_params["item_id"]
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "请求格式错误"}, status_code=400)
    picked = body.get("picked", True)

    with get_connection() as conn:
        item = conn.execute(
            "SELECT pi.id, pi.order_id FROM prescription_items pi WHERE pi.id = ?", (item_id,)
        ).fetchone()
        if not item:
            return JSONResponse({"error": "药品条目不存在"}, status_code=404)
        conn.execute(
            """UPDATE prescription_items
               SET is_picked = ?, picked_at = CURRENT_TIMESTAMP, picked_by = ?
               WHERE id = ?""",
            (1 if picked else 0, user["user_id"] if picked else None, item_id),
        )
        conn.execute(
            """INSERT INTO audit_trails
               (order_id, action, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?)""",
            (item["order_id"], "pick_drug", user["user_id"], user["real_name"], f"药品条目 {item_id} {'已拣配' if picked else '取消拣配'}"),
        )
        return JSONResponse({"ok": True})


@require_roles("store_clerk", "prescription_registrar")
async def customer_pickup_list(request: Request):
    user = request.state.user
    with get_connection() as conn:
        rows = conn.execute(
            """SELECT po.id, po.order_no, po.patient_name, po.patient_phone, po.status,
                      po.total_amount, s.name AS store_name
               FROM prescription_orders po
               LEFT JOIN stores s ON po.store_id = s.id
               WHERE po.status IN ('pending_review', 'followed_up')
               ORDER BY po.updated_at DESC
               LIMIT 100"""
        ).fetchall()
        results = []
        for r in rows:
            item = _row_to_dict(r)
            pickup = conn.execute(
                "SELECT * FROM customer_pickups WHERE order_id = ?", (r["id"],)
            ).fetchone()
            item["pickup"] = _row_to_dict(pickup) if pickup else None
            results.append(item)
        return JSONResponse({"list": results})


@require_roles("store_clerk", "prescription_registrar")
async def customer_pickup_confirm(request: Request):
    user = request.state.user
    order_id = request.path_params["order_id"]
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "请求格式错误"}, status_code=400)

    customer_name = body.get("customer_name", "")
    id_card = body.get("id_card", "")
    phone = body.get("phone", "")

    if not customer_name:
        return JSONResponse({"error": "取药人姓名不能为空"}, status_code=400)

    with get_connection() as conn:
        existing = conn.execute(
            "SELECT id FROM customer_pickups WHERE order_id = ?", (order_id,)
        ).fetchone()
        if existing:
            conn.execute(
                """UPDATE customer_pickups
                   SET customer_name = ?, id_card = ?, phone = ?, picked_at = CURRENT_TIMESTAMP, picked_by = ?, is_returned = 0
                   WHERE order_id = ?""",
                (customer_name, id_card, phone, user["user_id"], order_id),
            )
        else:
            conn.execute(
                """INSERT INTO customer_pickups
                   (order_id, customer_name, id_card, phone, picked_at, picked_by)
                   VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, ?)""",
                (order_id, customer_name, id_card, phone, user["user_id"]),
            )
        conn.execute(
            """INSERT INTO audit_trails
               (order_id, action, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?)""",
            (order_id, "pickup_confirm", user["user_id"], user["real_name"], f"取药人：{customer_name}"),
        )
        return JSONResponse({"ok": True, "message": "取药确认成功"})


@require_roles("store_clerk", "prescription_registrar")
async def customer_pickup_return(request: Request):
    user = request.state.user
    order_id = request.path_params["order_id"]
    try:
        body = await request.json()
    except json.JSONDecodeError:
        return JSONResponse({"error": "请求格式错误"}, status_code=400)
    reason = body.get("reason", "")

    with get_connection() as conn:
        conn.execute(
            """UPDATE customer_pickups
               SET is_returned = 1, return_reason = ?, returned_at = CURRENT_TIMESTAMP
               WHERE order_id = ?""",
            (reason, order_id),
        )
        conn.execute(
            """INSERT INTO audit_trails
               (order_id, action, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?)""",
            (order_id, "pickup_return", user["user_id"], user["real_name"], f"退回原因：{reason}"),
        )
        return JSONResponse({"ok": True, "message": "已登记退回"})


routes = [
    Route("/prescription-review", prescription_review_list, methods=["GET"]),
    Route("/prescription-review/{order_id:int}", prescription_review_submit, methods=["POST"]),
    Route("/drug-picking", drug_picking_list, methods=["GET"]),
    Route("/drug-picking/{order_id:int}", drug_picking_detail, methods=["GET"]),
    Route("/drug-picking/item/{item_id:int}", drug_picking_mark, methods=["POST"]),
    Route("/customer-pickup", customer_pickup_list, methods=["GET"]),
    Route("/customer-pickup/{order_id:int}", customer_pickup_confirm, methods=["POST"]),
    Route("/customer-pickup/{order_id:int}/return", customer_pickup_return, methods=["POST"]),
]
