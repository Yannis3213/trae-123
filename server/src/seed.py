import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.database import init_db, get_db
from src.auth import generate_password_hash

def seed_users(cursor):
    users = [
        ('planner01', generate_password_hash('123456'), '张计划', 'planner', '生产计划部'),
        ('director01', generate_password_hash('123456'), '李主任', 'director', '第一车间'),
        ('manager01', generate_password_hash('123456'), '王经理', 'manager', '厂务部'),
    ]
    cursor.executemany('''
        INSERT OR IGNORE INTO users (username, password, name, role, department)
        VALUES (?, ?, ?, ?, ?)
    ''', users)
    print('用户数据初始化完成')

def seed_orders(cursor):
    orders = [
        {
            'order_no': 'INSP-2026-06001',
            'business_line': 'inspection',
            'material_name': '电机轴承',
            'material_code': 'BM-001',
            'supplier': '上海轴承有限公司',
            'quantity': 500,
            'unit': '套',
            'plan_date': '2026-06-10',
            'deadline': '2026-06-15',
            'status': 'pending',
            'inspection_result': None,
            'defect_judgment': None,
            'lack_material': 0,
            'abnormal_reason': None,
            'evidence': '待检验',
            'created_by': 1,
            'current_handler': 2,
            'previous_handler_id': None,
            'previous_comment': None,
            'audit_remark': None,
            'is_overdue': 0,
            'is_concurrent_conflict': 0,
            'conflict_version': 1,
            'batch_no': 'BATCH-06-A',
            'production_order': 'PO-2026-06-001',
            'remark': '正常来料，等待车间主任处理检验'
        },
        {
            'order_no': 'INSP-2026-06002',
            'business_line': 'inspection',
            'material_name': '高压电缆',
            'material_code': 'DL-002',
            'supplier': '江苏电缆集团',
            'quantity': 200,
            'unit': '米',
            'plan_date': '2026-06-05',
            'deadline': '2026-06-10',
            'status': 'pending',
            'inspection_result': None,
            'defect_judgment': None,
            'lack_material': 1,
            'abnormal_reason': '缺材料：规格 4mm² 到货不足，差 50 米',
            'evidence': '送货单与实际收货不符，已拍照留存',
            'created_by': 1,
            'current_handler': 2,
            'previous_handler_id': 1,
            'previous_comment': '材料不全，请车间主任核实后补正',
            'audit_remark': None,
            'is_overdue': 1,
            'is_concurrent_conflict': 0,
            'conflict_version': 1,
            'batch_no': 'BATCH-06-A',
            'production_order': 'PO-2026-06-002',
            'remark': '【演示数据-缺材料/逾期】超过截止日期 9 天，月底批量处理时不能整批放行'
        },
        {
            'order_no': 'INSP-2026-06003',
            'business_line': 'defect',
            'material_name': '精密齿轮',
            'material_code': 'CL-003',
            'supplier': '浙江精密机械',
            'quantity': 1000,
            'unit': '个',
            'plan_date': '2026-06-08',
            'deadline': '2026-06-12',
            'status': 'returned',
            'inspection_result': 'unqualified',
            'defect_judgment': 'pending',
            'lack_material': 0,
            'abnormal_reason': '不良判定退回：齿轮齿面硬度不达标',
            'evidence': '硬度检测报告不合格，已附检测报告',
            'created_by': 1,
            'current_handler': 2,
            'previous_handler_id': 3,
            'previous_comment': '厂务复核退回：请重新检测并补充硬度值证据链',
            'audit_remark': '硬度检测报告显示 HRC48-50，低于要求的 HRC55',
            'is_overdue': 0,
            'is_concurrent_conflict': 0,
            'conflict_version': 2,
            'batch_no': 'BATCH-06-B',
            'production_order': 'PO-2026-06-003',
            'remark': '【演示数据-退回】已被厂务经理退回，等待重新处理'
        },
        {
            'order_no': 'INSP-2026-06004',
            'business_line': 'defect',
            'material_name': '密封圈',
            'material_code': 'MF-004',
            'supplier': '广州橡胶制品厂',
            'quantity': 3000,
            'unit': '只',
            'plan_date': '2026-06-09',
            'deadline': '2026-06-13',
            'status': 'approved',
            'inspection_result': 'partial',
            'defect_judgment': 'confirmed',
            'lack_material': 0,
            'abnormal_reason': '部分不良：批次中有 150 只存在老化裂纹',
            'evidence': '不良品已隔离，检测照片已上传',
            'created_by': 1,
            'current_handler': 3,
            'previous_handler_id': 2,
            'previous_comment': '车间主任确认不良品 150 只，建议让步接收',
            'audit_remark': '不良率 5%，在可接受范围内',
            'is_overdue': 0,
            'is_concurrent_conflict': 1,
            'conflict_version': 3,
            'batch_no': 'BATCH-06-B',
            'production_order': 'PO-2026-06-004',
            'remark': '【演示数据-并发冲突】多人同时编辑，当前为最新版本'
        },
        {
            'order_no': 'INSP-2026-06005',
            'business_line': 'registration',
            'material_name': '控制面板',
            'material_code': 'MKB-005',
            'supplier': '深圳电子科技',
            'quantity': 100,
            'unit': '台',
            'plan_date': '2026-06-11',
            'deadline': '2026-06-14',
            'status': 'synced',
            'inspection_result': 'qualified',
            'defect_judgment': 'excluded',
            'lack_material': 0,
            'abnormal_reason': None,
            'evidence': '全检合格，出厂检验报告齐全',
            'created_by': 1,
            'current_handler': None,
            'previous_handler_id': 3,
            'previous_comment': '厂务经理复核通过，已同步 ERP',
            'audit_remark': '单据完整闭环，已同步至财务系统',
            'is_overdue': 0,
            'is_concurrent_conflict': 0,
            'conflict_version': 1,
            'batch_no': 'BATCH-06-C',
            'production_order': 'PO-2026-06-005',
            'remark': '【示例-已闭环】完整走完全流程'
        },
        {
            'order_no': 'INSP-2026-06006',
            'business_line': 'registration',
            'material_name': '液压阀组',
            'material_code': 'YF-006',
            'supplier': '山东液压机械',
            'quantity': 50,
            'unit': '组',
            'plan_date': '2026-06-01',
            'deadline': '2026-06-05',
            'status': 'pending',
            'inspection_result': None,
            'defect_judgment': None,
            'lack_material': 1,
            'abnormal_reason': '缺配套说明书及合格证',
            'evidence': '开箱视频已拍摄，缺少资料',
            'created_by': 1,
            'current_handler': 2,
            'previous_handler_id': None,
            'previous_comment': None,
            'audit_remark': None,
            'is_overdue': 1,
            'is_concurrent_conflict': 0,
            'conflict_version': 1,
            'batch_no': 'BATCH-06-A',
            'production_order': 'PO-2026-06-006',
            'remark': '【演示数据-逾期/缺材料】已逾期 14 天，月底批量需单独处理'
        },
        {
            'order_no': 'INSP-2026-06007',
            'business_line': 'inspection',
            'material_name': '散热风扇',
            'material_code': 'FS-007',
            'supplier': '东莞通风设备',
            'quantity': 800,
            'unit': '台',
            'plan_date': '2026-06-12',
            'deadline': '2026-06-16',
            'status': 'approved',
            'inspection_result': 'qualified',
            'defect_judgment': 'excluded',
            'lack_material': 0,
            'abnormal_reason': None,
            'evidence': '噪音和转速检测全合格',
            'created_by': 1,
            'current_handler': 3,
            'previous_handler_id': 2,
            'previous_comment': '车间主任：风扇性能检测全部合格，800 台通过',
            'audit_remark': None,
            'is_overdue': 0,
            'is_concurrent_conflict': 0,
            'conflict_version': 1,
            'batch_no': 'BATCH-06-B',
            'production_order': 'PO-2026-06-007',
            'remark': '审核通过，等待厂务复核同步'
        },
        {
            'order_no': 'INSP-2026-06008',
            'business_line': 'defect',
            'material_name': '不锈钢外壳',
            'material_code': 'WK-008',
            'supplier': '佛山不锈钢制品',
            'quantity': 150,
            'unit': '个',
            'plan_date': '2026-06-07',
            'deadline': '2026-06-11',
            'status': 'pending',
            'inspection_result': 'unqualified',
            'defect_judgment': None,
            'lack_material': 0,
            'abnormal_reason': '外壳表面划痕超标，不良判定待完成',
            'evidence': '划痕检测表 + 样品照片',
            'created_by': 1,
            'current_handler': 2,
            'previous_handler_id': None,
            'previous_comment': None,
            'audit_remark': None,
            'is_overdue': 1,
            'is_concurrent_conflict': 1,
            'conflict_version': 2,
            'batch_no': 'BATCH-06-A',
            'production_order': 'PO-2026-06-008',
            'remark': '【演示数据-并发冲突/逾期】多人编辑+逾期'
        }
    ]
    for o in orders:
        columns = ','.join(o.keys())
        placeholders = ','.join(['?' for _ in o])
        cursor.execute(f'INSERT OR IGNORE INTO inspection_orders ({columns}) VALUES ({placeholders})', list(o.values()))
    print('来料检验单数据初始化完成（含缺材料/逾期/退回/并发冲突演示数据）')

