import json
import os
import sqlite3
from datetime import datetime

from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from database import DB_PATH, dict_from_row, get_connection, init_db

VALID_STATUSES = ["pending_review", "review_passed", "synced"]

STATUS_MAP = {
    "pending_review": "待审核",
    "review_passed": "审核通过",
    "synced": "已同步",
}

ROLE_MAP = {
    "sampler": "采样员",
    "supervisor": "检测主管",
    "pm": "项目负责人",
}


def _conn():
    return get_connection()


def _order_to_dict(row):
    d = dict_from_row(row)
    if d is None:
        return None
    d["status_label"] = STATUS_MAP.get(d["status"], d["status"])
    return d


async def login(request: Request):
    body = await request.json()
    username = body.get("username", "")
    password = body.get("password", "")
    conn = _conn()
    row = conn.execute(
        "SELECT * FROM users WHERE username=? AND password=?", (username, password)
    ).fetchone()
    conn.close()
    if row is None:
        return JSONResponse({"error": "用户名或密码错误"}, status_code=401)
    user = dict_from_row(row)
    user["role_label"] = ROLE_MAP.get(user["role"], user["role"])
    return JSONResponse(user)


async def get_users(request: Request):
    conn = _conn()
    rows = conn.execute("SELECT * FROM users ORDER BY id").fetchall()
    conn.close()
    result = []
    for r in rows:
        d = dict_from_row(r)
        d["role_label"] = ROLE_MAP.get(d["role"], d["role"])
        result.append(d)
    return JSONResponse(result)


async def list_orders(request: Request):
    conn = _conn()
    customer = request.query_params.get("customer", "")
    status = request.query_params.get("status", "")
    order_no = request.query_params.get("order_no", "")
    import_source = request.query_params.get("import_source", "")

    sql = "SELECT * FROM rectification_orders WHERE 1=1"
    params = []
    if customer:
        sql += " AND customer_name LIKE ?"
        params.append(f"%{customer}%")
    if status:
        sql += " AND status=?"
        params.append(status)
    if order_no:
        sql += " AND order_no LIKE ?"
        params.append(f"%{order_no}%")
    if import_source:
        sql += " AND import_source=?"
        params.append(import_source)
    sql += " ORDER BY created_at DESC"

    rows = conn.execute(sql, params).fetchall()
    conn.close()
    return JSONResponse([_order_to_dict(r) for r in rows])


async def get_order(request: Request):
    order_id = int(request.path_params["id"])
    conn = _conn()
    row = conn.execute("SELECT * FROM rectification_orders WHERE id=?", (order_id,)).fetchone()
    if row is None:
        conn.close()
        return JSONResponse({"error": "未找到该整改复测单"}, status_code=404)
    order = _order_to_dict(row)

    discrepancies = conn.execute(
        "SELECT * FROM discrepancy_logs WHERE order_id=? ORDER BY created_at",
        (order_id,),
    ).fetchall()
    order["discrepancies"] = [dict_from_row(d) for d in discrepancies]

    ops = conn.execute(
        "SELECT o.*, u.display_name as operator_name FROM operation_logs o LEFT JOIN users u ON o.operator_id=u.id WHERE o.order_id=? ORDER BY o.created_at",
        (order_id,),
    ).fetchall()
    order["operation_logs"] = [dict_from_row(op) for op in ops]

    conn.close()
    return JSONResponse(order)


