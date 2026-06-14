from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta

from app.models import User, Role, RecordStatus, ScheduleRecord, Attachment, ProcessingRecord, AuditNote, ExceptionReason


ROLE_NAMES = {r.value: r.label for r in Role}
STATUS_NAMES = {s.value: s.label for s in RecordStatus}


class Command(BaseCommand):
    help = 'Seed sample data for the scheduling system'

    def handle(self, *args, **options):
        self.stdout.write('Seeding sample data...')

        users = self._seed_users()
        self._seed_records(users)

        self.stdout.write(self.style.SUCCESS('Sample data seeded successfully!'))

    def _seed_users(self):
        users_data = [
            {'username': 'store_mgr_01', 'real_name': '张店长', 'role': Role.STORE_MANAGER},
            {'username': 'registrar_01', 'real_name': '李登记员', 'role': Role.REGISTRAR},
            {'username': 'supervisor_01', 'real_name': '王主管', 'role': Role.SUPERVISOR},
            {'username': 'ops_super_01', 'real_name': '赵督导', 'role': Role.OPERATIONS_SUPERVISOR},
            {'username': 'reviewer_01', 'real_name': '钱复核', 'role': Role.REVIEWER},
            {'username': 'hq_ops_01', 'real_name': '孙运营', 'role': Role.HEADQUARTERS_OPS},
        ]

        users = {}
        for ud in users_data:
            user, created = User.objects.get_or_create(
                username=ud['username'],
                defaults=ud
            )
            if not created:
                for key, val in ud.items():
                    setattr(user, key, val)
                user.save()
            users[ud['role']] = user
            self.stdout.write(f'  User: {user.real_name} ({user.username}) - {ROLE_NAMES[user.role]}')

        return users

    def _add_processing_record(self, record, action, action_name, user, from_status, to_status, opinion='', remark=''):
        ProcessingRecord.objects.create(
            record=record,
            action=action,
            action_name=action_name,
            operator=user.username,
            operator_name=user.real_name,
            operator_role=user.role,
            operator_role_name=ROLE_NAMES.get(user.role, user.role),
            from_status=from_status,
            to_status=to_status,
            opinion=opinion,
            remark=remark,
        )

    def _add_audit_note(self, record, note_type, content, user):
        AuditNote.objects.create(
            record=record,
            note_type=note_type,
            content=content,
            operator=user.username,
            operator_name=user.real_name,
        )

    def _add_exception_reason(self, record, reason_type, reason, user):
        ExceptionReason.objects.create(
            record=record,
            reason_type=reason_type,
            reason=reason,
            reported_by=user.username,
            reported_by_name=user.real_name,
        )

    def _seed_records(self, users):
        store_mgr = users[Role.STORE_MANAGER]
        registrar = users[Role.REGISTRAR]
        supervisor = users[Role.SUPERVISOR]
        ops_super = users[Role.OPERATIONS_SUPERVISOR]
        reviewer = users[Role.REVIEWER]
        hq_ops = users[Role.HEADQUARTERS_OPS]

        now = timezone.now()
        deadline_days = 3

        records_data = [
            {
                'record_no': 'PB2026060001',
                'store_name': '便利店-朝阳路店',
                'schedule_month': '2026-06',
                'status': RecordStatus.DRAFT,
                'shift_count': 0,
                'shift_evidence': '',
                'attendance_count': 0,
                'attendance_evidence': '',
                'created_by': store_mgr,
                'current_handler': store_mgr,
                'deadline_offset': 2,
                'scenario': '草稿-待提交',
            },
            {
                'record_no': 'PB2026060002',
                'store_name': '便利店-建国门店',
                'schedule_month': '2026-06',
                'status': RecordStatus.PENDING_CONFIRM,
                'shift_count': 30,
                'shift_evidence': '朝阳店6月排班表.xlsx',
                'attendance_count': 28,
                'attendance_evidence': '考勤系统导出6月.pdf',
                'created_by': registrar,
                'current_handler': supervisor,
                'deadline_offset': 2,
                'scenario': '待确认-正常流转',
                'last_opinion': '排班已登记完成，请审核主管确认',
                'last_operator': registrar,
            },
            {
                'record_no': 'PB2026060003',
                'store_name': '便利店-中关村店',
                'schedule_month': '2026-06',
                'status': RecordStatus.EXCEPTION,
                'shift_count': 25,
                'shift_evidence': '中关村店6月排班初稿.xlsx',
                'attendance_count': 0,
                'attendance_evidence': '',
                'created_by': registrar,
                'current_handler': registrar,
                'deadline_offset': 1,
                'scenario': '异常-缺考勤材料',
                'last_opinion': '考勤确认证据缺失，请补正后重新提交',
                'last_operator': supervisor,
                'exception_reason': ('考勤缺失', '考勤确认数量和证据均缺失，需补录'),
                'exception_by': supervisor,
            },
            {
                'record_no': 'PB2026060004',
                'store_name': '便利店-国贸店',
                'schedule_month': '2026-06',
                'status': RecordStatus.PENDING_REVIEW,
                'shift_count': 35,
                'shift_evidence': '国贸店6月排班表.xlsx',
                'attendance_count': 33,
                'attendance_evidence': '国贸店6月考勤确认单.pdf',
                'created_by': registrar,
                'current_handler': reviewer,
                'deadline_offset': 3,
                'scenario': '待审核-主管审核通过待复核',
                'last_opinion': '主管审核通过，提交复核',
                'last_operator': supervisor,
            },
            {
                'record_no': 'PB2026060005',
                'store_name': '便利店-西单店',
                'schedule_month': '2026-06',
                'status': RecordStatus.RECHECKED,
                'shift_count': 28,
                'shift_evidence': '西单店6月排班表v2.xlsx',
                'attendance_count': 26,
                'attendance_evidence': '西单店6月考勤补录.pdf',
                'created_by': registrar,
                'current_handler': hq_ops,
                'deadline_offset': 2,
                'scenario': '已复查-督导推进待归档',
                'last_opinion': '异常已补正，复查通过',
                'last_operator': ops_super,
                'exception_resolved': True,
            },
            {
                'record_no': 'PB2026060006',
                'store_name': '便利店-王府井店',
                'schedule_month': '2026-06',
                'status': RecordStatus.ARCHIVED,
                'shift_count': 32,
                'shift_evidence': '王府井店6月排班表.xlsx',
                'attendance_count': 30,
                'attendance_evidence': '王府井店6月考勤确认.pdf',
                'created_by': registrar,
                'current_handler': None,
                'deadline_offset': -1,
                'scenario': '已归档-正常完成',
                'last_opinion': '复核通过，归档',
                'last_operator': reviewer,
            },
            {
                'record_no': 'PB2026060007',
                'store_name': '便利店-通州店',
                'schedule_month': '2026-06',
                'status': RecordStatus.EXCEPTION,
                'shift_count': 20,
                'shift_evidence': '通州店排班部分.xlsx',
                'attendance_count': 18,
                'attendance_evidence': '部分考勤记录.pdf',
                'created_by': registrar,
                'current_handler': ops_super,
                'deadline_offset': -2,
                'scenario': '异常-超期未处理',
                'last_opinion': '班次和考勤数据均不完整，需补正',
                'last_operator': supervisor,
                'exception_reason': ('资料不全', '排班和考勤证据均不完整，逾期未补正'),
                'exception_by': supervisor,
            },
            {
                'record_no': 'PB2026060008',
                'store_name': '便利店-望京店',
                'schedule_month': '2026-06',
                'status': RecordStatus.PENDING_CONFIRM,
                'shift_count': 22,
                'shift_evidence': '望京店6月排班.xlsx',
                'attendance_count': 0,
                'attendance_evidence': '',
                'created_by': registrar,
                'current_handler': supervisor,
                'deadline_offset': -1,
                'scenario': '待确认-超期且缺材料',
                'last_opinion': '提交审核',
                'last_operator': registrar,
            },
            {
                'record_no': 'PB2026060009',
                'store_name': '便利店-东直门站店',
                'schedule_month': '2026-06',
                'status': RecordStatus.PENDING_REVIEW,
                'shift_count': 26,
                'shift_evidence': '东直门店排班.xlsx',
                'attendance_count': 24,
                'attendance_evidence': '东直门店考勤.pdf',
                'created_by': registrar,
                'current_handler': reviewer,
                'deadline_offset': 0,
                'scenario': '待复核-临期预警',
                'last_opinion': '主管审核通过',
                'last_operator': supervisor,
            },
            {
                'record_no': 'PB2026060010',
                'store_name': '便利店-五道口店',
                'schedule_month': '2026-06',
                'status': RecordStatus.RECHECKED,
                'shift_count': 29,
                'shift_evidence': '五道口店排班补正.xlsx',
                'attendance_count': 27,
                'attendance_evidence': '五道口店考勤补录.pdf',
                'created_by': registrar,
                'current_handler': reviewer,
                'deadline_offset': 1,
                'scenario': '已复查-临期待复核归档',
                'last_opinion': '补正完成，复查通过',
                'last_operator': ops_super,
                'exception_resolved': True,
            },
        ]

        for rd in records_data:
            record, created = ScheduleRecord.objects.get_or_create(
                record_no=rd['record_no'],
                defaults={
                    'store_name': rd['store_name'],
                    'schedule_month': rd['schedule_month'],
                    'status': rd['status'],
                    'shift_count': rd['shift_count'],
                    'shift_evidence': rd['shift_evidence'],
                    'attendance_count': rd['attendance_count'],
                    'attendance_evidence': rd['attendance_evidence'],
                    'created_by': rd['created_by'].username,
                    'created_by_name': rd['created_by'].real_name,
                    'version': 1,
                }
            )

            if created:
                record.deadline = now + timedelta(days=rd['deadline_offset'])
                if rd.get('current_handler'):
                    record.current_handler = rd['current_handler'].username
                    record.current_handler_name = rd['current_handler'].real_name
                if rd.get('last_opinion'):
                    record.last_opinion = rd['last_opinion']
                if rd.get('last_operator'):
                    record.last_operator = rd['last_operator'].username
                    record.last_operator_name = rd['last_operator'].real_name
                record.save()

                self._add_processing_record(
                    record, 'create', '创建', rd['created_by'],
                    '', RecordStatus.DRAFT, '', '店长建单'
                )
                self._add_audit_note(record, 'create', f'由{rd["created_by"].real_name}创建排班记录', rd['created_by'])

                if rd['status'] == RecordStatus.PENDING_CONFIRM:
                    record.status = RecordStatus.DRAFT
                    record.version = 1
                    record.save()
                    self._add_processing_record(
                        record, 'submit', '提交', registrar,
                        RecordStatus.DRAFT, RecordStatus.PENDING_CONFIRM,
                        '排班登记完成，提交确认', ''
                    )
                    record.status = RecordStatus.PENDING_CONFIRM
                    record.version = 2
                    record.save()
                    self._add_audit_note(record, 'status_change', f'状态从草稿变为待确认', registrar)

                elif rd['status'] == RecordStatus.PENDING_REVIEW:
                    record.status = RecordStatus.DRAFT
                    record.version = 1
                    record.save()
                    self._add_processing_record(
                        record, 'submit', '提交', registrar,
                        RecordStatus.DRAFT, RecordStatus.PENDING_CONFIRM,
                        '排班登记完成，提交确认', ''
                    )
                    record.status = RecordStatus.PENDING_CONFIRM
                    record.current_handler = supervisor.username
                    record.current_handler_name = supervisor.real_name
                    record.version = 2
                    record.save()
                    self._add_processing_record(
                        record, 'submit', '审核通过', supervisor,
                        RecordStatus.PENDING_CONFIRM, RecordStatus.PENDING_REVIEW,
                        '审核通过，提交复核', ''
                    )
                    record.status = RecordStatus.PENDING_REVIEW
                    record.current_handler = reviewer.username
                    record.current_handler_name = reviewer.real_name
                    record.version = 3
                    record.save()
                    self._add_audit_note(record, 'status_change', f'状态从待确认变为待审核', supervisor)

                elif rd['status'] == RecordStatus.EXCEPTION:
                    record.status = RecordStatus.DRAFT
                    record.version = 1
                    record.save()
                    self._add_processing_record(
                        record, 'submit', '提交', registrar,
                        RecordStatus.DRAFT, RecordStatus.PENDING_CONFIRM,
                        '提交审核', ''
                    )
                    record.status = RecordStatus.PENDING_CONFIRM
                    record.current_handler = supervisor.username
                    record.current_handler_name = supervisor.real_name
                    record.version = 2
                    record.save()
                    if rd.get('exception_reason'):
                        reason_type, reason = rd['exception_reason']
                        ex_by = rd.get('exception_by', supervisor)
                        self._add_processing_record(
                            record, 'return', '退回', ex_by,
                            RecordStatus.PENDING_CONFIRM, RecordStatus.EXCEPTION,
                            reason, f'异常类型：{reason_type}'
                        )
                        self._add_exception_reason(record, reason_type, reason, ex_by)
                        self._add_audit_note(record, 'status_change', f'状态从待确认变为异常，原因：{reason}', ex_by)
                        self._add_audit_note(record, 'exception', f'异常原因：{reason_type} - {reason}', ex_by)
                    record.status = RecordStatus.EXCEPTION
                    record.current_handler = registrar.username
                    record.current_handler_name = registrar.real_name
                    record.last_opinion = rd.get('last_opinion', '')
                    if rd.get('last_operator'):
                        record.last_operator = rd['last_operator'].username
                        record.last_operator_name = rd['last_operator'].real_name
                    record.version = 3
                    record.save()

                elif rd['status'] == RecordStatus.RECHECKED:
                    record.status = RecordStatus.DRAFT
                    record.version = 1
                    record.save()
                    self._add_processing_record(
                        record, 'submit', '提交', registrar,
                        RecordStatus.DRAFT, RecordStatus.PENDING_CONFIRM,
                        '提交审核', ''
                    )
                    record.status = RecordStatus.PENDING_CONFIRM
                    record.current_handler = supervisor.username
                    record.current_handler_name = supervisor.real_name
                    record.version = 2
                    record.save()
                    self._add_processing_record(
                        record, 'return', '退回', supervisor,
                        RecordStatus.PENDING_CONFIRM, RecordStatus.EXCEPTION,
                        '资料不完整，请补正', '异常类型：资料不全'
                    )
                    self._add_exception_reason(record, '资料不全', '资料不完整，请补正', supervisor)
                    self._add_audit_note(record, 'status_change', '状态从待确认变为异常', supervisor)
                    record.status = RecordStatus.EXCEPTION
                    record.current_handler = registrar.username
                    record.current_handler_name = registrar.real_name
                    record.version = 3
                    record.save()
                    self._add_processing_record(
                        record, 'recheck', '复查', ops_super,
                        RecordStatus.EXCEPTION, RecordStatus.RECHECKED,
                        '补正完成，复查通过', '营运督导推进'
                    )
                    self._add_audit_note(record, 'status_change', '状态从异常变为已复查', ops_super)
                    self._add_audit_note(record, 'recheck', '营运督导推进复查完成', ops_super)
                    for er in record.exception_reasons.all():
                        er.is_resolved = True
                        er.resolved_at = now + timedelta(days=rd['deadline_offset'] - 1)
                        er.save()
                    record.status = RecordStatus.RECHECKED
                    if rd.get('current_handler'):
                        record.current_handler = rd['current_handler'].username
                        record.current_handler_name = rd['current_handler'].real_name
                    record.last_opinion = rd.get('last_opinion', '')
                    if rd.get('last_operator'):
                        record.last_operator = rd['last_operator'].username
                        record.last_operator_name = rd['last_operator'].real_name
                    record.version = 4
                    record.save()

                elif rd['status'] == RecordStatus.ARCHIVED:
                    record.status = RecordStatus.DRAFT
                    record.version = 1
                    record.save()
                    self._add_processing_record(
                        record, 'submit', '提交', registrar,
                        RecordStatus.DRAFT, RecordStatus.PENDING_CONFIRM,
                        '提交审核', ''
                    )
                    record.status = RecordStatus.PENDING_CONFIRM
                    record.current_handler = supervisor.username
                    record.current_handler_name = supervisor.real_name
                    record.version = 2
                    record.save()
                    self._add_processing_record(
                        record, 'submit', '审核通过', supervisor,
                        RecordStatus.PENDING_CONFIRM, RecordStatus.PENDING_REVIEW,
                        '审核通过，提交复核', ''
                    )
                    record.status = RecordStatus.PENDING_REVIEW
                    record.current_handler = reviewer.username
                    record.current_handler_name = reviewer.real_name
                    record.version = 3
                    record.save()
                    self._add_processing_record(
                        record, 'archive', '归档', reviewer,
                        RecordStatus.PENDING_REVIEW, RecordStatus.ARCHIVED,
                        '复核通过，归档', '总部运营复核归档'
                    )
                    self._add_audit_note(record, 'status_change', '状态从待审核变为已归档', reviewer)
                    record.status = RecordStatus.ARCHIVED
                    record.current_handler = ''
                    record.current_handler_name = ''
                    record.last_opinion = rd.get('last_opinion', '')
                    if rd.get('last_operator'):
                        record.last_operator = rd['last_operator'].username
                        record.last_operator_name = rd['last_operator'].real_name
                    record.version = 4
                    record.save()

                if rd['shift_evidence']:
                    Attachment.objects.create(
                        record=record,
                        file_name=rd['shift_evidence'],
                        file_type='xlsx' if '.xlsx' in rd['shift_evidence'] else 'pdf',
                        file_url=f'/files/{record.record_no}/shift/{rd["shift_evidence"]}',
                        uploaded_by=registrar.username,
                        uploaded_by_name=registrar.real_name,
                        category='shift',
                    )
                if rd['attendance_evidence']:
                    Attachment.objects.create(
                        record=record,
                        file_name=rd['attendance_evidence'],
                        file_type='pdf' if '.pdf' in rd['attendance_evidence'] else 'xlsx',
                        file_url=f'/files/{record.record_no}/attendance/{rd["attendance_evidence"]}',
                        uploaded_by=registrar.username,
                        uploaded_by_name=registrar.real_name,
                        category='attendance',
                    )

            self.stdout.write(f'  Record: {record.record_no} - {record.store_name} - {STATUS_NAMES[record.status]} ({rd["scenario"]})')
