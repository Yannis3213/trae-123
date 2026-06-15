from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from django.db import transaction
from django.utils import timezone
from datetime import date, timedelta

from booking.models import (
    UserProfile, Role, BookingStatus, BookingApplication,
    LoadingConfirmation, BookingRegistration, OperationRecord,
    Attachment
)


class Command(BaseCommand):
    help = '初始化演示数据'

    def handle(self, *args, **options):
        self.stdout.write('开始初始化演示数据...')

        with transaction.atomic():
            self._create_users()
            self._create_bookings()

        self.stdout.write(self.style.SUCCESS('演示数据初始化完成！'))

    def _create_users(self):
        self.stdout.write('  创建演示账号...')

        users_data = [
            {
                'username': 'sales01',
                'password': 'sales123',
                'first_name': '张',
                'last_name': '明',
                'role': Role.SALES,
                'phone': '13800138001',
                'department': '外贸一部',
            },
            {
                'username': 'sales02',
                'password': 'sales123',
                'first_name': '李',
                'last_name': '华',
                'role': Role.SALES,
                'phone': '13800138002',
                'department': '外贸二部',
            },
            {
                'username': 'doc01',
                'password': 'doc123',
                'first_name': '王',
                'last_name': '芳',
                'role': Role.DOC_SUPERVISOR,
                'phone': '13800138003',
                'department': '单证部',
            },
            {
                'username': 'manager01',
                'password': 'manager123',
                'first_name': '陈',
                'last_name': '总',
                'role': Role.MANAGER,
                'phone': '13800138004',
                'department': '业务部',
            },
        ]

        for data in users_data:
            user, created = User.objects.get_or_create(
                username=data['username'],
                defaults={
                    'first_name': data['first_name'],
                    'last_name': data['last_name'],
                    'is_active': True,
                }
            )
            if created:
                user.set_password(data['password'])
                user.save()

            profile, _ = UserProfile.objects.get_or_create(
                user=user,
                defaults={'role': data['role'], 'phone': data['phone'], 'department': data['department']}
            )
            profile.role = data['role']
            profile.phone = data['phone']
            profile.department = data['department']
            profile.save()

            if created:
                self.stdout.write(f'    创建用户: {data["username"]} ({data["role"]})')
            else:
                self.stdout.write(f'    更新用户: {data["username"]}')

    def _create_bookings(self):
        self.stdout.write('  创建订舱申请演示数据...')

        sales_user = User.objects.get(username='sales01')
        doc_user = User.objects.get(username='doc01')
        manager_user = User.objects.get(username='manager01')

        today = date.today()

        bookings_data = [
            {
                'booking_no': 'BK202606001',
                'customer_name': '环球国际贸易有限公司',
                'shipper': '环球国际贸易有限公司',
                'consignee': 'Global Trade Inc.',
                'notify_party': 'Global Trade Inc.',
                'pol': '上海',
                'pod': '洛杉矶',
                'final_dest': '洛杉矶',
                'vessel': 'COSCO SHIPPING ROSE',
                'voyage': 'V.026E',
                'etd': today + timedelta(days=7),
                'eta': today + timedelta(days=21),
                'container_type': '40HQ',
                'container_qty': 2,
                'cargo_desc': '电子产品配件',
                'weight': 15000.50,
                'volume': 68.5,
                'status': BookingStatus.PENDING_REVIEW,
                'sales_person': sales_user,
                'handler': sales_user,
                'loading': {
                    'loading_date': today + timedelta(days=3),
                    'loading_address': '上海市浦东新区张江路100号',
                    'container_no': '',
                    'seal_no': '',
                    'driver_name': '',
                    'driver_phone': '',
                    'truck_plate': '',
                    'actual_qty': 0,
                    'actual_weight': 0,
                    'actual_volume': 0,
                    'packing_list_attached': False,
                    'commercial_invoice_attached': False,
                    'confirmed': False,
                },
                'registration': {
                    'so_no': '',
                    'carrier': '中远海运',
                    'booking_fee': 350,
                    'ocean_freight': 2800,
                    'currency': 'USD',
                    'registered': False,
                },
                'demo_type': 'pending',
            },
            {
                'booking_no': 'BK202606002',
                'customer_name': '华盛进出口贸易公司',
                'shipper': '华盛进出口贸易公司',
                'consignee': 'Hua Sheng Trading Co., Ltd.',
                'notify_party': 'Hua Sheng Trading Co., Ltd.',
                'pol': '宁波',
                'pod': '汉堡',
                'final_dest': '汉堡',
                'vessel': 'MAERSK EDINBURGH',
                'voyage': 'V.104W',
                'etd': today + timedelta(days=5),
                'eta': today + timedelta(days=30),
                'container_type': '20GP',
                'container_qty': 5,
                'cargo_desc': '服装纺织品',
                'weight': 25000.00,
                'volume': 120.0,
                'status': BookingStatus.PENDING_REVIEW,
                'sales_person': sales_user,
                'handler': sales_user,
                'loading': {
                    'loading_date': today + timedelta(days=2),
                    'loading_address': '宁波市北仑区保税区2号仓库',
                    'container_no': '',
                    'seal_no': '',
                    'driver_name': '',
                    'driver_phone': '',
                    'truck_plate': '',
                    'actual_qty': 0,
                    'actual_weight': 0,
                    'actual_volume': 0,
                    'packing_list_attached': True,
                    'commercial_invoice_attached': False,
                    'confirmed': False,
                },
                'registration': {
                    'so_no': '',
                    'carrier': '马士基',
                    'booking_fee': 400,
                    'ocean_freight': 4500,
                    'currency': 'USD',
                    'registered': False,
                },
                'demo_type': 'pending',
            },
            {
                'booking_no': 'BK202606003',
                'customer_name': '远洋科技股份有限公司',
                'shipper': '远洋科技股份有限公司',
                'consignee': 'Ocean Tech Co.',
                'notify_party': 'Ocean Tech Co.',
                'pol': '深圳',
                'pod': '新加坡',
                'final_dest': '新加坡',
                'vessel': 'EVER GIVEN',
                'voyage': 'V.089E',
                'etd': today + timedelta(days=10),
                'eta': today + timedelta(days=15),
                'container_type': '40HQ',
                'container_qty': 3,
                'cargo_desc': '精密仪器设备',
                'weight': 18000.00,
                'volume': 95.0,
                'status': BookingStatus.REVIEW_PASSED,
                'sales_person': sales_user,
                'handler': doc_user,
                'last_handler': sales_user,
                'last_opinion': '业务员已提交，资料齐全，请审核。',
                'loading': {
                    'loading_date': today + timedelta(days=6),
                    'loading_address': '深圳市南山区科技园南区8栋',
                    'container_no': 'MSKU1234567',
                    'seal_no': 'SEAL001234',
                    'driver_name': '刘师傅',
                    'driver_phone': '13900139001',
                    'truck_plate': '粤B12345',
                    'actual_qty': 150,
                    'actual_weight': 17800.00,
                    'actual_volume': 92.5,
                    'packing_list_attached': True,
                    'commercial_invoice_attached': True,
                    'confirmed': True,
                    'confirmed_by': doc_user,
                    'confirmed_at': timezone.now() - timedelta(hours=2),
                },
                'registration': {
                    'so_no': 'SO202606001',
                    'carrier': '长荣海运',
                    'booking_fee': 500,
                    'ocean_freight': 1800,
                    'currency': 'USD',
                    'registered': True,
                    'registered_by': doc_user,
                    'registered_at': timezone.now() - timedelta(hours=1),
                },
                'demo_type': 'reviewed',
            },
            {
                'booking_no': 'BK202606004',
                'customer_name': '恒达物流有限公司',
                'shipper': '恒达物流有限公司',
                'consignee': 'Hengda Logistics',
                'notify_party': 'Hengda Logistics',
                'pol': '青岛',
                'pod': '釜山',
                'final_dest': '首尔',
                'vessel': 'HYUNDAI BRAVE',
                'voyage': 'V.045E',
                'etd': today + timedelta(days=14),
                'eta': today + timedelta(days=18),
                'container_type': '20GP',
                'container_qty': 1,
                'cargo_desc': '机械设备零部件',
                'weight': 8000.00,
                'volume': 30.0,
                'status': BookingStatus.NEEDS_CORRECTION,
                'sales_person': sales_user,
                'handler': sales_user,
                'last_handler': doc_user,
                'last_opinion': '缺少装箱单和商业发票附件，柜号与封条号未填写，请补正。',
                'loading': {
                    'loading_date': today + timedelta(days=10),
                    'loading_address': '青岛市黄岛区前湾港路',
                    'container_no': '',
                    'seal_no': '',
                    'driver_name': '',
                    'driver_phone': '',
                    'truck_plate': '',
                    'actual_qty': 0,
                    'actual_weight': 0,
                    'actual_volume': 0,
                    'packing_list_attached': False,
                    'commercial_invoice_attached': False,
                    'confirmed': False,
                },
                'registration': {
                    'so_no': '',
                    'carrier': '现代商船',
                    'booking_fee': 200,
                    'ocean_freight': 900,
                    'currency': 'USD',
                    'registered': False,
                },
                'demo_type': 'correction',
            },
            {
                'booking_no': 'BK202606005',
                'customer_name': '利丰贸易（上海）有限公司',
                'shipper': '利丰贸易（上海）有限公司',
                'consignee': 'Li & Fung Trading',
                'notify_party': 'Li & Fung Trading',
                'pol': '上海',
                'pod': '鹿特丹',
                'final_dest': '鹿特丹',
                'vessel': 'MSC OSCAR',
                'voyage': 'V.067W',
                'etd': today + timedelta(days=3),
                'eta': today + timedelta(days=35),
                'container_type': '40HQ',
                'container_qty': 4,
                'cargo_desc': '日用百货',
                'weight': 32000.00,
                'volume': 150.0,
                'status': BookingStatus.SYNCED,
                'sales_person': sales_user,
                'handler': manager_user,
                'last_handler': doc_user,
                'last_opinion': '单证审核通过，所有资料齐全，已完成订舱登记。',
                'loading': {
                    'loading_date': today - timedelta(days=2),
                    'loading_address': '上海市宝山区铁山路100号',
                    'container_no': ['MSKU7654321', 'MSKU7654322'],
                    'seal_no': ['SEAL005678', 'SEAL005679'],
                    'driver_name': '赵师傅',
                    'driver_phone': '13700137001',
                    'truck_plate': '沪A67890',
                    'actual_qty': 800,
                    'actual_weight': 31500.00,
                    'actual_volume': 148.0,
                    'packing_list_attached': True,
                    'commercial_invoice_attached': True,
                    'confirmed': True,
                    'confirmed_by': doc_user,
                    'confirmed_at': timezone.now() - timedelta(days=2),
                },
                'registration': {
                    'so_no': 'SO202606002',
                    'carrier': '地中海航运',
                    'booking_fee': 600,
                    'ocean_freight': 6800,
                    'currency': 'USD',
                    'registered': True,
                    'registered_by': doc_user,
                    'registered_at': timezone.now() - timedelta(days=1),
                },
                'demo_type': 'synced',
            },
            {
                'booking_no': 'BK202606006',
                'customer_name': '新海联贸易有限公司',
                'shipper': '新海联贸易有限公司',
                'consignee': 'New Sea Union Trading',
                'notify_party': 'New Sea Union Trading',
                'pol': '广州',
                'pod': '墨尔本',
                'final_dest': '墨尔本',
                'vessel': 'OOCL KUALA LUMPUR',
                'voyage': 'V.032E',
                'etd': today + timedelta(days=20),
                'eta': today + timedelta(days=45),
                'container_type': '40GP',
                'container_qty': 2,
                'cargo_desc': '家具家居用品',
                'weight': 20000.00,
                'volume': 110.0,
                'status': BookingStatus.REJECTED,
                'sales_person': sales_user,
                'handler': manager_user,
                'last_handler': doc_user,
                'last_opinion': '经核查，该客户信用等级不足，且货物描述与实际不符，予以驳回。',
                'loading': {
                    'loading_date': today + timedelta(days=15),
                    'loading_address': '广州市白云区太和镇',
                    'container_no': '',
                    'seal_no': '',
                    'driver_name': '',
                    'driver_phone': '',
                    'truck_plate': '',
                    'actual_qty': 0,
                    'actual_weight': 0,
                    'actual_volume': 0,
                    'packing_list_attached': True,
                    'commercial_invoice_attached': True,
                    'confirmed': False,
                },
                'registration': {
                    'so_no': '',
                    'carrier': '东方海外',
                    'booking_fee': 450,
                    'ocean_freight': 3200,
                    'currency': 'USD',
                    'registered': False,
                },
                'demo_type': 'rejected',
            },
        ]

        for data in bookings_data:
            loading_data = data.pop('loading')
            registration_data = data.pop('registration')
            demo_type = data.pop('demo_type')

            booking, created = BookingApplication.objects.get_or_create(
                booking_no=data['booking_no'],
                defaults=data
            )
            if not created:
                for key, val in data.items():
                    if key not in ['booking_no']:
                        setattr(booking, key, val)
                booking.save()

            lc, _ = LoadingConfirmation.objects.get_or_create(booking=booking)
            confirmed_by = loading_data.pop('confirmed_by', None)
            confirmed_at = loading_data.pop('confirmed_at', None)
            for k, v in loading_data.items():
                setattr(lc, k, v)
            if confirmed_by:
                lc.confirmed_by = confirmed_by
            if confirmed_at:
                lc.confirmed_at = confirmed_at
            lc.save()

            reg, _ = BookingRegistration.objects.get_or_create(booking=booking)
            registered_by = registration_data.pop('registered_by', None)
            registered_at = registration_data.pop('registered_at', None)
            for k, v in registration_data.items():
                setattr(reg, k, v)
            if registered_by:
                reg.registered_by = registered_by
            if registered_at:
                reg.registered_at = registered_at
            reg.save()

            if demo_type == 'pending' and created:
                OperationRecord.objects.create(
                    booking=booking,
                    action='create',
                    action_display='创建订舱申请',
                    operator=data['sales_person'],
                    operator_role=Role.SALES,
                    from_status='',
                    to_status=BookingStatus.PENDING_REVIEW,
                    remark='业务员创建订舱申请，等待审核',
                )
            elif demo_type == 'reviewed' and created:
                OperationRecord.objects.create(
                    booking=booking,
                    action='create',
                    action_display='创建订舱申请',
                    operator=data['sales_person'],
                    operator_role=Role.SALES,
                    from_status='',
                    to_status=BookingStatus.PENDING_REVIEW,
                    remark='业务员创建订舱申请',
                )
                OperationRecord.objects.create(
                    booking=booking,
                    action='review_pass',
                    action_display='审核通过',
                    operator=doc_user,
                    operator_role=Role.DOC_SUPERVISOR,
                    from_status=BookingStatus.PENDING_REVIEW,
                    to_status=BookingStatus.REVIEW_PASSED,
                    opinion='资料齐全，审核通过',
                    evidence='已核装箱单、商业发票',
                )
            elif demo_type == 'correction' and created:
                OperationRecord.objects.create(
                    booking=booking,
                    action='create',
                    action_display='创建订舱申请',
                    operator=data['sales_person'],
                    operator_role=Role.SALES,
                    from_status='',
                    to_status=BookingStatus.PENDING_REVIEW,
                    remark='业务员创建订舱申请',
                )
                OperationRecord.objects.create(
                    booking=booking,
                    action='review_reject',
                    action_display='审核驳回（待补正）',
                    operator=doc_user,
                    operator_role=Role.DOC_SUPERVISOR,
                    from_status=BookingStatus.PENDING_REVIEW,
                    to_status=BookingStatus.NEEDS_CORRECTION,
                    opinion='缺少装箱单和商业发票附件，柜号与封条号未填写，请补正。',
                    evidence='缺证据：装箱单、商业发票未上传',
                    exception_reason='缺证据',
                )
            elif demo_type == 'synced' and created:
                OperationRecord.objects.create(
                    booking=booking,
                    action='create',
                    action_display='创建订舱申请',
                    operator=data['sales_person'],
                    operator_role=Role.SALES,
                    from_status='',
                    to_status=BookingStatus.PENDING_REVIEW,
                    remark='业务员创建订舱申请',
                )
                OperationRecord.objects.create(
                    booking=booking,
                    action='review_pass',
                    action_display='审核通过',
                    operator=doc_user,
                    operator_role=Role.DOC_SUPERVISOR,
                    from_status=BookingStatus.PENDING_REVIEW,
                    to_status=BookingStatus.REVIEW_PASSED,
                    opinion='所有资料齐全，审核通过',
                    evidence='已核全部单据',
                )
                OperationRecord.objects.create(
                    booking=booking,
                    action='sync',
                    action_display='同步完成',
                    operator=manager_user,
                    operator_role=Role.MANAGER,
                    from_status=BookingStatus.REVIEW_PASSED,
                    to_status=BookingStatus.SYNCED,
                    opinion='已同步到ERP系统',
                    evidence='ERP系统确认同步成功',
                )
                booking.synced_at = timezone.now() - timedelta(hours=5)
                booking.save()
            elif demo_type == 'rejected' and created:
                OperationRecord.objects.create(
                    booking=booking,
                    action='create',
                    action_display='创建订舱申请',
                    operator=data['sales_person'],
                    operator_role=Role.SALES,
                    from_status='',
                    to_status=BookingStatus.PENDING_REVIEW,
                    remark='业务员创建订舱申请',
                )
                OperationRecord.objects.create(
                    booking=booking,
                    action='review_pass',
                    action_display='审核通过',
                    operator=doc_user,
                    operator_role=Role.DOC_SUPERVISOR,
                    from_status=BookingStatus.PENDING_REVIEW,
                    to_status=BookingStatus.REVIEW_PASSED,
                    opinion='初步审核通过',
                )
                OperationRecord.objects.create(
                    booking=booking,
                    action='reject',
                    action_display='驳回收口',
                    operator=manager_user,
                    operator_role=Role.MANAGER,
                    from_status=BookingStatus.REVIEW_PASSED,
                    to_status=BookingStatus.REJECTED,
                    opinion='经核查，该客户信用等级不足，且货物描述与实际不符，予以驳回。',
                    evidence='客户信用等级C级，低于准入标准',
                    exception_reason='客户资质不符',
                )

            self.stdout.write(f'    订舱 {data["booking_no"]} ({booking.get_status_display()})')

        self.stdout.write(f'  共创建/更新 {len(bookings_data)} 条订舱申请')
