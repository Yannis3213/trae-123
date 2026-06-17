from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_, func
from typing import List, Optional
from datetime import datetime, timedelta
import csv
from io import StringIO
from fastapi.responses import StreamingResponse

from database import get_db
from models import User, HerbAcceptance, OperationLog, CorrectionRecord, EvidenceRecord
from schemas import (
    UserLogin, LoginResponse, UserResponse,
    HerbAcceptanceCreate, HerbAcceptanceUpdate, HerbAcceptanceResponse,
    StatusUpdate, BatchStatusUpdate, StatisticsResponse,
    CorrectionCreate, CorrectionResolve, CorrectionResponse,
    EvidenceBase, EvidenceResponse, OperationLogResponse
)

app = FastAPI(title="中医馆-月底集中处理药材验收单系统", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3009"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

VALID_STATUSES = ["待分派", "已转办", "已回访"]
ROLE_TRANSITION_MAP = {
    "药材验收登记员": "补正",
    "药材验收审核主管": "办理",
    "中医馆复核负责人": "归档",
    "接诊助理": "登记",
    "坐诊医师": "确认",
    "药房管理员": "完成"
}


def generate_order_no():
    now = datetime.now()
    return f"YA{now.strftime('%Y%m%d%H%M%S')}"


def check_overdue_and_expiring(db: Session, acceptance: HerbAcceptance):
    if acceptance.expected_date:
        now = datetime.now()
        acceptance.is_overdue = acceptance.expected_date < now
        acceptance.is_expiring = (
            acceptance.expected_date >= now
            and acceptance.expected_date <= now + timedelta(days=3)
        )


def add_operation_log(db: Session, acceptance_id: int, operator_name: str,
                      operator_role: str, action: str, from_status: str = None,
                      to_status: str = None, remark: str = None):
    log = OperationLog(
        acceptance_id=acceptance_id,
        operator_name=operator_name,
        operator_role=operator_role,
        action=action,
        from_status=from_status,
        to_status=to_status,
        remark=remark
    )
    db.add(log)
    db.commit()


@app.post("/api/auth/login", response_model=LoginResponse)
def login(user_data: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == user_data.username).first()
    if not user or user.password != user_data.password:
        raise HTTPException(status_code=401, detail="用户名或密码错误")
    return {
        "token": f"token-{user.id}-{datetime.now().timestamp()}",
        "user": UserResponse.model_validate(user)
    }


@app.get("/api/users", response_model=List[UserResponse])
def list_users(db: Session = Depends(get_db)):
    return db.query(User).all()


@app.post("/api/acceptances", response_model=HerbAcceptanceResponse)
def create_acceptance(data: HerbAcceptanceCreate, db: Session = Depends(get_db)):
    acceptance = HerbAcceptance(
        order_no=generate_order_no(),
        **data.model_dump(exclude_unset=True)
    )
    db.add(acceptance)
    db.commit()
    db.refresh(acceptance)
    check_overdue_and_expiring(db, acceptance)
    db.commit()

    add_operation_log(
        db, acceptance.id,
        data.created_by or "系统",
        "接诊助理",
        "提交入库",
        None, "待分派",
        "药材入库登记完成"
    )
    db.refresh(acceptance)
    return acceptance


@app.get("/api/acceptances", response_model=List[HerbAcceptanceResponse])
def list_acceptances(
    status: Optional[str] = None,
    current_role: Optional[str] = None,
    is_overdue: Optional[bool] = None,
    is_expiring: Optional[bool] = None,
    abnormal: Optional[bool] = None,
    keyword: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(HerbAcceptance)
    if status:
        query = query.filter(HerbAcceptance.status == status)
    if current_role:
        query = query.filter(HerbAcceptance.current_role == current_role)
    if is_overdue is not None:
        query = query.filter(HerbAcceptance.is_overdue == is_overdue)
    if is_expiring is not None:
        query = query.filter(HerbAcceptance.is_expiring == is_expiring)
    if abnormal:
        query = query.filter(
            or_(
                HerbAcceptance.evidence_complete == False,
                HerbAcceptance.abnormal_reason.isnot(None),
                HerbAcceptance.correction_count > 0
            )
        )
    if keyword:
        query = query.filter(
            or_(
                HerbAcceptance.order_no.contains(keyword),
                HerbAcceptance.herb_name.contains(keyword),
                HerbAcceptance.batch_no.contains(keyword),
                HerbAcceptance.supplier.contains(keyword)
            )
        )

    acceptances = query.order_by(HerbAcceptance.created_at.desc()).all()
    for a in acceptances:
        check_overdue_and_expiring(db, a)
    db.commit()
    return acceptances


@app.get("/api/acceptances/grouped")
def list_acceptances_grouped(db: Session = Depends(get_db)):
    acceptances = db.query(HerbAcceptance).order_by(HerbAcceptance.created_at.desc()).all()
    for a in acceptances:
        check_overdue_and_expiring(db, a)
    db.commit()

    overdue_list = [a for a in acceptances if a.is_overdue]
    expiring_list = [a for a in acceptances if a.is_expiring and not a.is_overdue]
    normal_list = [a for a in acceptances if not a.is_overdue and not a.is_expiring]

    return {
        "overdue": [HerbAcceptanceResponse.model_validate(a) for a in overdue_list],
        "expiring": [HerbAcceptanceResponse.model_validate(a) for a in expiring_list],
        "normal": [HerbAcceptanceResponse.model_validate(a) for a in normal_list]
    }


@app.get("/api/acceptances/{acceptance_id}", response_model=HerbAcceptanceResponse)
def get_acceptance(acceptance_id: int, db: Session = Depends(get_db)):
    acceptance = db.query(HerbAcceptance).filter(HerbAcceptance.id == acceptance_id).first()
    if not acceptance:
        raise HTTPException(status_code=404, detail="验收单不存在")
    check_overdue_and_expiring(db, acceptance)
    db.commit()
    db.refresh(acceptance)
    return acceptance


@app.put("/api/acceptances/{acceptance_id}", response_model=HerbAcceptanceResponse)
def update_acceptance(acceptance_id: int, data: HerbAcceptanceUpdate, db: Session = Depends(get_db)):
    acceptance = db.query(HerbAcceptance).filter(HerbAcceptance.id == acceptance_id).first()
    if not acceptance:
        raise HTTPException(status_code=404, detail="验收单不存在")

    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(acceptance, key, value)

    check_overdue_and_expiring(db, acceptance)
    db.commit()
    db.refresh(acceptance)
    return acceptance


@app.post("/api/acceptances/{acceptance_id}/status", response_model=HerbAcceptanceResponse)
def update_status(acceptance_id: int, data: StatusUpdate, db: Session = Depends(get_db)):
    acceptance = db.query(HerbAcceptance).filter(HerbAcceptance.id == acceptance_id).first()
    if not acceptance:
        raise HTTPException(status_code=404, detail="验收单不存在")
    if data.target_status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"无效状态，可选值: {VALID_STATUSES}")

    old_status = acceptance.status

    if old_status == data.target_status:
        if data.remark and "补正" in data.remark:
            acceptance.correction_count += 1
            add_operation_log(
                db, acceptance.id, data.operator_name, data.operator_role,
                "补正提交", old_status, data.target_status, data.remark
            )
        elif data.remark and "退回" in data.remark:
            acceptance.correction_count += 1
            add_operation_log(
                db, acceptance.id, data.operator_name, data.operator_role,
                "退回补正", old_status, data.target_status, data.remark
            )
        db.commit()
        db.refresh(acceptance)
        return acceptance

    role_map = {
        "待分派": "药材验收登记员",
        "已转办": "药材验收审核主管",
        "已回访": "中医馆复核负责人"
    }
    acceptance.current_role = role_map.get(data.target_status, acceptance.current_role)
    acceptance.status = data.target_status

    action_map = {
        ("待分派", "已转办"): "转办",
        ("已转办", "已回访"): "回访",
        ("已转办", "待分派"): "回退",
        ("已回访", "已转办"): "退回补正",
    }
    action = action_map.get((old_status, data.target_status), "状态变更")

    add_operation_log(
        db, acceptance.id, data.operator_name, data.operator_role,
        action, old_status, data.target_status, data.remark
    )

    if data.target_status == "已回访":
        add_operation_log(
            db, acceptance.id, "系统", "系统",
            "归档待办", data.target_status, None, "进入中医馆复核归档流程"
        )

    check_overdue_and_expiring(db, acceptance)
    db.commit()
    db.refresh(acceptance)
    return acceptance


@app.post("/api/acceptances/batch-status", response_model=dict)
def batch_update_status(data: BatchStatusUpdate, db: Session = Depends(get_db)):
    if data.target_status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"无效状态，可选值: {VALID_STATUSES}")

    success_count = 0
    failed_ids = []
    role_map = {
        "待分派": "药材验收登记员",
        "已转办": "药材验收审核主管",
        "已回访": "中医馆复核负责人"
    }

    for aid in data.ids:
        acceptance = db.query(HerbAcceptance).filter(HerbAcceptance.id == aid).first()
        if not acceptance:
            failed_ids.append(aid)
            continue
        old_status = acceptance.status
        if old_status == data.target_status:
            failed_ids.append(aid)
            continue

        acceptance.status = data.target_status
        acceptance.current_role = role_map.get(data.target_status, acceptance.current_role)
        check_overdue_and_expiring(db, acceptance)

        add_operation_log(
            db, acceptance.id, data.operator_name, data.operator_role,
            f"批量{data.target_status}", old_status, data.target_status, data.remark
        )
        success_count += 1

    db.commit()
    return {
        "success_count": success_count,
        "failed_ids": failed_ids,
        "message": f"批量处理完成：成功 {success_count} 条，失败 {len(failed_ids)} 条"
    }


