import io
import json
from typing import Optional, List
from litestar import Router, get, post
from litestar.controller import Controller
from litestar.di import Provide
from litestar.exceptions import NotAuthorizedException, NotFoundException
from litestar.datastructures import UploadFile, MultiDict
from litestar.enums import RequestEncodingType
from litestar.params import Body
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import get_current_user, get_token
from app.services.batch_service import (
    import_batch_from_rows,
    get_batch_list,
    get_batch_by_id,
    get_batch_records,
)
from app.schemas import BatchOut


class BatchController(Controller):
    path = "/batches"
    dependencies = {"db": Provide(get_db), "token": Provide(get_token)}

    @get()
    async def list_batches(
        self, db: Session, token: str, page: int = 1, page_size: int = 20
    ) -> dict:
        get_current_user(db, token)
        items, total = get_batch_list(db, page=page, page_size=page_size)
        return {
            "items": [BatchOut.model_validate(i) for i in items],
            "total": total,
            "page": page,
            "page_size": page_size,
        }

    @get("/{batch_id:int}")
    async def get_batch(self, db: Session, batch_id: int, token: str) -> BatchOut:
        get_current_user(db, token)
        batch = get_batch_by_id(db, batch_id)
        if not batch:
            raise NotFoundException("批次不存在")
        return BatchOut.model_validate(batch)

    @get("/{batch_id:int}/records")
    async def get_batch_import_records(
        self, db: Session, batch_id: int, token: str, status: Optional[str] = None
    ) -> list:
        get_current_user(db, token)
        records = get_batch_records(db, batch_id, status=status)
        result = []
        for r in records:
            try:
                raw = json.loads(r.raw_data) if r.raw_data else {}
            except Exception:
                raw = {}
            result.append({
                "id": r.id,
                "row_index": r.row_index,
                "status": r.status,
                "error_message": r.error_message,
                "order_no": r.order_no,
                "raw_data": raw,
                "created_at": r.created_at,
            })
        return result

    @post("/import")
    async def import_batch(
        self,
        db: Session,
        token: str,
        data: dict = Body(),
    ) -> dict:
        user = get_current_user(db, token)

        rows = data.get("rows", [])
        batch_name = data.get("batch_name", "未命名批次")
        source = data.get("source", "import")

        if not rows:
            return {
                "success": False,
                "message": "没有导入数据",
            }

        result = import_batch_from_rows(db, rows, batch_name, source, user)

        return {
            "success": True,
            "batch": BatchOut.model_validate(result["batch"]),
            "success_count": result["success_count"],
            "failed_count": result["failed_count"],
            "duplicate_count": result["duplicate_count"],
            "total_count": result["total_count"],
            "failed_items": result["failed_items"],
            "duplicate_items": result["duplicate_items"],
        }

    @post("/import-file")
    async def import_batch_file(
        self,
        db: Session,
        token: str,
        files: MultiDict[UploadFile] = Body(media_type=RequestEncodingType.MULTI_PART),
    ) -> dict:
        user = get_current_user(db, token)

        file_items = list(files.values()) if files else []
        if not file_items:
            return {"success": False, "message": "未上传文件"}

        upload_file = file_items[0]
        content = await upload_file.read()

        rows = []
        filename = upload_file.filename.lower()

        try:
            if filename.endswith(".json"):
                import json as json_mod
                rows = json_mod.loads(content.decode("utf-8"))
            elif filename.endswith(".csv"):
                import csv
                reader = csv.DictReader(io.StringIO(content.decode("utf-8")))
                rows = [dict(row) for row in reader]
            elif filename.endswith((".xlsx", ".xls")):
                import pandas as pd
                df = pd.read_excel(io.BytesIO(content))
                rows = df.where(pd.notnull(df), None).to_dict(orient="records")
            else:
                return {"success": False, "message": "不支持的文件格式"}
        except Exception as e:
            return {"success": False, "message": f"文件解析失败：{str(e)}"}

        batch_name = upload_file.filename.rsplit(".", 1)[0]
        result = import_batch_from_rows(db, rows, batch_name, "file_import", user)

        return {
            "success": True,
            "batch": BatchOut.model_validate(result["batch"]),
            "success_count": result["success_count"],
            "failed_count": result["failed_count"],
            "duplicate_count": result["duplicate_count"],
            "total_count": result["total_count"],
            "failed_items": result["failed_items"],
            "duplicate_items": result["duplicate_items"],
        }


batch_router = Router(path="/api", route_handlers=[BatchController])
