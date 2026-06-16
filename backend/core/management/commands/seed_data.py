from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from datetime import date, timedelta
from core.models import (
    User, Role, MealServiceOrder, OrderStatus, CheckStatus,
    MealArrangement, DietaryRestriction, SatisfactionFollowup,
    OperationLog, BatchImport, OfflineLedger, Evidence
)


class Command(BaseCommand):
    help = '初始化演示数据'

    @transaction.atomic
    def handle(self, *args, **options):
        self.stdout.write('开始初始化演示数据...')

        self._create_users()
        self._create_demo_orders()

        self.stdout.write(self.style.SUCCESS('演示数据初始化完成！'))

    def _create_users(self):
        self.stdout.write('创建演示账号...')

        users_data = [
            {
                'username': 'registrar',
                'password': '123456',
                'real_name': '张护理员',
                'role': Role.REGISTRAR,
                'department': '护理部',
                'phone': '13800138001',
            },
            {
                'username': 'auditor',
                'password': '123456',
                'real_name': '李护士长',
                'role': Role.AUDITOR,
                'department': '护理部',
                'phone': '13800138002',
            },
            {
                'username': 'verifier',
                'password': '123456',
                'real_name': '王主任',
                'role': Role.VERIFIER,
                'department': '院部',
                'phone': '13800138003',
            },
        ]

        for user_data in users_data:
            if not User.objects.filter(username=user_data['username']).exists():
                user = User.objects.create_user(
                    username=user_data['username'],
                    password=user_data['password'],
                    real_name=user_data['real_name'],
                    role=user_data['role'],
                    department=user_data['department'],
                    phone=user_data['phone'],
                )
                self.stdout.write(f'  创建用户: {user.username} ({user.real_name})')
            else:
                self.stdout.write(f'  用户已存在: {user_data["username"]}')

    def _create_demo_orders(self):
        self.stdout.write('创建演示数据...')

        registrar = User.objects.get(username='registrar')
        auditor = User.objects.get(username='auditor')
        verifier = User.objects.get(username='verifier')

        batch = BatchImport.objects.create(
            batch_no='BATCH20250101001',
            source='线下台账导入',
            operator=registrar,
            total_count=4,
            success_count=3,
            failed_count=1,
            remark='首次批量导入测试',
        )

        today = date.today()

        demo_data = [
            {
                'order_no_suffix': '0001',
                'elder_name': '陈爷爷',
                'elder_id_card': '110101194001011234',
                'room_no': '101室',
                'nursing_level': '一级护理',
                'status': OrderStatus.DRAFT,
                'version': 1,
                'breakfast': '小米粥、鸡蛋、馒头、小菜',
                'lunch': '米饭、红烧肉、炒青菜、番茄蛋汤',
                'dinner': '面条、清蒸鱼、炒菠菜',
                'extra_meal': '下午点心：牛奶、饼干',
                'dietary_requirements': '低盐、低脂、软食',
                'start_date': today,
                'end_date': today + timedelta(days=30),
                'has_allergy': False,
                'allergy_items': '',
                'has_diet_taboo': True,
                'taboo_items': '辛辣、油腻',
                'chronic_disease': '高血压、糖尿病',
                'created_by': registrar,
                'batch': batch,
                'source': '批量导入',
                'has_evidences': False,
                'exception_desc': '',
            },
            {
                'order_no_suffix': '0002',
                'elder_name': '刘奶奶',
                'elder_id_card': '110101194203155678',
                'room_no': '102室',
                'nursing_level': '二级护理',
                'status': OrderStatus.PENDING_AUDIT,
                'version': 2,
                'breakfast': '豆浆、包子、鸡蛋',
                'lunch': '米饭、宫保鸡丁、炒白菜、紫菜汤',
                'dinner': '粥、包子、凉拌黄瓜',
                'extra_meal': '',
                'dietary_requirements': '普通饮食',
                'start_date': today - timedelta(days=5),
                'end_date': today + timedelta(days=25),
                'has_allergy': True,
                'allergy_items': '海鲜、花生',
                'has_diet_taboo': True,
                'taboo_items': '海鲜类食物',
                'chronic_disease': '冠心病',
                'created_by': registrar,
                'batch': None,
                'source': '系统录入',
                'has_evidences': True,
                'evidence_types': ['meal_arrangement'],
                'exception_desc': '',
            },
            {
                'order_no_suffix': '0003',
                'elder_name': '赵爷爷',
                'elder_id_card': '110101193806209012',
                'room_no': '201室',
                'nursing_level': '三级护理',
                'status': OrderStatus.PENDING_VERIFY,
                'version': 3,
                'breakfast': '牛奶、面包、鸡蛋、水果',
                'lunch': '米饭、糖醋排骨、炒时蔬、冬瓜汤',
                'dinner': '米饭、红烧豆腐、炒青菜',
                'extra_meal': '晚上：酸奶',
                'dietary_requirements': '高蛋白、高维生素',
                'start_date': today - timedelta(days=10),
                'end_date': today + timedelta(days=20),
                'has_allergy': False,
                'allergy_items': '',
                'has_diet_taboo': False,
                'taboo_items': '',
                'chronic_disease': '',
                'created_by': registrar,
                'batch': batch,
                'source': '批量导入',
                'has_evidences': True,
                'evidence_types': ['meal_arrangement', 'dietary_check'],
                'exception_desc': '',
            },
            {
                'order_no_suffix': '0004',
                'elder_name': '孙奶奶',
                'elder_id_card': '110101194511103456',
                'room_no': '202室',
                'nursing_level': '特护',
                'status': OrderStatus.ARCHIVED,
                'version': 4,
                'breakfast': '米糊、蒸蛋、肉松',
                'lunch': '软饭、肉末豆腐、碎青菜、蛋花汤',
                'dinner': '粥、鱼泥、碎蔬菜',
                'extra_meal': '上午：果汁；下午：营养粉',
                'dietary_requirements': '流质饮食、低盐、易消化',
                'start_date': today - timedelta(days=30),
                'end_date': today - timedelta(days=1),
                'has_allergy': True,
                'allergy_items': '牛奶蛋白过敏',
                'has_diet_taboo': True,
                'taboo_items': '奶制品、硬质食物',
                'chronic_disease': '老年痴呆、高血压',
                'created_by': registrar,
                'batch': batch,
                'source': '批量导入',
                'has_evidences': True,
                'evidence_types': ['meal_arrangement', 'dietary_check', 'satisfaction'],
                'exception_desc': '',
            },
            {
                'order_no_suffix': '0005',
                'elder_name': '周爷爷',
                'elder_id_card': '110101193905127890',
                'room_no': '301室',
                'nursing_level': '一级护理',
                'status': OrderStatus.RETURNED,
                'version': 3,
                'breakfast': '小米粥、鸡蛋、油条、小菜',
                'lunch': '米饭、红烧肉、炒青菜、花生排骨汤',
                'dinner': '面条、清蒸鱼、炒菠菜',
                'extra_meal': '下午点心：牛奶、饼干',
                'dietary_requirements': '低盐、低脂、软食',
                'start_date': today - timedelta(days=3),
                'end_date': today + timedelta(days=27),
                'has_allergy': True,
                'allergy_items': '花生',
                'has_diet_taboo': True,
                'taboo_items': '油炸食品、辛辣',
                'chronic_disease': '高血压、高血脂',
                'created_by': registrar,
                'batch': None,
                'source': '系统录入',
                'has_evidences': True,
                'evidence_types': ['meal_arrangement'],
                'exception_desc': '餐食禁忌不匹配：餐食中包含过敏源花生，且有油炸食品',
                'return_reason': '餐食安排与禁忌信息不匹配，含过敏源花生及油炸食品，请调整后重新提交',
            },
            {
                'order_no_suffix': '0006',
                'elder_name': '吴奶奶',
                'elder_id_card': '110101194108204567',
                'room_no': '302室',
                'nursing_level': '二级护理',
                'status': OrderStatus.PENDING_AUDIT,
                'version': 2,
                'breakfast': '牛奶、面包、鸡蛋',
                'lunch': '米饭、红烧排骨、炒时蔬',
                'dinner': '粥、包子、凉拌菜',
                'extra_meal': '',
                'dietary_requirements': '普通饮食',
                'start_date': today - timedelta(days=2),
                'end_date': today + timedelta(days=28),
                'has_allergy': False,
                'allergy_items': '',
                'has_diet_taboo': True,
                'taboo_items': '高糖、高盐',
                'chronic_disease': '糖尿病',
                'created_by': registrar,
                'batch': batch,
                'source': '批量导入',
                'has_evidences': False,
                'exception_desc': '缺少禁忌校验证据，需上传后才能审核通过',
            },
            {
                'order_no_suffix': '0007',
                'elder_name': '郑奶奶',
                'elder_id_card': '110101193712258765',
                'room_no': '103室',
                'nursing_level': '二级护理',
                'status': OrderStatus.DRAFT,
                'version': 1,
                'breakfast': '白粥、咸菜、鸡蛋',
                'lunch': '米饭、清蒸鲈鱼、炒冬瓜、丝瓜汤',
                'dinner': '面条、炒蛋、拌豆腐',
                'extra_meal': '',
                'dietary_requirements': '低嘌呤饮食',
                'start_date': today,
                'end_date': today + timedelta(days=30),
                'has_allergy': True,
                'allergy_items': '虾',
                'has_diet_taboo': True,
                'taboo_items': '高嘌呤食物',
                'chronic_disease': '痛风',
                'created_by': registrar,
                'batch': None,
                'source': '系统录入',
                'has_evidences': False,
                'exception_desc': '',
            },
        ]

        for idx, data in enumerate(demo_data):
            order_no = f'MSO{today.strftime("%Y%m%d")}{idx + 1:04d}'
            if MealServiceOrder.objects.filter(order_no=order_no).exists():
                self.stdout.write(f'  服务单已存在: {order_no}')
                continue

            order = MealServiceOrder.objects.create(
                order_no=order_no,
                elder_name=data['elder_name'],
                elder_id_card=data['elder_id_card'],
                room_no=data['room_no'],
                nursing_level=data['nursing_level'],
                status=data['status'],
                version=data['version'],
                batch=data['batch'],
                source=data['source'],
                created_by=data['created_by'],
                updated_by=data['created_by'],
                return_reason=data.get('return_reason', ''),
                exception_desc=data.get('exception_desc', ''),
            )

            meal_arr = MealArrangement.objects.create(
                order=order,
                breakfast=data['breakfast'],
                lunch=data['lunch'],
                dinner=data['dinner'],
                extra_meal=data['extra_meal'],
                dietary_requirements=data['dietary_requirements'],
                start_date=data['start_date'],
                end_date=data['end_date'],
                check_status=CheckStatus.NOT_STARTED,
            )

            dietary = DietaryRestriction.objects.create(
                order=order,
                has_allergy=data['has_allergy'],
                allergy_items=data['allergy_items'],
                has_diet_taboo=data['has_diet_taboo'],
                taboo_items=data['taboo_items'],
                chronic_disease=data['chronic_disease'],
                check_status=CheckStatus.NOT_STARTED,
            )

            satisfaction = SatisfactionFollowup.objects.create(
                order=order,
                check_status=CheckStatus.NOT_STARTED,
            )

            if data['status'] == OrderStatus.PENDING_AUDIT:
                meal_arr.check_status = CheckStatus.IN_PROGRESS
                meal_arr.save()
                dietary.check_status = CheckStatus.IN_PROGRESS
                dietary.save()
                OperationLog.objects.create(
                    order=order,
                    operation_type='submit',
                    operation_desc=f'提交餐食服务单 {order_no}',
                    operator=registrar,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_AUDIT,
                )

            elif data['status'] == OrderStatus.PENDING_VERIFY:
                meal_arr.check_status = CheckStatus.PASSED
                meal_arr.checked_by = auditor
                meal_arr.checked_at = timezone.now()
                meal_arr.save()
                dietary.check_status = CheckStatus.PASSED
                dietary.check_result = '审核通过，已核对接忌信息与餐食安排'
                dietary.checked_by = auditor
                dietary.checked_at = timezone.now()
                dietary.save()

                OperationLog.objects.create(
                    order=order,
                    operation_type='submit',
                    operation_desc='提交餐食服务单',
                    operator=registrar,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_AUDIT,
                )
                OperationLog.objects.create(
                    order=order,
                    operation_type='audit_pass',
                    operation_desc='审核通过，禁忌与餐食安排匹配',
                    operator=auditor,
                    from_status=OrderStatus.PENDING_AUDIT,
                    to_status=OrderStatus.PENDING_VERIFY,
                    remark='信息完整，同意',
                )

            elif data['status'] == OrderStatus.ARCHIVED:
                meal_arr.check_status = CheckStatus.PASSED
                meal_arr.checked_by = auditor
                meal_arr.checked_at = timezone.now() - timedelta(days=25)
                meal_arr.save()

                dietary.check_status = CheckStatus.PASSED
                dietary.check_result = '审核通过，饮食禁忌与餐食安排一致'
                dietary.checked_by = auditor
                dietary.checked_at = timezone.now() - timedelta(days=25)
                dietary.save()

                satisfaction.followup_date = today - timedelta(days=2)
                satisfaction.satisfaction_level = '满意'
                satisfaction.followup_content = '家属对餐食安排满意，老人饮食情况良好'
                satisfaction.problems = ''
                satisfaction.improvement_measures = ''
                satisfaction.followup_by = verifier
                satisfaction.followup_at = timezone.now() - timedelta(days=2)
                satisfaction.check_status = CheckStatus.PASSED
                satisfaction.save()

                OperationLog.objects.create(
                    order=order,
                    operation_type='submit',
                    operation_desc='提交餐食服务单',
                    operator=registrar,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_AUDIT,
                )
                OperationLog.objects.create(
                    order=order,
                    operation_type='audit_pass',
                    operation_desc='审核通过',
                    operator=auditor,
                    from_status=OrderStatus.PENDING_AUDIT,
                    to_status=OrderStatus.PENDING_VERIFY,
                    remark='信息核对无误',
                )
                OperationLog.objects.create(
                    order=order,
                    operation_type='verify_pass',
                    operation_desc='复核通过，完成回访，已归档',
                    operator=verifier,
                    from_status=OrderStatus.PENDING_VERIFY,
                    to_status=OrderStatus.ARCHIVED,
                    remark='服务周期结束，回访满意',
                )

            if data.get('has_evidences') and data.get('evidence_types'):
                evidence_titles = {
                    'meal_arrangement': ('餐食安排确认单', '餐食安排确认单.pdf', 102400),
                    'dietary_check': ('禁忌校验报告', '饮食禁忌校验报告.pdf', 204800),
                    'satisfaction': ('满意度回访记录', '满意度回访记录.pdf', 153600),
                    'other': ('其他证明材料', '其他材料.pdf', 51200),
                }
                for ev_type in data['evidence_types']:
                    title, file_name, file_size = evidence_titles.get(ev_type, ('其他证据', 'evidence.pdf', 10240))
                    Evidence.objects.create(
                        order=order,
                        evidence_type=ev_type,
                        title=title,
                        file_name=file_name,
                        file_path=f'/media/evidences/{order.id}_{file_name}',
                        file_size=file_size,
                        uploaded_by=registrar if ev_type == 'meal_arrangement' else (auditor if ev_type == 'dietary_check' else verifier),
                        remark='演示数据',
                    )
                    OperationLog.objects.create(
                        order=order,
                        operation_type='evidence_upload',
                        operation_desc=f'上传证据：{title}',
                        operator=registrar if ev_type == 'meal_arrangement' else (auditor if ev_type == 'dietary_check' else verifier),
                        from_status=data['status'],
                        to_status=data['status'],
                    )

            if data['status'] == OrderStatus.RETURNED:
                meal_arr.check_status = CheckStatus.FAILED
                meal_arr.check_remark = data.get('return_reason', '')
                meal_arr.checked_by = auditor
                meal_arr.checked_at = timezone.now() - timedelta(days=1)
                meal_arr.save()

                dietary.check_status = CheckStatus.FAILED
                dietary.check_result = data.get('exception_desc', '')
                dietary.check_remark = data.get('return_reason', '')
                dietary.checked_by = auditor
                dietary.checked_at = timezone.now() - timedelta(days=1)
                dietary.save()

                OperationLog.objects.create(
                    order=order,
                    operation_type='submit',
                    operation_desc='提交餐食服务单',
                    operator=registrar,
                    from_status=OrderStatus.DRAFT,
                    to_status=OrderStatus.PENDING_AUDIT,
                )
                OperationLog.objects.create(
                    order=order,
                    operation_type='audit_reject',
                    operation_desc=f'审核退回：{data.get("return_reason", "")}',
                    operator=auditor,
                    from_status=OrderStatus.PENDING_AUDIT,
                    to_status=OrderStatus.RETURNED,
                    remark=data.get('return_reason', ''),
                )

            if data['batch']:
                original_content = f"老人姓名:{data['elder_name']},身份证号:{data['elder_id_card']},房间号:{data['room_no']},护理等级:{data['nursing_level']}"
                difference = data.get('exception_desc', '')
                OfflineLedger.objects.create(
                    order=order,
                    batch=data['batch'],
                    original_content=original_content,
                    source=data['source'],
                    difference=difference,
                    is_duplicate=False,
                    processed=True,
                    processed_by=registrar,
                    processed_at=timezone.now(),
                )

            self.stdout.write(f'  创建服务单: {order_no} ({data["elder_name"]} - {order.get_status_display()})')
