from typing import List, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_

from app.core.constants import Role, BillStatus, STATUS_NAMES
from app.models.energy_bill import EnergyBill


class QueueService:
    def __init__(self, db: Session):
        self.db = db

    def get_queue_for_role(self, role: Role, username: str) -> Dict[str, List[Dict[str, Any]]]:
        queues = {}
        
        if role == Role.ENTERPRISE_CUSTOMER_SERVICE:
            queues["initial_queue"] = self._get_initial_queue()
            queues["assigned_queue"] = self._get_assigned_queue(username)
            queues["in_process_queue"] = self._get_in_process_queue(username)
        
        elif role == Role.ENGINEERING_SUPERVISOR:
            queues["transferred_queue"] = self._get_transferred_queue()
            queues["processing_queue"] = self._get_mid_process_queue(username)
            queues["materials_queue"] = self._get_materials_queue()
        
        elif role == Role.PARK_MANAGER:
            queues["review_queue"] = self._get_review_queue()
            queues["final_queue"] = self._get_final_queue()
        
        return queues

    def _get_initial_queue(self) -> List[Dict[str, Any]]:
        bills = self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.PENDING_ASSIGN
        ).order_by(EnergyBill.created_at.desc()).all()
        return [self._format_bill(b) for b in bills]

    def _get_assigned_queue(self, username: str) -> List[Dict[str, Any]]:
        bills = self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.ASSIGNED,
            EnergyBill.assignee == username,
        ).order_by(EnergyBill.assigned_at.desc()).all()
        return [self._format_bill(b) for b in bills]

    def _get_in_process_queue(self, username: str) -> List[Dict[str, Any]]:
        bills = self.db.query(EnergyBill).filter(
            or_(
                EnergyBill.status == BillStatus.IN_PROCESS,
                EnergyBill.status == BillStatus.RECTIFIED,
            ),
            EnergyBill.current_handler == username,
        ).order_by(EnergyBill.updated_at.desc()).all()
        return [self._format_bill(b) for b in bills]

    def _get_transferred_queue(self) -> List[Dict[str, Any]]:
        bills = self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.TRANSFERRED
        ).order_by(EnergyBill.updated_at.desc()).all()
        return [self._format_bill(b) for b in bills]

    def _get_mid_process_queue(self, username: str) -> List[Dict[str, Any]]:
        bills = self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.IN_PROCESS,
            EnergyBill.current_handler == username,
        ).order_by(EnergyBill.updated_at.desc()).all()
        return [self._format_bill(b) for b in bills]

    def _get_materials_queue(self) -> List[Dict[str, Any]]:
        bills = self.db.query(EnergyBill).filter(
            or_(
                EnergyBill.status == BillStatus.MATERIALS_MISSING,
                EnergyBill.status == BillStatus.RETURNED,
            )
        ).order_by(EnergyBill.updated_at.desc()).all()
        return [self._format_bill(b) for b in bills]

    def _get_review_queue(self) -> List[Dict[str, Any]]:
        bills = self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.REVIEWED
        ).order_by(EnergyBill.updated_at.desc()).all()
        return [self._format_bill(b) for b in bills]

    def _get_final_queue(self) -> List[Dict[str, Any]]:
        bills = self.db.query(EnergyBill).filter(
            or_(
                EnergyBill.status == BillStatus.VISITED,
                EnergyBill.status == BillStatus.APPROVED,
                EnergyBill.status == BillStatus.OVERDUE,
            )
        ).order_by(EnergyBill.updated_at.desc()).all()
        return [self._format_bill(b) for b in bills]

    def _format_bill(self, bill: EnergyBill) -> Dict[str, Any]:
        return {
            "id": bill.id,
            "bill_no": bill.bill_no,
            "park_name": bill.park_name,
            "enterprise_name": bill.enterprise_name,
            "energy_type": bill.energy_type,
            "billing_period": bill.billing_period,
            "total_amount": bill.total_amount,
            "status": bill.status,
            "status_name": STATUS_NAMES.get(BillStatus(bill.status), bill.status),
            "current_handler": bill.current_handler,
            "assignee": bill.assignee,
            "is_overdue": bill.is_overdue,
            "has_conflict": bill.has_conflict,
            "due_date": bill.due_date,
            "created_at": bill.created_at,
            "updated_at": bill.updated_at,
        }

    def get_queue_statistics(self, role: Role, username: str) -> Dict[str, int]:
        stats = {}
        
        if role == Role.ENTERPRISE_CUSTOMER_SERVICE:
            stats["pending_assign"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.PENDING_ASSIGN
            ).count()
            stats["transferred"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.TRANSFERRED
            ).count()
            stats["visited"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.VISITED
            ).count()
            stats["my_in_process"] = self.db.query(EnergyBill).filter(
                EnergyBill.current_handler == username,
                EnergyBill.status.in_([BillStatus.IN_PROCESS, BillStatus.RECTIFIED]),
            ).count()
        
        elif role == Role.ENGINEERING_SUPERVISOR:
            stats["pending_assign"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.PENDING_ASSIGN
            ).count()
            stats["transferred"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.TRANSFERRED
            ).count()
            stats["visited"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.VISITED
            ).count()
            stats["materials_missing"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.MATERIALS_MISSING
            ).count()
            stats["my_processing"] = self.db.query(EnergyBill).filter(
                EnergyBill.current_handler == username,
                EnergyBill.status == BillStatus.IN_PROCESS,
            ).count()
        
        elif role == Role.PARK_MANAGER:
            stats["pending_assign"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.PENDING_ASSIGN
            ).count()
            stats["transferred"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.TRANSFERRED
            ).count()
            stats["visited"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.VISITED
            ).count()
            stats["reviewed"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.REVIEWED
            ).count()
            stats["approved"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.APPROVED
            ).count()
        
        stats["total"] = self.db.query(EnergyBill).count()
        stats["overdue"] = self.db.query(EnergyBill).filter(
            EnergyBill.is_overdue == True
        ).count()
        stats["conflict"] = self.db.query(EnergyBill).filter(
            EnergyBill.has_conflict == True
        ).count()
        
        return stats
