from fastapi import APIRouter, Depends, Query
from typing import List, Optional
from aiosqlite import Connection

from database import get_db
from auth import get_current_active_user, RoleChecker, get_role_display_name

router = APIRouter(prefix="/api/audit", tags=["审计轨迹"])

allow_all = RoleChecker(["registrar", "auditor", "reviewer"])


@router.get("/transfer/{transfer_id}", response_model=List[dict])
async def get_transfer_audit_trails(
    transfer_id: int,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    current_user: dict = Depends(allow_all),
    db: Connection = Depends(get_db)
):
    offset = (page - 1) * page_size

    cursor = await db.execute(
        """
        SELECT a.*, u.name as operator_name
        FROM audit_trails a
        LEFT JOIN users u ON a.operator_id = u.id
        WHERE a.transfer_order_id = ?
        ORDER BY a.created_at DESC
        LIMIT ? OFFSET ?
        """,
        (transfer_id, page_size, offset)
    )
    rows = await cursor.fetchall()

    result = []
    for row in rows:
        data = dict(row)
        data["operator_role_display"] = get_role_display_name(data["operator_role"])
        data["operation_type_display"] = get_operation_display(data["operation_type"])
        result.append(data)

    return result


@router.get("", response_model=List[dict])
async def get_all_audit_trails(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    transfer_no: Optional[str] = None,
    operator_role: Optional[str] = None,
    operation_type: Optional[str] = None,
    current_user: dict = Depends(allow_all),
    db: Connection = Depends(get_db)
):
    offset = (page - 1) * page_size
    where_clauses = []
    params = []

    if transfer_no:
        where_clauses.append("""
            a.transfer_order_id IN (
                SELECT id FROM transfer_orders WHERE transfer_no LIKE ?
            )
        """)
        params.append(f"%{transfer_no}%")

    if operator_role:
        where_clauses.append("a.operator_role = ?")
        params.append(operator_role)

    if operation_type:
        where_clauses.append("a.operation_type = ?")
        params.append(operation_type)

    where_sql = ""
    if where_clauses:
        where_sql = "WHERE " + " AND ".join(where_clauses)

    cursor = await db.execute(
        f"""
        SELECT a.*, u.name as operator_name, t.transfer_no
        FROM audit_trails a
        LEFT JOIN users u ON a.operator_id = u.id
        LEFT JOIN transfer_orders t ON a.transfer_order_id = t.id
        {where_sql}
        ORDER BY a.created_at DESC
        LIMIT ? OFFSET ?
        """,
        params + [page_size, offset]
    )
    rows = await cursor.fetchall()

    result = []
    for row in rows:
        data = dict(row)
        data["operator_role_display"] = get_role_display_name(data["operator_role"])
        data["operation_type_display"] = get_operation_display(data["operation_type"])
        result.append(data)

    return result


@router.get("/abnormal-ledger", response_model=List[dict])
async def get_abnormal_ledger(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    abnormal_type: Optional[str] = None,
    current_user: dict = Depends(allow_all),
    db: Connection = Depends(get_db)
):
    offset = (page - 1) * page_size
    where_clauses = []
    params = []

    if status:
        where_clauses.append("al.status = ?")
        params.append(status)

    if abnormal_type:
        where_clauses.append("al.abnormal_type = ?")
        params.append(abnormal_type)

    where_sql = ""
    if where_clauses:
        where_sql = "WHERE " + " AND ".join(where_clauses)

    cursor = await db.execute(
        f"""
        SELECT al.*,
               u1.name as handled_by_name,
               u2.name as created_by_name,
               c.patient_name,
               c.consultation_no,
               p.prescription_no,
               t.transfer_no,
               t.id as transfer_id
        FROM abnormal_ledger al
        LEFT JOIN users u1 ON al.handled_by = u1.id
        LEFT JOIN users u2 ON al.created_by = u2.id
        LEFT JOIN consultation_records c ON al.consultation_id = c.id
        LEFT JOIN prescriptions p ON al.prescription_id = p.id
        LEFT JOIN transfer_orders t ON al.transfer_order_id = t.id
        {where_sql}
        ORDER BY al.created_at DESC
        LIMIT ? OFFSET ?
        """,
        params + [page_size, offset]
    )
    rows = await cursor.fetchall()
    return [dict(row) for row in rows]


def get_operation_display(operation_type: str) -> str:
    op_map = {
        "create": "创建",
        "accept": "接单",
        "supplement": "补正",
        "handle": "办理",
        "return": "退回",
        "archive": "归档",
        "update": "更新"
    }
    return op_map.get(operation_type, operation_type)
