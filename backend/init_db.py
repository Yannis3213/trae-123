import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from datetime import datetime, timedelta
from sqlalchemy.orm import Session

from app.core.database import Base, engine, SessionLocal
from app.core.config import (
    ROLE_REGISTRAR,
    ROLE_SUPERVISOR,
    ROLE_MANAGER,
    STATUS_PENDING,
    STATUS_PROCESSING,
    STATUS_CLOSED,
    EXCEPTION_TYPES,
    DEADLINE_DAYS,
)
from app.models.models import User, VerificationOrder, AuditLog


DEMO_USERS = [
    {
        "username": "advisor1",
        "password": "123456",
        "full_name": "张伟（理财顾问）",
        "role": ROLE_REGISTRAR,
        "department": "财富管理部",
    },
    {
        "username": "advisor2",
        "password": "123456",
        "full_name": "李娜（理财顾问）",
        "role": ROLE_REGISTRAR,
        "department": "财富管理部",
    },
    {
        "username": "compliance1",
        "password": "123456",
        "full_name": "王磊（合规专员）",
        "role": ROLE_SUPERVISOR,
        "department": "合规风控部",
    },
    {
        "username": "manager1",
        "password": "123456",
        "full_name": "赵敏（营业部经理）",
        "role": ROLE_MANAGER,
        "department": "证券营业部",
    },
]


def seed_users(db: Session):
    for u in DEMO_USERS:
        exists = db.query(User).filter(User.username == u["username"]).first()
        if not exists:
            db.add(User(**u))
    db.commit()


