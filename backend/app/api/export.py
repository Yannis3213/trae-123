from typing import Dict, Any, Optional
from litestar import Router, get, post
from litestar.exceptions import HTTPException
from litestar.params import Query, Dependency
from litestar.response import File

import os
from datetime import datetime

from app.api.deps import get_current_user, get_current_role
from app.core.constants import Role
from app.db.database import get_db_context
from app.schemas.common import ApiResponse, FilterParams, ExportResponse
from app.services.export_service import ExportService


@post("/bills")
async def export_bills(
    data: FilterParams,
    user: Dict[str, Any] = Dependency(get_current_user),
    role: Role = Dependency(get_current_role),
) -> ApiResponse[ExportResponse]:
    with get_db_context() as db:
        try:
            export_service = ExportService(db)
            result = export_service.export_bills_to_excel(
                filters=data,
                exporter=user["username"],
                exporter_role=role,
            )
            return ApiResponse(data=ExportResponse(**result), message=f"导出成功，共{result['total_count']}条数据")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"导出失败: {str(e)}")


@get("/download/{filename:str}")
async def download_export_file(
    filename: str,
    user: Dict[str, Any] = Dependency(get_current_user),
) -> File:
    from app.core.config import settings
    filepath = os.path.join(settings.EXPORT_DIR, filename)
    
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="文件不存在")
    
    if not filename.startswith("能耗账单_") and not filename.startswith("审计日志_"):
        raise HTTPException(status_code=403, detail="禁止下载非导出文件")
    
    return File(
        path=filepath,
        filename=filename,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


@get("/audit-logs")
async def export_audit_logs(
    bill_id: Optional[int] = Query(default=None),
    batch_no: Optional[str] = Query(default=None),
    operator: Optional[str] = Query(default=None),
    operation_type: Optional[str] = Query(default=None),
    bill_no: Optional[str] = Query(default=None),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    user: Dict[str, Any] = Dependency(get_current_user),
    role: Role = Dependency(get_current_role),
) -> ApiResponse[ExportResponse]:
    with get_db_context() as db:
        try:
            export_service = ExportService(db)
            result = export_service.export_audit_logs_to_excel(
                bill_id=bill_id,
                batch_no=batch_no,
                operator=operator,
                operation_type=operation_type,
                bill_no=bill_no,
                start_date=start_date,
                end_date=end_date,
                exporter=user["username"],
                exporter_role=role,
            )
            return ApiResponse(data=ExportResponse(**result), message=f"导出成功，共{result['total_count']}条审计日志")
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"导出失败: {str(e)}")


router = Router(path="/export", route_handlers=[
    export_bills,
    download_export_file,
    export_audit_logs,
])
