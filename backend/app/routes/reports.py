from typing import Optional, List
from litestar import Request, Router, get, post, put, delete
from litestar.controller import Controller
from litestar.di import Provide
from litestar.exceptions import HTTPException
from litestar.datastructures import UploadFile
from litestar.enums import RequestEncodingType
from litestar.params import Body
from litestar.response import File
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, ProgressReport, AuditLog, Attachment
from app.schemas import (
    ProgressReportCreate,
    ProgressReportUpdate,
    ProgressReportResponse,
    ProgressReportDetailResponse,
    StatusUpdateRequest,
    BatchActionRequest,
    PaginatedResponse,
    AttachmentResponse
)
from app.auth import get_current_user_from_token
from datetime import datetime
import uuid
import os
import shutil


def getStageText(stage: Optional[str]) -> str:
    stage_map = {
        "registration": "登记环节",
        "verification": "核验环节",
        "archiving": "归档环节"
    }
    return stage_map.get(stage or "", stage or "未知环节")


def get_user_from_request(request: Request, db: Session) -> User:
    token = None
    auth_header = request.headers.get("authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
    else:
        token = request.query_params.get("token")
    
    if not token:
        raise HTTPException(status_code=401, detail="Unauthorized")
    return get_current_user_from_token(token, db)


class ReportsController(Controller):
    path = "/api/reports"
    dependencies = {"db": Provide(get_db)}

    def _add_audit_log(self, db: Session, report_id: int, user: User, action: str,
                       old_status: str = None, new_status: str = None, remark: str = None):
        audit = AuditLog(
            report_id=report_id,
            user_id=user.id,
            action=action,
            old_status=old_status,
            new_status=new_status,
            remark=remark
        )
        db.add(audit)

    def _get_business_line(self, role: str) -> str:
        if role == "progress_registrar":
            return "registration"
        elif role == "review_supervisor":
            return "verification"
        elif role == "review_chief":
            return "archiving"
        elif role == "chief_representative":
            return "all"
        return "registration"

    def _get_report_no(self) -> str:
        return f"PR-{datetime.now().strftime('%Y%m')}-{uuid.uuid4().hex[:6].upper()}"

    def _get_correction_no(self) -> str:
        return f"COR-{datetime.now().strftime('%Y%m%d')}-{uuid.uuid4().hex[:4].upper()}"

    @get("/")
    async def list_reports(
        self,
        request: Request,
        db: Session,
        page: int = 1,
        page_size: int = 20,
        status: Optional[str] = None,
        business_line: Optional[str] = None,
        keyword: Optional[str] = None
    ) -> PaginatedResponse:
        current_user = get_user_from_request(request, db)
        query = db.query(ProgressReport)

        user_business_line = self._get_business_line(current_user.role)
        if user_business_line != "all":
            query = query.filter(ProgressReport.business_line == user_business_line)

        if business_line and user_business_line == "all":
            query = query.filter(ProgressReport.business_line == business_line)

        if status:
            query = query.filter(ProgressReport.status == status)

        if keyword:
            query = query.filter(
                (ProgressReport.project_name.like(f"%{keyword}%")) |
                (ProgressReport.report_no.like(f"%{keyword}%"))
            )

        total = query.count()
        items = query.order_by(ProgressReport.created_at.desc()) \
            .offset((page - 1) * page_size) \
            .limit(page_size) \
            .all()

        return PaginatedResponse(
            items=[ProgressReportResponse.model_validate(item) for item in items],
            total=total,
            page=page,
            page_size=page_size
        )

    @get("/{report_id:int}")
    async def get_report(self, report_id: int, request: Request, db: Session) -> ProgressReportDetailResponse:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")
        self._check_report_access(report, current_user)

        attachments = db.query(Attachment).filter(Attachment.report_id == report_id).all()
        report.attachments = attachments

        return ProgressReportDetailResponse.model_validate(report)

    @post("/")
    async def create_report(
        self,
        data: ProgressReportCreate,
        request: Request,
        db: Session
    ) -> ProgressReportResponse:
        current_user = get_user_from_request(request, db)
        if current_user.role not in ["progress_registrar"]:
            raise HTTPException(status_code=403, detail="Permission denied")

        report = ProgressReport(
            report_no=self._get_report_no(),
            project_name=data.project_name,
            report_period=data.report_period,
            construction_unit=data.construction_unit,
            supervision_unit=data.supervision_unit,
            total_progress=data.total_progress,
            quality_status=data.quality_status,
            safety_status=data.safety_status,
            investment_status=data.investment_status,
            content=data.content,
            anomaly_reason=data.anomaly_reason,
            status="pending_review",
            business_line="registration",
            created_by=current_user.id
        )
        db.add(report)
        db.flush()

        self._add_audit_log(db, report.id, current_user, "create_report",
                           new_status="pending_review", remark="创建进度报告")
        db.commit()
        db.refresh(report)

        return ProgressReportResponse.model_validate(report)

    @put("/{report_id:int}")
    async def update_report(
        self,
        report_id: int,
        data: ProgressReportUpdate,
        request: Request,
        db: Session
    ) -> ProgressReportResponse:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")

        if current_user.role not in ["progress_registrar"]:
            raise HTTPException(status_code=403, detail="Permission denied: only registrar can update progress report")

        if report.status not in ["pending_review", "correction_required"]:
            raise HTTPException(status_code=400, detail="Progress report cannot be edited in current status")

        report.project_name = data.project_name
        report.report_period = data.report_period
        report.construction_unit = data.construction_unit
        report.supervision_unit = data.supervision_unit
        report.total_progress = data.total_progress
        report.quality_status = data.quality_status
        report.safety_status = data.safety_status
        report.investment_status = data.investment_status
        report.content = data.content
        report.anomaly_reason = data.anomaly_reason
        report.updated_at = datetime.utcnow()

        self._add_audit_log(db, report.id, current_user, "update_report",
                           remark="更新进度报告内容")
        db.commit()
        db.refresh(report)

        return ProgressReportResponse.model_validate(report)

    @post("/{report_id:int}/submit")
    async def submit_report(
        self,
        report_id: int,
        data: StatusUpdateRequest,
        request: Request,
        db: Session
    ) -> ProgressReportResponse:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")

        if current_user.role not in ["progress_registrar"]:
            raise HTTPException(status_code=403, detail="Permission denied: only registrar can submit progress report")

        if report.status != "pending_review" or report.business_line != "registration":
            raise HTTPException(status_code=400, detail="Progress report cannot be submitted in current status")

        old_status = report.status
        report.business_line = "verification"
        report.submitted_at = datetime.utcnow()
        report.updated_at = datetime.utcnow()

        self._add_audit_log(db, report.id, current_user, "submit_report",
                           old_status=old_status, new_status=report.status,
                           remark=data.comment or "提交审核")
        db.commit()
        db.refresh(report)

        return ProgressReportResponse.model_validate(report)

    @post("/{report_id:int}/review")
    async def review_report(
        self,
        report_id: int,
        data: StatusUpdateRequest,
        request: Request,
        db: Session
    ) -> ProgressReportResponse:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")

        if current_user.role not in ["review_supervisor"]:
            raise HTTPException(status_code=403, detail="Permission denied: only supervisor can review progress report")

        if report.status not in ["pending_review", "correction_required"] or report.business_line != "verification":
            raise HTTPException(status_code=400, detail="Progress report cannot be reviewed in current status")

        old_status = report.status
        report.status = "reviewed"
        report.business_line = "archiving"
        report.reviewed_at = datetime.utcnow()
        report.reviewed_by = current_user.id
        report.review_comment = data.comment
        report.updated_at = datetime.utcnow()

        self._add_audit_log(db, report.id, current_user, "review_approve",
                           old_status=old_status, new_status=report.status,
                           remark=data.comment or "审核通过")
        db.commit()
        db.refresh(report)

        return ProgressReportResponse.model_validate(report)

    @post("/{report_id:int}/reject")
    async def reject_report(
        self,
        report_id: int,
        data: StatusUpdateRequest,
        request: Request,
        db: Session
    ) -> ProgressReportResponse:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")

        if current_user.role not in ["review_supervisor", "review_chief"]:
            raise HTTPException(status_code=403, detail="Permission denied: only supervisor or chief can reject progress report")

        if current_user.role == "review_supervisor" and report.business_line != "verification":
            raise HTTPException(status_code=403, detail="Permission denied: supervisor can only reject progress report in verification line")

        if current_user.role == "review_chief" and report.business_line != "archiving":
            raise HTTPException(status_code=403, detail="Permission denied: chief can only reject progress report in archiving line")

        if report.status not in ["pending_review", "reviewed"]:
            raise HTTPException(status_code=400, detail="Progress report cannot be rejected in current status")

        old_status = report.status
        report.status = "correction_required"
        report.business_line = "registration"
        report.updated_at = datetime.utcnow()

        stage = "verification" if current_user.role == "review_supervisor" else "archiving"
        action = "review_reject" if current_user.role == "review_supervisor" else "archive_reject"

        from app.models import Correction
        correction = Correction(
            report_id=report_id,
            correction_no=self._get_correction_no(),
            reason=data.comment or "退回补正",
            content=data.comment,
            anomaly_reason=data.anomaly_reason,
            raised_by=current_user.id,
            status="pending",
            stage=stage
        )
        db.add(correction)
        db.flush()

        if data.attachment_ids:
            from app.models import Attachment
            db.query(Attachment).filter(Attachment.id.in_(data.attachment_ids)).update(
                {"correction_id": correction.id},
                synchronize_session=False
            )

        if data.anomaly_reason:
            report.anomaly_reason = data.anomaly_reason

        reject_remark = f"退回补正并创建补正记录: {data.comment or '退回补正'}"
        if data.anomaly_reason:
            reject_remark += f", 异常原因: {data.anomaly_reason}"

        self._add_audit_log(db, report.id, current_user, action,
                           old_status=old_status, new_status=report.status,
                           remark=reject_remark)
        db.commit()
        db.refresh(report)

        return ProgressReportResponse.model_validate(report)

    @post("/{report_id:int}/archive")
    async def archive_report(
        self,
        report_id: int,
        data: StatusUpdateRequest,
        request: Request,
        db: Session
    ) -> ProgressReportResponse:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")

        if current_user.role not in ["review_chief"]:
            raise HTTPException(status_code=403, detail="Permission denied: only chief can archive progress report")

        if report.status != "reviewed" or report.business_line != "archiving":
            raise HTTPException(status_code=400, detail="Progress report cannot be archived in current status")

        if report.is_overdue:
            raise HTTPException(status_code=400, detail="Overdue progress report cannot be archived directly")

        old_status = report.status
        report.status = "archived"
        report.archived_at = datetime.utcnow()
        report.archived_by = current_user.id
        report.archive_comment = data.comment
        report.updated_at = datetime.utcnow()

        self._add_audit_log(db, report.id, current_user, "archive",
                           old_status=old_status, new_status=report.status,
                           remark=data.comment or "复核归档")
        db.commit()
        db.refresh(report)

        return ProgressReportResponse.model_validate(report)

    @post("/batch-archive")
    async def batch_archive(
        self,
        data: BatchActionRequest,
        request: Request,
        db: Session
    ) -> dict:
        current_user = get_user_from_request(request, db)
        if current_user.role not in ["review_chief"]:
            raise HTTPException(status_code=403, detail="Permission denied: only chief can batch archive progress reports")

        reports = db.query(ProgressReport).filter(ProgressReport.id.in_(data.ids)).all()

        overdue_reports = [r for r in reports if r.is_overdue]
        if overdue_reports:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot batch archive overdue progress reports: {', '.join([r.report_no for r in overdue_reports])}"
            )

        success_count = 0
        for report in reports:
            if report.status == "reviewed" and report.business_line == "archiving":
                old_status = report.status
                report.status = "archived"
                report.archived_at = datetime.utcnow()
                report.archived_by = current_user.id
                report.archive_comment = data.comment
                report.updated_at = datetime.utcnow()

                self._add_audit_log(db, report.id, current_user, "batch_archive",
                                   old_status=old_status, new_status="archived",
                                   remark=data.comment or "批量归档进度报告")
                success_count += 1

        db.commit()
        return {"success": success_count, "total": len(data.ids)}

    @post("/{report_id:int}/sync")
    async def sync_report(
        self,
        report_id: int,
        data: StatusUpdateRequest,
        request: Request,
        db: Session
    ) -> ProgressReportResponse:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")

        if current_user.role not in ["review_chief"]:
            raise HTTPException(status_code=403, detail="Permission denied: only chief can sync progress report")

        if report.status != "archived":
            raise HTTPException(status_code=400, detail="Progress report cannot be synced in current status")

        old_status = report.status
        report.status = "synced"
        report.updated_at = datetime.utcnow()

        self._add_audit_log(db, report.id, current_user, "sync",
                           old_status=old_status, new_status="synced",
                           remark=data.comment or "已同步")
        db.commit()
        db.refresh(report)

        return ProgressReportResponse.model_validate(report)

    @post("/{report_id:int}/attachments")
    async def upload_attachment(
        self,
        report_id: int,
        request: Request,
        db: Session,
        data: UploadFile = Body(media_type=RequestEncodingType.MULTI_PART),
        stage: Optional[str] = "registration"
    ) -> AttachmentResponse:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")
        self._check_report_access(report, current_user)

        allowed_roles = ["progress_registrar", "review_supervisor", "review_chief"]
        if current_user.role not in allowed_roles:
            raise HTTPException(status_code=403, detail="Permission denied: only registrar, supervisor, or chief can upload attachments")

        user_business_line = self._get_business_line(current_user.role)
        if user_business_line != "all" and report.business_line != user_business_line:
            if report.status != "correction_required":
                raise HTTPException(status_code=403, detail="Permission denied: cannot upload attachment for progress report outside current business line")

        upload_dir = f"/tmp/attachments/{report_id}"
        os.makedirs(upload_dir, exist_ok=True)

        file_path = os.path.join(upload_dir, f"{uuid.uuid4().hex}_{data.filename}")
        with open(file_path, "wb") as f:
            shutil.copyfileobj(data.file, f)

        file_size = os.path.getsize(file_path)
        attachment = Attachment(
            report_id=report_id,
            file_name=data.filename or "unnamed",
            file_path=file_path,
            file_type=data.content_type,
            file_size=file_size,
            uploaded_by=current_user.id,
            stage=stage
        )
        db.add(attachment)
        db.flush()

        self._add_audit_log(db, report_id, current_user, "upload_attachment",
                           remark=f"上传附件: {attachment.file_name} ({getStageText(stage)})")

        db.commit()
        db.refresh(attachment)

        return AttachmentResponse.model_validate(attachment)

    def _check_report_access(self, report: ProgressReport, current_user: User) -> None:
        user_business_line = self._get_business_line(current_user.role)
        if user_business_line != "all":
            if report.status == "correction_required":
                if current_user.role not in ["progress_registrar", "review_supervisor", "review_chief"]:
                    raise HTTPException(status_code=403, detail="Permission denied")
            elif report.business_line != user_business_line:
                raise HTTPException(status_code=403, detail="Permission denied")

    @get("/{report_id:int}/attachments")
    async def list_attachments(
        self,
        report_id: int,
        request: Request,
        db: Session
    ) -> List[AttachmentResponse]:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")
        self._check_report_access(report, current_user)

        attachments = db.query(Attachment).filter(Attachment.report_id == report_id).all()
        return [AttachmentResponse.model_validate(a) for a in attachments]

    @get("/attachments/{attachment_id:int}")
    async def download_attachment(
        self,
        attachment_id: int,
        request: Request,
        db: Session
    ) -> File:
        current_user = get_user_from_request(request, db)
        attachment = db.query(Attachment).filter(Attachment.id == attachment_id).first()
        if not attachment:
            raise HTTPException(status_code=404, detail="Attachment not found")

        report = db.query(ProgressReport).filter(ProgressReport.id == attachment.report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")
        self._check_report_access(report, current_user)

        if not os.path.exists(attachment.file_path):
            raise HTTPException(status_code=404, detail="Attachment file not found on disk")

        return File(
            path=attachment.file_path,
            filename=attachment.file_name,
            media_type=attachment.file_type or "application/octet-stream"
        )

    @delete("/attachments/{attachment_id:int}", status_code=200)
    async def delete_attachment(
        self,
        attachment_id: int,
        request: Request,
        db: Session
    ) -> dict:
        current_user = get_user_from_request(request, db)
        attachment = db.query(Attachment).filter(Attachment.id == attachment_id).first()
        if not attachment:
            raise HTTPException(status_code=404, detail="Attachment not found")

        report = db.query(ProgressReport).filter(ProgressReport.id == attachment.report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")
        self._check_report_access(report, current_user)

        if attachment.uploaded_by != current_user.id and current_user.role != "review_chief":
            raise HTTPException(status_code=403, detail="Permission denied: only the uploader or review chief can delete this attachment")

        if os.path.exists(attachment.file_path):
            os.remove(attachment.file_path)

        self._add_audit_log(db, report.id, current_user, "delete_attachment",
                           remark=f"删除附件: {attachment.file_name}")

        db.delete(attachment)
        db.commit()
        return {"status": "success", "message": "Attachment deleted successfully"}


reports_router = Router(path="/reports", route_handlers=[ReportsController])
