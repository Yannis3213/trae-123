from fastapi import APIRouter, Depends, HTTPException, Query, Request
from typing import List, Optional
from aiosqlite import Connection
from datetime import datetime, timedelta

from database import get_db
from auth import (
    get_current_active_user,
    RoleChecker,
    write_audit_trail,
    get_role_display_name,
    get_operation_by_role
)
from models import (
    TransferOrder,
    TransferOrderCreate,
    TransferOrderUpdate,
    TransferStatus,
    TransferVersion,
    BatchOperationRequest,
    BatchOperationResult
)

router = APIRouter(prefix="/api/transfers", tags=["处方流转单"])

allow_all = RoleChecker(["registrar", "auditor", "reviewer"])
allow_registrar = RoleChecker(["registrar"])
allow_auditor = RoleChecker(["auditor"])
allow_reviewer = RoleChecker(["reviewer"])
allow_auditor_reviewer = RoleChecker(["auditor", "reviewer"])


def generate_transfer_no() -> str:
    now = datetime.now()
    return f"ZF{now.strftime('%Y%m%d%H%M%S')}{now.microsecond // 1000:03d}"


def get_next_handler_role(current_role: str) -> Optional[str]:
    flow = {
        "registrar": "auditor",
        "auditor": "reviewer",
        "reviewer": None
    }
    return flow.get(current_role)


def get_accept_handler_role(accepting_role: str) -> str:
    if accepting_role == "registrar":
        return "auditor"
    return accepting_role


async def check_status_conflict(
    db: Connection,
    transfer_id: int,
    expected_status: str
) -> None:
    cursor = await db.execute(
        "SELECT status FROM transfer_orders WHERE id = ?",
        (transfer_id,)
    )
    row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="处方流转单不存在")
    if row["status"] != expected_status:
        raise HTTPException(
            status_code=409,
            detail=f"状态冲突：当前状态为「{row['status']}」，预期状态为「{expected_status}」"
        )


