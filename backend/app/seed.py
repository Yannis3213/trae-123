import os
from datetime import datetime, timedelta
from app.database import Base, engine, SessionLocal
from app.models import User, ImportBatch, UpgradeComplaint, Evidence, OperationLog, OfflineLedger
from app.utils import hash_password


def init_db():
    db_path = engine.url.database
    if db_path and db_path.startswith("/") is False and db_path.startswith(".") is False:
        db_path = "./" + db_path
    db_dir = os.path.dirname(db_path)
    if db_dir and not os.path.exists(db_dir):
        os.makedirs(db_dir, exist_ok=True)

    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        users = create_users(db)
        batches = create_batches(db, users)
        complaints = create_complaints(db, users, batches)
        create_operations(db, users, complaints)
        create_evidences(db, users, complaints)
        db.commit()
    except Exception as e:
        db.rollback()
        raise e
    finally:
        db.close()


def create_users(db):
    users_data = [
        {"username": "agent01", "password": "agent123", "real_name": "张坐席", "role": "agent",
         "phone": "13800000001", "department": "客服一部"},
        {"username": "super01", "password": "super123", "real_name": "李主管", "role": "supervisor",
         "phone": "13800000002", "department": "质检部"},
        {"username": "mgr01", "password": "mgr123", "real_name": "王经理", "role": "manager",
         "phone": "13800000003", "department": "客服中心"},
    ]
    users = {}
    for u in users_data:
        user = User(
            username=u["username"],
            password_hash=hash_password(u["password"]),
            real_name=u["real_name"],
            role=u["role"],
            phone=u["phone"],
            department=u["department"],
        )
        db.add(user)
        db.flush()
        users[u["role"]] = user
    return users


def create_batches(db, users):
    agent = users["agent"]
    now = datetime.now()
    batches_data = [
        {
            "batch_no": f"BATCH{now.strftime('%Y%m%d')}001",
            "source": "线下Excel导入",
            "import_count": 8,
            "success_count": 7,
            "fail_count": 1,
            "duplicate_count": 2,
            "difference_count": 1,
            "file_name": "2024-06投诉单.xlsx",
            "imported_by": agent.id,
            "remark": "6月上旬批次导入",
        },
        {
            "batch_no": f"BATCH{now.strftime('%Y%m%d')}002",
            "source": "线下CSV导入",
            "import_count": 6,
            "success_count": 6,
            "fail_count": 0,
            "duplicate_count": 0,
            "difference_count": 0,
            "file_name": "2024-06B批次.csv",
            "imported_by": agent.id,
            "remark": "6月中旬批次导入",
        },
    ]
    batches = []
    for b in batches_data:
        batch = ImportBatch(**b)
        db.add(batch)
        db.flush()
        batches.append(batch)
    return batches