async def create_order(request: Request):
    body = await request.json()
    conn = _conn()
    try:
        cur = conn.execute(
            """INSERT INTO rectification_orders
            (order_no, customer_name, test_item, original_result, rectification_requirement,
             retest_date, retest_result, status, sampler_id, supervisor_id, project_manager_id,
             evidence, exception_reason, import_source, batch_no, correction_note)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                body["order_no"],
                body["customer_name"],
                body["test_item"],
                body.get("original_result", ""),
                body.get("rectification_requirement", ""),
                body.get("retest_date", ""),
                body.get("retest_result", ""),
                body.get("status", "pending_review"),
                body.get("sampler_id"),
                body.get("supervisor_id"),
                body.get("project_manager_id"),
                body.get("evidence", ""),
                body.get("exception_reason", ""),
                body.get("import_source", "online"),
                body.get("batch_no", ""),
                body.get("correction_note", ""),
            ),
        )
        conn.commit()
        order_id = cur.lastrowid
        row = conn.execute("SELECT * FROM rectification_orders WHERE id=?", (order_id,)).fetchone()
        conn.close()
        return JSONResponse(_order_to_dict(row), status_code=201)
    except sqlite3.IntegrityError:
        conn.close()
        return JSONResponse({"error": "整改复测单编号已存在"}, status_code=400)


async def update_order(request: Request):
    order_id = int(request.path_params["id"])
    body = await request.json()
    conn = _conn()
    row = conn.execute("SELECT * FROM rectification_orders WHERE id=?", (order_id,)).fetchone()
    if row is None:
        conn.close()
        return JSONResponse({"error": "未找到该整改复测单"}, status_code=404)

    old = dict_from_row(row)
    new_status = body.get("status", old["status"])
    if new_status not in VALID_STATUSES:
        conn.close()
        return JSONResponse({"error": f"无效状态，仅支持：{','.join(VALID_STATUSES)}"}, status_code=400)

    if old["status"] == "synced" and new_status != "synced":
        conn.close()
        return JSONResponse({"error": "已同步的整改复测单不可回退状态"}, status_code=400)

    if old["status"] == "review_passed" and new_status == "pending_review":
        pass

    fields = [
        "customer_name", "test_item", "original_result", "rectification_requirement",
        "retest_date", "retest_result", "status", "sampler_id", "supervisor_id",
        "project_manager_id", "evidence", "exception_reason", "import_source",
        "batch_no", "correction_note",
    ]
    sets = []
    vals = []
    for f in fields:
        if f in body:
            sets.append(f"{f}=?")
            vals.append(body[f])
    sets.append("updated_at=datetime('now','localtime')")
    vals.append(order_id)

    conn.execute(f"UPDATE rectification_orders SET {','.join(sets)} WHERE id=?", vals)

    if new_status != old["status"]:
        conn.execute(
            """INSERT INTO operation_logs (order_id, operator_id, action, from_status, to_status, detail)
            VALUES (?, ?, ?, ?, ?, ?)""",
            (order_id, body.get("operator_id", 1), "状态变更", old["status"], new_status, body.get("detail", "")),
        )

    if body.get("log_action"):
        conn.execute(
            """INSERT INTO operation_logs (order_id, operator_id, action, from_status, to_status, detail)
            VALUES (?, ?, ?, ?, ?, ?)""",
            (order_id, body.get("operator_id", 1), body["log_action"], old["status"], new_status, body.get("detail", "")),
        )

    conn.commit()
    row = conn.execute("SELECT * FROM rectification_orders WHERE id=?", (order_id,)).fetchone()
    order = _order_to_dict(row)
    discrepancies = conn.execute(
        "SELECT * FROM discrepancy_logs WHERE order_id=? ORDER BY created_at",
        (order_id,),
    ).fetchall()
    order["discrepancies"] = [dict_from_row(d) for d in discrepancies]
    ops = conn.execute(
        "SELECT o.*, u.display_name as operator_name FROM operation_logs o LEFT JOIN users u ON o.operator_id=u.id WHERE o.order_id=? ORDER BY o.created_at",
        (order_id,),
    ).fetchall()
    order["operation_logs"] = [dict_from_row(op) for op in ops]
    conn.close()
    return JSONResponse(order)


async def batch_import(request: Request):
    body = await request.json()
    orders = body.get("orders", [])
    batch_no = body.get("batch_no", f"BATCH-{datetime.now().strftime('%Y%m%d%H%M%S')}")

    conn = _conn()
    results = {"success": [], "failed": [], "discrepancies": []}

    for order_data in orders:
        order_no = order_data.get("order_no", "")
        if not order_no:
            results["failed"].append({"order_no": "", "error": "缺少整改复测单编号"})
            continue

        existing = conn.execute(
            "SELECT * FROM rectification_orders WHERE order_no=?", (order_no,)
        ).fetchone()

        if existing:
            old = dict_from_row(existing)
            discrepancies = []
            compare_fields = [
                "customer_name", "test_item", "original_result", "rectification_requirement",
                "retest_date", "retest_result", "status", "evidence",
            ]
            for f in compare_fields:
                if f in order_data:
                    online_val = str(old.get(f, "") or "")
                    import_val = str(order_data[f])
                    if online_val != import_val:
                        discrepancies.append({
                            "field_name": f,
                            "online_value": online_val,
                            "import_value": import_val,
                        })
                        conn.execute(
                            """INSERT INTO discrepancy_logs
                            (order_id, field_name, online_value, import_value)
                            VALUES (?, ?, ?, ?)""",
                            (old["id"], f, online_val, import_val),
                        )

            conn.execute(
                """INSERT INTO import_records (batch_no, order_no, import_data, status)
                VALUES (?, ?, ?, ?)""",
                (batch_no, order_no, json.dumps(order_data, ensure_ascii=False), old["status"]),
            )

            if discrepancies:
                results["discrepancies"].append({
                    "order_no": order_no,
                    "order_id": old["id"],
                    "fields": discrepancies,
                })
            else:
                results["success"].append({"order_no": order_no, "order_id": old["id"], "action": "matched"})
        else:
            try:
                cur = conn.execute(
                    """INSERT INTO rectification_orders
                    (order_no, customer_name, test_item, original_result, rectification_requirement,
                     retest_date, retest_result, status, sampler_id, supervisor_id, project_manager_id,
                     evidence, exception_reason, import_source, batch_no)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        order_no,
                        order_data.get("customer_name", ""),
                        order_data.get("test_item", ""),
                        order_data.get("original_result", ""),
                        order_data.get("rectification_requirement", ""),
                        order_data.get("retest_date", ""),
                        order_data.get("retest_result", ""),
                        order_data.get("status", "pending_review"),
                        order_data.get("sampler_id"),
                        order_data.get("supervisor_id"),
                        order_data.get("project_manager_id"),
                        order_data.get("evidence", ""),
                        order_data.get("exception_reason", ""),
                        "import",
                        batch_no,
                    ),
                )
                conn.execute(
                    """INSERT INTO import_records (batch_no, order_no, import_data, status)
                    VALUES (?, ?, ?, ?)""",
                    (batch_no, order_no, json.dumps(order_data, ensure_ascii=False), order_data.get("status", "pending_review")),
                )
                results["success"].append({"order_no": order_no, "order_id": cur.lastrowid, "action": "created"})
            except sqlite3.IntegrityError:
                results["failed"].append({"order_no": order_no, "error": "编号冲突"})

    conn.commit()
    conn.close()
    return JSONResponse(results)


