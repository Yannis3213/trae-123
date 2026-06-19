import uuid
import csv
import io
import os
from datetime import datetime
from starlette.responses import JSONResponse
from database import get_db


def _row_to_dict(row):
    if row is None:
        return None
    return dict(row)


VALID_EXCEPTION_TYPES = {"material", "permission", "timeout", "status_conflict"}
EXCEPTION_TYPE_FALLBACK = "status_conflict"


def _normalize_exception_type(error_type):
    if error_type and error_type in VALID_EXCEPTION_TYPES:
        return error_type
    return EXCEPTION_TYPE_FALLBACK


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
            """SELECT a.*, u.username as uploaded_by_name
               FROM attachments a
               LEFT JOIN users u ON a.uploaded_by = u.id
               WHERE a.order_id = ? ORDER BY a.created_at""",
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
        return JSONResponse({"error": str(e), "error_type": "status_conflict"}, status_code=400)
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
            return JSONResponse({"error": "工单不存在", "error_type": "status_conflict"}, status_code=404)
        if order["status"] not in ("pending", "dispatching", "returned"):
            return JSONResponse({"error": "工单状态不允许调度，当前状态：" + order["status"], "error_type": "status_conflict"}, status_code=409)

        assignee = body.get("assignee", "")
        responsibility = body.get("responsibility", "")
        now = datetime.utcnow().isoformat()
        new_status = "reviewing" if responsibility else "dispatching"
        is_redispatch = order["status"] == "returned"

        db.execute(
            "UPDATE repair_orders SET assignee = ?, responsibility = ?, status = ?, updated_at = ? WHERE id = ?",
            (assignee, responsibility, new_status, now, order_id),
        )

        remark = f"{'二次派工，指派' if is_redispatch else '指派'}{assignee}处理"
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
        return JSONResponse({"error": str(e), "error_type": "status_conflict"}, status_code=400)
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
            return JSONResponse({"error": "工单不存在", "error_type": "status_conflict"}, status_code=404)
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
        return JSONResponse({"error": str(e), "error_type": "status_conflict"}, status_code=400)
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
            return JSONResponse({"error": "工单不存在", "error_type": "status_conflict"}, status_code=404)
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
        return JSONResponse({"error": str(e), "error_type": "status_conflict"}, status_code=400)
    finally:
        db.close()


def _validate_import_row(row, row_num, now, db):
    errors = []

    customer_name = row.get("customer_name", "").strip()
    if not customer_name:
        errors.append({"reason": "客户名称不能为空", "error_type": "material"})

    fault_desc = row.get("fault_desc", "").strip()
    if not fault_desc:
        errors.append({"reason": "故障描述不能为空", "error_type": "material"})

    deadline = row.get("deadline", "").strip()
    deadline_dt = None
    if deadline:
        try:
            deadline_dt = datetime.fromisoformat(deadline)
        except ValueError:
            errors.append({"reason": "截止时间格式错误，应为 ISO 格式如 2025-07-01T09:00:00", "error_type": "material"})
    else:
        errors.append({"reason": "截止时间不能为空", "error_type": "material"})

    if not errors and deadline_dt:
        if deadline_dt < now:
            errors.append({"reason": f"截止时间 {deadline} 已逾期，当前时间 {now.isoformat()}", "error_type": "timeout"})

    material_flag = row.get("material_flag", "").strip().lower()
    if material_flag in ("缺料", "无", "no", "none", "false", "0"):
        errors.append({"reason": "检测到缺料标记：维修所需配件不足", "error_type": "material"})

    order_no = row.get("order_no", "").strip()
    if order_no:
        existing = db.execute("SELECT id, status FROM repair_orders WHERE order_no = ?", (order_no,)).fetchone()
        if existing:
            errors.append({
                "reason": f"工单号 {order_no} 已存在（当前状态：{existing['status']}）",
                "error_type": "status_conflict"
            })

    return errors, customer_name, fault_desc, deadline, order_no, deadline_dt


