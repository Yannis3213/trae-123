import uuid
import csv
import io
from datetime import datetime
from starlette.responses import JSONResponse
from database import get_db


def _row_to_dict(row):
    if row is None:
        return None
    return dict(row)


async def list_orders(request):
    db = get_db()
    try:
        status = request.query_params.get("status")
        role = request.query_params.get("role")
        user_id = request.query_params.get("user_id")
        batch_id = request.query_params.get("batch_id")

        query = "SELECT * FROM repair_orders WHERE 1=1"
        params = []

        if status:
            query += " AND status = ?"
            params.append(status)
        if role == "service_staff" and user_id:
            query += " AND creator_id = ?"
            params.append(user_id)
        if role == "dispatcher" and status in (None, "pending", "dispatching", "reviewing"):
            query += " AND status IN ('pending', 'dispatching', 'reviewing')"
        if batch_id:
            query += " AND batch_id = ?"
            params.append(batch_id)

        query += " ORDER BY created_at DESC"
        rows = db.execute(query, params).fetchall()
        orders = [_row_to_dict(r) for r in rows]

        now = datetime.utcnow()
        for o in orders:
            if o.get("deadline") and o.get("status") not in ("confirmed",):
                try:
                    dl = datetime.fromisoformat(o["deadline"])
                    o["is_overdue"] = now > dl
                except (ValueError, TypeError):
                    o["is_overdue"] = False
            else:
                o["is_overdue"] = False

        return JSONResponse({"orders": orders})
    finally:
        db.close()


async def get_order(request):
    order_id = request.path_params["id"]
    db = get_db()
    try:
        order = db.execute("SELECT * FROM repair_orders WHERE id = ?", (order_id,)).fetchone()
        if not order:
            return JSONResponse({"error": "工单不存在"}, status_code=404)

        order_dict = _row_to_dict(order)
        now = datetime.utcnow()
        if order_dict.get("deadline") and order_dict.get("status") != "confirmed":
            try:
                dl = datetime.fromisoformat(order_dict["deadline"])
                order_dict["is_overdue"] = now > dl
            except (ValueError, TypeError):
                order_dict["is_overdue"] = False
        else:
            order_dict["is_overdue"] = False

        records = db.execute(
            "SELECT * FROM process_records WHERE order_id = ? ORDER BY created_at",
            (order_id,),
        ).fetchall()
        order_dict["process_records"] = [_row_to_dict(r) for r in records]

        attachments = db.execute(
            "SELECT * FROM attachments WHERE order_id = ? ORDER BY created_at",
            (order_id,),
        ).fetchall()
        order_dict["attachments"] = [_row_to_dict(a) for a in attachments]

        exceptions = db.execute(
            "SELECT * FROM exception_reasons WHERE order_id = ? ORDER BY created_at",
            (order_id,),
        ).fetchall()
        order_dict["exception_reasons"] = [_row_to_dict(e) for e in exceptions]

        return JSONResponse(order_dict)
    finally:
        db.close()


async def create_order(request):
    body = await request.json()
    user_id = body.get("creator_id", "u1")
    db = get_db()
    try:
        user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not user or user["role"] != "service_staff":
            return JSONResponse({"error": "仅客服专员可创建工单", "error_type": "permission"}, status_code=403)

        order_id = str(uuid.uuid4())[:8]
        order_no = body.get("order_no", f"WX-{datetime.utcnow().strftime('%Y%m%d')}-{order_id}")
        now = datetime.utcnow().isoformat()

        db.execute(
            """INSERT INTO repair_orders
            (id, order_no, customer_name, product_model, fault_desc, repair_reason, status, creator_id, created_at, updated_at, deadline)
            VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)""",
            (
                order_id,
                order_no,
                body.get("customer_name", ""),
                body.get("product_model", ""),
                body.get("fault_desc", ""),
                body.get("repair_reason", ""),
                user_id,
                now,
                now,
                body.get("deadline"),
            ),
        )

        db.execute(
            "INSERT INTO process_records (id, order_id, action, operator_id, operator_name, role, remark, created_at) VALUES (?, ?, 'create', ?, ?, 'service_staff', '创建返修工单', ?)",
            (str(uuid.uuid4())[:8], order_id, user_id, user["username"], now),
        )

        db.commit()
        order = _row_to_dict(db.execute("SELECT * FROM repair_orders WHERE id = ?", (order_id,)).fetchone())
        return JSONResponse(order, status_code=201)
    except Exception as e:
        db.rollback()
        return JSONResponse({"error": str(e), "error_type": "status"}, status_code=400)
    finally:
        db.close()