async def get_discrepancies(request: Request):
    order_id = request.query_params.get("order_id", "")
    conn = _conn()
    if order_id:
        rows = conn.execute(
            "SELECT * FROM discrepancy_logs WHERE order_id=? ORDER BY created_at",
            (int(order_id),),
        ).fetchall()
    else:
        rows = conn.execute("SELECT * FROM discrepancy_logs WHERE resolved=0 ORDER BY created_at").fetchall()
    conn.close()
    return JSONResponse([dict_from_row(r) for r in rows])


async def resolve_discrepancy(request: Request):
    disc_id = int(request.path_params["id"])
    body = await request.json()
    conn = _conn()
    conn.execute("UPDATE discrepancy_logs SET resolved=1 WHERE id=?", (disc_id,))
    conn.commit()
    conn.close()
    return JSONResponse({"ok": True})


async def get_operation_logs(request: Request):
    order_id = request.query_params.get("order_id", "")
    conn = _conn()
    if order_id:
        rows = conn.execute(
            "SELECT o.*, u.display_name as operator_name FROM operation_logs o LEFT JOIN users u ON o.operator_id=u.id WHERE o.order_id=? ORDER BY o.created_at",
            (int(order_id),),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT o.*, u.display_name as operator_name FROM operation_logs o LEFT JOIN users u ON o.operator_id=u.id ORDER BY o.created_at DESC LIMIT 100"
        ).fetchall()
    conn.close()
    return JSONResponse([dict_from_row(r) for r in rows])


async def get_statistics(request: Request):
    conn = _conn()
    total = conn.execute("SELECT COUNT(*) as cnt FROM rectification_orders").fetchone()["cnt"]
    by_status = {}
    for row in conn.execute("SELECT status, COUNT(*) as cnt FROM rectification_orders GROUP BY status"):
        by_status[row["status"]] = row["cnt"]
    by_exception = {}
    for row in conn.execute("SELECT exception_reason, COUNT(*) as cnt FROM rectification_orders WHERE exception_reason != '' GROUP BY exception_reason"):
        by_exception[row["exception_reason"]] = row["cnt"]
    discrepancy_count = conn.execute("SELECT COUNT(*) as cnt FROM discrepancy_logs WHERE resolved=0").fetchone()["cnt"]
    conn.close()
    return JSONResponse({
        "total": total,
        "by_status": by_status,
        "by_exception": by_exception,
        "unresolved_discrepancies": discrepancy_count,
    })


routes = [
    Route("/api/login", login, methods=["POST"]),
    Route("/api/users", get_users, methods=["GET"]),
    Route("/api/orders", list_orders, methods=["GET"]),
    Route("/api/orders", create_order, methods=["POST"]),
    Route("/api/orders/{id:int}", get_order, methods=["GET"]),
    Route("/api/orders/{id:int}", update_order, methods=["PUT"]),
    Route("/api/batch-import", batch_import, methods=["POST"]),
    Route("/api/discrepancies", get_discrepancies, methods=["GET"]),
    Route("/api/discrepancies/{id:int}/resolve", resolve_discrepancy, methods=["PUT"]),
    Route("/api/operation-logs", get_operation_logs, methods=["GET"]),
    Route("/api/statistics", get_statistics, methods=["GET"]),
]

middleware = [
    Middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    ),
]

app = Starlette(
    routes=routes,
    middleware=middleware,
    on_startup=[init_db],
)

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8003)
