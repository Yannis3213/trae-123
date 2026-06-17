import os
from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from django.db import transaction
from datetime import date, timedelta, datetime

from settlement.models import (
    UserProfile, SettlementApplication, OperationLog,
    SupplierSettlement, InvoiceVerification, PaymentRequest,
    Attachment, BatchImport, BatchImportDetail,
)


class Command(BaseCommand):
    help = '初始化演示数据'

    def handle(self, *args, **options):
        self.stdout.write('开始初始化演示数据...')

        with transaction.atomic():
            self._create_users()
            self._create_applications()
            self._create_batch_import()

        self.stdout.write(self.style.SUCCESS('演示数据初始化完成！'))

    def _create_users(self):
        self.stdout.write('创建演示账号...')

        users_data = [
            {'username': 'jizhuan', 'password': '123456', 'role': 'operation_specialist', 'name': '计调专员-李娜'},
            {'username': 'daoyou', 'password': '123456', 'role': 'guide_supervisor', 'name': '导游主管-王强'},
            {'username': 'yunying', 'password': '123456', 'role': 'operation_head', 'name': '运营负责人-张明'},
            {'username': 'gongyingshang', 'password': '123456', 'role': 'supplier_settlement', 'name': '供应商结算-赵芳'},
            {'username': 'fapiao', 'password': '123456', 'role': 'invoice_verification', 'name': '发票核对-陈静'},
            {'username': 'fukuan', 'password': '123456', 'role': 'payment_application', 'name': '付款申请-刘伟'},
        ]

        for data in users_data:
            user, created = User.objects.get_or_create(
                username=data['username'],
                defaults={'is_active': True}
            )
            if created:
                user.set_password(data['password'])
                user.save()
                UserProfile.objects.create(
                    user=user,
                    role=data['role'],
                    department='运营部',
                    phone='13800000000',
                )
                self.stdout.write(f'  创建用户: {data["username"]} / {data["password"]} ({data["name"]})')
            else:
                self.stdout.write(f'  用户已存在: {data["username"]}')

    def _create_applications(self):
        self.stdout.write('创建结算申请单演示数据...')

        jizhuan = User.objects.get(username='jizhuan')
        daoyou = User.objects.get(username='daoyou')
        yunying = User.objects.get(username='yunying')

        today = date.today()

        demo_data = [
            {
                'no': 'JS202406001',
                'supplier': '北京山水国际旅行社',
                'group': 'BJSH20240601-A',
                'amount': 25800.00,
                'type': '地接费',
                'status': 'pending',
                'created_by': jizhuan,
                'due_date': today + timedelta(days=7),
                'remark': '北京5日游地接服务费用',
            },
            {
                'no': 'JS202406002',
                'supplier': '上海风华酒店管理有限公司',
                'group': 'SHFH20240602-B',
                'amount': 46500.50,
                'type': '住宿费',
                'status': 'pending',
                'created_by': jizhuan,
                'due_date': today + timedelta(days=5),
                'remark': '上海3晚四星酒店住宿',
            },
            {
                'no': 'JS202406003',
                'supplier': '广州美食餐饮管理有限公司',
                'group': 'GZMS20240603-C',
                'amount': 12800.00,
                'type': '餐饮费',
                'status': 'accepted',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today + timedelta(days=3),
                'remark': '广州特色餐饮套餐',
            },
            {
                'no': 'JS202406004',
                'supplier': '深圳交通运输集团',
                'group': 'SZJT20240604-D',
                'amount': 8500.00,
                'type': '交通费',
                'status': 'accepted',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today + timedelta(days=10),
                'remark': '深圳旅游巴士租赁',
            },
            {
                'no': 'JS202406005',
                'supplier': '杭州西湖景区管理处',
                'group': 'HZWH20240605-E',
                'amount': 6200.00,
                'type': '门票费',
                'status': 'material_missing',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today + timedelta(days=2),
                'remark': '西湖景区团体门票',
                'missing': True,
            },
            {
                'no': 'JS202406006',
                'supplier': '南京导游服务中心',
                'group': 'NJDY20240606-F',
                'amount': 3500.00,
                'type': '导游服务费',
                'status': 'material_missing',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today - timedelta(days=1),
                'remark': '南京三日游专业导游服务',
                'missing': True,
                'overdue': True,
            },
            {
                'no': 'JS202406007',
                'supplier': '成都熊猫基地旅游有限公司',
                'group': 'CDXM20240607-G',
                'amount': 18900.00,
                'type': '综合服务费',
                'status': 'approved',
                'created_by': jizhuan,
                'guide': daoyou,
                'head': yunying,
                'due_date': today - timedelta(days=5),
                'remark': '成都熊猫基地一日游综合服务',
            },
            {
                'no': 'JS202406008',
                'supplier': '重庆三峡游船公司',
                'group': 'CQSX20240608-H',
                'amount': 52000.00,
                'type': '综合服务费',
                'status': 'returned',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today + timedelta(days=15),
                'remark': '长江三峡豪华游轮五日游',
                'returned': True,
            },
            {
                'no': 'JS202406009',
                'supplier': '西安兵马俑旅行社',
                'group': 'XABM20240609-I',
                'amount': 9600.00,
                'type': '地接费',
                'status': 'pending',
                'created_by': jizhuan,
                'due_date': today - timedelta(days=3),
                'remark': '西安三日游地接服务',
                'overdue': True,
            },
            {
                'no': 'JS202406010',
                'supplier': '厦门海滨度假村',
                'group': 'XMHB20240610-J',
                'amount': 34500.00,
                'type': '住宿费',
                'status': 'accepted',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today - timedelta(days=2),
                'remark': '厦门海滨度假村四晚住宿',
                'overdue': True,
                'concurrency': True,
            },
        ]

        for data in demo_data:
            app, created = SettlementApplication.objects.get_or_create(
                application_no=data['no'],
                defaults={
                    'supplier_name': data['supplier'],
                    'travel_group_no': data['group'],
                    'total_amount': data['amount'],
                    'settlement_type': data['type'],
                    'status': data['status'],
                    'remark': data['remark'],
                    'created_by': data['created_by'],
                    'guide_supervisor': data.get('guide'),
                    'operation_head': data.get('head'),
                    'due_date': data['due_date'],
                    'is_overdue': data.get('overdue', False),
                    'has_concurrency_conflict': data.get('concurrency', False),
                }
            )

            if created:
                ss, _ = SupplierSettlement.objects.get_or_create(
                    application=app,
                    defaults={
                        'supplier_contact': '张经理',
                        'supplier_phone': '13900001234',
                        'bank_name': '工商银行北京分行',
                        'bank_account': '6222 0200 1234 5678 901',
                        'contract_no': f'HT-{data["no"]}',
                        'settlement_items': f'1. {data["type"]} x 1\n2. 税费 x 1',
                    }
                )

                iv, _ = InvoiceVerification.objects.get_or_create(
                    application=app,
                    defaults={
                        'invoice_no': f'FP-{data["no"]}',
                        'invoice_amount': data['amount'],
                        'invoice_date': today - timedelta(days=1),
                        'invoice_type': '增值税专用发票',
                        'verified': data['status'] == 'approved',
                        'mismatch_reason': '发票金额与结算金额一致' if data['status'] == 'approved' else '',
                    }
                )

                pr, _ = PaymentRequest.objects.get_or_create(
                    application=app,
                    defaults={
                        'request_no': f'FK-{data["no"]}',
                        'payee_name': data['supplier'],
                        'payment_amount': data['amount'],
                        'payment_method': '银行转账',
                        'payment_date': data['due_date'],
                        'status': 'completed' if data['status'] == 'approved' else 'pending',
                        'evidence_complete': data['status'] == 'approved',
                    }
                )

                OperationLog.objects.create(
                    application=app,
                    action='create',
                    operator=data['created_by'],
                    operator_role='operation_specialist',
                    remark='创建结算申请单',
                    old_status='',
                    new_status='pending',
                )

                if data['status'] == 'accepted':
                    OperationLog.objects.create(
                        application=app,
                        action='accept',
                        operator=data.get('guide', daoyou),
                        operator_role='guide_supervisor',
                        remark='导游主管接单处理',
                        old_status='pending',
                        new_status='accepted',
                    )
                    OperationLog.objects.create(
                        application=app,
                        action='process',
                        operator=data.get('guide', daoyou),
                        operator_role='guide_supervisor',
                        remark='办理中，审核结算材料',
                        old_status='accepted',
                        new_status='accepted',
                    )

                if data.get('missing'):
                    OperationLog.objects.create(
                        application=app,
                        action='accept',
                        operator=data.get('guide', daoyou),
                        operator_role='guide_supervisor',
                        remark='导游主管接单',
                        old_status='pending',
                        new_status='accepted',
                    )
                    OperationLog.objects.create(
                        application=app,
                        action='material_missing',
                        operator=data.get('guide', daoyou),
                        operator_role='guide_supervisor',
                        remark='缺少合同附件和发票原件，请补正材料',
                        old_status='accepted',
                        new_status='material_missing',
                    )

                if data['status'] == 'approved':
                    OperationLog.objects.create(
                        application=app,
                        action='accept',
                        operator=data.get('guide', daoyou),
                        operator_role='guide_supervisor',
                        remark='导游主管接单并办理完成',
                        old_status='pending',
                        new_status='accepted',
                    )
                    OperationLog.objects.create(
                        application=app,
                        action='review',
                        operator=data.get('head', yunying),
                        operator_role='operation_head',
                        remark='运营负责人复核通过',
                        old_status='accepted',
                        new_status='approved',
                    )
                    OperationLog.objects.create(
                        application=app,
                        action='approve',
                        operator=data.get('head', yunying),
                        operator_role='operation_head',
                        remark='验收通过，结算完成',
                        old_status='accepted',
                        new_status='approved',
                    )

                if data.get('returned'):
                    OperationLog.objects.create(
                        application=app,
                        action='accept',
                        operator=data.get('guide', daoyou),
                        operator_role='guide_supervisor',
                        remark='导游主管接单',
                        old_status='pending',
                        new_status='accepted',
                    )
                    OperationLog.objects.create(
                        application=app,
                        action='return',
                        operator=data.get('guide', daoyou),
                        operator_role='guide_supervisor',
                        remark='结算金额与合同不符，退回重填',
                        old_status='accepted',
                        new_status='returned',
                    )

                if data.get('overdue'):
                    OperationLog.objects.create(
                        application=app,
                        action='overdue',
                        operator=None,
                        operator_role='',
                        remark='系统检测到已超过截止日期',
                        old_status=data['status'],
                        new_status=data['status'],
                    )

                if data.get('concurrency'):
                    app.has_concurrency_conflict = True
                    app.save()
                    OperationLog.objects.create(
                        application=app,
                        action='concurrency_conflict',
                        operator=None,
                        operator_role='',
                        remark='检测到并发修改冲突，请刷新后重试',
                        old_status=data['status'],
                        new_status=data['status'],
                    )

                self.stdout.write(f'  创建申请单: {data["no"]} - {data["status"]}')

    def _create_batch_import(self):
        self.stdout.write('创建批量导入演示数据...')

        jizhuan = User.objects.get(username='jizhuan')
        today = date.today()

        batch = BatchImport.objects.create(
            import_no='IMP20240601001',
            file_name='settlement_batch_demo.csv',
            total_count=5,
            success_count=3,
            fail_count=2,
            status='completed',
            imported_by=jizhuan,
            completed_at=datetime.now(),
            remark='演示批量导入数据，3条成功，2条失败',
        )

        success_apps = SettlementApplication.objects.filter(
            application_no__in=['JS202406001', 'JS202406002', 'JS202406003']
        )
        for i, app in enumerate(success_apps):
            BatchImportDetail.objects.create(
                batch=batch,
                row_number=i + 1,
                application_no=app.application_no,
                success=True,
                application=app,
                raw_data=f'{app.application_no},{app.supplier_name},{app.total_amount}',
            )

        fail_data = [
            {'row': 4, 'no': 'JS202406X01', 'reason': '申请单号格式不正确'},
            {'row': 5, 'no': '', 'reason': '缺少申请单号和供应商名称'},
        ]
        for d in fail_data:
            BatchImportDetail.objects.create(
                batch=batch,
                row_number=d['row'],
                application_no=d['no'],
                success=False,
                fail_reason=d['reason'],
                raw_data=f'{d["no"]},示例供应商,1000.00',
            )

        self.stdout.write(f'  创建批量导入批次: {batch.import_no}')
