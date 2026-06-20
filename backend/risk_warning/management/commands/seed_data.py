from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta
from risk_warning.models import (
    RiskWarning, Attachment, ProcessingRecord, AuditNote,
    ExceptionReason, BatchImportRecord, BatchDetail,
    VarianceRecord, DuplicateRecord,
    STATUS_PENDING_DISPATCH, STATUS_PROCESSING, STATUS_CLOSED,
    QUEUE_CUSTOMER_OPS, QUEUE_RISK_CONTROL, QUEUE_FUNDS_MANAGER,
    ROLE_REGISTRAR, ROLE_AUDITOR, ROLE_REVIEWER,
    SOURCE_BATCH_IMPORT, SOURCE_MANUAL, SOURCE_CUSTOMER_OPS,
    EXCEPTION_MATERIAL_MISSING, EXCEPTION_OVERDUE,
    EXCEPTION_RETURNED, EXCEPTION_STATUS_CONFLICT,
)


class Command(BaseCommand):
    help = 'Seed demo data for risk warning system'

    def handle(self, *args, **options):
        self.stdout.write('Clearing existing data...')
        RiskWarning.objects.all().delete()
        BatchImportRecord.objects.all().delete()
        BatchDetail.objects.all().delete()
        VarianceRecord.objects.all().delete()
        DuplicateRecord.objects.all().delete()

        now = timezone.now()

        self.stdout.write('Creating batch import records...')
        batch1 = BatchImportRecord.objects.create(
            batch_no='BATCH-2026-0601',
            source=SOURCE_BATCH_IMPORT,
            original_file_name='2026年6月1日风险预警批量导入.xlsx',
            total_count=25,
            success_count=22,
            failed_count=2,
            duplicate_count=1,
            variance_count=1,
            status='completed',
            imported_by_role=ROLE_REGISTRAR,
            imported_by_name='张明',
        )

        batch2 = BatchImportRecord.objects.create(
            batch_no='BATCH-2026-0615',
            source=SOURCE_BATCH_IMPORT,
            original_file_name='2026年6月15日风险预警批量导入.xlsx',
            total_count=18,
            success_count=16,
            failed_count=1,
            duplicate_count=1,
            variance_count=0,
            status='completed',
            imported_by_role=ROLE_REGISTRAR,
            imported_by_name='张明',
        )

        batch3 = BatchImportRecord.objects.create(
            batch_no='BATCH-2026-0620',
            source=SOURCE_CUSTOMER_OPS,
            original_file_name='客户运营补录预警_20260620.xlsx',
            total_count=10,
            success_count=10,
            failed_count=0,
            duplicate_count=0,
            variance_count=2,
            status='completed',
            imported_by_role=ROLE_REGISTRAR,
            imported_by_name='张明',
        )

        self.stdout.write('Creating risk warnings...')

        warnings_list = []

        # 1. 正常流转 - 已关闭
        w1 = RiskWarning.objects.create(
            warning_no='RW202606100001',
            batch_no='BATCH-2026-0601',
            source=SOURCE_BATCH_IMPORT,
            customer_name='华盛贸易有限公司',
            warning_type='应收账款逾期预警',
            warning_level='high',
            status=STATUS_CLOSED,
            current_queue=QUEUE_FUNDS_MANAGER,
            evidence='客户应收账款 500 万逾期 15 天，已触发预警阈值',
            exception_reason='',
            is_overdue=False,
            has_material_missing=False,
            has_status_conflict=False,
            is_returned=False,
            deadline=now + timedelta(days=-5),
            created_by_role=ROLE_REGISTRAR,
            created_by_name='张明',
            created_at=now + timedelta(days=-10),
            closed_at=now + timedelta(days=-3),
            closed_by='王芳',
        )
        warnings_list.append(w1)
        self._add_full_flow_records(w1, '正常流转，已完成全流程')

        # 2. 正常流转 - 处理中（风控审核阶段）
        w2 = RiskWarning.objects.create(
            warning_no='RW202606150002',
            batch_no='BATCH-2026-0615',
            source=SOURCE_BATCH_IMPORT,
            customer_name='鑫达物流集团',
            warning_type='存货质押率超标',
            warning_level='medium',
            status=STATUS_PROCESSING,
            current_queue=QUEUE_RISK_CONTROL,
            evidence='存货质押价值波动，当前质押率达到 85%，超过 80% 阈值',
            exception_reason='',
            is_overdue=False,
            has_material_missing=False,
            has_status_conflict=False,
            is_returned=False,
            deadline=now + timedelta(days=2),
            created_by_role=ROLE_REGISTRAR,
            created_by_name='张明',
            created_at=now + timedelta(days=-2),
        )
        warnings_list.append(w2)
        self._add_partial_flow_records(w2, '客户运营已补齐材料，转入风控审核')

        # 3. 缺材料 - 待派发，客户运营补齐材料阶段
        w3 = RiskWarning.objects.create(
            warning_no='RW202606180003',
            batch_no='BATCH-2026-0615',
            source=SOURCE_CUSTOMER_OPS,
            customer_name='恒信科技发展有限公司',
            warning_type='客户资质变更预警',
            warning_level='high',
            status=STATUS_PENDING_DISPATCH,
            current_queue=QUEUE_CUSTOMER_OPS,
            evidence='客户经营范围变更，涉及金融类业务，需重新评估风险等级',
            exception_reason='缺少工商变更证明文件、最新财务报表',
            is_overdue=False,
            has_material_missing=True,
            has_status_conflict=False,
            is_returned=False,
            deadline=now + timedelta(days=3),
            created_by_role=ROLE_REGISTRAR,
            created_by_name='张明',
            created_at=now + timedelta(days=-1),
        )
        warnings_list.append(w3)
        self._add_material_missing_record(w3)

        # 4. 超时逾期 - 处理中，风控审核阶段
        w4 = RiskWarning.objects.create(
            warning_no='RW202606050004',
            batch_no='BATCH-2026-0601',
            source=SOURCE_BATCH_IMPORT,
            customer_name='远洋船舶运输有限公司',
            warning_type='授信额度使用率超标',
            warning_level='high',
            status=STATUS_PROCESSING,
            current_queue=QUEUE_RISK_CONTROL,
            evidence='客户授信额度使用率达 95%，远超 80% 预警线',
            exception_reason='处理已逾期 5 天，风控审核尚未完成',
            is_overdue=True,
            has_material_missing=False,
            has_status_conflict=False,
            is_returned=False,
            deadline=now + timedelta(days=-5),
            created_by_role=ROLE_REGISTRAR,
            created_by_name='张明',
            created_at=now + timedelta(days=-15),
        )
        warnings_list.append(w4)
        self._add_overdue_record(w4)

        # 5. 退回补正 - 待派发，客户运营补齐材料阶段
        w5 = RiskWarning.objects.create(
            warning_no='RW202606190005',
            batch_no='BATCH-2026-0620',
            source=SOURCE_CUSTOMER_OPS,
            customer_name='利丰进出口贸易公司',
            warning_type='交易对手风险预警',
            warning_level='medium',
            status=STATUS_PENDING_DISPATCH,
            current_queue=QUEUE_CUSTOMER_OPS,
            evidence='主要交易对手出现失信被执行人记录，可能影响贸易真实性',
            exception_reason='退回补正：缺少交易对手尽调报告、历史交易流水',
            is_overdue=False,
            has_material_missing=True,
            has_status_conflict=False,
            is_returned=True,
            deadline=now + timedelta(days=4),
            created_by_role=ROLE_REGISTRAR,
            created_by_name='张明',
            created_at=now + timedelta(days=-3),
        )
        warnings_list.append(w5)
        self._add_returned_record(w5)

        # 6. 状态冲突 - 处理中，资金经理收口阶段
        w6 = RiskWarning.objects.create(
            warning_no='RW202606120006',
            batch_no='BATCH-2026-0601',
            source=SOURCE_BATCH_IMPORT,
            customer_name='金源矿业集团',
            warning_type='担保物价值波动',
            warning_level='high',
            status=STATUS_PROCESSING,
            current_queue=QUEUE_FUNDS_MANAGER,
            evidence='担保物（矿山开采权）市场价值波动较大，需重新评估',
            exception_reason='状态冲突：风控审核显示已通过，但资金系统显示待确认',
            is_overdue=False,
            has_material_missing=False,
            has_status_conflict=True,
            is_returned=False,
            deadline=now + timedelta(days=1),
            created_by_role=ROLE_REGISTRAR,
            created_by_name='张明',
            created_at=now + timedelta(days=-8),
        )
        warnings_list.append(w6)
        self._add_status_conflict_record(w6)

        # 7. 正常流转 - 待复核（资金经理收口阶段）
        w7 = RiskWarning.objects.create(
            warning_no='RW202606160007',
            batch_no='BATCH-2026-0615',
            source=SOURCE_BATCH_IMPORT,
            customer_name='绿叶农产品加工有限公司',
            warning_type='经营异常预警',
            warning_level='medium',
            status=STATUS_PROCESSING,
            current_queue=QUEUE_FUNDS_MANAGER,
            evidence='企业工商信息出现经营异常名录记录，需核实原因',
            exception_reason='',
            is_overdue=False,
            has_material_missing=False,
            has_status_conflict=False,
            is_returned=False,
            deadline=now + timedelta(days=3),
            created_by_role=ROLE_REGISTRAR,
            created_by_name='张明',
            created_at=now + timedelta(days=-4),
        )
        warnings_list.append(w7)
        self._add_review_pending_record(w7)

        # 8. 客户运营补录 - 待派发
        w8 = RiskWarning.objects.create(
            warning_no='RW202606210008',
            batch_no='BATCH-2026-0620',
            source=SOURCE_CUSTOMER_OPS,
            customer_name='明辉电子科技有限公司',
            warning_type='财务指标恶化预警',
            warning_level='high',
            status=STATUS_PENDING_DISPATCH,
            current_queue=QUEUE_CUSTOMER_OPS,
            evidence='最新季度财报显示资产负债率上升至 85%，流动比率降至 0.8',
            exception_reason='',
            is_overdue=False,
            has_material_missing=False,
            has_status_conflict=False,
            is_returned=False,
            deadline=now + timedelta(days=5),
            created_by_role=ROLE_REGISTRAR,
            created_by_name='张明',
            created_at=now + timedelta(days=-1),
        )
        warnings_list.append(w8)
        ProcessingRecord.objects.create(
            risk_warning=w8,
            action='客户运营补录',
            operator_role=ROLE_REGISTRAR,
            operator_name='张明',
            comment='客户运营部门补录财务异常预警信息',
            to_status=STATUS_PENDING_DISPATCH,
            to_queue=QUEUE_CUSTOMER_OPS,
        )

        # 9. 已关闭 - 完整流程
        w9 = RiskWarning.objects.create(
            warning_no='RW202605200009',
            batch_no='BATCH-2026-0601',
            source=SOURCE_MANUAL,
            customer_name='永安建筑工程有限公司',
            warning_type='项目进度滞后预警',
            warning_level='low',
            status=STATUS_CLOSED,
            current_queue=QUEUE_FUNDS_MANAGER,
            evidence='在建项目进度滞后 10%，但不影响还款能力',
            exception_reason='',
            is_overdue=False,
            has_material_missing=False,
            has_status_conflict=False,
            is_returned=False,
            deadline=now + timedelta(days=-20),
            created_by_role=ROLE_REGISTRAR,
            created_by_name='张明',
            created_at=now + timedelta(days=-25),
            closed_at=now + timedelta(days=-10),
            closed_by='王芳',
        )
        warnings_list.append(w9)
        self._add_full_flow_records(w9, '风险较低，已正常关闭')

        # 10. 缺材料 + 逾期
        w10 = RiskWarning.objects.create(
            warning_no='RW202606080010',
            batch_no='BATCH-2026-0601',
            source=SOURCE_BATCH_IMPORT,
            customer_name='鼎盛商贸有限公司',
            warning_type='关联交易异常',
            warning_level='high',
            status=STATUS_PROCESSING,
            current_queue=QUEUE_CUSTOMER_OPS,
            evidence='客户与关联方交易额异常放大，疑似资金空转',
            exception_reason='逾期未补材料：缺少关联方关系证明、交易背景资料',
            is_overdue=True,
            has_material_missing=True,
            has_status_conflict=False,
            is_returned=True,
            deadline=now + timedelta(days=-7),
            created_by_role=ROLE_REGISTRAR,
            created_by_name='张明',
            created_at=now + timedelta(days=-12),
        )
        warnings_list.append(w10)
        self._add_overdue_missing_record(w10)

        # Add attachments
        attachments_list = []
        for idx, w in enumerate([w1, w2, w3, w5, w7, w8], 1):
            att = Attachment.objects.create(
                risk_warning=w,
                file_name=f'预警材料_{idx}.pdf',
                file_type='pdf',
                file_size=1024 * idx,
                uploaded_by_role=ROLE_REGISTRAR,
                uploaded_by_name='张明',
            )
            attachments_list.append((w, att))

        # Add audit notes
        audit_notes_list = []
        for w, note_text, role, name in [
            (w2, '已联系客户提供最新存货清单，待收到后继续审核', ROLE_AUDITOR, '李华'),
            (w6, '状态冲突问题正在与核心业务系统对账，预计今日可解决', ROLE_AUDITOR, '李华'),
            (w1, '该客户历史信用良好，本次预警为短期资金周转问题，可解除', ROLE_REVIEWER, '王芳'),
            (w4, '已电话催促风控团队加快审核进度', ROLE_REVIEWER, '王芳'),
        ]:
            an = AuditNote.objects.create(
                risk_warning=w,
                note=note_text,
                author_role=role,
                author_name=name,
            )
            audit_notes_list.append((w, an))

        # ============ Create Batch Details ============
        self.stdout.write('Creating batch details with variances and duplicates...')

        # Batch 1 details
        batch1_details = [
            (1, w1, 'success', {'customer_name': '华盛贸易有限公司', 'warning_type': '应收账款逾期预警', 'amount': '5000000'}),
            (2, w4, 'success', {'customer_name': '远洋船舶运输有限公司', 'warning_type': '授信额度使用率超标', 'usage_rate': '95%'}),
            (3, w6, 'variance', {'customer_name': '金源矿业集团', 'warning_type': '担保物价值波动', 'collateral_value': '120000000'}),
            (4, w10, 'success', {'customer_name': '鼎盛商贸有限公司', 'warning_type': '关联交易异常', 'transaction_amount': '8000000'}),
            (5, w9, 'success', {'customer_name': '永安建筑工程有限公司', 'warning_type': '项目进度滞后预警', 'delay_days': '15'}),
            (6, None, 'failed', {'customer_name': '无效数据行', 'warning_type': '', 'error': '客户名称为空'}),
            (7, None, 'failed', {'customer_name': '测试客户', 'warning_type': '测试类型', 'error': '格式校验失败'}),
        ]

        batch1_detail_objs = []
        for line_no, risk_warning, status, row_data in batch1_details:
            bd = BatchDetail.objects.create(
                batch_import=batch1,
                line_no=line_no,
                row_data=row_data,
                status=status,
                risk_warning=risk_warning,
            )
            batch1_detail_objs.append(bd)

        # Batch 2 details
        batch2_details = [
            (1, w2, 'duplicate', {'customer_name': '鑫达物流集团', 'warning_type': '存货质押率超标', 'pledge_rate': '85%'}),
            (2, w3, 'success', {'customer_name': '恒信科技发展有限公司', 'warning_type': '客户资质变更预警', 'change_type': '经营范围'}),
            (3, w7, 'success', {'customer_name': '绿叶农产品加工有限公司', 'warning_type': '经营异常预警', 'abnormal_type': '经营异常名录'}),
            (4, None, 'failed', {'customer_name': '', 'warning_type': '财务指标异常', 'error': '缺少客户名称'}),
        ]

        batch2_detail_objs = []
        for line_no, risk_warning, status, row_data in batch2_details:
            bd = BatchDetail.objects.create(
                batch_import=batch2,
                line_no=line_no,
                row_data=row_data,
                status=status,
                risk_warning=risk_warning,
            )
            batch2_detail_objs.append(bd)

        # Batch 3 details
        batch3_details = [
            (1, w5, 'variance', {'customer_name': '利丰进出口贸易公司', 'warning_type': '交易对手风险预警', 'counterparty': 'XX供应链公司'}),
            (2, w8, 'variance', {'customer_name': '明辉电子科技有限公司', 'warning_type': '财务指标恶化预警', 'debt_ratio': '85%'}),
        ]

        batch3_detail_objs = []
        for line_no, risk_warning, status, row_data in batch3_details:
            bd = BatchDetail.objects.create(
                batch_import=batch3,
                line_no=line_no,
                row_data=row_data,
                status=status,
                risk_warning=risk_warning,
            )
            batch3_detail_objs.append(bd)

        # ============ Create Variance Records ============
        self.stdout.write('Creating variance records...')

        # 类型1: 字段值差异 - 预警类型
        v1 = VarianceRecord.objects.create(
            batch_import=batch1,
            batch_detail=batch1_detail_objs[2],  # 第3行 金源矿业
            variance_type='field_value',
            field_name='warning_type',
            old_value='担保物减值预警',
            new_value='担保物价值波动',
            description='系统中原有预警类型为"担保物减值预警"，本次导入为"担保物价值波动"',
            risk_warning=w6,
            resolved=True,
            resolution='overwrite',
            resolved_by_role=ROLE_AUDITOR,
            resolved_by_name='李华',
            resolved_at=now + timedelta(days=-6),
        )
        # 关联附件、处理记录、审计备注
        for w, att in attachments_list:
            if w == w6:
                v1.attachments.add(att)
        pr_w6 = ProcessingRecord.objects.filter(risk_warning=w6).first()
        if pr_w6:
            v1.processing_records.add(pr_w6)
        for w, an in audit_notes_list:
            if w == w6:
                v1.audit_notes.add(an)

        # 类型2: 证据内容差异 - 证据内容
        v2 = VarianceRecord.objects.create(
            batch_import=batch3,
            batch_detail=batch3_detail_objs[0],  # 第1行 利丰进出口
            variance_type='evidence',
            field_name='evidence',
            old_value='交易对手出现负面新闻',
            new_value='主要交易对手出现失信被执行人记录，可能影响贸易真实性',
            description='导入证据内容比系统原有更详细，包含失信被执行人信息',
            risk_warning=w5,
            resolved=False,
            resolution='',
        )
        for w, att in attachments_list:
            if w == w5:
                v2.attachments.add(att)
        pr_w5 = ProcessingRecord.objects.filter(risk_warning=w5, action='退回补正').first()
        if pr_w5:
            v2.processing_records.add(pr_w5)

        # 类型3: 客户名称差异 - 客户名称
        v3 = VarianceRecord.objects.create(
            batch_import=batch3,
            batch_detail=batch3_detail_objs[1],  # 第2行 明辉电子
            variance_type='field_value',
            field_name='customer_name',
            old_value='明辉电子有限公司',
            new_value='明辉电子科技有限公司',
            description='客户名称差异，系统原有为"明辉电子有限公司"，导入为"明辉电子科技有限公司"，经核实为同一主体更名',
            risk_warning=w8,
            resolved=True,
            resolution='merge',
            resolved_by_role=ROLE_AUDITOR,
            resolved_by_name='李华',
            resolved_at=now + timedelta(days=-1),
        )
        for w, att in attachments_list:
            if w == w8:
                v3.attachments.add(att)

        # 类型4: 缺失字段差异 - 缺少必填字段
        v4 = VarianceRecord.objects.create(
            batch_import=batch1,
            batch_detail=batch1_detail_objs[0],  # 第1行 华盛贸易
            variance_type='missing_field',
            field_name='warning_level',
            old_value='medium',
            new_value='high',
            description='导入数据未指定风险等级，系统根据规则自动提升为高风险',
            risk_warning=w1,
            resolved=True,
            resolution='keep_existing',
            resolved_by_role=ROLE_REGISTRAR,
            resolved_by_name='张明',
            resolved_at=now + timedelta(days=-9),
        )

        # ============ Create Duplicate Records ============
        self.stdout.write('Creating duplicate records...')

        # 类型1: 按客户名称重复
        d1 = DuplicateRecord.objects.create(
            batch_import=batch1,
            batch_detail=batch1_detail_objs[0],  # 第1行 华盛贸易
            duplicate_rule='customer_name',
            duplicate_field='华盛贸易有限公司',
            existing_risk_warning=w1,
            incoming_customer_name='华盛贸易有限公司',
            incoming_warning_type='应收账款逾期预警',
            incoming_evidence='客户应收账款 500 万逾期 15 天，已触发预警阈值',
            disposition='keep_existing',
            disposed_by_role=ROLE_AUDITOR,
            disposed_by_name='李华',
            disposed_at=now + timedelta(days=-9),
        )
        for w, att in attachments_list:
            if w == w1:
                d1.attachments.add(att)
        for w, an in audit_notes_list:
            if w == w1:
                d1.audit_notes.add(an)
        pr_w1_list = ProcessingRecord.objects.filter(risk_warning=w1)
        for pr in pr_w1_list[:2]:
            d1.processing_records.add(pr)

        # 类型2: 按客户名称+预警类型重复（待处置）
        d2 = DuplicateRecord.objects.create(
            batch_import=batch2,
            batch_detail=batch2_detail_objs[0],  # 第1行 鑫达物流
            duplicate_rule='customer_name_and_type',
            duplicate_field='鑫达物流集团-存货质押率超标',
            existing_risk_warning=w2,
            incoming_customer_name='鑫达物流集团',
            incoming_warning_type='存货质押率超标',
            incoming_evidence='存货质押价值波动，当前质押率达到 85%，超过 80% 阈值（更新数据）',
            disposition='',
        )
        for w, att in attachments_list:
            if w == w2:
                d2.attachments.add(att)
        for w, an in audit_notes_list:
            if w == w2:
                d2.audit_notes.add(an)
        pr_w2 = ProcessingRecord.objects.filter(risk_warning=w2, action='派发').first()
        if pr_w2:
            d2.processing_records.add(pr_w2)

        # 类型3: 按身份证号/统一社会信用代码重复（模拟）
        d3 = DuplicateRecord.objects.create(
            batch_import=batch2,
            batch_detail=batch2_detail_objs[2],  # 第3行 绿叶农产品
            duplicate_rule='customer_credit_code',
            duplicate_field='91310000MA1K3XXXX（绿叶农产品加工有限公司）',
            existing_risk_warning=w7,
            incoming_customer_name='绿叶农产品加工有限公司',
            incoming_warning_type='经营异常预警',
            incoming_evidence='企业工商信息出现经营异常名录记录（统一社会信用代码匹配）',
            disposition='create_new',
            new_risk_warning=w7,
            disposed_by_role=ROLE_REGISTRAR,
            disposed_by_name='张明',
            disposed_at=now + timedelta(days=-3),
        )
        for w, att in attachments_list:
            if w == w7:
                d3.attachments.add(att)

        # ============ Link attachments/processing_records/audit_notes to BatchDetails ============
        # 关联成功的批次明细
        for idx, (w, att) in enumerate(attachments_list):
            if w == w1:
                batch1_detail_objs[0].attachments.add(att)
            elif w == w2:
                batch2_detail_objs[0].attachments.add(att)
            elif w == w3:
                batch2_detail_objs[1].attachments.add(att)
            elif w == w5:
                batch3_detail_objs[0].attachments.add(att)
            elif w == w7:
                batch2_detail_objs[2].attachments.add(att)
            elif w == w8:
                batch3_detail_objs[1].attachments.add(att)

        # 关联处理记录
        for bd, warning in [
            (batch1_detail_objs[0], w1),
            (batch1_detail_objs[1], w4),
            (batch1_detail_objs[2], w6),
            (batch1_detail_objs[3], w10),
            (batch2_detail_objs[0], w2),
            (batch2_detail_objs[1], w3),
            (batch2_detail_objs[2], w7),
            (batch3_detail_objs[0], w5),
            (batch3_detail_objs[1], w8),
        ]:
            prs = ProcessingRecord.objects.filter(risk_warning=warning)[:3]
            for pr in prs:
                bd.processing_records.add(pr)

        # 关联审计备注
        for bd, warning in [
            (batch1_detail_objs[0], w1),
            (batch1_detail_objs[2], w6),
            (batch2_detail_objs[0], w2),
        ]:
            ans = AuditNote.objects.filter(risk_warning=warning)
            for an in ans:
                bd.audit_notes.add(an)

        self.stdout.write(self.style.SUCCESS(f'Successfully seeded:'))
        self.stdout.write(self.style.SUCCESS(f'  - {RiskWarning.objects.count()} risk warnings'))
        self.stdout.write(self.style.SUCCESS(f'  - {BatchImportRecord.objects.count()} batch imports'))
        self.stdout.write(self.style.SUCCESS(f'  - {BatchDetail.objects.count()} batch details'))
        self.stdout.write(self.style.SUCCESS(f'  - {VarianceRecord.objects.count()} variance records'))
        self.stdout.write(self.style.SUCCESS(f'  - {DuplicateRecord.objects.count()} duplicate records'))

    def _add_full_flow_records(self, w, comment):
        created_at = w.created_at
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='创建预警单',
            operator_role=ROLE_REGISTRAR,
            operator_name='张明',
            comment='批量导入创建',
            to_status=STATUS_PENDING_DISPATCH,
            to_queue=QUEUE_CUSTOMER_OPS,
            created_at=created_at,
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='材料补齐',
            operator_role=ROLE_REGISTRAR,
            operator_name='张明',
            comment='客户运营已补齐所有材料',
            from_status=STATUS_PENDING_DISPATCH,
            to_status=STATUS_PENDING_DISPATCH,
            from_queue=QUEUE_CUSTOMER_OPS,
            to_queue=QUEUE_CUSTOMER_OPS,
            created_at=created_at + timedelta(days=1),
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='派发',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment='派发到风控审核队列',
            from_status=STATUS_PENDING_DISPATCH,
            to_status=STATUS_PROCESSING,
            from_queue=QUEUE_CUSTOMER_OPS,
            to_queue=QUEUE_RISK_CONTROL,
            created_at=created_at + timedelta(days=2),
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='审核通过',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment='风控审核通过，转入资金经理收口',
            from_status=STATUS_PROCESSING,
            to_status=STATUS_PROCESSING,
            from_queue=QUEUE_RISK_CONTROL,
            to_queue=QUEUE_FUNDS_MANAGER,
            created_at=created_at + timedelta(days=4),
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='复核归档',
            operator_role=ROLE_REVIEWER,
            operator_name='王芳',
            comment=comment,
            from_status=STATUS_PROCESSING,
            to_status=STATUS_CLOSED,
            from_queue=QUEUE_FUNDS_MANAGER,
            to_queue=QUEUE_FUNDS_MANAGER,
            created_at=w.closed_at if w.closed_at else created_at + timedelta(days=5),
        )

    def _add_partial_flow_records(self, w, comment):
        created_at = w.created_at
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='创建预警单',
            operator_role=ROLE_REGISTRAR,
            operator_name='张明',
            comment='批量导入创建',
            to_status=STATUS_PENDING_DISPATCH,
            to_queue=QUEUE_CUSTOMER_OPS,
            created_at=created_at,
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='材料补齐',
            operator_role=ROLE_REGISTRAR,
            operator_name='张明',
            comment='客户运营已补齐材料',
            created_at=created_at + timedelta(hours=8),
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='派发',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment=comment,
            from_status=STATUS_PENDING_DISPATCH,
            to_status=STATUS_PROCESSING,
            from_queue=QUEUE_CUSTOMER_OPS,
            to_queue=QUEUE_RISK_CONTROL,
            created_at=created_at + timedelta(days=1),
        )

    def _add_material_missing_record(self, w):
        created_at = w.created_at
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='客户运营补录',
            operator_role=ROLE_REGISTRAR,
            operator_name='张明',
            comment='客户运营部门补录资质变更预警',
            to_status=STATUS_PENDING_DISPATCH,
            to_queue=QUEUE_CUSTOMER_OPS,
            created_at=created_at,
        )
        ExceptionReason.objects.create(
            risk_warning=w,
            reason_type=EXCEPTION_MATERIAL_MISSING,
            description='缺少工商变更证明文件、最新财务报表，需客户运营补齐',
            created_by_role=ROLE_AUDITOR,
            created_by_name='李华',
            created_at=created_at + timedelta(hours=4),
        )

    def _add_overdue_record(self, w):
        created_at = w.created_at
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='创建预警单',
            operator_role=ROLE_REGISTRAR,
            operator_name='张明',
            comment='批量导入创建',
            to_status=STATUS_PENDING_DISPATCH,
            to_queue=QUEUE_CUSTOMER_OPS,
            created_at=created_at,
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='派发',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment='派发到风控审核',
            from_status=STATUS_PENDING_DISPATCH,
            to_status=STATUS_PROCESSING,
            from_queue=QUEUE_CUSTOMER_OPS,
            to_queue=QUEUE_RISK_CONTROL,
            created_at=created_at + timedelta(days=2),
        )
        ExceptionReason.objects.create(
            risk_warning=w,
            reason_type=EXCEPTION_OVERDUE,
            description='风控审核处理已逾期 5 天，未在 SLA 内完成',
            created_by_role=ROLE_AUDITOR,
            created_by_name='系统',
            created_at=w.deadline + timedelta(hours=1),
        )

    def _add_returned_record(self, w):
        created_at = w.created_at
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='客户运营补录',
            operator_role=ROLE_REGISTRAR,
            operator_name='张明',
            comment='客户运营补录交易对手风险',
            to_status=STATUS_PENDING_DISPATCH,
            to_queue=QUEUE_CUSTOMER_OPS,
            created_at=created_at,
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='派发',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment='派发至风控审核',
            from_status=STATUS_PENDING_DISPATCH,
            to_status=STATUS_PROCESSING,
            from_queue=QUEUE_CUSTOMER_OPS,
            to_queue=QUEUE_RISK_CONTROL,
            created_at=created_at + timedelta(hours=6),
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='退回补正',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment='缺少交易对手尽调报告、历史交易流水，需补正后重新提交',
            from_status=STATUS_PROCESSING,
            to_status=STATUS_PENDING_DISPATCH,
            from_queue=QUEUE_RISK_CONTROL,
            to_queue=QUEUE_CUSTOMER_OPS,
            created_at=created_at + timedelta(days=1),
        )
        ExceptionReason.objects.create(
            risk_warning=w,
            reason_type=EXCEPTION_RETURNED,
            description='退回补正：风控审核发现缺少交易对手尽调报告、历史交易流水等关键材料',
            created_by_role=ROLE_AUDITOR,
            created_by_name='李华',
            created_at=created_at + timedelta(days=1),
        )

    def _add_status_conflict_record(self, w):
        created_at = w.created_at
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='创建预警单',
            operator_role=ROLE_REGISTRAR,
            operator_name='张明',
            comment='批量导入创建',
            to_status=STATUS_PENDING_DISPATCH,
            to_queue=QUEUE_CUSTOMER_OPS,
            created_at=created_at,
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='派发',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment='派发至风控审核',
            from_status=STATUS_PENDING_DISPATCH,
            to_status=STATUS_PROCESSING,
            from_queue=QUEUE_CUSTOMER_OPS,
            to_queue=QUEUE_RISK_CONTROL,
            created_at=created_at + timedelta(days=1),
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='审核通过',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment='风控审核通过，转入资金经理收口',
            from_status=STATUS_PROCESSING,
            to_status=STATUS_PROCESSING,
            from_queue=QUEUE_RISK_CONTROL,
            to_queue=QUEUE_FUNDS_MANAGER,
            created_at=created_at + timedelta(days=4),
        )
        ExceptionReason.objects.create(
            risk_warning=w,
            reason_type=EXCEPTION_STATUS_CONFLICT,
            description='状态冲突：风控系统显示审核通过，但资金管理系统显示待确认状态，数据不一致',
            created_by_role=ROLE_AUDITOR,
            created_by_name='李华',
            created_at=created_at + timedelta(days=5),
        )

    def _add_review_pending_record(self, w):
        created_at = w.created_at
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='创建预警单',
            operator_role=ROLE_REGISTRAR,
            operator_name='张明',
            comment='批量导入创建',
            to_status=STATUS_PENDING_DISPATCH,
            to_queue=QUEUE_CUSTOMER_OPS,
            created_at=created_at,
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='派发',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment='派发至风控审核',
            from_status=STATUS_PENDING_DISPATCH,
            to_status=STATUS_PROCESSING,
            from_queue=QUEUE_CUSTOMER_OPS,
            to_queue=QUEUE_RISK_CONTROL,
            created_at=created_at + timedelta(hours=12),
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='审核通过',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment='经营异常已核实为地址变更，风险较低，建议复核后归档',
            from_status=STATUS_PROCESSING,
            to_status=STATUS_PROCESSING,
            from_queue=QUEUE_RISK_CONTROL,
            to_queue=QUEUE_FUNDS_MANAGER,
            created_at=created_at + timedelta(days=2),
        )

    def _add_overdue_missing_record(self, w):
        created_at = w.created_at
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='创建预警单',
            operator_role=ROLE_REGISTRAR,
            operator_name='张明',
            comment='批量导入创建',
            to_status=STATUS_PENDING_DISPATCH,
            to_queue=QUEUE_CUSTOMER_OPS,
            created_at=created_at,
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='派发',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment='派发至风控审核',
            from_status=STATUS_PENDING_DISPATCH,
            to_status=STATUS_PROCESSING,
            from_queue=QUEUE_CUSTOMER_OPS,
            to_queue=QUEUE_RISK_CONTROL,
            created_at=created_at + timedelta(days=1),
        )
        ProcessingRecord.objects.create(
            risk_warning=w,
            action='退回补正',
            operator_role=ROLE_AUDITOR,
            operator_name='李华',
            comment='关联交易材料不全，退回补正',
            from_status=STATUS_PROCESSING,
            to_status=STATUS_PENDING_DISPATCH,
            from_queue=QUEUE_RISK_CONTROL,
            to_queue=QUEUE_CUSTOMER_OPS,
            created_at=created_at + timedelta(days=3),
        )
        ExceptionReason.objects.create(
            risk_warning=w,
            reason_type=EXCEPTION_MATERIAL_MISSING,
            description='缺少关联方关系证明、交易背景资料',
            created_by_role=ROLE_AUDITOR,
            created_by_name='李华',
            created_at=created_at + timedelta(days=3),
        )
        ExceptionReason.objects.create(
            risk_warning=w,
            reason_type=EXCEPTION_RETURNED,
            description='风控审核退回补正',
            created_by_role=ROLE_AUDITOR,
            created_by_name='李华',
            created_at=created_at + timedelta(days=3),
        )
        ExceptionReason.objects.create(
            risk_warning=w,
            reason_type=EXCEPTION_OVERDUE,
            description='补正已逾期 7 天，客户运营尚未重新提交',
            created_by_role=ROLE_AUDITOR,
            created_by_name='系统',
            created_at=w.deadline + timedelta(hours=1),
        )