def seed_audit_trails(cursor):
    trails = [
        (5, '创建', None, 'pending', 1, '张计划', 'planner', '创建控制面板来料检验登记单', None, None, '192.168.1.10'),
        (5, '检验处理', 'pending', 'approved', 2, '李主任', 'director', '全检合格，出厂检验报告齐全', None, None, '192.168.1.11'),
        (5, '复核同步', 'approved', 'synced', 3, '王经理', 'manager', '复核通过，已同步 ERP 系统', None, None, '192.168.1.12'),
        (2, '创建', None, 'pending', 1, '张计划', 'planner', '创建高压电缆来料检验单', '缺材料：规格 4mm² 到货不足，差 50 米', None, '192.168.1.10'),
        (2, '补正', 'pending', 'pending', 1, '张计划', 'planner', '补充送货单扫描件和沟通记录截图', None, '更新附件：补充送货单缺失说明', '192.168.1.10'),
        (3, '创建', None, 'pending', 1, '张计划', 'planner', '创建精密齿轮不良判定单', None, None, '192.168.1.10'),
        (3, '不良判定', 'pending', 'approved', 2, '李主任', 'director', '判定齿轮硬度不达标', '不良品占比约 15%，硬度报告不合格', None, '192.168.1.11'),
        (3, '退回', 'approved', 'returned', 3, '王经理', 'manager', '证据不足，退回重新检测', '需补充多批次硬度检测报告', None, '192.168.1.12'),
        (4, '创建', None, 'pending', 1, '张计划', 'planner', '创建密封圈不良判定单', None, None, '192.168.1.10'),
        (4, '不良判定', 'pending', 'approved', 2, '李主任', 'director', '确认 150 只存在老化裂纹，建议让步接收', '不良率 5% 在阈值内', None, '192.168.1.11'),
        (7, '创建', None, 'pending', 1, '张计划', 'planner', '创建散热风扇来料检验单', None, None, '192.168.1.10'),
        (7, '检验处理', 'pending', 'approved', 2, '李主任', 'director', '噪音和转速检测全部合格', None, None, '192.168.1.11'),
        (8, '创建', None, 'pending', 1, '张计划', 'planner', '创建不锈钢外壳不良判定单', None, None, '192.168.1.10'),
    ]
    cursor.executemany('''
        INSERT OR IGNORE INTO audit_trails
        (order_id, action_type, old_status, new_status, action_user_id, action_user_name, action_user_role, comment, abnormal_reason, correction_detail, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', trails)
    print('审计轨迹数据初始化完成')

def seed_attachments(cursor):
    attachments = [
        (5, '出厂检验报告.pdf', '/uploads/report_mkb005.pdf', 1024000, 'application/pdf', 1, '张计划', 'create'),
        (5, '全检合格单.jpg', '/uploads/qc_pass_005.jpg', 512000, 'image/jpeg', 2, '李主任', 'process'),
        (5, 'ERP同步凭证.pdf', '/uploads/erp_sync_005.pdf', 256000, 'application/pdf', 3, '王经理', 'review'),
        (2, '送货单扫描件.pdf', '/uploads/delivery_dl002.pdf', 768000, 'application/pdf', 1, '张计划', 'correction'),
        (2, '缺料沟通截图.png', '/uploads/shortage_dl002.png', 384000, 'image/png', 1, '张计划', 'correction'),
        (3, '硬度检测报告.xlsx', '/uploads/hardness_cl003.xlsx', 204800, 'application/vnd.ms-excel', 2, '李主任', 'process'),
        (3, '不合格照片.zip', '/uploads/defect_cl003.zip', 2048000, 'application/zip', 2, '李主任', 'process'),
        (4, '老化裂纹照片集.zip', '/uploads/cracks_mf004.zip', 3072000, 'application/zip', 2, '李主任', 'process'),
        (7, '转速测试报告.pdf', '/uploads/rpm_fs007.pdf', 512000, 'application/pdf', 2, '李主任', 'process'),
        (8, '划痕检测表.xlsx', '/uploads/scratch_wk008.xlsx', 256000, 'application/vnd.ms-excel', 2, '李主任', 'process'),
    ]
    cursor.executemany('''
        INSERT OR IGNORE INTO attachments
        (order_id, file_name, file_path, file_size, file_type, upload_user_id, upload_user_name, stage)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ''', attachments)
    print('附件数据初始化完成')

def run_seed():
    init_db()
    conn = get_db()
    cursor = conn.cursor()
    try:
        seed_users(cursor)
        seed_orders(cursor)
        seed_audit_trails(cursor)
        seed_attachments(cursor)
        conn.commit()
        print('\n=========== 种子数据全部执行完成 ===========')
        print('演示账号：')
        print('  生产计划员 (创建/补正): planner01 / 123456')
        print('  车间主任   (处理)     : director01 / 123456')
        print('  厂务经理   (复核)     : manager01 / 123456')
        print('异常入口（演示数据）：')
        print('  缺材料   : INSP-2026-06002, INSP-2026-06006')
        print('  逾期     : INSP-2026-06002, INSP-2026-06006, INSP-2026-06008')
        print('  退回     : INSP-2026-06003')
        print('  并发冲突 : INSP-2026-06004, INSP-2026-06008')
        print('============================================\n')
    except Exception as e:
        conn.rollback()
        print(f'种子数据执行失败: {e}')
        raise
    finally:
        conn.close()

if __name__ == '__main__':
    run_seed()