@app.post("/api/acceptances/{acceptance_id}/corrections", response_model=CorrectionResponse)
def create_correction(acceptance_id: int, data: CorrectionCreate, db: Session = Depends(get_db)):
    acceptance = db.query(HerbAcceptance).filter(HerbAcceptance.id == acceptance_id).first()
    if not acceptance:
        raise HTTPException(status_code=404, detail="验收单不存在")

    correction = CorrectionRecord(**data.model_dump())
    db.add(correction)
    acceptance.correction_count += 1
    if acceptance.abnormal_reason is None:
        acceptance.abnormal_reason = data.correction_reason

    add_operation_log(
        db, acceptance_id, data.corrector, data.corrector_role,
        "发起补正", acceptance.status, acceptance.status, data.correction_reason
    )

    db.commit()
    db.refresh(correction)
    return correction


@app.put("/api/acceptances/{acceptance_id}/corrections/{correction_id}", response_model=CorrectionResponse)
def resolve_correction(acceptance_id: int, correction_id: int, data: CorrectionResolve,
                       db: Session = Depends(get_db)):
    correction = db.query(CorrectionRecord).filter(
        CorrectionRecord.id == correction_id,
        CorrectionRecord.acceptance_id == acceptance_id
    ).first()
    if not correction:
        raise HTTPException(status_code=404, detail="补正记录不存在")

    correction.correction_content = data.correction_content
    correction.is_resolved = True
    correction.resolved_at = datetime.now()

    add_operation_log(
        db, acceptance_id, data.resolver, data.resolver_role,
        "完成补正", None, None, data.correction_content
    )

    db.commit()
    db.refresh(correction)
    return correction


