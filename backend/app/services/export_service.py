import os
import json
from typing import List, Optional, Dict, Any
from datetime import datetime
import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.constants import (
    BillStatus,
    STATUS_NAMES,
    EnergyType,
    ENERGY_TYPE_NAMES,
    ProcessModule,
    MODULE_NAMES,
    OperationType,
    OPERATION_NAMES,
    Role,
    ROLE_NAMES,
)
from app.models.energy_bill import EnergyBill
from app.models.audit_log import AuditLog
from app.schemas.common import FilterParams


class ExportService:
    def __init__(self, db: Session):
        self.db = db

    def export_bills_to_excel(
        self,
        filters: FilterParams,
        exporter: str,
        exporter_role: Role,
    ) -> Dict[str, Any]:
        query = self.db.query(EnergyBill)
        
        if filters.status:
            query = query.filter(EnergyBill.status == filters.status)
        if filters.energy_type:
            query = query.filter(EnergyBill.energy_type == filters.energy_type)
        if filters.park_name:
            query = query.filter(EnergyBill.park_name.like(f"%{filters.park_name}%"))
        if filters.enterprise_name:
            query = query.filter(EnergyBill.enterprise_name.like(f"%{filters.enterprise_name}%"))
        if filters.billing_period:
            query = query.filter(EnergyBill.billing_period == filters.billing_period)
        if filters.current_module:
            query = query.filter(EnergyBill.current_module == filters.current_module)
        if filters.bill_no:
            query = query.filter(EnergyBill.bill_no.like(f"%{filters.bill_no}%"))
        if filters.batch_no:
            query = query.filter(EnergyBill.batch_no == filters.batch_no)
        if filters.is_overdue is not None:
            query = query.filter(EnergyBill.is_overdue == filters.is_overdue)
        if filters.has_conflict is not None:
            query = query.filter(EnergyBill.has_conflict == filters.has_conflict)
        if filters.keyword:
            kw = f"%{filters.keyword}%"
            from sqlalchemy import or_
            query = query.filter(
                or_(
                    EnergyBill.bill_no.like(kw),
                    EnergyBill.enterprise_name.like(kw),
                    EnergyBill.park_name.like(kw),
                )
            )
        
        bills = query.order_by(EnergyBill.created_at.desc()).all()
        
        data_time = datetime.now()
        export_filename = f"能耗账单_{data_time.strftime('%Y%m%d%H%M%S')}.xlsx"
        export_path = os.path.join(settings.EXPORT_DIR, export_filename)
        
        os.makedirs(settings.EXPORT_DIR, exist_ok=True)
        
        data = []
        for bill in bills:
            data.append({
                "导出数据时间": data_time.strftime("%Y-%m-%d %H:%M:%S"),
                "账单编号": bill.bill_no,
                "批次号": bill.batch_no or "",
                "导入来源": bill.import_source or "",
                "园区名称": bill.park_name,
                "楼栋号": bill.building_no or "",
                "楼层": bill.floor_no or "",
                "房间号": bill.room_no or "",
                "企业名称": bill.enterprise_name,
                "能耗类型": ENERGY_TYPE_NAMES.get(EnergyType(bill.energy_type), bill.energy_type),
                "账期": bill.billing_period,
                "账单日期": bill.bill_date.strftime("%Y-%m-%d") if bill.bill_date else "",
                "缴费截止日期": bill.due_date.strftime("%Y-%m-%d") if bill.due_date else "",
                "上次读数": bill.last_reading,
                "本次读数": bill.current_reading,
                "用量": bill.consumption,
                "单价": bill.unit_price,
                "总金额": bill.total_amount,
                "违约金": bill.penalty_amount,
                "表号": bill.meter_no or "",
                "表位": bill.meter_location or "",
                "抄表员": bill.reader_name or "",
                "抄表日期": bill.reading_date.strftime("%Y-%m-%d") if bill.reading_date else "",
                "当前状态": STATUS_NAMES.get(BillStatus(bill.status), bill.status),
                "所属模块": MODULE_NAMES.get(ProcessModule(bill.current_module), bill.current_module),
                "当前处理人": bill.current_handler or "",
                "是否逾期": "是" if bill.is_overdue else "否",
                "是否冲突": "是" if bill.has_conflict else "否",
                "版本号": bill.version,
                "创建人": bill.created_by or "",
                "创建时间": bill.created_at.strftime("%Y-%m-%d %H:%M:%S") if bill.created_at else "",
                "更新人": bill.updated_by or "",
                "更新时间": bill.updated_at.strftime("%Y-%m-%d %H:%M:%S") if bill.updated_at else "",
                "处理意见": bill.processing_opinion or "",
                "审计备注": bill.audit_remark or "",
                "异常原因": bill.exception_reason or "",
            })
        
        df = pd.DataFrame(data)
        
        with pd.ExcelWriter(export_path, engine='openpyxl') as writer:
            df.to_excel(writer, sheet_name='能耗账单', index=False)
            
            summary = pd.DataFrame([{
                "导出时间": data_time.strftime("%Y-%m-%d %H:%M:%S"),
                "导出人": exporter,
                "筛选条件": self._format_filters(filters),
                "导出数量": len(bills),
                "总金额": sum(b.total_amount or 0 for b in bills),
            }])
            summary.to_excel(writer, sheet_name='导出说明', index=False)
        
        from app.services.audit_service import AuditService
        audit_service = AuditService(self.db)
        audit_service.log_operation(
            operation_type=OperationType.EXPORT,
            operator=exporter,
            operator_role=exporter_role,
            change_content=f"导出 {len(bills)} 条能耗账单，筛选条件：{self._format_filters(filters)}",
        )
        
        self.db.commit()
        
        return {
            "filename": export_filename,
            "download_url": f"/api/export/download/{export_filename}",
            "total_count": len(bills),
            "data_time": data_time,
            "filters": self._format_filters(filters),
            "exporter": exporter,
        }

    def _format_filters(self, filters: FilterParams) -> str:
        conditions = []
        if filters.status:
            conditions.append(f"状态={STATUS_NAMES.get(BillStatus(filters.status), filters.status)}")
        if filters.energy_type:
            conditions.append(f"能耗类型={ENERGY_TYPE_NAMES.get(EnergyType(filters.energy_type), filters.energy_type)}")
        if filters.park_name:
            conditions.append(f"园区={filters.park_name}")
        if filters.enterprise_name:
            conditions.append(f"企业={filters.enterprise_name}")
        if filters.billing_period:
            conditions.append(f"账期={filters.billing_period}")
        if filters.bill_no:
            conditions.append(f"账单编号={filters.bill_no}")
        if filters.batch_no:
            conditions.append(f"批次号={filters.batch_no}")
        if filters.is_overdue is not None:
            conditions.append(f"是否逾期={'是' if filters.is_overdue else '否'}")
        if filters.has_conflict is not None:
            conditions.append(f"是否冲突={'是' if filters.has_conflict else '否'}")
        if filters.keyword:
            conditions.append(f"关键词={filters.keyword}")
        
        return "; ".join(conditions) if conditions else "无筛选条件（全部）"

    @staticmethod
    def _parse_audit_date_range(
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ):
        start_dt = None
        end_dt = None
        if start_date:
            try:
                if isinstance(start_date, str):
                    if len(start_date) == 10:
                        start_dt = datetime.strptime(start_date, "%Y-%m-%d")
                    else:
                        start_dt = datetime.fromisoformat(start_date.replace("Z", "+00:00"))
                else:
                    from datetime import datetime as _dt
                    start_dt = _dt.combine(start_date, _dt.min.time())
            except (ValueError, TypeError):
                raise ValueError(f"开始日期格式无效: {start_date}，要求 YYYY-MM-DD")
        if end_date:
            try:
                if isinstance(end_date, str):
                    if len(end_date) == 10:
                        end_dt = datetime.strptime(end_date, "%Y-%m-%d").replace(
                            hour=23, minute=59, second=59, microsecond=999999
                        )
                    else:
                        end_dt = datetime.fromisoformat(end_date.replace("Z", "+00:00"))
                else:
                    from datetime import datetime as _dt
                    end_dt = _dt.combine(end_date, _dt.max.time())
            except (ValueError, TypeError):
                raise ValueError(f"结束日期格式无效: {end_date}，要求 YYYY-MM-DD")
        return start_dt, end_dt

    def export_audit_logs_to_excel(
        self,
        bill_id: Optional[int] = None,
        batch_no: Optional[str] = None,
        operator: Optional[str] = None,
        operation_type: Optional[str] = None,
        bill_no: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        exporter: str = "",
        exporter_role: Role = Role.PARK_MANAGER,
    ) -> Dict[str, Any]:
        query = self.db.query(AuditLog)
        
        if bill_id:
            query = query.filter(AuditLog.bill_id == bill_id)
        if batch_no:
            query = query.filter(AuditLog.batch_no == batch_no)
        if operator:
            query = query.filter(AuditLog.operator == operator)
        if operation_type:
            valid_types = [e.value for e in OperationType]
            if operation_type not in valid_types:
                raise ValueError(
                    f"操作类型无效: {operation_type}，允许值: {', '.join(valid_types)}"
                )
            query = query.filter(AuditLog.operation_type == operation_type)
        if bill_no:
            from app.models.energy_bill import EnergyBill
            query = query.join(EnergyBill, AuditLog.bill_id == EnergyBill.id).filter(
                EnergyBill.bill_no.like(f"%{bill_no}%")
            )
        
        start_dt, end_dt = self._parse_audit_date_range(start_date, end_date)
        if start_dt:
            query = query.filter(AuditLog.created_at >= start_dt)
        if end_dt:
            query = query.filter(AuditLog.created_at <= end_dt)
        
        logs = query.order_by(AuditLog.created_at.desc()).all()
        
        data_time = datetime.now()
        export_filename = f"审计日志_{data_time.strftime('%Y%m%d%H%M%S')}.xlsx"
        export_path = os.path.join(settings.EXPORT_DIR, export_filename)
        
        os.makedirs(settings.EXPORT_DIR, exist_ok=True)
        
        data = []
        for log in logs:
            data.append({
                "导出数据时间": data_time.strftime("%Y-%m-%d %H:%M:%S"),
                "日志ID": log.id,
                "账单ID": log.bill_id or "",
                "批次号": log.batch_no or "",
                "操作类型": OPERATION_NAMES.get(OperationType(log.operation_type), log.operation_type),
                "操作人": log.operator,
                "操作人角色": ROLE_NAMES.get(Role(log.operator_role), log.operator_role) if log.operator_role else "",
                "原状态": STATUS_NAMES.get(BillStatus(log.previous_status), log.previous_status) if log.previous_status else "",
                "新状态": STATUS_NAMES.get(BillStatus(log.current_status), log.current_status) if log.current_status else "",
                "原处理人": log.previous_handler or "",
                "新处理人": log.current_handler or "",
                "账单版本": log.bill_version or "",
                "变更内容": log.change_content or "",
                "失败原因": log.failure_reason or "",
                "审计备注": log.audit_remark or "",
                "IP地址": log.ip_address or "",
                "操作时间": log.created_at.strftime("%Y-%m-%d %H:%M:%S") if log.created_at else "",
            })
        
        df = pd.DataFrame(data)
        
        filters_str = self._format_audit_filters(bill_id, batch_no, operator, operation_type, bill_no, start_date, end_date)
        
        with pd.ExcelWriter(export_path, engine='openpyxl') as writer:
            df.to_excel(writer, sheet_name='审计日志', index=False)
            
            summary = pd.DataFrame([{
                "导出时间": data_time.strftime("%Y-%m-%d %H:%M:%S"),
                "导出人": exporter,
                "筛选条件": filters_str,
                "导出数量": len(logs),
            }])
            summary.to_excel(writer, sheet_name='导出说明', index=False)
        
        from app.services.audit_service import AuditService
        audit_service = AuditService(self.db)
        audit_service.log_operation(
            operation_type=OperationType.EXPORT,
            operator=exporter,
            operator_role=exporter_role,
            change_content=f"导出 {len(logs)} 条审计日志，筛选条件：{filters_str}",
        )
        
        self.db.commit()
        
        return {
            "filename": export_filename,
            "download_url": f"/api/export/download/{export_filename}",
            "total_count": len(logs),
            "data_time": data_time,
            "filters": filters_str,
            "exporter": exporter,
        }
    
    def _format_audit_filters(
        self,
        bill_id: Optional[int] = None,
        batch_no: Optional[str] = None,
        operator: Optional[str] = None,
        operation_type: Optional[str] = None,
        bill_no: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> str:
        conditions = []
        if bill_id:
            conditions.append(f"账单ID={bill_id}")
        if batch_no:
            conditions.append(f"批次号={batch_no}")
        if operator:
            conditions.append(f"操作人={operator}")
        if operation_type:
            conditions.append(f"操作类型={OPERATION_NAMES.get(OperationType(operation_type), operation_type)}")
        if bill_no:
            conditions.append(f"账单编号={bill_no}")
        if start_date:
            conditions.append(f"开始日期={start_date}")
        if end_date:
            conditions.append(f"结束日期={end_date}")
        return "; ".join(conditions) if conditions else "无筛选条件（全部）"