def seed_orders(db: Session):
    users = {u.username: u for u in db.query(User).all()}
    advisor1 = users["advisor1"]
    advisor2 = users["advisor2"]
    compliance1 = users["compliance1"]
    manager1 = users["manager1"]

    demo_orders = [
        {
            "order_no": f"V{datetime.now().year}001",
            "client_name": "陈先生",
            "client_account": "A202301001",
            "exception_type": EXCEPTION_TYPES[0],
            "exception_reason": "单日累计买入 520 万，超出账户近 90 日平均交易额 8 倍以上，触发大额异常交易规则。",
            "evidence": "交易流水截图、客户风险测评档案、历史交易明细对比。",
            "status": STATUS_PENDING,
            "created_by": manager1.id,
            "registrar_id": None,
            "supervisor_id": None,
            "manager_id": None,
            "current_handler_id": None,
            "registrar_remark": "",
            "supervisor_remark": "",
            "manager_remark": "",
            "deadline": datetime.now() + timedelta(days=DEADLINE_DAYS),
        },
        {
            "order_no": f"V{datetime.now().year}002",
            "client_name": "刘女士",
            "client_account": "A202301045",
            "exception_type": EXCEPTION_TYPES[1],
            "exception_reason": "近 30 个交易日内买卖同一标的 26 次，交易方向频繁交替，亏损占比达 4.3%，疑似非理性频繁交易。",
            "evidence": "标的交易明细、换手率统计、客户近期通话录音纪要。",
            "status": STATUS_PROCESSING,
            "created_by": manager1.id,
            "registrar_id": advisor1.id,
            "supervisor_id": compliance1.id,
            "manager_id": None,
            "current_handler_id": advisor1.id,
            "registrar_remark": "已与客户电话沟通，客户确认系自主决策并签署风险告知回执，待补正扫描件。",
            "supervisor_remark": "",
            "manager_remark": "",
            "deadline": datetime.now() + timedelta(days=2),
        },
        {
            "order_no": f"V{datetime.now().year}003",
            "client_name": "孙总",
            "client_account": "A202302008",
            "exception_type": EXCEPTION_TYPES[2],
            "exception_reason": "该账户与另两名客户账户 IP 重合度 100%，下单时点高度一致，疑似关联账户未按要求报备。",
            "evidence": "IP 地址比对、MAC 地址、终端指纹、客户身份资料对比。",
            "status": STATUS_PROCESSING,
            "created_by": manager1.id,
            "registrar_id": advisor2.id,
            "supervisor_id": compliance1.id,
            "manager_id": None,
            "current_handler_id": compliance1.id,
            "registrar_remark": "已补正客户关系确认书、三人共同到场签署关联账户告知函。",
            "supervisor_remark": "资料齐全，拟同意报备并加强后续监控。",
            "manager_remark": "",
            "deadline": datetime.now() + timedelta(days=1),
        },
        {
            "order_no": f"V{datetime.now().year}004",
            "client_name": "周女士",
            "client_account": "A202303012",
            "exception_type": EXCEPTION_TYPES[3],
            "exception_reason": "银证转账短期内大额进出，转出至非本人同名账户共 3 笔合计 180 万，触发可疑资金流向规则。",
            "evidence": "银证转账流水、客户受益人信息、银行卡持有人证明。",
            "status": STATUS_PROCESSING,
            "created_by": manager1.id,
            "registrar_id": advisor1.id,
            "supervisor_id": compliance1.id,
            "manager_id": manager1.id,
            "current_handler_id": manager1.id,
            "registrar_remark": "已补正亲属关系公证书，收款人为客户配偶，资金用途为房产首付。",
            "supervisor_remark": "材料真实有效，风险已披露，同意解除预警。",
            "manager_remark": "",
            "deadline": datetime.now() + timedelta(days=3),
        },
        {
            "order_no": f"V{datetime.now().year}005",
            "client_name": "吴先生",
            "client_account": "A202206021",
            "exception_type": EXCEPTION_TYPES[4],
            "exception_reason": "客户风险等级为 C3（稳健型），但近一月持续净买入高风险 B 级基金合计 88 万，违背适当性匹配要求。",
            "evidence": "风险测评问卷、产品风险等级、购买确认单、双录文件。",
            "status": STATUS_CLOSED,
            "created_by": manager1.id,
            "registrar_id": advisor2.id,
            "supervisor_id": compliance1.id,
            "manager_id": manager1.id,
            "current_handler_id": None,
            "registrar_remark": "客户已完成双录并签署风险自担承诺书，同时调整风险等级至 C4。",
            "supervisor_remark": "适当性整改到位，双录文件完整。",
            "manager_remark": "复核通过，予以归档。",
            "deadline": datetime.now() - timedelta(days=1),
        },
        {
            "order_no": f"V{datetime.now().year}006",
            "client_name": "郑先生",
            "client_account": "A202304033",
            "exception_type": EXCEPTION_TYPES[0],
            "exception_reason": "客户账户近两周净卖出 960 万，卖出集中于 3 只个股，与该客户历史交易习惯偏离较大。",
            "evidence": "成交回报、持仓变动、历史交易习惯画像。",
            "status": STATUS_PENDING,
            "created_by": manager1.id,
            "registrar_id": None,
            "supervisor_id": None,
            "manager_id": None,
            "current_handler_id": None,
            "registrar_remark": "",
            "supervisor_remark": "",
            "manager_remark": "",
            "deadline": datetime.now() + timedelta(days=DEADLINE_DAYS),
        },
        {
            "order_no": f"V{datetime.now().year}007",
            "client_name": "冯女士",
            "client_account": "A202109007",
            "exception_type": EXCEPTION_TYPES[1],
            "exception_reason": "近期打新中签后连续 5 日进行日内回转交易，疑似存在新股异常炒作行为。",
            "evidence": "新股交易明细、中签记录、日内交易流水。",
            "status": STATUS_PROCESSING,
            "created_by": manager1.id,
            "registrar_id": advisor1.id,
            "supervisor_id": None,
            "manager_id": None,
            "current_handler_id": advisor1.id,
            "registrar_remark": "",
            "supervisor_remark": "",
            "manager_remark": "",
            "deadline": datetime.now() + timedelta(days=DEADLINE_DAYS),
        },
        {
            "order_no": f"V{datetime.now().year}008",
            "client_name": "韩总",
            "client_account": "A201905111",
            "exception_type": EXCEPTION_TYPES[2],
            "exception_reason": "与某上市公司高管账户为同一开户代理人，且交易行为存在高度同步，疑似未披露一致行动关系。",
            "evidence": "开户资料、董监高名单、交易同步度分析。",
            "status": STATUS_PROCESSING,
            "created_by": manager1.id,
            "registrar_id": advisor2.id,
            "supervisor_id": compliance1.id,
            "manager_id": None,
            "current_handler_id": compliance1.id,
            "registrar_remark": "客户声明无一致行动，已提交书面说明函。",
            "supervisor_remark": "",
            "manager_remark": "",
            "deadline": datetime.now() - timedelta(days=1),
        },
    ]

    for o in demo_orders:
        exists = db.query(VerificationOrder).filter(VerificationOrder.order_no == o["order_no"]).first()
        if exists:
            continue
        order = VerificationOrder(
            order_no=o["order_no"],
            client_name=o["client_name"],
            client_account=o["client_account"],
            exception_type=o["exception_type"],
            exception_reason=o["exception_reason"],
            evidence=o["evidence"],
            status=o["status"],
            created_by=o["created_by"],
            registrar_id=o["registrar_id"],
            supervisor_id=o["supervisor_id"],
            manager_id=o["manager_id"],
            current_handler_id=o["current_handler_id"],
            registrar_remark=o["registrar_remark"],
            supervisor_remark=o["supervisor_remark"],
            manager_remark=o["manager_remark"],
            deadline_at=o["deadline"],
        )
        db.add(order)
        db.flush()

        log1 = AuditLog(
            order_id=order.id,
            operator_id=manager1.id,
            operator_name=manager1.full_name,
            operator_role=manager1.role,
            action="创建交易核查单",
            from_status="",
            to_status=STATUS_PENDING,
            remark=f"由系统预警自动生成，异常类型：{o['exception_type']}",
            created_at=o["deadline"] - timedelta(days=DEADLINE_DAYS),
        )
        db.add(log1)

        if o["status"] != STATUS_PENDING:
            log2 = AuditLog(
                order_id=order.id,
                operator_id=manager1.id,
                operator_name=manager1.full_name,
                operator_role=manager1.role,
                action="派发任务",
                from_status=STATUS_PENDING,
                to_status=STATUS_PROCESSING,
                remark=f"派发至理财顾问：{users.get('advisor1').full_name if o['registrar_id']==advisor1.id else users.get('advisor2').full_name}",
                created_at=o["deadline"] - timedelta(days=DEADLINE_DAYS, minutes=-30),
            )
            db.add(log2)

        if o["status"] == STATUS_CLOSED:
            log3 = AuditLog(
                order_id=order.id,
                operator_id=manager1.id,
                operator_name=manager1.full_name,
                operator_role=manager1.role,
                action="复核归档",
                from_status=STATUS_PROCESSING,
                to_status=STATUS_CLOSED,
                remark="核查完整，合规材料齐全，予以归档关闭。",
                created_at=o["deadline"] - timedelta(days=1),
            )
            db.add(log3)

    db.commit()


def init():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_users(db)
        seed_orders(db)
        print("✅ SQLite 初始化完成")
        print(f"📁 数据库文件：{Path(engine.url.database).resolve()}")
        print("👤 演示账号已写入：advisor1 / advisor2 / compliance1 / manager1（密码均为 123456）")
    finally:
        db.close()


if __name__ == "__main__":
    init()
