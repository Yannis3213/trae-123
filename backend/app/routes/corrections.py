from typing import List, Optional
from litestar import Request, Router, get, post
from litestar.controller import Controller
from litestar.di import Provide
from litestar.exceptions import HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, ProgressReport, Correction, AuditLog, Attachment
from app.schemas import CorrectionRequest, CorrectionResponse
from app.auth import get_current_user_from_token
from datetime import datetime
import uuid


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


def _get_business_line(role: Optional[str]) -> str:
    if role == "progress_registrar":
        return "registration"
    elif role == "review_supervisor":
        return "verification"
    elif role == "review_chief":
        return "archiving"
    elif role == "chief_representative":
        return "all"
    return "registration"


def _check_report_access(report: ProgressReport, current_user: User) -> None:
    user_business_line = _get_business_line(current_user.role)
    if user_business_line != "all":
        if report.status == "correction_required":
            if current_user.role not in ["progress_registrar", "review_supervisor", "review_chief"]:
                raise HTTPException(status_code=403, detail="Permission denied")
        elif report.business_line != user_business_line:
            raise HTTPException(status_code=403, detail="Permission denied")


class CorrectionsController(Controller):
    path = "/api/corrections"
    dependencies = {"db": Provide(get_db)}

    def _get_correction_no(self) -> str:
        return f"COR-{datetime.now().strftime('%Y%m%d')}-{uuid.uuid4().hex[:4].upper()}"

    @get("/report/{report_id:int}")
    async def get_report_corrections(
        self,
        report_id: int,
        request: Request,
        db: Session
    ) -> List[CorrectionResponse]:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")
        _check_report_access(report, current_user)

        corrections = db.query(Correction) \
            .filter(Correction.report_id == report_id) \
            .order_by(Correction.raised_at.desc()) \
            .all()

        return [CorrectionResponse.model_validate(c) for c in corrections]

    @post("/report/{report_id:int}")
    async def create_correction(
        self,
        report_id: int,
        data: CorrectionRequest,
        request: Request,
        db: Session
    ) -> CorrectionResponse:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")
        _check_report_access(report, current_user)

        if current_user.role not in ["review_supervisor", "review_chief"]:
            raise HTTPException(status_code=403, detail="Permission denied: only supervisor or chief can create correction")

        if not data.reason or not data.reason.strip():
            raise HTTPException(status_code=400, detail="Correction reason cannot be empty: please provide a valid reason for creating the correction")

        stage = "verification" if current_user.role == "review_supervisor" else "archiving"
        correction = Correction(
            report_id=report_id,
            correction_no=self._get_correction_no(),
            reason=data.reason.strip(),
            content=data.content,
            anomaly_reason=data.anomaly_reason,
            raised_by=current_user.id,
            status="pending",
            stage=stage
        )
        db.add(correction)
        db.flush()

        if data.attachment_ids:
            db.query(Attachment).filter(Attachment.id.in_(data.attachment_ids)).update(
                {"correction_id": correction.id},
                synchronize_session=False
            )

        if data.anomaly_reason:
            report.anomaly_reason = data.anomaly_reason

        old_status = report.status
        report.status = "correction_required"
        report.business_line = "registration"
        report.updated_at = datetime.utcnow()

        audit = AuditLog(
            report_id=report_id,
            user_id=current_user.id,
            action="create_correction",
            old_status=old_status,
            new_status="correction_required",
            remark=f"创建补正记录: {data.reason.strip()}" + (f", 异常原因: {data.anomaly_reason}" if data.anomaly_reason else "")
        )
        db.add(audit)
        db.commit()
        db.refresh(correction)

        return CorrectionResponse.model_validate(correction)

    @post("/{correction_id:int}/resolve")
    async def resolve_correction(
        self,
        correction_id: int,
        data: CorrectionRequest,
        request: Request,
        db: Session
    ) -> CorrectionResponse:
        current_user = get_user_from_request(request, db)
        correction = db.query(Correction).filter(Correction.id == correction_id).first()
        if not correction:
            raise HTTPException(status_code=404, detail="Correction record not found")

        if current_user.role not in ["progress_registrar"]:
            raise HTTPException(status_code=403, detail="Permission denied: only registrar can resolve correction")

        if correction.status != "pending":
            raise HTTPException(status_code=400, detail="Correction record already resolved")

        if not data.content or not data.content.strip():
            raise HTTPException(status_code=400, detail="Correction content cannot be empty: please describe what was corrected")

        correction.status = "resolved"
        correction.resolved_by = current_user.id
        correction.resolved_at = datetime.utcnow()
        correction.resolved_content = data.content.strip()
        correction.content = data.content.strip()

        if data.attachment_ids:
            db.query(Attachment).filter(Attachment.id.in_(data.attachment_ids)).update(
                {"correction_id": correction.id},
                synchronize_session=False
            )

        report = db.query(ProgressReport).filter(ProgressReport.id == correction.report_id).first()
        if report:
            old_status = report.status
            report.status = "pending_review"
            report.business_line = "verification"
            report.updated_at = datetime.utcnow()
            if report.anomaly_reason:
                report.anomaly_reason = None

            audit = AuditLog(
                report_id=report.id,
                user_id=current_user.id,
                action="resolve_correction",
                old_status=old_status,
                new_status="pending_review",
                remark=f"完成补正记录: {correction.reason}, 补正内容: {data.content.strip()}"
            )
            db.add(audit)

        db.commit()
        db.refresh(correction)

        return CorrectionResponse.model_validate(correction)


corrections_router = Router(path="/corrections", route_handlers=[CorrectionsController])
