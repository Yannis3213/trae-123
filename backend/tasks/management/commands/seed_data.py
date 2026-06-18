from datetime import date, timedelta
from decimal import Decimal
from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model

User = get_user_model()


class Command(BaseCommand):
    help = '初始化演示数据：用户、捕捞任务、附件、处理记录'

    def handle(self, *args, **options):
        from tasks.models import (
            FishingTask, Attachment, ProcessingRecord,
            AuditNote, ExceptionReason, Notification
        )

        self.stdout.write('清理现有数据...')
        Notification.objects.all().delete()
        ProcessingRecord.objects.all().delete()
        Attachment.objects.all().delete()
        AuditNote.objects.all().delete()
        ExceptionReason.objects.all().delete()
        FishingTask.objects.all().delete()
        User.objects.exclude(is_superuser=True).delete()

        self.stdout.write('创建演示账号...')
        pond_admin = User.objects.create_user(
            username='pond_admin',
            password='123456',
            role='pond_admin',
            first_name='张',
            last_name='管理员',
            phone='13800000001',
        )
        water_engineer = User.objects.create_user(
            username='water_engineer',
            password='123456',
            role='water_engineer',
            first_name='李',
            last_name='工程师',
            phone='13800000002',
        )
        base_manager = User.objects.create_user(
            username='base_manager',
            password='123456',
            role='base_manager',
            first_name='王',
            last_name='负责人',
            phone='13800000003',
        )
        self.stdout.write(self.style.SUCCESS(
            '  塘口管理员: pond_admin / 123456\n'
            '  水质工程师: water_engineer / 123456\n'
            '  基地负责人: base_manager / 123456'
        ))

        today = date.today()

        self.stdout.write('创建四类演示数据...')

        task1 = FishingTask.objects.create(
            task_no='FB2024060100001',
            pond_no='A-01',
            fish_species='草鱼',
            plan_weight=Decimal('500.00'),
            actual_weight=Decimal('485.50'),
            plan_date=today - timedelta(days=3),
            actual_date=today - timedelta(days=2),
            operator='张管理员',
            status='pending_verify',
            stage='booking',
            source='online',
            created_by=pond_admin,
        )
        ProcessingRecord.objects.create(
            task=task1, action='submit', operator=pond_admin, operator_role='pond_admin',
            remark='创建捕捞预约', to_status='pending_verify', to_stage='booking',
        )
        self.stdout.write(self.style.SUCCESS('  [1] 待核验-捕捞预约 草鱼 A-01'))

        task2 = FishingTask.objects.create(
            task_no='FB2024060100002',
            pond_no='B-03',
            fish_species='鲫鱼',
            plan_weight=Decimal('300.00'),
            actual_weight=Decimal('290.00'),
            plan_date=today - timedelta(days=5),
            actual_date=today - timedelta(days=4),
            operator='张管理员',
            sorting_weight=Decimal('285.00'),
            sorting_date=today - timedelta(days=3),
            sorting_operator='张管理员',
            status='verify_failed',
            stage='sorting',
            source='online',
            created_by=pond_admin,
        )
        ProcessingRecord.objects.create(
            task=task2, action='stage_booking_to_sorting', operator=pond_admin, operator_role='pond_admin',
            remark='推进至分拣入库', from_stage='booking', to_stage='sorting', to_status='pending_verify',
        )
        ProcessingRecord.objects.create(
            task=task2, action='verify_fail', operator=water_engineer, operator_role='water_engineer',
            remark='分拣重量与实际捕捞量偏差超过5%，请核实',
            from_status='pending_verify', to_status='verify_failed', to_stage='sorting',
        )
        ExceptionReason.objects.create(
            task=task2, reason_type='核验失败',
            description='分拣重量与实际捕捞量偏差超过5%',
            return_opinion='分拣重量与实际捕捞量偏差超过5%，请核实',
            previous_handler_result='水质工程师核验不通过',
            operator=water_engineer,
        )
        Notification.objects.create(
            user=pond_admin, task=task2,
            title=f'任务核验失败：{task2.task_no}',
            content='分拣重量与实际捕捞量偏差超过5%，请核实',
        )
        self.stdout.write(self.style.SUCCESS('  [2] 核验失败-分拣入库 鲫鱼 B-03（可补正/重新提交）'))

        task3 = FishingTask.objects.create(
            task_no='FB2024060100003',
            pond_no='C-02',
            fish_species='鲤鱼',
            plan_weight=Decimal('800.00'),
            actual_weight=Decimal('790.00'),
            plan_date=today - timedelta(days=7),
            actual_date=today - timedelta(days=6),
            operator='张管理员',
            sorting_weight=Decimal('780.00'),
            sorting_date=today - timedelta(days=5),
            sorting_operator='张管理员',
            sales_weight=Decimal('770.00'),
            sales_date=today - timedelta(days=2),
            sales_operator='张管理员',
            buyer_name='鲜丰水产贸易公司',
            status='pending_verify',
            stage='sales',
            source='online',
            created_by=pond_admin,
        )
        ProcessingRecord.objects.create(
            task=task3, action='stage_sorting_to_sales', operator=pond_admin, operator_role='pond_admin',
            remark='推进至销售交接', from_stage='sorting', to_stage='sales', to_status='pending_verify',
        )
        ProcessingRecord.objects.create(
            task=task3, action='verify_pass', operator=water_engineer, operator_role='water_engineer',
            remark='水质指标达标，数据核验通过',
            from_status='pending_verify', to_status='pending_verify', to_stage='sales',
        )
        self.stdout.write(self.style.SUCCESS('  [3] 待核验-销售交接 鲤鱼 C-02（等待基地负责人确认）'))

        import_snapshot = {
            'task_no': 'FB2024060100004',
            'pond_no': 'D-05',
            'fish_species': '鲢鱼',
            'plan_weight': '600.00',
            'plan_date': (today - timedelta(days=10)).isoformat(),
            'operator': '批量导入',
        }
        task4 = FishingTask.objects.create(
            task_no='FB2024060100004',
            pond_no='D-05',
            fish_species='鲢鱼',
            plan_weight=Decimal('650.00'),
            actual_weight=Decimal('620.00'),
            plan_date=today - timedelta(days=10),
            actual_date=today - timedelta(days=9),
            operator='张管理员',
            sorting_weight=Decimal('610.00'),
            sorting_date=today - timedelta(days=8),
            sorting_operator='张管理员',
            sales_weight=Decimal('600.00'),
            sales_date=today - timedelta(days=5),
            sales_operator='张管理员',
            buyer_name='海味鲜配送中心',
            status='verify_completed',
            stage='sales',
            source='import',
            created_by=pond_admin,
            import_snapshot=import_snapshot,
        )
        ProcessingRecord.objects.create(
            task=task4, action='submit', operator=pond_admin, operator_role='pond_admin',
            remark='批量导入创建任务', to_status='pending_verify', to_stage='booking',
        )
        ProcessingRecord.objects.create(
            task=task4, action='stage_booking_to_sorting', operator=pond_admin, operator_role='pond_admin',
            remark='推进至分拣入库', from_stage='booking', to_stage='sorting', to_status='pending_verify',
        )
        ProcessingRecord.objects.create(
            task=task4, action='verify_pass', operator=water_engineer, operator_role='water_engineer',
            remark='分拣数据核验通过',
            from_status='pending_verify', to_status='pending_verify', to_stage='sorting',
        )
        ProcessingRecord.objects.create(
            task=task4, action='stage_sorting_to_sales', operator=pond_admin, operator_role='pond_admin',
            remark='推进至销售交接', from_stage='sorting', to_stage='sales', to_status='pending_verify',
        )
        ProcessingRecord.objects.create(
            task=task4, action='verify_pass', operator=water_engineer, operator_role='water_engineer',
            remark='水质核验通过',
            from_status='pending_verify', to_status='pending_verify', to_stage='sales',
        )
        ProcessingRecord.objects.create(
            task=task4, action='confirm', operator=base_manager, operator_role='base_manager',
            remark='销售交接证据齐全，确认完成',
            from_status='pending_verify', to_status='verify_completed', to_stage='sales',
        )
        AuditNote.objects.create(
            task=task4, content='本任务为批量导入，计划量与线上录入有差异，已核实塘口实际情况后确认',
            operator=base_manager,
        )
        self.stdout.write(self.style.SUCCESS('  [4] 核验完成 鲢鱼 D-05（批量导入，含计划量差异）'))

        Notification.objects.create(
            user=water_engineer, task=task1,
            title=f'新捕捞任务待核验：{task1.task_no}',
            content=f'塘口 {task1.pond_no} 的{task1.fish_species}捕捞任务已提交，请核验',
        )
        Notification.objects.create(
            user=base_manager, task=task3,
            title=f'任务核验通过待确认：{task3.task_no}',
            content='水质工程师已通过核验，请基地负责人确认销售交接',
        )

        self.stdout.write(self.style.SUCCESS('\n种子数据初始化完成！'))