def create_complaints(db, users, batches):
    agent = users["agent"]
    supervisor = users["supervisor"]
    manager = users["manager"]
    now = datetime.now()

    complaints_data = [
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0001",
            "batch_id": batches[0].id,
            "source": "线下Excel导入",
            "channel": "电话",
            "customer_name": "王伟",
            "customer_phone": "13911110001",
            "id_card": "110101199001011234",
            "address": "北京市朝阳区建国路88号",
            "complaint_type": "服务态度",
            "complaint_content": "客户来电反映客服人员态度不好，要求投诉升级处理。客户在办理业务时被无故挂断电话。",
            "complaint_level": "一般",
            "involved_product": "移动电话套餐",
            "involved_amount": 500.0,
            "original_dept": "客服二部",
            "original_handler": "李坐席",
            "original_status": "待处理",
            "status": "待提交",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0002",
            "batch_id": batches[0].id,
            "source": "线下Excel导入",
            "channel": "营业厅",
            "customer_name": "刘芳",
            "customer_phone": "13911110002",
            "id_card": "110101198805124321",
            "address": "北京市海淀区中关村大街1号",
            "complaint_type": "费用争议",
            "complaint_content": "客户对上个月话费账单有疑问，多出了50元增值业务费，要求核实并退款。",
            "complaint_level": "重要",
            "involved_product": "宽带融合套餐",
            "involved_amount": 3280.0,
            "original_dept": "账单中心",
            "original_handler": "赵专员",
            "original_status": "处理中",
            "status": "重新提交",
            "resubmit_count": 1,
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=48),
            "agent_remark": "第一次提交后被退回，已补充证据",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0003",
            "batch_id": batches[0].id,
            "source": "线下Excel导入",
            "channel": "10086热线",
            "customer_name": "陈明",
            "customer_phone": "13911110003",
            "id_card": "110101197508085678",
            "address": "北京市西城区金融街15号",
            "complaint_type": "网络故障",
            "complaint_content": "客户反映宽带无法连接已持续3天，报修2次未解决，强烈要求赔偿。",
            "complaint_level": "紧急",
            "involved_product": "家庭宽带100M",
            "involved_amount": 15000.0,
            "original_dept": "网络运维部",
            "original_handler": "张工程师",
            "original_status": "已派单",
            "status": "待质检",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=24),
            "agent_remark": "已按流程提交升级",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0004",
            "batch_id": batches[0].id,
            "source": "线下Excel导入",
            "channel": "微信公众号",
            "customer_name": "赵丽",
            "customer_phone": "13911110004",
            "id_card": "110101199203157890",
            "address": "北京市东城区王府井大街100号",
            "complaint_type": "套餐变更",
            "complaint_content": "客户反馈未经同意被变更套餐，费用增加，要求恢复原套餐并双倍返还差额。",
            "complaint_level": "重要",
            "involved_product": "畅享5G套餐",
            "involved_amount": 860.0,
            "original_dept": "营销中心",
            "original_handler": "王业务员",
            "original_status": "待确认",
            "status": "已退回",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=72),
            "agent_remark": "首次提交",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=36),
            "supervisor_result": "退回",
            "supervisor_remark": "缺少套餐变更协议截图",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0005",
            "batch_id": batches[0].id,
            "source": "线下Excel导入",
            "channel": "APP自助",
            "customer_name": "孙强",
            "customer_phone": "13911110005",
            "id_card": "110101198511209012",
            "address": "北京市丰台区南三环西路16号",
            "complaint_type": "营销骚扰",
            "complaint_content": "客户投诉频繁收到营销电话和短信，已在工信部备案，要求立即停止并赔偿。",
            "complaint_level": "重要",
            "involved_product": "全业务",
            "involved_amount": 2000.0,
            "original_dept": "营销中心",
            "original_handler": "外呼组",
            "original_status": "待核查",
            "status": "待复核",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=96),
            "agent_remark": "涉及工信部备案，谨慎处理",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=60),
            "supervisor_result": "转派处理",
            "assigned_dept": "合规部",
            "assigned_handler": "合规专员",
            "exception_reason": "涉及监管投诉，需合规部介入",
            "supervisor_remark": "已核实外呼记录，建议赔付1000元",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0006",
            "batch_id": batches[0].id,
            "source": "线下Excel导入",
            "channel": "电话",
            "customer_name": "周华",
            "customer_phone": "13911110006",
            "id_card": "110101197806253456",
            "address": "北京市通州区新华大街200号",
            "complaint_type": "信号覆盖",
            "complaint_content": "客户反映居住小区地下室无信号，已投诉多次未解决，要求安装信号放大器。",
            "complaint_level": "一般",
            "involved_product": "移动通信服务",
            "involved_amount": 0.0,
            "original_dept": "网络优化部",
            "original_handler": "优化工程师",
            "original_status": "方案制定中",
            "status": "主管退回",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=120),
            "agent_remark": "客户情绪激动",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=96),
            "supervisor_result": "转派处理",
            "assigned_dept": "网络优化部",
            "assigned_handler": "李工程师",
            "supervisor_remark": "已核实情况属实",
            "manager_confirm_by": manager.id,
            "manager_confirm_at": now - timedelta(hours=48),
            "manager_result": "退回",
            "manager_remark": "缺少现场测试报告和施工方案",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0007",
            "batch_id": batches[0].id,
            "source": "线下Excel导入",
            "channel": "10086热线",
            "customer_name": "吴敏",
            "customer_phone": "13911110007",
            "id_card": "110101199012124567",
            "address": "北京市昌平区回龙观西大街",
            "complaint_type": "费用争议",
            "complaint_content": "客户反映国际漫游费用计算有误，要求重新核算并赔偿多收费用。",
            "complaint_level": "重要",
            "involved_product": "国际漫游服务",
            "involved_amount": 6800.0,
            "original_dept": "国际业务部",
            "original_handler": "国际业务专员",
            "original_status": "已处理",
            "status": "已完成",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=240),
            "agent_remark": "费用争议金额较大",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=200),
            "supervisor_result": "转派处理",
            "assigned_dept": "国际业务部",
            "assigned_handler": "国际经理",
            "exception_reason": "漫游话单异常",
            "supervisor_remark": "话单核实后确有误差，建议赔付3400元",
            "manager_confirm_by": manager.id,
            "manager_confirm_at": now - timedelta(hours=160),
            "manager_result": "赔付通过",
            "compensation_amount": 3400.0,
            "compensation_method": "话费充值",
            "manager_remark": "赔付3400元到客户账户",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0008",
            "batch_id": batches[0].id,
            "source": "线下Excel导入",
            "channel": "营业厅",
            "customer_name": "郑凯",
            "customer_phone": "13911110008",
            "id_card": "110101198209096789",
            "address": "北京市顺义区后沙峪镇",
            "complaint_type": "终端质量",
            "complaint_content": "客户购买合约机后3个月出现故障，维修2次未解决，要求换机或退机。",
            "complaint_level": "重要",
            "involved_product": "5G旗舰手机合约",
            "involved_amount": 6999.0,
            "original_dept": "终端售后中心",
            "original_handler": "售后工程师",
            "original_status": "二次维修",
            "status": "待质检",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=12),
            "agent_remark": "符合三包换机条件",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0009",
            "batch_id": batches[1].id,
            "source": "线下CSV导入",
            "channel": "APP自助",
            "customer_name": "冯雪",
            "customer_phone": "13911110009",
            "id_card": "110101199507078901",
            "address": "北京市石景山区万达广场",
            "complaint_type": "服务态度",
            "complaint_content": "客户反映营业厅工作人员业务不熟练，办理时长达2小时，投诉服务质量。",
            "complaint_level": "一般",
            "involved_product": "新入网业务",
            "involved_amount": 100.0,
            "original_dept": "朝阳营业厅",
            "original_handler": "厅经理",
            "original_status": "待反馈",
            "status": "待提交",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0010",
            "batch_id": batches[1].id,
            "source": "线下CSV导入",
            "channel": "微信公众号",
            "customer_name": "黄涛",
            "customer_phone": "13911110010",
            "id_card": "110101197310109012",
            "address": "北京市大兴区亦庄经济开发区",
            "complaint_type": "业务办理",
            "complaint_content": "客户在线申请携号转网未通过，质疑我司设置不合理障碍，已投诉至管局。",
            "complaint_level": "紧急",
            "involved_product": "携号转网服务",
            "involved_amount": 0.0,
            "original_dept": "号码管理中心",
            "original_handler": "转网专员",
            "original_status": "处理中",
            "status": "待复核",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=36),
            "agent_remark": "管局投诉，24小时内需回复",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=24),
            "supervisor_result": "转派处理",
            "assigned_dept": "合规部",
            "assigned_handler": "管局对接人",
            "exception_reason": "监管投诉",
            "supervisor_remark": "已解除转网限制，建议赠送话费补偿",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0011",
            "batch_id": batches[1].id,
            "source": "线下CSV导入",
            "channel": "10086热线",
            "customer_name": "何娟",
            "customer_phone": "13911110011",
            "id_card": "110101198804043456",
            "address": "北京市房山区良乡大学城",
            "complaint_type": "费用争议",
            "complaint_content": "客户反映套餐优惠未生效，连续3个月多扣费，要求退一赔三。",
            "complaint_level": "重要",
            "involved_product": "校园专属套餐",
            "involved_amount": 360.0,
            "original_dept": "校园营销中心",
            "original_handler": "校园经理",
            "original_status": "核实中",
            "status": "已退回",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=48),
            "agent_remark": "校园用户群体",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=24),
            "supervisor_result": "退回",
            "supervisor_remark": "请补充套餐协议截图和近3个月账单",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0012",
            "batch_id": batches[1].id,
            "source": "线下CSV导入",
            "channel": "电话",
            "customer_name": "徐明",
            "customer_phone": "13911110012",
            "id_card": "110101196505057890",
            "address": "北京市平谷区府前街",
            "complaint_type": "增值业务",
            "complaint_content": "老年客户投诉不知情情况下被开通多项增值业务，要求关闭全部并退款。",
            "complaint_level": "一般",
            "involved_product": "增值服务包",
            "involved_amount": 120.0,
            "original_dept": "增值业务中心",
            "original_handler": "增值业务专员",
            "original_status": "已关闭",
            "status": "已完成",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=180),
            "agent_remark": "老年用户，按规范处理",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=150),
            "supervisor_result": "转派处理",
            "assigned_dept": "增值业务中心",
            "assigned_handler": "增值经理",
            "exception_reason": "疑似不知情开通",
            "supervisor_remark": "业务开通录音无客户确认，建议全额退款",
            "manager_confirm_by": manager.id,
            "manager_confirm_at": now - timedelta(hours=120),
            "manager_result": "赔付通过",
            "compensation_amount": 120.0,
            "compensation_method": "话费返还",
            "manager_remark": "全额退款120元，并关闭所有增值业务",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0013",
            "batch_id": batches[1].id,
            "source": "线下CSV导入",
            "channel": "10086热线",
            "customer_name": "高批量1",
            "customer_phone": "13911110013",
            "id_card": "110101198001011234",
            "address": "北京市顺义区机场生活区",
            "complaint_type": "费用争议",
            "complaint_content": "批量结案演示数据1：客户反映流量费用计算有误，要求核实并赔偿。",
            "complaint_level": "一般",
            "involved_product": "流量套餐",
            "involved_amount": 300.0,
            "original_dept": "账单中心",
            "original_handler": "账单专员",
            "original_status": "已核实",
            "status": "待复核",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=48),
            "agent_remark": "批量结案演示1",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=24),
            "supervisor_result": "转派处理",
            "assigned_dept": "账单中心",
            "assigned_handler": "账单主管",
            "exception_reason": "流量话单计算异常",
            "supervisor_remark": "已核实，建议赔付150元",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0014",
            "batch_id": batches[1].id,
            "source": "线下CSV导入",
            "channel": "微信公众号",
            "customer_name": "高批量2",
            "customer_phone": "13911110014",
            "id_card": "110101198102022345",
            "address": "北京市昌平区天通苑",
            "complaint_type": "服务态度",
            "complaint_content": "批量结案演示数据2：客户投诉营业厅工作人员服务态度恶劣，要求道歉并赔偿。",
            "complaint_level": "重要",
            "involved_product": "营业厅服务",
            "involved_amount": 500.0,
            "original_dept": "朝阳营业厅",
            "original_handler": "厅经理",
            "original_status": "已道歉",
            "status": "待复核",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=50),
            "agent_remark": "批量结案演示2",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=26),
            "supervisor_result": "转派处理",
            "assigned_dept": "服务质量部",
            "assigned_handler": "服务主管",
            "exception_reason": "服务态度投诉",
            "supervisor_remark": "已核实，建议赠送200元话费",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0015",
            "batch_id": batches[1].id,
            "source": "线下CSV导入",
            "channel": "APP自助",
            "customer_name": "高批量3",
            "customer_phone": "13911110015",
            "id_card": "110101198203033456",
            "address": "北京市海淀区五道口",
            "complaint_type": "业务办理",
            "complaint_content": "批量结案演示数据3：客户反映业务办理失败，导致错过优惠活动，要求赔偿损失。",
            "complaint_level": "一般",
            "involved_product": "新入网优惠",
            "involved_amount": 800.0,
            "original_dept": "营销中心",
            "original_handler": "营销专员",
            "original_status": "已核实",
            "status": "待复核",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=52),
            "agent_remark": "批量结案演示3",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=28),
            "supervisor_result": "转派处理",
            "assigned_dept": "营销中心",
            "assigned_handler": "营销主管",
            "exception_reason": "系统故障导致办理失败",
            "supervisor_remark": "已核实，建议赔付300元",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0016",
            "batch_id": batches[0].id,
            "source": "线下Excel导入",
            "channel": "电话",
            "customer_name": "审计赔付1",
            "customer_phone": "13911110016",
            "id_card": "110101197005055678",
            "address": "北京市西城区金融街",
            "complaint_type": "费用争议",
            "complaint_content": "赔付审计样例1：国际漫游费用多收，已核实，双倍赔偿。",
            "complaint_level": "重要",
            "involved_product": "国际漫游",
            "involved_amount": 1200.0,
            "original_dept": "国际业务部",
            "original_handler": "国际专员",
            "original_status": "已处理",
            "status": "已完成",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=300),
            "agent_remark": "赔付审计样例1-双倍赔偿",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=260),
            "supervisor_result": "转派处理",
            "assigned_dept": "国际业务部",
            "assigned_handler": "国际经理",
            "exception_reason": "漫游话单计费错误",
            "supervisor_remark": "计费系统故障，建议双倍赔偿2400元",
            "manager_confirm_by": manager.id,
            "manager_confirm_at": now - timedelta(hours=220),
            "manager_result": "赔付通过",
            "compensation_amount": 2400.0,
            "compensation_method": "话费充值",
            "manager_remark": "审计样例：双倍赔偿，已充值到客户账户",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0017",
            "batch_id": batches[0].id,
            "source": "线下Excel导入",
            "channel": "营业厅",
            "customer_name": "审计赔付2",
            "customer_phone": "13911110017",
            "id_card": "110101197506066789",
            "address": "北京市东城区王府井",
            "complaint_type": "终端质量",
            "complaint_content": "赔付审计样例2：手机屏幕故障，符合三包换机，已更换新机并补偿。",
            "complaint_level": "重要",
            "involved_product": "5G手机合约",
            "involved_amount": 5999.0,
            "original_dept": "终端售后中心",
            "original_handler": "售后经理",
            "original_status": "已换机",
            "status": "已完成",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=280),
            "agent_remark": "赔付审计样例2-终端质量",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=240),
            "supervisor_result": "转派处理",
            "assigned_dept": "终端售后中心",
            "assigned_handler": "售后总监",
            "exception_reason": "手机屏幕出厂缺陷",
            "supervisor_remark": "符合三包换机，建议补偿500元+赠送6个月会员",
            "manager_confirm_by": manager.id,
            "manager_confirm_at": now - timedelta(hours=200),
            "manager_result": "部分赔付",
            "compensation_amount": 500.0,
            "compensation_method": "赠送业务",
            "manager_remark": "审计样例：已更换新机，额外补偿500元+6个月视频会员",
        },
        {
            "complaint_no": f"TS{now.strftime('%Y%m%d')}0018",
            "batch_id": batches[0].id,
            "source": "线下Excel导入",
            "channel": "10086热线",
            "customer_name": "审计赔付3",
            "customer_phone": "13911110018",
            "id_card": "110101198507077890",
            "address": "北京市朝阳区三里屯",
            "complaint_type": "营销骚扰",
            "complaint_content": "赔付审计样例3：频繁营销电话投诉，工信部备案，全额赔偿。",
            "complaint_level": "紧急",
            "involved_product": "全业务",
            "involved_amount": 3000.0,
            "original_dept": "营销中心",
            "original_handler": "外呼总监",
            "original_status": "已整改",
            "status": "已完成",
            "agent_submit_by": agent.id,
            "agent_submit_at": now - timedelta(hours=320),
            "agent_remark": "赔付审计样例3-工信部备案",
            "supervisor_handle_by": supervisor.id,
            "supervisor_handle_at": now - timedelta(hours=280),
            "supervisor_result": "转派处理",
            "assigned_dept": "合规部",
            "assigned_handler": "合规经理",
            "exception_reason": "工信部备案投诉",
            "supervisor_remark": "涉及监管，建议全额赔偿3000元并严肃处理责任人",
            "manager_confirm_by": manager.id,
            "manager_confirm_at": now - timedelta(hours=240),
            "manager_result": "赔付通过",
            "compensation_amount": 3000.0,
            "compensation_method": "现金赔偿",
            "manager_remark": "审计样例：工信部备案投诉，现金赔偿3000元，已整改外呼流程",
        },
    ]

    complaints = []
    for cd in complaints_data:
        c = UpgradeComplaint(**cd)
        db.add(c)
        db.flush()
        complaints.append(c)
        ledger = OfflineLedger(
            complaint_no=c.complaint_no,
            batch_no=batches[0].batch_no if c.batch_id == batches[0].id else batches[1].batch_no,
            source=c.source,
            original_content=f"客户: {c.customer_name}, 电话: {c.customer_phone}, 内容: {c.complaint_content[:50]}...",
            import_status="成功",
            imported_by=agent.id,
        )
        db.add(ledger)
    return complaints


