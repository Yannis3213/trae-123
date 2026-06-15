from typing import Optional, Tuple
from fastapi import HTTPException, status

from app.core.constants import (
    Role,
    BillStatus,
    STATUS_TRANSITIONS,
    REQUIRED_EVIDENCE,
    ProcessModule,
)
from app.models.energy_bill import EnergyBill


class StateMachine:
    @staticmethod
    def can_transition(
        current_role: Role,
        current_status: BillStatus,
        target_status: BillStatus,
        current_handler: Optional[str] = None,
        operator: Optional[str] = None,
    ) -> Tuple[bool, str]:
        if current_role not in STATUS_TRANSITIONS:
            return False, f"角色 {current_role} 没有状态变更权限"
        
        role_transitions = STATUS_TRANSITIONS[current_role]
        if current_status not in role_transitions:
            return False, f"当前状态 {current_status} 不允许 {current_role} 进行变更"
        
        allowed_transitions = role_transitions[current_status]
        if target_status not in allowed_transitions:
            return (
                False,
                f"不允许从 {current_status} 变更为 {target_status}，"
                f"允许的变更为: {', '.join(allowed_transitions)}"
            )
        
        if current_handler and operator and current_handler != operator:
            if target_status not in [BillStatus.ASSIGNED, BillStatus.TRANSFERRED]:
                return False, f"当前处理人是 {current_handler}，{operator} 无权处理"
        
        return True, ""

    @staticmethod
    def validate_evidence(
        target_status: BillStatus,
        evidence: Optional[dict] = None,
    ) -> Tuple[bool, str]:
        if target_status not in REQUIRED_EVIDENCE:
            return True, ""
        
        required = REQUIRED_EVIDENCE[target_status]
        if not evidence:
            return False, f"状态变更为 {target_status} 需要提供证据: {', '.join(required)}"
        
        missing = []
        for item in required:
            if item not in evidence or not evidence[item]:
                missing.append(item)
        
        if missing:
            return False, f"缺少必要证据: {', '.join(missing)}"
        
        return True, ""

    @staticmethod
    def validate_version(bill: EnergyBill, provided_version: int) -> Tuple[bool, str]:
        if bill.version != provided_version:
            return (
                False,
                f"版本冲突：当前版本为 {bill.version}，提交版本为 {provided_version}，"
                f"请刷新页面后重试"
            )
        return True, ""

    @staticmethod
    def determine_next_module(current_status: BillStatus) -> ProcessModule:
        if current_status in [BillStatus.PENDING_ASSIGN, BillStatus.ASSIGNED, 
                              BillStatus.IN_PROCESS, BillStatus.MATERIALS_MISSING,
                              BillStatus.RECTIFIED]:
            return ProcessModule.METER_READING
        elif current_status in [BillStatus.TRANSFERRED, BillStatus.REVIEWED, 
                               BillStatus.RETURNED]:
            return ProcessModule.BILL_GENERATION
        elif current_status in [BillStatus.VISITED, BillStatus.APPROVED, 
                               BillStatus.REJECTED, BillStatus.PAID, BillStatus.CANCELLED]:
            return ProcessModule.PAYMENT_VERIFICATION
        return ProcessModule.METER_READING

    @staticmethod
    def check_overdue(bill: EnergyBill) -> bool:
        if bill.due_date and bill.status not in [BillStatus.PAID, BillStatus.CANCELLED]:
            from datetime import datetime
            if datetime.utcnow() > bill.due_date.replace(tzinfo=None):
                return True
        return bill.is_overdue if bill.is_overdue else False
