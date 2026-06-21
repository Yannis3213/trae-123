import os
import sys
import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from flask import Flask
from models import db, User, DemandTicket, TicketTimeline


def create_app():
    app = Flask(__name__)
    db_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'demand_tracking.db')
    app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{db_path}'
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    app.config['SECRET_KEY'] = 'init-db-secret-key'
    db.init_app(app)
    return app


def add_timeline(ticket_id, action, operator, status_before, status_after,
                 remark=None, evidence=None, anomaly_reason=None, created_at=None):
    timeline = TicketTimeline(
        ticket_id=ticket_id,
        action=action,
        operator_id=operator.id if operator else None,
        operator_name=operator.name if operator else None,
        operator_role=operator.role if operator else None,
        status_before=status_before,
        status_after=status_after,
        remark=remark,
        anomaly_reason=anomaly_reason
    )
    if evidence:
        timeline.set_evidence_list(evidence)
    if created_at:
        timeline.created_at = created_at
    db.session.add(timeline)


def init_database():
    app = create_app()

    with app.app_context():
        db_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'demand_tracking.db')
        if os.path.exists(db_path):
            os.remove(db_path)
            print(f"已删除旧数据库文件: {db_path}")

        db.create_all()
        print("数据库表创建成功！")

        csm = User(
            username='csm01',
            role='CSM客户成功经理',
            name='张三'
        )
        csm.set_password('123456')

        delivery = User(
            username='delivery01',
            role='DELIVERY交付顾问',
            name='李四'
        )
        delivery.set_password('123456')

        leader = User(
            username='leader01',
            role='LEADER客户成功负责人',
            name='王五'
        )
        leader.set_password('123456')

        csm2 = User(
            username='csm02',
            role='CSM客户成功经理',
            name='赵六'
        )
        csm2.set_password('123456')

        delivery2 = User(
            username='delivery02',
            role='DELIVERY交付顾问',
            name='孙七'
        )
        delivery2.set_password('123456')

        db.session.add_all([csm, delivery, leader, csm2, delivery2])
        db.session.flush()
        print("演示用户创建成功！")

        now = datetime.datetime.utcnow()

        ticket1 = DemandTicket(
            ticket_no='D202606001',
            title='客户A系统性能优化需求',
            customer_name='阿里巴巴集团',
            customer_contact='',
            demand_desc='客户反映系统在高峰期响应缓慢，需要进行性能优化。但客户尚未提供详细的性能报告和联系人信息。',
            priority='高',
            due_date=None,
            status='待补正',
            csm_id=csm.id,
            delivery_id=None,
            leader_id=None,
            anomaly_reason='复核驳回：缺少客户联系人信息和性能测试报告，无法继续办理',
            current_handler_role='CSM客户成功经理'
        )
        ticket1.set_evidence_urls([])

        ticket2 = DemandTicket(
            ticket_no='D202606002',
            title='客户B数据迁移服务需求',
            customer_name='腾讯科技',
            customer_contact='',
            demand_desc='客户需要将原有系统的10TB数据迁移到新平台，目前缺少具体的迁移时间窗口要求。',
            priority='中',
            due_date=None,
            status='待补正',
            csm_id=csm2.id,
            delivery_id=None,
            leader_id=None,
            anomaly_reason='复核驳回：缺少迁移时间窗口和客户技术联系人，需补充后再提交',
            current_handler_role='CSM客户成功经理'
        )
        ticket2.set_evidence_urls([])

        ticket3 = DemandTicket(
            ticket_no='D202606003',
            title='客户C新增报表模块需求',
            customer_name='字节跳动',
            customer_contact='周经理 13800138003',
            demand_desc='需要在现有系统中新增5个自定义报表模块，支持数据导出和邮件推送功能。',
            priority='高',
            due_date=(now + datetime.timedelta(days=5)).date(),
            status='复核中',
            csm_id=csm.id,
            delivery_id=delivery.id,
            leader_id=leader.id,
            current_handler_role='LEADER客户成功负责人'
        )
        ticket3.set_evidence_urls([
            'https://example.com/evidence/report-spec-v1.pdf',
            'https://example.com/evidence/delivery-screenshot-01.png',
            'https://example.com/evidence/test-report-01.pdf'
        ])

        ticket4 = DemandTicket(
            ticket_no='D202606004',
            title='客户D接口对接开发需求',
            customer_name='京东集团',
            customer_contact='吴工 13900139004',
            demand_desc='需要与客户内部ERP系统进行接口对接，涉及15个业务接口的开发和联调。',
            priority='中',
            due_date=(now + datetime.timedelta(days=2)).date(),
            status='复核中',
            csm_id=csm2.id,
            delivery_id=delivery2.id,
            leader_id=leader.id,
            current_handler_role='LEADER客户成功负责人'
        )
        ticket4.set_evidence_urls([
            'https://example.com/evidence/api-doc-v2.pdf',
            'https://example.com/evidence/interface-test-report.pdf'
        ])

        ticket5 = DemandTicket(
            ticket_no='D202606005',
            title='客户E系统安全加固项目',
            customer_name='美团点评',
            customer_contact='郑总 13700137005',
            demand_desc='按照等保三级要求对系统进行全面安全加固，包括渗透测试、漏洞修复和安全审计。',
            priority='高',
            due_date=(now - datetime.timedelta(days=3)).date(),
            status='已办结',
            csm_id=csm.id,
            delivery_id=delivery.id,
            leader_id=leader.id,
            current_handler_role=None
        )
        ticket5.set_evidence_urls([
            'https://example.com/evidence/penetration-test-report.pdf',
            'https://example.com/evidence/vulnerability-fix-log.xlsx',
            'https://example.com/evidence/security-audit-report.pdf',
            'https://example.com/evidence/customer-confirmation.pdf'
        ])

        ticket6 = DemandTicket(
            ticket_no='D202606006',
            title='客户F移动端APP定制开发',
            customer_name='网易公司',
            customer_contact='钱经理 13600136006',
            demand_desc='为客户定制开发移动端APP，包括iOS和Android双端，共20个功能模块。',
            priority='低',
            due_date=(now - datetime.timedelta(days=10)).date(),
            status='已办结',
            csm_id=csm2.id,
            delivery_id=delivery2.id,
            leader_id=leader.id,
            current_handler_role=None
        )
        ticket6.set_evidence_urls([
            'https://example.com/evidence/app-design-spec.pdf',
            'https://example.com/evidence/ios-build-v1.0.ipa',
            'https://example.com/evidence/android-build-v1.0.apk',
            'https://example.com/evidence/user-test-report.pdf',
            'https://example.com/evidence/project-acceptance.pdf'
        ])

        db.session.add_all([ticket1, ticket2, ticket3, ticket4, ticket5, ticket6])
        db.session.flush()
        print("演示需求跟踪单创建成功！")

        t0 = now - datetime.timedelta(days=20, hours=2)
        add_timeline(
            ticket_id=ticket1.id,
            action='登记',
            operator=csm,
            status_before=None,
            status_after='待补正',
            remark='客户初步沟通后登记，后续补充详细信息',
            created_at=t0
        )

        t1 = now - datetime.timedelta(days=15, hours=3)
        add_timeline(
            ticket_id=ticket1.id,
            action='补正',
            operator=csm,
            status_before='待补正',
            status_after='待补正',
            remark='补充了需求描述细节',
            created_at=t1
        )

        t2 = now - datetime.timedelta(days=12, hours=4)
        add_timeline(
            ticket_id=ticket1.id,
            action='提交办理',
            operator=csm,
            status_before='待补正',
            status_after='办理中',
            remark='信息基本完整，提交交付',
            created_at=t2
        )

        t3 = now - datetime.timedelta(days=10, hours=5)
        add_timeline(
            ticket_id=ticket1.id,
            action='办理完成',
            operator=delivery,
            status_before='办理中',
            status_after='复核中',
            remark='完成初步性能优化方案',
            evidence=['https://example.com/evidence/plan-draft-v1.pdf'],
            created_at=t3
        )

        t4 = now - datetime.timedelta(days=8, hours=6)
        add_timeline(
            ticket_id=ticket1.id,
            action='复核驳回',
            operator=leader,
            status_before='复核中',
            status_after='待补正',
            remark='方案资料不全，需补充',
            anomaly_reason='复核驳回：缺少客户联系人信息和性能测试报告，无法继续办理',
            created_at=t4
        )

        s0 = now - datetime.timedelta(days=18, hours=2)
        add_timeline(
            ticket_id=ticket2.id,
            action='登记',
            operator=csm2,
            status_before=None,
            status_after='待补正',
            remark='客户电话咨询后登记',
            created_at=s0
        )

        s1 = now - datetime.timedelta(days=14, hours=3)
        add_timeline(
            ticket_id=ticket2.id,
            action='补正',
            operator=csm2,
            status_before='待补正',
            status_after='待补正',
            remark='补充数据量信息（10TB）',
            created_at=s1
        )

        s2 = now - datetime.timedelta(days=11, hours=4)
        add_timeline(
            ticket_id=ticket2.id,
            action='提交办理',
            operator=csm2,
            status_before='待补正',
            status_after='办理中',
            remark='提交迁移方案初稿',
            created_at=s2
        )

        s3 = now - datetime.timedelta(days=9, hours=5)
        add_timeline(
            ticket_id=ticket2.id,
            action='办理完成',
            operator=delivery2,
            status_before='办理中',
            status_after='复核中',
            remark='完成迁移方案设计',
            evidence=['https://example.com/evidence/migration-plan-v1.pdf'],
            created_at=s3
        )

        s4 = now - datetime.timedelta(days=7, hours=6)
        add_timeline(
            ticket_id=ticket2.id,
            action='复核驳回',
            operator=leader,
            status_before='复核中',
            status_after='待补正',
            remark='缺少关键信息',
            anomaly_reason='复核驳回：缺少迁移时间窗口和客户技术联系人，需补充后再提交',
            created_at=s4
        )

        u0 = now - datetime.timedelta(days=25, hours=8)
        add_timeline(
            ticket_id=ticket3.id,
            action='登记',
            operator=csm,
            status_before=None,
            status_after='办理中',
            remark='信息完整直接进入办理',
            created_at=u0
        )

        u1 = now - datetime.timedelta(days=20, hours=9)
        add_timeline(
            ticket_id=ticket3.id,
            action='提交办理',
            operator=csm,
            status_before='办理中',
            status_after='办理中',
            remark='分配给交付顾问李四',
            created_at=u1
        )

        u2 = now - datetime.timedelta(days=5, hours=10)
        add_timeline(
            ticket_id=ticket3.id,
            action='办理完成',
            operator=delivery,
            status_before='办理中',
            status_after='复核中',
            remark='报表模块开发完成，所有功能测试通过',
            evidence=[
                'https://example.com/evidence/report-spec-v1.pdf',
                'https://example.com/evidence/delivery-screenshot-01.png',
                'https://example.com/evidence/test-report-01.pdf'
            ],
            created_at=u2
        )

        v0 = now - datetime.timedelta(days=22, hours=7)
        add_timeline(
            ticket_id=ticket4.id,
            action='登记',
            operator=csm2,
            status_before=None,
            status_after='办理中',
            remark='合同签订后正式立项',
            created_at=v0
        )

        v1 = now - datetime.timedelta(days=18, hours=8)
        add_timeline(
            ticket_id=ticket4.id,
            action='提交办理',
            operator=csm2,
            status_before='办理中',
            status_after='办理中',
            remark='分配给交付顾问孙七',
            created_at=v1
        )

        v2 = now - datetime.timedelta(days=3, hours=4)
        add_timeline(
            ticket_id=ticket4.id,
            action='办理完成',
            operator=delivery2,
            status_before='办理中',
            status_after='复核中',
            remark='15个接口全部开发完成并通过联调测试',
            evidence=[
                'https://example.com/evidence/api-doc-v2.pdf',
                'https://example.com/evidence/interface-test-report.pdf'
            ],
            created_at=v2
        )

        w0 = now - datetime.timedelta(days=60, hours=9)
        add_timeline(
            ticket_id=ticket5.id,
            action='登记',
            operator=csm,
            status_before=None,
            status_after='办理中',
            remark='安全项目紧急启动',
            created_at=w0
        )

        w1 = now - datetime.timedelta(days=55, hours=10)
        add_timeline(
            ticket_id=ticket5.id,
            action='提交办理',
            operator=csm,
            status_before='办理中',
            status_after='办理中',
            remark='交付顾问李四负责',
            created_at=w1
        )

        w2 = now - datetime.timedelta(days=15, hours=6)
        add_timeline(
            ticket_id=ticket5.id,
            action='补正',
            operator=delivery,
            status_before='办理中',
            status_after='办理中',
            remark='补充渗透测试范围说明',
            created_at=w2
        )

        w3 = now - datetime.timedelta(days=7, hours=8)
        add_timeline(
            ticket_id=ticket5.id,
            action='办理完成',
            operator=delivery,
            status_before='办理中',
            status_after='复核中',
            remark='安全加固全部完成，漏洞修复率100%',
            evidence=[
                'https://example.com/evidence/penetration-test-report.pdf',
                'https://example.com/evidence/vulnerability-fix-log.xlsx',
                'https://example.com/evidence/security-audit-report.pdf'
            ],
            created_at=w3
        )

        w4 = now - datetime.timedelta(days=5, hours=10)
        add_timeline(
            ticket_id=ticket5.id,
            action='复核通过',
            operator=leader,
            status_before='复核中',
            status_after='已办结',
            remark='安全加固项目验收通过，资料齐全',
            evidence=['https://example.com/evidence/customer-confirmation.pdf'],
            created_at=w4
        )

        x0 = now - datetime.timedelta(days=90, hours=5)
        add_timeline(
            ticket_id=ticket6.id,
            action='登记',
            operator=csm2,
            status_before=None,
            status_after='待补正',
            remark='初步意向登记',
            created_at=x0
        )

        x1 = now - datetime.timedelta(days=85, hours=6)
        add_timeline(
            ticket_id=ticket6.id,
            action='补正',
            operator=csm2,
            status_before='待补正',
            status_after='办理中',
            remark='补充完整需求规格，信息齐全',
            created_at=x1
        )

        x2 = now - datetime.timedelta(days=80, hours=7)
        add_timeline(
            ticket_id=ticket6.id,
            action='提交办理',
            operator=csm2,
            status_before='办理中',
            status_after='办理中',
            remark='交付顾问孙七负责APP开发',
            created_at=x2
        )

        x3 = now - datetime.timedelta(days=25, hours=8)
        add_timeline(
            ticket_id=ticket6.id,
            action='办理完成',
            operator=delivery2,
            status_before='办理中',
            status_after='复核中',
            remark='APP开发完成，双端发布，用户测试反馈良好',
            evidence=[
                'https://example.com/evidence/app-design-spec.pdf',
                'https://example.com/evidence/ios-build-v1.0.ipa',
                'https://example.com/evidence/android-build-v1.0.apk',
                'https://example.com/evidence/user-test-report.pdf'
            ],
            created_at=x3
        )

        x4 = now - datetime.timedelta(days=18, hours=9)
        add_timeline(
            ticket_id=ticket6.id,
            action='复核通过',
            operator=leader,
            status_before='复核中',
            status_after='已办结',
            remark='APP质量达标，验收通过',
            created_at=x4
        )

        x5 = now - datetime.timedelta(days=12, hours=10)
        add_timeline(
            ticket_id=ticket6.id,
            action='归档',
            operator=leader,
            status_before='已办结',
            status_after='已归档',
            remark='项目资料完整，归档保存',
            evidence=['https://example.com/evidence/project-acceptance.pdf'],
            created_at=x5
        )

        db.session.commit()
        print("审计轨迹记录创建成功！")
        print("\n========== 初始化完成 ==========")
        print(f"用户数: {User.query.count()}")
        print(f"需求跟踪单数: {DemandTicket.query.count()}")
        print(f"审计轨迹记录数: {TicketTimeline.query.count()}")
        print("\n演示账号:")
        print("  csm01 / 123456 - 客户成功经理 张三")
        print("  csm02 / 123456 - 客户成功经理 赵六")
        print("  delivery01 / 123456 - 交付顾问 李四")
        print("  delivery02 / 123456 - 交付顾问 孙七")
        print("  leader01 / 123456 - 客户成功负责人 王五")
        print("\n样例数据:")
        for t in DemandTicket.query.order_by(DemandTicket.ticket_no).all():
            print(f"  {t.ticket_no} - {t.title} [{t.status}] - {t.customer_name}")
        print("=================================")


if __name__ == '__main__':
    init_database()
