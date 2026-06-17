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

    def _log(self, app, action, operator, role, remark, old='', new=''):
        OperationLog.objects.create(
            application=app,
            action=action,
            operator=operator,
            operator_role=role,
            remark=remark,
            old_status=old,
            new_status=new,
        )

    def _create_attachment(self, app, file_name, operator, size=102400):
        from django.conf import settings
        upload_dir = os.path.join(settings.MEDIA_ROOT, 'attachments', str(app.id))
        os.makedirs(upload_dir, exist_ok=True)
        file_path = os.path.join(upload_dir, file_name)
        try:
            with open(file_path, 'w') as f:
                f.write(f'Demo attachment for {app.application_no}')
        except Exception:
            pass

        return Attachment.objects.create(
            application=app,
            file_name=file_name,
            file_path=file_path,
            file_size=size,
            file_type=file_name.split('.')[-1] if '.' in file_name else '',
            uploaded_by=operator,
        )

    def _create_applications(self):
        self.stdout.write('创建结算申请单演示数据（含附件、操作轨迹、三段动作）...')

        jizhuan = User.objects.get(username='jizhuan')
        daoyou = User.objects.get(username='daoyou')
        yunying = User.objects.get(username='yunying')
        gongyingshang = User.objects.get(username='gongyingshang')
        fapiao = User.objects.get(username='fapiao')
        fukuan = User.objects.get(username='fukuan')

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
                'scenario': 'pending_new',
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
                'scenario': 'pending_with_supplier',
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
                'scenario': 'accepted_processing',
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
                'scenario': 'accepted_with_evidence',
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
                'scenario': 'material_missing',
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
                'scenario': 'material_missing_overdue',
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
                'scenario': 'full_approved',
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
                'scenario': 'returned',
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
                'scenario': 'pending_overdue',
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
                'scenario': 'accepted_overdue_conflict',
                'overdue': True,
                'concurrency': True,
            },
            {
                'no': 'JS202406011',
                'supplier': '苏州园林旅游服务有限公司',
                'group': 'SZYL20240611-K',
                'amount': 14200.00,
                'type': '综合服务费',
                'status': 'processed',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today + timedelta(days=2),
                'remark': '苏州园林两日游综合服务，已办理完成等待复核',
                'scenario': 'processed_waiting_review',
            },
            {
                'no': 'JS202406012',
                'supplier': '无锡灵山景区管理处',
                'group': 'WXLS20240612-L',
                'amount': 22800.00,
                'type': '门票费',
                'status': 'processed',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today,
                'remark': '无锡灵山景区团体门票+讲解服务',
                'scenario': 'processed_review_blocked',
            },
            {
                'no': 'JS202406013',
                'supplier': '扬州美食餐饮连锁',
                'group': 'YZMS20240613-M',
                'amount': 7600.00,
                'type': '餐饮费',
                'status': 'accepted',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today - timedelta(days=1),
                'remark': '扬州淮扬菜特色餐',
                'scenario': 'accepted_batch_review_blocked',
                'overdue': True,
            },
            {
                'no': 'JS202406014',
                'supplier': '南京夫子庙文化旅游',
                'group': 'NJFM20240614-N',
                'amount': 11500.00,
                'type': '地接费',
                'status': 'approved',
                'created_by': jizhuan,
                'guide': daoyou,
                'head': yunying,
                'due_date': today - timedelta(days=7),
                'remark': '南京夫子庙秦淮河一日游完整流程（已完整通过办理完成→复核）',
                'scenario': 'processed_to_approved',
            },
            {
                'no': 'JS202406015',
                'supplier': '乌镇古镇旅游发展',
                'group': 'WZGZ20240615-P',
                'amount': 18600.00,
                'type': '景区门票',
                'status': 'processed',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today - timedelta(days=1),
                'remark': '乌镇东栅西栅联票+讲解，导游主管办理完成成功，audit_remark 已记录成功审计',
                'scenario': 'processed_success_audit',
            },
            {
                'no': 'JS202406016',
                'supplier': '周庄水乡游船公司',
                'group': 'ZZSX20240616-Q',
                'amount': 5400.00,
                'type': '船票',
                'status': 'pending',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today + timedelta(days=3),
                'remark': '周庄画舫游船团队票，当前状态 pending，尝试直接复核会被拦截（状态不满足复核条件）',
                'scenario': 'pending_status_review_blocked',
            },
            {
                'no': 'JS202406017',
                'supplier': '西塘古镇民宿合作社',
                'group': 'XTGZ20240617-R',
                'amount': 9200.00,
                'type': '民宿住宿费',
                'status': 'pending',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today + timedelta(days=4),
                'remark': '西塘民宿住宿，曾被批量办理完成拦截（状态非accepted），audit_remark 已记录拦截详情',
                'scenario': 'pending_batch_process_blocked',
            },
            {
                'no': 'JS202406018',
                'supplier': '千岛湖游船码头',
                'group': 'QDH20240618-S',
                'amount': 16800.00,
                'type': '游船包船费',
                'status': 'accepted',
                'created_by': jizhuan,
                'guide': daoyou,
                'due_date': today + timedelta(days=1),
                'remark': '千岛湖中心湖区包船，导游主管已接单、证据齐全，但未点击办理完成，运营尝试验收被拦截（办理记录缺失）',
                'scenario': 'accepted_process_missing_review_blocked',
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

            if not created:
                continue

            scenario = data['scenario']
            ss_verified = False
            iv_verified = False
            pr_approved = False
            pr_evidence = False

            if scenario in ('full_approved', 'processed_to_approved', 'processed_waiting_review', 'processed_success_audit',
                            'accepted_process_missing_review_blocked'):
                ss_verified = True
                iv_verified = True
                pr_approved = True
                pr_evidence = True
            elif scenario in ('accepted_with_evidence', 'pending_status_review_blocked', 'pending_batch_process_blocked'):
                ss_verified = True
                iv_verified = True
                pr_evidence = True
            elif scenario == 'processed_review_blocked':
                ss_verified = True
                iv_verified = False
                pr_evidence = True
                pr_approved = False
            elif scenario == 'accepted_batch_review_blocked':
                ss_verified = True
                iv_verified = False
                pr_evidence = False
                pr_approved = False

            ss, _ = SupplierSettlement.objects.get_or_create(
                application=app,
                defaults={
                    'supplier_contact': '张经理',
                    'supplier_phone': '13900001234',
                    'bank_name': '工商银行北京分行',
                    'bank_account': '6222 0200 1234 5678 901',
                    'contract_no': f'HT-{data["no"]}',
                    'settlement_items': f'1. {data["type"]} x 1\n2. 税费 x 1',
                    'verified': ss_verified,
                    'verified_by': gongyingshang if ss_verified else None,
                    'verified_at': datetime.now() if ss_verified else None,
                }
            )

            iv, _ = InvoiceVerification.objects.get_or_create(
                application=app,
                defaults={
                    'invoice_no': f'FP-{data["no"]}',
                    'invoice_amount': data['amount'],
                    'invoice_date': today - timedelta(days=1),
                    'invoice_type': '增值税专用发票',
                    'verified': iv_verified,
                    'verified_by': fapiao if iv_verified else None,
                    'verified_at': datetime.now() if iv_verified else None,
                    'mismatch_reason': '发票金额与结算金额一致' if iv_verified else '',
                }
            )

            pr_status = 'approved' if pr_approved else 'pending'
            pr, _ = PaymentRequest.objects.get_or_create(
                application=app,
                defaults={
                    'request_no': f'FK-{data["no"]}',
                    'payee_name': data['supplier'],
                    'payment_amount': data['amount'],
                    'payment_method': '银行转账',
                    'payment_date': data['due_date'],
                    'status': pr_status,
                    'evidence_complete': pr_evidence,
                    'approved_by': fukuan if pr_approved else None,
                    'approved_at': datetime.now() if pr_approved else None,
                }
            )

            self._log(app, 'create', data['created_by'], 'operation_specialist',
                     '创建结算申请单', '', 'pending')

            if scenario in ('pending_with_supplier', 'accepted_processing', 'accepted_with_evidence',
                             'material_missing', 'material_missing_overdue', 'full_approved',
                             'returned', 'accepted_overdue_conflict',
                             'processed_waiting_review', 'processed_review_blocked',
                             'accepted_batch_review_blocked', 'processed_to_approved',
                             'processed_success_audit', 'pending_status_review_blocked',
                             'pending_batch_process_blocked', 'accepted_process_missing_review_blocked'):
                self._log(app, 'supplier_update', gongyingshang, 'supplier_settlement',
                          f'更新供应商结算信息：联系人=张经理，合同号=HT-{data["no"]}',
                          'pending', 'pending')
                if ss_verified:
                    self._log(app, 'supplier_verify', gongyingshang, 'supplier_settlement',
                              '供应商结算信息核对通过', 'pending', 'pending')

            if scenario in ('accepted_with_evidence', 'material_missing', 'material_missing_overdue',
                             'full_approved', 'returned', 'accepted_overdue_conflict',
                             'processed_waiting_review', 'processed_review_blocked',
                             'accepted_batch_review_blocked', 'processed_to_approved',
                             'processed_success_audit', 'pending_status_review_blocked',
                             'pending_batch_process_blocked', 'accepted_process_missing_review_blocked'):
                self._log(app, 'invoice_update', fapiao, 'invoice_verification',
                          f'更新发票信息：发票号=FP-{data["no"]}，金额={data["amount"]}',
                          'pending', 'pending')
                if iv_verified:
                    self._log(app, 'invoice_verify', fapiao, 'invoice_verification',
                              f'发票核对通过，发票号=FP-{data["no"]}', 'pending', 'pending')

            if scenario in ('accepted_with_evidence', 'full_approved', 'accepted_overdue_conflict',
                             'processed_waiting_review', 'processed_review_blocked',
                             'accepted_batch_review_blocked', 'processed_to_approved',
                             'processed_success_audit', 'pending_status_review_blocked',
                             'pending_batch_process_blocked', 'accepted_process_missing_review_blocked'):
                self._log(app, 'payment_update', fukuan, 'payment_application',
                          f'更新付款申请：申请单号=FK-{data["no"]}，收款方={data["supplier"]}',
                          'pending', 'pending')
                if pr_evidence:
                    self._log(app, 'payment_update', fukuan, 'payment_application',
                              '标记付款证据齐全', 'pending', 'pending')
                if pr_approved:
                    self._log(app, 'payment_approve', fukuan, 'payment_application',
                              f'付款申请审批通过，金额={data["amount"]}', 'pending', 'pending')

            if scenario in ('accepted_processing', 'accepted_with_evidence', 'material_missing',
                            'material_missing_overdue', 'full_approved', 'returned',
                            'accepted_overdue_conflict',
                            'processed_waiting_review', 'processed_review_blocked',
                            'accepted_batch_review_blocked', 'processed_to_approved',
                            'processed_success_audit', 'accepted_process_missing_review_blocked'):
                self._log(app, 'accept', data.get('guide', daoyou), 'guide_supervisor',
                          '导游主管接单处理', 'pending', 'accepted')
                self._log(app, 'process', data.get('guide', daoyou), 'guide_supervisor',
                          '办理中，审核结算材料', 'accepted', 'accepted')

            if scenario in ('processed_waiting_review', 'processed_review_blocked', 'processed_to_approved',
                            'processed_success_audit'):
                self._log(app, 'process_complete', data.get('guide', daoyou), 'guide_supervisor',
                          '导游主管点击办理完成，材料完整，办理工作结束，提交运营复核',
                          'accepted', 'processed')

            if scenario in ('accepted_with_evidence', 'full_approved',
                             'processed_waiting_review', 'processed_review_blocked',
                             'processed_to_approved', 'processed_success_audit',
                             'pending_status_review_blocked', 'pending_batch_process_blocked',
                             'accepted_process_missing_review_blocked'):
                att1 = self._create_attachment(app, f'{data["no"]}_合同扫描件.pdf', gongyingshang, 256000)
                self._log(app, 'attachment_upload', gongyingshang, 'supplier_settlement',
                          f'上传附件：{att1.file_name}（责任人：{gongyingshang.username}）',
                          app.status, app.status)

                att2 = self._create_attachment(app, f'{data["no"]}_发票.pdf', fapiao, 128000)
                self._log(app, 'attachment_upload', fapiao, 'invoice_verification',
                          f'上传附件：{att2.file_name}（责任人：{fapiao.username}）',
                          app.status, app.status)

                att3 = self._create_attachment(app, f'{data["no"]}_结算明细.xlsx', jizhuan, 45000)
                self._log(app, 'attachment_upload', jizhuan, 'operation_specialist',
                          f'上传附件：{att3.file_name}（责任人：{jizhuan.username}）',
                          app.status, app.status)

            if scenario in ('material_missing', 'material_missing_overdue'):
                self._log(app, 'material_missing', data.get('guide', daoyou), 'guide_supervisor',
                          '缺少合同附件和发票原件，请补正材料；同时银行账户信息不完整',
                          'accepted', 'material_missing')

            if scenario == 'returned':
                self._log(app, 'return', data.get('guide', daoyou), 'guide_supervisor',
                          '结算金额与合同不符（合同金额应为48000元），退回重填',
                          'accepted', 'returned')

            if scenario == 'full_approved':
                self._log(app, 'review', yunying, 'operation_head',
                          '运营负责人复核：证据齐全，符合结算要求',
                          'accepted', 'approved')
                self._log(app, 'approve', yunying, 'operation_head',
                          '验收通过，结算完成，可进入付款流程',
                          'accepted', 'approved')
                app.audit_remark = (
                    f'验收通过：运营负责人 {yunying.username} 于 {today} 完成复核，'
                    f'办理责任人={daoyou.username}，备注：通过'
                )
                app.save()

            if scenario == 'processed_to_approved':
                self._log(app, 'review', yunying, 'operation_head',
                          f'运营负责人复核：办理完成确认（办理人={daoyou.username}），三项证据齐全，符合结算要求',
                          'processed', 'approved')
                self._log(app, 'approve', yunying, 'operation_head',
                          f'验收通过，办理人={daoyou.username}，审批人={yunying.username}，可进入付款流程',
                          'processed', 'approved')
                app.audit_remark = (
                    f'验收通过：运营负责人 {yunying.username} 于 {today} 完成复核，'
                    f'办理责任人={daoyou.username}，备注：通过（已走办理完成流程）'
                )
                app.save()

            if scenario == 'processed_waiting_review':
                app.audit_remark = (
                    f'办理完成：导游主管 {daoyou.username} 于 {today} 完成办理，'
                    f'责任人为 {daoyou.username}，备注：材料完整，办理结束，等待运营复核'
                )
                app.save()

            if scenario == 'processed_success_audit':
                app.audit_remark = (
                    f'办理完成：导游主管 {daoyou.username} 于 {today} 完成办理，'
                    f'责任人为 {daoyou.username}，备注：乌镇联票办理完成，材料完整，证据齐全，已提交复核'
                )
                app.save()

            if scenario == 'processed_review_blocked':
                audit_remark = (
                    f'复核拦截：运营负责人 {yunying.username} 于 {today} 尝试验收，'
                    f'证据不完整：发票未核对、付款申请未审批；'
                    f'办理责任人：{daoyou.username}'
                )
                app.audit_remark = audit_remark
                app.save()
                self._log(app, 'review_blocked', yunying, 'operation_head',
                          audit_remark,
                          'processed', 'processed')

            if scenario == 'accepted_batch_review_blocked':
                audit_remark = (
                    f'批量复核拦截：{data["no"]} 未走办理完成流程，'
                    f'办理责任人={daoyou.username}，批量审批人={yunying.username}，'
                    f'失败原因：导游主管尚未点击办理完成；同时发票未核对、证据不齐全、付款未审批'
                )
                app.audit_remark = audit_remark
                app.save()
                self._log(app, 'batch_review', yunying, 'operation_head',
                          f'批量复核操作：批量审批人={yunying.username}，包含本单',
                          'accepted', 'accepted')
                self._log(app, 'review_blocked', yunying, 'operation_head',
                          audit_remark,
                          'accepted', 'accepted')

            if scenario == 'pending_status_review_blocked':
                audit_remark = (
                    f'复核拦截：当前状态 pending 不满足验收条件，'
                    f'仅accepted/processed可提交复核，操作人={yunying.username}'
                )
                app.audit_remark = audit_remark
                app.save()
                self._log(app, 'batch_review', yunying, 'operation_head',
                          f'批量复核操作：批量审批人={yunying.username}，本单在批量中',
                          'pending', 'pending')
                self._log(app, 'review_blocked', yunying, 'operation_head',
                          audit_remark,
                          'pending', 'pending')

            if scenario == 'pending_batch_process_blocked':
                audit_remark = (
                    f'批量办理完成拦截：{data["no"]} 当前状态 pending，'
                    f'仅accepted可办理完成，操作人={daoyou.username}'
                )
                app.audit_remark = audit_remark
                app.save()
                self._log(app, 'batch_review', daoyou, 'guide_supervisor',
                          f'批量办理完成操作：导游主管 {daoyou.username} 尝试批量处理，本单在批量中',
                          'pending', 'pending')
                self._log(app, 'review_blocked', daoyou, 'guide_supervisor',
                          audit_remark,
                          'pending', 'pending')

            if scenario == 'accepted_process_missing_review_blocked':
                audit_remark = (
                    f'复核拦截：未走办理完成流程，由运营负责人 {yunying.username} 强制复核前被拦截，'
                    f'办理责任人={daoyou.username}，失败原因：导游主管尚未点击办理完成'
                )
                app.audit_remark = audit_remark
                app.save()
                self._log(app, 'review_blocked', yunying, 'operation_head',
                          '复核拦截：导游主管尚未点击办理完成，需先完成办理再提交复核',
                          'accepted', 'accepted')

            if scenario in ('pending_overdue', 'material_missing_overdue', 'accepted_overdue_conflict',
                             'accepted_batch_review_blocked'):
                self._log(app, 'overdue', None, '',
                          '系统检测到已超过截止日期，请尽快处理',
                          data['status'], data['status'])

            if scenario == 'accepted_overdue_conflict':
                self._log(app, 'concurrency_conflict', None, '',
                          '检测到并发修改冲突，数据可能已被修改，请刷新后重试',
                          'accepted', 'accepted')

            self.stdout.write(f'  创建申请单: {data["no"]} - {data["status"]} ({scenario})')

    def _create_batch_import(self):
        self.stdout.write('创建批量导入演示数据（含失败原因和详细明细）...')

        jizhuan = User.objects.get(username='jizhuan')
        gongyingshang = User.objects.get(username='gongyingshang')
        today = date.today()

        batch1, created1 = BatchImport.objects.get_or_create(
            import_no='IMP20240601001',
            defaults={
                'file_name': 'settlement_batch_20240601.csv',
                'total_count': 5,
                'success_count': 3,
                'fail_count': 2,
                'status': 'completed',
                'imported_by': jizhuan,
                'completed_at': datetime.now(),
                'remark': '6月1日旅行社批量导入，3条成功，2条失败',
            }
        )

        if created1:
            success_nos = ['JS202406001', 'JS202406002', 'JS202406003']
            success_apps = SettlementApplication.objects.filter(application_no__in=success_nos)
            for i, app in enumerate(success_apps):
                BatchImportDetail.objects.get_or_create(
                    batch=batch1,
                    row_number=i + 1,
                    defaults={
                        'application_no': app.application_no,
                        'success': True,
                        'application': app,
                        'raw_data': f'{app.application_no},{app.supplier_name},{app.travel_group_no},{app.total_amount},{app.settlement_type},CNY',
                    }
                )

            fail_cases = [
                {'row': 4, 'no': 'JS202406X01-BAD', 'supplier': '错误供应商',
                 'reason': '申请单号格式不正确，必须以JS开头+8位数字',
                 'raw': 'JS202406X01-BAD,错误供应商,ERR001,abc,住宿费,CNY'},
                {'row': 5, 'no': '', 'supplier': '',
                 'reason': '缺少必填字段：申请单号为空；供应商名称为空；结算金额为空',
                 'raw': ',,,'''',,'''},
            ]
            for d in fail_cases:
                BatchImportDetail.objects.get_or_create(
                    batch=batch1,
                    row_number=d['row'],
                    defaults={
                        'application_no': d['no'],
                        'success': False,
                        'fail_reason': d['reason'],
                        'raw_data': d['raw'],
                    }
                )
            self.stdout.write(f'  创建批量导入批次: {batch1.import_no}')

        batch2, created2 = BatchImport.objects.get_or_create(
            import_no='IMP20240615002',
            defaults={
                'file_name': '成都重庆线结算单_6月.xlsx',
                'total_count': 3,
                'success_count': 1,
                'fail_count': 2,
                'status': 'completed',
                'imported_by': gongyingshang,
                'completed_at': datetime.now(),
                'remark': '6月15日西南地区结算导入，部分成功',
            }
        )

        if created2:
            try:
                app07 = SettlementApplication.objects.get(application_no='JS202406007')
                BatchImportDetail.objects.get_or_create(
                    batch=batch2,
                    row_number=1,
                    defaults={
                        'application_no': app07.application_no,
                        'success': True,
                        'application': app07,
                        'raw_data': f'{app07.application_no},{app07.supplier_name},CD001,{app07.total_amount},综合服务费,CNY',
                    }
                )
            except SettlementApplication.DoesNotExist:
                pass

            more_fails = [
                {'row': 2, 'no': 'JS202406007', 'supplier': '成都熊猫基地旅游有限公司',
                 'reason': '申请单号JS202406007已存在，不允许重复导入',
                 'raw': 'JS202406007,成都熊猫基地旅游有限公司,CD001,18900.00,综合服务费,CNY'},
                {'row': 3, 'no': 'JS202406999', 'supplier': '测试旅行社',
                 'reason': '结算金额必须大于0；结算类型不合法（"旅游费"不在允许列表中）',
                 'raw': 'JS202406999,测试旅行社,TEST001,0.00,旅游费,CNY'},
            ]
            for d in more_fails:
                BatchImportDetail.objects.get_or_create(
                    batch=batch2,
                    row_number=d['row'],
                    defaults={
                        'application_no': d['no'],
                        'success': False,
                        'fail_reason': d['reason'],
                        'raw_data': d['raw'],
                    }
                )
            self.stdout.write(f'  创建批量导入批次: {batch2.import_no}')
