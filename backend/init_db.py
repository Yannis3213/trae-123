#!/usr/bin/env python
import os
import sys
import django
from datetime import timedelta
from django.utils import timezone

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'settings')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

django.setup()

from warehouse.models import (
    User, OutboundOrder, OrderItem, Evidence, StatusLog, OperationLog,
    Role, OrderStatus, ProcessStage, WarningLevel,
)


def init_database():
    print("=" * 60)
    print("仓储配送中心-月底集中处理出库单系统 - 数据库初始化")
    print("=" * 60)

    print("\n[1/5] 清理旧数据...")
    OperationLog.objects.all().delete()
    StatusLog.objects.all().delete()
    Evidence.objects.all().delete()
    OrderItem.objects.all().delete()
    OutboundOrder.objects.all().delete()
    User.objects.all().delete()
    print("  ✓ 旧数据已清理")

    print("\n[2/5] 创建演示账号...")
    users = [
        {'username': 'warehouse_keeper_01', 'name': '李库管', 'role': Role.WAREHOUSE_KEEPER},
        {'username': 'warehouse_keeper_02', 'name': '王库管', 'role': Role.WAREHOUSE_KEEPER},
        {'username': 'supervisor_01', 'name': '张主管', 'role': Role.WAREHOUSE_SUPERVISOR},
        {'username': 'manager_01', 'name': '赵经理', 'role': Role.OPERATION_MANAGER},
    ]
    user_objs = []
    for u in users:
        user = User.objects.create(**u)
        user_objs.append(user)
        print(f"  ✓ {user.name} - {user.get_role_display()} (账号: {user.username})")

    keeper1 = user_objs[0]
    keeper2 = user_objs[1]
    supervisor = user_objs[2]
    manager = user_objs[3]

    print("\n[3/5] 创建出库单样例数据...")
    now = timezone.now()

    orders_data = [
        {
            'order_no': 'CK20260601001',
            'customer_name': '华东电商-天猫旗舰店',
            'status': OrderStatus.PENDING_SUBMIT,
            'current_stage': ProcessStage.PICKING,
            'responsible_person': keeper1.name,
            'deadline': now + timedelta(hours=48),
            'warning_level': WarningLevel.NORMAL,
            'is_picking_done': False,
            'is_review_done': False,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU001', 'product_name': '无线蓝牙耳机Pro', 'quantity': 50, 'unit_price': 299.00},
                {'sku': 'SKU002', 'product_name': '快充充电器65W', 'quantity': 100, 'unit_price': 89.00},
                {'sku': 'SKU003', 'product_name': '数据线Type-C 1米', 'quantity': 200, 'unit_price': 19.90},
            ],
            'exception_reason': '',
            'return_reason': '',
        },
        {
            'order_no': 'CK20260601002',
            'customer_name': '华南区-京东自营',
            'status': OrderStatus.PENDING_SUBMIT,
            'current_stage': ProcessStage.PICKING,
            'responsible_person': keeper2.name,
            'deadline': now + timedelta(hours=12),
            'warning_level': WarningLevel.URGENT,
            'is_picking_done': False,
            'is_review_done': False,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU004', 'product_name': '智能手表S8', 'quantity': 30, 'unit_price': 1299.00},
                {'sku': 'SKU005', 'product_name': '手表表带运动款', 'quantity': 60, 'unit_price': 99.00},
            ],
            'exception_reason': '',
            'return_reason': '',
        },
        {
            'order_no': 'CK20260601003',
            'customer_name': '华北分销-北京总代理',
            'status': OrderStatus.PENDING_SUBMIT,
            'current_stage': ProcessStage.REVIEW_PACKING,
            'responsible_person': keeper1.name,
            'deadline': now + timedelta(hours=36),
            'warning_level': WarningLevel.WARNING,
            'is_picking_done': True,
            'is_review_done': False,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU001', 'product_name': '无线蓝牙耳机Pro', 'quantity': 200, 'unit_price': 280.00, 'picked': 200},
                {'sku': 'SKU006', 'product_name': '耳机收纳盒', 'quantity': 200, 'unit_price': 29.00, 'picked': 200},
            ],
            'exception_reason': '',
            'return_reason': '',
            'has_picking_evidence': True,
            'picking_evidence_type': '拣货单',
            'picking_evidence_value': '拣货单号：JH20260601003，库位：A-03-12',
        },
        {
            'order_no': 'CK20260601004',
            'customer_name': '西南区-拼多多专营店',
            'status': OrderStatus.PENDING_SUBMIT,
            'current_stage': ProcessStage.PICKING,
            'responsible_person': keeper2.name,
            'deadline': now - timedelta(hours=6),
            'warning_level': WarningLevel.OVERDUE,
            'is_picking_done': False,
            'is_review_done': False,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU007', 'product_name': '便携充电宝20000mAh', 'quantity': 80, 'unit_price': 159.00},
                {'sku': 'SKU008', 'product_name': '充电线三合一', 'quantity': 120, 'unit_price': 35.00},
            ],
            'exception_reason': '库存不足，待补货',
            'return_reason': '',
        },
        {
            'order_no': 'CK20260601005',
            'customer_name': '华东电商-苏宁易购',
            'status': OrderStatus.RETURNED,
            'current_stage': ProcessStage.REVIEW_PACKING,
            'responsible_person': keeper1.name,
            'deadline': now + timedelta(hours=24),
            'warning_level': WarningLevel.URGENT,
            'is_picking_done': True,
            'is_review_done': False,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU002', 'product_name': '快充充电器65W', 'quantity': 150, 'unit_price': 85.00, 'picked': 148},
                {'sku': 'SKU003', 'product_name': '数据线Type-C 1米', 'quantity': 300, 'unit_price': 18.50, 'picked': 300},
            ],
            'exception_reason': '拣货缺件：快充充电器65W 缺2个',
            'return_reason': '拣货数量不符，缺少2个快充充电器，请补正后重新提交',
            'return_operator': supervisor.name,
            'has_picking_evidence': True,
            'picking_evidence_type': '拣货单',
            'picking_evidence_value': '拣货单号：JH20260601005，库位：A-05-08',
            'has_return_log': True,
        },
        {
            'order_no': 'CK20260601006',
            'customer_name': '华中区-武汉仓配',
            'status': OrderStatus.RESUBMITTED,
            'current_stage': ProcessStage.REVIEW_PACKING,
            'responsible_person': keeper2.name,
            'deadline': now + timedelta(hours=48),
            'warning_level': WarningLevel.NORMAL,
            'is_picking_done': True,
            'is_review_done': False,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU004', 'product_name': '智能手表S8', 'quantity': 20, 'unit_price': 1250.00, 'picked': 20},
                {'sku': 'SKU009', 'product_name': '智能手表充电器', 'quantity': 25, 'unit_price': 79.00, 'picked': 25},
            ],
            'exception_reason': '',
            'return_reason': '',
            'has_picking_evidence': True,
            'picking_evidence_type': '拣货单',
            'picking_evidence_value': '拣货单号：JH20260601006，库位：B-02-15',
            'has_resubmit_log': True,
        },
        {
            'order_no': 'CK20260601007',
            'customer_name': '东北区-哈尔滨联营',
            'status': OrderStatus.PENDING_SUBMIT,
            'current_stage': ProcessStage.OUTBOUND_HANDOVER,
            'responsible_person': keeper1.name,
            'deadline': now + timedelta(hours=60),
            'warning_level': WarningLevel.NORMAL,
            'is_picking_done': True,
            'is_review_done': True,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU001', 'product_name': '无线蓝牙耳机Pro', 'quantity': 100, 'unit_price': 290.00, 'picked': 100, 'reviewed': 100},
                {'sku': 'SKU006', 'product_name': '耳机收纳盒', 'quantity': 100, 'unit_price': 28.00, 'picked': 100, 'reviewed': 100},
                {'sku': 'SKU010', 'product_name': '耳机清洁套装', 'quantity': 50, 'unit_price': 45.00, 'picked': 50, 'reviewed': 50},
            ],
            'exception_reason': '',
            'return_reason': '',
            'has_picking_evidence': True,
            'picking_evidence_type': '拣货单',
            'picking_evidence_value': '拣货单号：JH20260601007，库位：A-01-03',
            'has_review_evidence': True,
            'review_evidence_type': '复核单',
            'review_evidence_value': '复核单号：FH20260601007，复核人：李库管',
        },
        {
            'order_no': 'CK20260601008',
            'customer_name': '西北区-西安加盟店',
            'status': OrderStatus.RETURNED,
            'current_stage': ProcessStage.OUTBOUND_HANDOVER,
            'responsible_person': keeper2.name,
            'deadline': now + timedelta(hours=18),
            'warning_level': WarningLevel.URGENT,
            'is_picking_done': True,
            'is_review_done': True,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU007', 'product_name': '便携充电宝20000mAh', 'quantity': 40, 'unit_price': 155.00, 'picked': 40, 'reviewed': 38},
                {'sku': 'SKU008', 'product_name': '充电线三合一', 'quantity': 60, 'unit_price': 32.00, 'picked': 60, 'reviewed': 60},
            ],
            'exception_reason': '复核差异：便携充电宝20000mAh 少2个；缺交接凭证',
            'return_reason': '出库交接凭证缺失，且复核数量有差异，请补充证据并核实数量后重新提交',
            'return_operator': manager.name,
            'has_picking_evidence': True,
            'picking_evidence_type': '拣货单',
            'picking_evidence_value': '拣货单号：JH20260601008，库位：B-04-22',
            'has_review_evidence': True,
            'review_evidence_type': '复核单',
            'review_evidence_value': '复核单号：FH20260601008，复核人：王库管',
            'has_return_log': True,
            'return_stage': ProcessStage.OUTBOUND_HANDOVER,
        },
        {
            'order_no': 'CK20260601009',
            'customer_name': '上海总部-内部调拨',
            'status': OrderStatus.PENDING_SUBMIT,
            'current_stage': ProcessStage.PICKING,
            'responsible_person': keeper1.name,
            'deadline': now + timedelta(hours=96),
            'warning_level': WarningLevel.NORMAL,
            'is_picking_done': False,
            'is_review_done': False,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU004', 'product_name': '智能手表S8', 'quantity': 10, 'unit_price': 1299.00},
                {'sku': 'SKU005', 'product_name': '手表表带运动款', 'quantity': 20, 'unit_price': 99.00},
                {'sku': 'SKU009', 'product_name': '智能手表充电器', 'quantity': 10, 'unit_price': 79.00},
            ],
            'exception_reason': '',
            'return_reason': '',
        },
        {
            'order_no': 'CK20260601010',
            'customer_name': '广东跨境-深圳保税仓',
            'status': OrderStatus.RESUBMITTED,
            'current_stage': ProcessStage.PICKING,
            'responsible_person': supervisor.name,
            'deadline': now + timedelta(hours=72),
            'warning_level': WarningLevel.WARNING,
            'is_picking_done': False,
            'is_review_done': False,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU011', 'product_name': '高端降噪耳机旗舰版', 'quantity': 25, 'unit_price': 899.00},
                {'sku': 'SKU012', 'product_name': '耳机便携包', 'quantity': 25, 'unit_price': 59.00},
            ],
            'exception_reason': '',
            'return_reason': '',
            'has_resubmit_log': True,
        },
        {
            'order_no': 'CK20260601011',
            'customer_name': '江浙沪-次日达专线',
            'status': OrderStatus.PENDING_SUBMIT,
            'current_stage': ProcessStage.OUTBOUND_HANDOVER,
            'responsible_person': keeper2.name,
            'deadline': now + timedelta(hours=6),
            'warning_level': WarningLevel.URGENT,
            'is_picking_done': True,
            'is_review_done': True,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU002', 'product_name': '快充充电器65W', 'quantity': 80, 'unit_price': 89.00, 'picked': 80, 'reviewed': 80},
                {'sku': 'SKU003', 'product_name': '数据线Type-C 1米', 'quantity': 160, 'unit_price': 19.90, 'picked': 160, 'reviewed': 160},
            ],
            'exception_reason': '',
            'return_reason': '',
            'has_picking_evidence': True,
            'picking_evidence_type': '拣货单',
            'picking_evidence_value': '拣货单号：JH20260601011，库位：A-02-07',
            'has_review_evidence': True,
            'review_evidence_type': '复核单',
            'review_evidence_value': '复核单号：FH20260601011，复核人：王库管',
        },
        {
            'order_no': 'CK20260601012',
            'customer_name': '西南区-成都联营',
            'status': OrderStatus.RETURNED,
            'current_stage': ProcessStage.PICKING,
            'responsible_person': keeper1.name,
            'deadline': now - timedelta(hours=12),
            'warning_level': WarningLevel.OVERDUE,
            'is_picking_done': False,
            'is_review_done': False,
            'is_handover_done': False,
            'items': [
                {'sku': 'SKU007', 'product_name': '便携充电宝20000mAh', 'quantity': 50, 'unit_price': 159.00},
                {'sku': 'SKU010', 'product_name': '耳机清洁套装', 'quantity': 100, 'unit_price': 45.00},
            ],
            'exception_reason': '库存盘点中，暂无法拣货；已逾期',
            'return_reason': '库存异常，需等待盘点完成后重新安排拣货',
            'return_operator': supervisor.name,
            'has_return_log': True,
            'return_stage': ProcessStage.PICKING,
        },
    ]

    for od in orders_data:
        items_data = od.pop('items')
        has_picking_evidence = od.pop('has_picking_evidence', False)
        picking_evidence_type = od.pop('picking_evidence_type', '')
        picking_evidence_value = od.pop('picking_evidence_value', '')
        has_review_evidence = od.pop('has_review_evidence', False)
        review_evidence_type = od.pop('review_evidence_type', '')
        review_evidence_value = od.pop('review_evidence_value', '')
        has_return_log = od.pop('has_return_log', False)
        has_resubmit_log = od.pop('has_resubmit_log', False)
        return_stage = od.pop('return_stage', '')

        total_qty = sum(it['quantity'] for it in items_data)
        total_amt = sum(it['quantity'] * it['unit_price'] for it in items_data)

        order = OutboundOrder.objects.create(
            **od,
            total_quantity=total_qty,
            total_amount=total_amt,
        )

        for it in items_data:
            OrderItem.objects.create(
                order=order,
                sku=it['sku'],
                product_name=it['product_name'],
                quantity=it['quantity'],
                unit_price=it['unit_price'],
                picked_quantity=it.get('picked', 0),
                reviewed_quantity=it.get('reviewed', 0),
            )

        if has_picking_evidence:
            Evidence.objects.create(
                order=order,
                stage=ProcessStage.PICKING,
                evidence_type=picking_evidence_type,
                evidence_value=picking_evidence_value,
                operator=od['responsible_person'],
            )

        if has_review_evidence:
            Evidence.objects.create(
                order=order,
                stage=ProcessStage.REVIEW_PACKING,
                evidence_type=review_evidence_type,
                evidence_value=review_evidence_value,
                operator=od['responsible_person'],
            )

        if has_return_log:
            stage = return_stage or od['current_stage']
            StatusLog.objects.create(
                order=order,
                from_status=OrderStatus.PENDING_SUBMIT,
                to_status=OrderStatus.RETURNED,
                from_stage=stage,
                to_stage=stage,
                operator=od['return_operator'],
                operator_role=Role.WAREHOUSE_SUPERVISOR if '主管' in od['return_operator'] else Role.OPERATION_MANAGER,
                remark=od['return_reason'],
            )
            OperationLog.objects.create(
                order=order,
                stage=stage,
                action='退回',
                operator=od['return_operator'],
                operator_role=Role.WAREHOUSE_SUPERVISOR if '主管' in od['return_operator'] else Role.OPERATION_MANAGER,
                detail=f'退回原因：{od["return_reason"]}',
            )

        if has_resubmit_log:
            StatusLog.objects.create(
                order=order,
                from_status=OrderStatus.RETURNED,
                to_status=OrderStatus.RESUBMITTED,
                from_stage=od['current_stage'],
                to_stage=od['current_stage'],
                operator=od['responsible_person'],
                operator_role=Role.WAREHOUSE_KEEPER,
                remark='补正后重新提交',
            )
            StatusLog.objects.create(
                order=order,
                from_status=OrderStatus.PENDING_SUBMIT,
                to_status=OrderStatus.RETURNED,
                from_stage=od['current_stage'],
                to_stage=od['current_stage'],
                operator=supervisor.name,
                operator_role=Role.WAREHOUSE_SUPERVISOR,
                remark='初次审核退回（历史记录）',
            )
            OperationLog.objects.create(
                order=order,
                stage=od['current_stage'],
                action='重新提交',
                operator=od['responsible_person'],
                operator_role=Role.WAREHOUSE_KEEPER,
                detail='补正后重新提交',
            )

        if od['is_picking_done'] and not has_return_log:
            OperationLog.objects.create(
                order=order,
                stage=ProcessStage.PICKING,
                action='拣货提交',
                operator=od['responsible_person'],
                operator_role=Role.WAREHOUSE_KEEPER,
                detail=f'拣货完成，共{len(items_data)}个SKU',
            )

        if od['is_review_done']:
            OperationLog.objects.create(
                order=order,
                stage=ProcessStage.REVIEW_PACKING,
                action='复核提交',
                operator=od['responsible_person'],
                operator_role=Role.WAREHOUSE_KEEPER,
                detail=f'复核完成，共{len(items_data)}个SKU',
            )

        print(f"  ✓ {od['order_no']} - {od['customer_name']} - {order.get_status_display()} - {order.get_current_stage_display()} - {order.get_warning_level_display()}")

    print("\n[4/5] 同步预警等级...")
    for order in OutboundOrder.objects.all():
        order.update_warning_level()
        order.save()
    print("  ✓ 预警等级已同步")

    print("\n[4.5/5] 补充权限拦截和异常场景样例...")

    order_002 = OutboundOrder.objects.get(order_no='CK20260601002')
    OperationLog.objects.create(
        order=order_002,
        stage=ProcessStage.PICKING,
        action='权限拦截-拣货提交',
        operator=supervisor.name,
        operator_role=Role.WAREHOUSE_SUPERVISOR,
        detail='尝试提交拣货被拦截：权限不足，只有 库管员 可以执行此操作',
        created_at=now - timedelta(hours=2),
    )
    OperationLog.objects.create(
        order=order_002,
        stage=ProcessStage.PICKING,
        action='环节拦截-复核提交',
        operator=keeper1.name,
        operator_role=Role.WAREHOUSE_KEEPER,
        detail='尝试提交复核被拦截：请先完成拣货任务',
        created_at=now - timedelta(hours=1),
    )
    print("  ✓ CK20260601002 已添加权限拦截记录（主管尝试拣货、跳环节复核）")

    order_004 = OutboundOrder.objects.get(order_no='CK20260601004')
    OperationLog.objects.create(
        order=order_004,
        stage=ProcessStage.PICKING,
        action='拣货提交',
        operator=keeper1.name,
        operator_role=Role.WAREHOUSE_KEEPER,
        detail='拣货完成，共2个SKU，异常：拣货缺件：便携充电宝20000mAh、充电线三合一',
        created_at=now - timedelta(hours=8),
    )
    OperationLog.objects.create(
        order=order_004,
        stage=ProcessStage.PICKING,
        action='权限拦截-退回',
        operator=keeper1.name,
        operator_role=Role.WAREHOUSE_KEEPER,
        detail='尝试退回被拦截：权限不足，只有 仓储主管/运营经理 可以执行此操作',
        created_at=now - timedelta(hours=7),
    )
    order_004.exception_reason = '库存不足，待补货；拣货缺件：便携充电宝20000mAh、充电线三合一；缺证据：无拣货凭证'
    order_004.is_picking_done = False
    order_004.save()
    print("  ✓ CK20260601004 已补充缺证据/逾期场景记录")

    order_005 = OutboundOrder.objects.get(order_no='CK20260601005')
    OperationLog.objects.create(
        order=order_005,
        stage=ProcessStage.REVIEW_PACKING,
        action='环节拦截-出库交接',
        operator=keeper2.name,
        operator_role=Role.WAREHOUSE_KEEPER,
        detail='尝试提交出库交接被拦截：请先完成复核打包',
        created_at=now - timedelta(hours=3),
    )
    OperationLog.objects.create(
        order=order_005,
        stage=ProcessStage.REVIEW_PACKING,
        action='权限拦截-重新提交',
        operator=supervisor.name,
        operator_role=Role.WAREHOUSE_SUPERVISOR,
        detail='尝试重新提交被拦截：权限不足，只有 库管员 可以执行此操作',
        created_at=now - timedelta(hours=2),
    )
    print("  ✓ CK20260601005 已补充状态冲突/退回补正场景记录")

    order_008 = OutboundOrder.objects.get(order_no='CK20260601008')
    OperationLog.objects.create(
        order=order_008,
        stage=ProcessStage.OUTBOUND_HANDOVER,
        action='权限拦截-退回',
        operator=supervisor.name,
        operator_role=Role.WAREHOUSE_SUPERVISOR,
        detail='尝试退回被拦截：仓储主管只能在拣货或复核环节退回，出库交接环节请联系运营经理',
        created_at=now - timedelta(hours=4),
    )
    print("  ✓ CK20260601008 已补充仓储主管跨环节权限拦截记录")

    order_012 = OutboundOrder.objects.get(order_no='CK20260601012')
    OperationLog.objects.create(
        order=order_012,
        stage=ProcessStage.PICKING,
        action='拣货提交',
        operator=keeper2.name,
        operator_role=Role.WAREHOUSE_KEEPER,
        detail='拣货完成，共2个SKU，异常：库存盘点中，暂无法拣货；已逾期',
        created_at=now - timedelta(hours=20),
    )
    OperationLog.objects.create(
        order=order_012,
        stage=ProcessStage.PICKING,
        action='退回',
        operator=supervisor.name,
        operator_role=Role.WAREHOUSE_SUPERVISOR,
        detail='退回原因：库存异常，需等待盘点完成后重新安排拣货',
        created_at=now - timedelta(hours=14),
    )
    print("  ✓ CK20260601012 已补充逾期+退回补正场景记录")

    order_010 = OutboundOrder.objects.get(order_no='CK20260601010')
    OperationLog.objects.create(
        order=order_010,
        stage=ProcessStage.PICKING,
        action='退回',
        operator=supervisor.name,
        operator_role=Role.WAREHOUSE_SUPERVISOR,
        detail='退回原因：初次审核退回（历史记录）',
        created_at=now - timedelta(days=2),
    )
    OperationLog.objects.create(
        order=order_010,
        stage=ProcessStage.PICKING,
        action='重新提交',
        operator=supervisor.name,
        operator_role=Role.WAREHOUSE_KEEPER,
        detail='补正后重新提交',
        created_at=now - timedelta(days=1),
    )
    print("  ✓ CK20260601010 已补充重新提交场景完整记录")

    print("\n[4.6/5] 补充批量退回和跨环节操作样例...")

    order_003 = OutboundOrder.objects.get(order_no='CK20260601003')
    OperationLog.objects.create(
        order=order_003,
        stage=ProcessStage.REVIEW_PACKING,
        action='权限拦截-批量退回',
        operator=keeper1.name,
        operator_role=Role.WAREHOUSE_KEEPER,
        detail='尝试批量退回被拦截：权限不足，只有 仓储主管/运营经理 可以执行此操作',
        created_at=now - timedelta(hours=6),
    )
    order_009 = OutboundOrder.objects.get(order_no='CK20260601009')
    OperationLog.objects.create(
        order=order_009,
        stage=ProcessStage.PICKING,
        action='权限拦截-批量退回',
        operator=keeper1.name,
        operator_role=Role.WAREHOUSE_KEEPER,
        detail='尝试批量退回被拦截：权限不足，只有 仓储主管/运营经理 可以执行此操作',
        created_at=now - timedelta(hours=6),
    )
    print("  ✓ 库管员批量退回拦截记录已补充（CK20260601003、CK20260601009）")

    order_011 = OutboundOrder.objects.get(order_no='CK20260601011')
    OperationLog.objects.create(
        order=order_011,
        stage=ProcessStage.OUTBOUND_HANDOVER,
        action='权限拦截-批量退回',
        operator=supervisor.name,
        operator_role=Role.WAREHOUSE_SUPERVISOR,
        detail='尝试批量退回被拦截：仓储主管只能在拣货或复核环节退回，出库交接环节请联系运营经理',
        created_at=now - timedelta(hours=5),
    )
    print("  ✓ 仓储主管交接环节批量退回拦截记录已补充（CK20260601011）")

    OperationLog.objects.create(
        order=order_011,
        stage=ProcessStage.OUTBOUND_HANDOVER,
        action='权限拦截-退回',
        operator=supervisor.name,
        operator_role=Role.WAREHOUSE_SUPERVISOR,
        detail='尝试单条退回被拦截：仓储主管只能在拣货或复核环节退回，出库交接环节请联系运营经理',
        created_at=now - timedelta(hours=5, minutes=10),
    )
    print("  ✓ 仓储主管交接环节单条退回拦截记录已补充（CK20260601011）")

    Evidence.objects.create(
        order=order_011,
        stage=ProcessStage.OUTBOUND_HANDOVER,
        evidence_type='remark',
        evidence_value='张主管尝试退回出库交接环节单据被拦截记录',
        operator=supervisor.name,
        created_at=now - timedelta(hours=5),
    )

    OperationLog.objects.create(
        order=order_011,
        stage=ProcessStage.OUTBOUND_HANDOVER,
        action='批量退回',
        operator=manager.name,
        operator_role=Role.OPERATION_MANAGER,
        detail='批量退回：月底出库交接凭证不完整，含异常说明：司机未签收回执、配送单与系统数量不一致',
        created_at=now - timedelta(hours=3),
    )
    StatusLog.objects.create(
        order=order_011,
        from_status='pending_submit',
        to_status='returned',
        from_stage='outbound_handover',
        to_stage='outbound_handover',
        operator=manager.name,
        operator_role=Role.OPERATION_MANAGER,
        remark='月底出库交接凭证不完整',
        created_at=now - timedelta(hours=3),
    )
    Evidence.objects.create(
        order=order_011,
        stage=ProcessStage.OUTBOUND_HANDOVER,
        evidence_type='document',
        evidence_value='BATCH-RETURN-20260616-001 运营经理批量退回交接环节单据',
        operator=manager.name,
        created_at=now - timedelta(hours=3),
    )
    order_011.status = OrderStatus.RETURNED
    order_011.return_reason = '月底出库交接凭证不完整'
    order_011.return_operator = manager.name
    order_011.exception_reason = '司机未签收回执、配送单与系统数量不一致'
    order_011.save()
    print("  ✓ 运营经理交接环节批量退回成功记录已补充（CK20260601011）")

    order_003_again = OutboundOrder.objects.get(order_no='CK20260601003')
    OperationLog.objects.create(
        order=order_003_again,
        stage=ProcessStage.REVIEW_PACKING,
        action='批量退回',
        operator=supervisor.name,
        operator_role=Role.WAREHOUSE_SUPERVISOR,
        detail='批量退回：复核环节发现包装破损，整批退回重新打包',
        created_at=now - timedelta(hours=2),
    )
    StatusLog.objects.create(
        order=order_003_again,
        from_status='pending_submit',
        to_status='returned',
        from_stage='review_packing',
        to_stage='review_packing',
        operator=supervisor.name,
        operator_role=Role.WAREHOUSE_SUPERVISOR,
        remark='复核环节发现包装破损，整批退回重新打包',
        created_at=now - timedelta(hours=2),
    )
    Evidence.objects.create(
        order=order_003_again,
        stage=ProcessStage.REVIEW_PACKING,
        evidence_type='photo',
        evidence_value='PHOTO-20260616-007 外包装破损现场照片',
        operator=supervisor.name,
        created_at=now - timedelta(hours=2),
    )
    order_003_again.status = OrderStatus.RETURNED
    order_003_again.return_reason = '复核环节发现包装破损，整批退回重新打包'
    order_003_again.return_operator = supervisor.name
    order_003_again.exception_reason = '3件外箱挤压变形、封箱胶带开裂'
    order_003_again.save()
    print("  ✓ 仓储主管复核环节批量退回成功记录已补充（CK20260601003）")

    print("\n[5/5] 验证数据...")
    print(f"  ✓ 用户数: {User.objects.count()}")
    print(f"  ✓ 出库单数: {OutboundOrder.objects.count()}")
    print(f"  ✓ 商品明细数: {OrderItem.objects.count()}")
    print(f"  ✓ 证据记录数: {Evidence.objects.count()}")
    print(f"  ✓ 状态变更记录数: {StatusLog.objects.count()}")
    print(f"  ✓ 操作日志数: {OperationLog.objects.count()}")

    status_counts = {}
    for s in OrderStatus:
        status_counts[s.label] = OutboundOrder.objects.filter(status=s.value).count()
    print(f"  ✓ 状态分布: {status_counts}")

    stage_counts = {}
    for s in ProcessStage:
        stage_counts[s.label] = OutboundOrder.objects.filter(current_stage=s.value).count()
    print(f"  ✓ 环节分布: {stage_counts}")

    warning_counts = {}
    for w in WarningLevel:
        warning_counts[w.label] = OutboundOrder.objects.filter(warning_level=w.value).count()
    print(f"  ✓ 预警分布: {warning_counts}")

    print("\n" + "=" * 60)
    print("初始化完成！")
    print("=" * 60)

    print("\n=== 演示账号 ===")
    print(f"  库管员: {keeper1.username} / {keeper1.name}")
    print(f"  库管员: {keeper2.username} / {keeper2.name}")
    print(f"  仓储主管: {supervisor.username} / {supervisor.name}")
    print(f"  运营经理: {manager.username} / {manager.name}")

    print("\n=== 异常场景入口 ===")
    print("  1. 缺证据：CK20260601004（库存不足待补货，逾期，拣货缺件，无拣货凭证）")
    print("  2. 逾期：CK20260601004、CK20260601012（已退回，盘点中）")
    print("  3. 退回补正：CK20260601005（拣货缺件退回）、CK20260601008（交接凭证缺失+复核差异）")
    print("  4. 重新提交：CK20260601006、CK20260601010（完整退回复审轨迹）")
    print("  5. 状态冲突：CK20260601005（已退回但在复核环节）")
    print("  6. 紧急预警：CK20260601002、CK20260601005、CK20260601008、CK20260601011")
    print("  7. 权限拦截：")
    print("     - CK20260601002：主管尝试拣货、跳环节复核（操作记录可见）")
    print("     - CK20260601004：库管员尝试退回被拦截")
    print("     - CK20260601005：主管尝试重新提交被拦截、跳环节交接被拦截")
    print("     - CK20260601008：仓储主管在交接环节退回被拦截")
    print("     - CK20260601003、CK20260601009：库管员批量退回被拦截")
    print("     - CK20260601011：主管交接环节批量/单条退回被拦截、运营经理交接批量退回成功")
    print("  8. 批量退回成功场景：")
    print("     - CK20260601011：运营经理交接环节批量退回成功")
    print("     - CK20260601003：主管复核环节批量退回成功")

    print("\n=== 角色职责 ===")
    print("  库管员：拣货、复核、交接操作")
    print("  仓储主管：退回审核（仓储环节）")
    print("  运营经理：归档、退回审核（运营环节）")

    print("\n")


if __name__ == '__main__':
    init_database()
