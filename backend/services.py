import aiosqlite
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any, List, Tuple

from database import get_db


ROLE_NAMES = {
    "registrar": "稿件审核登记员",
    "supervisor": "稿件审核审核主管",
    "reviewer": "新闻采编中心复核负责人",
}

STATUS_NAMES = {
    "pending_review": "待审核",
    "review_passed": "审核通过",
    "synced": "已同步",
    "returned_for_correction": "补正中",
}

ACTION_NAMES = {
    "create": "创建登记",
    "register": "登记入库",
    "correct": "补正材料",
    "process": "审核办理",
    "review": "复核归档",
    "archive": "归档同步",
    "exception": "异常处理",
    "return": "退回补正",
}


def parse_datetime(dt_str: Optional[str]) -> Optional[datetime]:
    """
    统一解析日期时间：
    - 纯日期 YYYY-MM-DD：补到当天 23:59:59（当日截止边界）
    - 纯日期 YYYY/MM/DD：同上
    - 带时间的格式：按原值解析
    所有返回值都带 UTC 时区。
    """
    if not dt_str:
        return None
    datetime_formats = [
        ("%Y-%m-%d %H:%M:%S", False),
        ("%Y-%m-%d %H:%M", False),
        ("%Y-%m-%dT%H:%M:%S", False),
        ("%Y-%m-%dT%H:%M:%SZ", False),
        ("%Y-%m-%d", True),
        ("%Y/%m/%d %H:%M:%S", False),
        ("%Y/%m/%d", True),
    ]
    for fmt, is_date_only in datetime_formats:
        try:
            dt = datetime.strptime(dt_str.strip(), fmt)
            if is_date_only:
                dt = dt.replace(hour=23, minute=59, second=59)
            return dt.replace(tzinfo=timezone.utc)
        except (ValueError, TypeError):
            continue
    return None


def check_overdue(deadline_str: Optional[str]) -> bool:
    """
    统一逾期判断：当前时间（UTC）> 截止时间
    """
    if not deadline_str:
        return False
    deadline = parse_datetime(deadline_str)
    if not deadline:
        return False
    now = datetime.now(timezone.utc)
    return now > deadline


async def get_next_operation_order(db: aiosqlite.Connection, manuscript_id: int) -> int:
    cursor = await db.execute(
        "SELECT MAX(operation_order) as max_order FROM operations WHERE manuscript_id = ?",
        (manuscript_id,),
    )
    row = await cursor.fetchone()
    return (row["max_order"] or 0) + 1


async def create_manuscript(
    user: Dict[str, Any], data: Dict[str, Any]
) -> Tuple[bool, Dict[str, Any], Optional[str], Optional[str]]:
    """
    Returns: (success, result_data, error_code, error_message)
    """
    async with get_db() as db:
        now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        submission_raw = data.get("submission_date") or now
        submission_parsed = parse_datetime(submission_raw)
        submission_date = (
            submission_parsed.strftime("%Y-%m-%d %H:%M:%S")
            if submission_parsed
            else now
        )

        seq_cursor = await db.execute(
            "SELECT COALESCE(MAX(id), 0) + 1 as next_id FROM manuscripts"
        )
        next_id = (await seq_cursor.fetchone())["next_id"]
        manuscript_no = f"MS{datetime.now().year}{datetime.now().month:02d}{next_id:04d}"

        deadline_raw = data.get("deadline")
        deadline = None
        if deadline_raw:
            parsed = parse_datetime(deadline_raw)
            if parsed:
                deadline = parsed.strftime("%Y-%m-%d %H:%M:%S")
        is_overdue = 1 if check_overdue(deadline) else 0

        if is_overdue and not (data.get("exception_reason") and str(data["exception_reason"]).strip()):
            return (
                False,
                {
                    "is_overdue": True,
                    "required_fields": ["exception_reason"],
                },
                "MISSING_EVIDENCE",
                "逾期稿件登记必须填写逾期异常原因说明",
            )

        cursor = await db.execute(
            """
            INSERT INTO manuscripts (
                manuscript_no, title, author, category, word_count,
                submission_date, deadline, status, current_handler_role,
                version, is_overdue, evidence_count, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_review', 'registrar', 1, ?, 0, ?)
            """,
            (
                manuscript_no,
                data["title"],
                data["author"],
                data["category"],
                data["word_count"],
                submission_date,
                deadline,
                is_overdue,
                user["id"],
            ),
        )
        manuscript_id = cursor.lastrowid

        order = await get_next_operation_order(db, manuscript_id)
        exc_reason = data.get("exception_reason") or None
        action_name = ACTION_NAMES["create"]
        if is_overdue:
            action_name += "（逾期登记）"
        await db.execute(
            """
            INSERT INTO operations (
                manuscript_id, operator_id, operator_role, action_type,
                action_name, prev_status, new_status, evidence,
                exception_reason, remark, operation_order, created_at
            ) VALUES (?, ?, ?, 'create', ?, NULL, 'pending_review', NULL, ?, ?, ?, ?)
            """,
            (
                manuscript_id,
                user["id"],
                user["role"],
                action_name,
                exc_reason,
                "稿件审核单初始登记，采编助理录入基础信息",
                order,
                now,
            ),
        )

        return True, {"id": manuscript_id, "manuscript_no": manuscript_no}, None, None


