from fastapi import APIRouter, Depends, HTTPException, Query
from typing import List, Optional
from aiosqlite import Connection

from database import get_db
from auth import get_current_active_user, RoleChecker, write_audit_trail
from models import Prescription, PrescriptionCreate

router = APIRouter(prefix="/api/prescriptions", tags=["处方"])

allow_all = RoleChecker(["registrar", "auditor", "reviewer"])


@router.get("", response_model=List[dict])
async def get_prescriptions(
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
        where_clauses.append("(prescription_no LIKE ? OR doctor_name LIKE ?)")
        params.extend([f"%{keyword}%", f"%{keyword}%"])

    if has_abnormal is not None:
        where_clauses.append("has_abnormal = ?")
        params.append(1 if has_abnormal else 0)

    where_sql = ""
    if where_clauses:
        where_sql = "WHERE " + " AND ".join(where_clauses)

    cursor = await db.execute(
        f"""
        SELECT p.*, c.patient_name
        FROM prescriptions p
        LEFT JOIN consultation_records c ON p.consultation_id = c.id
        {where_sql}
        ORDER BY p.prescription_date DESC, p.created_at DESC
        LIMIT ? OFFSET ?
        """,
        params + [page_size, offset]
    )
    rows = await cursor.fetchall()
    return [dict(row) for row in rows]


@router.get("/{prescription_id}", response_model=dict)
async def get_prescription(
    prescription_id: int,
    current_user: dict = Depends(get_current_active_user),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        """
        SELECT p.*, c.patient_name, c.diagnosis, c.visit_date
        FROM prescriptions p
        LEFT JOIN consultation_records c ON p.consultation_id = c.id
        WHERE p.id = ?
        """,
        (prescription_id,)
    )
    row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="处方不存在")
    return dict(row)


@router.post("", response_model=Prescription)
async def create_prescription(
    prescription: PrescriptionCreate,
    current_user: dict = Depends(allow_all),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        """
        INSERT INTO prescriptions (
            consultation_id, prescription_no, patient_name, patient_gender,
            patient_age, doctor_name, prescription_date, diagnosis,
            herbs, dosage, frequency, notes, has_abnormal, abnormal_reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            prescription.consultation_id,
            prescription.prescription_no,
            prescription.patient_name,
            prescription.patient_gender,
            prescription.patient_age,
            prescription.doctor_name,
            prescription.prescription_date,
            prescription.diagnosis,
            prescription.herbs,
            prescription.dosage,
            prescription.frequency,
            prescription.notes,
            1 if prescription.has_abnormal else 0,
            prescription.abnormal_reason
        )
    )
    await db.commit()

    new_id = cursor.lastrowid

    if prescription.has_abnormal and prescription.abnormal_reason:
        await db.execute(
            """
            INSERT INTO abnormal_ledger (
                consultation_id, prescription_id, abnormal_type, abnormal_reason
            ) VALUES (?, ?, ?, ?)
            """,
            (
                prescription.consultation_id,
                new_id,
                "处方异常",
                prescription.abnormal_reason
            )
        )
        await db.commit()

    cursor = await db.execute(
        "SELECT * FROM prescriptions WHERE id = ?", (new_id,)
    )
    row = await cursor.fetchone()
    return Prescription(**dict(row))


@router.get("/{prescription_id}/transfers")
async def get_prescription_transfers(
    prescription_id: int,
    current_user: dict = Depends(allow_all),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        """
        SELECT t.*, u1.name as created_by_name, u2.name as current_handler_name
        FROM transfer_orders t
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON t.current_handler_id = u2.id
        WHERE t.prescription_id = ?
        ORDER BY t.created_at DESC
        """,
        (prescription_id,)
    )
    rows = await cursor.fetchall()
    return [dict(row) for row in rows]


@router.get("/{prescription_id}/abnormal")
async def get_prescription_abnormal(
    prescription_id: int,
    current_user: dict = Depends(allow_all),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        """
        SELECT al.*, u.name as handled_by_name
        FROM abnormal_ledger al
        LEFT JOIN users u ON al.handled_by = u.id
        WHERE al.prescription_id = ?
        ORDER BY al.created_at DESC
        """,
        (prescription_id,)
    )
    rows = await cursor.fetchall()
    return [dict(row) for row in rows]


@router.put("/{prescription_id}/mark-abnormal")
async def mark_prescription_abnormal(
    prescription_id: int,
    abnormal_reason: str,
    current_user: dict = Depends(allow_all),
    db: Connection = Depends(get_db)
):
    cursor = await db.execute(
        "SELECT * FROM prescriptions WHERE id = ?", (prescription_id,)
    )
    row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="处方不存在")

    await db.execute(
        """
        UPDATE prescriptions
        SET has_abnormal = 1, abnormal_reason = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """,
        (abnormal_reason, prescription_id)
    )

    await db.execute(
        """
        INSERT INTO abnormal_ledger (
            consultation_id, prescription_id, abnormal_type, abnormal_reason
        ) VALUES (?, ?, ?, ?)
        """,
        (row["consultation_id"], prescription_id, "处方异常", abnormal_reason)
    )
    await db.commit()

    return {"message": "已标记为异常处方"}