def create_operations(db, users, complaints):
    agent = users["agent"]
    supervisor = users["supervisor"]
    manager = users["manager"]
    now = datetime.now()

    def add_op(cid, oid, role, action, fs, ts, remark, ts_time, exception_reason=None, extra_data=None):
        op = OperationLog(
            complaint_id=cid,
            operator_id=oid,
            operator_role=role,
            action=action,
            from_status=fs,
            to_status=ts,
            remark=remark,
            exception_reason=exception_reason,
            created_at=ts_time,
            extra_data=extra_data,
        )
        db.add(op)

    add_op(complaints[2].id, agent.id, "agent", "发起升级", "重新提交", "待质检", "证据已上传", now - timedelta(hours=24))
    add_op(complaints[3].id, agent.id, "agent", "发起升级", "待提交", "待质检", "首次提交升级", now - timedelta(hours=72))
    add_op(complaints[3].id, supervisor.id, "supervisor", "退回坐席", "待质检", "已退回", "缺少套餐变更协议截图", now - timedelta(hours=36))
    add_op(complaints[4].id, agent.id, "agent", "发起升级", "待提交", "待质检", "涉及工信部备案", now - timedelta(hours=96))
    add_op(complaints[4].id, supervisor.id, "supervisor", "责任转派", "待质检", "待复核", "已核实外呼记录，建议赔付1000元", now - timedelta(hours=60), "涉及监管投诉，需合规部介入")
    add_op(complaints[5].id, agent.id, "agent", "发起升级", "待提交", "待质检", "客户情绪激动", now - timedelta(hours=120))
    add_op(complaints[5].id, supervisor.id, "supervisor", "责任转派", "待质检", "待复核", "已核实情况属实", now - timedelta(hours=96))
    add_op(complaints[5].id, manager.id, "manager", "退回主管", "待复核", "主管退回", "缺少现场测试报告和施工方案", now - timedelta(hours=48))
    add_op(complaints[6].id, agent.id, "agent", "发起升级", "待提交", "待质检", "费用争议金额较大", now - timedelta(hours=240))
    add_op(complaints[6].id, supervisor.id, "supervisor", "责任转派", "待质检", "待复核", "话单核实后确有误差，建议赔付3400元", now - timedelta(hours=200), "漫游话单异常")
    add_op(complaints[6].id, manager.id, "manager", "赔付确认", "待复核", "已完成", "赔付3400元到客户账户", now - timedelta(hours=160),
           extra_data={"result": "赔付通过", "compensationAmount": 3400.0, "compensationMethod": "话费充值"})
    add_op(complaints[7].id, agent.id, "agent", "发起升级", "待提交", "待质检", "符合三包换机条件", now - timedelta(hours=12))
    add_op(complaints[9].id, agent.id, "agent", "发起升级", "待提交", "待质检", "管局投诉，24小时内需回复", now - timedelta(hours=36))
    add_op(complaints[9].id, supervisor.id, "supervisor", "责任转派", "待质检", "待复核", "已解除转网限制，建议赠送话费补偿", now - timedelta(hours=24), "监管投诉")
    add_op(complaints[10].id, agent.id, "agent", "发起升级", "待提交", "待质检", "校园用户群体", now - timedelta(hours=48))
    add_op(complaints[10].id, supervisor.id, "supervisor", "退回坐席", "待质检", "已退回", "请补充套餐协议截图和近3个月账单", now - timedelta(hours=24))
    add_op(complaints[11].id, agent.id, "agent", "发起升级", "待提交", "待质检", "老年用户，按规范处理", now - timedelta(hours=180))
    add_op(complaints[11].id, supervisor.id, "supervisor", "责任转派", "待质检", "待复核", "业务开通录音无客户确认，建议全额退款", now - timedelta(hours=150), "疑似不知情开通")
    add_op(complaints[11].id, manager.id, "manager", "赔付确认", "待复核", "已完成", "全额退款120元，并关闭所有增值业务", now - timedelta(hours=120),
           extra_data={"result": "赔付通过", "compensationAmount": 120.0, "compensationMethod": "话费返还"})

    for i in [12, 13, 14]:
        c = complaints[i]
        add_op(c.id, agent.id, "agent", "发起升级", "待提交", "待质检", c.agent_remark, now - timedelta(hours=48 + i * 2))
        add_op(c.id, supervisor.id, "supervisor", "责任转派", "待质检", "待复核", c.supervisor_remark, now - timedelta(hours=24 + i * 2), c.exception_reason,
               extra_data={"result": "转派处理", "assignedDept": c.assigned_dept, "assignedHandler": c.assigned_handler})

    add_op(complaints[15].id, agent.id, "agent", "发起升级", "待提交", "待质检", "赔付审计样例1-双倍赔偿", now - timedelta(hours=300))
    add_op(complaints[15].id, supervisor.id, "supervisor", "责任转派", "待质检", "待复核", "计费系统故障，建议双倍赔偿2400元", now - timedelta(hours=260), "漫游话单计费错误",
           extra_data={"result": "转派处理", "assignedDept": "国际业务部", "assignedHandler": "国际经理"})
    add_op(complaints[15].id, manager.id, "manager", "赔付确认", "待复核", "已完成", "审计样例：双倍赔偿，已充值到客户账户", now - timedelta(hours=220),
           extra_data={"result": "赔付通过", "compensationAmount": 2400.0, "compensationMethod": "话费充值"})

    add_op(complaints[16].id, agent.id, "agent", "发起升级", "待提交", "待质检", "赔付审计样例2-终端质量", now - timedelta(hours=280))
    add_op(complaints[16].id, supervisor.id, "supervisor", "责任转派", "待质检", "待复核", "符合三包换机，建议补偿500元+赠送6个月会员", now - timedelta(hours=240), "手机屏幕出厂缺陷",
           extra_data={"result": "转派处理", "assignedDept": "终端售后中心", "assignedHandler": "售后总监"})
    add_op(complaints[16].id, manager.id, "manager", "赔付确认", "待复核", "已完成", "审计样例：已更换新机，额外补偿500元+6个月视频会员", now - timedelta(hours=200),
           extra_data={"result": "部分赔付", "compensationAmount": 500.0, "compensationMethod": "赠送业务"})

    add_op(complaints[17].id, agent.id, "agent", "发起升级", "待提交", "待质检", "赔付审计样例3-工信部备案", now - timedelta(hours=320))
    add_op(complaints[17].id, supervisor.id, "supervisor", "责任转派", "待质检", "待复核", "涉及监管，建议全额赔偿3000元并严肃处理责任人", now - timedelta(hours=280), "工信部备案投诉",
           extra_data={"result": "转派处理", "assignedDept": "合规部", "assignedHandler": "合规经理"})
    add_op(complaints[17].id, manager.id, "manager", "赔付确认", "待复核", "已完成", "审计样例：工信部备案投诉，现金赔偿3000元，已整改外呼流程", now - timedelta(hours=240),
           extra_data={"result": "赔付通过", "compensationAmount": 3000.0, "compensationMethod": "现金赔偿"})