async def correct_manuscript(
    user: Dict[str, Any],
    manuscript_id: int,
    data: Dict[str, Any],
) -> Tuple[bool, Dict[str, Any], Optional[str], Optional[str]]:
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM manuscripts WHERE id = ?", (manuscript_id,)
        )
        ms = await cursor.fetchone()
        if not ms:
            return False, {}, "NOT_FOUND", "稿件审核单不存在"

        if ms["version"] != data["expected_version"]:
            return (
                False,
                {"current_version": ms["version"], "expected_version": data["expected_version"]},
                "VERSION_CONFLICT",
                f"版本冲突：当前版本为{ms['version']}，提交的是版本{data['expected_version']}，请刷新后重试",
            )

        if user["role"] != "registrar":
            return (
                False,
                {"required_role": "registrar", "current_role": user["role"]},
                "PERMISSION_DENIED",
                f"越权操作：补正动作仅稿件审核登记员可执行，当前角色为{ROLE_NAMES[user['role']]}",
            )

        if ms["current_handler_role"] != "registrar":
            return (
                False,
                {"expected_handler": ms["current_handler_role"], "current_role": user["role"]},
                "STATUS_CONFLICT",
                f"状态冲突：当前环节应由{ROLE_NAMES[ms['current_handler_role']]}处理，不处于补正环节",
            )

        if not data.get("evidence") or len(data["evidence"].strip()) < 1:
            return (
                False,
                {},
                "MISSING_EVIDENCE",
                "补正缺少证据材料：必须上传或填写补正凭证",
            )

        now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        new_version = ms["version"] + 1
        new_status = "pending_review"
        new_handler = "supervisor"
        prev_status = ms["status"]

        await db.execute(
            """
            UPDATE manuscripts SET
                status = ?, current_handler_role = ?, version = ?,
                evidence_count = evidence_count + 1, updated_at = ?
            WHERE id = ? AND version = ?
            """,
            (new_status, new_handler, new_version, now, manuscript_id, data["expected_version"]),
        )

        order = await get_next_operation_order(db, manuscript_id)
        correct_exc = data.get("exception_reason") or None
        await db.execute(
            """
            INSERT INTO operations (
                manuscript_id, operator_id, operator_role, action_type,
                action_name, prev_status, new_status, evidence,
                exception_reason, remark, operation_order, created_at
            ) VALUES (?, ?, ?, 'correct', ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                manuscript_id,
                user["id"],
                user["role"],
                ACTION_NAMES["correct"],
                prev_status,
                new_status,
                data["evidence"],
                correct_exc,
                data.get("remark", ""),
                order,
                now,
            ),
        )

        cursor = await db.execute(
            "SELECT * FROM manuscripts WHERE id = ?", (manuscript_id,)
        )
        updated = await cursor.fetchone()

        return True, dict(updated), None, None


async def process_manuscript(
    user: Dict[str, Any],
    manuscript_id: int,
    data: Dict[str, Any],
) -> Tuple[bool, Dict[str, Any], Optional[str], Optional[str]]:
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM manuscripts WHERE id = ?", (manuscript_id,)
        )
        ms = await cursor.fetchone()
        if not ms:
            return False, {}, "NOT_FOUND", "稿件审核单不存在"

        if ms["version"] != data["expected_version"]:
            return (
                False,
                {"current_version": ms["version"], "expected_version": data["expected_version"]},
                "VERSION_CONFLICT",
                f"版本冲突：当前版本为{ms['version']}，提交的是版本{data['expected_version']}，请刷新后重试",
            )

        if user["role"] != "supervisor":
            return (
                False,
                {"required_role": "supervisor", "current_role": user["role"]},
                "PERMISSION_DENIED",
                f"越权操作：审核办理仅稿件审核审核主管可执行，当前角色为{ROLE_NAMES[user['role']]}",
            )

        if ms["current_handler_role"] != "supervisor":
            return (
                False,
                {"expected_handler": ms["current_handler_role"], "current_role": user["role"]},
                "STATUS_CONFLICT",
                f"状态冲突：当前环节应由{ROLE_NAMES[ms['current_handler_role']]}处理，不处于审核办理环节",
            )

        is_overdue_flag = ms["is_overdue"] == 1 or check_overdue(ms["deadline"])

        if not data.get("evidence") or len(data["evidence"].strip()) < 1:
            return (
                False,
                {},
                "MISSING_EVIDENCE",
                "审核办理缺少证据材料：必须填写审核意见或审核凭证",
            )

        now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        new_version = ms["version"] + 1
        pass_decision = data.get("pass_decision", True)
        prev_status = ms["status"]

        if pass_decision:
            if is_overdue_flag and not data.get("exception_reason"):
                return (
                    False,
                    {
                        "is_overdue": True,
                        "required_fields": ["exception_reason"],
                    },
                    "MISSING_EVIDENCE",
                    "逾期稿件审核通过必须填写逾期异常原因说明",
                )
            new_status = "review_passed"
            new_handler = "reviewer"
            action_type = "process"
            action_name = ACTION_NAMES["process"] + ("通过（逾期特批）" if is_overdue_flag else "通过")
        else:
            new_status = "returned_for_correction"
            new_handler = "registrar"
            action_type = "return"
            action_name = ACTION_NAMES["return"]
            if not data.get("exception_reason"):
                return (
                    False,
                    {},
                    "MISSING_EVIDENCE",
                    "退回补正必须填写异常原因说明",
                )

        await db.execute(
            """
            UPDATE manuscripts SET
                status = ?, current_handler_role = ?, version = ?,
                evidence_count = evidence_count + 1, updated_at = ?
            WHERE id = ? AND version = ?
            """,
            (new_status, new_handler, new_version, now, manuscript_id, data["expected_version"]),
        )

        order = await get_next_operation_order(db, manuscript_id)
        await db.execute(
            """
            INSERT INTO operations (
                manuscript_id, operator_id, operator_role, action_type,
                action_name, prev_status, new_status, evidence,
                exception_reason, remark, operation_order, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                manuscript_id,
                user["id"],
                user["role"],
                action_type,
                action_name,
                prev_status,
                new_status,
                data["evidence"],
                data.get("exception_reason"),
                data.get("remark", ""),
                order,
                now,
            ),
        )

        cursor = await db.execute(
            "SELECT * FROM manuscripts WHERE id = ?", (manuscript_id,)
        )
        updated = await cursor.fetchone()

        return True, dict(updated), None, None


