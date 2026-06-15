from typing import List, Optional, Dict, Any, Tuple
from datetime import datetime
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_

from app.core.constants import (
    Role,
    BillStatus,
    STATUS_NAMES,
    OperationType,
    ProcessModule,
    MODULE_NAMES,
    EnergyType,
    ENERGY_TYPE_NAMES,
)
from app.core.state_machine import StateMachine
from app.models.energy_bill import EnergyBill
from app.models.attachment import Attachment
from app.schemas.energy_bill import (
    EnergyBillCreate,
    EnergyBillUpdate,
    EnergyBillResponse,
    EnergyBillListResponse,
    EnergyBillProcessRequest,
    BatchProcessRequest,
    BatchProcessResult,
    BatchProcessItemResult,
)
from app.schemas.common import FilterParams, PaginationParams, AttachmentResponse
from app.services.audit_service import AuditService


class BillService:
    def __init__(self, db: Session):
        self.db = db
        self.audit_service = AuditService(db)

    def get_bill_list(
        self,
        filters: FilterParams,
        pagination: PaginationParams,
        role: Optional[Role] = None,
        username: Optional[str] = None,
    ) -> EnergyBillListResponse:
        query = self.db.query(EnergyBill)
        
        query = self._apply_filters(query, filters, role, username)
        
        total = query.count()
        total_pages = (total + pagination.page_size - 1) // pagination.page_size
        
        bills = query.order_by(EnergyBill.created_at.desc()) \
            .offset((pagination.page - 1) * pagination.page_size) \
            .limit(pagination.page_size) \
            .all()
        
        items = [self._format_bill_response(b) for b in bills]
        statistics = self._get_statistics(query)
        
        return EnergyBillListResponse(
            items=items,
            total=total,
            page=pagination.page,
            page_size=pagination.page_size,
            total_pages=total_pages,
            statistics=statistics,
        )

    def _apply_filters(self, query, filters: FilterParams, role: Optional[Role], username: Optional[str]):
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
        if filters.current_handler:
            query = query.filter(EnergyBill.current_handler == filters.current_handler)
        if filters.keyword:
            kw = f"%{filters.keyword}%"
            query = query.filter(
                or_(
                    EnergyBill.bill_no.like(kw),
                    EnergyBill.enterprise_name.like(kw),
                    EnergyBill.park_name.like(kw),
                    EnergyBill.meter_no.like(kw),
                )
            )
        if filters.start_date:
            query = query.filter(EnergyBill.created_at >= filters.start_date)
        if filters.end_date:
            query = query.filter(EnergyBill.created_at <= filters.end_date)
        
        if role and username:
            if role == Role.ENTERPRISE_CUSTOMER_SERVICE:
                pass
            elif role == Role.ENGINEERING_SUPERVISOR:
                pass
            elif role == Role.PARK_MANAGER:
                pass
        
        return query

    def _get_statistics(self, query) -> Dict[str, Any]:
        total = query.count()
        
        status_stats = {}
        for status in BillStatus:
            count = query.filter(EnergyBill.status == status.value).count()
            if count > 0:
                status_stats[status.value] = {
                    "name": STATUS_NAMES[status],
                    "count": count,
                }
        
        module_stats = {}
        for module in ProcessModule:
            count = query.filter(EnergyBill.current_module == module.value).count()
            module_stats[module.value] = {
                "name": MODULE_NAMES[module],
                "count": count,
            }
        
        total_amount = query.with_entities(EnergyBill.total_amount).all()
        total_sum = sum([a[0] or 0 for a in total_amount])
        
        return {
            "total_count": total,
            "total_amount": total_sum,
            "status_distribution": status_stats,
            "module_distribution": module_stats,
            "overdue_count": query.filter(EnergyBill.is_overdue == True).count(),
            "conflict_count": query.filter(EnergyBill.has_conflict == True).count(),
        }

    def get_bill_detail(self, bill_id: int) -> EnergyBillResponse:
        bill = self.db.query(EnergyBill).filter(EnergyBill.id == bill_id).first()
        if not bill:
            raise ValueError(f"能耗账单 {bill_id} 不存在")
        
        bill.is_overdue = StateMachine.check_overdue(bill)
        
        response = self._format_bill_response(bill)
        response.attachments = [
            AttachmentResponse.model_validate(a) for a in bill.attachments
        ]
        records_result = self.audit_service.get_processing_records(bill_id)
        logs_result = self.audit_service.get_audit_logs(bill_id=bill_id)
        response.processing_records = records_result["items"]
        response.audit_logs = logs_result["items"]
        
        return response

    def create_bill(self, bill_data: EnergyBillCreate, creator: str) -> EnergyBillResponse:
        existing = self.db.query(EnergyBill).filter(EnergyBill.bill_no == bill_data.bill_no).first()
        if existing:
            raise ValueError(f"账单编号 {bill_data.bill_no} 已存在，不允许重复创建")
        
        bill = EnergyBill(**bill_data.model_dump())
        bill.created_by = creator
        bill.status = BillStatus.PENDING_ASSIGN.value
        bill.current_module = ProcessModule.METER_READING.value
        bill.version = 1
        
        self.db.add(bill)
        self.db.flush()
        
        self.audit_service.log_operation(
            operation_type=OperationType.CREATE,
            operator=creator,
            operator_role=Role.ENTERPRISE_CUSTOMER_SERVICE,
            bill_id=bill.id,
            current_status=BillStatus.PENDING_ASSIGN,
            bill_version=1,
            change_content=f"创建能耗账单，金额：{bill.total_amount}",
        )
        
        self.db.commit()
        self.db.refresh(bill)
        
        return self._format_bill_response(bill)

    def update_bill(self, bill_id: int, bill_data: EnergyBillUpdate, operator: str, operator_role: Role) -> EnergyBillResponse:
        bill = self.db.query(EnergyBill).filter(EnergyBill.id == bill_id).first()
        if not bill:
            raise ValueError(f"能耗账单 {bill_id} 不存在")
        
        if bill_data.version and bill_data.version != bill.version:
            raise ValueError(f"版本冲突：当前版本 {bill.version}，提交版本 {bill_data.version}")
        
        update_data = bill_data.model_dump(exclude_unset=True)
        if "version" in update_data:
            del update_data["version"]
        
        previous_status = BillStatus(bill.status)
        
        for key, value in update_data.items():
            setattr(bill, key, value)
        
        bill.version += 1
        bill.updated_by = operator
        bill.updated_at = datetime.utcnow()
        
        self.audit_service.log_operation(
            operation_type=OperationType.UPDATE,
            operator=operator,
            operator_role=operator_role,
            bill_id=bill.id,
            previous_status=previous_status,
            current_status=BillStatus(bill.status),
            bill_version=bill.version,
            change_content=f"更新账单信息：{', '.join(update_data.keys())}",
        )
        
        self.db.commit()
        self.db.refresh(bill)
        
        return self._format_bill_response(bill)

    def process_bill(
        self,
        request: EnergyBillProcessRequest,
        operator: str,
        operator_role: Role,
    ) -> Tuple[EnergyBillResponse, Dict[str, Any]]:
        bill = self.db.query(EnergyBill).filter(EnergyBill.id == request.bill_id).first()
        if not bill:
            raise ValueError(f"能耗账单 {request.bill_id} 不存在")
        
        current_status = BillStatus(bill.status)
        target_status = BillStatus(request.target_status)
        previous_status = current_status
        
        can_transition, error_msg = StateMachine.can_transition(
            operator_role,
            current_status,
            target_status,
            current_handler=bill.current_handler,
            operator=operator,
        )
        if not can_transition:
            raise ValueError(error_msg)
        
        version_valid, version_msg = StateMachine.validate_version(bill, request.bill_version)
        if not version_valid:
            raise ValueError(version_msg)
        
        evidence_valid, evidence_msg = StateMachine.validate_evidence(
            target_status,
            request.evidence,
        )
        if not evidence_valid:
            raise ValueError(evidence_msg)
        
        previous_handler = bill.current_handler
        new_handler = request.transfer_to or operator
        
        bill.previous_status = current_status.value
        bill.status = target_status.value
        bill.current_handler = new_handler
        bill.current_module = StateMachine.determine_next_module(target_status).value
        bill.version += 1
        bill.processed_at = datetime.utcnow()
        bill.updated_by = operator
        bill.updated_at = datetime.utcnow()
        bill.processing_opinion = request.processing_opinion
        bill.audit_remark = request.audit_remark
        bill.exception_reason = request.exception_reason
        
        if target_status == BillStatus.ASSIGNED:
            bill.assignee = new_handler
            bill.assigned_at = datetime.utcnow()
            operation_type = OperationType.ASSIGN
        elif target_status == BillStatus.TRANSFERRED:
            operation_type = OperationType.TRANSFER
        elif target_status == BillStatus.RETURNED:
            operation_type = OperationType.RETURN
        elif target_status == BillStatus.RECTIFIED:
            operation_type = OperationType.RECTIFY
        elif target_status == BillStatus.REVIEWED:
            operation_type = OperationType.REVIEW
        elif target_status == BillStatus.VISITED:
            operation_type = OperationType.VISIT
        elif target_status == BillStatus.APPROVED:
            operation_type = OperationType.APPROVE
        elif target_status == BillStatus.REJECTED:
            operation_type = OperationType.REJECT
        elif target_status == BillStatus.PAID:
            operation_type = OperationType.PAY
        else:
            operation_type = OperationType.PROCESS
        
        self.audit_service.create_processing_record(
            bill_id=bill.id,
            operation_type=operation_type,
            operator=operator,
            operator_role=operator_role,
            previous_status=previous_status,
            current_status=target_status,
            processing_opinion=request.processing_opinion,
            audit_remark=request.audit_remark,
            exception_reason=request.exception_reason,
            deadline=request.deadline,
            responsible_person=request.responsible_person,
        )
        
        self.audit_service.log_operation(
            operation_type=operation_type,
            operator=operator,
            operator_role=operator_role,
            bill_id=bill.id,
            previous_status=previous_status,
            current_status=target_status,
            previous_handler=previous_handler,
            current_handler=new_handler,
            bill_version=bill.version,
            change_content=f"{request.processing_opinion}",
            failure_reason=request.exception_reason,
            audit_remark=request.audit_remark,
        )
        
        self.db.commit()
        self.db.refresh(bill)
        
        result = {
            "success": True,
            "bill_id": bill.id,
            "bill_no": bill.bill_no,
            "previous_status": previous_status.value,
            "previous_status_name": STATUS_NAMES[previous_status],
            "current_status": target_status.value,
            "current_status_name": STATUS_NAMES[target_status],
            "new_handler": new_handler,
            "new_version": bill.version,
        }
        
        return self._format_bill_response(bill), result

    def batch_process(
        self,
        request: BatchProcessRequest,
        operator: str,
        operator_role: Role,
    ) -> BatchProcessResult:
        batch_no = f"BATCH{datetime.utcnow().strftime('%Y%m%d%H%M%S')}"
        results = []
        success_count = 0
        failed_count = 0
        
        for item in request.items:
            try:
                process_request = EnergyBillProcessRequest(
                    bill_id=item.bill_id,
                    target_status=item.target_status,
                    bill_version=item.bill_version,
                    responsible_person=request.responsible_person,
                    deadline=request.deadline,
                    processing_opinion=request.processing_opinion,
                    audit_remark=request.audit_remark,
                    evidence=item.evidence,
                )
                
                _, process_result = self.process_bill(
                    process_request,
                    operator,
                    operator_role,
                )
                
                results.append(BatchProcessItemResult(
                    bill_id=item.bill_id,
                    bill_no=item.bill_no,
                    success=True,
                    previous_status=process_result["previous_status"],
                    current_status=process_result["current_status"],
                ))
                success_count += 1
                
            except Exception as e:
                error_code = self._get_error_code(str(e))
                results.append(BatchProcessItemResult(
                    bill_id=item.bill_id,
                    bill_no=item.bill_no,
                    success=False,
                    reason=str(e),
                    error_code=error_code,
                ))
                failed_count += 1
                
                import json
                retry_snapshot = json.dumps({
                    "bill_version": item.bill_version,
                    "target_status": item.target_status,
                    "evidence": item.evidence or {},
                    "responsible_person": request.responsible_person,
                    "deadline": str(request.deadline) if request.deadline else None,
                    "processing_opinion": request.processing_opinion,
                    "audit_remark": request.audit_remark,
                }, ensure_ascii=False)
                
                self.audit_service.log_operation(
                    operation_type=OperationType.BATCH_PROCESS,
                    operator=operator,
                    operator_role=operator_role,
                    bill_id=item.bill_id,
                    batch_no=batch_no,
                    current_status=BillStatus(item.target_status) if item.target_status else None,
                    bill_version=item.bill_version,
                    change_content=retry_snapshot,
                    failure_reason=str(e),
                )
        
        self.audit_service.log_operation(
            operation_type=OperationType.BATCH_PROCESS,
            operator=operator,
            operator_role=operator_role,
            batch_no=batch_no,
            change_content=f"批量处理：成功 {success_count} 条，失败 {failed_count} 条，处理意见：{request.processing_opinion}",
        )
        
        self.db.commit()
        
        return BatchProcessResult(
            batch_no=batch_no,
            total_count=len(request.items),
            success_count=success_count,
            failed_count=failed_count,
            items=results,
            process_time=datetime.utcnow(),
            operator=operator,
        )

    def _get_error_code(self, error_msg: str) -> str:
        if "版本冲突" in error_msg:
            return "VERSION_CONFLICT"
        elif "无权处理" in error_msg or "权限" in error_msg:
            return "PERMISSION_DENIED"
        elif "状态" in error_msg and "变更" in error_msg:
            return "STATUS_TRANSITION_INVALID"
        elif "证据" in error_msg or "缺少" in error_msg:
            return "EVIDENCE_MISSING"
        elif "不存在" in error_msg:
            return "NOT_FOUND"
        else:
            return "UNKNOWN_ERROR"

    def _format_bill_response(self, bill: EnergyBill) -> EnergyBillResponse:
        return EnergyBillResponse(
            id=bill.id,
            bill_no=bill.bill_no,
            batch_no=bill.batch_no,
            import_source=bill.import_source,
            park_name=bill.park_name,
            building_no=bill.building_no,
            floor_no=bill.floor_no,
            room_no=bill.room_no,
            enterprise_name=bill.enterprise_name,
            energy_type=bill.energy_type,
            energy_type_name=ENERGY_TYPE_NAMES.get(EnergyType(bill.energy_type), bill.energy_type),
            billing_period=bill.billing_period,
            bill_date=bill.bill_date,
            due_date=bill.due_date,
            last_reading=bill.last_reading,
            current_reading=bill.current_reading,
            consumption=bill.consumption,
            unit_price=bill.unit_price,
            total_amount=bill.total_amount,
            penalty_amount=bill.penalty_amount,
            paid_amount=bill.paid_amount,
            meter_no=bill.meter_no,
            meter_location=bill.meter_location,
            reader_name=bill.reader_name,
            reading_date=bill.reading_date,
            status=bill.status,
            status_name=STATUS_NAMES.get(BillStatus(bill.status), bill.status),
            current_module=bill.current_module,
            current_module_name=MODULE_NAMES.get(ProcessModule(bill.current_module), bill.current_module),
            current_handler=bill.current_handler,
            assignee=bill.assignee,
            assigned_at=bill.assigned_at,
            processed_at=bill.processed_at,
            version=bill.version,
            is_overdue=StateMachine.check_overdue(bill),
            has_conflict=bill.has_conflict,
            conflict_note=bill.conflict_note,
            processing_opinion=bill.processing_opinion,
            audit_remark=bill.audit_remark,
            exception_reason=bill.exception_reason,
            created_by=bill.created_by,
            created_at=bill.created_at,
            updated_at=bill.updated_at,
            updated_by=bill.updated_by,
            attachments=[],
            processing_records=[],
            audit_logs=[],
        )

    def retry_failed_bills(
        self,
        bill_ids: List[int],
        operator: str,
        operator_role: Role,
    ) -> BatchProcessResult:
        from app.models.audit_log import AuditLog
        import json
        
        batch_no = f"RETRY{datetime.utcnow().strftime('%Y%m%d%H%M%S')}"
        results = []
        success_count = 0
        failed_count = 0
        replay_details: List[Dict[str, Any]] = []
        
        for bill_id in bill_ids:
            bill_no = "UNKNOWN"
            retry_version: Optional[int] = None
            retry_target_status: Optional[BillStatus] = None
            retry_evidence: Optional[Dict[str, Any]] = None
            retry_responsible: Optional[str] = None
            retry_deadline: Optional[Any] = None
            retry_opinion: str = "重试处理"
            retry_audit_remark: Optional[str] = None
            original_snapshot: Optional[Dict[str, Any]] = None
            
            try:
                bill = self.db.query(EnergyBill).filter(EnergyBill.id == bill_id).first()
                if not bill:
                    detail = {
                        "bill_id": bill_id,
                        "bill_no": "UNKNOWN",
                        "success": False,
                        "reason": "账单不存在",
                        "error_code": "NOT_FOUND",
                    }
                    replay_details.append(detail)
                    results.append(BatchProcessItemResult(**detail))
                    failed_count += 1
                    self.audit_service.log_operation(
                        operation_type=OperationType.BATCH_PROCESS,
                        operator=operator,
                        operator_role=operator_role,
                        bill_id=bill_id,
                        batch_no=batch_no,
                        change_content=json.dumps({
                            "phase": "retry_replay",
                            "original_snapshot": None,
                            "replay_params": None,
                            "result": "failed",
                        }, ensure_ascii=False),
                        failure_reason="账单不存在",
                    )
                    continue
                
                bill_no = bill.bill_no
                
                last_failed_audit = self.db.query(AuditLog).filter(
                    AuditLog.bill_id == bill_id,
                    AuditLog.operation_type == OperationType.BATCH_PROCESS.value,
                    AuditLog.failure_reason.isnot(None),
                ).order_by(AuditLog.created_at.desc()).first()
                
                if last_failed_audit:
                    retry_version = last_failed_audit.bill_version
                    if last_failed_audit.current_status:
                        try:
                            retry_target_status = BillStatus(last_failed_audit.current_status)
                        except (ValueError, KeyError):
                            retry_target_status = None
                    
                    if last_failed_audit.change_content and last_failed_audit.change_content.startswith("{"):
                        try:
                            snapshot = json.loads(last_failed_audit.change_content)
                            original_snapshot = snapshot
                            if snapshot.get("bill_version") is not None:
                                retry_version = snapshot["bill_version"]
                            if snapshot.get("target_status"):
                                try:
                                    retry_target_status = BillStatus(snapshot["target_status"])
                                except (ValueError, KeyError):
                                    pass
                            retry_evidence = snapshot.get("evidence") or None
                            retry_responsible = snapshot.get("responsible_person") or None
                            if snapshot.get("deadline"):
                                retry_deadline = snapshot["deadline"]
                            if snapshot.get("processing_opinion"):
                                retry_opinion = snapshot["processing_opinion"]
                            retry_audit_remark = snapshot.get("audit_remark") or None
                        except (json.JSONDecodeError, TypeError):
                            pass
                
                if retry_version is None:
                    retry_version = bill.version
                
                if bill.status not in [BillStatus.RETURNED.value, BillStatus.MATERIALS_MISSING.value]:
                    detail = {
                        "bill_id": bill_id,
                        "bill_no": bill.bill_no,
                        "success": False,
                        "reason": f"当前状态 {bill.status} 不允许重试",
                        "error_code": "STATUS_INVALID",
                    }
                    replay_details.append(detail)
                    results.append(BatchProcessItemResult(**detail))
                    failed_count += 1
                    self.audit_service.log_operation(
                        operation_type=OperationType.BATCH_PROCESS,
                        operator=operator,
                        operator_role=operator_role,
                        bill_id=bill_id,
                        batch_no=batch_no,
                        previous_status=BillStatus(bill.status),
                        bill_version=retry_version,
                        change_content=json.dumps({
                            "phase": "retry_replay",
                            "original_snapshot": original_snapshot,
                            "replay_params": {
                                "bill_version": retry_version,
                                "target_status": retry_target_status.value if retry_target_status else "default",
                                "evidence": retry_evidence,
                            },
                            "result": "failed",
                        }, ensure_ascii=False),
                        failure_reason=f"当前状态 {bill.status} 不允许重试",
                    )
                    continue
                
                if not retry_target_status:
                    retry_target_status = (
                        BillStatus.RECTIFIED
                        if bill.status == BillStatus.MATERIALS_MISSING.value
                        else BillStatus.IN_PROCESS
                    )
                
                if not retry_responsible:
                    retry_responsible = operator
                if not retry_deadline:
                    retry_deadline = datetime.utcnow()
                elif isinstance(retry_deadline, str):
                    try:
                        retry_deadline = datetime.fromisoformat(retry_deadline.replace("Z", "+00:00"))
                    except (ValueError, TypeError):
                        retry_deadline = datetime.utcnow()
                
                process_request = EnergyBillProcessRequest(
                    bill_id=bill_id,
                    target_status=retry_target_status.value,
                    bill_version=retry_version,
                    responsible_person=retry_responsible,
                    deadline=retry_deadline,
                    processing_opinion=retry_opinion,
                    audit_remark=retry_audit_remark,
                    evidence=retry_evidence,
                )
                
                _, process_result = self.process_bill(
                    process_request,
                    operator,
                    operator_role,
                )
                
                detail = {
                    "bill_id": bill_id,
                    "bill_no": bill.bill_no,
                    "success": True,
                    "previous_status": bill.status,
                    "current_status": retry_target_status.value,
                }
                replay_details.append(detail)
                results.append(BatchProcessItemResult(**detail))
                success_count += 1
                
                self.audit_service.log_operation(
                    operation_type=OperationType.BATCH_PROCESS,
                    operator=operator,
                    operator_role=operator_role,
                    bill_id=bill_id,
                    batch_no=batch_no,
                    previous_status=BillStatus(bill.status),
                    current_status=retry_target_status,
                    bill_version=retry_version,
                    change_content=json.dumps({
                        "phase": "retry_replay",
                        "original_snapshot": original_snapshot,
                        "replay_params": {
                            "bill_version": retry_version,
                            "target_status": retry_target_status.value,
                            "evidence": retry_evidence,
                            "responsible_person": retry_responsible,
                            "deadline": str(retry_deadline),
                            "processing_opinion": retry_opinion,
                            "audit_remark": retry_audit_remark,
                        },
                        "result": "success",
                    }, ensure_ascii=False),
                )
                
            except Exception as e:
                detail = {
                    "bill_id": bill_id,
                    "bill_no": bill_no,
                    "success": False,
                    "reason": str(e),
                    "error_code": self._get_error_code(str(e)),
                }
                replay_details.append(detail)
                results.append(BatchProcessItemResult(**detail))
                failed_count += 1
                self.audit_service.log_operation(
                    operation_type=OperationType.BATCH_PROCESS,
                    operator=operator,
                    operator_role=operator_role,
                    bill_id=bill_id,
                    batch_no=batch_no,
                    current_status=retry_target_status,
                    bill_version=retry_version,
                    change_content=json.dumps({
                        "phase": "retry_replay",
                        "original_snapshot": original_snapshot,
                        "replay_params": {
                            "bill_version": retry_version,
                            "target_status": retry_target_status.value if retry_target_status else "default",
                            "evidence": retry_evidence,
                        },
                        "result": "failed",
                    }, ensure_ascii=False),
                    failure_reason=str(e),
                )
        
        self.audit_service.log_operation(
            operation_type=OperationType.BATCH_PROCESS,
            operator=operator,
            operator_role=operator_role,
            batch_no=batch_no,
            change_content=json.dumps({
                "phase": "retry_summary",
                "total_count": len(bill_ids),
                "success_count": success_count,
                "failed_count": failed_count,
                "items": replay_details,
            }, ensure_ascii=False),
        )
        
        self.db.commit()
        
        return BatchProcessResult(
            batch_no=batch_no,
            total_count=len(bill_ids),
            success_count=success_count,
            failed_count=failed_count,
            items=results,
            process_time=datetime.utcnow(),
            operator=operator,
        )
