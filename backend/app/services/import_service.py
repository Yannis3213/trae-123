import os
import json
from typing import List, Dict, Any, Tuple
from datetime import datetime
import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.constants import (
    Role,
    BillStatus,
    STATUS_NAMES,
    OperationType,
    ProcessModule,
    EnergyType,
)
from app.models.energy_bill import EnergyBill
from app.models.import_batch import ImportBatch
from app.models.offline_ledger import OfflineLedger
from app.schemas.energy_bill import EnergyBillCreate
from app.services.audit_service import AuditService
from app.services.bill_service import BillService


class ImportService:
    def __init__(self, db: Session):
        self.db = db
        self.audit_service = AuditService(db)
        self.bill_service = BillService(db)

    def import_bills_from_excel(
        self,
        file_path: str,
        file_name: str,
        import_source: str,
        importer: str,
        importer_role: Role,
    ) -> Dict[str, Any]:
        batch_no = f"IMP{datetime.utcnow().strftime('%Y%m%d%H%M%S')}"
        data_time = datetime.utcnow()
        
        try:
            df = pd.read_excel(file_path)
        except Exception as e:
            raise ValueError(f"读取Excel文件失败: {str(e)}")
        
        total_count = len(df)
        success_count = 0
        failed_count = 0
        conflict_count = 0
        error_details = []
        conflict_details = []
        imported_bills = []
        
        for idx, row in df.iterrows():
            try:
                row_result = self._process_import_row(
                    row,
                    idx + 2,
                    batch_no,
                    import_source,
                    importer,
                    data_time,
                )
                
                if row_result["success"]:
                    success_count += 1
                    imported_bills.append(row_result["bill"])
                elif row_result.get("is_conflict"):
                    conflict_count += 1
                    conflict_details.append(row_result["error"])
                    failed_count += 1
                else:
                    failed_count += 1
                    error_details.append(row_result["error"])
                
            except Exception as e:
                failed_count += 1
                error_details.append(f"第{idx + 2}行: {str(e)}")
        
        batch = ImportBatch(
            batch_no=batch_no,
            import_source=import_source,
            file_name=file_name,
            total_count=total_count,
            success_count=success_count,
            failed_count=failed_count,
            conflict_count=conflict_count,
            importer=importer,
            error_details=json.dumps(error_details, ensure_ascii=False) if error_details else None,
            conflict_details=json.dumps(conflict_details, ensure_ascii=False) if conflict_details else None,
            data_time=data_time,
        )
        
        self.db.add(batch)
        
        self.audit_service.log_operation(
            operation_type=OperationType.IMPORT,
            operator=importer,
            operator_role=importer_role,
            batch_no=batch_no,
            change_content=f"批量导入：共 {total_count} 条，成功 {success_count} 条，失败 {failed_count} 条，冲突 {conflict_count} 条",
        )
        
        self.db.commit()
        
        return {
            "batch_no": batch_no,
            "total_count": total_count,
            "success_count": success_count,
            "failed_count": failed_count,
            "conflict_count": conflict_count,
            "data_time": data_time,
            "error_details": error_details,
            "conflict_details": conflict_details,
            "imported_bills": imported_bills,
        }

    def _process_import_row(
        self,
        row: pd.Series,
        row_num: int,
        batch_no: str,
        import_source: str,
        importer: str,
        data_time: datetime,
    ) -> Dict[str, Any]:
        bill_no = self._get_row_value(row, ["账单编号", "bill_no", "单据号", "编号"])
        if not bill_no:
            return {
                "success": False,
                "error": f"第{row_num}行: 账单编号不能为空",
            }
        
        existing_bill = self.db.query(EnergyBill).filter(EnergyBill.bill_no == bill_no).first()
        if existing_bill:
            conflict_info = self._check_conflict(existing_bill, row)
            if conflict_info["has_conflict"]:
                self._create_offline_ledger(
                    row,
                    batch_no,
                    bill_no,
                    import_source,
                    data_time,
                    True,
                    conflict_info["diff_field"],
                    conflict_info["diff_value"],
                )
                
                existing_bill.has_conflict = True
                existing_bill.conflict_note = conflict_info["conflict_note"]
                
                return {
                    "success": False,
                    "is_conflict": True,
                    "error": f"第{row_num}行: 账单 {bill_no} 已存在且数据冲突: {conflict_info['conflict_note']}",
                }
            else:
                return {
                    "success": False,
                    "is_conflict": True,
                    "error": f"第{row_num}行: 账单 {bill_no} 已存在，重复导入已拦截",
                }
        
        try:
            bill_data = self._parse_row_to_bill_data(row, row_num, batch_no, import_source)
            bill_create = EnergyBillCreate(**bill_data)
            
            bill = EnergyBill(**bill_create.model_dump())
            bill.created_by = importer
            bill.status = BillStatus.PENDING_ASSIGN.value
            bill.current_module = ProcessModule.METER_READING.value
            bill.version = 1
            
            self.db.add(bill)
            self.db.flush()
            
            self._create_offline_ledger(
                row,
                batch_no,
                bill_no,
                import_source,
                data_time,
                False,
                None,
                None,
            )
            
            self.audit_service.log_operation(
                operation_type=OperationType.IMPORT,
                operator=importer,
                operator_role=Role.ENTERPRISE_CUSTOMER_SERVICE,
                bill_id=bill.id,
                batch_no=batch_no,
                current_status=BillStatus.PENDING_ASSIGN,
                bill_version=1,
                change_content=f"导入创建账单，金额：{bill.total_amount}",
            )
            
            return {
                "success": True,
                "bill": {
                    "id": bill.id,
                    "bill_no": bill.bill_no,
                    "enterprise_name": bill.enterprise_name,
                    "total_amount": bill.total_amount,
                },
            }
            
        except Exception as e:
            return {
                "success": False,
                "error": f"第{row_num}行: {str(e)}",
            }

    def _get_row_value(self, row: pd.Series, possible_names: List[str]):
        for name in possible_names:
            if name in row and pd.notna(row[name]):
                val = row[name]
                if isinstance(val, str):
                    val = val.strip()
                return val
        return None

    def _parse_row_to_bill_data(self, row: pd.Series, row_num: int, batch_no: str, import_source: str) -> Dict[str, Any]:
        bill_no = self._get_row_value(row, ["账单编号", "bill_no", "单据号", "编号"])
        if not bill_no:
            raise ValueError("账单编号不能为空")
        
        park_name = self._get_row_value(row, ["园区名称", "park_name", "园区"])
        if not park_name:
            raise ValueError("园区名称不能为空")
        
        enterprise_name = self._get_row_value(row, ["企业名称", "enterprise_name", "企业", "客户名称"])
        if not enterprise_name:
            raise ValueError("企业名称不能为空")
        
        energy_type = self._get_row_value(row, ["能耗类型", "energy_type", "类型", "费用类型"])
        if not energy_type:
            energy_type = EnergyType.ELECTRICITY.value
        
        billing_period = self._get_row_value(row, ["账期", "billing_period", "计费周期", "周期"])
        if not billing_period:
            raise ValueError("账期不能为空")
        
        total_amount = self._get_row_value(row, ["总金额", "total_amount", "金额", "费用"])
        if total_amount is None:
            total_amount = 0
        
        last_reading = self._get_row_value(row, ["上次读数", "last_reading", "上月读数"]) or 0
        current_reading = self._get_row_value(row, ["本次读数", "current_reading", "本月读数"]) or 0
        consumption = self._get_row_value(row, ["用量", "consumption", "使用量"]) or 0
        unit_price = self._get_row_value(row, ["单价", "unit_price", "价格"]) or 0
        
        if consumption == 0 and current_reading > last_reading:
            consumption = current_reading - last_reading
        
        if total_amount == 0 and consumption > 0 and unit_price > 0:
            total_amount = consumption * unit_price
        
        bill_date = self._get_row_value(row, ["账单日期", "bill_date", "出账日期"])
        if isinstance(bill_date, str) and bill_date:
            bill_date = pd.to_datetime(bill_date).to_pydatetime()
        
        due_date = self._get_row_value(row, ["截止日期", "due_date", "缴费截止", "最后期限"])
        if isinstance(due_date, str) and due_date:
            due_date = pd.to_datetime(due_date).to_pydatetime()
        
        reading_date = self._get_row_value(row, ["抄表日期", "reading_date", "读数日期"])
        if isinstance(reading_date, str) and reading_date:
            reading_date = pd.to_datetime(reading_date).to_pydatetime()
        
        return {
            "bill_no": str(bill_no),
            "batch_no": batch_no,
            "import_source": import_source,
            "park_name": str(park_name),
            "building_no": str(self._get_row_value(row, ["楼栋号", "building_no", "楼栋"]) or ""),
            "floor_no": str(self._get_row_value(row, ["楼层", "floor_no"]) or ""),
            "room_no": str(self._get_row_value(row, ["房间号", "room_no", "房号"]) or ""),
            "enterprise_name": str(enterprise_name),
            "energy_type": str(energy_type),
            "billing_period": str(billing_period),
            "bill_date": bill_date,
            "due_date": due_date,
            "last_reading": float(last_reading),
            "current_reading": float(current_reading),
            "consumption": float(consumption),
            "unit_price": float(unit_price),
            "total_amount": float(total_amount),
            "penalty_amount": float(self._get_row_value(row, ["违约金", "penalty_amount", "滞纳金"]) or 0),
            "meter_no": str(self._get_row_value(row, ["表号", "meter_no", "表编号"]) or ""),
            "meter_location": str(self._get_row_value(row, ["表位", "meter_location", "表位置"]) or ""),
            "reader_name": str(self._get_row_value(row, ["抄表员", "reader_name", "抄表人"]) or ""),
            "reading_date": reading_date,
        }

    def _check_conflict(self, existing_bill: EnergyBill, row: pd.Series) -> Dict[str, Any]:
        conflicts = []
        diff_fields = []
        diff_values = []
        
        new_amount = self._get_row_value(row, ["总金额", "total_amount", "金额", "费用"])
        if new_amount is not None and float(new_amount) != existing_bill.total_amount:
            conflicts.append(f"金额不一致：现有 {existing_bill.total_amount}，导入 {new_amount}")
            diff_fields.append("total_amount")
            diff_values.append(f"{existing_bill.total_amount} -> {new_amount}")
        
        new_reading = self._get_row_value(row, ["本次读数", "current_reading", "本月读数"])
        if new_reading is not None and float(new_reading) != existing_bill.current_reading:
            conflicts.append(f"当前读数不一致：现有 {existing_bill.current_reading}，导入 {new_reading}")
            diff_fields.append("current_reading")
            diff_values.append(f"{existing_bill.current_reading} -> {new_reading}")
        
        new_consumption = self._get_row_value(row, ["用量", "consumption", "使用量"])
        if new_consumption is not None and float(new_consumption) != existing_bill.consumption:
            conflicts.append(f"用量不一致：现有 {existing_bill.consumption}，导入 {new_consumption}")
            diff_fields.append("consumption")
            diff_values.append(f"{existing_bill.consumption} -> {new_consumption}")
        
        return {
            "has_conflict": len(conflicts) > 0,
            "conflict_note": "; ".join(conflicts),
            "diff_field": ",".join(diff_fields) if diff_fields else None,
            "diff_value": "; ".join(diff_values) if diff_values else None,
        }

    def _create_offline_ledger(
        self,
        row: pd.Series,
        batch_no: str,
        bill_no: str,
        import_source: str,
        data_time: datetime,
        has_diff: bool,
        diff_field: Optional[str],
        diff_value: Optional[str],
    ):
        ledger_no = f"LEDGER{batch_no[-12:]}{bill_no[-6:]}"
        
        ledger = OfflineLedger(
            ledger_no=ledger_no,
            batch_no=batch_no,
            bill_no=bill_no,
            park_name=self._get_row_value(row, ["园区名称", "park_name", "园区"]) or "",
            enterprise_name=self._get_row_value(row, ["企业名称", "enterprise_name", "企业"]) or "",
            energy_type=self._get_row_value(row, ["能耗类型", "energy_type", "类型"]) or "",
            billing_period=self._get_row_value(row, ["账期", "billing_period"]) or "",
            last_reading=float(self._get_row_value(row, ["上次读数", "last_reading"]) or 0),
            current_reading=float(self._get_row_value(row, ["本次读数", "current_reading"]) or 0),
            consumption=float(self._get_row_value(row, ["用量", "consumption"]) or 0),
            total_amount=float(self._get_row_value(row, ["总金额", "total_amount"]) or 0),
            source_type=import_source,
            source_note=f"来自Excel导入批次数 {batch_no}",
            has_diff=has_diff,
            diff_field=diff_field,
            diff_value=diff_value,
            data_time=data_time,
        )
        
        self.db.add(ledger)

    def get_import_batches(self, skip: int = 0, limit: int = 50) -> List[Dict[str, Any]]:
        batches = self.db.query(ImportBatch).order_by(ImportBatch.created_at.desc()).offset(skip).limit(limit).all()
        return [
            {
                "id": b.id,
                "batch_no": b.batch_no,
                "import_source": b.import_source,
                "file_name": b.file_name,
                "total_count": b.total_count,
                "success_count": b.success_count,
                "failed_count": b.failed_count,
                "conflict_count": b.conflict_count,
                "import_time": b.import_time,
                "importer": b.importer,
                "data_time": b.data_time,
            }
            for b in batches
        ]

    def get_offline_ledgers(
        self,
        batch_no: Optional[str] = None,
        bill_no: Optional[str] = None,
        has_diff: Optional[bool] = None,
        skip: int = 0,
        limit: int = 100,
    ) -> List[Dict[str, Any]]:
        query = self.db.query(OfflineLedger)
        
        if batch_no:
            query = query.filter(OfflineLedger.batch_no == batch_no)
        if bill_no:
            query = query.filter(OfflineLedger.bill_no == bill_no)
        if has_diff is not None:
            query = query.filter(OfflineLedger.has_diff == has_diff)
        
        ledgers = query.order_by(OfflineLedger.imported_at.desc()).offset(skip).limit(limit).all()
        
        return [
            {
                "id": l.id,
                "ledger_no": l.ledger_no,
                "batch_no": l.batch_no,
                "bill_no": l.bill_no,
                "park_name": l.park_name,
                "enterprise_name": l.enterprise_name,
                "energy_type": l.energy_type,
                "billing_period": l.billing_period,
                "consumption": l.consumption,
                "total_amount": l.total_amount,
                "source_type": l.source_type,
                "has_diff": l.has_diff,
                "diff_field": l.diff_field,
                "diff_value": l.diff_value,
                "imported_at": l.imported_at,
            }
            for l in ledgers
        ]
