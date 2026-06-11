from datetime import datetime, date, timedelta
from typing import Optional, Tuple, List, Dict, Any
from sqlalchemy import select, and_, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models import Inspection, ProcessingRecord, AuditNote, Attachment, ExceptionReason, User
from app.schemas import (
    InspectionCreate,
    InspectionUpdate,
    SubmitRequest,
    VerifyRequest,
    ReviewRequest,
    ReturnRequest,
    BatchResultItem,
)


class InspectionService:
    WARNING_DAYS = 3

    STATUS_DRAFT = "草稿"
    STATUS_PENDING_VERIFY = "待核验"
    STATUS_VERIFYING = "核验中"
    STATUS_PENDING_REVIEW = "待复核"
    STATUS_ARCHIVED = "已归档"
    STATUS_RETURNED = "已退回"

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

    EVIDENCE_REGISTER = "登记证据"
    EVIDENCE_VERIFY = "核验证据"
    EVIDENCE_REVIEW = "复核证据"

    EXCEPTION_LACK_FEED = "缺料"
    EXCEPTION_OVERDUE = "逾期"
    EXCEPTION_STATUS_CONFLICT = "状态冲突"
    EXCEPTION_RETURN_CORRECT = "退回补正"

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
        return result.scalars().first() is not None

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
                cls.STATUS_PENDING_VERIFY: [cls.ROLE_FEEDER, cls.ROLE_VET_SUPERVISOR, cls.ROLE_FARM_MANAGER],
            },
            cls.STATUS_PENDING_VERIFY: {
                cls.STATUS_VERIFYING: [cls.ROLE_VET_SUPERVISOR],
                cls.STATUS_PENDING_REVIEW: [cls.ROLE_VET_SUPERVISOR],
                cls.STATUS_DRAFT: [cls.ROLE_VET_SUPERVISOR, cls.ROLE_FARM_MANAGER],
            },
            cls.STATUS_VERIFYING: {
                cls.STATUS_PENDING_REVIEW: [cls.ROLE_VET_SUPERVISOR],
                cls.STATUS_DRAFT: [cls.ROLE_VET_SUPERVISOR, cls.ROLE_FARM_MANAGER],
            },
            cls.STATUS_PENDING_REVIEW: {
                cls.STATUS_ARCHIVED: [cls.ROLE_FARM_MANAGER],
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
            return False, f"状态不允许从 {current_status} 流转到 {target_status}"

        allowed_roles = allowed_targets[target_status]
        if user_role not in allowed_roles:
            return False, f"角色 {user_role} 无权执行此状态流转"

        return True, None

    def _validate_handler(self, inspection: Inspection, user: User) -> Tuple[bool, Optional[str]]:
        if inspection.status == self.STATUS_DRAFT:
            if inspection.inspector_id != user.id:
                return False, "越权操作：仅创建人可编辑草稿"
            return True, None

        if inspection.current_handler_id is None:
            return False, "越权操作：当前处理人为空，请先分配处理人"

        if inspection.current_handler_id != user.id:
            return False, f"越权操作：您不是当前单据的处理人，当前处理人：{inspection.current_handler_name}"

        return True, None

    def _validate_version(self, inspection: Inspection, submitted_version: int) -> Tuple[bool, Optional[str]]:
        if inspection.version != submitted_version:
            return False, f"版本冲突：当前版本 v{inspection.version}，提交版本 v{submitted_version}，请刷新后重试"
        return True, None

    async def _validate_evidence(self, inspection: Inspection, target_status: str) -> Tuple[bool, Optional[str]]:
        evidence_map = {
            self.STATUS_PENDING_VERIFY: self.EVIDENCE_REGISTER,
            self.STATUS_VERIFYING: self.EVIDENCE_VERIFY,
            self.STATUS_PENDING_REVIEW: self.EVIDENCE_VERIFY,
            self.STATUS_ARCHIVED: self.EVIDENCE_REVIEW,
        }

        required_evidence = evidence_map.get(target_status)
        if not required_evidence:
            return True, None

        has_evidence = await self.has_evidence_attachment(inspection.id, required_evidence)
        if not has_evidence:
            return False, f"缺少证据：请上传「{required_evidence}」后再提交"

        return True, None

    async def _create_processing_record(
        self,
        inspection: Inspection,
        user: User,
        action: str,
        from_status: str,
        to_status: str,
        remark: Optional[str] = None,
    ) -> ProcessingRecord:
        record = ProcessingRecord(
            inspection_id=inspection.id,
            handler_id=user.id,
            handler_role=user.role,
            action=action,
            from_status=from_status,
            to_status=to_status,
            remark=remark,
            processed_at=datetime.utcnow(),
            version=inspection.version,
        )
        self.db.add(record)
        return record

    async def _create_exception_reason(
        self,
        inspection: Inspection,
        exception_type: str,
        description: str,
        reporter: User,
    ) -> ExceptionReason:
        reason = ExceptionReason(
            inspection_id=inspection.id,
            exception_type=exception_type,
            description=description,
            reported_by=reporter.id,
            created_at=datetime.utcnow(),
            resolved=False,
        )
        self.db.add(reason)
        return reason

    async def _create_audit_note(
        self,
        inspection: Inspection,
        note_type: str,
        content: str,
        operator: User,
    ) -> AuditNote:
        note = AuditNote(
            inspection_id=inspection.id,
            note_type=note_type,
            content=content,
            operator_id=operator.id,
            created_at=datetime.utcnow(),
        )
        self.db.add(note)
        return note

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
        current_user: Optional[User] = None,
    ) -> Tuple[List[Inspection], int]:
        query = select(Inspection).options(
            joinedload(Inspection.attachments),
            joinedload(Inspection.processing_records),
        )

        if current_user and current_user.role == self.ROLE_FEEDER:
            query = query.where(Inspection.inspector_id == current_user.id)

        if status:
            status_list = status.split(",") if "," in status else [status]
            query = query.where(Inspection.status.in_(status_list))

        if barn_no:
            query = query.where(Inspection.barn_no.like(f"%{barn_no}%"))

        if start_date:
            query = query.where(Inspection.inspection_date >= start_date)

        if end_date:
            query = query.where(Inspection.inspection_date <= end_date)

        count_query = select(func.count()).select_from(query.subquery())
        total_result = await self.db.execute(count_query)
        total = total_result.scalar_one()

        query = query.order_by(Inspection.created_at.desc())
        query = query.offset((page - 1) * page_size).limit(page_size)

        result = await self.db.execute(query)
        items = list(result.scalars().unique().all())

        if warning_status:
            filtered_items = []
            for item in items:
                ws = self.calculate_warning_status(item.due_date, item.status)
                if ws == warning_status:
                    filtered_items.append(item)
            items = filtered_items
            total = len(filtered_items)

        return items, total

    async def get_inspection_by_id(self, inspection_id: int) -> Optional[Inspection]:
        query = select(Inspection).options(
            joinedload(Inspection.attachments),
            joinedload(Inspection.processing_records),
            joinedload(Inspection.audit_notes),
            joinedload(Inspection.exception_reasons),
        ).where(Inspection.id == inspection_id)

        result = await self.db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_id(self, inspection_id: int) -> Optional[Inspection]:
        return await self.get_inspection_by_id(inspection_id)

    async def add_attachment(
        self,
        inspection_id: int,
        file_name: str,
        file_path: str,
        file_size: int,
        content_type: str,
        uploader_id: int,
        evidence_type: str,
    ) -> Attachment:
        attachment = Attachment(
            inspection_id=inspection_id,
            file_name=file_name,
            file_path=file_path,
            file_size=file_size,
            content_type=content_type,
            uploader_id=uploader_id,
            evidence_type=evidence_type,
            uploaded_at=datetime.utcnow(),
        )
        self.db.add(attachment)
        await self.db.flush()
        return attachment

    async def create_inspection(self, data: InspectionCreate, creator: User) -> Inspection:
        inspection = Inspection(
            inspection_no=data.inspection_no,
            barn_no=data.barn_no,
            inspector_id=creator.id,
            inspector_name=creator.real_name,
            inspection_date=data.inspection_date,
            due_date=data.due_date,
            content=data.content,
            feed_check=data.feed_check,
            water_check=data.water_check,
            health_check=data.health_check,
            environment_check=data.environment_check,
            status=self.STATUS_DRAFT,
            version=1,
            current_handler_id=creator.id,
            current_handler_name=creator.real_name,
            current_handler_role=creator.role,
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow(),
        )
        self.db.add(inspection)
        await self.db.flush()

        await self._create_processing_record(
            inspection=inspection,
            user=creator,
            action="创建巡检单",
            from_status="",
            to_status=self.STATUS_DRAFT,
            remark="创建巡检单草稿",
        )

        return inspection

    async def update_inspection(self, inspection: Inspection, data: InspectionUpdate, user: User) -> Inspection:
        ok, err = self._validate_handler(inspection, user)
        if not ok:
            raise ValueError(err)

        ok, err = self._validate_version(inspection, data.version)
        if not ok:
            raise ValueError(err)

        if inspection.status != self.STATUS_DRAFT and inspection.status != self.STATUS_RETURNED:
            raise ValueError("仅草稿或已退回状态可以编辑")

        if data.barn_no is not None:
            inspection.barn_no = data.barn_no
        if data.inspection_date is not None:
            inspection.inspection_date = data.inspection_date
        if data.due_date is not None:
            inspection.due_date = data.due_date
        if data.content is not None:
            inspection.content = data.content
        if data.feed_check is not None:
            inspection.feed_check = data.feed_check
        if data.water_check is not None:
            inspection.water_check = data.water_check
        if data.health_check is not None:
            inspection.health_check = data.health_check
        if data.environment_check is not None:
            inspection.environment_check = data.environment_check

        inspection.version += 1
        inspection.updated_at = datetime.utcnow()

        await self._create_processing_record(
            inspection=inspection,
            user=user,
            action="编辑巡检单",
            from_status=inspection.status,
            to_status=inspection.status,
            remark="更新巡检单内容",
        )

        return inspection

    async def submit_inspection(self, inspection: Inspection, data: SubmitRequest, user: User, vet: User, farm_manager: User) -> Inspection:
        ok, err = self._validate_handler(inspection, user)
        if not ok:
            raise ValueError(err)

        ok, err = self._validate_version(inspection, data.version)
        if not ok:
            raise ValueError(err)

        ok, err = self.validate_state_transition(inspection.status, self.STATUS_PENDING_VERIFY, user.role)
        if not ok:
            raise ValueError(err)

        ok, err = await self._validate_evidence(inspection, self.STATUS_PENDING_VERIFY)
        if not ok:
            raise ValueError(err)

        from_status = inspection.status
        inspection.status = self.STATUS_PENDING_VERIFY
        inspection.version += 1
        inspection.submitted_at = datetime.utcnow()
        inspection.vet_supervisor_id = vet.id
        inspection.vet_supervisor_name = vet.real_name
        inspection.farm_manager_id = farm_manager.id
        inspection.farm_manager_name = farm_manager.real_name
        inspection.current_handler_id = vet.id
        inspection.current_handler_name = vet.real_name
        inspection.current_handler_role = vet.role
        inspection.updated_at = datetime.utcnow()

        await self._create_processing_record(
            inspection=inspection,
            user=user,
            action="提交巡检单",
            from_status=from_status,
            to_status=self.STATUS_PENDING_VERIFY,
            remark="提交巡检单，等待兽医主管核验",
        )

        await self._create_audit_note(
            inspection=inspection,
            note_type="提交登记",
            content=f"饲养员 {user.real_name} 提交巡检单，分配兽医主管 {vet.real_name}、场长 {farm_manager.real_name}",
            operator=user,
        )

        return inspection

    async def verify_inspection(self, inspection: Inspection, data: VerifyRequest, user: User) -> Inspection:
        ok, err = self._validate_handler(inspection, user)
        if not ok:
            raise ValueError(err)

        ok, err = self._validate_version(inspection, data.version)
        if not ok:
            raise ValueError(err)

        if inspection.status not in [self.STATUS_PENDING_VERIFY, self.STATUS_VERIFYING]:
            raise ValueError(f"状态冲突：当前状态「{inspection.status}」不支持核验操作，仅支持：待核验/核验中")

        ok, err = self.validate_state_transition(inspection.status, self.STATUS_PENDING_REVIEW, user.role)
        if not ok:
            raise ValueError(err)

        ok, err = await self._validate_evidence(inspection, self.STATUS_PENDING_REVIEW)
        if not ok:
            raise ValueError(err)

        from_status = inspection.status
        inspection.result = data.result
        inspection.abnormal_reason = data.abnormal_reason
        inspection.abnormal_detail = data.abnormal_detail
        inspection.status = self.STATUS_PENDING_REVIEW
        inspection.version += 1
        inspection.verified_at = datetime.utcnow()
        inspection.current_handler_id = inspection.farm_manager_id
        inspection.current_handler_name = inspection.farm_manager_name
        inspection.current_handler_role = self.ROLE_FARM_MANAGER
        inspection.updated_at = datetime.utcnow()

        await self._create_processing_record(
            inspection=inspection,
            user=user,
            action="兽医核验",
            from_status=from_status,
            to_status=self.STATUS_PENDING_REVIEW,
            remark=data.remark or f"核验完成，处理结果：{data.result}",
        )

        if data.result == self.RESULT_LACK_FEED:
            await self._create_exception_reason(
                inspection=inspection,
                exception_type=self.EXCEPTION_LACK_FEED,
                description=data.abnormal_detail or "核验发现饲料不足",
                reporter=user,
            )
        elif data.result == self.RESULT_OVERDUE:
            await self._create_exception_reason(
                inspection=inspection,
                exception_type=self.EXCEPTION_OVERDUE,
                description=data.abnormal_detail or "核验阶段超时",
                reporter=user,
            )
        elif data.result == self.RESULT_RETURNED:
            pass

        result_labels = {
            self.RESULT_NORMAL: "正常",
            self.RESULT_LACK_FEED: "缺料",
            self.RESULT_OVERDUE: "逾期",
            self.RESULT_RETURNED: "退回",
        }
        await self._create_audit_note(
            inspection=inspection,
            note_type="核验意见",
            content=f"兽医主管 {user.real_name} 核验完成，处理结果：{result_labels.get(data.result, data.result)}，备注：{data.remark or '无'}",
            operator=user,
        )

        return inspection

    async def review_inspection(self, inspection: Inspection, data: ReviewRequest, user: User) -> Inspection:
        ok, err = self._validate_handler(inspection, user)
        if not ok:
            raise ValueError(err)

        ok, err = self._validate_version(inspection, data.version)
        if not ok:
            raise ValueError(err)

        if inspection.status != self.STATUS_PENDING_REVIEW:
            raise ValueError(f"状态冲突：当前状态「{inspection.status}」不支持复核操作，仅支持：待复核")

        if data.result == self.RESULT_RETURNED:
            target_status = self.STATUS_RETURNED
        else:
            target_status = self.STATUS_ARCHIVED

        ok, err = self.validate_state_transition(inspection.status, target_status, user.role)
        if not ok:
            raise ValueError(err)

        if target_status == self.STATUS_ARCHIVED:
            ok, err = await self._validate_evidence(inspection, self.STATUS_ARCHIVED)
            if not ok:
                raise ValueError(err)

        from_status = inspection.status
        inspection.result = data.result
        inspection.status = target_status
        inspection.version += 1
        inspection.reviewed_at = datetime.utcnow()

        if target_status == self.STATUS_ARCHIVED:
            inspection.current_handler_id = None
            inspection.current_handler_name = None
            inspection.current_handler_role = None
        else:
            inspection.current_handler_id = inspection.inspector_id
            inspection.current_handler_name = inspection.inspector_name
            inspection.current_handler_role = self.ROLE_FEEDER

        inspection.updated_at = datetime.utcnow()

        action_name = "复核通过归档" if target_status == self.STATUS_ARCHIVED else "退回补正"
        await self._create_processing_record(
            inspection=inspection,
            user=user,
            action=action_name,
            from_status=from_status,
            to_status=target_status,
            remark=data.remark or f"复核完成，处理结果：{data.result}",
        )

        if data.result == self.RESULT_LACK_FEED:
            await self._create_exception_reason(
                inspection=inspection,
                exception_type=self.EXCEPTION_LACK_FEED,
                description="复核确认饲料不足问题",
                reporter=user,
            )
        elif data.result == self.RESULT_OVERDUE:
            await self._create_exception_reason(
                inspection=inspection,
                exception_type=self.EXCEPTION_OVERDUE,
                description="复核阶段超时",
                reporter=user,
            )
        elif data.result == self.RESULT_RETURNED:
            await self._create_exception_reason(
                inspection=inspection,
                exception_type=self.EXCEPTION_RETURN_CORRECT,
                description=data.remark or "资料不完整，退回补正",
                reporter=user,
            )

        result_labels = {
            self.RESULT_NORMAL: "正常",
            self.RESULT_LACK_FEED: "缺料",
            self.RESULT_OVERDUE: "逾期",
            self.RESULT_RETURNED: "退回补正",
        }
        action_label = "复核通过归档" if target_status == self.STATUS_ARCHIVED else "退回补正"
        await self._create_audit_note(
            inspection=inspection,
            note_type="复核意见",
            content=f"场长 {user.real_name} {action_label}，处理结果：{result_labels.get(data.result, data.result)}，备注：{data.remark or '无'}",
            operator=user,
        )

        return inspection

    async def return_inspection(self, inspection: Inspection, data: ReturnRequest, user: User) -> Inspection:
        ok, err = self._validate_handler(inspection, user)
        if not ok:
            raise ValueError(err)

        ok, err = self._validate_version(inspection, data.version)
        if not ok:
            raise ValueError(err)

        if inspection.status in [self.STATUS_ARCHIVED, self.STATUS_DRAFT]:
            raise ValueError(f"状态冲突：当前状态「{inspection.status}」不支持退回操作，仅支持：待核验/核验中/待复核/已退回")

        from_status = inspection.status
        inspection.status = self.STATUS_RETURNED
        inspection.version += 1
        inspection.current_handler_id = inspection.inspector_id
        inspection.current_handler_name = inspection.inspector_name
        inspection.current_handler_role = self.ROLE_FEEDER
        inspection.updated_at = datetime.utcnow()

        await self._create_processing_record(
            inspection=inspection,
            user=user,
            action="退回补正",
            from_status=from_status,
            to_status=self.STATUS_RETURNED,
            remark=data.remark,
        )

        await self._create_exception_reason(
            inspection=inspection,
            exception_type=self.EXCEPTION_RETURN_CORRECT,
            description=data.remark or "退回补正",
            reporter=user,
        )

        await self._create_audit_note(
            inspection=inspection,
            note_type="退回意见",
            content=f"{user.role} {user.real_name} 执行退回补正，异常原因：{data.abnormal_reason or '未填写'}，备注：{data.remark or '无'}",
            operator=user,
        )

        return inspection

    async def batch_verify(
        self,
        ids: List[int],
        result: str,
        remark: Optional[str],
        user: User,
    ) -> Dict[str, Any]:
        results: List[BatchResultItem] = []
        success_count = 0
        failed_count = 0

        for insp_id in ids:
            try:
                inspection = await self.get_inspection_by_id(insp_id)
                if not inspection:
                    results.append(BatchResultItem(
                        id=insp_id,
                        inspection_no=None,
                        success=False,
                        error="单据不存在",
                    ))
                    failed_count += 1
                    continue

                ok, err = self._validate_handler(inspection, user)
                if not ok:
                    results.append(BatchResultItem(
                        id=insp_id,
                        inspection_no=inspection.inspection_no,
                        success=False,
                        error=err,
                    ))
                    failed_count += 1
                    continue

                if inspection.status not in [self.STATUS_PENDING_VERIFY, self.STATUS_VERIFYING]:
                    results.append(BatchResultItem(
                        id=insp_id,
                        inspection_no=inspection.inspection_no,
                        success=False,
                        error=f"状态冲突：当前状态「{inspection.status}」不支持核验操作，仅支持：待核验/核验中",
                    ))
                    failed_count += 1
                    continue

                ok, err = self.validate_state_transition(inspection.status, self.STATUS_PENDING_REVIEW, user.role)
                if not ok:
                    results.append(BatchResultItem(
                        id=insp_id,
                        inspection_no=inspection.inspection_no,
                        success=False,
                        error=err,
                    ))
                    failed_count += 1
                    continue

                verify_data = VerifyRequest(
                    result=result,
                    remark=remark,
                    version=inspection.version,
                )
                await self.verify_inspection(inspection, verify_data, user)
                results.append(BatchResultItem(
                    id=insp_id,
                    inspection_no=inspection.inspection_no,
                    success=True,
                    message="核验成功",
                ))
                success_count += 1

            except ValueError as e:
                inspection = await self.get_inspection_by_id(insp_id)
                results.append(BatchResultItem(
                    id=insp_id,
                    inspection_no=inspection.inspection_no if inspection else None,
                    success=False,
                    error=str(e),
                ))
                failed_count += 1
            except Exception as e:
                inspection = await self.get_inspection_by_id(insp_id)
                results.append(BatchResultItem(
                    id=insp_id,
                    inspection_no=inspection.inspection_no if inspection else None,
                    success=False,
                    error=f"系统错误：{str(e)}",
                ))
                failed_count += 1

        await self.db.commit()
        return {
            "results": results,
            "success_count": success_count,
            "failed_count": failed_count,
        }

    async def batch_review(
        self,
        ids: List[int],
        result: str,
        remark: Optional[str],
        user: User,
    ) -> Dict[str, Any]:
        results: List[BatchResultItem] = []
        success_count = 0
        failed_count = 0

        for insp_id in ids:
            try:
                inspection = await self.get_inspection_by_id(insp_id)
                if not inspection:
                    results.append(BatchResultItem(
                        id=insp_id,
                        inspection_no=None,
                        success=False,
                        error="单据不存在",
                    ))
                    failed_count += 1
                    continue

                ok, err = self._validate_handler(inspection, user)
                if not ok:
                    results.append(BatchResultItem(
                        id=insp_id,
                        inspection_no=inspection.inspection_no,
                        success=False,
                        error=err,
                    ))
                    failed_count += 1
                    continue

                if inspection.status != self.STATUS_PENDING_REVIEW:
                    results.append(BatchResultItem(
                        id=insp_id,
                        inspection_no=inspection.inspection_no,
                        success=False,
                        error=f"状态冲突：当前状态「{inspection.status}」不支持复核操作，仅支持：待复核",
                    ))
                    failed_count += 1
                    continue

                review_data = ReviewRequest(
                    result=result,
                    remark=remark,
                    version=inspection.version,
                )
                await self.review_inspection(inspection, review_data, user)
                results.append(BatchResultItem(
                    id=insp_id,
                    inspection_no=inspection.inspection_no,
                    success=True,
                    message="复核成功",
                ))
                success_count += 1

            except ValueError as e:
                inspection = await self.get_inspection_by_id(insp_id)
                results.append(BatchResultItem(
                    id=insp_id,
                    inspection_no=inspection.inspection_no if inspection else None,
                    success=False,
                    error=str(e),
                ))
                failed_count += 1
            except Exception as e:
                inspection = await self.get_inspection_by_id(insp_id)
                results.append(BatchResultItem(
                    id=insp_id,
                    inspection_no=inspection.inspection_no if inspection else None,
                    success=False,
                    error=f"系统错误：{str(e)}",
                ))
                failed_count += 1

        await self.db.commit()
        return {
            "results": results,
            "success_count": success_count,
            "failed_count": failed_count,
        }

    async def batch_push_overdue(
        self,
        ids: List[int],
        remark: Optional[str],
        user: User,
    ) -> Dict[str, Any]:
        results: List[BatchResultItem] = []
        success_count = 0
        failed_count = 0

        for insp_id in ids:
            try:
                inspection = await self.get_inspection_by_id(insp_id)
                if not inspection:
                    results.append(BatchResultItem(
                        id=insp_id,
                        inspection_no=None,
                        success=False,
                        error="单据不存在",
                    ))
                    failed_count += 1
                    continue

                warning = self.calculate_warning_status(inspection.due_date, inspection.status)
                if warning != self.WARNING_OVERDUE:
                    results.append(BatchResultItem(
                        id=insp_id,
                        inspection_no=inspection.inspection_no,
                        success=False,
                        error=f"状态冲突：当前预警「{warning}」不支持批量推进，仅支持：逾期",
                    ))
                    failed_count += 1
                    continue

                timeout_info = self.calculate_timeout_responsible(inspection)
                if not timeout_info:
                    results.append(BatchResultItem(
                        id=insp_id,
                        inspection_no=inspection.inspection_no,
                        success=False,
                        error="越权操作：无法确定超时责任人，无法批量推进",
                    ))
                    failed_count += 1
                    continue

                if timeout_info["role"] != user.role:
                    results.append(BatchResultItem(
                        id=insp_id,
                        inspection_no=inspection.inspection_no,
                        success=False,
                        error=f"越权操作：您不是超时责任人，责任角色：{timeout_info['role']}",
                    ))
                    failed_count += 1
                    continue

                await self._create_exception_reason(
                    inspection=inspection,
                    exception_type=self.EXCEPTION_OVERDUE,
                    description=remark or f"批量推进：{timeout_info['stage']}超时{timeout_info['timeout_days']}天",
                    reporter=user,
                )

                inspection.version += 1
                inspection.updated_at = datetime.utcnow()
                await self._create_processing_record(
                    inspection=inspection,
                    user=user,
                    action="逾期批量推进",
                    from_status=inspection.status,
                    to_status=inspection.status,
                    remark=remark or f"标记：{timeout_info['stage']}超时{timeout_info['timeout_days']}天",
                )

                results.append(BatchResultItem(
                    id=insp_id,
                    inspection_no=inspection.inspection_no,
                    success=True,
                    message=f"已标记{timeout_info['stage']}超时{timeout_info['timeout_days']}天",
                ))
                success_count += 1

            except ValueError as e:
                inspection = await self.get_inspection_by_id(insp_id)
                results.append(BatchResultItem(
                    id=insp_id,
                    inspection_no=inspection.inspection_no if inspection else None,
                    success=False,
                    error=str(e),
                ))
                failed_count += 1
            except Exception as e:
                inspection = await self.get_inspection_by_id(insp_id)
                results.append(BatchResultItem(
                    id=insp_id,
                    inspection_no=inspection.inspection_no if inspection else None,
                    success=False,
                    error=f"系统错误：{str(e)}",
                ))
                failed_count += 1

        await self.db.commit()
        return {
            "results": results,
            "success_count": success_count,
            "failed_count": failed_count,
        }

    async def get_user_by_role(self, role: str) -> Optional[User]:
        result = await self.db.execute(
            select(User).where(User.role == role).limit(1)
        )
        return result.scalar_one_or_none()
