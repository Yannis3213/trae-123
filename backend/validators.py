from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from models import TransferApplication, User, ProcessingRecord
from datetime import datetime
import hashlib


class ApplicationValidator:
    @staticmethod
    def validate_version(application: TransferApplication, provided_version: int) -> None:
        if application.version != provided_version:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"版本冲突: 当前版本为 v{application.version}，提交版本为 v{provided_version}，请刷新后重试"
            )

    @staticmethod
    def validate_role_permission(
        current_user: User,
        required_roles: list,
        action: str
    ) -> None:
        if current_user.role not in required_roles and current_user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"越权操作: {current_user.role} 无权执行「{action}」，需要角色: {', '.join(required_roles)}"
            )

    @staticmethod
    def validate_handler(
        application: TransferApplication,
        current_user: User
    ) -> None:
        if application.current_handler and application.current_handler != current_user.username:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"处理人冲突: 当前处理人为「{application.current_handler}」，您「{current_user.username}」无权操作"
            )

    @staticmethod
    def validate_status(
        application: TransferApplication,
        allowed_statuses: list,
        action: str
    ) -> None:
        if application.status not in allowed_statuses:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"状态冲突: 当前状态为「{application.status}」，执行「{action}」需要状态为: {', '.join(allowed_statuses)}"
            )

    @staticmethod
    def validate_evidence(evidence: str, module_name: str) -> None:
        if not evidence or len(evidence.strip()) < 3:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"缺少证据: {module_name}必须提供有效的证据编号"
            )

    @staticmethod
    def validate_duplicate_operation(
        db: Session,
        application_id: int,
        operator_id: int,
        action: str,
        module: str,
        time_window_minutes: int = 5
    ) -> None:
        from sqlalchemy import func
        recent_record = db.query(ProcessingRecord).filter(
            ProcessingRecord.application_id == application_id,
            ProcessingRecord.operator_id == operator_id,
            ProcessingRecord.action == action,
            ProcessingRecord.module == module,
            ProcessingRecord.created_at >= func.datetime('now', f'-{time_window_minutes} minutes')
        ).first()

        if recent_record:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"重复提交: {time_window_minutes}分钟内已执行过相同操作，请稍后再试"
            )

    @staticmethod
    def validate_transfer_flow(
        application: TransferApplication,
        target_module: str,
        current_user: User
    ) -> None:
        role_module_map = {
            "过户资料": ["车源顾问", "admin"],
            "材料补正": ["评估师", "admin"],
            "办结回写": ["门店经理", "admin"]
        }

        module_sequence = ["过户资料", "材料补正", "办结回写"]
        module_flags = {
            "过户资料": application.has_transfer_documents,
            "材料补正": application.has_material_correction,
            "办结回写": application.has_completion_writeback
        }

        if current_user.role not in role_module_map.get(target_module, []):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"角色越权: {current_user.role} 不能在「{target_module}」模块操作"
            )

        target_index = module_sequence.index(target_module)
        for i in range(target_index):
            prev_module = module_sequence[i]
            if not module_flags[prev_module]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"流程跳过: 必须先完成「{prev_module}」才能进行「{target_module}」"
                )

        if target_module == "材料补正" and current_user.role == "评估师":
            if application.current_handler_role and application.current_handler_role != "评估师":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="评估师不能替门店经理归档，必须按岗位流程处理"
                )

        if target_module == "过户资料" and current_user.role == "车源顾问":
            pass

    @staticmethod
    def validate_completion_requirements(application: TransferApplication, is_submitting: bool = False) -> None:
        missing = []
        if not application.has_transfer_documents:
            missing.append("过户资料")
        if not application.has_material_correction:
            missing.append("材料补正")
        if not is_submitting and not application.has_completion_writeback:
            missing.append("办结回写")

        if missing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"办结回写缺记录，不能放行: 缺少 {', '.join(missing)}"
            )

    @staticmethod
    def validate_queue_refresh(application: TransferApplication) -> dict:
        issues = []
        if not application.has_transfer_documents:
            issues.append("缺少过户资料")
        if not application.has_material_correction:
            issues.append("缺少材料补正")
        if not application.has_completion_writeback:
            issues.append("缺少办结回写")
        if application.is_overdue:
            issues.append("申请已逾期")

        return {
            "has_issues": len(issues) > 0,
            "issues": issues,
            "can_proceed": len(issues) == 0
        }

    @staticmethod
    def generate_evidence_hash(evidence: str, application_id: int, user_id: int) -> str:
        raw = f"{evidence}:{application_id}:{user_id}:{datetime.now().isoformat()}"
        return hashlib.sha256(raw.encode()).hexdigest()

    @staticmethod
    def validate_online_offline_consistency(
        application: TransferApplication,
        offline_data: dict
    ) -> None:
        conflicts = []
        if offline_data.get('seller_name') and application.seller_name != offline_data['seller_name']:
            conflicts.append(f"卖方姓名不一致: 线上={application.seller_name}, 线下={offline_data['seller_name']}")
        if offline_data.get('car_vin') and application.car_vin != offline_data['car_vin']:
            conflicts.append(f"车架号不一致: 线上={application.car_vin}, 线下={offline_data['car_vin']}")

        if conflicts:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"线上线下数据冲突: {'; '.join(conflicts)}"
            )

    @staticmethod
    def check_overdue(application: TransferApplication) -> bool:
        if application.deadline and datetime.now() > application.deadline:
            return True
        return application.is_overdue
