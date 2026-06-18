from datetime import datetime, timedelta, date
from models import db, User, MeetingOrder, MeetingOrderLog
from app import create_app

app = create_app()

def seed_data():
    with app.app_context():
        db.drop_all()
        db.create_all()
        print("数据库表已重建")

        users = [
            {
                'username': 'reception',
                'password': '123456',
                'full_name': '王接待',
                'role': 'meeting_registrar',
                'department': '前厅部'
            },
            {
                'username': 'housemaster',
                'password': '123456',
                'full_name': '李主管',
                'role': 'meeting_auditor',
                'department': '客房部'
            },
            {
                'username': 'dutymanager',
                'password': '123456',
                'full_name': '张经理',
                'role': 'group_reviewer',
                'department': '总经办'
            },
            {
                'username': 'reception2',
                'password': '123456',
                'full_name': '赵前台',
                'role': 'meeting_registrar',
                'department': '前厅部'
            },
            {
                'username': 'housemaster2',
                'password': '123456',
                'full_name': '刘主管',
                'role': 'meeting_auditor',
                'department': '客房部'
            },
        ]

        user_map = {}
        for u_data in users:
            u = User(
                username=u_data['username'],
                full_name=u_data['full_name'],
                role=u_data['role'],
                department=u_data['department']
            )
            u.set_password(u_data['password'])
            db.session.add(u)
            db.session.flush()
            user_map[u_data['username']] = u
        db.session.commit()
        print("用户数据已写入")

        reception_user = user_map['reception']
        reception2_user = user_map['reception2']
        housemaster_user = user_map['housemaster']
        housemaster2_user = user_map['housemaster2']
        dutymanager_user = user_map['dutymanager']

        now = datetime.utcnow()

        orders = [
            {
                'order_no': 'MT20260619001',
                'title': '集团Q2季度高管例会',
                'meeting_type': '季度例会',
                'host_department': '总裁办',
                'host_contact': '陈秘书',
                'host_phone': '13800138000',
                'meeting_date': date(2026, 6, 25),
                'start_time': '09:00',
                'end_time': '12:00',
                'venue': '一号宴会厅A区',
                'expected_attendees': 35,
                'layout_requirement': '课桌式，35人',
                'equipment': '投影仪、麦克风、白板、视频会议设备',
                'catering': '茶歇（咖啡、点心）',
                'budget_amount': 18000.0,
                'actual_amount': 0,
                'invoice_info': '集团总公司增值税专用发票',
                'settlement_status': '未结算',
                'status': 'pending_sign',
                'current_handler_role': 'meeting_auditor',
                'exception_reason': None,
                'exception_type': None,
                'version': 1,
                'deadline': now + timedelta(hours=36),
                'warning_level': 'normal',
                'created_by': reception_user.id,
                'assigned_to': housemaster_user.id,
                'logs': [
                    {
                        'action': 'create',
                        'action_label': '创建会议订单',
                        'from_status': None,
                        'to_status': 'pending_sign',
                        'from_handler_role': None,
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'meeting_registrar',
                        'handler_id': reception_user.id,
                        'handler_name': '王接待',
                        'version_before': None,
                        'version_after': 1,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '前厅接待完成会议预订登记，提交至客房主管待签收办理'
                    }
                ]
            },
            {
                'order_no': 'MT20260618002',
                'title': '华东区域销售复盘会',
                'meeting_type': '区域会议',
                'host_department': '销售部',
                'host_contact': '林总监',
                'host_phone': '13900139000',
                'meeting_date': date(2026, 6, 22),
                'start_time': '14:00',
                'end_time': '18:00',
                'venue': '三号会议厅',
                'expected_attendees': 20,
                'layout_requirement': 'U型，20人',
                'equipment': '两台投影仪、翻页笔',
                'catering': '下午茶歇',
                'budget_amount': 12000.0,
                'actual_amount': 0,
                'invoice_info': '',
                'settlement_status': '未结算',
                'status': 'exception_return',
                'current_handler_role': 'meeting_registrar',
                'exception_reason': '1. 发票信息缺失，请补全发票抬头、税号；2. 缺少签到台布置方案；3. 茶歇标准未明确（如：人均标准）。',
                'exception_type': 'missing_material',
                'version': 2,
                'deadline': now + timedelta(hours=8),
                'warning_level': 'warn',
                'created_by': reception2_user.id,
                'assigned_to': reception2_user.id,
                'logs': [
                    {
                        'action': 'create',
                        'action_label': '创建会议订单',
                        'from_status': None,
                        'to_status': 'pending_sign',
                        'from_handler_role': None,
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'meeting_registrar',
                        'handler_id': reception2_user.id,
                        'handler_name': '赵前台',
                        'version_before': None,
                        'version_after': 1,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '前厅接待完成会议预订登记'
                    },
                    {
                        'action': 'return_for_correction',
                        'action_label': '退回补正（缺材料）',
                        'from_status': 'pending_sign',
                        'to_status': 'exception_return',
                        'from_handler_role': 'meeting_auditor',
                        'to_handler_role': 'meeting_registrar',
                        'handler_role': 'meeting_auditor',
                        'handler_id': housemaster2_user.id,
                        'handler_name': '刘主管',
                        'version_before': 1,
                        'version_after': 2,
                        'exception_reason': '1. 发票信息缺失，请补全发票抬头、税号；2. 缺少签到台布置方案；3. 茶歇标准未明确（如：人均标准）。',
                        'exception_type': 'missing_material',
                        'remark': '签收时发现材料缺失：发票信息、签到台方案、茶歇标准，退回前厅接待补正'
                    }
                ]
            },
            {
                'order_no': 'MT20260615003',
                'title': '集团供应商年度大会',
                'meeting_type': '供应商大会',
                'host_department': '采购中心',
                'host_contact': '孙经理',
                'host_phone': '13700137000',
                'meeting_date': date(2026, 6, 20),
                'start_time': '09:30',
                'end_time': '17:30',
                'venue': '二号宴会厅全厅',
                'expected_attendees': 120,
                'layout_requirement': '戏院式，前排VIP座位12个',
                'equipment': 'LED大屏、4只麦克风、专业音响、直播设备',
                'catering': '自助午餐（120人）+ 上下午茶歇',
                'budget_amount': 58000.0,
                'actual_amount': 0,
                'invoice_info': '集团采购中心专票',
                'settlement_status': '未结算',
                'status': 'pending_sign',
                'current_handler_role': 'meeting_auditor',
                'exception_reason': '办理截止时间已逾期，请客房主管立即处理',
                'exception_type': 'overdue',
                'version': 1,
                'deadline': now - timedelta(hours=6),
                'warning_level': 'danger',
                'created_by': reception_user.id,
                'assigned_to': housemaster_user.id,
                'logs': [
                    {
                        'action': 'create',
                        'action_label': '创建会议订单',
                        'from_status': None,
                        'to_status': 'pending_sign',
                        'from_handler_role': None,
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'meeting_registrar',
                        'handler_id': reception_user.id,
                        'handler_name': '王接待',
                        'version_before': None,
                        'version_after': 1,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '前厅接待提交供应商大会订单，原计划15日前完成签收办理，现已逾期'
                    }
                ]
            },
            {
                'order_no': 'MT20260610004',
                'title': '新品发布会场地协调会',
                'meeting_type': '协调会',
                'host_department': '品牌部',
                'host_contact': '周经理',
                'host_phone': '13600136000',
                'meeting_date': date(2026, 6, 18),
                'start_time': '10:00',
                'end_time': '11:30',
                'venue': '多功能厅B',
                'expected_attendees': 15,
                'layout_requirement': '圆桌式',
                'equipment': '投影仪、白板',
                'catering': '瓶装水',
                'budget_amount': 5000.0,
                'actual_amount': 5200.0,
                'invoice_info': '品牌部专票',
                'settlement_status': '已对账',
                'status': 'exception_return',
                'current_handler_role': 'meeting_auditor',
                'exception_reason': '1. 费用与预算偏差超过8%需补充说明；2. 签到表扫描件缺失；3. 场地布置验收单未上传。值班经理退回至客房主管重新办理。',
                'exception_type': 'returned',
                'version': 3,
                'deadline': now + timedelta(hours=14),
                'warning_level': 'warn',
                'created_by': reception2_user.id,
                'assigned_to': housemaster_user.id,
                'logs': [
                    {
                        'action': 'create',
                        'action_label': '创建会议订单',
                        'from_status': None,
                        'to_status': 'pending_sign',
                        'from_handler_role': None,
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'meeting_registrar',
                        'handler_id': reception2_user.id,
                        'handler_name': '赵前台',
                        'version_before': None,
                        'version_after': 1,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '前厅接待创建协调会订单'
                    },
                    {
                        'action': 'sign_off',
                        'action_label': '客房主管签收办理',
                        'from_status': 'pending_sign',
                        'to_status': 'pending_sign',
                        'from_handler_role': 'meeting_auditor',
                        'to_handler_role': 'group_reviewer',
                        'handler_role': 'meeting_auditor',
                        'handler_id': housemaster_user.id,
                        'handler_name': '李主管',
                        'version_before': 1,
                        'version_after': 2,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '完成场地布置、费用核对，提交至值班经理复核'
                    },
                    {
                        'action': 'return_for_correction',
                        'action_label': '值班经理退回（复核不通过）',
                        'from_status': 'pending_sign',
                        'to_status': 'exception_return',
                        'from_handler_role': 'group_reviewer',
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'group_reviewer',
                        'handler_id': dutymanager_user.id,
                        'handler_name': '张经理',
                        'version_before': 2,
                        'version_after': 3,
                        'exception_reason': '1. 费用与预算偏差超过8%需补充说明；2. 签到表扫描件缺失；3. 场地布置验收单未上传。',
                        'exception_type': 'returned',
                        'remark': '复核发现费用偏差、签到表、验收单问题，退回客房主管补充完善'
                    }
                ]
            },
            {
                'order_no': 'MT20260605005',
                'title': '新产品技术评审会',
                'meeting_type': '技术评审',
                'host_department': '研发中心',
                'host_contact': '吴总工',
                'host_phone': '13500135000',
                'meeting_date': date(2026, 6, 15),
                'start_time': '09:00',
                'end_time': '17:00',
                'venue': '一号会议厅',
                'expected_attendees': 25,
                'layout_requirement': '双列课桌式',
                'equipment': '投影仪*2、白板*2、视频会议终端',
                'catering': '自助午餐+茶歇',
                'budget_amount': 22000.0,
                'actual_amount': 21500.0,
                'invoice_info': '研发中心专票（已开票）',
                'settlement_status': '已结算',
                'status': 'signed_completed',
                'current_handler_role': 'group_reviewer',
                'exception_reason': '处理过程曾出现并发冲突（两位值班经理同时复核），已由张经理锁定并完成归档。',
                'exception_type': 'concurrency_conflict',
                'version': 4,
                'deadline': now + timedelta(days=5),
                'warning_level': 'normal',
                'created_by': reception_user.id,
                'assigned_to': dutymanager_user.id,
                'logs': [
                    {
                        'action': 'create',
                        'action_label': '创建会议订单',
                        'from_status': None,
                        'to_status': 'pending_sign',
                        'from_handler_role': None,
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'meeting_registrar',
                        'handler_id': reception_user.id,
                        'handler_name': '王接待',
                        'version_before': None,
                        'version_after': 1,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '前厅接待创建技术评审会订单'
                    },
                    {
                        'action': 'sign_off',
                        'action_label': '客房主管签收办理',
                        'from_status': 'pending_sign',
                        'to_status': 'pending_sign',
                        'from_handler_role': 'meeting_auditor',
                        'to_handler_role': 'group_reviewer',
                        'handler_role': 'meeting_auditor',
                        'handler_id': housemaster_user.id,
                        'handler_name': '李主管',
                        'version_before': 1,
                        'version_after': 2,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '完成场地布置、设备调试、费用结算确认'
                    },
                    {
                        'action': 'review',
                        'action_label': '值班经理锁定并复核',
                        'from_status': 'pending_sign',
                        'to_status': 'pending_sign',
                        'from_handler_role': 'group_reviewer',
                        'to_handler_role': 'group_reviewer',
                        'handler_role': 'group_reviewer',
                        'handler_id': dutymanager_user.id,
                        'handler_name': '张经理',
                        'version_before': 2,
                        'version_after': 3,
                        'exception_reason': None,
                        'exception_type': 'concurrency_conflict',
                        'remark': '检测到并发操作请求，已锁定当前订单并完成复核'
                    },
                    {
                        'action': 'archive',
                        'action_label': '集团归档完成',
                        'from_status': 'pending_sign',
                        'to_status': 'signed_completed',
                        'from_handler_role': 'group_reviewer',
                        'to_handler_role': 'group_reviewer',
                        'handler_role': 'group_reviewer',
                        'handler_id': dutymanager_user.id,
                        'handler_name': '张经理',
                        'version_before': 3,
                        'version_after': 4,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '会议订单全部资料齐全，费用已结算，签收完成归档'
                    }
                ]
            },
            {
                'order_no': 'MT20260601006',
                'title': '年度战略规划会议',
                'meeting_type': '战略会议',
                'host_department': '战略部',
                'host_contact': '黄总监',
                'host_phone': '13400134000',
                'meeting_date': date(2026, 6, 10),
                'start_time': '09:00',
                'end_time': '18:00',
                'venue': '董事会会议厅',
                'expected_attendees': 12,
                'layout_requirement': '椭圆会议桌，名牌摆放',
                'equipment': '投影仪、视频会议系统、同声传译',
                'catering': '高规格午餐+全天茶歇',
                'budget_amount': 35000.0,
                'actual_amount': 36200.0,
                'invoice_info': '战略部专票',
                'settlement_status': '已结算',
                'status': 'signed_completed',
                'current_handler_role': 'group_reviewer',
                'exception_reason': None,
                'exception_type': None,
                'version': 3,
                'deadline': now + timedelta(days=10),
                'warning_level': 'normal',
                'created_by': reception_user.id,
                'assigned_to': dutymanager_user.id,
                'logs': [
                    {
                        'action': 'create',
                        'action_label': '创建会议订单',
                        'from_status': None,
                        'to_status': 'pending_sign',
                        'from_handler_role': None,
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'meeting_registrar',
                        'handler_id': reception_user.id,
                        'handler_name': '王接待',
                        'version_before': None,
                        'version_after': 1,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '前厅接待创建战略规划会议订单'
                    },
                    {
                        'action': 'sign_off',
                        'action_label': '客房主管签收办理',
                        'from_status': 'pending_sign',
                        'to_status': 'pending_sign',
                        'from_handler_role': 'meeting_auditor',
                        'to_handler_role': 'group_reviewer',
                        'handler_role': 'meeting_auditor',
                        'handler_id': housemaster_user.id,
                        'handler_name': '李主管',
                        'version_before': 1,
                        'version_after': 2,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '完成场地布置、设备、餐饮确认，费用已结算'
                    },
                    {
                        'action': 'archive',
                        'action_label': '集团复核归档',
                        'from_status': 'pending_sign',
                        'to_status': 'signed_completed',
                        'from_handler_role': 'group_reviewer',
                        'to_handler_role': 'group_reviewer',
                        'handler_role': 'group_reviewer',
                        'handler_id': dutymanager_user.id,
                        'handler_name': '张经理',
                        'version_before': 2,
                        'version_after': 3,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '复核通过，完成签收归档'
                    }
                ]
            },
            {
                'order_no': 'MT20260620007',
                'title': '客户答谢晚宴筹备会',
                'meeting_type': '筹备会议',
                'host_department': '客户关系部',
                'host_contact': '钱经理',
                'host_phone': '13300133000',
                'meeting_date': date(2026, 6, 28),
                'start_time': '15:00',
                'end_time': '17:00',
                'venue': '多功能厅A',
                'expected_attendees': 18,
                'layout_requirement': '鱼骨式布置',
                'equipment': '投影仪、白板',
                'catering': '下午茶',
                'budget_amount': 6000.0,
                'actual_amount': 0,
                'invoice_info': '',
                'settlement_status': '未结算',
                'status': 'pending_sign',
                'current_handler_role': 'group_reviewer',
                'exception_reason': None,
                'exception_type': None,
                'version': 2,
                'deadline': now + timedelta(days=3),
                'warning_level': 'normal',
                'created_by': reception2_user.id,
                'assigned_to': dutymanager_user.id,
                'logs': [
                    {
                        'action': 'create',
                        'action_label': '创建会议订单',
                        'from_status': None,
                        'to_status': 'pending_sign',
                        'from_handler_role': None,
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'meeting_registrar',
                        'handler_id': reception2_user.id,
                        'handler_name': '赵前台',
                        'version_before': None,
                        'version_after': 1,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '前厅接待创建客户答谢晚宴筹备会订单'
                    },
                    {
                        'action': 'sign_off',
                        'action_label': '客房主管签收办理',
                        'from_status': 'pending_sign',
                        'to_status': 'pending_sign',
                        'from_handler_role': 'meeting_auditor',
                        'to_handler_role': 'group_reviewer',
                        'handler_role': 'meeting_auditor',
                        'handler_id': housemaster2_user.id,
                        'handler_name': '刘主管',
                        'version_before': 1,
                        'version_after': 2,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '场地布置完成，已确认餐饮与设备，提交复核'
                    }
                ]
            },
            {
                'order_no': 'MT20260612008',
                'title': '市场营销月度推进会',
                'meeting_type': '月度会议',
                'host_department': '市场部',
                'host_contact': '郑总监',
                'host_phone': '13200132000',
                'meeting_date': date(2026, 6, 16),
                'start_time': '10:00',
                'end_time': '12:00',
                'venue': '二号会议厅',
                'expected_attendees': 22,
                'layout_requirement': '课桌式',
                'equipment': '投影仪、麦克风',
                'catering': '上午茶歇',
                'budget_amount': 8000.0,
                'actual_amount': 7800.0,
                'invoice_info': '市场部专票',
                'settlement_status': '已对账',
                'status': 'pending_sign',
                'current_handler_role': 'group_reviewer',
                'version': 4,
                'warning_level': 'warn',
                'created_by': reception_user.id,
                'assigned_to': dutymanager_user.id,
                'logs': [
                    {
                        'action': 'create',
                        'action_label': '创建会议订单',
                        'from_status': None,
                        'to_status': 'pending_sign',
                        'from_handler_role': None,
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'meeting_registrar',
                        'handler_id': reception_user.id,
                        'handler_name': '王接待',
                        'version_before': None,
                        'version_after': 1,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '前厅接待创建市场部月度推进会订单'
                    },
                    {
                        'action': 'return_for_correction',
                        'action_label': '客房主管退回补正',
                        'from_status': 'pending_sign',
                        'to_status': 'exception_return',
                        'from_handler_role': 'meeting_auditor',
                        'to_handler_role': 'meeting_registrar',
                        'handler_role': 'meeting_auditor',
                        'handler_id': housemaster_user.id,
                        'handler_name': '李主管',
                        'version_before': 1,
                        'version_after': 2,
                        'exception_reason': '1. 茶歇菜单未确认；2. 投影仪规格与实际需求不符。',
                        'exception_type': 'missing_material',
                        'remark': '签收时发现茶歇菜单和投影仪规格问题，退回前厅接待补正'
                    },
                    {
                        'action': 'correct',
                        'action_label': '前厅接待补正提交',
                        'from_status': 'exception_return',
                        'to_status': 'pending_sign',
                        'from_handler_role': 'meeting_registrar',
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'meeting_registrar',
                        'handler_id': reception_user.id,
                        'handler_name': '王接待',
                        'version_before': 2,
                        'version_after': 3,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '已确认茶歇菜单（西式），已更换1080P投影仪，重新提交签收办理'
                    },
                    {
                        'action': 'sign_off',
                        'action_label': '客房主管签收办理',
                        'from_status': 'pending_sign',
                        'to_status': 'pending_sign',
                        'from_handler_role': 'meeting_auditor',
                        'to_handler_role': 'group_reviewer',
                        'handler_role': 'meeting_auditor',
                        'handler_id': housemaster_user.id,
                        'handler_name': '李主管',
                        'version_before': 3,
                        'version_after': 4,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '完成场地布置与费用核对，提交值班经理复核'
                    }
                ]
            },
            {
                'order_no': 'MT20260622009',
                'title': '月底集中：季度销售总结会',
                'meeting_type': '季度会议',
                'host_department': '销售中心',
                'host_contact': '马总',
                'host_phone': '13100131000',
                'meeting_date': date(2026, 6, 30),
                'start_time': '09:00',
                'end_time': '18:00',
                'venue': '一号宴会厅全厅',
                'expected_attendees': 80,
                'layout_requirement': '分组课桌式（8组）',
                'equipment': 'LED屏、6只无线麦、视频会议、直播推流',
                'catering': '自助午餐+全天茶歇',
                'budget_amount': 45000.0,
                'actual_amount': 0,
                'invoice_info': '销售中心增值税专票',
                'settlement_status': '未结算',
                'status': 'pending_sign',
                'current_handler_role': 'group_reviewer',
                'exception_reason': '值班经理已复核通过（未归档），月底集中归档队列待处理',
                'exception_type': None,
                'version': 3,
                'deadline': now + timedelta(days=2),
                'warning_level': 'warn',
                'created_by': reception_user.id,
                'assigned_to': dutymanager_user.id,
                'logs': [
                    {
                        'action': 'create',
                        'action_label': '创建会议订单',
                        'from_status': None,
                        'to_status': 'pending_sign',
                        'from_handler_role': None,
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'meeting_registrar',
                        'handler_id': reception_user.id,
                        'handler_name': '王接待',
                        'version_before': None,
                        'version_after': 1,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '前厅接待创建季度销售总结会订单，月底集中归档'
                    },
                    {
                        'action': 'sign_off',
                        'action_label': '客房主管签收办理',
                        'from_status': 'pending_sign',
                        'to_status': 'pending_sign',
                        'from_handler_role': 'meeting_auditor',
                        'to_handler_role': 'group_reviewer',
                        'handler_role': 'meeting_auditor',
                        'handler_id': housemaster_user.id,
                        'handler_name': '李主管',
                        'version_before': 1,
                        'version_after': 2,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '完成场地布置方案、餐饮确认、设备调试，提交复核'
                    },
                    {
                        'action': 'review',
                        'action_label': '值班经理复核通过（待归档）',
                        'from_status': 'pending_sign',
                        'to_status': 'pending_sign',
                        'from_handler_role': 'group_reviewer',
                        'to_handler_role': 'group_reviewer',
                        'handler_role': 'group_reviewer',
                        'handler_id': dutymanager_user.id,
                        'handler_name': '张经理',
                        'version_before': 2,
                        'version_after': 3,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '复核通过，加入月底集中归档队列，月底统一归档'
                    }
                ]
            },
            {
                'order_no': 'MT20260625010',
                'title': '月底集中：集团董事会特别会议',
                'meeting_type': '董事会',
                'host_department': '董事会办公室',
                'host_contact': '何秘',
                'host_phone': '13000130000',
                'meeting_date': date(2026, 7, 2),
                'start_time': '09:00',
                'end_time': '12:00',
                'venue': '董事会会议厅',
                'expected_attendees': 9,
                'layout_requirement': '董事会议桌，名牌+鲜花',
                'equipment': '投影仪、白板、视频会议、录音笔',
                'catering': '高规格茶歇',
                'budget_amount': 28000.0,
                'actual_amount': 0,
                'invoice_info': '董事会办公室专票',
                'settlement_status': '未结算',
                'status': 'pending_sign',
                'current_handler_role': 'meeting_auditor',
                'exception_reason': '月底集中办理队列，客房主管批量签收办理待处理',
                'exception_type': None,
                'version': 1,
                'deadline': now + timedelta(days=5),
                'warning_level': 'normal',
                'created_by': reception2_user.id,
                'assigned_to': housemaster_user.id,
                'logs': [
                    {
                        'action': 'create',
                        'action_label': '创建会议订单',
                        'from_status': None,
                        'to_status': 'pending_sign',
                        'from_handler_role': None,
                        'to_handler_role': 'meeting_auditor',
                        'handler_role': 'meeting_registrar',
                        'handler_id': reception2_user.id,
                        'handler_name': '赵前台',
                        'version_before': None,
                        'version_after': 1,
                        'exception_reason': None,
                        'exception_type': None,
                        'remark': '前厅接待创建董事会特别会议订单，月底集中办理队列'
                    }
                ]
            }
        ]

        for o_data in orders:
            logs_data = o_data.pop('logs')
            order = MeetingOrder(**o_data)
            db.session.add(order)
            db.session.flush()

            for log_data in logs_data:
                log = MeetingOrderLog(meeting_order_id=order.id, **log_data)
                db.session.add(log)
        db.session.commit()
        print("会议订单数据已写入（共 {} 条）".format(len(orders)))

        print("\n=== 演示账号 ===")
        print("前厅接待（会议登记员）：reception / 123456（王接待）")
        print("                 或：reception2 / 123456（赵前台）")
        print("客房主管（会议审核主管）：housemaster / 123456（李主管）")
        print("                 或：housemaster2 / 123456（刘主管）")
        print("值班经理（集团复核负责人）：dutymanager / 123456（张经理）")
        print("\n=== 演示路径覆盖 ===")
        print("1. 待签收办理    -> MT20260619001 / MT20260615003（客房主管可签收办理/退回）")
        print("2. 前厅接待补正  -> MT20260618002（前厅接待可补正提交）")
        print("3. 退回再办理    -> MT20260610004（客房主管被退回后可重新办理/再退回）")
        print("4. 复核→再归档   -> MT20260622009（值班经理已复核，月底集中归档）")
        print("5. 复核后退回    -> MT20260620007 / MT20260612008（值班经理可复核/归档/退回）")
        print("6. 已归档完成    -> MT20260601006 / MT20260605005（含并发冲突记录）")
        print("7. 补正→签收→复核→归档完整链路 -> MT20260612008（日志完整记录版本流转）")
        print("\nSeed 数据完成！")


if __name__ == '__main__':
    seed_data()
