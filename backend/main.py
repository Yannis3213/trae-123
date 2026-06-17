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
    EvidenceBase, EvidenceResponse, OperationLogResponse,
    VALID_ACTION_TYPES, REMARK_REQUIRED_ACTIONS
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

ACTION_CONTRACT = [
    # (from_status, target_status, operator_role, allowed_action_type)

    # ================== 待分派 阶段 ==================
    # 药材验收登记员：待分派 → 已转办：转办
    ("待分派", "已转办", "药材验收登记员", "转办"),
    # 药材验收登记员：待分派（同状态）：补正提交
    ("待分派", "待分派", "药材验收登记员", "补正提交"),
    # 坐诊医师：待分派（同状态）：医师确认
    ("待分派", "待分派", "坐诊医师", "医师确认"),

    # ================== 已转办 阶段 ==================
    # 药材验收登记员：已转办 → 待分派：回退登记员
    ("已转办", "待分派", "药材验收登记员", "回退登记员"),
    # 药材验收审核主管：已转办 → 已回访：回访
    ("已转办", "已回访", "药材验收审核主管", "回访"),
    # 药材验收审核主管：已转办 → 待分派：回退登记员
    ("已转办", "待分派", "药材验收审核主管", "回退登记员"),
    # 药材验收审核主管：已转办（同状态）：退回补正
    ("已转办", "已转办", "药材验收审核主管", "退回补正"),
    # 药房管理员：已转办（同状态）：药房确认
    ("已转办", "已转办", "药房管理员", "药房确认"),
    # 药材验收登记员：已转办（同状态）：补正提交
    ("已转办", "已转办", "药材验收登记员", "补正提交"),

    # ================== 已回访 阶段 ==================
    # 中医馆复核负责人：已回访 → 已转办：退回补正
    ("已回访", "已转办", "中医馆复核负责人", "退回补正"),
    # 中医馆复核负责人：已回访（同状态）：归档
    ("已回访", "已回访", "中医馆复核负责人", "归档"),
    # 中医馆复核负责人：已回访（同状态）：退回补正
    ("已回访", "已回访", "中医馆复核负责人", "退回补正"),
    # 药房管理员：已回访（同状态）：药房确认
    ("已回访", "已回访", "药房管理员", "药房确认"),
    # 药材验收登记员：已回访（同状态）：补正提交
    ("已回访", "已回访", "药材验收登记员", "补正提交"),
]

ACTION_DESCRIPTION = {
    "转办": "药材验收登记员分派给审核主管办理",
    "回访": "审核主管完成办理并回访",
    "回退登记员": "退回药材验收登记员重新补正",
    "退回补正": "退回补正并要求补充材料",
    "补正提交": "药材验收登记员提交补正材料",
    "归档": "中医馆复核负责人正式归档",
    "医师确认": "坐诊医师确认药材处方适配",
    "药房确认": "药房管理员确认入库",
}

BATCH_ALLOWED = {
    "药材验收登记员": {"allowed_actions": ["转办", "回退登记员", "补正提交"]},
    "药材验收审核主管": {"allowed_actions": ["回访", "回退登记员", "退回补正"]},
    "中医馆复核负责人": {"allowed_actions": ["退回补正", "归档"]},
}

ROLE_FEATURE_PERM = {
    "接诊助理": {
        "can_view_all": True, "can_edit_basic": True, "can_add_evidence": True,
        "can_create_correction": False, "can_resolve_correction": False
    },
    "药材验收登记员": {
        "can_view_all": True, "can_edit_basic": True, "can_add_evidence": True,
        "can_create_correction": True, "can_resolve_correction": True
    },
    "药材验收审核主管": {
        "can_view_all": True, "can_edit_basic": True, "can_add_evidence": True,
        "can_create_correction": True, "can_resolve_correction": False
    },
    "中医馆复核负责人": {
        "can_view_all": True, "can_edit_basic": True, "can_add_evidence": True,
        "can_create_correction": True, "can_resolve_correction": False
    },
    "坐诊医师": {
        "can_view_all": True, "can_edit_basic": False, "can_add_evidence": True,
        "can_create_correction": False, "can_resolve_correction": False
    },
    "药房管理员": {
        "can_view_all": True, "can_edit_basic": False, "can_add_evidence": True,
        "can_create_correction": False, "can_resolve_correction": False
    }
}

STATUS_ROLE_MAP = {
    "待分派": "药材验收登记员",
    "已转办": "药材验收审核主管",
    "已回访": "中医馆复核负责人"
}

EVIDENCE_REQUIRED_TYPES = ["入库单", "质检报告", "资质证明"]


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


def update_evidence_status(db: Session, acceptance: HerbAcceptance):
    evidence_types = set(e.evidence_type for e in acceptance.evidence)
    missing_types = [t for t in EVIDENCE_REQUIRED_TYPES if t not in evidence_types]
    acceptance.evidence_complete = len(missing_types) == 0
    if not acceptance.evidence_complete:
        reasons = []
        if acceptance.abnormal_reason:
            reasons.append(acceptance.abnormal_reason)
        reasons.append(f"缺少：{', '.join(missing_types)}")
        acceptance.abnormal_reason = "；".join(reasons)
    else:
        if acceptance.abnormal_reason and "缺少" in acceptance.abnormal_reason:
            parts = [p for p in acceptance.abnormal_reason.split("；") if "缺少" not in p]
            acceptance.abnormal_reason = "；".join(parts) if parts else None


