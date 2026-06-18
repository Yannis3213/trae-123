from database import (
    Base, engine, SessionLocal, User, Role, ReturnOrder, OrderStatus, OrderType,
    ProcessingTrack, Attachment, BatchImport, ImportDetail, ImportStatus
)
from datetime import datetime, timedelta
import bcrypt
import os
import uuid
import json


def init_db():
    Base.metadata.create_all(bind=engine)
    print("数据库表创建完成")

    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            users_data = [
                {"username": "keeper01", "password": "123456", "real_name": "张库管", "role": Role.WAREHOUSE_KEEPER},
                {"username": "manager01", "password": "123456", "real_name": "李主管", "role": Role.WAREHOUSE_MANAGER},
                {"username": "operation01", "password": "123456", "real_name": "王经理", "role": Role.OPERATION_MANAGER},
            ]
            for user_data in users_data:
                hashed = bcrypt.hashpw(user_data["password"].encode("utf-8"), bcrypt.gensalt())
                user = User(
                    username=user_data["username"],
                    password_hash=hashed.decode("utf-8"),
                    real_name=user_data["real_name"],
                    role=user_data["role"]
                )
                db.add(user)
            db.commit()
            print("演示账号创建完成")

        keeper = db.query(User).filter(User.role == Role.WAREHOUSE_KEEPER).first()
        manager = db.query(User).filter(User.role == Role.WAREHOUSE_MANAGER).first()
        operation = db.query(User).filter(User.role == Role.OPERATION_MANAGER).first()

        orders_created = []
        if db.query(ReturnOrder).count() == 0:
            now = datetime.utcnow()

            orders_data = [
                {
                    "order_no": "RT20260601001", "order_type": OrderType.NORMAL, "status": OrderStatus.PENDING_ASSIGN,
                    "customer_name": "北京电商客户A", "product_name": "智能保温杯", "product_sku": "SKU-BW-001",
                    "quantity": 10, "return_reason": "产品外观瑕疵",
                    "warehouse_entry_evidence": "已完成退货入库，签收人：张库管",
                    "current_handler_id": keeper.id, "created_by_id": keeper.id, "version": 1,
                    "tracks": ["库管员登记入库，等待质检"],
                    "attachments": ["退货签收单.jpg", "客户退货申请.pdf"]
                },
                {
                    "order_no": "RT20260601002", "order_type": OrderType.MISSING_MATERIALS, "status": OrderStatus.PENDING_ASSIGN,
                    "customer_name": "上海贸易公司B", "product_name": "蓝牙音箱", "product_sku": "SKU-SP-003",
                    "quantity": 5, "return_reason": "缺少说明书和保修卡",
                    "warehouse_entry_evidence": "入库时发现缺少附件，已拍照留存",
                    "current_handler_id": keeper.id, "created_by_id": keeper.id, "version": 1,
                    "tracks": ["入库核验：发现缺少附件，建议转主管确认处理"],
                    "attachments": ["入库照片-缺少附件.jpg"]
                },
                {
                    "order_no": "RT20260601003", "order_type": OrderType.OVERDUE, "status": OrderStatus.TRANSFERRED,
                    "customer_name": "广州零售商C", "product_name": "无线耳机", "product_sku": "SKU-HP-007",
                    "quantity": 20, "return_reason": "超出7天无理由退货期",
                    "warehouse_entry_evidence": "已入库，标注逾期待审",
                    "quality_evidence": "外观无损坏，但退货申请逾期5天",
                    "quality_result": "需主管审批是否受理",
                    "current_handler_id": manager.id, "created_by_id": keeper.id, "version": 2,
                    "tracks": ["库管员入库登记，转仓储主管处理", "逾期待审，质检判定中"],
                    "attachments": ["快递签收单.jpg", "订单物流记录截图.png"]
                },
                {
                    "order_no": "RT20260601004", "order_type": OrderType.RETURN_FOR_CORRECTION, "status": OrderStatus.TRANSFERRED,
                    "customer_name": "深圳批发商D", "product_name": "充电宝", "product_sku": "SKU-PB-012",
                    "quantity": 15, "return_reason": "退货单填写不完整",
                    "warehouse_entry_evidence": "已暂存，待补正材料",
                    "quality_evidence": "产品本身质量无问题",
                    "quality_result": "需补充完整退货凭证",
                    "current_handler_id": manager.id, "created_by_id": keeper.id, "version": 2,
                    "tracks": ["库管员入库登记，材料不全退回补正", "主管审核中，等待补正"],
                    "attachments": ["暂存登记单.jpg"]
                },
                {
                    "order_no": "RT20260601005", "order_type": OrderType.STATUS_CONFLICT, "status": OrderStatus.VISITED,
                    "customer_name": "成都个体商户E", "product_name": "智能手表", "product_sku": "SKU-WT-005",
                    "quantity": 3, "return_reason": "系统状态与实际处理不一致",
                    "warehouse_entry_evidence": "入库完成",
                    "quality_evidence": "经检测为用户人为损坏",
                    "quality_result": "不符合退换货条件",
                    "location_evidence": "已分配至不合格品区A-03",
                    "location_code": "A-03-05",
                    "current_handler_id": operation.id, "created_by_id": keeper.id, "version": 3,
                    "tracks": ["库管员入库登记，转仓储主管", "质检判定完成，转运营经理", "运营经理最终确认处理结果"],
                    "attachments": ["质检报告.pdf", "检测图片.jpg", "货位分配单.png"]
                },
                {
                    "order_no": "RT20260601006", "order_type": OrderType.NORMAL, "status": OrderStatus.VISITED,
                    "customer_name": "杭州电商F", "product_name": "机械键盘", "product_sku": "SKU-KB-020",
                    "quantity": 8, "return_reason": "按键失灵",
                    "warehouse_entry_evidence": "入库完成，包装完好",
                    "quality_evidence": "经检测D键确实存在接触不良",
                    "quality_result": "符合退货条件",
                    "location_evidence": "已分配至退货处理区B-02",
                    "location_code": "B-02-11",
                    "current_handler_id": operation.id, "created_by_id": keeper.id, "version": 3,
                    "tracks": ["库管员入库登记，转仓储主管", "质检判定完成，转运营经理", "运营经理最终确认，归档完成"],
                    "attachments": ["退货申请单.pdf", "质检报告.pdf", "质检照片.jpg"]
                }
            ]

            uploads_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")
            os.makedirs(uploads_dir, exist_ok=True)

            for od in orders_data:
                order = ReturnOrder(
                    order_no=od["order_no"],
                    order_type=od["order_type"],
                    status=od["status"],
                    customer_name=od["customer_name"],
                    product_name=od["product_name"],
                    product_sku=od["product_sku"],
                    quantity=od["quantity"],
                    return_reason=od["return_reason"],
                    warehouse_entry_evidence=od.get("warehouse_entry_evidence", None),
                    quality_evidence=od.get("quality_evidence", None),
                    quality_result=od.get("quality_result", None),
                    location_evidence=od.get("location_evidence", None),
                    location_code=od.get("location_code", None),
                    current_handler_id=od["current_handler_id"],
                    created_by_id=od["created_by_id"],
                    version=od["version"]
                )
                db.add(order)
                db.flush()
                orders_created.append(order)

                track_descs = od.get("tracks", [])
                handlers_chain = []
                if od["status"] == OrderStatus.PENDING_ASSIGN:
                    handlers_chain = [(keeper, OrderStatus.PENDING_ASSIGN, OrderStatus.PENDING_ASSIGN)]
                elif od["status"] == OrderStatus.TRANSFERRED:
                    handlers_chain = [
                        (keeper, OrderStatus.PENDING_ASSIGN, OrderStatus.TRANSFERRED),
                        (manager, OrderStatus.TRANSFERRED, OrderStatus.TRANSFERRED)
                    ]
                elif od["status"] == OrderStatus.VISITED:
                    handlers_chain = [
                        (keeper, OrderStatus.PENDING_ASSIGN, OrderStatus.TRANSFERRED),
                        (manager, OrderStatus.TRANSFERRED, OrderStatus.VISITED),
                        (operation, OrderStatus.VISITED, OrderStatus.VISITED)
                    ]

                for t_idx, (handler, from_s, to_s) in enumerate(handlers_chain):
                    comment = track_descs[t_idx] if t_idx < len(track_descs) else f"责任链第{t_idx+1}阶段处理完成"
                    stage_action = ""
                    if t_idx == 0:
                        stage_action = "📥 退货入库"
                    elif t_idx == 1:
                        stage_action = "🔍 质检判定"
                    elif t_idx == 2:
                        stage_action = "📍 货位分配"
                    track = ProcessingTrack(
                        order_id=order.id,
                        from_status=from_s,
                        to_status=to_s,
                        handler_id=handler.id,
                        handler_name=handler.real_name,
                        handler_role=handler.role,
                        action=f"{stage_action}：{comment}",
                        comment=comment,
                        processed_at=now - timedelta(hours=(len(handlers_chain) - t_idx) * 2)
                    )
                    db.add(track)

                for att_idx, att_name in enumerate(od.get("attachments", [])):
                    fake_path = os.path.join(uploads_dir, f"demo_{uuid.uuid4().hex[:8]}_{att_name}")
                    with open(fake_path, "wb") as f:
                        f.write(f"演示文件内容示例：{att_name}".encode("utf-8"))
                    attachment = Attachment(
                        order_id=order.id,
                        file_name=att_name,
                        file_path=fake_path,
                        file_size=os.path.getsize(fake_path),
                        uploaded_by_id=handlers_chain[min(att_idx, len(handlers_chain) - 1)][0].id,
                        uploaded_at=now - timedelta(hours=len(handlers_chain) - att_idx)
                    )
                    db.add(attachment)

            db.commit()
            print("演示退货入库单及轨迹、附件创建完成")
        else:
            orders_created = db.query(ReturnOrder).all()
            print("退货入库单数据已存在，跳过初始化")

        if db.query(BatchImport).count() == 0:
            batch = BatchImport(
                batch_no=f"BATCH{datetime.now().strftime('%Y%m%d%H%M%S')}DEMO",
                file_name="演示批量导入_部分成功.xlsx",
                total_count=5,
                success_count=3,
                failed_count=2,
                status=ImportStatus.PARTIAL,
                imported_by_id=keeper.id,
                imported_by_name=keeper.real_name
            )
            db.add(batch)
            db.flush()

            existing_order_map = {o.order_no: o for o in orders_created}

            import_details_data = [
                {
                    "row_number": 2,
                    "order_no": "RT20260601001",
                    "success": True,
                    "error_message": None,
                    "order": existing_order_map.get("RT20260601001"),
                    "customer_name": "北京电商客户A",
                    "product_name": "智能保温杯",
                    "product_sku": "SKU-BW-001",
                    "quantity": 10,
                    "return_reason": "产品外观瑕疵",
                    "order_type": "正常"
                },
                {
                    "row_number": 3,
                    "order_no": "RT20260601002",
                    "success": True,
                    "error_message": None,
                    "order": existing_order_map.get("RT20260601002"),
                    "customer_name": "上海贸易公司B",
                    "product_name": "蓝牙音箱",
                    "product_sku": "SKU-SP-003",
                    "quantity": 5,
                    "return_reason": "缺少说明书和保修卡",
                    "order_type": "缺材料"
                },
                {
                    "row_number": 4,
                    "order_no": "RT20260601003",
                    "success": True,
                    "error_message": None,
                    "order": existing_order_map.get("RT20260601003"),
                    "customer_name": "广州零售商C",
                    "product_name": "无线耳机",
                    "product_sku": "SKU-HP-007",
                    "quantity": 20,
                    "return_reason": "超出7天无理由退货期",
                    "order_type": "逾期"
                },
                {
                    "row_number": 5,
                    "order_no": "RT-BAD-001",
                    "success": False,
                    "error_message": "退货入库单号格式不正确，应以RT开头+8位数字",
                    "order": None,
                    "customer_name": "武汉批发商H",
                    "product_name": "智能台灯",
                    "product_sku": "SKU-LT-008",
                    "quantity": 12,
                    "return_reason": "灯珠不亮",
                    "order_type": "正常",
                    "is_corrected": True
                },
                {
                    "row_number": 6,
                    "order_no": "",
                    "success": False,
                    "error_message": "退货入库单号不能为空；客户名称不能为空；数量必须为正整数",
                    "order": None,
                    "customer_name": "",
                    "product_name": "无线充电器",
                    "product_sku": "SKU-CH-015",
                    "quantity": None,
                    "return_reason": "",
                    "order_type": "",
                    "is_corrected": False
                },
            ]

            detail_with_correction = None
            for d in import_details_data:
                raw_data_obj = {
                    "order_no": d["order_no"],
                    "customer_name": d.get("customer_name", ""),
                    "product_name": d.get("product_name", ""),
                    "product_sku": d.get("product_sku", ""),
                    "quantity": d.get("quantity", ""),
                    "return_reason": d.get("return_reason", ""),
                    "order_type": d.get("order_type", "")
                }
                detail = ImportDetail(
                    batch_import_id=batch.id,
                    order_id=d["order"].id if d["order"] else None,
                    row_number=d["row_number"],
                    order_no=d["order_no"],
                    success=d["success"],
                    error_message=d["error_message"],
                    raw_data=json.dumps(raw_data_obj, ensure_ascii=False),
                    customer_name=d.get("customer_name") or None,
                    product_name=d.get("product_name") or None,
                    product_sku=d.get("product_sku") or None,
                    quantity=d.get("quantity"),
                    return_reason=d.get("return_reason") or None,
                    order_type=d.get("order_type") or None,
                )
                db.add(detail)
                db.flush()
                if d.get("is_corrected"):
                    detail_with_correction = detail

            if detail_with_correction:
                detail_with_correction.corrected_by_id = keeper.id
                detail_with_correction.corrected_by_name = keeper.real_name
                detail_with_correction.corrected_at = now - timedelta(hours=1)

                corrected_order = ReturnOrder(
                    order_no="RT20260601007",
                    order_type=OrderType.RETURN_FOR_CORRECTION,
                    status=OrderStatus.PENDING_ASSIGN,
                    customer_name="武汉批发商H",
                    product_name="智能台灯",
                    product_sku="SKU-LT-008",
                    quantity=12,
                    return_reason="灯珠不亮",
                    warehouse_entry_evidence="补正创建，来源：第5行导入失败补正",
                    current_handler_id=keeper.id,
                    created_by_id=keeper.id,
                    corrected_from_import_detail_id=detail_with_correction.id,
                    version=1
                )
                db.add(corrected_order)
                db.flush()

                corrected_track = ProcessingTrack(
                    order_id=corrected_order.id,
                    from_status=OrderStatus.PENDING_ASSIGN,
                    to_status=OrderStatus.PENDING_ASSIGN,
                    handler_id=keeper.id,
                    handler_name=keeper.real_name,
                    handler_role=Role.WAREHOUSE_KEEPER,
                    action="📥 退货入库：导入失败行补正创建",
                    comment="从批量导入第5行补正创建，原失败原因：退货入库单号格式不正确，应以RT开头+8位数字",
                    processed_at=now - timedelta(hours=1)
                )
                db.add(corrected_track)

            db.commit()
            print("批量导入演示记录创建完成")
        else:
            print("批量导入数据已存在，跳过初始化")

    except Exception as e:
        db.rollback()
        print(f"初始化数据时出错: {e}")
        import traceback
        traceback.print_exc()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
    print("数据库初始化完成！")
