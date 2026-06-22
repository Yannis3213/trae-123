import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app import app, db
from models import User, GuestOrder, AuditTrail, AbnormalAppeal, BatchResult
from datetime import datetime, timedelta
import json

def seed():
    with app.app_context():
        db.drop_all()
        db.create_all()
        print('Tables recreated')

        registrar1 = User(username='qiantai01', password='123456', role='registrar',
                          display_name='李晓燕', department='前厅部')
        registrar2 = User(username='qiantai02', password='123456', role='registrar',
                          display_name='王建国', department='前厅部')
        auditor1 = User(username='kefang01', password='123456', role='auditor',
                        display_name='张丽华', department='客房部')
        auditor2 = User(username='kefang02', password='123456', role='auditor',
                        display_name='陈志强', department='客房部')
        reviewer1 = User(username='zhuban01', password='123456', role='reviewer',
                         display_name='刘明辉', department='值班经理室')
        reviewer2 = User(username='zhuban02', password='123456', role='reviewer',
                         display_name='赵冬梅', department='值班经理室')

        db.session.add_all([registrar1, registrar2, auditor1, auditor2, reviewer1, reviewer2])
        db.session.flush()
        print('Users created')

        now = datetime.utcnow()

        def add_audit(order, user, action, from_s=None, to_s=None, remark=None, evidence=None):
            t = AuditTrail(order_id=order.id, operator=user.display_name,
                           operator_role={'registrar':'住客登记员','auditor':'住客审核主管','reviewer':'酒店集团复核负责人'}.get(user.role,user.role),
                           action=action, from_status=from_s, to_status=to_s,
                           remark=remark,
                           evidence=json.dumps(evidence, ensure_ascii=False) if evidence else None)
            db.session.add(t)

        base = now - timedelta(days=30)

        # ============== o1：已归档（完整顺利流程） ==============
        # version: 创建1+预订2+入住3+退房4+办理5+归档6 = 6
        o1 = GuestOrder(
            order_no='HO20260520100001ABCD',
            guest_name='张伟', id_card='110101199003074567', phone='13800138001',
            room_no='1208', room_type='豪华大床房',
            planned_check_in=base+timedelta(days=1,hours=14), planned_check_out=base+timedelta(days=3,hours=12),
            check_in_date=base+timedelta(days=1,hours=14,minutes=30), check_out_date=base+timedelta(days=3,hours=11,minutes=45),
            total_amount=2680, paid_amount=2680,
            status='已复查', current_handler='', version=6,
            audit_remark='【已归档】复核通过，订单已完成全部流程并归档',
            booking_confirmed=True, check_in_registered=True, check_out_settled=True,
            booking_evidence=json.dumps([{'type':'预订确认单','url':'/ev/booking/01','note':'网络平台预订确认'}]),
            check_in_evidence=json.dumps([{'type':'身份证扫描件','url':'/ev/id/01','note':'身份核验通过'},{'type':'入住签字单','url':'/ev/sign/01','note':'客人签字'}]),
            check_out_evidence=json.dumps([{'type':'结算发票','url':'/ev/inv/01','note':'增值税普通发票'},{'type':'POS刷卡单','url':'/ev/pos/01','note':'2680元'}]),
            abnormal_reason=None, overdue_days=0,
            created_by=registrar1.display_name,
            created_at=base, updated_at=base+timedelta(days=4)
        )
        db.session.add(o1); db.session.flush()
        add_audit(o1, registrar1, '创建订单', None, '待确认', '前厅接待发起住客订单')
        add_audit(o1, registrar1, '预订确认', None, None, '【登记员待办】预订信息确认无误')
        add_audit(o1, registrar1, '入住登记', None, None, '【登记员待办】客人已入住1208房间')
        add_audit(o1, registrar1, '退房结算', '待确认', '待确认', '【登记员待办】退房结算完成，提交主管办理')
        add_audit(o1, auditor1, '审核办理', '待确认', '待确认', '【主管待办】客房主管确认办理通过，提交值班经理复核')
        add_audit(o1, reviewer1, '复核归档', '待确认', '已复查', '【复核待办】值班经理确认复核通过，订单归档')

        # ============== o2：登记员待办-异常+申诉被驳回补正 ==============
        # version: 创建1+预订2+入住3+退房(异常)4+退回补正5 = 5
        # 申诉提交和驳回不改变order version
        o2 = GuestOrder(
            order_no='HO20260601100002EFGH',
            guest_name='李娜', id_card='310104198812123344', phone='13900139002',
            room_no='1506', room_type='行政套房',
            planned_check_in=now-timedelta(days=5,hours=10), planned_check_out=now-timedelta(days=2,hours=12),
            check_in_date=now-timedelta(days=5,hours=9,minutes=45), check_out_date=now-timedelta(days=2,hours=13,minutes=10),
            total_amount=5880, paid_amount=5880,
            status='异常', current_handler='住客登记员', version=5,
            audit_remark='【登记员待办】缺少入住和退房凭证，申诉已被驳回，待补正后重新提交',
            booking_confirmed=True, check_in_registered=True, check_out_settled=True,
            booking_evidence=json.dumps([{'type':'协议公司预订','url':'/ev/booking/02','note':'ABC公司协议'}]),
            check_in_evidence=json.dumps([]),
            check_out_evidence=json.dumps([]),
            abnormal_reason='缺少：入住登记凭证、退房结算凭证',
            overdue_days=0,
            created_by=registrar2.display_name,
            created_at=now-timedelta(days=6), updated_at=now-timedelta(days=1,hours=3)
        )
        db.session.add(o2); db.session.flush()
        add_audit(o2, registrar2, '创建订单', None, '待确认', '前厅接待发起住客订单')
        add_audit(o2, registrar2, '预订确认', None, None, '【登记员待办】协议公司预订确认')
        add_audit(o2, registrar2, '入住登记', None, None, '【登记员待办】客人已入住，凭证待补')
        add_audit(o2, registrar2, '退房结算', '待确认', '异常', '【登记员待办】退房完成但缺入住和退房凭证，标记异常')
        add_audit(o2, auditor2, '退回补正', '异常', '异常', '【主管待办→登记员待办】客房主管退回补正，要求补充凭证')
        add_audit(o2, registrar2, '提交申诉', '异常', '异常', '申诉编号AP202606221004DDD：客人为协议公司高管，入住时走绿色通道，凭证由行政部统一提供')
        add_audit(o2, reviewer2, '驳回申诉', '异常', '异常', '驳回申诉AP202606221004DDD：行政部统一提供不是理由，请在24小时内补充客人签字的入住登记单和结算确认书')

        # ============== o3：登记员待办-逾期+申诉待受理 ==============
        # version: 创建1+预订2+入住3+退房(异常)4+退回补正5 = 5
        o3 = GuestOrder(
            order_no='HO20260610100003IJKL',
            guest_name='王芳', id_card='440106199205056677', phone='13700137003',
            room_no='0812', room_type='标准双床房',
            planned_check_in=now-timedelta(days=12,hours=14), planned_check_out=now-timedelta(days=9,hours=12),
            check_in_date=now-timedelta(days=12,hours=15), check_out_date=now-timedelta(days=6,hours=10,minutes=30),
            total_amount=1890, paid_amount=1890,
            status='异常', current_handler='住客登记员', version=5,
            audit_remark='【登记员待办】逾期3天，退回补正中；登记员已提交申诉待受理',
            booking_confirmed=True, check_in_registered=True, check_out_settled=True,
            booking_evidence=json.dumps([{'type':'官网预订','url':'/ev/booking/03'}]),
            check_in_evidence=json.dumps([{'type':'身份证','url':'/ev/id/03'}]),
            check_out_evidence=json.dumps([]),
            abnormal_reason='缺少：退房结算凭证；逾期 3 天未完成追溯',
            overdue_days=3,
            created_by=registrar1.display_name,
            created_at=now-timedelta(days=13), updated_at=now-timedelta(hours=5)
        )
        db.session.add(o3); db.session.flush()
        add_audit(o3, registrar1, '创建订单', None, '待确认', '前厅接待发起住客订单')
        add_audit(o3, registrar1, '预订确认', None, None, '【登记员待办】预订确认')
        add_audit(o3, registrar1, '入住登记', None, None, '【登记员待办】入住登记')
        add_audit(o3, registrar1, '退房结算', '待确认', '异常', '【登记员待办】退房但缺结算凭证，已逾期3天')
        add_audit(o3, auditor1, '退回补正', '异常', '异常', '【主管待办→登记员待办】客房主管退回补正退房凭证')
        add_audit(o3, registrar1, '提交申诉', '异常', '异常', '申诉编号AP202606201001AAA：客人退房时使用公司转账，凭证到账延迟3天，今日已收到银行回单待上传')

        # ============== o4：主管待办-退房结算完成待办理 ==============
        # version: 创建1+预订2+入住3+退房4 = 4
        o4 = GuestOrder(
            order_no='HO20260615100004MNOP',
            guest_name='刘洋', id_card='510107199510108899', phone='13600136004',
            room_no='2201', room_type='总统套房',
            planned_check_in=now-timedelta(days=7,hours=14), planned_check_out=now-timedelta(days=4,hours=12),
            check_in_date=now-timedelta(days=7,hours=14,minutes=20), check_out_date=now-timedelta(days=4,hours=11,minutes=50),
            total_amount=18800, paid_amount=18800,
            status='待确认', current_handler='住客审核主管', version=4,
            audit_remark='【主管待办】退房结算完成，待客房主管审核办理',
            booking_confirmed=True, check_in_registered=True, check_out_settled=True,
            booking_evidence=json.dumps([{'type':'VIP预订','url':'/ev/booking/04','note':'VIP客户绿色通道'}]),
            check_in_evidence=json.dumps([{'type':'证件扫描','url':'/ev/id/04'},{'type':'VIP签字','url':'/ev/sign/04'}]),
            check_out_evidence=json.dumps([{'type':'公司转账单','url':'/ev/trans/04'},{'type':'发票','url':'/ev/inv/04'}]),
            abnormal_reason=None, overdue_days=0,
            created_by=registrar1.display_name,
            created_at=now-timedelta(days=8), updated_at=now-timedelta(days=3,hours=15)
        )
        db.session.add(o4); db.session.flush()
        add_audit(o4, registrar1, '创建订单', None, '待确认', '前厅接待发起住客订单')
        add_audit(o4, registrar1, '预订确认', None, None, '【登记员待办】VIP预订确认')
        add_audit(o4, registrar1, '入住登记', None, None, '【登记员待办】VIP入住登记完成')
        add_audit(o4, registrar1, '退房结算', '待确认', '待确认', '【登记员待办→主管待办】退房结算完成，提交主管办理')

        # ============== o5：复核待办-主管办理完成待复核 ==============
        # version: 创建1+预订2+入住3+退房4+办理5 = 5
        o5 = GuestOrder(
            order_no='HO20260618100005QRST',
            guest_name='陈静', id_card='320102199111222233', phone='13500135005',
            room_no='1105', room_type='豪华大床房',
            planned_check_in=now-timedelta(days=4,hours=14), planned_check_out=now-timedelta(days=1,hours=12),
            check_in_date=now-timedelta(days=4,hours=14,minutes=10), check_out_date=now-timedelta(days=1,hours=11,minutes=40),
            total_amount=3280, paid_amount=3280,
            status='待确认', current_handler='酒店集团复核负责人', version=5,
            audit_remark='【复核待办】主管办理完成，待值班经理复核归档',
            booking_confirmed=True, check_in_registered=True, check_out_settled=True,
            booking_evidence=json.dumps([{'type':'OTA预订','url':'/ev/booking/05'}]),
            check_in_evidence=json.dumps([{'type':'身份证','url':'/ev/id/05'},{'type':'签字','url':'/ev/sign/05'}]),
            check_out_evidence=json.dumps([{'type':'微信支付','url':'/ev/wx/05'},{'type':'发票','url':'/ev/inv/05'}]),
            abnormal_reason=None, overdue_days=0,
            created_by=registrar2.display_name,
            created_at=now-timedelta(days=5), updated_at=now-timedelta(hours=20)
        )
        db.session.add(o5); db.session.flush()
        add_audit(o5, registrar2, '创建订单', None, '待确认', '前厅接待发起住客订单')
        add_audit(o5, registrar2, '预订确认', None, None, '【登记员待办】OTA预订确认')
        add_audit(o5, registrar2, '入住登记', None, None, '【登记员待办】入住登记完成')
        add_audit(o5, registrar2, '退房结算', '待确认', '待确认', '【登记员待办→主管待办】退房结算完成，提交主管办理')
        add_audit(o5, auditor2, '审核办理', '待确认', '待确认', '【主管待办→复核待办】客房主管确认办理通过，提交值班经理复核')

        # ============== o6：主管待办-异常+申诉已受理 ==============
        # version: 创建1+预订2+入住3+退房4+办理5+标记异常6 = 6
        # 申诉提交和受理不改变 version
        o6 = GuestOrder(
            order_no='HO20260619100006UVWX',
            guest_name='赵磊', id_card='610103198706061122', phone='13400134006',
            room_no='0918', room_type='标准大床房',
            planned_check_in=now-timedelta(days=3,hours=14), planned_check_out=now-timedelta(days=1,hours=12),
            check_in_date=now-timedelta(days=3,hours=14,minutes=45), check_out_date=now-timedelta(days=1,hours=13,minutes=20),
            total_amount=980, paid_amount=980,
            status='异常', current_handler='住客审核主管', version=6,
            audit_remark='【主管待办】复核标记异常：现金收据无财务章、证件模糊；主管已提交申诉并获受理',
            booking_confirmed=True, check_in_registered=True, check_out_settled=True,
            booking_evidence=json.dumps([{'type':'散客预订','url':'/ev/booking/06'}]),
            check_in_evidence=json.dumps([{'type':'证件','url':'/ev/id/06'}]),
            check_out_evidence=json.dumps([{'type':'现金收据','url':'/ev/cash/06'}]),
            abnormal_reason='复核发现异常：现金收据无财务章；身份证照片模糊',
            overdue_days=0,
            created_by=registrar2.display_name,
            created_at=now-timedelta(days=4), updated_at=now-timedelta(hours=2)
        )
        db.session.add(o6); db.session.flush()
        add_audit(o6, registrar2, '创建订单', None, '待确认', '前厅接待发起住客订单')
        add_audit(o6, registrar2, '预订确认', None, None, '【登记员待办】散客预订确认')
        add_audit(o6, registrar2, '入住登记', None, None, '【登记员待办】入住登记完成')
        add_audit(o6, registrar2, '退房结算', '待确认', '待确认', '【登记员待办→主管待办】退房结算完成，提交主管办理')
        add_audit(o6, auditor1, '审核办理', '待确认', '待确认', '【主管待办→复核待办】主管办理通过，提交复核')
        add_audit(o6, reviewer2, '标记异常', '待确认', '异常', '【复核待办→主管待办】值班经理发现现金收据无章、证件模糊，标记异常退回主管')
        add_audit(o6, auditor1, '提交申诉', '异常', '异常', '申诉编号AP202606211002BBB：现金收据已补盖财务专用章，身份证照片已联系客人重新提供清晰版本')
        add_audit(o6, reviewer1, '受理申诉', '异常', '异常', '受理申诉AP202606211002BBB')

        # ============== o7：登记员待办-客人在店待退房 ==============
        # version: 创建1+预订2+入住3 = 3
        o7 = GuestOrder(
            order_no='HO20260620100007YZAB',
            guest_name='孙敏', id_card='330106199303287788', phone='13300133007',
            room_no='1802', room_type='家庭套房',
            planned_check_in=now-timedelta(days=2,hours=14), planned_check_out=now+timedelta(days=1,hours=12),
            check_in_date=now-timedelta(days=2,hours=15,minutes=5),
            total_amount=4580, paid_amount=1500,
            status='待确认', current_handler='住客登记员', version=3,
            audit_remark='【登记员待办】客人在店，已入住，待退房结算',
            booking_confirmed=True, check_in_registered=True, check_out_settled=False,
            booking_evidence=json.dumps([{'type':'家庭套餐预订','url':'/ev/booking/07','note':'含双早'}]),
            check_in_evidence=json.dumps([{'type':'身份证','url':'/ev/id/07-1'},{'type':'配偶身份证','url':'/ev/id/07-2'},{'type':'入住签字','url':'/ev/sign/07'}]),
            check_out_evidence=None,
            abnormal_reason=None, overdue_days=0,
            created_by=registrar1.display_name,
            created_at=now-timedelta(days=3), updated_at=now-timedelta(days=1,hours=8)
        )
        db.session.add(o7); db.session.flush()
        add_audit(o7, registrar1, '创建订单', None, '待确认', '前厅接待发起住客订单')
        add_audit(o7, registrar1, '预订确认', None, None, '【登记员待办】家庭套餐预订确认')
        add_audit(o7, registrar1, '入住登记', None, None, '【登记员待办】客人一家已入住')

        # ============== o8：登记员待办-预订确认待入住 ==============
        # version: 创建1+预订2 = 2
        o8 = GuestOrder(
            order_no='HO20260621100008CDEF',
            guest_name='周杰', id_card='420106198909094455', phone='13200132008',
            room_no='2508', room_type='行政大床房',
            planned_check_in=now-timedelta(days=1,hours=14),
            total_amount=1680, paid_amount=500,
            status='待确认', current_handler='住客登记员', version=2,
            audit_remark='【登记员待办】预订确认完成，等待客人今日入住',
            booking_confirmed=True, check_in_registered=False, check_out_settled=False,
            booking_evidence=json.dumps([{'type':'协议预订','url':'/ev/booking/08','note':'XYZ科技公司预订'}]),
            check_in_evidence=None, check_out_evidence=None,
            abnormal_reason=None, overdue_days=0,
            created_by=registrar2.display_name,
            created_at=now-timedelta(days=2), updated_at=now-timedelta(days=1,hours=10)
        )
        db.session.add(o8); db.session.flush()
        add_audit(o8, registrar2, '创建订单', None, '待确认', '前厅接待发起住客订单')
        add_audit(o8, registrar2, '预订确认', None, None, '【登记员待办】协议公司预订确认')

        # ============== o9：登记员待办-新创建待确认预订 ==============
        # version: 创建1 = 1
        o9 = GuestOrder(
            order_no='HO20260622100009GHIJ',
            guest_name='吴倩', id_card='370102199404143366', phone='13100131009',
            room_type='豪华双床房',
            planned_check_in=now+timedelta(days=2,hours=14), planned_check_out=now+timedelta(days=4,hours=12),
            total_amount=2880, paid_amount=0,
            status='待确认', current_handler='住客登记员', version=1,
            audit_remark='【登记员待办】订单新创建，待确认预订信息',
            booking_confirmed=False, check_in_registered=False, check_out_settled=False,
            created_by=registrar1.display_name,
            created_at=now-timedelta(hours=2), updated_at=now-timedelta(hours=2)
        )
        db.session.add(o9); db.session.flush()
        add_audit(o9, registrar1, '创建订单', None, '待确认', '【登记员待办】前厅接待发起住客订单，待确认预订')

        # ============== o10：主管待办-申诉通过后恢复待确认 ==============
        # version: 创建1+预订2+入住3+退房(异常)4+退回补正5+申诉通过6 = 6
        # 申诉提交、驳回、再提交、受理都不改变 order version
        o10 = GuestOrder(
            order_no='HO20260612100010KLMN',
            guest_name='郑凯', id_card='210102199001015566', phone='13000130010',
            room_no='1610', room_type='豪华套房',
            planned_check_in=now-timedelta(days=10,hours=14), planned_check_out=now-timedelta(days=7,hours=12),
            check_in_date=now-timedelta(days=10,hours=14,minutes=15), check_out_date=now-timedelta(days=4,hours=14,minutes=30),
            total_amount=7200, paid_amount=7200,
            status='待确认', current_handler='住客审核主管', version=6,
            audit_remark='【主管待办】申诉通过后已恢复待确认，待主管办理确认',
            booking_confirmed=True, check_in_registered=True, check_out_settled=True,
            booking_evidence=json.dumps([{'type':'VIP预订','url':'/ev/booking/10'}]),
            check_in_evidence=json.dumps([{'type':'身份证','url':'/ev/id/10'}]),
            check_out_evidence=json.dumps([{'type':'转账凭证','url':'/ev/trans/10','note':'公司转账后补'}]),
            abnormal_reason=None,
            overdue_days=0,
            created_by=registrar1.display_name,
            created_at=now-timedelta(days=11), updated_at=now-timedelta(hours=8)
        )
        db.session.add(o10); db.session.flush()
        add_audit(o10, registrar1, '创建订单', None, '待确认', '前厅接待发起住客订单')
        add_audit(o10, registrar1, '预订确认', None, None, '【登记员待办】VIP预订确认')
        add_audit(o10, registrar1, '入住登记', None, None, '【登记员待办】VIP入住登记')
        add_audit(o10, registrar1, '退房结算', '待确认', '异常', '【登记员待办】退房凭证后补导致逾期4天，标记异常')
        add_audit(o10, auditor2, '退回补正', '异常', '异常', '【主管待办→登记员待办】退回补正逾期材料')
        add_audit(o10, reviewer2, '申诉通过', '异常', '待确认', '申诉AP202606181003CCC审批通过，恢复待确认')
        # 中间的申诉提交、驳回、再提交、受理作为审计轨迹补充（不改变version）
        add_audit(o10, registrar1, '提交申诉', '异常', '异常', '申诉编号AP202606181003CCC：客人为长住VIP，退房后公司内部流程审批导致转账延迟')
        add_audit(o10, reviewer2, '驳回申诉', '异常', '异常', '申诉第1次被驳回：需补充VIP协议和到账流水')
        add_audit(o10, registrar1, '再次提交申诉', '异常', '异常', '申诉AP202606181003CCC第2次提交：已补充VIP情况说明和转账回单')
        add_audit(o10, reviewer2, '受理申诉', '异常', '异常', '受理申诉AP202606181003CCC')

        db.session.flush()

        # ============== 申诉记录 ==============
        ap1 = AbnormalAppeal(
            order_id=o3.id, appeal_no='AP202606201001AAA',
            submitter=registrar1.display_name, submitter_role='住客登记员',
            appeal_reason='客人退房时使用公司转账，凭证到账延迟3天，今日已收到银行回单待上传',
            appeal_status='待受理',
            evidence=json.dumps([{'type':'银行到账通知','url':'/ev/appeal/01','note':'转账日期比退房晚3天'}]),
            created_at=now-timedelta(hours=6), updated_at=now-timedelta(hours=6)
        )
        ap2 = AbnormalAppeal(
            order_id=o6.id, appeal_no='AP202606211002BBB',
            submitter=auditor1.display_name, submitter_role='住客审核主管',
            appeal_reason='现金收据已补盖财务专用章，身份证照片已联系客人重新提供清晰版本',
            appeal_status='已受理', acceptor=reviewer1.display_name,
            evidence=json.dumps([{'type':'补盖财务章收据','url':'/ev/appeal/02-1'},{'type':'清晰身份证','url':'/ev/appeal/02-2'}]),
            created_at=now-timedelta(hours=30), updated_at=now-timedelta(hours=4)
        )
        ap3 = AbnormalAppeal(
            order_id=o10.id, appeal_no='AP202606181003CCC',
            submitter=registrar1.display_name, submitter_role='住客登记员',
            appeal_reason='客人为长住VIP，退房后公司内部流程审批导致转账延迟，实际已到账',
            appeal_status='申诉通过', acceptor=reviewer2.display_name,
            resubmit_count=1, reject_reason='需补充VIP协议和到账流水',
            evidence=json.dumps([{'type':'VIP情况说明','url':'/ev/appeal/03-1'},{'type':'转账回单','url':'/ev/appeal/03-2'}]),
            created_at=now-timedelta(days=2,hours=5), updated_at=now-timedelta(hours=9)
        )
        ap4 = AbnormalAppeal(
            order_id=o2.id, appeal_no='AP202606221004DDD',
            submitter=registrar2.display_name, submitter_role='住客登记员',
            appeal_reason='客人为协议公司高管，入住时走绿色通道，凭证由行政部统一提供',
            appeal_status='驳回补正', acceptor=reviewer2.display_name,
            reject_reason='行政部统一提供不是理由，请在24小时内补充客人签字的入住登记单和结算确认书',
            evidence=json.dumps([{'type':'协议复印件','url':'/ev/appeal/04','note':'仅公司协议，无个人凭证'}]),
            created_at=now-timedelta(hours=12), updated_at=now-timedelta(hours=1)
        )
        db.session.add_all([ap1, ap2, ap3, ap4])

        # ============== 批量结果 ==============
        br1 = BatchResult(
            batch_no='BATCH20260615153001',
            operator=auditor1.display_name, operator_role='住客审核主管',
            action='approve', total_count=5, success_count=3, fail_count=2,
            details=json.dumps({
                'success_ids': [10001, 10002, 10003],
                'success_by_handler': {'住客审核主管': 3},
                'fails': [
                    {'id': 10004, 'reason': '状态异常或处理人住客登记员不支持批量办理'},
                    {'id': 10005, 'reason': '状态已复查或处理人无不支持批量办理'}
                ],
                'fail_by_reason': {
                    '状态异常或处理人住客登记员不支持批量办理': 1,
                    '状态已复查或处理人无不支持批量办理': 1
                }
            }, ensure_ascii=False),
            created_at=now-timedelta(days=6,hours=15,minutes=30)
        )
        br2 = BatchResult(
            batch_no='BATCH20260620101502',
            operator=reviewer1.display_name, operator_role='酒店集团复核负责人',
            action='archive', total_count=8, success_count=5, fail_count=3,
            details=json.dumps({
                'success_ids': [20001, 20002, 20003, 20004, 20005],
                'success_by_handler': {'酒店集团复核负责人': 5},
                'fails': [
                    {'id': 20006, 'reason': '状态异常或处理人住客审核主管不支持批量归档'},
                    {'id': 20007, 'reason': '状态待确认或处理人住客登记员不支持批量归档'},
                    {'id': 20008, 'reason': '订单不存在'}
                ],
                'fail_by_reason': {
                    '状态异常或处理人住客审核主管不支持批量归档': 1,
                    '状态待确认或处理人住客登记员不支持批量归档': 1,
                    '订单不存在': 1
                }
            }, ensure_ascii=False),
            created_at=now-timedelta(days=1,hours=10,minutes=15)
        )
        db.session.add_all([br1, br2])

        db.session.commit()
        print('Seed data inserted successfully!')
        print(f'  Users: {User.query.count()}')
        print(f'  GuestOrders: {GuestOrder.query.count()}')
        print(f'  AuditTrails: {AuditTrail.query.count()}')
        print(f'  AbnormalAppeals: {AbnormalAppeal.query.count()}')
        print(f'  BatchResults: {BatchResult.query.count()}')
        print()
        print('Order summary:')
        for o in GuestOrder.query.order_by(GuestOrder.id).all():
            todo = '已归档' if o.status == '已复查' else (
                '登记员待办' if o.current_handler == '住客登记员' else
                '主管待办' if o.current_handler == '住客审核主管' else
                '复核待办' if o.current_handler == '酒店集团复核负责人' else '未知'
            )
            print(f'  o{o.id}: {o.order_no} | {o.status} | {todo} | v{o.version} | {o.guest_name}')
        print()
        print('Demo accounts:')
        print('  前厅接待/住客登记员: qiantai01 / 123456 (李晓燕)')
        print('  前厅接待/住客登记员: qiantai02 / 123456 (王建国)')
        print('  客房主管/住客审核主管: kefang01 / 123456 (张丽华)')
        print('  客房主管/住客审核主管: kefang02 / 123456 (陈志强)')
        print('  值班经理/复核负责人: zhuban01 / 123456 (刘明辉)')
        print('  值班经理/复核负责人: zhuban02 / 123456 (赵冬梅)')

if __name__ == '__main__':
    seed()
