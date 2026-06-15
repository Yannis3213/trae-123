from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta
from decimal import Decimal

from apps.contract.models import (
    User, Role, ContractReview, Status, Stage,
    Attachment, EvidenceType, ProcessingRecord
)
from apps.contract.auth import get_password_hash
from apps.contract.validators import update_evidence_flags


class Command(BaseCommand):
    help = '创建演示账号和四类合同审查单种子数据'

    def handle(self, *args, **options):
        self.stdout.write('开始创建种子数据...')

        users = self.create_users()
        self.create_contracts(users)

        self.stdout.write(self.style.SUCCESS('种子数据创建完成！'))

    def create_users(self):
        users_data = [
            {'username': 'case_assistant', 'role': Role.CASE_ASSISTANT, 'name': '案件助理-张明'},
            {'username': 'contract_registrar', 'role': Role.CONTRACT_REGISTRAR, 'name': '合同审查登记员-李华'},
            {'username': 'review_supervisor', 'role': Role.REVIEW_SUPERVISOR, 'name': '合同审查审核主管-王芳'},
            {'username': 'lawyer', 'role': Role.LAWYER, 'name': '承办律师-刘强'},
            {'username': 'director', 'role': Role.DIRECTOR, 'name': '律所主任-赵敏'},
            {'username': 'review_leader', 'role': Role.REVIEW_LEADER, 'name': '法务服务中心复核负责人-孙伟'},
        ]

        users = {}
        for data in users_data:
            user, created = User.objects.get_or_create(
                username=data['username'],
                defaults={
                    'role': data['role'],
                    'first_name': data['name'].split('-')[1] if '-' in data['name'] else data['name'],
                    'password': get_password_hash('123456'),
                    'is_active': True,
                    'is_staff': True,
                    'department': '法务服务中心',
                }
            )
            if not created:
                user.set_password('123456')
                user.role = data['role']
                user.save()
            users[data['role']] = user
            self.stdout.write(f'  用户: {data["name"]} (账号: {data["username"]}, 密码: 123456)')

        return users

    def create_contracts(self, users):
        now = timezone.now()

        contracts_data = [
            {
                'type': 'normal',
                'name': '【正常流转】软件开发服务合同',
                'contract_no': 'HT-2026-06-001',
                'party_a': '科技创新有限公司',
                'party_b': '智慧法务服务有限公司',
                'amount': Decimal('500000.00'),
                'status': Status.PENDING_ASSIGN,
                'stage': Stage.CONTRACT_REVIEW,
                'created_by': users[Role.CONTRACT_REGISTRAR],
                'current_handler': users[Role.CONTRACT_REGISTRAR],
                'deadline': now + timedelta(days=15),
                'has_evidence': True,
                'description': '正常流转单据，所有证据齐全，可以完整走完合同审查->意见补正->定稿归档流程'
            },
            {
                'type': 'missing_evidence',
                'name': '【缺材料】年度法律顾问服务合同',
                'contract_no': 'HT-2026-06-002',
                'party_a': '恒信地产集团',
                'party_b': '智慧法务服务有限公司',
                'amount': Decimal('1200000.00'),
                'status': Status.ASSIGNED,
                'stage': Stage.OPINION_CORRECTION,
                'created_by': users[Role.CONTRACT_REGISTRAR],
                'current_handler': users[Role.LAWYER],
                'assigned_to': users[Role.LAWYER],
                'deadline': now + timedelta(days=7),
                'has_evidence': False,
                'description': '缺材料单据，缺少审查意见和补正说明，推进时会报错拦截'
            },
            {
                'type': 'overdue',
                'name': '【超时逾期】设备采购框架合同',
                'contract_no': 'HT-2026-06-003',
                'party_a': '新华机械设备制造公司',
                'party_b': '智慧法务服务有限公司',
                'amount': Decimal('2800000.00'),
                'status': Status.ASSIGNED,
                'stage': Stage.OPINION_CORRECTION,
                'created_by': users[Role.CONTRACT_REGISTRAR],
                'current_handler': users[Role.LAWYER],
                'assigned_to': users[Role.LAWYER],
                'deadline': now - timedelta(days=3),
                'has_evidence': True,
                'description': '超时逾期单据，已过截止时间，非退回操作会被拦截'
            },
            {
                'type': 'status_conflict',
                'name': '【状态冲突】战略合作框架协议',
                'contract_no': 'HT-2026-06-004',
                'party_a': '远景投资控股集团',
                'party_b': '智慧法务服务有限公司',
                'amount': Decimal('10000000.00'),
                'status': Status.REVIEWED,
                'stage': Stage.FINAL_ARCHIVE,
                'created_by': users[Role.CONTRACT_REGISTRAR],
                'current_handler': users[Role.REVIEW_LEADER],
                'assigned_to': users[Role.REVIEW_LEADER],
                'deadline': now + timedelta(days=5),
                'has_evidence': False,
                'description': '状态冲突单据，已进入定稿归档但证据不完整，尝试推进或用低版本提交会被拦截'
            },
        ]

        for data in contracts_data:
            contract, created = ContractReview.objects.get_or_create(
                contract_no=data['contract_no'],
                defaults={
                    'contract_name': data['name'],
                    'party_a': data['party_a'],
                    'party_b': data['party_b'],
                    'amount': data['amount'],
                    'status': data['status'],
                    'current_stage': data['stage'],
                    'created_by': data['created_by'],
                    'current_handler': data['current_handler'],
                    'assigned_to': data.get('assigned_to'),
                    'deadline': data['deadline'],
                    'stage_deadline': data['deadline'] - timedelta(days=2) if data.get('assigned_to') else None,
                    'contract_type': self._get_contract_type(data['name']),
                    'remarks': data['description'],
                }
            )

            if created:
                self.stdout.write(f'  合同: {data["contract_no"]} - {data["name"]}')
                self._create_attachments(contract, users, data)
                self._create_records(contract, users, data)
                update_evidence_flags(contract)
            else:
                self.stdout.write(f'  合同已存在，跳过: {data["contract_no"]}')

    def _get_contract_type(self, name):
        if '软件开发' in name:
            return '技术服务合同'
        elif '法律顾问' in name:
            return '法律服务合同'
        elif '采购' in name:
            return '采购合同'
        elif '战略' in name or '框架' in name:
            return '框架协议'
        return '其他合同'

    def _create_attachments(self, contract, users, data):
        evidence_map = {
            Stage.CONTRACT_REVIEW: [
                (EvidenceType.CONTRACT_DOCUMENT, f'{contract.contract_no}_合同文本.pdf'),
                (EvidenceType.REVIEW_OPINION, f'{contract.contract_no}_审查意见.pdf'),
            ],
            Stage.OPINION_CORRECTION: [
                (EvidenceType.CORRECTION_NOTE, f'{contract.contract_no}_补正说明.pdf'),
                (EvidenceType.REVIEW_OPINION, f'{contract.contract_no}_补充审查意见.pdf'),
            ],
            Stage.FINAL_ARCHIVE: [
                (EvidenceType.FINAL_VERSION, f'{contract.contract_no}_定稿版本.pdf'),
                (EvidenceType.ARCHIVE_PROOF, f'{contract.contract_no}_归档凭证.pdf'),
            ],
        }

        uploader_by_stage = {
            Stage.CONTRACT_REVIEW: users[Role.CASE_ASSISTANT],
            Stage.OPINION_CORRECTION: users[Role.CONTRACT_REGISTRAR],
            Stage.FINAL_ARCHIVE: users[Role.REVIEW_SUPERVISOR],
        }

        if data['type'] == 'normal':
            stages_to_upload = [Stage.CONTRACT_REVIEW]
        elif data['type'] == 'missing_evidence':
            stages_to_upload = [Stage.CONTRACT_REVIEW]
        elif data['type'] == 'overdue':
            stages_to_upload = [Stage.CONTRACT_REVIEW, Stage.OPINION_CORRECTION]
        elif data['type'] == 'status_conflict':
            stages_to_upload = [Stage.CONTRACT_REVIEW, Stage.OPINION_CORRECTION]
        else:
            stages_to_upload = [Stage.CONTRACT_REVIEW]

        if data['type'] == 'missing_evidence':
            Attachment.objects.create(
                contract=contract,
                evidence_type=EvidenceType.CONTRACT_DOCUMENT,
                file_name=f'{contract.contract_no}_合同文本.pdf',
                file_path=f'/uploads/{contract.contract_no}/合同文本.pdf',
                file_size=102400,
                uploaded_by=uploader_by_stage[Stage.CONTRACT_REVIEW],
                stage=Stage.CONTRACT_REVIEW,
                description='合同正本扫描件'
            )
        else:
            for stage in stages_to_upload:
                uploader = uploader_by_stage.get(stage, users[Role.CONTRACT_REGISTRAR])
                for ev_type, filename in evidence_map.get(stage, []):
                    Attachment.objects.create(
                        contract=contract,
                        evidence_type=ev_type,
                        file_name=filename,
                        file_path=f'/uploads/{contract.contract_no}/{filename}',
                        file_size=102400,
                        uploaded_by=uploader,
                        stage=stage,
                        description=f'{dict(EvidenceType.choices).get(ev_type, ev_type)}'
                    )

    def _create_records(self, contract, users, data):
        now = timezone.now()

        ProcessingRecord.objects.create(
            contract=contract,
            operator=contract.created_by,
            operator_role=contract.created_by.role,
            action='创建合同审查单',
            to_status=Status.PENDING_ASSIGN,
            to_stage=Stage.CONTRACT_REVIEW,
            remarks='系统入口：法务服务中心-月底集中处理合同审查单系统',
            created_at=now - timedelta(hours=2)
        )

        if data['type'] in ['missing_evidence', 'overdue', 'status_conflict']:
            ProcessingRecord.objects.create(
                contract=contract,
                operator=users[Role.CONTRACT_REGISTRAR],
                operator_role=Role.CONTRACT_REGISTRAR,
                action='分派',
                from_status=Status.PENDING_ASSIGN,
                to_status=Status.ASSIGNED,
                from_stage=Stage.CONTRACT_REVIEW,
                to_stage=Stage.OPINION_CORRECTION,
                remarks=f'分派给 [{contract.assigned_to.username if contract.assigned_to else "承办律师"}] 处理',
                created_at=now - timedelta(hours=1)
            )

        if data['type'] == 'status_conflict':
            ProcessingRecord.objects.create(
                contract=contract,
                operator=users[Role.REVIEW_SUPERVISOR],
                operator_role=Role.REVIEW_SUPERVISOR,
                action='审核',
                from_status=Status.ASSIGNED,
                to_status=Status.REVIEWED,
                from_stage=Stage.OPINION_CORRECTION,
                to_stage=Stage.FINAL_ARCHIVE,
                remarks='审核通过，进入定稿归档阶段',
                created_at=now - timedelta(minutes=30)
            )
            ProcessingRecord.objects.create(
                contract=contract,
                operator=users[Role.REVIEW_LEADER],
                operator_role=Role.REVIEW_LEADER,
                action='退回补正',
                from_status=Status.REVIEWED,
                to_status=Status.ASSIGNED,
                from_stage=Stage.FINAL_ARCHIVE,
                to_stage=Stage.OPINION_CORRECTION,
                remarks='缺少定稿版本和归档凭证，请补正后重新提交',
                correction_content='1. 请上传双方签字盖章的最终版本\n2. 请提供归档审批单和交接记录',
                created_at=now - timedelta(minutes=15)
            )
            ProcessingRecord.objects.create(
                contract=contract,
                operator=users[Role.LAWYER],
                operator_role=Role.LAWYER,
                action='重新提交',
                from_status=Status.ASSIGNED,
                to_status=Status.REVIEWED,
                from_stage=Stage.OPINION_CORRECTION,
                to_stage=Stage.FINAL_ARCHIVE,
                remarks='已按要求修改，重新提请复核',
                created_at=now - timedelta(minutes=10)
            )
