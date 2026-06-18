from litestar import Request, get, post, put, Controller, Router
from litestar.exceptions import HTTPException
from litestar.params import Parameter
from typing import Optional, List
from datetime import datetime
import os
import uuid

from database import (
    SessionLocal, ReturnOrder, OrderStatus, OrderType, Role,
    ProcessingTrack, ImportDetail, User, Attachment, BatchImport
)
from schemas import (
    ReturnOrderList, ReturnOrderDetail, OrderStatusTransition,
    OrderStatistics, ApiResponse, AttachmentBase
)
from auth import get_current_user


class OrderController(Controller):
    path = "/"

    def _check_permission_transition(self, user_role: Role, from_status: OrderStatus, to_status: OrderStatus) -> tuple[bool, str]:
        if user_role == Role.WAREHOUSE_KEEPER:
            if from_status == OrderStatus.PENDING_ASSIGN and to_status == OrderStatus.TRANSFERRED:
                return True, ""
            return False, "库管员只能将待分派单据转办给仓储主管"

        elif user_role == Role.WAREHOUSE_MANAGER:
            if from_status == OrderStatus.TRANSFERRED and to_status == OrderStatus.VISITED:
                return True, ""
            if from_status == OrderStatus.TRANSFERRED and to_status == OrderStatus.PENDING_ASSIGN:
                return True, ""
            return False, "仓储主管只能处理已转办状态的单据"

        elif user_role == Role.OPERATION_MANAGER:
            if from_status == OrderStatus.VISITED and to_status == OrderStatus.VISITED:
                return True, ""
            if from_status == OrderStatus.VISITED and to_status == OrderStatus.TRANSFERRED:
                return True, ""
            return False, "运营经理只能处理已回访状态的单据"

        return False, "未知角色权限"

    def _get_next_handler_id(self, db, to_status: OrderStatus, current_user_role: Role):
        if to_status == OrderStatus.PENDING_ASSIGN:
            user = db.query(User).filter(
                User.role == Role.WAREHOUSE_KEEPER
            ).first()
            return user.id if user else None
        elif to_status == OrderStatus.TRANSFERRED:
            user = db.query(User).filter(
                User.role == Role.WAREHOUSE_MANAGER
            ).first()
            return user.id if user else None
        elif to_status == OrderStatus.VISITED:
            user = db.query(User).filter(
                User.role == Role.OPERATION_MANAGER
            ).first()
            return user.id if user else None
        return None

    @get("/")
    async def list_orders(
        self,
        request: Request,
        status: Optional[str] = Parameter(default=None),
        order_type: Optional[str] = Parameter(default=None),
        keyword: Optional[str] = Parameter(default=None)
    ) -> dict:
        user = get_current_user(request)
        db = SessionLocal()
        try:
            query = db.query(ReturnOrder)

            if user.role == Role.WAREHOUSE_KEEPER:
                query = query.filter(ReturnOrder.status == OrderStatus.PENDING_ASSIGN)
            elif user.role == Role.WAREHOUSE_MANAGER:
                query = query.filter(ReturnOrder.status == OrderStatus.TRANSFERRED)
            elif user.role == Role.OPERATION_MANAGER:
                query = query.filter(ReturnOrder.status == OrderStatus.VISITED)

            if status:
                try:
                    query = query.filter(ReturnOrder.status == OrderStatus(status))
                except ValueError:
                    pass

            if order_type:
                try:
                    query = query.filter(ReturnOrder.order_type == OrderType(order_type))
                except ValueError:
                    pass

            if keyword:
                keyword_pattern = f"%{keyword}%"
                query = query.filter(
                    (ReturnOrder.order_no.like(keyword_pattern)) |
                    (ReturnOrder.customer_name.like(keyword_pattern)) |
                    (ReturnOrder.product_name.like(keyword_pattern)) |
                    (ReturnOrder.product_sku.like(keyword_pattern))
                )

            orders = query.order_by(ReturnOrder.created_at.desc()).all()
            result = [
                ReturnOrderList.model_validate(o).model_dump()
                for o in orders
            ]
            return {"success": True, "data": result}
        finally:
            db.close()

    @get("/statistics")
    async def get_statistics(self, request: Request) -> dict:
        user = get_current_user(request)
        db = SessionLocal()
        try:
            stats = OrderStatistics()

            base_query = db.query(ReturnOrder)
            if user.role == Role.WAREHOUSE_KEEPER:
                base_query = base_query.filter(ReturnOrder.status == OrderStatus.PENDING_ASSIGN)
            elif user.role == Role.WAREHOUSE_MANAGER:
                base_query = base_query.filter(ReturnOrder.status == OrderStatus.TRANSFERRED)
            elif user.role == Role.OPERATION_MANAGER:
                base_query = base_query.filter(ReturnOrder.status == OrderStatus.VISITED)

            all_orders = base_query.all()
            stats.total = len(all_orders)
            stats.pending_assign = len([o for o in all_orders if o.status == OrderStatus.PENDING_ASSIGN])
            stats.transferred = len([o for o in all_orders if o.status == OrderStatus.TRANSFERRED])
            stats.visited = len([o for o in all_orders if o.status == OrderStatus.VISITED])

            stats.by_status = {
                OrderStatus.PENDING_ASSIGN.value: stats.pending_assign,
                OrderStatus.TRANSFERRED.value: stats.transferred,
                OrderStatus.VISITED.value: stats.visited,
            }

            stats.by_type = {}
            for t in OrderType:
                count = len([o for o in all_orders if o.order_type == t])
                stats.by_type[t.value] = count

            return {"success": True, "data": stats.model_dump()}
        finally:
            db.close()

    @get("/{order_id:int}")
    async def get_order_detail(self, request: Request, order_id: int) -> dict:
        user = get_current_user(request)
        db = SessionLocal()
        try:
            order = db.query(ReturnOrder).filter(ReturnOrder.id == order_id).first()
            if not order:
                raise HTTPException(status_code=404, detail="退货入库单不存在")

            if user.role == Role.WAREHOUSE_KEEPER and order.status != OrderStatus.PENDING_ASSIGN:
                raise HTTPException(status_code=403, detail="无权查看该状态的单据详情，仅待分派单据可由库管员查看")
            if user.role == Role.WAREHOUSE_MANAGER and order.status != OrderStatus.TRANSFERRED:
                raise HTTPException(status_code=403, detail="无权查看该状态的单据详情，仅已转办单据可由仓储主管查看")
            if user.role == Role.OPERATION_MANAGER and order.status != OrderStatus.VISITED:
                raise HTTPException(status_code=403, detail="无权查看该状态的单据详情，仅已回访单据可由运营经理查看")

            import_error = None
            import_detail = db.query(ImportDetail).filter(ImportDetail.order_id == order.id).first()
            if import_detail and import_detail.error_message:
                import_error = import_detail.error_message

            corrected_from_import_detail_id = None
            corrected_from_batch_no = None
            corrected_from_row_number = None
            if order.corrected_from_import_detail_id:
                corrected_detail = db.query(ImportDetail).filter(
                    ImportDetail.id == order.corrected_from_import_detail_id
                ).first()
                if corrected_detail:
                    corrected_from_import_detail_id = corrected_detail.id
                    corrected_from_row_number = corrected_detail.row_number
                    batch = db.query(BatchImport).filter(
                        BatchImport.id == corrected_detail.batch_import_id
                    ).first()
                    if batch:
                        corrected_from_batch_no = batch.batch_no

            order_data = ReturnOrderDetail.model_validate(order).model_dump()
            order_data["import_error"] = import_error
            order_data["corrected_from_import_detail_id"] = corrected_from_import_detail_id
            order_data["corrected_from_batch_no"] = corrected_from_batch_no
            order_data["corrected_from_row_number"] = corrected_from_row_number
            return {"success": True, "data": order_data}
        finally:
            db.close()

    @post("/{order_id:int}/transition")
    async def transition_status(
        self,
        request: Request,
        order_id: int,
        data: OrderStatusTransition
    ) -> dict:
        user = get_current_user(request)
        db = SessionLocal()
        try:
            order = db.query(ReturnOrder).filter(ReturnOrder.id == order_id).first()
            if not order:
                raise HTTPException(status_code=404, detail="退货入库单不存在")

            if order.version != data.current_version:
                raise HTTPException(
                    status_code=409,
                    detail=f"状态冲突：页面版本为 {data.current_version}，但后端记录已更新至版本 {order.version}，请刷新页面后重试"
                )

            if user.role == Role.WAREHOUSE_KEEPER and order.status != OrderStatus.PENDING_ASSIGN:
                raise HTTPException(status_code=403, detail="越权操作：库管员仅能处理待分派状态的单据")
            if user.role == Role.WAREHOUSE_MANAGER and order.status != OrderStatus.TRANSFERRED:
                raise HTTPException(status_code=403, detail="越权操作：仓储主管仅能处理已转办状态的单据")
            if user.role == Role.OPERATION_MANAGER and order.status != OrderStatus.VISITED:
                raise HTTPException(status_code=403, detail="越权操作：运营经理仅能处理已回访状态的单据")

            allowed, msg = self._check_permission_transition(user.role, order.status, data.target_status)
            if not allowed:
                raise HTTPException(status_code=403, detail=msg)

            from_status = order.status
            to_status = data.target_status

            action_name = ""
            if from_status == OrderStatus.PENDING_ASSIGN and to_status == OrderStatus.TRANSFERRED:
                action_name = "转办至仓储主管"
            elif from_status == OrderStatus.TRANSFERRED and to_status == OrderStatus.VISITED:
                action_name = "转办至运营经理"
            elif from_status == OrderStatus.TRANSFERRED and to_status == OrderStatus.PENDING_ASSIGN:
                action_name = "退回库管员补正"
            elif from_status == OrderStatus.VISITED and to_status == OrderStatus.TRANSFERRED:
                action_name = "退回仓储主管重审"
            elif from_status == OrderStatus.VISITED and to_status == OrderStatus.VISITED:
                action_name = "运营经理最终确认"

            if data.evidence:
                if "warehouse_entry_evidence" in data.evidence:
                    order.warehouse_entry_evidence = data.evidence["warehouse_entry_evidence"]
                if "quality_evidence" in data.evidence:
                    order.quality_evidence = data.evidence["quality_evidence"]
                if "quality_result" in data.evidence:
                    order.quality_result = data.evidence["quality_result"]
                if "location_evidence" in data.evidence:
                    order.location_evidence = data.evidence["location_evidence"]
                if "location_code" in data.evidence:
                    order.location_code = data.evidence["location_code"]

            order.status = to_status
            order.version += 1
            next_handler_id = self._get_next_handler_id(db, to_status, user.role)
            if next_handler_id:
                order.current_handler_id = next_handler_id

            track = ProcessingTrack(
                order_id=order.id,
                from_status=from_status,
                to_status=to_status,
                handler_id=user.id,
                handler_name=user.real_name,
                handler_role=user.role,
                action=action_name,
                comment=data.comment
            )
            db.add(track)
            db.commit()
            db.refresh(order)

            return {
                "success": True,
                "message": "状态流转成功",
                "data": {
                    "new_status": order.status.value,
                    "new_version": order.version
                }
            }
        except HTTPException:
            db.rollback()
            raise
        except Exception as e:
            db.rollback()
            raise HTTPException(status_code=500, detail=f"状态流转失败: {str(e)}")
        finally:
            db.close()

    @post("/{order_id:int}/attachments")
    async def upload_attachment(
        self,
        request: Request,
        order_id: int,
    ) -> dict:
        user = get_current_user(request)
        db = SessionLocal()
        try:
            order = db.query(ReturnOrder).filter(ReturnOrder.id == order_id).first()
            if not order:
                raise HTTPException(status_code=404, detail="退货入库单不存在")

            if user.role == Role.WAREHOUSE_KEEPER and order.status != OrderStatus.PENDING_ASSIGN:
                raise HTTPException(status_code=403, detail="无权上传附件，仅待分派单据可由库管员上传")
            if user.role == Role.WAREHOUSE_MANAGER and order.status != OrderStatus.TRANSFERRED:
                raise HTTPException(status_code=403, detail="无权上传附件，仅已转办单据可由仓储主管上传")
            if user.role == Role.OPERATION_MANAGER and order.status != OrderStatus.VISITED:
                raise HTTPException(status_code=403, detail="无权上传附件，仅已回访单据可由运营经理上传")

            form_data = await request.form()
            file_item = form_data.get("file")
            if not file_item:
                raise HTTPException(status_code=400, detail="请选择要上传的文件")

            uploads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
            os.makedirs(uploads_dir, exist_ok=True)

            filename = getattr(file_item, "filename", "attachment")
            file_ext = os.path.splitext(filename)[1] or ".bin"
            saved_filename = f"{uuid.uuid4().hex}{file_ext}"
            saved_path = os.path.join(uploads_dir, saved_filename)

            file_content = await file_item.read()
            file_size = len(file_content)

            if file_size > 10 * 1024 * 1024:
                raise HTTPException(status_code=400, detail="文件大小不能超过 10MB")

            with open(saved_path, "wb") as f:
                f.write(file_content)

            attachment = Attachment(
                order_id=order.id,
                file_name=filename,
                file_path=saved_path,
                file_size=file_size,
                uploaded_by_id=user.id,
            )
            db.add(attachment)
            db.commit()
            db.refresh(attachment)

            track = ProcessingTrack(
                order_id=order.id,
                from_status=order.status,
                to_status=order.status,
                handler_id=user.id,
                handler_name=user.real_name,
                handler_role=user.role,
                action=f"上传附件：{filename}",
                comment=f"文件大小：{(file_size/1024):.1f} KB"
            )
            db.add(track)
            db.commit()

            return {
                "success": True,
                "message": "附件上传成功",
                "data": AttachmentBase.model_validate(attachment).model_dump()
            }
        except HTTPException:
            db.rollback()
            raise
        except Exception as e:
            db.rollback()
            raise HTTPException(status_code=500, detail=f"附件上传失败: {str(e)}")
        finally:
            db.close()

    @get("/{order_id:int}/attachments")
    async def list_attachments(
        self,
        request: Request,
        order_id: int,
    ) -> dict:
        user = get_current_user(request)
        db = SessionLocal()
        try:
            order = db.query(ReturnOrder).filter(ReturnOrder.id == order_id).first()
            if not order:
                raise HTTPException(status_code=404, detail="退货入库单不存在")

            if user.role == Role.WAREHOUSE_KEEPER and order.status != OrderStatus.PENDING_ASSIGN:
                raise HTTPException(status_code=403, detail="无权查看该单据的附件")
            if user.role == Role.WAREHOUSE_MANAGER and order.status != OrderStatus.TRANSFERRED:
                raise HTTPException(status_code=403, detail="无权查看该单据的附件")
            if user.role == Role.OPERATION_MANAGER and order.status != OrderStatus.VISITED:
                raise HTTPException(status_code=403, detail="无权查看该单据的附件")

            attachments = db.query(Attachment).filter(
                Attachment.order_id == order_id
            ).order_by(Attachment.uploaded_at.desc()).all()

            return {
                "success": True,
                "data": [
                    AttachmentBase.model_validate(a).model_dump()
                    for a in attachments
                ]
            }
        finally:
            db.close()


order_router = Router(path="/api/orders", route_handlers=[OrderController])