@app.get("/api/acceptances/{acceptance_id}/operations", response_model=List[OperationLogResponse])
def list_operations(acceptance_id: int, db: Session = Depends(get_db)):
    logs = db.query(OperationLog).filter(
        OperationLog.acceptance_id == acceptance_id
    ).order_by(OperationLog.created_at.desc()).all()
    return logs


@app.post("/api/acceptances/{acceptance_id}/evidence", response_model=EvidenceResponse)
def add_evidence(acceptance_id: int, data: EvidenceBase, db: Session = Depends(get_db)):
    acceptance = db.query(HerbAcceptance).filter(HerbAcceptance.id == acceptance_id).first()
    if not acceptance:
        raise HTTPException(status_code=404, detail="验收单不存在")

    evidence = EvidenceRecord(acceptance_id=acceptance_id, **data.model_dump())
    db.add(evidence)
    db.commit()
    db.refresh(evidence)
    return evidence


@app.delete("/api/acceptances/{acceptance_id}/evidence/{evidence_id}")
def delete_evidence(acceptance_id: int, evidence_id: int, db: Session = Depends(get_db)):
    evidence = db.query(EvidenceRecord).filter(
        EvidenceRecord.id == evidence_id,
        EvidenceRecord.acceptance_id == acceptance_id
    ).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="证据不存在")
    db.delete(evidence)
    db.commit()
    return {"message": "证据已删除"}