def check_correction_status(db: Session, acceptance: HerbAcceptance):
    unresolved = db.query(CorrectionRecord).filter(
        CorrectionRecord.acceptance_id == acceptance.id,
        CorrectionRecord.is_resolved == False
    ).count()
    if unresolved > 0 and acceptance.status == "已回访":
        acceptance.status = "已转办"
        acceptance.current_role = STATUS_ROLE_MAP["已转办"]
        if acceptance.abnormal_reason:
            acceptance.abnormal_reason += f"；还有{unresolved}条补正未完成"
        else:
            acceptance.abnormal_reason = f"还有{unresolved}条补正未完成"
    elif unresolved == 0 and acceptance.abnormal_reason and "补正未完成" in acceptance.abnormal_reason:
        parts = [p for p in acceptance.abnormal_reason.split("；") if "补正未完成" not in p]
        acceptance.abnormal_reason = "；".join(parts) if parts else None


def check_role_permission(operator_role: str, from_status: str, to_status: str,
                         action_type: str, remark: str = None):
    if not action_type:
        raise HTTPException(
            status_code=400,
            detail=f"动作类型缺失，所有状态变更必须指定 action_type，可选：{VALID_ACTION_TYPES}"
        )
    if action_type not in VALID_ACTION_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"非法 action_type「{action_type}」，仅支持：{VALID_ACTION_TYPES}"
        )
    if operator_role not in ROLE_FEATURE_PERM:
        raise HTTPException(status_code=403, detail=f"未知角色「{operator_role}」")

    matched = [
        row for row in ACTION_CONTRACT
        if row[0] == from_status and row[1] == to_status
        and row[2] == operator_role and row[3] == action_type
    ]

    if not matched:
        allowed_combos = [
            f"{row[0]}→{row[1]} / {row[2]} / {row[3]}"
            for row in ACTION_CONTRACT
            if row[2] == operator_role
        ]
        raise HTTPException(
            status_code=403,
            detail=(
                f"角色「{operator_role}」在「{from_status}→{to_status}」无权执行「{action_type}」。"
                f"该角色允许的组合：{'；'.join(allowed_combos) or '无状态动作权限'}"
            )
        )

    if action_type in REMARK_REQUIRED_ACTIONS and (not remark or not remark.strip()):
        raise HTTPException(
            status_code=400,
            detail=f"执行「{action_type}」必须填写备注说明"
        )
    return True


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
    action_type = data.action_type

    check_role_permission(data.operator_role, old_status, data.target_status, action_type, data.remark)

    if action_type == "退回补正":
        acceptance.correction_count += 1
        if old_status == "已回访":
            prefix = f"复核退回，需补正：{data.remark}"
        else:
            prefix = data.remark
        if acceptance.abnormal_reason:
            acceptance.abnormal_reason += f"；{prefix}"
        else:
            acceptance.abnormal_reason = prefix
    elif action_type == "补正提交":
        acceptance.correction_count += 1

    log_action = {
        "转办": "转办",
        "回访": "回访",
        "回退登记员": "回退登记员",
        "退回补正": "退回补正",
        "补正提交": "补正提交",
        "归档": "归档",
        "医师确认": "医师确认",
        "药房确认": "药房确认",
    }[action_type]

    acceptance.status = data.target_status
    acceptance.current_role = STATUS_ROLE_MAP.get(data.target_status, acceptance.current_role)

    add_operation_log(
        db, acceptance.id, data.operator_name, data.operator_role,
        log_action, old_status, data.target_status, data.remark
    )

    if data.target_status == "已回访" and action_type == "回访":
        check_correction_status(db, acceptance)
        add_operation_log(
            db, acceptance.id, "系统", "系统",
            "归档待办", data.target_status, None, "进入中医馆复核归档流程"
        )

    if action_type == "退回补正":
        check_correction_status(db, acceptance)

    check_overdue_and_expiring(db, acceptance)
    update_evidence_status(db, acceptance)
    db.commit()
    db.refresh(acceptance)
    return acceptance