async def review_manuscript(
    user: Dict[str, Any],
    manuscript_id: int,
    data: Dict[str, Any],
) -> Tuple[bool, Dict[str, Any], Optional[str], Optional[str]]:
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM manuscripts WHERE id = ?", (manuscript_id,)
        )
        ms = await cursor.fetchone()
        if not ms:
            return False, {}, "NOT_FOUND", "稿件审核单不存在"

        if ms["version"] != data["expected_version"]:
            return (
                False,
                {"current_version": ms["version"], "expected_version": data["expected_version"]},
                "VERSION_CONFLICT",
                f"版本冲突：当前版本为{ms['version']}，提交的是版本{data['expected_version']}，请刷新后重试",
            )

        if user["role"] != "reviewer":
            return (
                False,
                {"required_role": "reviewer", "current_role": user["role"]},
                "PERMISSION_DENIED",
                f"越权操作：复核归档仅新闻采编中心复核负责人可执行，当前角色为{ROLE_NAMES[user['role']]}",
            )

        if ms["current_handler_role"] != "reviewer":
            return (
                False,
                {"expected_handler": ms["current_handler_role"], "current_role": user["role"]},
                "STATUS_CONFLICT",
                f"状态冲突：当前环节应由{ROLE_NAMES[ms['current_handler_role']]}处理，不处于复核归档环节",
            )

        is_overdue_flag = ms["is_overdue"] == 1 or check_overdue(ms["deadline"])

        if not data.get("evidence") or len(data["evidence"].strip()) < 1:
            return (
                False,
                {},
                "MISSING_EVIDENCE",
                "复核归档缺少证据材料：必须填写复核意见或归档凭证",
            )

        now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        new_version = ms["version"] + 1
        pass_decision = data.get("pass_decision", True)
        prev_status = ms["status"]

        if pass_decision:
            if is_overdue_flag and not data.get("exception_reason"):
                return (
                    False,
                    {
                        "is_overdue": True,
                        "required_fields": ["exception_reason"],
                    },
                    "MISSING_EVIDENCE",
                    "逾期稿件复核通过必须填写异常原因说明，请补充逾期处理原因",
                )
            new_status = "synced"
            new_handler = None
            action_type = "archive"
            action_name = ACTION_NAMES["archive"] + ("（逾期特批）" if is_overdue_flag else "完成")
        else:
            new_status = "returned_for_correction"
            new_handler = "registrar"
            action_type = "return"
            action_name = ACTION_NAMES["return"]
            if not data.get("exception_reason"):
                return (
                    False,
                    {},
                    "MISSING_EVIDENCE",
                    "复核退回必须填写异常原因说明",
                )

        await db.execute(
            """
            UPDATE manuscripts SET
                status = ?, current_handler_role = ?, version = ?,
                evidence_count = evidence_count + 1, updated_at = ?
            WHERE id = ? AND version = ?
            """,
            (new_status, new_handler, new_version, now, manuscript_id, data["expected_version"]),
        )

        order = await get_next_operation_order(db, manuscript_id)
        await db.execute(
            """
            INSERT INTO operations (
                manuscript_id, operator_id, operator_role, action_type,
                action_name, prev_status, new_status, evidence,
                exception_reason, remark, operation_order, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                manuscript_id,
                user["id"],
                user["role"],
                action_type,
                action_name,
                prev_status,
                new_status,
                data["evidence"],
                data.get("exception_reason"),
                data.get("remark", ""),
                order,
                now,
            ),
        )

        cursor = await db.execute(
            "SELECT * FROM manuscripts WHERE id = ?", (manuscript_id,)
        )
        updated = await cursor.fetchone()

        return True, dict(updated), None, None


async def batch_operation(
    user: Dict[str, Any], action: str, items: List[Dict[str, Any]]
) -> Dict[str, Any]:
    success_ids: List[int] = []
    failed_items: List[Dict[str, Any]] = []
    results: List[Dict[str, Any]] = []

    async with get_db() as db:
        pass

    for item in items:
        data = {
            "expected_version": item["expected_version"],
            "evidence": item.get("evidence", f"批量{action}处理"),
            "remark": item.get("remark", ""),
            "exception_reason": item.get("exception_reason"),
            "pass_decision": True,
        }

        item_id = item["id"]
        has_overdue = False

        async with get_db() as db:
            cursor = await db.execute(
                "SELECT is_overdue, deadline FROM manuscripts WHERE id = ?",
                (item_id,),
            )
            ms = await cursor.fetchone()
            if ms:
                overdue = ms["is_overdue"] == 1 or check_overdue(ms["deadline"])
                has_overdue = overdue

        if action == "correct" and user["role"] != "registrar":
            failed_items.append(
                {
                    "id": item_id,
                    "error_code": "PERMISSION_DENIED",
                    "error_message": f"越权操作：批量补正仅登记员可执行",
                }
            )
            continue
        if action == "process" and user["role"] != "supervisor":
            failed_items.append(
                {
                    "id": item_id,
                    "error_code": "PERMISSION_DENIED",
                    "error_message": f"越权操作：批量审核仅审核主管可执行",
                }
            )
            continue
        if action == "review" and user["role"] != "reviewer":
            failed_items.append(
                {
                    "id": item_id,
                    "error_code": "PERMISSION_DENIED",
                    "error_message": f"越权操作：批量复核仅复核负责人可执行",
                }
            )
            continue

        if has_overdue and action == "review":
            failed_items.append(
                {
                    "id": item_id,
                    "error_code": "OVERDUE_BLOCKED",
                    "error_message": "逾期单据不可整批放行复核，请单独处理并说明逾期原因",
                }
            )
            continue

        if action == "correct":
            ok, res_data, err_code, err_msg = await correct_manuscript(user, item_id, data)
        elif action == "process":
            ok, res_data, err_code, err_msg = await process_manuscript(user, item_id, data)
        elif action == "review":
            ok, res_data, err_code, err_msg = await review_manuscript(user, item_id, data)
        else:
            ok, res_data, err_code, err_msg = (
                False,
                {},
                "INVALID_ACTION",
                f"未知操作类型：{action}",
            )

        if ok:
            success_ids.append(item_id)
            results.append({"id": item_id, "status": "success", "data": res_data})
        else:
            failed_items.append(
                {
                    "id": item_id,
                    "error_code": err_code,
                    "error_message": err_msg,
                    "details": res_data,
                }
            )

    return {
        "total": len(items),
        "success_count": len(success_ids),
        "failed_count": len(failed_items),
        "success_ids": success_ids,
        "failed_items": failed_items,
        "results": results,
    }


async def list_manuscripts(
    user: Dict[str, Any],
    status: Optional[str] = None,
    keyword: Optional[str] = None,
    only_my: bool = False,
    page: int = 1,
    page_size: int = 20,
) -> Dict[str, Any]:
    async with get_db() as db:
        conditions = []
        params = []

        if status:
            conditions.append("m.status = ?")
            params.append(status)

        if keyword:
            conditions.append(
                "(m.title LIKE ? OR m.author LIKE ? OR m.manuscript_no LIKE ?)"
            )
            like = f"%{keyword}%"
            params.extend([like, like, like])

        if only_my:
            conditions.append("m.current_handler_role = ?")
            params.append(user["role"])

        where_sql = "WHERE " + " AND ".join(conditions) if conditions else ""

        count_cursor = await db.execute(
            f"SELECT COUNT(*) as cnt FROM manuscripts m {where_sql}", params
        )
        total = (await count_cursor.fetchone())["cnt"]

        offset = (page - 1) * page_size
        cursor = await db.execute(
            f"""
            SELECT m.*, u.real_name as creator_name, u.department as creator_dept
            FROM manuscripts m
            LEFT JOIN users u ON m.created_by = u.id
            {where_sql}
            ORDER BY
                CASE m.status
                    WHEN 'pending_review' THEN 1
                    WHEN 'returned_for_correction' THEN 2
                    WHEN 'review_passed' THEN 3
                    WHEN 'synced' THEN 4
                    ELSE 5
                END,
                m.is_overdue DESC,
                m.created_at DESC
            LIMIT ? OFFSET ?
            """,
            params + [page_size, offset],
        )
        rows = await cursor.fetchall()
        items = []
        for row in rows:
            d = dict(row)
            d["status_name"] = STATUS_NAMES.get(d["status"], d["status"])
            d["handler_role_name"] = (
                ROLE_NAMES.get(d["current_handler_role"], "-")
                if d["current_handler_role"]
                else "-"
            )
            items.append(d)

        return {
            "total": total,
            "page": page,
            "page_size": page_size,
            "items": items,
            "current_role": user["role"],
            "current_role_name": ROLE_NAMES.get(user["role"], user["role"]),
        }


async def get_manuscript_detail(
    user: Dict[str, Any], manuscript_id: int
) -> Tuple[bool, Dict[str, Any], Optional[str], Optional[str]]:
    async with get_db() as db:
        cursor = await db.execute(
            """
            SELECT m.*, u.real_name as creator_name, u.department as creator_dept,
                   u2.username as creator_username
            FROM manuscripts m
            LEFT JOIN users u ON m.created_by = u.id
            LEFT JOIN users u2 ON m.created_by = u2.id
            WHERE m.id = ?
            """,
            (manuscript_id,),
        )
        ms = await cursor.fetchone()
        if not ms:
            return False, {}, "NOT_FOUND", "稿件审核单不存在"

        ms_dict = dict(ms)
        ms_dict["status_name"] = STATUS_NAMES.get(ms_dict["status"], ms_dict["status"])
        ms_dict["handler_role_name"] = (
            ROLE_NAMES.get(ms_dict["current_handler_role"], "-")
            if ms_dict["current_handler_role"]
            else "-"
        )
        ms_dict["is_overdue_flag"] = (
            ms_dict["is_overdue"] == 1 or check_overdue(ms_dict["deadline"])
        )

        ops_cursor = await db.execute(
            """
            SELECT o.*, u.real_name as operator_name, u.department as operator_dept
            FROM operations o
            LEFT JOIN users u ON o.operator_id = u.id
            WHERE o.manuscript_id = ?
            ORDER BY o.operation_order ASC, o.created_at ASC
            """,
            (manuscript_id,),
        )
        ops_rows = await ops_cursor.fetchall()
        operations = []
        for op in ops_rows:
            od = dict(op)
            od["operator_role_name"] = ROLE_NAMES.get(od["operator_role"], od["operator_role"])
            od["action_type_name"] = ACTION_NAMES.get(od["action_type"], od["action_type"])
            od["prev_status_name"] = STATUS_NAMES.get(od["prev_status"], od["prev_status"] or "-")
            od["new_status_name"] = STATUS_NAMES.get(od["new_status"], od["new_status"] or "-")
            operations.append(od)

        ms_dict["operations"] = operations
        ms_dict["current_role"] = user["role"]
        ms_dict["current_role_name"] = ROLE_NAMES.get(user["role"], user["role"])

        available_actions = []
        if user["role"] == "registrar" and ms_dict["current_handler_role"] == "registrar":
            available_actions.append({"key": "correct", "label": "补正材料"})
        if user["role"] == "supervisor" and ms_dict["current_handler_role"] == "supervisor":
            available_actions.append({"key": "process_pass", "label": "审核通过"})
            available_actions.append({"key": "process_return", "label": "退回补正"})
        if (
            user["role"] == "reviewer"
            and ms_dict["current_handler_role"] == "reviewer"
            and not ms_dict["is_overdue_flag"]
        ):
            available_actions.append({"key": "review_pass", "label": "复核归档"})
            available_actions.append({"key": "review_return", "label": "退回补正"})
        if (
            user["role"] == "reviewer"
            and ms_dict["current_handler_role"] == "reviewer"
            and ms_dict["is_overdue_flag"]
        ):
            available_actions.append(
                {
                    "key": "review_pass",
                    "label": "复核归档（逾期需说明）",
                    "warning": "该单据已逾期，需单独处理并说明原因",
                }
            )
            available_actions.append({"key": "review_return", "label": "退回补正"})

        ms_dict["available_actions"] = available_actions

        return True, ms_dict, None, None


async def get_dashboard_stats(user: Dict[str, Any]) -> Dict[str, Any]:
    async with get_db() as db:
        stats = {}
        cursor = await db.execute(
            "SELECT status, COUNT(*) as cnt FROM manuscripts GROUP BY status"
        )
        for row in await cursor.fetchall():
            key = STATUS_NAMES.get(row["status"], row["status"])
            stats[key] = row["cnt"]

        mine_cursor = await db.execute(
            "SELECT COUNT(*) as cnt FROM manuscripts WHERE current_handler_role = ? AND status != 'synced'",
            (user["role"],),
        )
        stats["my_pending"] = (await mine_cursor.fetchone())["cnt"]

        overdue_cursor = await db.execute(
            "SELECT COUNT(*) as cnt FROM manuscripts WHERE is_overdue = 1 AND status != 'synced'"
        )
        stats["overdue_count"] = (await overdue_cursor.fetchone())["cnt"]

        return {
            "stats": stats,
            "current_role": user["role"],
            "current_role_name": ROLE_NAMES.get(user["role"], user["role"]),
        }
