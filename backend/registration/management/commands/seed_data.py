from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta
from registration.models import (
    User, UserRole, HouseholdRegistrationForm, FormStatus,
    WarningLevel, Evidence, OperationRecord, MonthlyQueue, BusinessType
)


class Command(BaseCommand):
    help = 'Seed demo data for 派出所-月底集中处理户籍办理单系统'

    def handle(self, *args, **options):
        self.stdout.write('开始创建演示账号...')
        self.create_demo_users()
        self.stdout.write('演示账号创建完成')

        self.stdout.write('开始创建演示办理单数据...')
        self.create_demo_forms()
        self.stdout.write('演示数据创建完成')

        self.stdout.write(self.style.SUCCESS('所有 seed 数据创建成功！'))

    def create_demo_users(self):
        users_data = [
            {
                'username': 'dispatcher',
                'password': 'police123',
                'role': UserRole.DISPATCHER,
                'employee_id': 'POL-001',
                'first_name': '张',
                'last_name': '接警',
                'phone': '13800138001',
            },
            {
                'username': 'registrar',
                'password': 'police123',
                'role': UserRole.REGISTRAR,
                'employee_id': 'POL-002',
                'first_name': '李',
                'last_name': '登记',
                'phone': '13800138002',
            },
            {
                'username': 'officer',
                'password': 'police123',
                'role': UserRole.OFFICER,
                'employee_id': 'POL-003',
                'first_name': '王',
                'last_name': '民警',
                'phone': '13800138003',
            },
            {
                'username': 'reviewer',
                'password': 'police123',
                'role': UserRole.REVIEWER,
                'employee_id': 'POL-004',
                'first_name': '赵',
                'last_name': '审核',
                'phone': '13800138004',
            },
            {
                'username': 'supervisor',
                'password': 'police123',
                'role': UserRole.SUPERVISOR,
                'employee_id': 'POL-005',
                'first_name': '刘',
                'last_name': '复核',
                'phone': '13800138005',
            },
        ]

        for data in users_data:
            if not User.objects.filter(username=data['username']).exists():
                user = User.objects.create_user(
                    username=data['username'],
                    password=data['password'],
                    role=data['role'],
                    employee_id=data['employee_id'],
                    first_name=data['first_name'],
                    last_name=data['last_name'],
                    phone=data['phone'],
                )
                self.stdout.write(f'  创建用户: {user.username} ({user.get_role_display()})')
            else:
                user = User.objects.get(username=data['username'])
                self.stdout.write(f'  用户已存在: {user.username} ({user.get_role_display()})')

    def create_demo_forms(self):
        dispatcher = User.objects.get(username='dispatcher')
        registrar = User.objects.get(username='registrar')
        officer = User.objects.get(username='officer')
        reviewer = User.objects.get(username='reviewer')
        supervisor = User.objects.get(username='supervisor')

        now = timezone.now()
        current_month = now.strftime('%Y-%m')

        demo_forms = [
            {
                'form_no': f'HJ{now.strftime("%Y%m")}0001',
                'applicant_name': '张三',
                'applicant_id_card': '110101199001011234',
                'applicant_phone': '13900139001',
                'applicant_address': '北京市朝阳区建国路88号',
                'business_type': BusinessType.NEW_REGISTRATION,
                'description': '新生婴儿入户申请，为新生儿张三办理户口登记',
                'status': FormStatus.CLOSED,
                'registrar': registrar,
                'reviewer': reviewer,
                'supervisor': supervisor,
                'current_owner': None,
                'warning_level': WarningLevel.NORMAL,
                'exception_reason': '',
                'correction_notes': '',
                'created_at': now - timedelta(days=20),
                'closed_at': now - timedelta(days=5),
                'deadline': now - timedelta(days=3),
                'evidences': [
                    ('birth_cert', '出生医学证明', '编号：202411001的出生证明'),
                    ('id_card', '父母身份证', '父母双方身份证复印件'),
                    ('household_book', '父母户口簿', '父母双方户口簿原件核验'),
                    ('marriage_cert', '父母结婚证', '父母结婚证复印件'),
                ],
                'queue': {
                    'responsible_person': supervisor,
                    'position': 1,
                    'deadline': now - timedelta(days=3),
                },
                'records': [
                    (dispatcher, '创建办理单', None, FormStatus.PENDING_ASSIGNMENT, '接警员接收到新生入户申请材料'),
                    (registrar, '状态变更', FormStatus.PENDING_ASSIGNMENT, FormStatus.PROCESSING, '登记员接收办理单，开始处理'),
                    (registrar, '添加证据材料', None, None, '添加出生医学证明、父母身份证等材料'),
                    (officer, '状态变更', FormStatus.PROCESSING, FormStatus.PENDING_REVIEW, '民警审核通过，提交负责人复核'),
                    (supervisor, '状态变更', FormStatus.PENDING_REVIEW, FormStatus.CLOSED, '复核通过，顺利办结归档'),
                ],
                'demo_type': '顺利办结',
            },
            {
                'form_no': f'HJ{now.strftime("%Y%m")}0002',
                'applicant_name': '李四',
                'applicant_id_card': '110101199202022345',
                'applicant_phone': '13900139002',
                'applicant_address': '北京市海淀区中关村大街1号',
                'business_type': BusinessType.MIGRATION,
                'description': '市内户口迁移，由朝阳区迁至海淀区',
                'status': FormStatus.MISSING_MATERIALS,
                'registrar': registrar,
                'reviewer': reviewer,
                'supervisor': None,
                'current_owner': registrar,
                'warning_level': WarningLevel.WARNING,
                'exception_reason': '缺少房产证明原件核验，当前仅提供复印件，无法确认房产真实性',
                'correction_notes': '请补充房产证明原件进行核验',
                'created_at': now - timedelta(days=10),
                'closed_at': None,
                'deadline': now + timedelta(days=5),
                'evidences': [
                    ('id_card', '申请人身份证', '申请人身份证原件核验通过'),
                    ('household_book', '原户口簿', '原居住地户口簿'),
                    ('property_proof', '房产证明复印件', '仅提供复印件，需要补充原件'),
                ],
                'queue': {
                    'responsible_person': registrar,
                    'position': 2,
                    'deadline': now + timedelta(days=5),
                },
                'records': [
                    (dispatcher, '创建办理单', None, FormStatus.PENDING_ASSIGNMENT, '接警员接收户口迁移申请'),
                    (registrar, '状态变更', FormStatus.PENDING_ASSIGNMENT, FormStatus.PROCESSING, '登记员接收办理单，开始处理'),
                    (registrar, '添加证据材料', None, None, '添加身份证、户口簿、房产证明复印件'),
                    (officer, '状态变更', FormStatus.PROCESSING, FormStatus.MISSING_MATERIALS, '缺少房产证明原件，需补充材料'),
                ],
                'demo_type': '缺料',
            },
            {
                'form_no': f'HJ{now.strftime("%Y%m")}0003',
                'applicant_name': '王五',
                'applicant_id_card': '110101198803033456',
                'applicant_phone': '13900139003',
                'applicant_address': '北京市西城区金融街15号',
                'business_type': BusinessType.MODIFICATION,
                'description': '户籍信息变更，更正职业信息和服务处所',
                'status': FormStatus.TIMEOUT,
                'registrar': registrar,
                'reviewer': reviewer,
                'supervisor': None,
                'current_owner': reviewer,
                'warning_level': WarningLevel.CRITICAL,
                'exception_reason': '办理时限已超期7天，申请人多次电话催促，需加急处理',
                'correction_notes': '',
                'created_at': now - timedelta(days=25),
                'closed_at': None,
                'deadline': now - timedelta(days=7),
                'evidences': [
                    ('id_card', '申请人身份证', '身份证原件核验通过'),
                    ('household_book', '居民户口簿', '户口簿信息核验'),
                    ('other', '在职证明', '单位出具的在职证明，显示新的职业信息'),
                ],
                'queue': {
                    'responsible_person': reviewer,
                    'position': 3,
                    'deadline': now - timedelta(days=7),
                },
                'records': [
                    (dispatcher, '创建办理单', None, FormStatus.PENDING_ASSIGNMENT, '接警员接收户籍信息变更申请'),
                    (registrar, '状态变更', FormStatus.PENDING_ASSIGNMENT, FormStatus.PROCESSING, '登记员接收办理单，开始处理'),
                    (registrar, '添加证据材料', None, None, '添加身份证、户口簿、在职证明'),
                    (officer, '状态变更', FormStatus.PROCESSING, FormStatus.TIMEOUT, '办理超时，需加急处理'),
                ],
                'demo_type': '超时',
            },
            {
                'form_no': f'HJ{now.strftime("%Y%m")}0004',
                'applicant_name': '赵六',
                'applicant_id_card': '110101199504044567',
                'applicant_phone': '13900139004',
                'applicant_address': '北京市东城区王府井大街100号',
                'business_type': BusinessType.CANCELLATION,
                'description': '户口注销申请，因移居国外办理户口注销',
                'status': FormStatus.RETURNED_FOR_CORRECTION,
                'registrar': registrar,
                'reviewer': reviewer,
                'supervisor': None,
                'current_owner': registrar,
                'warning_level': WarningLevel.ATTENTION,
                'exception_reason': '',
                'correction_notes': '需要补充：1. 国外定居证明的中文翻译件（需公证处公证）；2. 注销户口申请书需本人签字确认；3. 居民户口簿缺少户主页复印件',
                'created_at': now - timedelta(days=15),
                'closed_at': None,
                'deadline': now + timedelta(days=10),
                'evidences': [
                    ('id_card', '申请人身份证', '身份证原件核验通过'),
                    ('household_book', '居民户口簿', '仅提供本人页，缺少户主页'),
                    ('other', '国外定居证明', '仅提供外文原版，缺少中文翻译件'),
                ],
                'queue': {
                    'responsible_person': registrar,
                    'position': 4,
                    'deadline': now + timedelta(days=10),
                },
                'records': [
                    (dispatcher, '创建办理单', None, FormStatus.PENDING_ASSIGNMENT, '接警员接收户口注销申请'),
                    (registrar, '状态变更', FormStatus.PENDING_ASSIGNMENT, FormStatus.PROCESSING, '登记员接收办理单，开始处理'),
                    (registrar, '添加证据材料', None, None, '添加身份证、户口簿、国外定居证明'),
                    (officer, '状态变更', FormStatus.PROCESSING, FormStatus.RETURNED_FOR_CORRECTION, '材料不完整，退回补正。需补充翻译件、签字申请书和户主页'),
                ],
                'demo_type': '退回补正',
            },
            {
                'form_no': f'HJ{now.strftime("%Y%m")}0005',
                'applicant_name': '孙七',
                'applicant_id_card': '110101199805055678',
                'applicant_phone': '13900139005',
                'applicant_address': '北京市丰台区南三环西路5号',
                'business_type': BusinessType.REPLACEMENT,
                'description': '户口簿换领，原户口簿遗失申请补发',
                'status': FormStatus.PENDING_REVIEW,
                'registrar': registrar,
                'reviewer': officer,
                'supervisor': supervisor,
                'current_owner': supervisor,
                'warning_level': WarningLevel.ATTENTION,
                'exception_reason': '',
                'correction_notes': '',
                'created_at': now - timedelta(days=3),
                'closed_at': None,
                'deadline': now + timedelta(days=12),
                'evidences': [
                    ('id_card', '申请人身份证', '身份证原件核验通过'),
                    ('other', '遗失声明', '派出所出具的户口簿遗失证明'),
                ],
                'queue': {
                    'responsible_person': supervisor,
                    'position': 5,
                    'deadline': now + timedelta(days=12),
                },
                'records': [
                    (dispatcher, '创建办理单', None, FormStatus.PENDING_ASSIGNMENT, '接警员接收户口簿换领申请'),
                    (registrar, '状态变更', FormStatus.PENDING_ASSIGNMENT, FormStatus.PROCESSING, '登记员接收办理单，核验材料'),
                    (registrar, '添加证据材料', None, None, '添加身份证、遗失声明'),
                    (officer, '状态变更', FormStatus.PROCESSING, FormStatus.PENDING_REVIEW, '民警审核通过，提交负责人复核'),
                ],
                'demo_type': '待复核',
            },
            {
                'form_no': f'HJ{now.strftime("%Y%m")}0006',
                'applicant_name': '周八',
                'applicant_id_card': '110101200006066789',
                'applicant_phone': '13900139006',
                'applicant_address': '北京市通州区新华大街200号',
                'business_type': BusinessType.NEW_REGISTRATION,
                'description': '新生婴儿报户，双胞胎新生儿入户',
                'status': FormStatus.STATUS_CONFLICT,
                'registrar': registrar,
                'reviewer': reviewer,
                'supervisor': supervisor,
                'current_owner': supervisor,
                'warning_level': WarningLevel.CRITICAL,
                'exception_reason': '状态冲突：审核主管标记为通过，但系统检测到出生证明编号与已有办理单存在重复，需要负责人介入确认',
                'correction_notes': '',
                'created_at': now - timedelta(days=8),
                'closed_at': None,
                'deadline': now + timedelta(days=7),
                'evidences': [
                    ('birth_cert', '双胞胎出生医学证明', '两份出生证明，编号相邻'),
                    ('id_card', '父母身份证', '父母双方身份证'),
                    ('household_book', '父母户口簿', '父母户口簿'),
                    ('marriage_cert', '父母结婚证', '父母结婚证'),
                ],
                'queue': {
                    'responsible_person': supervisor,
                    'position': 6,
                    'deadline': now + timedelta(days=7),
                },
                'records': [
                    (dispatcher, '创建办理单', None, FormStatus.PENDING_ASSIGNMENT, '接警员接收双胞胎新生儿入户申请'),
                    (registrar, '状态变更', FormStatus.PENDING_ASSIGNMENT, FormStatus.PROCESSING, '登记员接收办理单，开始处理'),
                    (registrar, '添加证据材料', None, None, '添加出生证明、父母身份证等材料'),
                    (reviewer, '状态变更', FormStatus.PROCESSING, FormStatus.PENDING_REVIEW, '审核主管核验通过，提交负责人复核'),
                    (supervisor, '状态变更', FormStatus.PENDING_REVIEW, FormStatus.STATUS_CONFLICT, '复核阶段检测到出生证明编号与已存档记录重复，触发状态冲突，需负责人进一步确认'),
                ],
                'demo_type': '状态冲突',
            },
            {
                'form_no': f'HJ{now.strftime("%Y%m")}0007',
                'applicant_name': '吴九',
                'applicant_id_card': '110101199209099012',
                'applicant_phone': '13900139007',
                'applicant_address': '北京市大兴区亦庄经济开发区50号',
                'business_type': BusinessType.MIGRATION,
                'description': '外地户口迁入，夫妻投靠落户',
                'status': FormStatus.RETURNED_FOR_CORRECTION,
                'registrar': registrar,
                'reviewer': reviewer,
                'supervisor': supervisor,
                'current_owner': registrar,
                'warning_level': WarningLevel.WARNING,
                'exception_reason': '复核发现：结婚证复印件无法看清印章，需补充原件核验；迁入地房产证明缺少共有人签字同意书',
                'correction_notes': '1. 请补充结婚证原件进行核验；2. 请提供房产共有人签字的同意落户声明书',
                'created_at': now - timedelta(days=6),
                'closed_at': None,
                'deadline': now + timedelta(days=9),
                'evidences': [
                    ('id_card', '申请人身份证', '身份证原件核验通过'),
                    ('household_book', '原户口簿', '原居住地户口簿原件核验'),
                    ('marriage_cert', '结婚证复印件', '复印件印章模糊，需补充原件'),
                    ('property_proof', '房产证明', '缺少共有人签字同意书'),
                ],
                'queue': {
                    'responsible_person': registrar,
                    'position': 7,
                    'deadline': now + timedelta(days=9),
                },
                'records': [
                    (dispatcher, '创建办理单', None, FormStatus.PENDING_ASSIGNMENT, '接警员接收夫妻投靠落户申请'),
                    (registrar, '状态变更', FormStatus.PENDING_ASSIGNMENT, FormStatus.PROCESSING, '登记员接收办理单，开始核验材料'),
                    (registrar, '添加证据材料', None, None, '添加身份证、户口簿、结婚证复印件、房产证明'),
                    (reviewer, '状态变更', FormStatus.PROCESSING, FormStatus.PENDING_REVIEW, '审核主管核验通过，提交负责人复核'),
                    (supervisor, '状态变更', FormStatus.PENDING_REVIEW, FormStatus.RETURNED_FOR_CORRECTION, '复核不通过：结婚证复印件印章模糊，房产证明缺少共有人同意书，退回补正'),
                ],
                'demo_type': '复核退回',
            },
            {
                'form_no': f'HJ{now.strftime("%Y%m")}0008',
                'applicant_name': '郑十',
                'applicant_id_card': '110101198810108899',
                'applicant_phone': '13900139008',
                'applicant_address': '北京市顺义区天竺镇空港开发区88号',
                'business_type': BusinessType.REPLACEMENT,
                'description': '户籍证明出具及户口簿换领，曾用于户口迁入',
                'status': FormStatus.PROCESSING,
                'registrar': registrar,
                'reviewer': reviewer,
                'supervisor': supervisor,
                'current_owner': reviewer,
                'warning_level': WarningLevel.WARNING,
                'exception_reason': '状态冲突已解除：原系统内记录显示同一申请人曾办理户籍证明换发，经复核负责人比对原始档案，确认属于同一次业务重复录入，不影响本次办理，继续核验',
                'correction_notes': '',
                'created_at': now - timedelta(days=10),
                'closed_at': None,
                'deadline': now + timedelta(days=5),
                'evidences': [
                    ('id_card', '申请人身份证', '身份证原件核验通过'),
                    ('household_book', '原户口簿', '户口簿原件核验，需换发新簿'),
                    ('other', '历史户籍档案核对记录', '档案编号DA-2020-0088，已人工比对确认'),
                ],
                'queue': {
                    'responsible_person': reviewer,
                    'position': 8,
                    'deadline': now + timedelta(days=5),
                },
                'records': [
                    (dispatcher, '创建办理单', None, FormStatus.PENDING_ASSIGNMENT, '接警员接收户口簿换领申请'),
                    (registrar, '状态变更', FormStatus.PENDING_ASSIGNMENT, FormStatus.PROCESSING, '登记员接收办理单，核验身份证与原户口簿'),
                    (registrar, '添加证据材料', None, None, '添加身份证、户口簿原件扫描件'),
                    (reviewer, '状态变更', FormStatus.PROCESSING, FormStatus.PENDING_REVIEW, '审核主管初审通过，提交负责人复核'),
                    (supervisor, '状态变更', FormStatus.PENDING_REVIEW, FormStatus.STATUS_CONFLICT, '复核阶段系统告警：检测到同身份证号码2020年曾办理户籍证明，可能重复办理，触发冲突'),
                    (supervisor, '状态变更', FormStatus.STATUS_CONFLICT, FormStatus.PROCESSING, '负责人调档核验：2020年业务为迁出时开具户籍证明，本次为户口簿换发，业务不同；已在系统标注备注，解除冲突，交回审核主管继续处理（状态冲突解除，责任人交回审核主管继续核验）'),
                ],
                'demo_type': '状态冲突解除继续处理',
            },
        ]

        for form_data in demo_forms:
            if HouseholdRegistrationForm.objects.filter(form_no=form_data['form_no']).exists():
                self.stdout.write(f'  办理单已存在: {form_data["form_no"]} ({form_data["demo_type"]})')
                continue

            evidences_data = form_data.pop('evidences')
            queue_data = form_data.pop('queue')
            records_data = form_data.pop('records')
            demo_type = form_data.pop('demo_type')

            form = HouseholdRegistrationForm.objects.create(**form_data)
            self.stdout.write(f'  创建办理单: {form.form_no} ({demo_type} - {form.get_status_display()})')

            for ev_type, ev_name, ev_desc in evidences_data:
                Evidence.objects.create(
                    form=form,
                    evidence_type=ev_type,
                    evidence_name=ev_name,
                    description=ev_desc,
                    uploaded_by=registrar,
                )

            MonthlyQueue.objects.create(
                form=form,
                responsible_person=queue_data['responsible_person'],
                queue_month=current_month,
                deadline=queue_data['deadline'],
                warning_level=form.warning_level,
                form_status=form.status,
                position=queue_data['position'],
            )

            for operator, action, old_status, new_status, notes in records_data:
                OperationRecord.objects.create(
                    form=form,
                    operator=operator,
                    operator_role=operator.role,
                    action=action,
                    old_status=old_status,
                    new_status=new_status,
                    notes=notes,
                    created_at=form.created_at + timedelta(minutes=records_data.index((operator, action, old_status, new_status, notes)) * 30),
                )

        self.stdout.write(f'  共创建 {len([f for f in demo_forms if not HouseholdRegistrationForm.objects.filter(form_no=f["form_no"]).exists()])} 条演示办理单')