@app.post("/api/acceptances/batch-status", response_model=dict)
def batch_update_status(data: BatchStatusUpdate, db: Session = Depends(get_db)):
    if data.target_status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"无效状态，可选值: {VALID_STATUSES}")

    operator_role = data.operator_role
    action_type = data.action_type

    batch_rule = BATCH_ALLOWED.get(operator_role, {})
    allowed_actions = batch_rule.get("allowed_actions", [])
    if action_type not in allowed_actions:
        raise HTTPException(
            status_code=403,
            detail=f"角色「{operator_role}」无批量「{action_type}」权限，允许批量动作：{'、'.join(allowed_actions) or '无'}"
        )

    success_count = 0
    failed_ids = []

    for aid in data.ids:
        acceptance = db.query(HerbAcceptance).filter(HerbAcceptance.id == aid).first()
        if not acceptance:
            failed_ids.append({"id": aid, "reason": "验收单不存在"})
            continue

        old_status = acceptance.status

        try:
            check_role_permission(operator_role, old_status, data.target_status, action_type, data.remark)
        except HTTPException as e:
            failed_ids.append({"id": aid, "reason": e.detail})
            continue

        if action_type == "退回补正":
            acceptance.correction_count += 1
            if old_status == "已回访":
                prefix = f"复核退回，需补正：{data.remark}"
            else:
                prefix = data.remark
            if acceptance.abnormal_reason:
                acceptance.abnormal_reason += f"；{prefix}"
            else:
                acceptance.abnormal_reason = prefix
        elif action_type == "补正提交":
            acceptance.correction_count += 1

        acceptance.status = data.target_status
        acceptance.current_role = STATUS_ROLE_MAP.get(data.target_status, acceptance.current_role)
        check_overdue_and_expiring(db, acceptance)
        update_evidence_status(db, acceptance)

        log_action = {
            "转办": "转办",
            "回访": "回访",
            "回退登记员": "回退登记员",
            "退回补正": "退回补正",
            "补正提交": "补正提交",
            "归档": "归档",
        }[action_type]

        add_operation_log(
            db, acceptance.id, data.operator_name, data.operator_role,
            log_action, old_status, data.target_status, data.remark
        )
        success_count += 1

    db.commit()

    if success_count == 0:
        failed_summary = '；'.join(
            f"单据{f['id']}：{f['reason']}" for f in failed_ids
        ) or '未选中任何单据或全部不满足执行条件'
        raise HTTPException(
            status_code=409,
            detail={
                "message": f"批量{action_type}失败：{len(failed_ids)} 条全部无可执行项",
                "failed_ids": failed_ids,
                "summary": failed_summary
            }
        )

    return {
        "success_count": success_count,
        "failed_ids": failed_ids,
        "message": f"批量{action_type}完成：成功 {success_count} 条，失败 {len(failed_ids)} 条"
    }


@app.post("/api/acceptances/{acceptance_id}/corrections", response_model=CorrectionResponse)
def create_correction(acceptance_id: int, data: CorrectionCreate, db: Session = Depends(get_db)):
    acceptance = db.query(HerbAcceptance).filter(HerbAcceptance.id == acceptance_id).first()
    if not acceptance:
        raise HTTPException(status_code=404, detail="验收单不存在")

    perm = ROLE_FEATURE_PERM.get(data.corrector_role, {})
    if not perm.get("can_create_correction", False):
        raise HTTPException(status_code=403, detail=f"角色「{data.corrector_role}」无权发起补正")

    correction = CorrectionRecord(**data.model_dump())
    db.add(correction)
    acceptance.correction_count += 1
    if acceptance.abnormal_reason:
        acceptance.abnormal_reason += f"；{data.correction_reason}"
    else:
        acceptance.abnormal_reason = data.correction_reason

    if acceptance.status == "已回访":
        acceptance.status = "已转办"
        acceptance.current_role = STATUS_ROLE_MAP["已转办"]

    add_operation_log(
        db, acceptance_id, data.corrector, data.corrector_role,
        "发起补正", acceptance.status, acceptance.status, data.correction_reason
    )

    check_correction_status(db, acceptance)
    update_evidence_status(db, acceptance)
    check_overdue_and_expiring(db, acceptance)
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

    perm = ROLE_FEATURE_PERM.get(data.resolver_role, {})
    if not perm.get("can_resolve_correction", False):
        raise HTTPException(status_code=403, detail=f"角色「{data.resolver_role}」无权完成补正")

    correction.correction_content = data.correction_content
    correction.is_resolved = True
    correction.resolved_at = datetime.now()

    acceptance = db.query(HerbAcceptance).filter(HerbAcceptance.id == acceptance_id).first()

    add_operation_log(
        db, acceptance_id, data.resolver, data.resolver_role,
        "完成补正", acceptance.status, acceptance.status, data.correction_content
    )

    check_correction_status(db, acceptance)
    update_evidence_status(db, acceptance)
    check_overdue_and_expiring(db, acceptance)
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
    db.flush()

    update_evidence_status(db, acceptance)
    check_correction_status(db, acceptance)
    check_overdue_and_expiring(db, acceptance)

    add_operation_log(
        db, acceptance_id, data.uploader or "系统",
        "系统", "添加证据", acceptance.status, acceptance.status,
        f"{data.evidence_type}: {data.evidence_name}"
    )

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
    db.flush()

    acceptance = db.query(HerbAcceptance).filter(HerbAcceptance.id == acceptance_id).first()
    update_evidence_status(db, acceptance)
    check_correction_status(db, acceptance)
    check_overdue_and_expiring(db, acceptance)

    add_operation_log(
        db, acceptance_id, evidence.uploader or "系统",
        "系统", "删除证据", acceptance.status, acceptance.status,
        f"{evidence.evidence_type}: {evidence.evidence_name}"
    )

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
