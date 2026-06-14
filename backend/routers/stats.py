from fastapi import APIRouter, Query
from database import get_db
from schemas import DashboardStats, ExpiryStats
from constants import STATUS_DISPLAY
from datetime import datetime, timedelta

router = APIRouter(prefix="/api/stats", tags=["stats"])


@router.get("/dashboard", response_model=DashboardStats)
def get_dashboard(user_id: int = Query(...)):
    conn = get_db()
    try:
        total = conn.execute(
            "SELECT COUNT(*) as cnt FROM visa_applications"
        ).fetchone()["cnt"]

        status_rows = conn.execute(
            "SELECT status, COUNT(*) as cnt FROM visa_applications GROUP BY status"
        ).fetchall()
        by_status = {}
        for r in status_rows:
            by_status[STATUS_DISPLAY.get(r["status"], r["status"])] = r["cnt"]

        priority_rows = conn.execute(
            "SELECT priority, COUNT(*) as cnt FROM visa_applications GROUP BY priority"
        ).fetchall()
        by_priority = {r["priority"]: r["cnt"] for r in priority_rows}

        now_str = datetime.now().strftime("%Y-%m-%d")
        approaching_str = (datetime.now() + timedelta(days=3)).strftime("%Y-%m-%d")

        normal_cnt = conn.execute(
            "SELECT COUNT(*) as cnt FROM visa_applications WHERE deadline > ? AND status != 'archived'",
            (approaching_str,),
        ).fetchone()["cnt"]

        approaching_cnt = conn.execute(
            "SELECT COUNT(*) as cnt FROM visa_applications WHERE deadline > ? AND deadline <= ? AND status != 'archived'",
            (now_str, approaching_str),
        ).fetchone()["cnt"]

        overdue_cnt = conn.execute(
            "SELECT COUNT(*) as cnt FROM visa_applications WHERE deadline <= ? AND status != 'archived'",
            (now_str,),
        ).fetchone()["cnt"]

        return DashboardStats(
            total=total,
            by_status=by_status,
            by_priority=by_priority,
            expiry=ExpiryStats(normal=normal_cnt, approaching=approaching_cnt, overdue=overdue_cnt),
        )
    finally:
        conn.close()


@router.get("/processing-records")
def get_processing_records(
    user_id: int = Query(...),
    application_id: int | None = None,
    operator_role: str | None = None,
    limit: int = Query(50, le=200),
    offset: int = Query(0, ge=0),
):
    conn = get_db()
    try:
        clauses = []
        params = []
        if application_id:
            clauses.append("application_id = ?")
            params.append(application_id)
        if operator_role:
            clauses.append("operator_role = ?")
            params.append(operator_role)
        where = " WHERE " + " AND ".join(clauses) if clauses else ""
        rows = conn.execute(
            f"SELECT * FROM processing_records{where} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            params + [limit, offset],
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()
