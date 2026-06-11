from datetime import datetime, date, timedelta
from typing import Optional, Tuple, List, Dict, Any
from sqlalchemy import select, and_, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models import Inspection, ProcessingRecord, AuditNote, Attachment, ExceptionReason
from app.schemas import (
    InspectionCreate,
    InspectionUpdate,
    VerifyRequest,
    ReviewRequest,
    ReturnRequest,
    BatchResultItem,
)


class InspectionService:
    WARNING_DAYS = 3

    STATUS_DRAFT = "draft"
    STATUS_PENDING_VERIFY = "pending_verify"
    STATUS_VERIFYING = "verifying"
    STATUS_PENDING_REVIEW = "pending_review"
    STATUS_ARCHIVED = "archived"
    STATUS_RETURNED = "returned"

    RESULT_NORMAL = "normal"
    RESULT_LACK_FEED = "lack_feed"
    RESULT_OVERDUE = "overdue"
    RESULT_RETURNED = "returned"

    WARNING_NORMAL = "正常"
    WARNING_APPROACHING = "临期"
    WARNING_OVERDUE = "逾期"

    ROLE_FEEDER = "饲养员"
    ROLE_VET_SUPERVISOR = "兽医主管"
    ROLE_FARM_MANAGER = "场长"

    EVIDENCE_VERIFY = "verify_evidence"
    EVIDENCE_REVIEW = "review_evidence"

    def __init__(self, db: AsyncSession):
        self.db = db

    @classmethod
    def calculate_warning_status(cls, due_date: date, status: str) -> str:
        if status in [cls.STATUS_ARCHIVED, cls.STATUS_RETURNED]:
            return cls.WARNING_NORMAL

        today = date.today()
        days_left = (due_date - today).days

        if days_left < 0:
            return cls.WARNING_OVERDUE
        elif days_left <= cls.WARNING_DAYS:
            return cls.WARNING_APPROACHING
        else:
            return cls.WARNING_NORMAL

    @classmethod
    def calculate_remaining_days(cls, due_date: date, status: str) -> int:
        if status in [cls.STATUS_ARCHIVED, cls.STATUS_RETURNED]:
            return 0
        today = date.today()
        return (due_date - today).days

    @classmethod
    def get_inspector_name(cls, inspection: Inspection) -> Optional[str]:
        return inspection.vet_supervisor_name

    def get_attachments_count(self, inspection: Inspection) -> int:
        return len(inspection.attachments) if inspection.attachments else 0

    async def has_evidence_attachment(self, inspection_id: int, evidence_type: str) -> bool:
        result = await self.db.execute(
            select(Attachment).where(
                and_(
                    Attachment.inspection_id == inspection_id,
                    Attachment.evidence_type == evidence_type,
                )
            )
        )
        return result.scalar_one_or_none() is not None

    @classmethod
    def calculate_timeout_responsible(cls, inspection: Inspection) -> Optional[Dict[str, Any]]:
        if inspection.status in [cls.STATUS_ARCHIVED, cls.STATUS_DRAFT]:
            return None

        today = date.today()
        if today <= inspection.due_date:
            return None

        timeout_days = (today - inspection.due_date).days

        if inspection.status == cls.STATUS_PENDING_VERIFY:
            return {
                "role": cls.ROLE_VET_SUPERVISOR,
                "user_id": inspection.vet_supervisor_id,
                "user_name": inspection.vet_supervisor_name,
                "timeout_days": timeout_days,
                "stage": "核验阶段"
            }
        elif inspection.status in [cls.STATUS_VERIFYING, cls.STATUS_PENDING_REVIEW]:
            return {
                "role": cls.ROLE_FARM_MANAGER,
                "user_id": inspection.farm_manager_id,
                "user_name": inspection.farm_manager_name,
                "timeout_days": timeout_days,
                "stage": "复核阶段"
            }
        return None

    @classmethod
    def validate_state_transition(
        cls,
        current_status: str,
        target_status: str,
        user_role: str
    ) -> Tuple[bool, Optional[str]]:
        transitions = {
            cls.STATUS_DRAFT: {
                cls.STATUS_PENDING_VERIFY: [cls.ROLE_FEEDER],
                cls.STATUS_DRAFT: [cls.ROLE_FEEDER],
            },
            cls.STATUS_PENDING_VERIFY: {
                cls.STATUS_VERIFYING: [cls.ROLE_VET_SUPERVISOR],
                cls.STATUS_DRAFT: [cls.ROLE_VET_SUPERVISOR, cls.ROLE_FARM_MANAGER],
            },
            cls.STATUS_VERIFYING: {
                cls.STATUS_PENDING_REVIEW: [cls.ROLE_VET_SUPERVISOR],
                cls.STATUS_DRAFT: [cls.ROLE_VET_SUPERVISOR, cls.ROLE_FARM_MANAGER],
            },
            cls.STATUS_PENDING_REVIEW: {
                cls.STATUS_ARCHIVED: [cls.ROLE_FARM_MANAGER],
                cls.STATUS_DRAFT: [cls.ROLE_FARM_MANAGER],
                cls.STATUS_RETURNED: [cls.ROLE_FARM_MANAGER],
            },
            cls.STATUS_ARCHIVED: {},
            cls.STATUS_RETURNED: {
                cls.STATUS_DRAFT: [cls.ROLE_FEEDER],
            },
        }

        if current_status not in transitions:
            return False, f"无效的当前状态: {current_status}"

        allowed_targets = transitions[current_status]
        if target_status not in allowed_targets:
            return False, f"不允许从 {current_status} 转换到 {target_status}"

        allowed_roles = allowed_targets[target_status]
        if user_role not in allowed_roles:
            return False, f"角色 {user_role} 无权执行此状态转换"

        return True, None

    @classmethod
    def validate_handler(
        cls,
        inspection: Inspection,
        user_id: int,
        user_role: str
    ) -> Tuple[bool, Optional[str]]:
        status_handlers = {
            cls.STATUS_DRAFT: ("feeder_id", cls.ROLE_FEEDER),
            cls.STATUS_PENDING_VERIFY: ("vet_supervisor_id", cls.ROLE_VET_SUPERVISOR),
            cls.STATUS_VERIFYING: ("vet_supervisor_id", cls.ROLE_VET_SUPERVISOR),
            cls.STATUS_PENDING_REVIEW: ("farm_manager_id", cls.ROLE_FARM_MANAGER),
            cls.STATUS_RETURNED: ("feeder_id", cls.ROLE_FEEDER),
        }

        if inspection.status not in status_handlers:
            return True, None

        handler_field, required_role = status_handlers[inspection.status]
        expected_handler_id = getattr(inspection, handler_field)

        if user_role != required_role:
            return False, f"越权操作：需要 {required_role} 角色"

        if expected_handler_id and expected_handler_id != user_id:
            return False, f"越权操作：非当前处理人"

        return True, None

    async def get_by_id(self, inspection_id: int) -> Optional[Inspection]:
        result = await self.db.execute(
            select(Inspection)
            .options(
                joinedload(Inspection.attachments),
                joinedload(Inspection.processing_records),
                joinedload(Inspection.audit_notes),
                joinedload(Inspection.exception_reasons),
            )
            .where(Inspection.id == inspection_id)
        )
        return result.scalar_one_or_none()

    async def list_inspections(
        self,
        status: Optional[str] = None,
        role: Optional[str] = None,
        user_id: Optional[int] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        barn_no: Optional[str] = None,
        warning_status: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[Inspection], int]:
        query = select(Inspection).options(
            joinedload(Inspection.attachments),
        )
        conditions = []

        if status:
            conditions.append(Inspection.status == status)

        if role and user_id:
            role_conditions = {
                self.ROLE_FEEDER: Inspection.feeder_id == user_id,
                self.ROLE_VET_SUPERVISOR: Inspection.vet_supervisor_id == user_id,
                self.ROLE_FARM_MANAGER: Inspection.farm_manager_id == user_id,
            }
            conditions.append(role_conditions[role])

        if start_date:
            conditions.append(Inspection.due_date >= start_date)
        if end_date:
            conditions.append(Inspection.due_date <= end_date)

        if barn_no:
            conditions.append(Inspection.barn_no.like(f"%{barn_no}%"))

        if conditions:
            query = query.where(and_(*conditions))

        count_result = await self.db.execute(
            select(func.count()).select_from(query.subquery())
        )
        total = count_result.scalar_one()

        query = query.order_by(Inspection.created_at.desc())
        query = query.offset((page - 1) * page_size).limit(page_size)

        result = await self.db.execute(query)
        items = result.scalars().all()

        filtered_items = list(items)
        if warning_status:
            filtered_items = [
                item for item in filtered_items
                if self.calculate_warning_status(item.due_date, item.status) == warning_status
            ]
            total = len(filtered_items)

        return filtered_items, total

    async def create(self, data: InspectionCreate, user_id: int, user_name: str, user_role: str) -> Inspection:
        inspection = Inspection(
            plan_no=data.plan_no,
            barn_no=data.barn_no,
            title=data.title,
            description=data.description,
            due_date=data.due_date,
            feeder_id=user_id,
            feeder_name=user_name,
            vet_supervisor_id=data.vet_supervisor_id,
            vet_supervisor_name=data.vet_supervisor_name,
            farm_manager_id=data.farm_manager_id,
            farm_manager_name=data.farm_manager_name,
            status=self.STATUS_DRAFT,
            version=1,
        )
        self.db.add(inspection)
        await self.db.flush()

        await self._add_record(
            inspection_id=inspection.id,
            action="创建巡检单",
            from_status=None,
            to_status=self.STATUS_DRAFT,
            handler_id=user_id,
            handler_name=user_name,
            handler_role=user_role,
            remark="创建巡检单草稿",
        )

        await self.db.commit()
        await self.db.refresh(inspection)
        return inspection

    async def update_draft(
        self, inspection: Inspection, data: InspectionUpdate, user_id: int, user_name: str, user_role: str
    ) -> Tuple[Optional[Inspection], Optional[str]]:
        if inspection.status != self.STATUS_DRAFT:
            return None, "仅草稿状态可编辑"

        is_owner = inspection.feeder_id == user_id
        if not is_owner:
            return None, "仅创建者可编辑草稿"

        update_data = data.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            setattr(inspection, field, value)

        inspection.version += 1

        await self._add_record(
            inspection_id=inspection.id,
            action="更新草稿",
            from_status=self.STATUS_DRAFT,
            to_status=self.STATUS_DRAFT,
            handler_id=user_id,
            handler_name=user_name,
            handler_role=user_role,
            remark="更新巡检单草稿内容",
        )

        await self.db.commit()
        await self.db.refresh(inspection)
        return inspection, None

    async def submit(
        self, inspection: Inspection, user_id: int, user_name: str, user_role: str
    ) -> Tuple[Optional[Inspection], Optional[str]]:
        valid, error = self.validate_handler(inspection, user_id, user_role)
        if not valid:
            return None, error

        valid, error = self.validate_state_transition(
            inspection.status, self.STATUS_PENDING_VERIFY, user_role
        )
        if not valid:
            return None, error

        old_status = inspection.status
        inspection.status = self.STATUS_PENDING_VERIFY
        inspection.current_handler_id = inspection.vet_supervisor_id
        inspection.current_handler_name = inspection.vet_supervisor_name
        inspection.current_handler_role = self.ROLE_VET_SUPERVISOR
        inspection.submitted_at = datetime.utcnow()
        inspection.version += 1

        await self._add_record(
            inspection_id=inspection.id,
            action="提交巡检单",
            from_status=old_status,
            to_status=self.STATUS_PENDING_VERIFY,
            handler_id=user_id,
            handler_name=user_name,
            handler_role=user_role,
            remark="提交巡检单，等待核验",
        )

        await self.db.commit()
        await self.db.refresh(inspection)
        return inspection, None

    async def verify(
        self, inspection: Inspection, data: VerifyRequest, user_id: int, user_name: str, user_role: str
    ) -> Tuple[Optional[Inspection], Optional[str]]:
        if user_role != self.ROLE_VET_SUPERVISOR:
            return None, "越权操作：需要兽医主管角色"

        if inspection.current_handler_id and inspection.current_handler_id != user_id:
            return None, "越权操作：非当前处理人"

        if inspection.status not in [self.STATUS_PENDING_VERIFY, self.STATUS_VERIFYING]:
            return None, f"当前状态 {inspection.status} 不支持核验操作"

        if inspection.version != data.version:
            return None, f"版本冲突：当前版本为 {inspection.version}，请刷新后重试"

        if inspection.status == self.STATUS_VERIFYING:
            has_evidence = await self.has_evidence_attachment(inspection.id, self.EVIDENCE_VERIFY)
            if not has_evidence:
                return None, "缺少核验证据附件，请上传核验证据后再提交"

        valid, error = self.validate_handler(inspection, user_id, user_role)
        if not valid:
            return None, error

        if data.result == self.RESULT_RETURNED:
            return await self.return_inspection(
                inspection,
                ReturnRequest(
                    remark=data.remark or "核验退回",
                    abnormal_reason=data.abnormal_reason,
                ),
                user_id,
                user_name,
                user_role,
            )

        if inspection.status == self.STATUS_PENDING_VERIFY:
            target_status = self.STATUS_VERIFYING
            action = "开始核验"
            remark = data.remark or "进入核验中状态"
        elif inspection.status == self.STATUS_VERIFYING:
            target_status = self.STATUS_PENDING_REVIEW
            action = "完成核验"
            remark = data.remark or "核验完成，等待复核"
            inspection.verified_at = datetime.utcnow()
        else:
            return None, f"当前状态 {inspection.status} 不支持核验操作"

        valid, error = self.validate_state_transition(
            inspection.status, target_status, user_role
        )
        if not valid:
            return None, error

        old_status = inspection.status
        inspection.status = target_status
        inspection.result = data.result
        inspection.abnormal_reason = data.abnormal_reason
        inspection.abnormal_detail = data.abnormal_detail

        if target_status == self.STATUS_PENDING_REVIEW:
            inspection.current_handler_id = inspection.farm_manager_id
            inspection.current_handler_name = inspection.farm_manager_name
            inspection.current_handler_role = self.ROLE_FARM_MANAGER
        else:
            inspection.current_handler_id = user_id
            inspection.current_handler_name = user_name
            inspection.current_handler_role = user_role

        inspection.version += 1

        await self._add_record(
            inspection_id=inspection.id,
            action=action,
            from_status=old_status,
            to_status=target_status,
            result=data.result,
            handler_id=user_id,
            handler_name=user_name,
            handler_role=user_role,
            remark=remark,
        )

        await self.db.commit()
        await self.db.refresh(inspection)
        return inspection, None

    async def review(
        self, inspection: Inspection, data: ReviewRequest, user_id: int, user_name: str, user_role: str
    ) -> Tuple[Optional[Inspection], Optional[str]]:
        if user_role != self.ROLE_FARM_MANAGER:
            return None, "越权操作：需要场长角色"

        if inspection.current_handler_id and inspection.current_handler_id != user_id:
            return None, "越权操作：非当前处理人"

        if inspection.status != self.STATUS_PENDING_REVIEW:
            return None, f"当前状态 {inspection.status} 不支持复核操作"

        if inspection.version != data.version:
            return None, f"版本冲突：当前版本为 {inspection.version}，请刷新后重试"

        has_evidence = await self.has_evidence_attachment(inspection.id, self.EVIDENCE_REVIEW)
        if not has_evidence:
            return None, "缺少复核证据附件，请上传复核证据后再提交"

        valid, error = self.validate_handler(inspection, user_id, user_role)
        if not valid:
            return None, error

        if data.result == self.RESULT_RETURNED:
            target_status = self.STATUS_RETURNED
            action = "复核退回"
        else:
            target_status = self.STATUS_ARCHIVED
            action = "复核通过"

        valid, error = self.validate_state_transition(
            inspection.status, target_status, user_role
        )
        if not valid:
            return None, error

        old_status = inspection.status
        inspection.status = target_status
        inspection.result = data.result
        inspection.reviewed_at = datetime.utcnow()
        inspection.current_handler_id = None
        inspection.current_handler_name = None
        inspection.current_handler_role = None
        inspection.version += 1

        await self._add_record(
            inspection_id=inspection.id,
            action=action,
            from_status=old_status,
            to_status=target_status,
            result=data.result,
            handler_id=user_id,
            handler_name=user_name,
            handler_role=user_role,
            remark=data.remark or "复核完成",
        )

        await self.db.commit()
        await self.db.refresh(inspection)
        return inspection, None

    async def return_inspection(
        self, inspection: Inspection, data: ReturnRequest, user_id: int, user_name: str, user_role: str
    ) -> Tuple[Optional[Inspection], Optional[str]]:
        if inspection.status in [self.STATUS_ARCHIVED, self.STATUS_DRAFT]:
            return None, f"当前状态 {inspection.status} 不支持退回操作"

        valid, error = self.validate_state_transition(
            inspection.status, self.STATUS_DRAFT, user_role
        )
        if not valid:
            return None, error

        old_status = inspection.status
        inspection.status = self.STATUS_DRAFT
        inspection.abnormal_reason = data.abnormal_reason
        inspection.current_handler_id = inspection.feeder_id
        inspection.current_handler_name = inspection.feeder_name
        inspection.current_handler_role = self.ROLE_FEEDER
        inspection.version += 1

        await self._add_record(
            inspection_id=inspection.id,
            action="退回补正",
            from_status=old_status,
            to_status=self.STATUS_DRAFT,
            result=self.RESULT_RETURNED,
            handler_id=user_id,
            handler_name=user_name,
            handler_role=user_role,
            remark=data.remark,
        )

        await self.db.commit()
        await self.db.refresh(inspection)
        return inspection, None

    async def batch_verify(
        self, ids: List[int], data: VerifyRequest, user_id: int, user_name: str, user_role: str
    ) -> List[BatchResultItem]:
        results = []
        for inspection_id in ids:
            try:
                inspection = await self.get_by_id(inspection_id)
                if not inspection:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=False,
                        error=f"巡检单 {inspection_id} 不存在",
                    ))
                    continue

                _, error = await self.verify(inspection, data, user_id, user_name, user_role)
                if error:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=False,
                        error=error,
                    ))
                else:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=True,
                        message="核验成功",
                    ))
            except Exception as e:
                results.append(BatchResultItem(
                    id=inspection_id,
                    success=False,
                    error=f"系统错误: {str(e)}",
                ))
        return results

    async def batch_review(
        self, ids: List[int], data: ReviewRequest, user_id: int, user_name: str, user_role: str
    ) -> List[BatchResultItem]:
        results = []
        for inspection_id in ids:
            try:
                inspection = await self.get_by_id(inspection_id)
                if not inspection:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=False,
                        error=f"巡检单 {inspection_id} 不存在",
                    ))
                    continue

                _, error = await self.review(inspection, data, user_id, user_name, user_role)
                if error:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=False,
                        error=error,
                    ))
                else:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=True,
                        message="复核成功",
                    ))
            except Exception as e:
                results.append(BatchResultItem(
                    id=inspection_id,
                    success=False,
                    error=f"系统错误: {str(e)}",
                ))
        return results

    async def batch_push_overdue(
        self, ids: List[int], user_id: int, user_name: str, user_role: str
    ) -> List[BatchResultItem]:
        results = []
        for inspection_id in ids:
            try:
                inspection = await self.get_by_id(inspection_id)
                if not inspection:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=False,
                        error=f"巡检单 {inspection_id} 不存在",
                    ))
                    continue

                warning_status = self.calculate_warning_status(
                    inspection.due_date, inspection.status
                )
                if warning_status != self.WARNING_OVERDUE:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=False,
                        error="拦截：非逾期状态，无需推进",
                    ))
                    continue

                timeout_info = self.calculate_timeout_responsible(inspection)
                if not timeout_info:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=False,
                        error="拦截：无法确定超时责任人",
                    ))
                    continue

                if timeout_info["role"] != user_role:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=False,
                        error=f"拦截：超时责任人为 {timeout_info['role']}，当前用户无权限推进",
                    ))
                    continue

                if inspection.status == self.STATUS_PENDING_VERIFY:
                    verify_data = VerifyRequest(
                        result=self.RESULT_OVERDUE,
                        remark=f"逾期推进处理，超时{timeout_info['timeout_days']}天",
                        abnormal_reason="逾期未处理",
                    )
                    _, error = await self.verify(inspection, verify_data, user_id, user_name, user_role)
                elif inspection.status in [self.STATUS_VERIFYING, self.STATUS_PENDING_REVIEW]:
                    review_data = ReviewRequest(
                        result=self.RESULT_OVERDUE,
                        remark=f"逾期推进处理，超时{timeout_info['timeout_days']}天",
                    )
                    _, error = await self.review(inspection, review_data, user_id, user_name, user_role)
                else:
                    error = f"拦截：当前状态 {inspection.status} 不支持逾期推进"

                if error:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=False,
                        error=error,
                    ))
                else:
                    results.append(BatchResultItem(
                        id=inspection_id,
                        success=True,
                        message=f"逾期推进成功，超时{timeout_info['timeout_days']}天",
                    ))

            except Exception as e:
                results.append(BatchResultItem(
                    id=inspection_id,
                    success=False,
                    error=f"系统错误: {str(e)}",
                ))
        return results

    async def _add_record(
        self,
        inspection_id: int,
        action: str,
        from_status: Optional[str],
        to_status: str,
        handler_id: int,
        handler_name: str,
        handler_role: str,
        remark: Optional[str] = None,
        result: Optional[str] = None,
    ) -> None:
        record = ProcessingRecord(
            inspection_id=inspection_id,
            action=action,
            from_status=from_status,
            to_status=to_status,
            remark=remark,
            handler_id=handler_id,
            handler_role=handler_role,
            version=0,
        )
        self.db.add(record)

    async def add_audit_note(
        self,
        inspection_id: int,
        content: str,
        is_internal: bool,
        user_id: int,
        user_name: str,
        user_role: str,
    ) -> AuditNote:
        note = AuditNote(
            inspection_id=inspection_id,
            content=content,
            note_type="internal" if is_internal else "normal",
            operator_id=user_id,
        )
        self.db.add(note)
        await self.db.commit()
        await self.db.refresh(note)
        return note

    async def add_attachment(
        self,
        inspection_id: int,
        file_name: str,
        file_path: str,
        file_size: int,
        content_type: Optional[str],
        user_id: int,
        user_name: str,
        evidence_type: str = "normal",
    ) -> Attachment:
        attachment = Attachment(
            inspection_id=inspection_id,
            file_name=file_name,
            file_path=file_path,
            file_type=content_type,
            uploader_id=user_id,
            evidence_type=evidence_type,
        )
        self.db.add(attachment)
        await self.db.commit()
        await self.db.refresh(attachment)
        return attachment
