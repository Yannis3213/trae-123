from database import Base, engine, SessionLocal, User, Role, ReturnOrder, OrderStatus, OrderType
import bcrypt


def init_db():
    Base.metadata.create_all(bind=engine)
    print("数据库表创建完成")

    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            users = [
                {
                    "username": "keeper01",
                    "password": "123456",
                    "real_name": "张库管",
                    "role": Role.WAREHOUSE_KEEPER
                },
                {
                    "username": "manager01",
                    "password": "123456",
                    "real_name": "李主管",
                    "role": Role.WAREHOUSE_MANAGER
                },
                {
                    "username": "operation01",
                    "password": "123456",
                    "real_name": "王经理",
                    "role": Role.OPERATION_MANAGER
                }
            ]

            for user_data in users:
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

        if db.query(ReturnOrder).count() == 0:
            orders = [
                ReturnOrder(
                    order_no="RT20260601001",
                    order_type=OrderType.NORMAL,
                    status=OrderStatus.PENDING_ASSIGN,
                    customer_name="北京电商客户A",
                    product_name="智能保温杯",
                    product_sku="SKU-BW-001",
                    quantity=10,
                    return_reason="产品外观瑕疵",
                    warehouse_entry_evidence="已完成退货入库，签收人：张库管",
                    current_handler_id=keeper.id,
                    created_by_id=keeper.id,
                    version=1
                ),
                ReturnOrder(
                    order_no="RT20260601002",
                    order_type=OrderType.MISSING_MATERIALS,
                    status=OrderStatus.PENDING_ASSIGN,
                    customer_name="上海贸易公司B",
                    product_name="蓝牙音箱",
                    product_sku="SKU-SP-003",
                    quantity=5,
                    return_reason="缺少说明书和保修卡",
                    warehouse_entry_evidence="入库时发现缺少附件，已拍照留存",
                    current_handler_id=keeper.id,
                    created_by_id=keeper.id,
                    version=1
                ),
                ReturnOrder(
                    order_no="RT20260601003",
                    order_type=OrderType.OVERDUE,
                    status=OrderStatus.TRANSFERRED,
                    customer_name="广州零售商C",
                    product_name="无线耳机",
                    product_sku="SKU-HP-007",
                    quantity=20,
                    return_reason="超出7天无理由退货期",
                    warehouse_entry_evidence="已入库，标注逾期待审",
                    quality_evidence="外观无损坏，但退货申请逾期5天",
                    quality_result="需主管审批是否受理",
                    current_handler_id=manager.id,
                    created_by_id=keeper.id,
                    version=2
                ),
                ReturnOrder(
                    order_no="RT20260601004",
                    order_type=OrderType.RETURN_FOR_CORRECTION,
                    status=OrderStatus.TRANSFERRED,
                    customer_name="深圳批发商D",
                    product_name="充电宝",
                    product_sku="SKU-PB-012",
                    quantity=15,
                    return_reason="退货单填写不完整",
                    warehouse_entry_evidence="已暂存，待补正材料",
                    quality_evidence="产品本身质量无问题",
                    quality_result="需补充完整退货凭证",
                    current_handler_id=manager.id,
                    created_by_id=keeper.id,
                    version=2
                ),
                ReturnOrder(
                    order_no="RT20260601005",
                    order_type=OrderType.STATUS_CONFLICT,
                    status=OrderStatus.VISITED,
                    customer_name="成都个体商户E",
                    product_name="智能手表",
                    product_sku="SKU-WT-005",
                    quantity=3,
                    return_reason="系统状态与实际处理不一致",
                    warehouse_entry_evidence="入库完成",
                    quality_evidence="经检测为用户人为损坏",
                    quality_result="不符合退换货条件",
                    location_evidence="已分配至不合格品区A-03",
                    location_code="A-03-05",
                    current_handler_id=operation.id,
                    created_by_id=keeper.id,
                    version=3
                ),
                ReturnOrder(
                    order_no="RT20260601006",
                    order_type=OrderType.NORMAL,
                    status=OrderStatus.VISITED,
                    customer_name="杭州电商F",
                    product_name="机械键盘",
                    product_sku="SKU-KB-020",
                    quantity=8,
                    return_reason="按键失灵",
                    warehouse_entry_evidence="入库完成，包装完好",
                    quality_evidence="经检测D键确实存在接触不良",
                    quality_result="符合退货条件",
                    location_evidence="已分配至退货处理区B-02",
                    location_code="B-02-11",
                    current_handler_id=operation.id,
                    created_by_id=keeper.id,
                    version=3
                )
            ]

            for order in orders:
                db.add(order)
            db.commit()
            print("演示退货入库单创建完成")
        else:
            print("退货入库单数据已存在，跳过初始化")

    except Exception as e:
        db.rollback()
        print(f"初始化数据时出错: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
    print("数据库初始化完成！")