def _persist_import_detail(db, batch_id, row_num, row, import_status, fail_reason=None, fail_type=None, order_id=None):
    detail_id = str(uuid.uuid4())[:8]
    db.execute(
        """INSERT INTO import_details
        (id, batch_id, row_number, order_no, customer_name, product_model, fault_desc, repair_reason, deadline,
         import_status, fail_reason, fail_type, order_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            detail_id, batch_id, row_num,
            row.get("order_no", "").strip(),
            row.get("customer_name", "").strip(),
            row.get("product_model", "").strip(),
            row.get("fault_desc", "").strip(),
            row.get("repair_reason", "").strip(),
            row.get("deadline", "").strip(),
            import_status, fail_reason, fail_type, order_id,
        ),
    )
    return detail_id


def _create_exception_order(db, row, errors, batch_id, operator_id, username):
    customer_name = row.get("customer_name", "").strip() or "未知客户"
    fault_desc = row.get("fault_desc", "").strip()
    original_order_no = row.get("order_no", "").strip()
    order_no = f"EX-{datetime.utcnow().strftime('%Y%m%d')}-{str(uuid.uuid4())[:4]}"
    order_id = str(uuid.uuid4())[:8]
    now = datetime.utcnow().isoformat()
    primary_error = errors[0]
    exception_type = _normalize_exception_type(primary_error.get("error_type"))
    exception_desc = "; ".join([e.get("reason", "") for e in errors])
    if original_order_no:
        exception_desc = f"原工单号[{original_order_no}] " + exception_desc

    db.execute(
        """INSERT INTO repair_orders
        (id, order_no, customer_name, product_model, fault_desc, repair_reason, status, exception_type,
         creator_id, created_at, updated_at, deadline, batch_id, assignee, responsibility)
        VALUES (?, ?, ?, ?, ?, ?, 'exception', ?, ?, ?, ?, ?, ?, ?, '异常单-导入校验失败')""",
        (
            order_id, order_no, customer_name,
            row.get("product_model", "").strip(),
            fault_desc or "批量导入校验失败",
            row.get("repair_reason", "").strip(),
            exception_type,
            operator_id, now, now,
            row.get("deadline", "").strip() or None,
            batch_id,
            None,
        ),
    )

    ex_id = str(uuid.uuid4())[:8]
    db.execute(
        "INSERT INTO exception_reasons (id, order_id, exception_type, description, created_at) VALUES (?, ?, ?, ?, ?)",
        (ex_id, order_id, exception_type, f"批量导入校验异常：{exception_desc}", now),
    )

    db.execute(
        "INSERT INTO process_records (id, order_id, action, operator_id, operator_name, role, remark, created_at) VALUES (?, ?, 'create', ?, ?, 'service_staff', ?, ?)",
        (str(uuid.uuid4())[:8], order_id, operator_id, username, f"批量导入校验失败，自动生成异常单：{exception_desc}", now),
    )

    return order_id, exception_type, exception_desc


async def batch_import(request):
    try:
        form = await request.form()
    except Exception as e:
        return JSONResponse({
            "error": f"表单解析失败：{str(e)}",
            "error_type": _normalize_exception_type("material")
        }, status_code=400)

    file = form.get("file")
    operator_id = form.get("operator_id", "u1")

    if not file:
        return JSONResponse({"error": "请上传文件", "error_type": "material"}, status_code=400)

    filename = file.filename or "unknown.csv"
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
    now = datetime.utcnow()
    results = {"batch_id": batch_id, "total": 0, "success": 0, "failed": 0, "exception_orders": 0, "errors": [], "details": []}

    db = get_db()
    try:
        user = db.execute("SELECT * FROM users WHERE id = ?", (operator_id,)).fetchone()
        if not user or user["role"] != "service_staff":
            return JSONResponse({"error": "仅客服专员可批量导入", "error_type": "permission"}, status_code=403)

        batch_uuid = str(uuid.uuid4())[:8]
        db.execute(
            """INSERT INTO import_batches
            (id, batch_id, filename, operator_id, total_count, success_count, failed_count, created_at)
            VALUES (?, ?, ?, ?, 0, 0, 0, ?)""",
            (batch_uuid, batch_id, filename, operator_id, now.isoformat()),
        )

        rows = list(reader)
        results["total"] = len(rows)

        for i, row in enumerate(rows, start=2):
            row_success = False
            row_order_id = None
            row_fail_reason = None
            row_fail_type = None
            row_errors = []

            try:
                errors, customer_name, fault_desc, deadline, order_no, deadline_dt = _validate_import_row(row, i, now, db)

                if errors:
                    normalized_errors = []
                    for e in errors:
                        norm_type = _normalize_exception_type(e.get("error_type"))
                        normalized_errors.append({"row": i, "reason": e["reason"], "error_type": norm_type})
                    row_errors = normalized_errors
                    row_fail_type = normalized_errors[0]["error_type"]
                    row_fail_reason = "; ".join([e["reason"] for e in normalized_errors])

                    exc_order_id, exc_type, exc_desc = _create_exception_order(db, row, normalized_errors, batch_id, operator_id, user["username"])
                    row_order_id = exc_order_id
                else:
                    order_id = str(uuid.uuid4())[:8]
                    final_order_no = order_no or f"WX-{datetime.utcnow().strftime('%Y%m%d')}-{order_id}"
                    now_str = now.isoformat()
                    assignee = None
                    responsibility = None

                    if deadline_dt and (deadline_dt - now).days < 1:
                        assignee = "紧急处理组"
                        responsibility = "临期工单-需优先处理"

                    db.execute(
                        """INSERT INTO repair_orders
                        (id, order_no, customer_name, product_model, fault_desc, repair_reason, status, creator_id,
                         created_at, updated_at, deadline, batch_id, assignee, responsibility)
                        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?)""",
                        (
                            order_id, final_order_no, customer_name,
                            row.get("product_model", "").strip(),
                            fault_desc, row.get("repair_reason", "").strip(),
                            operator_id, now_str, now_str, deadline or None,
                            batch_id, assignee, responsibility,
                        ),
                    )
                    db.execute(
                        "INSERT INTO process_records (id, order_id, action, operator_id, operator_name, role, remark, created_at) VALUES (?, ?, 'create', ?, ?, 'service_staff', ?, ?)",
                        (str(uuid.uuid4())[:8], order_id, operator_id, user["username"],
                         f"批量导入创建返修工单{responsibility and '，' + responsibility or ''}", now_str),
                    )
                    row_order_id = order_id
                    row_success = True

            except Exception as e:
                err_msg = str(e)
                error_type = _normalize_exception_type("status_conflict" if "UNIQUE" in err_msg else None)
                row_fail_type = error_type
                row_fail_reason = f"导入处理异常：{err_msg}"
                row_errors = [{"row": i, "reason": row_fail_reason, "error_type": error_type}]

                try:
                    exc_order_id, exc_type, exc_desc = _create_exception_order(db, row, row_errors, batch_id, operator_id, user["username"])
                    row_order_id = exc_order_id
                except Exception:
                    pass

            if row_success:
                results["success"] += 1
                _persist_import_detail(db, batch_id, i, row, "success", order_id=row_order_id)
            else:
                results["failed"] += 1
                for e in row_errors:
                    results["errors"].append(e)
                if row_order_id:
                    results["exception_orders"] += 1
                _persist_import_detail(db, batch_id, i, row, "failed", row_fail_reason, row_fail_type, row_order_id)

        db.execute(
            "UPDATE import_batches SET total_count = ?, success_count = ?, failed_count = ? WHERE batch_id = ?",
            (results["total"], results["success"], results["failed"], batch_id),
        )

        audit_content = f"批量导入{results['total']}条返修工单，成功{results['success']}条，失败{results['failed']}条，生成异常单{results['exception_orders']}张"
        db.execute(
            "INSERT INTO audit_notes (id, batch_id, content, operator_id, created_at) VALUES (?, ?, ?, ?, ?)",
            (str(uuid.uuid4())[:8], batch_id, audit_content, operator_id, now.isoformat()),
        )

        db.commit()
        return JSONResponse(results, status_code=201)
    except Exception as e:
        db.rollback()
        return JSONResponse({"error": str(e), "error_type": "status_conflict"}, status_code=400)
    finally:
        db.close()


async def list_import_batches(request):
    db = get_db()
    try:
        rows = db.execute(
            """SELECT b.*, u.username, u.role
               FROM import_batches b
               LEFT JOIN users u ON b.operator_id = u.id
               ORDER BY b.created_at DESC
               LIMIT 100"""
        ).fetchall()
        return JSONResponse({"batches": [_row_to_dict(r) for r in rows]})
    finally:
        db.close()


async def get_import_result(request):
    batch_id = request.path_params["batch_id"]
    db = get_db()
    try:
        batch = db.execute(
            """SELECT b.*, u.username, u.role
               FROM import_batches b
               LEFT JOIN users u ON b.operator_id = u.id
               WHERE b.batch_id = ?""",
            (batch_id,),
        ).fetchone()
        if not batch:
            return JSONResponse({"error": "批次不存在", "error_type": "material"}, status_code=404)

        details = db.execute(
            """SELECT d.*, ro.order_no as linked_order_no, ro.status as linked_order_status
               FROM import_details d
               LEFT JOIN repair_orders ro ON d.order_id = ro.id
               WHERE d.batch_id = ?
               ORDER BY d.row_number""",
            (batch_id,),
        ).fetchall()

        orders = db.execute("SELECT * FROM repair_orders WHERE batch_id = ?", (batch_id,)).fetchall()
        audit = db.execute("SELECT * FROM audit_notes WHERE batch_id = ?", (batch_id,)).fetchall()
        exceptions = db.execute(
            """SELECT er.*, ro.order_no
               FROM exception_reasons er
               LEFT JOIN repair_orders ro ON er.order_id = ro.id
               WHERE ro.batch_id = ?""",
            (batch_id,),
        ).fetchall()

        return JSONResponse({
            "batch": _row_to_dict(batch),
            "details": [_row_to_dict(d) for d in details],
            "orders": [_row_to_dict(o) for o in orders],
            "audit": [_row_to_dict(a) for a in audit],
            "exceptions": [_row_to_dict(e) for e in exceptions],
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


async def create_attachment(request):
    order_id = request.path_params["id"]
    try:
        form = await request.form()
    except Exception as e:
        return JSONResponse({
            "error": f"表单解析失败：{str(e)}",
            "error_type": _normalize_exception_type("material")
        }, status_code=400)

    file = form.get("file")
    operator_id = form.get("operator_id", "u1")

    if not file:
        return JSONResponse({"error": "请上传文件", "error_type": "material"}, status_code=400)

    db = get_db()
    try:
        user = db.execute("SELECT * FROM users WHERE id = ?", (operator_id,)).fetchone()
        if not user:
            return JSONResponse({"error": "用户不存在", "error_type": "permission"}, status_code=403)

        order = db.execute("SELECT * FROM repair_orders WHERE id = ?", (order_id,)).fetchone()
        if not order:
            return JSONResponse({"error": "工单不存在", "error_type": "status_conflict"}, status_code=404)

        content = await file.read()
        filename = file.filename or "unknown"
        project_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        upload_dir = os.path.join(project_root, "uploads")
        os.makedirs(upload_dir, exist_ok=True)
        file_id = str(uuid.uuid4())[:8]
        file_path = os.path.join(upload_dir, f"{file_id}_{filename}")
        with open(file_path, "wb") as f:
            f.write(content)

        att_id = str(uuid.uuid4())[:8]
        now = datetime.utcnow().isoformat()
        db.execute(
            "INSERT INTO attachments (id, order_id, filename, file_path, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (att_id, order_id, filename, file_path, operator_id, now),
        )
        db.execute(
            "INSERT INTO process_records (id, order_id, action, operator_id, operator_name, role, remark, created_at) VALUES (?, ?, 'upload_attachment', ?, ?, ?, ?, ?)",
            (str(uuid.uuid4())[:8], order_id, operator_id, user["username"], user["role"], f"上传附件：{filename}", now),
        )
        db.commit()

        attachment = db.execute("""
            SELECT a.*, u.username as uploaded_by_name
            FROM attachments a
            LEFT JOIN users u ON a.uploaded_by = u.id
            WHERE a.id = ?
        """, (att_id,)).fetchone()
        return JSONResponse(_row_to_dict(attachment), status_code=201)
    except Exception as e:
        db.rollback()
        return JSONResponse({"error": str(e), "error_type": "status_conflict"}, status_code=400)
    finally:
        db.close()