async def dispatch_order(request):
    order_id = request.path_params["id"]
    body = await request.json()
    user_id = body.get("operator_id", "u2")
    db = get_db()
    try:
        user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not user or user["role"] != "dispatcher":
            return JSONResponse({"error": "仅师傅调度可指派师傅", "error_type": "permission"}, status_code=403)

        order = db.execute("SELECT * FROM repair_orders WHERE id = ?", (order_id,)).fetchone()
        if not order:
            return JSONResponse({"error": "工单不存在", "error_type": "status"}, status_code=404)
        if order["status"] not in ("pending", "dispatching"):
            return JSONResponse({"error": "工单状态不允许调度，当前状态：" + order["status"], "error_type": "status_conflict"}, status_code=409)

        assignee = body.get("assignee", "")
        responsibility = body.get("responsibility", "")
        now = datetime.utcnow().isoformat()
        new_status = "reviewing" if responsibility else "dispatching"

        db.execute(
            "UPDATE repair_orders SET assignee = ?, responsibility = ?, status = ?, updated_at = ? WHERE id = ?",
            (assignee, responsibility, new_status, now, order_id),
        )

        remark = f"指派{assignee}处理"
        if responsibility:
            remark += f"，判定责任：{responsibility}"
        db.execute(
            "INSERT INTO process_records (id, order_id, action, operator_id, operator_name, role, remark, created_at) VALUES (?, ?, 'dispatch', ?, ?, 'dispatcher', ?, ?)",
            (str(uuid.uuid4())[:8], order_id, user_id, user["username"], remark, now),
        )

        db.commit()
        order = _row_to_dict(db.execute("SELECT * FROM repair_orders WHERE id = ?", (order_id,)).fetchone())
        return JSONResponse(order)
    except Exception as e:
        db.rollback()
        return JSONResponse({"error": str(e), "error_type": "status"}, status_code=400)
    finally:
        db.close()


async def review_order(request):
    order_id = request.path_params["id"]
    body = await request.json()
    user_id = body.get("operator_id", "u3")
    action_type = body.get("action", "confirm")
    db = get_db()
    try:
        user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not user or user["role"] != "manager":
            return JSONResponse({"error": "仅服务经理可复核工单", "error_type": "permission"}, status_code=403)

        order = db.execute("SELECT * FROM repair_orders WHERE id = ?", (order_id,)).fetchone()
        if not order:
            return JSONResponse({"error": "工单不存在", "error_type": "status"}, status_code=404)
        if order["status"] not in ("reviewing", "exception"):
            return JSONResponse({"error": "工单状态不允许复核，当前状态：" + order["status"], "error_type": "status_conflict"}, status_code=409)

        now = datetime.utcnow().isoformat()
        remark = body.get("remark", "")

        if action_type == "confirm":
            db.execute(
                "UPDATE repair_orders SET status = 'confirmed', updated_at = ? WHERE id = ?",
                (now, order_id),
            )
            db.execute(
                "INSERT INTO process_records (id, order_id, action, operator_id, operator_name, role, remark, created_at) VALUES (?, ?, 'confirm', ?, ?, 'manager', ?, ?)",
                (str(uuid.uuid4())[:8], order_id, user_id, user["username"], remark or "确认办结", now),
            )
        elif action_type == "mark_exception":
            exception_type = body.get("exception_type", "status_conflict")
            description = body.get("description", remark or "标记异常")
            db.execute(
                "UPDATE repair_orders SET status = 'exception', exception_type = ?, updated_at = ? WHERE id = ?",
                (exception_type, now, order_id),
            )
            db.execute(
                "INSERT INTO process_records (id, order_id, action, operator_id, operator_name, role, remark, created_at) VALUES (?, ?, 'mark_exception', ?, ?, 'manager', ?, ?)",
                (str(uuid.uuid4())[:8], order_id, user_id, user["username"], f"标记异常：{description}", now),
            )
            db.execute(
                "INSERT INTO exception_reasons (id, order_id, exception_type, description, created_at) VALUES (?, ?, ?, ?, ?)",
                (str(uuid.uuid4())[:8], order_id, exception_type, description, now),
            )
        elif action_type == "return":
            db.execute(
                "UPDATE repair_orders SET status = 'returned', updated_at = ? WHERE id = ?",
                (now, order_id),
            )
            db.execute(
                "INSERT INTO process_records (id, order_id, action, operator_id, operator_name, role, remark, created_at) VALUES (?, ?, 'return', ?, ?, 'manager', ?, ?)",
                (str(uuid.uuid4())[:8], order_id, user_id, user["username"], remark or "退回补正", now),
            )

        db.execute(
            "INSERT INTO audit_notes (id, order_id, content, operator_id, created_at) VALUES (?, ?, ?, ?, ?)",
            (str(uuid.uuid4())[:8], order_id, f"服务经理{action_type}工单{order['order_no']}", user_id, now),
        )

        db.commit()
        order = _row_to_dict(db.execute("SELECT * FROM repair_orders WHERE id = ?", (order_id,)).fetchone())
        return JSONResponse(order)
    except Exception as e:
        db.rollback()
        return JSONResponse({"error": str(e), "error_type": "status"}, status_code=400)
    finally:
        db.close()