async def create_version_record(
    db: Connection,
    transfer_order_id: int,
    version: int,
    status: str,
    handler_role: str,
    handler_id: int,
    operation: str,
    remark: Optional[str] = None,
    abnormal_reason: Optional[str] = None,
    evidence: Optional[str] = None,
    supplement_content: Optional[str] = None
):
    await db.execute(
        """
        INSERT INTO transfer_versions (
            transfer_order_id, version, status, handler_role, handler_id,
            operation, remark, abnormal_reason, evidence, supplement_content
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            transfer_order_id, version, status, handler_role, handler_id,
            operation, remark, abnormal_reason, evidence, supplement_content
        )
    )


# ============================================================
# 静态路由（无路径参数）- 必须放在动态路由之前
# ============================================================

@router.get("", response_model=List[dict])
async def get_transfer_orders(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    keyword: Optional[str] = None,
    status: Optional[TransferStatus] = None,
    is_overdue: Optional[bool] = None,
    is_returned: Optional[bool] = None,
    abnormal_type: Optional[str] = None,
    current_user: dict = Depends(get_current_active_user),
    db: Connection = Depends(get_db)
):
    offset = (page - 1) * page_size
    where_clauses = []
    params = []

    user_role = current_user["role"]

    where_clauses.append("current_handler_role = ?")
    params.append(user_role)

    if keyword:
        where_clauses.append("transfer_no LIKE ?")
        params.append(f"%{keyword}%")

    if status:
        where_clauses.append("status = ?")
        params.append(status.value)

    if is_overdue is not None:
        where_clauses.append("is_overdue = ?")
        params.append(1 if is_overdue else 0)

    if is_returned is not None:
        where_clauses.append("is_returned = ?")
        params.append(1 if is_returned else 0)

    if abnormal_type:
        where_clauses.append("abnormal_type = ?")
        params.append(abnormal_type)

    where_sql = "WHERE " + " AND ".join(where_clauses)

    cursor = await db.execute(
        f"""
        SELECT t.*,
               c.patient_name,
               c.diagnosis,
               p.prescription_no,
               u1.name as created_by_name,
               u2.name as current_handler_name
        FROM transfer_orders t
        LEFT JOIN consultation_records c ON t.consultation_id = c.id
        LEFT JOIN prescriptions p ON t.prescription_id = p.id
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON t.current_handler_id = u2.id
        {where_sql}
        ORDER BY t.created_at DESC
        LIMIT ? OFFSET ?
        """,
        params + [page_size, offset]
    )
    rows = await cursor.fetchall()
    return [dict(row) for row in rows]


@router.get("/all", response_model=List[dict])
async def get_all_transfer_orders(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    keyword: Optional[str] = None,
    status: Optional[TransferStatus] = None,
    is_overdue: Optional[bool] = None,
    is_returned: Optional[bool] = None,
    abnormal_type: Optional[str] = None,
    current_user: dict = Depends(get_current_active_user),
    db: Connection = Depends(get_db)
):
    offset = (page - 1) * page_size
    where_clauses = []
    params = []

    if keyword:
        where_clauses.append("transfer_no LIKE ?")
        params.append(f"%{keyword}%")

    if status:
        where_clauses.append("status = ?")
        params.append(status.value)

    if is_overdue is not None:
        where_clauses.append("is_overdue = ?")
        params.append(1 if is_overdue else 0)

    if is_returned is not None:
        where_clauses.append("is_returned = ?")
        params.append(1 if is_returned else 0)

    if abnormal_type:
        where_clauses.append("abnormal_type = ?")
        params.append(abnormal_type)

    where_sql = ""
    if where_clauses:
        where_sql = "WHERE " + " AND ".join(where_clauses)

    cursor = await db.execute(
        f"""
        SELECT t.*,
               c.patient_name,
               c.diagnosis,
               p.prescription_no,
               u1.name as created_by_name,
               u2.name as current_handler_name
        FROM transfer_orders t
        LEFT JOIN consultation_records c ON t.consultation_id = c.id
        LEFT JOIN prescriptions p ON t.prescription_id = p.id
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON t.current_handler_id = u2.id
        {where_sql}
        ORDER BY t.created_at DESC
        LIMIT ? OFFSET ?
        """,
        params + [page_size, offset]
    )
    rows = await cursor.fetchall()
    return [dict(row) for row in rows]


@router.get("/statistics")
async def get_transfer_statistics(
    current_user: dict = Depends(get_current_active_user),
    db: Connection = Depends(get_db)
):
    user_role = current_user["role"]

    cursor = await db.execute(
        """
        SELECT
            COUNT(*) as total,
            SUM(CASE WHEN status = '待接单' THEN 1 ELSE 0 END) as pending,
            SUM(CASE WHEN status = '已接单' THEN 1 ELSE 0 END) as accepted,
            SUM(CASE WHEN status = '验收通过' THEN 1 ELSE 0 END) as passed,
            SUM(CASE WHEN is_overdue = 1 THEN 1 ELSE 0 END) as overdue,
            SUM(CASE WHEN is_returned = 1 THEN 1 ELSE 0 END) as returned
        FROM transfer_orders
        WHERE current_handler_role = ?
        """,
        (user_role,)
    )
    row = await cursor.fetchone()
    return dict(row)


@router.post("", response_model=TransferOrder)
async def create_transfer_order(
    transfer: TransferOrderCreate,
    request: Request,
    current_user: dict = Depends(allow_registrar),
    db: Connection = Depends(get_db)
):
    transfer_no = generate_transfer_no()

    cursor = await db.execute(
        """
        INSERT INTO transfer_orders (
            transfer_no, prescription_id, consultation_id, status,
            current_handler_role, current_handler_id, version,
            abnormal_type, abnormal_reason, evidence, supplement_content,
            original_value, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            transfer_no,
            transfer.prescription_id,
            transfer.consultation_id,
            TransferStatus.PENDING.value,
            "registrar",
            current_user["id"],
            1,
            transfer.abnormal_type,
            transfer.abnormal_reason,
            transfer.evidence,
            transfer.supplement_content,
            transfer.original_value,
            current_user["id"]
        )
    )
    new_id = cursor.lastrowid

    await create_version_record(
        db, new_id, 1, TransferStatus.PENDING.value,
        "registrar", current_user["id"], "create",
        remark="创建处方流转单",
        abnormal_reason=transfer.abnormal_reason,
        evidence=transfer.evidence,
        supplement_content=transfer.supplement_content
    )

    await write_audit_trail(
        db, new_id, "create", current_user["id"], current_user["role"],
        new_status=TransferStatus.PENDING.value,
        remark="创建处方流转单",
        request=request
    )

    if transfer.abnormal_reason:
        await db.execute(
            """
            INSERT INTO abnormal_ledger (
                consultation_id, prescription_id, transfer_order_id,
                abnormal_type, abnormal_reason, created_by
            ) VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                transfer.consultation_id,
                transfer.prescription_id,
                new_id,
                transfer.abnormal_type or "流转异常",
                transfer.abnormal_reason,
                current_user["id"]
            )
        )

    await db.commit()

    cursor = await db.execute(
        """
        SELECT t.*, u1.name as created_by_name, u2.name as current_handler_name
        FROM transfer_orders t
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON t.current_handler_id = u2.id
        WHERE t.id = ?
        """,
        (new_id,)
    )
    row = await cursor.fetchone()
    return TransferOrder(**dict(row))


@router.post("/batch")
async def batch_operation(
    batch_request: BatchOperationRequest,
    request: Request,
    current_user: dict = Depends(get_current_active_user),
    db: Connection = Depends(get_db)
) -> BatchOperationResult:
    results = []
    success_count = 0
    failed_count = 0
    user_role = current_user["role"]

    operation_map = {
        "accept": {"roles": ["registrar", "auditor", "reviewer"], "status": TransferStatus.PENDING.value},
        "supplement": {"roles": ["registrar"], "status": TransferStatus.ACCEPTED.value},
        "handle": {"roles": ["auditor"], "status": TransferStatus.ACCEPTED.value},
        "archive": {"roles": ["reviewer"], "status": TransferStatus.ACCEPTED.value},
        "return": {"roles": ["auditor", "reviewer"], "status": TransferStatus.ACCEPTED.value}
    }

    op_config = operation_map.get(batch_request.operation)
    if not op_config:
        raise HTTPException(status_code=400, detail="不支持的批量操作")

    if user_role not in op_config["roles"]:
        raise HTTPException(status_code=403, detail="您没有权限执行此批量操作")

    for transfer_id in batch_request.ids:
        try:
            cursor = await db.execute(
                "SELECT * FROM transfer_orders WHERE id = ?",
                (transfer_id,)
            )
            row = await cursor.fetchone()

            if not row:
                results.append({"id": transfer_id, "success": False, "error": "处方流转单不存在"})
                failed_count += 1
                continue

            if row["status"] != op_config["status"]:
                results.append({"id": transfer_id, "success": False, "error": f"状态冲突：当前状态{row['status']}"})
                failed_count += 1
                continue

            if row["current_handler_role"] != user_role and batch_request.operation != "return":
                results.append({"id": transfer_id, "success": False, "error": "当前处理角色不匹配"})
                failed_count += 1
                continue

            if batch_request.operation == "accept":
                new_version = row["version"] + 1
                next_role = get_accept_handler_role(user_role)
                await db.execute(
                    """
                    UPDATE transfer_orders
                    SET status = ?, current_handler_id = ?, current_handler_role = ?,
                        version = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                    """,
                    (TransferStatus.ACCEPTED.value, current_user["id"], next_role, new_version, transfer_id)
                )
                await create_version_record(
                    db, transfer_id, new_version, TransferStatus.ACCEPTED.value,
                    user_role, current_user["id"], "accept",
                    remark="批量接单"
                )
                await write_audit_trail(
                    db, transfer_id, "accept", current_user["id"], user_role,
                    old_status=TransferStatus.PENDING.value,
                    new_status=TransferStatus.ACCEPTED.value,
                    remark="批量接单",
                    request=request
                )
                await db.execute(
                    """
                    UPDATE abnormal_ledger
                    SET status = ?, audit_remark = COALESCE(audit_remark, ?)
                    WHERE transfer_order_id = ? AND status != ?
                    """,
                    (TransferStatus.ACCEPTED.value, "批量接单", transfer_id, TransferStatus.PASSED.value)
                )

            elif batch_request.operation == "archive":
                new_version = row["version"] + 1
                await db.execute(
                    """
                    UPDATE transfer_orders
                    SET status = ?, current_handler_id = ?, version = ?,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                    """,
                    (TransferStatus.PASSED.value, current_user["id"], new_version, transfer_id)
                )
                await create_version_record(
                    db, transfer_id, new_version, TransferStatus.PASSED.value,
                    "reviewer", current_user["id"], "archive",
                    remark=batch_request.remark or "批量归档"
                )
                await write_audit_trail(
                    db, transfer_id, "archive", current_user["id"], "reviewer",
                    old_status=TransferStatus.ACCEPTED.value,
                    new_status=TransferStatus.PASSED.value,
                    remark=batch_request.remark or "批量归档",
                    request=request
                )
                await db.execute(
                    """
                    UPDATE abnormal_ledger
                    SET status = ?, handled_by = ?, handled_at = CURRENT_TIMESTAMP, audit_remark = ?
                    WHERE transfer_order_id = ?
                    """,
                    (TransferStatus.PASSED.value, current_user["id"], batch_request.remark or "批量归档", transfer_id)
                )

            await db.commit()
            results.append({"id": transfer_id, "success": True})
            success_count += 1

        except Exception as e:
            results.append({"id": transfer_id, "success": False, "error": str(e)})
            failed_count += 1

    return BatchOperationResult(
        success_count=success_count,
        failed_count=failed_count,
        results=results
    )


# ============================================================
# 动态路由（带路径参数）- 必须放在静态路由之后
# ============================================================

@router.get("/{transfer_id}", response_model=dict)
async def get_transfer_order(
    transfer_id: int,
    current_user: dict = Depends(get_current_active_user),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        """
        SELECT t.*,
               c.patient_name,
               c.patient_phone,
               c.visit_date,
               c.department,
               c.doctor_name as consultation_doctor,
               c.diagnosis,
               c.symptoms,
               c.tongue,
               c.pulse,
               p.prescription_no,
               p.prescription_date,
               p.doctor_name as prescription_doctor,
               p.herbs,
               p.dosage,
               p.frequency,
               p.notes,
               p.has_abnormal,
               p.abnormal_reason as prescription_abnormal_reason,
               u1.name as created_by_name,
               u2.name as current_handler_name
        FROM transfer_orders t
        LEFT JOIN consultation_records c ON t.consultation_id = c.id
        LEFT JOIN prescriptions p ON t.prescription_id = p.id
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON t.current_handler_id = u2.id
        WHERE t.id = ?
        """,
        (transfer_id,)
    )
    row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="处方流转单不存在")
    return dict(row)


@router.put("/{transfer_id}/accept")
async def accept_transfer_order(
    transfer_id: int,
    request: Request,
    current_user: dict = Depends(allow_all),
    db: Connection = Depends(get_db)
):
    user_role = current_user["role"]
    await check_status_conflict(db, transfer_id, TransferStatus.PENDING.value)

    cursor = await db.execute(
        "SELECT * FROM transfer_orders WHERE id = ?",
        (transfer_id,)
    )
    row = await cursor.fetchone()

    if row["current_handler_role"] != user_role:
        raise HTTPException(
            status_code=403,
            detail=f"当前处理角色应为{get_role_display_name(row['current_handler_role'])}，您的角色是{get_role_display_name(user_role)}，无权接单"
        )

    new_version = row["version"] + 1
    next_role = get_accept_handler_role(user_role)

    await db.execute(
        """
        UPDATE transfer_orders
        SET status = ?, current_handler_id = ?, current_handler_role = ?,
            version = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """,
        (TransferStatus.ACCEPTED.value, current_user["id"], next_role, new_version, transfer_id)
    )

    await create_version_record(
        db, transfer_id, new_version, TransferStatus.ACCEPTED.value,
        user_role, current_user["id"], "accept",
        remark=f"{get_role_display_name(user_role)}接单，流转至{get_role_display_name(next_role)}"
    )

    await write_audit_trail(
        db, transfer_id, "accept", current_user["id"], user_role,
        old_status=TransferStatus.PENDING.value,
        new_status=TransferStatus.ACCEPTED.value,
        remark=f"{get_role_display_name(user_role)}接单，流转至{get_role_display_name(next_role)}",
        request=request
    )

    await db.execute(
        """
        UPDATE abnormal_ledger
        SET status = ?, audit_remark = COALESCE(audit_remark, ?)
        WHERE transfer_order_id = ? AND status != ?
        """,
        (TransferStatus.ACCEPTED.value, f"{get_role_display_name(user_role)}接单", transfer_id, TransferStatus.PASSED.value)
    )

    await db.commit()

    return {
        "message": f"接单成功，流转至{get_role_display_name(next_role)}",
        "status": TransferStatus.ACCEPTED.value,
        "current_handler_role": next_role
    }


@router.put("/{transfer_id}/supplement")
async def supplement_transfer_order(
    transfer_id: int,
    update: TransferOrderUpdate,
    request: Request,
    current_user: dict = Depends(allow_registrar),
    db: Connection = Depends(get_db)
):
    await check_status_conflict(db, transfer_id, TransferStatus.ACCEPTED.value)

    cursor = await db.execute(
        "SELECT * FROM transfer_orders WHERE id = ?",
        (transfer_id,)
    )
    row = await cursor.fetchone()

    if row["current_handler_role"] != "registrar":
        raise HTTPException(
            status_code=403,
            detail="只有处方流转登记员可以进行补正操作"
        )

    new_version = row["version"] + 1
    next_role = get_next_handler_role("registrar")

    update_fields = []
    update_params = []

    if update.abnormal_reason is not None:
        update_fields.append("abnormal_reason = ?")
        update_params.append(update.abnormal_reason)
    if update.evidence is not None:
        update_fields.append("evidence = ?")
        update_params.append(update.evidence)
    if update.supplement_content is not None:
        update_fields.append("supplement_content = ?")
        update_params.append(update.supplement_content)

    update_fields.append("current_handler_role = ?")
    update_params.append(next_role)
    update_fields.append("current_handler_id = NULL")
    update_fields.append("is_returned = 0")
    update_fields.append("returned_reason = NULL")
    update_fields.append("version = ?")
    update_params.append(new_version)
    update_fields.append("updated_at = CURRENT_TIMESTAMP")
    update_params.append(transfer_id)

    await db.execute(
        f"""
        UPDATE transfer_orders
        SET {', '.join(update_fields)}
        WHERE id = ?
        """,
        update_params
    )

    await create_version_record(
        db, transfer_id, new_version, row["status"],
        "registrar", current_user["id"], "supplement",
        remark=update.remark or "登记员补正完成，提交审核主管",
        abnormal_reason=update.abnormal_reason,
        evidence=update.evidence,
        supplement_content=update.supplement_content
    )

    await write_audit_trail(
        db, transfer_id, "supplement", current_user["id"], "registrar",
        old_status=row["status"],
        new_status=row["status"],
        remark=update.remark or "登记员补正完成，提交审核主管",
        request=request
    )

    await db.execute(
        """
        UPDATE abnormal_ledger
        SET status = ?, audit_remark = COALESCE(audit_remark, ?)
        WHERE transfer_order_id = ? AND status != ?
        """,
        (TransferStatus.ACCEPTED.value, "登记员补正完成，提交审核主管", transfer_id, TransferStatus.PASSED.value)
    )

    await db.commit()

    return {"message": "补正成功，已提交审核主管"}


@router.put("/{transfer_id}/handle")
async def handle_transfer_order(
    transfer_id: int,
    update: TransferOrderUpdate,
    request: Request,
    current_user: dict = Depends(allow_auditor),
    db: Connection = Depends(get_db)
):
    await check_status_conflict(db, transfer_id, TransferStatus.ACCEPTED.value)

    cursor = await db.execute(
        "SELECT * FROM transfer_orders WHERE id = ?",
        (transfer_id,)
    )
    row = await cursor.fetchone()

    if row["current_handler_role"] != "auditor":
        raise HTTPException(
            status_code=403,
            detail="只有处方流转审核主管可以进行办理操作"
        )

    new_version = row["version"] + 1
    next_role = get_next_handler_role("auditor")

    await db.execute(
        """
        UPDATE transfer_orders
        SET current_handler_role = ?, current_handler_id = NULL,
            version = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """,
        (next_role, new_version, transfer_id)
    )

    await create_version_record(
        db, transfer_id, new_version, row["status"],
        "auditor", current_user["id"], "handle",
        remark=update.remark or f"审核主管办理完成，提交{get_role_display_name(next_role)}复核"
    )

    await write_audit_trail(
        db, transfer_id, "handle", current_user["id"], "auditor",
        old_status=row["status"],
        new_status=row["status"],
        remark=update.remark or f"审核主管办理完成，提交{get_role_display_name(next_role)}复核",
        request=request
    )

    await db.execute(
        """
        UPDATE abnormal_ledger
        SET status = ?, audit_remark = COALESCE(audit_remark, ?)
        WHERE transfer_order_id = ? AND status != ?
        """,
        (TransferStatus.ACCEPTED.value, f"审核主管办理完成，提交复核", transfer_id, TransferStatus.PASSED.value)
    )

    await db.commit()

    return {"message": f"办理成功，已提交{get_role_display_name(next_role)}复核"}


@router.put("/{transfer_id}/return")
async def return_transfer_order(
    transfer_id: int,
    update: TransferOrderUpdate,
    request: Request,
    current_user: dict = Depends(allow_auditor_reviewer),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        "SELECT * FROM transfer_orders WHERE id = ?",
        (transfer_id,)
    )
    row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="处方流转单不存在")

    if row["status"] != TransferStatus.ACCEPTED.value:
        raise HTTPException(
            status_code=400,
            detail="只有「已接单」状态的处方流转单可以退回"
        )

    user_role = current_user["role"]
    new_version = row["version"] + 1
    return_to_role = "registrar" if user_role == "auditor" else "auditor"

    await db.execute(
        """
        UPDATE transfer_orders
        SET is_returned = 1, returned_reason = ?,
            current_handler_role = ?, current_handler_id = NULL,
            version = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """,
        (update.returned_reason or "材料不足，退回补正", return_to_role, new_version, transfer_id)
    )

    await create_version_record(
        db, transfer_id, new_version, row["status"],
        user_role, current_user["id"], "return",
        remark=update.returned_reason or f"退回{get_role_display_name(return_to_role)}补正"
    )

    await write_audit_trail(
        db, transfer_id, "return", current_user["id"], user_role,
        old_status=row["status"],
        new_status=row["status"],
        remark=update.returned_reason or f"退回{get_role_display_name(return_to_role)}补正",
        request=request
    )

    await db.execute(
        """
        UPDATE abnormal_ledger
        SET status = ?, audit_remark = COALESCE(audit_remark, ?)
        WHERE transfer_order_id = ? AND status != ?
        """,
        (TransferStatus.ACCEPTED.value, f"{get_role_display_name(user_role)}退回补正", transfer_id, TransferStatus.PASSED.value)
    )

    await db.commit()

    return {"message": f"已退回{get_role_display_name(return_to_role)}补正"}


@router.put("/{transfer_id}/archive")
async def archive_transfer_order(
    transfer_id: int,
    update: TransferOrderUpdate,
    request: Request,
    current_user: dict = Depends(allow_reviewer),
    db: Connection = Depends(get_db)
):
    await check_status_conflict(db, transfer_id, TransferStatus.ACCEPTED.value)

    cursor = await db.execute(
        "SELECT * FROM transfer_orders WHERE id = ?",
        (transfer_id,)
    )
    row = await cursor.fetchone()

    if row["current_handler_role"] != "reviewer":
        raise HTTPException(
            status_code=403,
            detail="只有中医馆复核负责人可以进行归档操作"
        )

    new_version = row["version"] + 1

    await db.execute(
        """
        UPDATE transfer_orders
        SET status = ?, current_handler_id = ?, version = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """,
        (TransferStatus.PASSED.value, current_user["id"], new_version, transfer_id)
    )

    await create_version_record(
        db, transfer_id, new_version, TransferStatus.PASSED.value,
        "reviewer", current_user["id"], "archive",
        remark=update.remark or "复核通过，归档完成"
    )

    await write_audit_trail(
        db, transfer_id, "archive", current_user["id"], "reviewer",
        old_status=TransferStatus.ACCEPTED.value,
        new_status=TransferStatus.PASSED.value,
        remark=update.remark or "复核通过，归档完成",
        request=request
    )

    await db.execute(
        """
        UPDATE abnormal_ledger
        SET status = ?, handled_by = ?, handled_at = CURRENT_TIMESTAMP, audit_remark = ?
        WHERE transfer_order_id = ?
        """,
        (TransferStatus.PASSED.value, current_user["id"], update.remark or "复核通过，归档完成", transfer_id)
    )
    await db.commit()

    return {"message": "归档成功，处方流转单已验收通过", "status": TransferStatus.PASSED.value}


@router.get("/{transfer_id}/versions", response_model=List[dict])
async def get_transfer_versions(
    transfer_id: int,
    current_user: dict = Depends(allow_all),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        """
        SELECT v.*, u.name as handler_name
        FROM transfer_versions v
        LEFT JOIN users u ON v.handler_id = u.id
        WHERE v.transfer_order_id = ?
        ORDER BY v.version DESC
        """,
        (transfer_id,)
    )
    rows = await cursor.fetchall()
    return [dict(row) for row in rows]


@router.put("/{transfer_id}/mark-overdue")
async def mark_transfer_overdue(
    transfer_id: int,
    current_user: dict = Depends(allow_all),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        "SELECT * FROM transfer_orders WHERE id = ?",
        (transfer_id,)
    )
    row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="处方流转单不存在")

    await db.execute(
        """
        UPDATE transfer_orders
        SET is_overdue = 1, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """,
        (transfer_id,)
    )
    await db.commit()

    return {"message": "已标记为逾期"}
