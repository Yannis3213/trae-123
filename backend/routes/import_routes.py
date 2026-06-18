from litestar import Request, get, post, Controller, Router
from litestar.exceptions import HTTPException
from typing import Optional, List
from datetime import datetime
import os
import uuid
import json
from openpyxl import load_workbook

from database import (
    SessionLocal, ReturnOrder, OrderStatus, OrderType, Role,
    BatchImport, ImportStatus, ImportDetail, User, ProcessingTrack
)
from schemas import BatchImportList, BatchImportDetail, CorrectImportRequest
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
                    success=False,
                    raw_data=json.dumps(row_data, ensure_ascii=False),
                    customer_name=row_data.get("customer_name") or None,
                    product_name=row_data.get("product_name") or None,
                    product_sku=row_data.get("product_sku") or None,
                    quantity=int(row_data["quantity"]) if row_data.get("quantity") and str(row_data["quantity"]).isdigit() else None,
                    return_reason=row_data.get("return_reason") or None,
                    order_type=row_data.get("order_type") or None,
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
                    "id": batch_import.id,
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

    @get("/details/{detail_id:int}")
    async def get_import_detail_item(self, request: Request, detail_id: int) -> dict:
        user = get_current_user(request)
        db = SessionLocal()
        try:
            detail = db.query(ImportDetail).filter(ImportDetail.id == detail_id).first()
            if not detail:
                raise HTTPException(status_code=404, detail="导入明细不存在")

            batch = db.query(BatchImport).filter(
                BatchImport.id == detail.batch_import_id
            ).first()

            if user.role != Role.WAREHOUSE_KEEPER and detail.success:
                if detail.order_id:
                    order = db.query(ReturnOrder).filter(
                        ReturnOrder.id == detail.order_id
                    ).first()
                    if order:
                        if user.role == Role.WAREHOUSE_MANAGER and order.status != OrderStatus.TRANSFERRED:
                            raise HTTPException(status_code=403, detail="无权查看该导入明细")
                        if user.role == Role.OPERATION_MANAGER and order.status != OrderStatus.VISITED:
                            raise HTTPException(status_code=403, detail="无权查看该导入明细")

            corrected_orders = db.query(ReturnOrder).filter(
                ReturnOrder.corrected_from_import_detail_id == detail.id
            ).all()

            result = {
                "id": detail.id,
                "batch_import_id": detail.batch_import_id,
                "batch_no": batch.batch_no if batch else "",
                "row_number": detail.row_number,
                "order_no": detail.order_no,
                "success": detail.success,
                "error_message": detail.error_message,
                "order_id": detail.order_id,
                "customer_name": detail.customer_name,
                "product_name": detail.product_name,
                "product_sku": detail.product_sku,
                "quantity": detail.quantity,
                "return_reason": detail.return_reason,
                "order_type": detail.order_type,
                "raw_data": detail.raw_data,
                "corrected_by_id": detail.corrected_by_id,
                "corrected_by_name": detail.corrected_by_name,
                "corrected_at": detail.corrected_at.isoformat() if detail.corrected_at else None,
                "corrected_orders": [
                    {
                        "id": o.id,
                        "order_no": o.order_no,
                        "status": o.status.value,
                        "order_type": o.order_type.value,
                        "created_at": o.created_at.isoformat()
                    }
                    for o in corrected_orders
                ]
            }

            return {"success": True, "data": result}
        finally:
            db.close()

    @post("/details/{detail_id:int}/correct")
    async def correct_import_detail(
        self,
        request: Request,
        detail_id: int,
        data: CorrectImportRequest
    ) -> dict:
        import re

        user = get_current_user(request)
        if user.role != Role.WAREHOUSE_KEEPER:
            raise HTTPException(status_code=403, detail="仅库管员可执行补正操作")

        db = SessionLocal()
        try:
            detail = db.query(ImportDetail).filter(ImportDetail.id == detail_id).first()
            if not detail:
                raise HTTPException(status_code=404, detail="导入明细不存在")

            if detail.success:
                raise HTTPException(status_code=400, detail="该导入行已成功，无需补正")

            if detail.corrected_at is not None:
                raise HTTPException(
                    status_code=409,
                    detail="该失败行已补正，请勿重复操作"
                )

            existing_corrected = db.query(ReturnOrder).filter(
                ReturnOrder.corrected_from_import_detail_id == detail.id
            ).first()
            if existing_corrected:
                raise HTTPException(
                    status_code=409,
                    detail=f"该失败行已创建补正单据 {existing_corrected.order_no}，请勿重复操作"
                )

            if not data.new_order_no:
                raise HTTPException(status_code=400, detail="新的退货入库单号不能为空")

            if not re.match(r'^RT\d{8,}$', data.new_order_no):
                raise HTTPException(
                    status_code=400,
                    detail="退货入库单号格式不正确，应以 RT 开头后接至少 8 位数字"
                )

            quantity = data.quantity or detail.quantity
            if quantity is None or not isinstance(quantity, int) or quantity <= 0:
                raise HTTPException(
                    status_code=400,
                    detail="数量必须为正整数"
                )

            existing = db.query(ReturnOrder).filter(
                ReturnOrder.order_no == data.new_order_no
            ).first()
            if existing:
                raise HTTPException(
                    status_code=400,
                    detail=f"退货入库单号 {data.new_order_no} 已存在"
                )

            customer_name = data.customer_name or detail.customer_name or "未知客户"
            product_name = data.product_name or detail.product_name or "未知产品"
            product_sku = data.product_sku or detail.product_sku or "UNKNOWN"
            return_reason = data.return_reason or detail.return_reason
            order_type_value = data.order_type or detail.order_type or "退回补正"

            try:
                order_type = OrderType(order_type_value)
            except ValueError:
                order_type = OrderType.RETURN_FOR_CORRECTION

            keeper = db.query(User).filter(User.role == Role.WAREHOUSE_KEEPER).first()

            order = ReturnOrder(
                order_no=data.new_order_no,
                order_type=order_type,
                status=OrderStatus.PENDING_ASSIGN,
                customer_name=customer_name,
                product_name=product_name,
                product_sku=product_sku,
                quantity=quantity,
                return_reason=return_reason,
                warehouse_entry_evidence=f"补正创建，来源：第{detail.row_number}行导入失败补正",
                current_handler_id=keeper.id if keeper else user.id,
                created_by_id=user.id,
                corrected_from_import_detail_id=detail.id,
                version=1
            )
            db.add(order)
            db.flush()

            detail.corrected_by_id = user.id
            detail.corrected_by_name = user.real_name
            detail.corrected_at = datetime.utcnow()

            track = ProcessingTrack(
                order_id=order.id,
                from_status=OrderStatus.PENDING_ASSIGN,
                to_status=OrderStatus.PENDING_ASSIGN,
                handler_id=user.id,
                handler_name=user.real_name,
                handler_role=user.role,
                action="📥 退货入库：导入失败行补正创建",
                comment=data.comment or f"从批量导入第{detail.row_number}行补正创建，原失败原因：{detail.error_message}"
            )
            db.add(track)

            db.commit()
            db.refresh(order)

            return {
                "success": True,
                "message": "补正创建成功",
                "data": {
                    "order_id": order.id,
                    "order_no": order.order_no,
                    "status": order.status.value
                }
            }

        except HTTPException:
            db.rollback()
            raise
        except Exception as e:
            db.rollback()
            raise HTTPException(status_code=500, detail=f"补正创建失败: {str(e)}")
        finally:
            db.close()


import_router = Router(path="/api/imports", route_handlers=[ImportController])
