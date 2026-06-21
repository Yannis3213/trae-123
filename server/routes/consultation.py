from fastapi import APIRouter, Depends, HTTPException, Query
from typing import List, Optional
from aiosqlite import Connection

from database import get_db
from auth import get_current_active_user, RoleChecker

router = APIRouter(prefix="/api/consultations", tags=["问诊档案"])

allow_all = RoleChecker(["registrar", "auditor", "reviewer"])


@router.get("", response_model=List[dict])
async def get_consultations(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    keyword: Optional[str] = None,
    has_abnormal: Optional[bool] = None,
    current_user: dict = Depends(get_current_active_user),
    db: Connection = Depends(get_db)
):
    offset = (page - 1) * page_size
    where_clauses = []
    params = []

    if keyword:
        where_clauses.append(
            "(c.patient_name LIKE ? OR c.consultation_no LIKE ? OR c.diagnosis LIKE ?)"
        )
        params.extend([f"%{keyword}%", f"%{keyword}%", f"%{keyword}%"])

    if has_abnormal is not None:
        where_clauses.append("c.has_abnormal = ?")
        params.append(1 if has_abnormal else 0)

    where_sql = ""
    if where_clauses:
        where_sql = "WHERE " + " AND ".join(where_clauses)

    cursor = await db.execute(
        f"""
        SELECT c.*,
               (SELECT COUNT(*) FROM prescriptions p WHERE p.consultation_id = c.id) as prescription_count,
               (SELECT COUNT(*) FROM transfer_orders t WHERE t.consultation_id = c.id) as transfer_count
        FROM consultation_records c
        {where_sql}
        ORDER BY c.visit_date DESC, c.created_at DESC
        LIMIT ? OFFSET ?
        """,
        params + [page_size, offset]
    )
    rows = await cursor.fetchall()
    return [dict(row) for row in rows]


@router.get("/{consultation_id}", response_model=dict)
async def get_consultation(
    consultation_id: int,
    current_user: dict = Depends(get_current_active_user),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        "SELECT * FROM consultation_records WHERE id = ?",
        (consultation_id,)
    )
    row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="问诊档案不存在")
    return dict(row)


@router.get("/{consultation_id}/transfers", response_model=List[dict])
async def get_consultation_transfers(
    consultation_id: int,
    current_user: dict = Depends(get_current_active_user),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        """
        SELECT t.*, u1.name as created_by_name, u2.name as current_handler_name
        FROM transfer_orders t
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON t.current_handler_id = u2.id
        WHERE t.consultation_id = ?
        ORDER BY t.created_at DESC
        """,
        (consultation_id,)
    )
    rows = await cursor.fetchall()
    return [dict(row) for row in rows]


@router.get("/{consultation_id}/abnormal", response_model=List[dict])
async def get_consultation_abnormal(
    consultation_id: int,
    current_user: dict = Depends(get_current_active_user),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        """
        SELECT al.*, u.name as created_by_name
        FROM abnormal_ledger al
        LEFT JOIN users u ON al.created_by = u.id
        WHERE al.consultation_id = ?
        ORDER BY al.created_at DESC
        """,
        (consultation_id,)
    )
    rows = await cursor.fetchall()
    return [dict(row) for row in rows]
