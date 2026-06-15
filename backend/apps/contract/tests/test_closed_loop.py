from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from ..models import (
    ContractReview, User, Role, Status, Stage, EvidenceType,
    Attachment, ProcessingRecord, AuditNote, ExceptionLog
)
from ..api import execute_contract_action, create_exception_log, create_audit_note
from ..schemas import ProcessRequest, ErrorCode
from ..validators import update_evidence_flags, validate_all


class ClosedLoopTest(TestCase):
    """合同审查单办理闭环测试"""

    def setUp(self):
        """初始化测试数据"""
        self.registrar = User.objects.create_user(
            username='test_registrar', password='123456',
            role=Role.CONTRACT_REGISTRAR
        )
        self.lawyer = User.objects.create_user(
            username='test_lawyer', password='123456',
            role=Role.LAWYER
        )
        self.leader = User.objects.create_user(
            username='test_leader', password='123456',
            role=Role.REVIEW_LEADER
        )
        self.director = User.objects.create_user(
            username='test_director', password='123456',
            role=Role.DIRECTOR
        )

        self.contract = ContractReview.objects.create(
            contract_no='HT-TEST-001',
            contract_name='测试合同',
            party_a='甲方公司',
            party_b='乙方公司',
            amount=100000,
            deadline=timezone.now() + timedelta(days=7),
            status=Status.PENDING_ASSIGN,
            current_stage=Stage.CONTRACT_REVIEW,
            created_by=self.registrar,
            version=1,
            review_entry_complete=False,
            correction_complete=False,
            archive_evidence_complete=False,
            has_required_evidence=False,
        )

    def _upload_evidence(self, contract, user, evidence_type, file_name, stage):
        """辅助方法：上传证据"""
        att = Attachment.objects.create(
            contract=contract,
            evidence_type=evidence_type,
            file_name=file_name,
            file_path=f'/uploads/test/{file_name}',
            file_size=1024,
            uploaded_by=user,
            description=f'测试{file_name}',
            stage=stage
        )
        update_evidence_flags(contract)
        contract.version += 1
        contract.save()
        return att

    def _clear_records(self, contract):
        """清空记录以便计数"""
        ProcessingRecord.objects.filter(contract=contract).delete()
        AuditNote.objects.filter(contract=contract).delete()
        ExceptionLog.objects.filter(contract=contract).delete()

    def test_full_closed_loop(self):
        """完整闭环：分派→审核→归档"""
        contract = self.contract

        # Step 1: 上传合同审查阶段证据
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.CONTRACT_DOCUMENT, '合同文本.pdf',
            Stage.CONTRACT_REVIEW
        )
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.REVIEW_OPINION, '审查意见.pdf',
            Stage.CONTRACT_REVIEW
        )
        contract.refresh_from_db()
        self.assertTrue(contract.review_entry_complete)

        self._clear_records(contract)
        initial_version = contract.version

        # Step 2: 分派给律师
        payload = ProcessRequest(
            action='assign', version=contract.version,
            remarks='测试分派', assignee_id=self.lawyer.id
        )
        result = execute_contract_action(
            contract, self.registrar, 'assign', contract.version,
            payload=payload, assignee=self.lawyer
        )
        self.assertTrue(result.success, f'分派失败: {result.error_message}')
        contract = result.contract

        self.assertEqual(contract.status, Status.ASSIGNED)
        self.assertEqual(contract.current_stage, Stage.OPINION_CORRECTION)
        self.assertEqual(contract.current_handler, self.lawyer)
        self.assertEqual(contract.version, initial_version + 1)

        # 验证处理记录和审计备注
        self.assertEqual(ProcessingRecord.objects.filter(contract=contract).count(), 1)
        self.assertEqual(AuditNote.objects.filter(contract=contract).count(), 1)
        self.assertEqual(ExceptionLog.objects.filter(contract=contract).count(), 0)

        record = ProcessingRecord.objects.filter(contract=contract).first()
        self.assertEqual(record.action, '分派')
        self.assertEqual(record.from_status, Status.PENDING_ASSIGN)
        self.assertEqual(record.to_status, Status.ASSIGNED)

        # Step 3: 律师上传意见补正证据
        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.REVIEW_OPINION, '律师审查意见.pdf',
            Stage.OPINION_CORRECTION
        )
        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.CORRECTION_NOTE, '补正说明.docx',
            Stage.OPINION_CORRECTION
        )
        contract.refresh_from_db()
        self.assertTrue(contract.correction_complete)

        self._clear_records(contract)
        version_before_review = contract.version

        # Step 4: 律师审核通过
        payload = ProcessRequest(
            action='review', version=contract.version,
            remarks='审核通过', evidence_complete=True
        )
        result = execute_contract_action(
            contract, self.lawyer, 'review', contract.version,
            payload=payload
        )
        self.assertTrue(result.success, f'审核失败: {result.error_message}')
        contract = result.contract

        self.assertEqual(contract.status, Status.REVIEWED)
        self.assertEqual(contract.current_stage, Stage.FINAL_ARCHIVE)
        self.assertEqual(contract.version, version_before_review + 1)
        self.assertFalse(contract.archive_evidence_complete,
                         '审核通过不应要求定稿归档证据完整')

        # 验证记录
        self.assertEqual(ProcessingRecord.objects.filter(contract=contract).count(), 1)
        self.assertEqual(AuditNote.objects.filter(contract=contract).count(), 1)

        record = ProcessingRecord.objects.filter(contract=contract).first()
        self.assertEqual(record.from_status, Status.ASSIGNED)
        self.assertEqual(record.to_status, Status.REVIEWED)

    def test_archive_without_evidence_should_fail(self):
        """无证据归档应该被拦截"""
        contract = self.contract

        # 快速推进到已回访状态
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.CONTRACT_DOCUMENT, '合同文本.pdf',
            Stage.CONTRACT_REVIEW
        )
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.REVIEW_OPINION, '审查意见.pdf',
            Stage.CONTRACT_REVIEW
        )
        contract.refresh_from_db()

        result = execute_contract_action(
            contract, self.registrar, 'assign', contract.version,
            payload=ProcessRequest(action='assign', version=contract.version),
            assignee=self.lawyer
        )
        contract = result.contract

        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.REVIEW_OPINION, '律师意见.pdf',
            Stage.OPINION_CORRECTION
        )
        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.CORRECTION_NOTE, '补正说明.docx',
            Stage.OPINION_CORRECTION
        )
        contract.refresh_from_db()

        result = execute_contract_action(
            contract, self.lawyer, 'review', contract.version,
            payload=ProcessRequest(
                action='review', version=contract.version,
                evidence_complete=True
            )
        )
        contract = result.contract

        self._clear_records(contract)
        version_before = contract.version

        # 尝试归档（应该失败，缺少定稿归档证据）
        result = execute_contract_action(
            contract, self.leader, 'archive', contract.version,
            payload=ProcessRequest(
                action='archive', version=contract.version,
                remarks='测试无证据归档', evidence_complete=True
            )
        )

        self.assertFalse(result.success)
        self.assertEqual(result.error_code, ErrorCode.EVIDENCE_MISSING)
        self.assertEqual(contract.version, version_before)

        # 验证异常日志
        self.assertEqual(ExceptionLog.objects.filter(contract=contract).count(), 1)
        exc = ExceptionLog.objects.filter(contract=contract).first()
        self.assertEqual(exc.exception_type, ErrorCode.EVIDENCE_MISSING)
        self.assertEqual(exc.operator, self.leader)

    def test_archive_with_evidence_should_succeed(self):
        """有证据归档应该成功"""
        contract = self.contract

        # 快速推进到已回访状态
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.CONTRACT_DOCUMENT, '合同文本.pdf',
            Stage.CONTRACT_REVIEW
        )
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.REVIEW_OPINION, '审查意见.pdf',
            Stage.CONTRACT_REVIEW
        )
        contract.refresh_from_db()

        result = execute_contract_action(
            contract, self.registrar, 'assign', contract.version,
            payload=ProcessRequest(action='assign', version=contract.version),
            assignee=self.lawyer
        )
        contract = result.contract

        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.REVIEW_OPINION, '律师意见.pdf',
            Stage.OPINION_CORRECTION
        )
        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.CORRECTION_NOTE, '补正说明.docx',
            Stage.OPINION_CORRECTION
        )
        contract.refresh_from_db()

        result = execute_contract_action(
            contract, self.lawyer, 'review', contract.version,
            payload=ProcessRequest(
                action='review', version=contract.version,
                evidence_complete=True
            )
        )
        contract = result.contract

        # 上传定稿归档证据
        self._upload_evidence(
            contract, self.leader,
            EvidenceType.FINAL_VERSION, '合同最终版.pdf',
            Stage.FINAL_ARCHIVE
        )
        self._upload_evidence(
            contract, self.leader,
            EvidenceType.ARCHIVE_PROOF, '归档凭证.pdf',
            Stage.FINAL_ARCHIVE
        )
        contract.refresh_from_db()
        self.assertTrue(contract.archive_evidence_complete)

        self._clear_records(contract)
        version_before = contract.version

        # 归档
        result = execute_contract_action(
            contract, self.leader, 'archive', contract.version,
            payload=ProcessRequest(
                action='archive', version=contract.version,
                remarks='同意归档', evidence_complete=True
            )
        )

        self.assertTrue(result.success, f'归档失败: {result.error_message}')
        contract = result.contract

        self.assertEqual(contract.status, Status.REVIEWED)
        self.assertEqual(contract.current_stage, Stage.FINAL_ARCHIVE)
        self.assertEqual(contract.version, version_before + 1)
        self.assertTrue(contract.has_required_evidence)

        # 验证三阶段都完整
        self.assertTrue(contract.review_entry_complete)
        self.assertTrue(contract.correction_complete)
        self.assertTrue(contract.archive_evidence_complete)

        # 验证记录
        self.assertEqual(ProcessingRecord.objects.filter(contract=contract).count(), 1)
        self.assertEqual(AuditNote.objects.filter(contract=contract).count(), 1)

        record = ProcessingRecord.objects.filter(contract=contract).first()
        self.assertEqual(record.action, '归档')

    def test_version_conflict_should_fail(self):
        """版本冲突应该被拦截"""
        contract = self.contract

        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.CONTRACT_DOCUMENT, '合同文本.pdf',
            Stage.CONTRACT_REVIEW
        )
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.REVIEW_OPINION, '审查意见.pdf',
            Stage.CONTRACT_REVIEW
        )
        contract.refresh_from_db()

        # 使用错误的版本号尝试分派
        result = execute_contract_action(
            contract, self.registrar, 'assign', 0,
            payload=ProcessRequest(action='assign', version=0),
            assignee=self.lawyer
        )

        self.assertFalse(result.success)
        self.assertEqual(result.error_code, ErrorCode.VERSION_CONFLICT)

    def test_permission_denied_should_fail(self):
        """越权操作应该被拦截"""
        contract = self.contract

        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.CONTRACT_DOCUMENT, '合同文本.pdf',
            Stage.CONTRACT_REVIEW
        )
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.REVIEW_OPINION, '审查意见.pdf',
            Stage.CONTRACT_REVIEW
        )
        contract.refresh_from_db()

        # 律师尝试分派（应该失败）
        result = execute_contract_action(
            contract, self.lawyer, 'assign', contract.version,
            payload=ProcessRequest(action='assign', version=contract.version),
            assignee=self.leader
        )

        self.assertFalse(result.success)
        self.assertEqual(result.error_code, ErrorCode.PERMISSION_DENIED)

        # 验证异常日志
        self.assertTrue(ExceptionLog.objects.filter(contract=contract).exists())

    def test_return_to_previous_stage(self):
        """退回补正应该能回退阶段"""
        contract = self.contract

        # 推进到已回访
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.CONTRACT_DOCUMENT, '合同文本.pdf',
            Stage.CONTRACT_REVIEW
        )
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.REVIEW_OPINION, '审查意见.pdf',
            Stage.CONTRACT_REVIEW
        )
        contract.refresh_from_db()

        result = execute_contract_action(
            contract, self.registrar, 'assign', contract.version,
            payload=ProcessRequest(action='assign', version=contract.version),
            assignee=self.lawyer
        )
        contract = result.contract

        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.REVIEW_OPINION, '律师意见.pdf',
            Stage.OPINION_CORRECTION
        )
        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.CORRECTION_NOTE, '补正说明.docx',
            Stage.OPINION_CORRECTION
        )
        contract.refresh_from_db()

        result = execute_contract_action(
            contract, self.lawyer, 'review', contract.version,
            payload=ProcessRequest(
                action='review', version=contract.version,
                evidence_complete=True
            )
        )
        contract = result.contract
        self.assertEqual(contract.current_stage, Stage.FINAL_ARCHIVE)

        self._clear_records(contract)

        # 复核负责人退回补正
        result = execute_contract_action(
            contract, self.leader, 'return', contract.version,
            payload=ProcessRequest(
                action='return', version=contract.version,
                remarks='需要补充材料', correction_content='请补充财务数据'
            )
        )

        self.assertTrue(result.success, f'退回失败: {result.error_message}')
        contract = result.contract

        self.assertEqual(contract.status, Status.ASSIGNED)
        self.assertEqual(contract.current_stage, Stage.OPINION_CORRECTION)

        # 验证记录
        self.assertEqual(ProcessingRecord.objects.filter(contract=contract).count(), 1)
        record = ProcessingRecord.objects.filter(contract=contract).first()
        self.assertEqual(record.action, '退回')
        self.assertIsNotNone(record.correction_content)

    def test_evidence_type_by_stage_validation(self):
        """证据类型与阶段不匹配应该被拦截（通过validate_all间接验证）"""
        contract = self.contract

        # 当前阶段是合同审查，上传归档凭证应该被认为是不匹配的
        # 这里验证 STAGE_EVIDENCE_REQUIREMENTS 配置
        from ..permissions import STAGE_EVIDENCE_REQUIREMENTS

        review_config = STAGE_EVIDENCE_REQUIREMENTS.get(Stage.CONTRACT_REVIEW, {})
        required_types = review_config.get('required_types', set())

        self.assertIn(EvidenceType.CONTRACT_DOCUMENT, required_types)
        self.assertIn(EvidenceType.REVIEW_OPINION, required_types)
        self.assertNotIn(EvidenceType.FINAL_VERSION, required_types)

        correction_config = STAGE_EVIDENCE_REQUIREMENTS.get(Stage.OPINION_CORRECTION, {})
        correction_types = correction_config.get('required_types', set())

        self.assertIn(EvidenceType.REVIEW_OPINION, correction_types)
        self.assertIn(EvidenceType.CORRECTION_NOTE, correction_types)
        self.assertNotIn(EvidenceType.CONTRACT_DOCUMENT, correction_types)

        archive_config = STAGE_EVIDENCE_REQUIREMENTS.get(Stage.FINAL_ARCHIVE, {})
        archive_types = archive_config.get('required_types', set())

        self.assertIn(EvidenceType.FINAL_VERSION, archive_types)
        self.assertIn(EvidenceType.ARCHIVE_PROOF, archive_types)
        self.assertNotIn(EvidenceType.CONTRACT_DOCUMENT, archive_types)

    def test_audit_note_creation_on_key_actions(self):
        """关键动作应该自动创建审计备注"""
        contract = self.contract

        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.CONTRACT_DOCUMENT, '合同文本.pdf',
            Stage.CONTRACT_REVIEW
        )
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.REVIEW_OPINION, '审查意见.pdf',
            Stage.CONTRACT_REVIEW
        )
        contract.refresh_from_db()

        # 分派应该创建审计备注
        result = execute_contract_action(
            contract, self.registrar, 'assign', contract.version,
            payload=ProcessRequest(
                action='assign', version=contract.version,
                remarks='测试分派备注'
            ),
            assignee=self.lawyer
        )
        contract = result.contract

        assign_note = AuditNote.objects.filter(
            contract=contract, note_type='分派'
        ).first()
        self.assertIsNotNone(assign_note)
        self.assertIn('分派', assign_note.content)
        self.assertIn('待分派', assign_note.content)
        self.assertIn('已转办', assign_note.content)

        # 推进到审核
        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.REVIEW_OPINION, '律师意见.pdf',
            Stage.OPINION_CORRECTION
        )
        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.CORRECTION_NOTE, '补正说明.docx',
            Stage.OPINION_CORRECTION
        )
        contract.refresh_from_db()

        AuditNote.objects.filter(contract=contract).delete()

        # 审核应该创建审计备注
        result = execute_contract_action(
            contract, self.lawyer, 'review', contract.version,
            payload=ProcessRequest(
                action='review', version=contract.version,
                remarks='测试审核备注', evidence_complete=True
            )
        )
        contract = result.contract

        review_note = AuditNote.objects.filter(
            contract=contract, note_type='审核通过'
        ).first()
        self.assertIsNotNone(review_note)
        self.assertIn('审核通过', review_note.content)

        # 上传归档证据并归档
        self._upload_evidence(
            contract, self.leader,
            EvidenceType.FINAL_VERSION, '最终版.pdf',
            Stage.FINAL_ARCHIVE
        )
        self._upload_evidence(
            contract, self.leader,
            EvidenceType.ARCHIVE_PROOF, '归档凭证.pdf',
            Stage.FINAL_ARCHIVE
        )
        contract.refresh_from_db()

        AuditNote.objects.filter(contract=contract).delete()

        # 归档应该创建审计备注
        result = execute_contract_action(
            contract, self.leader, 'archive', contract.version,
            payload=ProcessRequest(
                action='archive', version=contract.version,
                remarks='测试归档备注', evidence_complete=True
            )
        )
        contract = result.contract

        archive_note = AuditNote.objects.filter(
            contract=contract, note_type='归档'
        ).first()
        self.assertIsNotNone(archive_note)
        self.assertIn('归档', archive_note.content)

    def test_exception_log_on_failure(self):
        """失败操作应该创建异常日志"""
        contract = self.contract

        # 越权操作应该创建异常日志
        result = execute_contract_action(
            contract, self.lawyer, 'assign', contract.version,
            payload=ProcessRequest(action='assign', version=contract.version),
            assignee=self.leader
        )
        self.assertFalse(result.success)

        perm_exc = ExceptionLog.objects.filter(
            contract=contract, exception_type='PERMISSION_PROCESS'
        ).first()
        self.assertIsNotNone(perm_exc)
        self.assertEqual(perm_exc.error_code, ErrorCode.PERMISSION_DENIED)
        self.assertEqual(perm_exc.operator, self.lawyer)

        # 版本冲突应该创建异常日志
        ExceptionLog.objects.filter(contract=contract).delete()

        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.CONTRACT_DOCUMENT, '合同文本.pdf',
            Stage.CONTRACT_REVIEW
        )
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.REVIEW_OPINION, '审查意见.pdf',
            Stage.CONTRACT_REVIEW
        )
        contract.refresh_from_db()

        result = execute_contract_action(
            contract, self.registrar, 'assign', 0,
            payload=ProcessRequest(action='assign', version=0),
            assignee=self.lawyer
        )
        self.assertFalse(result.success)

        version_exc = ExceptionLog.objects.filter(
            contract=contract, exception_type=ErrorCode.VERSION_CONFLICT
        ).first()
        self.assertIsNotNone(version_exc)

    def test_review_does_not_require_archive_evidence(self):
        """审核通过不要求定稿归档证据完整"""
        contract = self.contract

        # 推进到意见补正阶段并完成证据
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.CONTRACT_DOCUMENT, '合同文本.pdf',
            Stage.CONTRACT_REVIEW
        )
        self._upload_evidence(
            contract, self.registrar,
            EvidenceType.REVIEW_OPINION, '审查意见.pdf',
            Stage.CONTRACT_REVIEW
        )
        contract.refresh_from_db()

        result = execute_contract_action(
            contract, self.registrar, 'assign', contract.version,
            payload=ProcessRequest(action='assign', version=contract.version),
            assignee=self.lawyer
        )
        contract = result.contract

        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.REVIEW_OPINION, '律师意见.pdf',
            Stage.OPINION_CORRECTION
        )
        self._upload_evidence(
            contract, self.lawyer,
            EvidenceType.CORRECTION_NOTE, '补正说明.docx',
            Stage.OPINION_CORRECTION
        )
        contract.refresh_from_db()
        self.assertTrue(contract.correction_complete)
        self.assertFalse(contract.archive_evidence_complete)

        # 审核通过（应该成功，虽然定稿归档证据不完整）
        result = execute_contract_action(
            contract, self.lawyer, 'review', contract.version,
            payload=ProcessRequest(
                action='review', version=contract.version,
                remarks='审核通过', evidence_complete=True
            )
        )

        self.assertTrue(result.success,
                        f'审核通过失败（不应该要求定稿归档证据）: {result.error_message}')
        contract = result.contract

        self.assertEqual(contract.current_stage, Stage.FINAL_ARCHIVE)
        self.assertFalse(contract.archive_evidence_complete,
                         '刚进入定稿归档阶段，证据不应该完整')