async def return_order(request):
    order_id = request.path_params["id"]
    body = await request.json()
    user_id = body.get("operator_id", "u3")
    db = get_db()
    try:
        user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not user or user["role"] != "manager":
            return JSONResponse({"error": "仅服务经理可退回工单", "error_type": "permission"}, status_code=403)

        order = db.execute("SELECT * FROM repair_orders WHERE id = ?", (order_id,)).fetchone()
        if not order:
            return JSONResponse({"error": "工单不存在", "error_type": "status"}, status_code=404)
        if order["status"] not in ("reviewing", "exception"):
            return JSONResponse({"error": "工单状态不允许退回，当前状态：" + order["status"], "error_type": "status_conflict"}, status_code=409)

        now = datetime.utcnow().isoformat()
        remark = body.get("remark", "退回补正")

        db.execute(
            "UPDATE repair_orders SET status = 'returned', updated_at = ? WHERE id = ?",
            (now, order_id),
        )
        db.execute(
            "INSERT INTO process_records (id, order_id, action, operator_id, operator_name, role, remark, created_at) VALUES (?, ?, 'return', ?, ?, 'manager', ?, ?)",
            (str(uuid.uuid4())[:8], order_id, user_id, user["username"], remark, now),
        )

        db.commit()
        order = _row_to_dict(db.execute("SELECT * FROM repair_orders WHERE id = ?", (order_id,)).fetchone())
        return JSONResponse(order)
    except Exception as e:
        db.rollback()
        return JSONResponse({"error": str(e), "error_type": "status"}, status_code=400)
    finally:
        db.close()


