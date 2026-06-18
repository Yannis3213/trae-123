from typing import List
from litestar import Request, Router, get
from litestar.controller import Controller
from litestar.di import Provide
from litestar.exceptions import HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.orm import joinedload
from app.database import get_db
from app.models import User, ProgressReport, AuditLog
from app.schemas import AuditLogResponse
from app.auth import get_current_user_from_token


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


class AuditController(Controller):
    path = "/api/audit"
    dependencies = {"db": Provide(get_db)}

    @get("/report/{report_id:int}")
    async def get_report_audit_logs(
        self,
        report_id: int,
        request: Request,
        db: Session
    ) -> List[AuditLogResponse]:
        current_user = get_user_from_request(request, db)
        report = db.query(ProgressReport).filter(ProgressReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Progress report not found")

        user_business_line = self._get_business_line(current_user.role)
        if user_business_line != "all":
            if report.status == "correction_required":
                if current_user.role not in ["progress_registrar", "review_supervisor", "review_chief"]:
                    raise HTTPException(status_code=403, detail="Permission denied")
            elif report.business_line != user_business_line:
                raise HTTPException(status_code=403, detail="Permission denied")

        logs = db.query(AuditLog) \
            .options(joinedload(AuditLog.user)) \
            .filter(AuditLog.report_id == report_id) \
            .order_by(AuditLog.created_at.desc()) \
            .all()

        return [AuditLogResponse.model_validate(log) for log in logs]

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


audit_router = Router(path="/audit", route_handlers=[AuditController])
