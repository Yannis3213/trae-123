from typing import List, Dict, Optional, Tuple
from datetime import datetime, date
import hashlib
import os
import json
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
import pandas as pd

from app.config import settings
from app.models import VisitorAppointment, BatchImportRecord, VisitorLedger, ExceptionReason
from app.services.permissions import (
    AppointmentStatus, Role, Operation, ExceptionType, EvidenceType
)
from app.services.state_service import StateService


class BatchImportService:

    @staticmethod
    def generate_batch_no() -> str:
        timestamp = datetime.now().strftime("%Y%m%d%H%M%S")
        return f"BATCH{timestamp}"

    @staticmethod
    def generate_appointment_no(index: int = 0) -> str:
        timestamp = datetime.now().strftime("%Y%m%d%H%M%S")
        return f"VST{timestamp}{index:03d}"

    @staticmethod
    async def validate_import_data(
        row: Dict,
        row_index: int,
        existing_appointments: List[str]
    ) -> Tuple[bool, List[str], Dict]:
        errors = []
        warnings = []
        cleaned_data = {}

        required_fields = [
            "visitor_name", "visitor_phone", "host_department",
            "host_name", "host_phone", "visit_date",
            "visit_start_time", "visit_end_time", "visit_reason"
        ]

        for field in required_fields:
            if field not in row or pd.isna(row[field]) or str(row[field]).strip() == "":
                errors.append(f"第{row_index}行：缺少必填字段 {field}")

        if errors:
            return False, errors, {}

        cleaned_data["visitor_name"] = str(row["visitor_name"]).strip()
        cleaned_data["visitor_phone"] = str(row["visitor_phone"]).strip()
        cleaned_data["visitor_id_card"] = str(row.get("visitor_id_card", "")).strip() or None
        cleaned_data["visitor_company"] = str(row.get("visitor_company", "")).strip() or None
        cleaned_data["host_department"] = str(row["host_department"]).strip()
        cleaned_data["host_name"] = str(row["host_name"]).strip()
        cleaned_data["host_phone"] = str(row["host_phone"]).strip()

        try:
            visit_date_val = row["visit_date"]
            if isinstance(visit_date_val, str):
                cleaned_data["visit_date"] = datetime.strptime(visit_date_val, "%Y-%m-%d").date()
            else:
                cleaned_data["visit_date"] = pd.to_datetime(visit_date_val).date()
        except (ValueError, TypeError):
            errors.append(f"第{row_index}行：访问日期格式错误，应为YYYY-MM-DD")

        try:
            visit_start = str(row["visit_start_time"]).strip()
            if len(visit_start) == 5:
                visit_start += ":00"
            cleaned_data["visit_start_time"] = datetime.strptime(visit_start, "%H:%M:%S").time()
        except (ValueError, TypeError):
            errors.append(f"第{row_index}行：开始时间格式错误，应为HH:MM")

        try:
            visit_end = str(row["visit_end_time"]).strip()
            if len(visit_end) == 5:
                visit_end += ":00"
            cleaned_data["visit_end_time"] = datetime.strptime(visit_end, "%H:%M:%S").time()
        except (ValueError, TypeError):
            errors.append(f"第{row_index}行：结束时间格式错误，应为HH:MM")

        cleaned_data["visit_reason"] = str(row["visit_reason"]).strip()
        cleaned_data["visit_area"] = str(row.get("visit_area", "")).strip() or None
        cleaned_data["visitor_count"] = int(row.get("visitor_count", 1))
        cleaned_data["vehicle_info"] = str(row.get("vehicle_info", "")).strip() or None
        cleaned_data["carry_items"] = str(row.get("carry_items", "")).strip() or None

        duplicate_key = f"{cleaned_data['visitor_name']}_{cleaned_data['visit_date'].isoformat()}"
        if duplicate_key in existing_appointments:
            errors.append(f"第{row_index}行：该访客在同一天已有预约，重复回填")

        if len(cleaned_data["visitor_phone"]) not in [11, 13]:
            warnings.append(f"第{row_index}行：手机号格式可能不正确")

        if errors:
            return False, errors, {}

        return True, warnings, cleaned_data

    @staticmethod
    async def import_batch(
        db: AsyncSession,
        file_path: str,
        file_name: str,
        import_source: str,
        importer_id: int,
        importer_name: str,
        importer_role: str
    ) -> Dict:

        batch_no = BatchImportService.generate_batch_no()

        file_hash = ""
        if os.path.exists(file_path):
            with open(file_path, "rb") as f:
                file_hash = hashlib.md5(f.read()).hexdigest()

        existing_batch_query = select(BatchImportRecord).where(
            BatchImportRecord.file_hash == file_hash
        )
        existing_batch = await db.execute(existing_batch_query)
        if existing_batch.scalar_one_or_none():
            return {
                "success": False,
                "message": "该文件已导入过，禁止重复导入",
                "error_type": ExceptionType.DUPLICATE_SUBMISSION
            }

        existing_query = select(
            VisitorAppointment.visitor_name,
            VisitorAppointment.visit_date
        ).distinct()
        existing_result = await db.execute(existing_query)
        existing_appointments = [
            f"{row.visitor_name}_{row.visit_date.isoformat()}"
            for row in existing_result.all()
        ]

        try:
            if file_name.endswith(('.xlsx', '.xls')):
                df = pd.read_excel(file_path)
            elif file_name.endswith('.csv'):
                df = pd.read_csv(file_path)
            else:
                return {
                    "success": False,
                    "message": "不支持的文件格式，仅支持xlsx、xls、csv",
                    "error_type": ExceptionType.INVALID_DATA
                }
        except Exception as e:
            return {
                "success": False,
                "message": f"文件读取失败：{str(e)}",
                "error_type": ExceptionType.INVALID_DATA
            }

        column_mapping = {
            "访客姓名": "visitor_name",
            "访客电话": "visitor_phone",
            "访客身份证": "visitor_id_card",
            "访客单位": "visitor_company",
            "被访部门": "host_department",
            "被访人": "host_name",
            "被访人电话": "host_phone",
            "访问日期": "visit_date",
            "开始时间": "visit_start_time",
            "结束时间": "visit_end_time",
            "访问事由": "visit_reason",
            "访问区域": "visit_area",
            "访客人数": "visitor_count",
            "车辆信息": "vehicle_info",
            "携带物品": "carry_items"
        }

        df = df.rename(columns=column_mapping)

        total_count = len(df)
        success_count = 0
        failed_count = 0
        results = []
        created_appointments = []

        for idx, row in df.iterrows():
            row_num = idx + 2
            appointment_no = BatchImportService.generate_appointment_no(idx)

            is_valid, messages, cleaned_data = await BatchImportService.validate_import_data(
                row, row_num, existing_appointments
            )

            if not is_valid:
                failed_count += 1
                results.append({
                    "row": row_num,
                    "appointment_no": appointment_no,
                    "success": False,
                    "errors": messages,
                    "data": {}
                })
                continue

            try:
                appointment = VisitorAppointment(
                    appointment_no=appointment_no,
                    batch_no=batch_no,
                    import_source=import_source,
                    status=AppointmentStatus.DRAFT,
                    version=1,
                    created_by=importer_id,
                    **cleaned_data
                )
                db.add(appointment)
                await db.flush()

                ledger = VisitorLedger(
                    appointment_id=appointment.id,
                    appointment_no=appointment_no,
                    visitor_name=cleaned_data["visitor_name"],
                    visitor_phone=cleaned_data["visitor_phone"],
                    host_department=cleaned_data["host_department"],
                    visit_date=cleaned_data["visit_date"],
                    visit_start_time=cleaned_data["visit_start_time"],
                    visit_end_time=cleaned_data["visit_end_time"],
                    visit_reason=cleaned_data["visit_reason"],
                    final_status=AppointmentStatus.DRAFT,
                    reception_confirm_status="PENDING",
                    departure_archive_status="PENDING",
                    processing_result="已导入待提交",
                    batch_no=batch_no,
                    import_source=import_source,
                    created_at=datetime.now()
                )
                db.add(ledger)

                success_count += 1
                created_appointments.append(appointment_no)
                existing_appointments.append(
                    f"{cleaned_data['visitor_name']}_{cleaned_data['visit_date'].isoformat()}"
                )

                results.append({
                    "row": row_num,
                    "appointment_no": appointment_no,
                    "success": True,
                    "warnings": messages,
                    "data": {
                        "visitor_name": cleaned_data["visitor_name"],
                        "visit_date": cleaned_data["visit_date"].isoformat()
                    }
                })

            except Exception as e:
                failed_count += 1
                results.append({
                    "row": row_num,
                    "appointment_no": appointment_no,
                    "success": False,
                    "errors": [f"系统错误：{str(e)}"],
                    "data": {}
                })

        batch_record = BatchImportRecord(
            batch_no=batch_no,
            import_source=import_source,
            file_name=file_name,
            file_hash=file_hash,
            total_count=total_count,
            success_count=success_count,
            failed_count=failed_count,
            import_result={"results": results},
            importer_id=importer_id,
            importer_name=importer_name,
            importer_role=importer_role
        )
        db.add(batch_record)

        await db.commit()

        return {
            "success": True,
            "batch_no": batch_no,
            "total_count": total_count,
            "success_count": success_count,
            "failed_count": failed_count,
            "created_appointments": created_appointments,
            "results": results
        }

    @staticmethod
    async def batch_process(
        db: AsyncSession,
        appointment_ids: List[int],
        operation: str,
        target_status: str,
        handler_id: int,
        handler_role: str,
        handler_name: str,
        remark: str = None,
        evidence: Dict = None
    ) -> Dict:

        results = []
        success_count = 0
        failed_count = 0

        for apt_id in appointment_ids:
            query = select(VisitorAppointment).where(VisitorAppointment.id == apt_id)
            result = await db.execute(query)
            appointment = result.scalar_one_or_none()

            if not appointment:
                failed_count += 1
                results.append({
                    "appointment_id": apt_id,
                    "success": False,
                    "error": "预约记录不存在"
                })
                continue

            try:
                evidence_types = []
                if evidence and "evidence_types" in evidence:
                    evidence_types = evidence["evidence_types"]

                is_valid, error_msg, error_detail = await StateService.validate_transition(
                    db, appointment, target_status, handler_role, handler_id, evidence_types
                )

                if not is_valid:
                    failed_count += 1

                    failure_record = ProcessingRecord(
                        appointment_id=appointment.id,
                        operation=operation,
                        from_status=appointment.status,
                        to_status=target_status,
                        handler_id=handler_id,
                        handler_role=handler_role,
                        handler_name=handler_name,
                        remark=remark,
                        evidence=evidence or {},
                        version=appointment.version,
                        batch_no=getattr(appointment, 'batch_no', None),
                        import_source=getattr(appointment, 'import_source', None),
                        batch_diff=getattr(appointment, 'batch_diff', None),
                        failure_reason=error_msg,
                        is_batch=True
                    )
                    db.add(failure_record)

                    ledger_query = select(VisitorLedger).where(
                        VisitorLedger.appointment_id == appointment.id
                    )
                    ledger_result = await db.execute(ledger_query)
                    ledger = ledger_result.scalar_one_or_none()
                    if ledger:
                        ledger.failure_reason = error_msg
                        ledger.batch_diff = error_detail.get("batch_diff") if isinstance(error_detail, dict) else None

                    results.append({
                        "appointment_id": apt_id,
                        "appointment_no": appointment.appointment_no,
                        "visitor_name": appointment.visitor_name,
                        "success": False,
                        "error": error_msg,
                        "error_detail": error_detail,
                        "batch_no": getattr(appointment, 'batch_no', None),
                        "import_source": getattr(appointment, 'import_source', None)
                    })

                    exception = ExceptionReason(
                        appointment_id=appointment.id,
                        exception_type=error_detail.get("error_type", ExceptionType.INVALID_DATA) if error_detail else ExceptionType.INVALID_DATA,
                        reason=error_msg,
                        correction_advice=error_detail.get("correction_role", "") if error_detail else "",
                        reporter_id=handler_id,
                        reporter_name=handler_name,
                        reporter_role=handler_role
                    )
                    db.add(exception)
                    continue

                evidence_with_batch = dict(evidence or {})
                evidence_with_batch['is_batch'] = True
                appointment = await StateService.transition_state(
                    db, appointment, target_status, operation,
                    handler_id, handler_role, handler_name, remark, evidence_with_batch
                )

                ledger_query = select(VisitorLedger).where(
                    VisitorLedger.appointment_id == appointment.id
                )
                ledger_result = await db.execute(ledger_query)
                ledger = ledger_result.scalar_one_or_none()
                if ledger:
                    ledger.final_status = target_status
                    ledger.processing_result = AppointmentStatus.get_status_name(target_status)
                    if target_status == AppointmentStatus.RECEPTION_CONFIRMED:
                        ledger.reception_confirm_status = "CONFIRMED"
                    if target_status == AppointmentStatus.DEPARTURE_ARCHIVED:
                        ledger.departure_archive_status = "ARCHIVED"
                    if target_status in [AppointmentStatus.REJECTED, AppointmentStatus.CANCELLED, AppointmentStatus.OVERDUE]:
                        ledger.processing_result = AppointmentStatus.get_status_name(target_status)

                success_count += 1
                results.append({
                    "appointment_id": apt_id,
                    "appointment_no": appointment.appointment_no,
                    "visitor_name": appointment.visitor_name,
                    "success": True,
                    "new_status": target_status,
                    "new_status_name": AppointmentStatus.get_status_name(target_status)
                })

            except Exception as e:
                failed_count += 1
                results.append({
                    "appointment_id": apt_id,
                    "appointment_no": appointment.appointment_no,
                    "visitor_name": appointment.visitor_name,
                    "success": False,
                    "error": f"处理失败：{str(e)}"
                })

        await db.commit()

        return {
            "success": True,
            "total_count": len(appointment_ids),
            "success_count": success_count,
            "failed_count": failed_count,
            "results": results
        }
