from litestar import Request, get, post, Controller, Router
from litestar.exceptions import HTTPException
from typing import Optional, List
from datetime import datetime
import os
import uuid
from openpyxl import load_workbook

from database import (
    SessionLocal, ReturnOrder, OrderStatus, OrderType, Role,
    BatchImport, ImportStatus, ImportDetail, User
)
from schemas import BatchImportList, BatchImportDetail
from auth import get_current_user


class ImportController(Controller):
    path = "/"

    def _validate_row(self, row_data: dict, db) -> tuple[bool, str]:
        order_no = row_data.get("order_no", "").strip()
        customer_name = row_data.get("customer_name", "").strip()
        product_name = row_data.get("product_name", "").strip()
        product_sku = row_data.get("product_sku", "").strip()
        quantity = row_data.get("quantity")

        if not order_no:
            return False, "退货入库单号不能为空"
        if not customer_name:
            return False, "客户名称不能为空"
        if not product_name:
            return False, "产品名称不能为空"
        if not product_sku:
            return False, "产品SKU不能为空"
        if not quantity or not str(quantity).isdigit() or int(quantity) <= 0:
            return False, "数量必须为正整数"

        existing = db.query(ReturnOrder).filter(ReturnOrder.order_no == order_no).first()
        if existing:
            return False, f"退货入库单号 {order_no} 已存在"

        return True, ""

    @post("/batch")
    async def batch_import(
        self,
        request: Request,
    ) -> dict:
        user = get_current_user(request)
        db = SessionLocal()

        form_data = await request.form()
        file_item = form_data.get("file")
        if not file_item:
            raise HTTPException(status_code=400, detail="请上传Excel文件")

        uploads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
        os.makedirs(uploads_dir, exist_ok=True)

        filename = getattr(file_item, "filename", "upload.xlsx")
        file_ext = os.path.splitext(filename)[1] or ".xlsx"
        saved_filename = f"{uuid.uuid4().hex}{file_ext}"
        saved_path = os.path.join(uploads_dir, saved_filename)

        file_content = await file_item.read()
        with open(saved_path, "wb") as f:
            f.write(file_content)

        batch_no = f"BATCH{datetime.now().strftime('%Y%m%d%H%M%S')}{uuid.uuid4().hex[:6].upper()}"
        batch_import = BatchImport(
            batch_no=batch_no,
            file_name=filename,
            total_count=0,
            success_count=0,
            failed_count=0,
            status=ImportStatus.PARTIAL,
            imported_by_id=user.id,
            imported_by_name=user.real_name
        )
        db.add(batch_import)
        db.flush()

        try:
            wb = load_workbook(saved_path)
            ws = wb.active

            headers = []
            header_row = next(ws.iter_rows(min_row=1, max_row=1, values_only=True))
            for h in header_row:
                headers.append(str(h).strip() if h else "")

            header_mapping = {
                "退货入库单号": "order_no",
                "客户名称": "customer_name",
                "产品名称": "product_name",
                "产品SKU": "product_sku",
                "数量": "quantity",
                "退货原因": "return_reason",
                "单据类型": "order_type"
            }

            success_count = 0
            failed_count = 0
            row_num = 1

            keeper = db.query(User).filter(User.role == Role.WAREHOUSE_KEEPER).first()

            for row in ws.iter_rows(min_row=2, values_only=True):
                row_num += 1
                row_data = {}
                for idx, cell_value in enumerate(row):
                    if idx < len(headers) and headers[idx] in header_mapping:
                        field = header_mapping[headers[idx]]
                        row_data[field] = str(cell_value).strip() if cell_value is not None else ""

                if not any(row_data.values()):
                    continue

                batch_import.total_count += 1

                is_valid, error_msg = self._validate_row(row_data, db)

                import_detail = ImportDetail(
                    batch_import_id=batch_import.id,
                    row_number=row_num,
                    order_no=row_data.get("order_no", f"ROW{row_num}"),
                    success=False
                )

                if is_valid:
                    try:
                        order_type_value = row_data.get("order_type", "正常")
                        try:
                            order_type = OrderType(order_type_value)
                        except ValueError:
                            order_type = OrderType.NORMAL

                        order = ReturnOrder(
                            order_no=row_data["order_no"],
                            order_type=order_type,
                            status=OrderStatus.PENDING_ASSIGN,
                            customer_name=row_data["customer_name"],
                            product_name=row_data["product_name"],
                            product_sku=row_data["product_sku"],
                            quantity=int(row_data["quantity"]),
                            return_reason=row_data.get("return_reason"),
                            warehouse_entry_evidence=f"通过批量导入创建，批次号：{batch_no}",
                            current_handler_id=keeper.id if keeper else user.id,
                            created_by_id=user.id,
                            version=1
                        )
                        db.add(order)
                        db.flush()

                        import_detail.order_id = order.id
                        import_detail.success = True
                        success_count += 1
                    except Exception as e:
                        import_detail.success = False
                        import_detail.error_message = f"数据库写入失败: {str(e)}"
                        failed_count += 1
                else:
                    import_detail.success = False
                    import_detail.error_message = error_msg
                    failed_count += 1

                db.add(import_detail)

            batch_import.success_count = success_count
            batch_import.failed_count = failed_count

            if success_count > 0 and failed_count == 0:
                batch_import.status = ImportStatus.SUCCESS
            elif success_count == 0 and failed_count > 0:
                batch_import.status = ImportStatus.FAILED
            else:
                batch_import.status = ImportStatus.PARTIAL

            db.commit()
            db.refresh(batch_import)

            return {
                "success": True,
                "message": f"批量导入完成：成功 {success_count} 条，失败 {failed_count} 条",
                "data": {
                    "batch_no": batch_no,
                    "total_count": batch_import.total_count,
                    "success_count": success_count,
                    "failed_count": failed_count,
                    "status": batch_import.status.value
                }
            }

        except HTTPException:
            db.rollback()
            raise
        except Exception as e:
            db.rollback()
            raise HTTPException(status_code=500, detail=f"批量导入失败: {str(e)}")
        finally:
            db.close()

    @get("/")
    async def list_imports(self, request: Request) -> dict:
        user = get_current_user(request)
        db = SessionLocal()
        try:
            imports = db.query(BatchImport).order_by(BatchImport.imported_at.desc()).all()
            result = [
                BatchImportList.model_validate(i).model_dump()
                for i in imports
            ]
            return {"success": True, "data": result}
        finally:
            db.close()

    @get("/{import_id:int}")
    async def get_import_detail(self, request: Request, import_id: int) -> dict:
        user = get_current_user(request)
        db = SessionLocal()
        try:
            batch_import = db.query(BatchImport).filter(BatchImport.id == import_id).first()
            if not batch_import:
                raise HTTPException(status_code=404, detail="批量导入记录不存在")

            data = BatchImportDetail.model_validate(batch_import).model_dump()
            return {"success": True, "data": data}
        finally:
            db.close()

    @get("/template")
    async def get_template_info(self, request: Request) -> dict:
        user = get_current_user(request)
        return {
            "success": True,
            "data": {
                "headers": [
                    "退货入库单号",
                    "客户名称",
                    "产品名称",
                    "产品SKU",
                    "数量",
                    "退货原因",
                    "单据类型"
                ],
                "order_types": [t.value for t in OrderType]
            }
        }


import_router = Router(path="/api/imports", route_handlers=[ImportController])
