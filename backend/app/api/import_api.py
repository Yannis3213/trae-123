from typing import Dict, Any, Optional
from litestar import Router, get, post
from litestar.exceptions import HTTPException
from litestar.params import Query, Body, Dependency
from litestar.datastructures import UploadFile
from litestar.enums import RequestEncodingType
from litestar.params import Body as LitestarBody

import os
import uuid
from datetime import datetime

from app.api.deps import get_current_user, get_current_role
from app.core.constants import Role
from app.core.config import settings
from app.db.database import get_db_context
from app.schemas.common import ApiResponse
from app.services.import_service import ImportService


@post("/upload")
async def upload_import_file(
    file: UploadFile,
    import_source: str = "excel",
    user: Dict[str, Any] = Dependency(get_current_user),
    role: Role = Dependency(get_current_role),
) -> ApiResponse[Dict[str, Any]]:
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    
    file_ext = os.path.splitext(file.filename)[1] if file.filename else '.xlsx'
    temp_filename = f"import_{uuid.uuid4().hex}{file_ext}"
    temp_path = os.path.join(settings.UPLOAD_DIR, temp_filename)
    
    try:
        content = await file.read()
        with open(temp_path, "wb") as f:
            f.write(content)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"文件上传失败: {str(e)}")
    
    with get_db_context() as db:
        try:
            import_service = ImportService(db)
            result = import_service.import_bills_from_excel(
                file_path=temp_path,
                file_name=file.filename or temp_filename,
                import_source=import_source,
                importer=user["username"],
                importer_role=role,
            )
            return ApiResponse(data=result, message=f"导入完成：成功{result['success_count']}条，失败{result['failed_count']}条，冲突{result['conflict_count']}条")
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        finally:
            if os.path.exists(temp_path):
                try:
                    os.remove(temp_path)
                except:
                    pass


@get("/batches")
async def get_import_batches(
    skip: int = Query(default=0),
    limit: int = Query(default=50),
    user: Dict[str, Any] = Dependency(get_current_user),
) -> ApiResponse[list]:
    with get_db_context() as db:
        import_service = ImportService(db)
        batches = import_service.get_import_batches(skip=skip, limit=limit)
        return ApiResponse(data=batches)


@get("/ledgers")
async def get_offline_ledgers(
    batch_no: Optional[str] = Query(default=None),
    bill_no: Optional[str] = Query(default=None),
    has_diff: Optional[bool] = Query(default=None),
    skip: int = Query(default=0),
    limit: int = Query(default=100),
    user: Dict[str, Any] = Dependency(get_current_user),
) -> ApiResponse[list]:
    with get_db_context() as db:
        import_service = ImportService(db)
        ledgers = import_service.get_offline_ledgers(
            batch_no=batch_no,
            bill_no=bill_no,
            has_diff=has_diff,
            skip=skip,
            limit=limit,
        )
        return ApiResponse(data=ledgers)


router = Router(path="/import", route_handlers=[
    upload_import_file,
    get_import_batches,
    get_offline_ledgers,
])