@app.get("/api/statistics", response_model=StatisticsResponse)
def get_statistics(db: Session = Depends(get_db)):
    acceptances = db.query(HerbAcceptance).all()
    for a in acceptances:
        check_overdue_and_expiring(db, a)
    db.commit()

    total = len(acceptances)
    return {
        "total": total,
        "pending": sum(1 for a in acceptances if a.status == "待分派"),
        "transferred": sum(1 for a in acceptances if a.status == "已转办"),
        "visited": sum(1 for a in acceptances if a.status == "已回访"),
        "overdue": sum(1 for a in acceptances if a.is_overdue),
        "expiring": sum(1 for a in acceptances if a.is_expiring),
        "abnormal": sum(1 for a in acceptances if not a.evidence_complete or a.abnormal_reason or a.correction_count > 0)
    }


@app.get("/api/export/csv")
def export_csv(db: Session = Depends(get_db)):
    acceptances = db.query(HerbAcceptance).order_by(HerbAcceptance.created_at.desc()).all()
    for a in acceptances:
        check_overdue_and_expiring(db, a)
    db.commit()

    output = StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "验收单号", "药材名称", "批次号", "数量", "单位", "供应商",
        "入库日期", "预计完成日期", "状态", "当前角色",
        "是否逾期", "是否临期", "证据是否完整", "异常原因", "补正次数", "创建人", "创建时间"
    ])
    for a in acceptances:
        writer.writerow([
            a.order_no, a.herb_name, a.batch_no, a.quantity, a.unit, a.supplier or "",
            a.incoming_date.strftime("%Y-%m-%d") if a.incoming_date else "",
            a.expected_date.strftime("%Y-%m-%d") if a.expected_date else "",
            a.status, a.current_role,
            "是" if a.is_overdue else "否",
            "是" if a.is_expiring else "否",
            "是" if a.evidence_complete else "否",
            a.abnormal_reason or "",
            a.correction_count, a.created_by or "",
            a.created_at.strftime("%Y-%m-%d %H:%M:%S") if a.created_at else ""
        ])

    output.seek(0)
    filename = f"药材验收单_{datetime.now().strftime('%Y%m%d')}.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8-sig",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@app.get("/api/notifications")
def get_notifications(db: Session = Depends(get_db)):
    acceptances = db.query(HerbAcceptance).all()
    for a in acceptances:
        check_overdue_and_expiring(db, a)
    db.commit()

    notifications = []
    for a in acceptances:
        if a.is_overdue:
            notifications.append({
                "id": a.id,
                "type": "overdue",
                "title": f"验收单 {a.order_no} 已逾期",
                "content": f"{a.herb_name}（批次 {a.batch_no}）超过预计完成日期",
                "time": a.expected_date,
                "level": "danger"
            })
        elif a.is_expiring:
            notifications.append({
                "id": a.id,
                "type": "expiring",
                "title": f"验收单 {a.order_no} 即将到期",
                "content": f"{a.herb_name}（批次 {a.batch_no}）临期，请尽快处理",
                "time": a.expected_date,
                "level": "warning"
            })
        if not a.evidence_complete:
            notifications.append({
                "id": a.id,
                "type": "evidence",
                "title": f"验收单 {a.order_no} 证据不全",
                "content": a.abnormal_reason or "缺少必要证据材料",
                "time": a.updated_at or a.created_at,
                "level": "warning"
            })
        if a.correction_count > 0 and a.status != "已回访":
            unresolved = db.query(CorrectionRecord).filter(
                CorrectionRecord.acceptance_id == a.id,
                CorrectionRecord.is_resolved == False
            ).count()
            if unresolved > 0:
                notifications.append({
                    "id": a.id,
                    "type": "correction",
                    "title": f"验收单 {a.order_no} 有待处理补正",
                    "content": f"共 {unresolved} 条补正未完成",
                    "time": a.updated_at or a.created_at,
                    "level": "info"
                })

    return sorted(notifications, key=lambda x: x["level"] != "danger")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8009)