def create_evidences(db, users, complaints):
    agent = users["agent"]
    supervisor = users["supervisor"]
    manager = users["manager"]
    now = datetime.now()

    evidences_data = [
        (complaints[2].id, agent.id, "通话录音", "投诉通话录音.wav", "/files/ts0003_call.wav", "客户投诉宽带故障通话录音"),
        (complaints[2].id, agent.id, "聊天截图", "微信沟通截图.png", "/files/ts0003_chat.png", "与客户微信沟通记录"),
        (complaints[4].id, agent.id, "证明材料", "工信部备案截图.png", "/files/ts0005_miit.png", "工信部投诉备案截图"),
        (complaints[4].id, supervisor.id, "调查记录", "外呼记录核查.pdf", "/files/ts0005_check.pdf", "外呼记录核查报告"),
        (complaints[6].id, agent.id, "账单截图", "国际漫游账单.png", "/files/ts0007_bill.png", "客户漫游账单截图"),
        (complaints[6].id, supervisor.id, "核查报告", "漫游话单核查.pdf", "/files/ts0007_report.pdf", "国际漫游话单核查报告"),
        (complaints[6].id, manager.id, "赔付凭证", "赔付审批单.png", "/files/ts0007_pay.png", "赔付审批单"),
        (complaints[7].id, agent.id, "维修记录", "手机维修单1.jpg", "/files/ts0008_repair1.jpg", "第一次维修单"),
        (complaints[7].id, agent.id, "维修记录", "手机维修单2.jpg", "/files/ts0008_repair2.jpg", "第二次维修单"),
        (complaints[9].id, agent.id, "证明材料", "管局投诉截图.png", "/files/ts0010_gov.png", "管局投诉截图"),
        (complaints[9].id, supervisor.id, "调查记录", "转网限制核查.pdf", "/files/ts0010_check.pdf", "转网限制核查报告"),
        (complaints[11].id, agent.id, "账单截图", "增值业务扣费账单.png", "/files/ts0012_bill.png", "增值业务扣费明细"),
        (complaints[11].id, supervisor.id, "调查记录", "业务开通录音核查.pdf", "/files/ts0012_audio.pdf", "业务开通录音核查报告"),
        (complaints[11].id, manager.id, "赔付凭证", "话费返还凭证.png", "/files/ts0012_pay.png", "话费返还凭证"),
    ]

    for cid, uid, et, fn, fu, desc in evidences_data:
        ev = Evidence(
            complaint_id=cid,
            upload_by=uid,
            evidence_type=et,
            file_name=fn,
            file_url=fu,
            description=desc,
        )
        db.add(ev)
