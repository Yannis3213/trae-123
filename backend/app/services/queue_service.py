from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_

from app.core.constants import Role, BillStatus, STATUS_NAMES
from app.models.energy_bill import EnergyBill
from app.schemas.common import QueueStatistics, QueueTabItem


class QueueService:
    def __init__(self, db: Session):
        self.db = db

    def get_queue_for_role(
        self,
        role: Role,
        username: str,
        tab: Optional[str] = None,
        page: int = 1,
        page_size: int = 50,
    ) -> Dict[str, Any]:
        tabs = self._get_tabs_for_role(role, username)
        active_tab = tab or tabs[0]["tab_key"] if tabs else ""
        
        items = self._get_items_for_tab(role, username, active_tab)
        total = len(items)
        total_pages = (total + page_size - 1) // page_size
        start = (page - 1) * page_size
        paginated_items = items[start:start + page_size]
        
        statistics = self.get_queue_statistics(role, username)
        
        return {
            "items": paginated_items,
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "active_tab": active_tab,
            "tabs": [QueueTabItem(**t) for t in tabs],
            "statistics": QueueStatistics(**statistics),
        }

    def _get_tabs_for_role(self, role: Role, username: str) -> List[Dict[str, Any]]:
        if role == Role.ENTERPRISE_CUSTOMER_SERVICE:
            return [
                {
                    "tab_key": "pending_assign",
                    "tab_label": "待分派",
                    "count": self.db.query(EnergyBill).filter(
                        EnergyBill.status == BillStatus.PENDING_ASSIGN
                    ).count(),
                },
                {
                    "tab_key": "assigned",
                    "tab_label": "已分派(我)",
                    "count": self.db.query(EnergyBill).filter(
                        EnergyBill.status == BillStatus.ASSIGNED,
                        EnergyBill.assignee == username,
                    ).count(),
                },
                {
                    "tab_key": "in_process",
                    "tab_label": "处理中(我)",
                    "count": self.db.query(EnergyBill).filter(
                        or_(
                            EnergyBill.status == BillStatus.IN_PROCESS,
                            EnergyBill.status == BillStatus.RECTIFIED,
                        ),
                        EnergyBill.current_handler == username,
                    ).count(),
                },
            ]
        elif role == Role.ENGINEERING_SUPERVISOR:
            return [
                {
                    "tab_key": "transferred",
                    "tab_label": "已转办",
                    "count": self.db.query(EnergyBill).filter(
                        EnergyBill.status == BillStatus.TRANSFERRED
                    ).count(),
                },
                {
                    "tab_key": "in_process",
                    "tab_label": "处理中(我)",
                    "count": self.db.query(EnergyBill).filter(
                        EnergyBill.status == BillStatus.IN_PROCESS,
                        EnergyBill.current_handler == username,
                    ).count(),
                },
                {
                    "tab_key": "materials_missing",
                    "tab_label": "缺材料/退回",
                    "count": self.db.query(EnergyBill).filter(
                        or_(
                            EnergyBill.status == BillStatus.MATERIALS_MISSING,
                            EnergyBill.status == BillStatus.RETURNED,
                        )
                    ).count(),
                },
            ]
        elif role == Role.PARK_MANAGER:
            return [
                {
                    "tab_key": "reviewed",
                    "tab_label": "待复核",
                    "count": self.db.query(EnergyBill).filter(
                        EnergyBill.status == BillStatus.REVIEWED
                    ).count(),
                },
                {
                    "tab_key": "paid",
                    "tab_label": "待回访",
                    "count": self.db.query(EnergyBill).filter(
                        EnergyBill.status == BillStatus.PAID
                    ).count(),
                },
                {
                    "tab_key": "overdue",
                    "tab_label": "已逾期",
                    "count": self.db.query(EnergyBill).filter(
                        EnergyBill.is_overdue == True
                    ).count(),
                },
                {
                    "tab_key": "visited",
                    "tab_label": "已回访",
                    "count": self.db.query(EnergyBill).filter(
                        EnergyBill.status == BillStatus.VISITED
                    ).count(),
                },
            ]
        return []

    def _get_items_for_tab(self, role: Role, username: str, tab_key: str) -> List[Dict[str, Any]]:
        if role == Role.ENTERPRISE_CUSTOMER_SERVICE:
            if tab_key == "pending_assign":
                return self._format_list(self._get_initial_queue())
            elif tab_key == "assigned":
                return self._format_list(self._get_assigned_queue(username))
            elif tab_key == "in_process":
                return self._format_list(self._get_in_process_queue(username))
        elif role == Role.ENGINEERING_SUPERVISOR:
            if tab_key == "transferred":
                return self._format_list(self._get_transferred_queue())
            elif tab_key == "in_process":
                return self._format_list(self._get_mid_process_queue(username))
            elif tab_key == "materials_missing":
                return self._format_list(self._get_materials_queue())
        elif role == Role.PARK_MANAGER:
            if tab_key == "reviewed":
                return self._format_list(self._get_review_queue())
            elif tab_key == "paid":
                return self._format_list(self._get_paid_queue())
            elif tab_key == "overdue":
                return self._format_list(self._get_overdue_queue())
            elif tab_key == "visited":
                return self._format_list(self._get_visited_queue())
        return []

    def _format_list(self, bills: List[EnergyBill]) -> List[Dict[str, Any]]:
        return [self._format_bill(b) for b in bills]

    def _get_initial_queue(self) -> List[EnergyBill]:
        return self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.PENDING_ASSIGN
        ).order_by(EnergyBill.created_at.desc()).all()

    def _get_assigned_queue(self, username: str) -> List[EnergyBill]:
        return self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.ASSIGNED,
            EnergyBill.assignee == username,
        ).order_by(EnergyBill.assigned_at.desc()).all()

    def _get_in_process_queue(self, username: str) -> List[EnergyBill]:
        return self.db.query(EnergyBill).filter(
            or_(
                EnergyBill.status == BillStatus.IN_PROCESS,
                EnergyBill.status == BillStatus.RECTIFIED,
            ),
            EnergyBill.current_handler == username,
        ).order_by(EnergyBill.updated_at.desc()).all()

    def _get_transferred_queue(self) -> List[EnergyBill]:
        return self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.TRANSFERRED
        ).order_by(EnergyBill.updated_at.desc()).all()

    def _get_mid_process_queue(self, username: str) -> List[EnergyBill]:
        return self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.IN_PROCESS,
            EnergyBill.current_handler == username,
        ).order_by(EnergyBill.updated_at.desc()).all()

    def _get_materials_queue(self) -> List[EnergyBill]:
        return self.db.query(EnergyBill).filter(
            or_(
                EnergyBill.status == BillStatus.MATERIALS_MISSING,
                EnergyBill.status == BillStatus.RETURNED,
            )
        ).order_by(EnergyBill.updated_at.desc()).all()

    def _get_review_queue(self) -> List[EnergyBill]:
        return self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.REVIEWED
        ).order_by(EnergyBill.updated_at.desc()).all()

    def _get_paid_queue(self) -> List[EnergyBill]:
        return self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.PAID
        ).order_by(EnergyBill.updated_at.desc()).all()

    def _get_overdue_queue(self) -> List[EnergyBill]:
        return self.db.query(EnergyBill).filter(
            EnergyBill.is_overdue == True
        ).order_by(EnergyBill.due_date.asc()).all()

    def _get_visited_queue(self) -> List[EnergyBill]:
        return self.db.query(EnergyBill).filter(
            EnergyBill.status == BillStatus.VISITED
        ).order_by(EnergyBill.updated_at.desc()).all()

    def _format_bill(self, bill: EnergyBill) -> Dict[str, Any]:
        return {
            "id": bill.id,
            "bill_no": bill.bill_no,
            "park_name": bill.park_name,
            "building_no": bill.building_no,
            "floor_no": bill.floor_no,
            "room_no": bill.room_no,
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

    def get_queue_statistics(self, role: Role, username: str) -> Dict[str, Any]:
        stats = {
            "pending_assign": self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.PENDING_ASSIGN
            ).count(),
            "transferred": self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.TRANSFERRED
            ).count(),
            "visited": self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.VISITED
            ).count(),
            "overdue": self.db.query(EnergyBill).filter(
                EnergyBill.is_overdue == True
            ).count(),
            "conflict": self.db.query(EnergyBill).filter(
                EnergyBill.has_conflict == True
            ).count(),
            "total": self.db.query(EnergyBill).count(),
            "my_todo": 0,
            "my_processing": 0,
            "reviewed": 0,
            "approved": 0,
            "materials_missing": 0,
        }
        
        if role == Role.ENTERPRISE_CUSTOMER_SERVICE:
            stats["my_todo"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.ASSIGNED,
                EnergyBill.assignee == username,
            ).count()
            stats["my_processing"] = self.db.query(EnergyBill).filter(
                EnergyBill.current_handler == username,
                EnergyBill.status.in_([BillStatus.IN_PROCESS, BillStatus.RECTIFIED]),
            ).count()
        elif role == Role.ENGINEERING_SUPERVISOR:
            stats["my_processing"] = self.db.query(EnergyBill).filter(
                EnergyBill.current_handler == username,
                EnergyBill.status == BillStatus.IN_PROCESS,
            ).count()
            stats["materials_missing"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.MATERIALS_MISSING
            ).count()
        elif role == Role.PARK_MANAGER:
            stats["reviewed"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.REVIEWED
            ).count()
            stats["approved"] = self.db.query(EnergyBill).filter(
                EnergyBill.status == BillStatus.APPROVED
            ).count()
        
        return stats