async def batch_import(request):
    form = await request.form()
    file = form.get("file")
    operator_id = form.get("operator_id", "u1")

    if not file:
        return JSONResponse({"error": "请上传文件", "error_type": "material"}, status_code=400)

    content = await file.read()
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text = content.decode("gbk")
        except UnicodeDecodeError:
            return JSONResponse({"error": "文件编码不支持，请使用UTF-8或GBK编码", "error_type": "material"}, status_code=400)

    reader = csv.DictReader(io.StringIO(text))
    batch_id = f"batch_{datetime.utcnow().strftime('%Y%m%d%H%M%S')}"
    results = {"batch_id": batch_id, "total": 0, "success": 0, "failed": 0, "errors": []}

    db = get_db()
    try:
        user = db.execute("SELECT * FROM users WHERE id = ?", (operator_id,)).fetchone()
        if not user or user["role"] != "service_staff":
            return JSONResponse({"error": "仅客服专员可批量导入", "error_type": "permission"}, status_code=403)

        for i, row in enumerate(reader, start=2):
            results["total"] += 1
            errors = []

            customer_name = row.get("customer_name", "").strip()
            if not customer_name:
                errors.append({"row": i, "reason": "客户名称不能为空", "error_type": "material"})

            fault_desc = row.get("fault_desc", "").strip()
            if not fault_desc:
                errors.append({"row": i, "reason": "故障描述不能为空", "error_type": "material"})

            deadline = row.get("deadline", "").strip()
            if deadline:
                try:
                    datetime.fromisoformat(deadline)
                except ValueError:
                    errors.append({"row": i, "reason": "截止时间格式错误", "error_type": "material"})

            if errors:
                results["failed"] += 1
                results["errors"].extend(errors)
                continue

            order_id = str(uuid.uuid4())[:8]
            order_no = row.get("order_no", "").strip() or f"WX-{datetime.utcnow().strftime('%Y%m%d')}-{order_id}"
            now = datetime.utcnow().isoformat()

            try:
                db.execute(
                    """INSERT INTO repair_orders
                    (id, order_no, customer_name, product_model, fault_desc, repair_reason, status, creator_id, created_at, updated_at, deadline, batch_id)
                    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)""",
                    (
                        order_id,
                        order_no,
                        customer_name,
                        row.get("product_model", ""),
                        fault_desc,
                        row.get("repair_reason", ""),
                        operator_id,
                        now,
                        now,
                        deadline or None,
                        batch_id,
                    ),
                )
                db.execute(
                    "INSERT INTO process_records (id, order_id, action, operator_id, operator_name, role, remark, created_at) VALUES (?, ?, 'create', ?, ?, 'service_staff', '批量导入创建返修工单', ?)",
                    (str(uuid.uuid4())[:8], order_id, operator_id, user["username"], now),
                )
                results["success"] += 1
            except Exception as e:
                results["failed"] += 1
                results["errors"].append({"row": i, "reason": str(e), "error_type": "status"})

        db.execute(
            "INSERT INTO audit_notes (id, batch_id, content, operator_id, created_at) VALUES (?, ?, ?, ?, ?)",
            (str(uuid.uuid4())[:8], batch_id, f"批量导入{results['total']}条返修工单，成功{results['success']}条，失败{results['failed']}条", operator_id, datetime.utcnow().isoformat()),
        )

        db.commit()
        return JSONResponse(results, status_code=201)
    except Exception as e:
        db.rollback()
        return JSONResponse({"error": str(e), "error_type": "status"}, status_code=400)
    finally:
        db.close()


async def get_import_result(request):
    batch_id = request.path_params["batch_id"]
    db = get_db()
    try:
        orders = db.execute("SELECT * FROM repair_orders WHERE batch_id = ?", (batch_id,)).fetchall()
        audit = db.execute("SELECT * FROM audit_notes WHERE batch_id = ?", (batch_id,)).fetchall()
        return JSONResponse({
            "batch_id": batch_id,
            "orders": [_row_to_dict(o) for o in orders],
            "audit": [_row_to_dict(a) for a in audit],
        })
    finally:
        db.close()


async def list_audit(request):
    db = get_db()
    try:
        batch_id = request.query_params.get("batch_id")
        query = "SELECT * FROM audit_notes WHERE 1=1"
        params = []
        if batch_id:
            query += " AND batch_id = ?"
            params.append(batch_id)
        query += " ORDER BY created_at DESC"
        rows = db.execute(query, params).fetchall()
        return JSONResponse({"audit_notes": [_row_to_dict(r) for r in rows]})
    finally:
        db.close()


async def audit_stats(request):
    db = get_db()
    try:
        stats = {}
        for etype in ("material", "permission", "timeout", "status_conflict"):
            count = db.execute("SELECT COUNT(*) FROM exception_reasons WHERE exception_type = ?", (etype,)).fetchone()[0]
            stats[etype] = count
        return JSONResponse(stats)
    finally:
        db.close()


async def export_audit(request):
    db = get_db()
    try:
        rows = db.execute("""
            SELECT an.*, ro.order_no, er.exception_type, er.description
            FROM audit_notes an
            LEFT JOIN repair_orders ro ON an.order_id = ro.id
            LEFT JOIN exception_reasons er ON er.order_id = ro.id
            ORDER BY an.created_at DESC
        """).fetchall()

        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["审计ID", "工单号", "批次ID", "内容", "异常类型", "异常描述", "操作人", "时间"])
        for r in rows:
            d = _row_to_dict(r)
            writer.writerow([
                d.get("id", ""),
                d.get("order_no", ""),
                d.get("batch_id", ""),
                d.get("content", ""),
                d.get("exception_type", ""),
                d.get("description", ""),
                d.get("operator_id", ""),
                d.get("created_at", ""),
            ])

        from starlette.responses import Response
        return Response(
            content=output.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=audit_export.csv"},
        )
    finally:
        db.close()
