from __future__ import annotations

from datetime import datetime
from typing import Optional

from litestar.exceptions import ClientException

from .db import transaction, get_connection
from .schemas import (
    Role, Status, STATUS_FLOW, RecordSource,
    TreatmentPlanCreate, TreatmentPlanUpdate,
    TreatmentPlanOut, TreatmentPlanDetail,
    StatusTransitionIn, CorrectionIn, ReviewIn, UserOut,
)


def _row_to_plan_out(row) -> TreatmentPlanOut:
    return TreatmentPlanOut(
        id=row["id"],
        plan_no=row["plan_no"],
        patient_name=row["patient_name"],
        patient_gender=row["patient_gender"],
        patient_age=row["patient_age"],
        patient_phone=row["patient_phone"],
        diagnosis=row["diagnosis"],
        treatment_content=row["treatment_content"],
        estimated_fee=row["estimated_fee"],
        next_visit_date=row["next_visit_date"],
        remarks=row["remarks"],
        status=row["status"],
        current_handler_role=row["current_handler_role"],
        created_by=row["created_by"],
        created_by_name=row["created_by_name"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _generate_plan_no(conn) -> str:
    today = datetime.now().strftime("%Y-%m-%d")
    rows = conn.execute("SELECT plan_no FROM treatment_plans WHERE plan_no LIKE ?", (f"TP-{datetime.now().year}-%",)).fetchall()
    seq = len(rows) + 1
    return f"TP-{datetime.now().year}-{seq:04d}"


def list_plans(user: UserOut, status: Optional[str] = None) -> list[TreatmentPlanOut]:
    conn = get_connection()
    try:
        query = "SELECT * FROM treatment_plans WHERE 1=1"
        params: list = []
        if status:
            query += " AND status = ?"
            params.append(status)
        query += " ORDER BY created_at DESC"
        rows = conn.execute(query, params).fetchall()
        return [_row_to_plan_out(r) for r in rows]
    finally:
        conn.close()


def get_plan_detail(plan_id: int) -> TreatmentPlanDetail:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM treatment_plans WHERE id = ?", (plan_id,)).fetchone()
        if not row:
            raise ClientException("治疗计划单不存在", status_code=404)
        base = _row_to_plan_out(row)

        orig = conn.execute(
            "SELECT * FROM original_records WHERE plan_id = ? ORDER BY submitted_at",
            (plan_id,),
        ).fetchall()
        supp = conn.execute(
            "SELECT * FROM supplementary_records WHERE plan_id = ? ORDER BY submitted_at",
            (plan_id,),
        ).fetchall()
        trail = conn.execute(
            "SELECT * FROM audit_trail WHERE plan_id = ? ORDER BY action_at",
            (plan_id,),
        ).fetchall()
        exc = conn.execute(
            "SELECT * FROM exception_reasons WHERE plan_id = ? ORDER BY raised_at",
            (plan_id,),
        ).fetchall()

        return TreatmentPlanDetail(
            **base.model_dump(),
            original_records=[dict(r) for r in orig],
            supplementary_records=[dict(r) for r in supp],
            audit_trail=[dict(r) for r in trail],
            exception_reasons=[dict(r) for r in exc],
        )
    finally:
        conn.close()


def create_plan(data: TreatmentPlanCreate, user: UserOut) -> TreatmentPlanOut:
    if user.role != Role.RECEPTION:
        raise ClientException("仅前台顾问可创建治疗计划单", status_code=403)
    with transaction() as conn:
        plan_no = _generate_plan_no(conn)
        now = datetime.now().isoformat()
        cursor = conn.execute(
            """INSERT INTO treatment_plans
               (plan_no, patient_name, patient_gender, patient_age, patient_phone,
                diagnosis, treatment_content, estimated_fee, next_visit_date, remarks,
                status, current_handler_role, created_by, created_by_name, doctor_processed,
                created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)""",
            (
                plan_no, data.patient_name, data.patient_gender, data.patient_age,
                data.patient_phone, data.diagnosis, data.treatment_content, data.estimated_fee,
                data.next_visit_date, data.remarks,
                Status.PENDING_ACCEPT, Role.DOCTOR,
                user.id, user.name, now, now,
            ),
        )
        plan_id = cursor.lastrowid
        for fname, val in [
            ("diagnosis", data.diagnosis),
            ("treatment_content", data.treatment_content),
            ("estimated_fee", str(data.estimated_fee)),
        ]:
            conn.execute(
                """INSERT INTO original_records
                   (plan_id, field_name, old_value, new_value, source, submitted_by, submitted_by_name, submitted_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (plan_id, fname, None, val, RecordSource.ORIGINAL, user.id, user.name, now),
            )
        conn.execute(
            """INSERT INTO audit_trail
               (plan_id, from_status, to_status, audit_remark, action_role, action_by, action_by_name, action_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (plan_id, None, Status.PENDING_ACCEPT, "前台顾问创建治疗计划单", user.role, user.id, user.name, now),
        )
        row = conn.execute("SELECT * FROM treatment_plans WHERE id = ?", (plan_id,)).fetchone()
        return _row_to_plan_out(row)


def correct_plan(plan_id: int, data: CorrectionIn, user: UserOut) -> TreatmentPlanDetail:
    if user.role != Role.RECEPTION:
        raise ClientException("仅前台顾问可执行补正操作", status_code=403)
    with transaction() as conn:
        row = conn.execute("SELECT * FROM treatment_plans WHERE id = ?", (plan_id,)).fetchone()
        if not row:
            raise ClientException("治疗计划单不存在", status_code=404)
        if row["status"] != Status.RETURNED_CORRECTION:
            raise ClientException(f"当前状态[{row['status']}]不允许补正，需为[退回补正]", status_code=400)

        now = datetime.now().isoformat()
        updates = {}
        if data.diagnosis is not None:
            updates["diagnosis"] = data.diagnosis
        if data.treatment_content is not None:
            updates["treatment_content"] = data.treatment_content
        if data.estimated_fee is not None:
            updates["estimated_fee"] = data.estimated_fee
        if data.next_visit_date is not None:
            updates["next_visit_date"] = data.next_visit_date
        if data.remarks is not None:
            updates["remarks"] = data.remarks
        if not updates:
            raise ClientException("补正内容不能为空", status_code=400)

        for fname, new_val in updates.items():
            old_val = row[fname]
            conn.execute(
                """INSERT INTO supplementary_records
                   (plan_id, field_name, old_value, new_value, source, correction_reason,
                    submitted_by, submitted_by_name, submitted_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (plan_id, fname, str(old_val) if old_val is not None else None,
                 str(new_val), RecordSource.SUPPLEMENTARY, data.correction_reason,
                 user.id, user.name, now),
            )

        sets = ", ".join(f"{k} = ?" for k in updates)
        conn.execute(
            f"UPDATE treatment_plans SET {sets}, status = ?, current_handler_role = ?, updated_at = ? WHERE id = ?",
            [updates[k] for k in updates] + [Status.PENDING_ACCEPT, Role.DOCTOR, now, plan_id],
        )
        conn.execute(
            """INSERT INTO audit_trail
               (plan_id, from_status, to_status, audit_remark, action_role, action_by, action_by_name, action_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (plan_id, Status.RETURNED_CORRECTION, Status.PENDING_ACCEPT,
             f"前台顾问完成补正：{data.correction_reason}", user.role, user.id, user.name, now),
        )
    return get_plan_detail(plan_id)


def doctor_process(plan_id: int, data: StatusTransitionIn, user: UserOut) -> TreatmentPlanDetail:
    if user.role != Role.DOCTOR:
        raise ClientException("仅口腔医生可执行处理操作", status_code=403)
    with transaction() as conn:
        row = conn.execute("SELECT * FROM treatment_plans WHERE id = ?", (plan_id,)).fetchone()
        if not row:
            raise ClientException("治疗计划单不存在", status_code=404)
        current = row["status"]
        allowed = STATUS_FLOW.get(current, [])
        if data.target_status not in allowed:
            extra_tip = ""
            if data.target_status == Status.ACCEPTANCE_PASSED:
                extra_tip = "。医生不能直接验收通过，必须标记处理完成后由院长复核"
            raise ClientException(
                f"状态流转冲突：[{current}]不能流转到[{data.target_status}]，允许的目标: {', '.join(allowed) if allowed else '无'}{extra_tip}",
                status_code=409,
            )

        now = datetime.now().isoformat()
        if data.target_status == Status.PENDING_REVIEW:
            new_handler = Role.DIRECTOR
            doctor_processed_flag = 1
        elif data.target_status == Status.RETURNED_CORRECTION:
            new_handler = Role.RECEPTION
            doctor_processed_flag = 0
        else:
            new_handler = Role.DOCTOR
            doctor_processed_flag = 1

        conn.execute(
            "UPDATE treatment_plans SET status = ?, current_handler_role = ?, doctor_processed = ?, updated_at = ? WHERE id = ?",
            (data.target_status, new_handler, doctor_processed_flag, now, plan_id),
        )
        remark_map = {
            Status.ACCEPTED: "口腔医生接单",
            Status.PENDING_REVIEW: "口腔医生处理完成，提交院长复核",
            Status.MATERIAL_SHORTAGE: "材料不足，等待补货",
            Status.TIMEOUT: "患者超时未就诊",
            Status.RETURNED_CORRECTION: "退回前台补正",
        }
        conn.execute(
            """INSERT INTO audit_trail
               (plan_id, from_status, to_status, audit_remark, action_role, action_by, action_by_name, action_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (plan_id, current, data.target_status,
             data.remark or f"口腔医生处理：{current} -> {data.target_status}（{remark_map.get(data.target_status, '')}）",
             user.role, user.id, user.name, now),
        )
        if data.exception_reason:
            conn.execute(
                """INSERT INTO exception_reasons
                   (plan_id, reason, status, raised_by, raised_by_name, raised_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (plan_id, data.exception_reason, data.target_status, user.id, user.name, now),
            )
    return get_plan_detail(plan_id)


def director_review(plan_id: int, data: ReviewIn, user: UserOut) -> TreatmentPlanDetail:
    if user.role != Role.DIRECTOR:
        raise ClientException("仅门店院长可执行复核操作", status_code=403)

    conn_check = get_connection()
    try:
        row = conn_check.execute("SELECT * FROM treatment_plans WHERE id = ?", (plan_id,)).fetchone()
    finally:
        conn_check.close()
    if not row:
        raise ClientException("治疗计划单不存在", status_code=404)

    current_status = row["status"]
    if current_status != Status.PENDING_REVIEW:
        raise ClientException(f"当前状态[{current_status}]不允许复核，需为[待院长复核]", status_code=400)

    if row["doctor_processed"] != 1:
        now = datetime.now().isoformat()
        with transaction() as conn:
            conn.execute(
                "UPDATE treatment_plans SET status = ?, current_handler_role = NULL, updated_at = ? WHERE id = ?",
                (Status.STATUS_CONFLICT, now, plan_id),
            )
            conn.execute(
                """INSERT INTO audit_trail
                   (plan_id, from_status, to_status, audit_remark, action_role, action_by, action_by_name, action_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (plan_id, current_status, Status.STATUS_CONFLICT,
                 f"数据一致性冲突：status={Status.PENDING_REVIEW} 但 doctor_processed=0。复核备注：{data.review_remark or '（未填写）'}。流程已停止原队列",
                 user.role, user.id, user.name, now),
            )
            conn.execute(
                """INSERT INTO exception_reasons
                   (plan_id, reason, status, raised_by, raised_by_name, raised_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (plan_id,
                 f"数据一致性异常：单据状态为{Status.PENDING_REVIEW}，但 doctor_processed 标记为未处理；请管理员核查。复核备注：{data.review_remark or '无'}",
                 Status.STATUS_CONFLICT, user.id, user.name, now),
            )
        raise ClientException(
            "复核校验异常：单据标记为待院长复核但医生处理位未置位，存在数据一致性冲突。已停止原队列并以独立事务写入状态冲突、异常原因与审计备注",
            status_code=409,
        )

    with transaction() as conn:
        now = datetime.now().isoformat()
        current = Status.PENDING_REVIEW
        if data.passed:
            conn.execute(
                "UPDATE treatment_plans SET status = ?, current_handler_role = ?, updated_at = ? WHERE id = ?",
                (Status.ACCEPTANCE_PASSED, None, now, plan_id),
            )
            conn.execute(
                """INSERT INTO audit_trail
                   (plan_id, from_status, to_status, audit_remark, action_role, action_by, action_by_name, action_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (plan_id, current, Status.ACCEPTANCE_PASSED,
                 data.review_remark or "门店院长复核通过（验收通过）",
                 user.role, user.id, user.name, now),
            )
        else:
            conn.execute(
                "UPDATE treatment_plans SET status = ?, current_handler_role = ?, doctor_processed = 0, updated_at = ? WHERE id = ?",
                (Status.RETURNED_CORRECTION, Role.RECEPTION, now, plan_id),
            )
            conn.execute(
                """INSERT INTO exception_reasons
                   (plan_id, reason, status, raised_by, raised_by_name, raised_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (plan_id, f"院长复核不通过：{data.review_remark or '未填写原因'}",
                 Status.RETURNED_CORRECTION, user.id, user.name, now),
            )
            conn.execute(
                """INSERT INTO audit_trail
                   (plan_id, from_status, to_status, audit_remark, action_role, action_by, action_by_name, action_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (plan_id, current, Status.RETURNED_CORRECTION,
                 f"门店院长复核退回：{data.review_remark or '未填写原因'}",
                 user.role, user.id, user.name, now),
            )
    return get_plan_detail(plan_id)
