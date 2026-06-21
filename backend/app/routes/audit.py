from starlette.routing import Route
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.database import get_connection
from app.auth import get_current_user


def _row_to_dict(row) -> dict:
    return {k: row[k] for k in row.keys()}


ACTION_LABELS = {
    "create": "创建订单",
    "assign": "分派办理",
    "batch_assign": "批量分派",
    "audit_pass": "审核通过",
    "audit_fail": "审核不通过",
    "request_correction": "退回补正",
    "resubmit": "重新提交",
    "archive": "复核归档",
    "batch_archive": "批量归档",
    "reject_archive": "复核驳回",
    "follow_up": "回访登记",
    "add_record": "添加记录",
    "pick_drug": "药品拣配",
    "pickup_confirm": "顾客取药确认",
    "pickup_return": "顾客退回药品",
}

STATUS_LABELS = {
    "pending_assign": "待分派",
    "transferred": "已转办",
    "correction_requested": "退回补正",
    "pending_review": "待复核",
    "followed_up": "已回访",
    "archived": "已归档",
    None: "-",
}


async def get_audit_trails(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"error": "未登录"}, status_code=401)

    order_id = request.path_params.get("order_id")
    params = request.query_params
    page = int(params.get("page", "1"))
    page_size = int(params.get("page_size", "50"))
    offset = (page - 1) * page_size

    with get_connection() as conn:
        if order_id:
            total = conn.execute(
                "SELECT COUNT(*) AS cnt FROM audit_trails WHERE order_id = ?",
                (order_id,),
            ).fetchone()["cnt"]
            rows = conn.execute(
                """SELECT at.* FROM audit_trails at
                   WHERE at.order_id = ?
                   ORDER BY at.created_at DESC
                   LIMIT ? OFFSET ?""",
                (order_id, page_size, offset),
            ).fetchall()
        else:
            total = conn.execute("SELECT COUNT(*) AS cnt FROM audit_trails").fetchone()["cnt"]
            rows = conn.execute(
                """SELECT at.*, po.order_no, po.patient_name
                   FROM audit_trails at
                   LEFT JOIN prescription_orders po ON at.order_id = po.id
                   ORDER BY at.created_at DESC
                   LIMIT ? OFFSET ?""",
                (page_size, offset),
            ).fetchall()

        results = []
        for row in rows:
            item = _row_to_dict(row)
            item["action_label"] = ACTION_LABELS.get(item.get("action"), item.get("action", ""))
            item["from_status_label"] = STATUS_LABELS.get(item.get("from_status"))
            item["to_status_label"] = STATUS_LABELS.get(item.get("to_status"))
            results.append(item)

        return JSONResponse(
            {
                "list": results,
                "total": total,
                "page": page,
                "page_size": page_size,
            }
        )


routes = [
    Route("/", get_audit_trails, methods=["GET"]),
    Route("/{order_id:int}", get_audit_trails, methods=["GET"]),
]
