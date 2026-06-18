import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.database import init_db, get_db
from src.auth import generate_password_hash

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOAD_DIR = os.path.join(BASE_DIR, 'uploads')
os.makedirs(UPLOAD_DIR, exist_ok=True)


def _write_demo_file(filename: str, content: str = '') -> int:
    path = os.path.join(UPLOAD_DIR, filename)
    if not content:
        sample_texts = {
            'pdf': '%PDF-1.4\n% 演示 PDF 文件（实际项目中为真实扫描件）\n生产计划部来料检验附件\n' + 'DUMMY' * 1000,
            'jpg': '\xff\xd8\xff\xe0 演示 JPG 文件（质检报告照片）\n实际项目中存储真实图像数据\n' + 'DUMMY_IMAGE_BYTES' * 500,
            'png': '\x89PNG\r\n\x1a\n 演示 PNG 文件（截图/检测图表）\n' + 'DUMMY_PNG_BYTES' * 500,
            'xlsx': 'PK 演示 Excel 文件（检测数据表格）\n来料检验参数记录表\n' + 'DUMMY_XLSX' * 500,
            'zip': 'PK\x03\x04 演示 ZIP 文件（照片合集/压缩包）\n多份检测资料合集\n' + 'DUMMY_ZIP' * 800,
        }
        ext = filename.rsplit('.', 1)[-1].lower()
        content = sample_texts.get(ext, f'演示附件文件 - {filename}\n实际项目中存储真实文件内容。\n' + 'DEMO' * 500)
    with open(path, 'w', encoding='utf-8', errors='ignore') as f:
        f.write(content)
    return os.path.getsize(path)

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
            'status': 'synced',
            'inspection_result': 'qualified',
            'defect_judgment': 'excluded',
            'lack_material': 0,
            'abnormal_reason': None,
            'evidence': '检验报告齐全，尺寸和游隙检测合格',
            'created_by': 1,
            'current_handler': None,
            'previous_handler_id': 3,
            'previous_comment': '【月底批量】厂务复核同步 ERP 完成，单据闭环',
            'audit_remark': '月底批量处理：车间主任→检验合格，厂务经理→同步完成',
            'is_overdue': 0,
            'is_concurrent_conflict': 0,
            'conflict_version': 3,
            'batch_no': 'BATCH-DEMO-0603-MANAGER-SYNC',
            'production_order': 'PO-2026-06-001',
            'remark': '【示例-月底批量闭环】通过月底批量处理走完全流程'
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
            'audit_remark': '月底批量-0602批次失败：已逾期 9 天，且缺材料未处理，需补正后重新提交（批次 BATCH-DEMO-0602-PARTIAL）',
            'is_overdue': 1,
            'is_concurrent_conflict': 0,
            'conflict_version': 1,
            'batch_no': 'BATCH-DEMO-0602-PARTIAL',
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
            'audit_remark': '不良率 5%，在可接受范围内；月底批量复核失败：并发冲突版本不匹配，需刷新后手动处理（批次 BATCH-DEMO-0603）',
            'is_overdue': 0,
            'is_concurrent_conflict': 1,
            'conflict_version': 3,
            'batch_no': 'BATCH-DEMO-0603-MANAGER-SYNC',
            'production_order': 'PO-2026-06-004',
            'remark': '【演示数据-并发冲突】多人同时编辑，月底批量复核时版本冲突失败'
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
            'batch_no': None,
            'production_order': 'PO-2026-06-005',
            'remark': '【示例-已闭环】手动完整走完全流程（非批量）'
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
            'audit_remark': '月底批量-0602批次失败：已逾期 14 天，且登记业务线前检验/不良判定缺项，需先补正（批次 BATCH-DEMO-0602-PARTIAL）',
            'is_overdue': 1,
            'is_concurrent_conflict': 0,
            'conflict_version': 1,
            'batch_no': 'BATCH-DEMO-0602-PARTIAL',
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
            'status': 'synced',
            'inspection_result': 'qualified',
            'defect_judgment': 'excluded',
            'lack_material': 0,
            'abnormal_reason': None,
            'evidence': '噪音和转速检测全合格',
            'created_by': 1,
            'current_handler': None,
            'previous_handler_id': 3,
            'previous_comment': '厂务经理：复核通过，已同步 ERP',
            'audit_remark': '月底批量处理：车间主任→检验合格，厂务经理→同步完成（批次 BATCH-DEMO-0603）',
            'is_overdue': 0,
            'is_concurrent_conflict': 0,
            'conflict_version': 3,
            'batch_no': 'BATCH-DEMO-0603-MANAGER-SYNC',
            'production_order': 'PO-2026-06-007',
            'remark': '【示例-月底批量闭环】通过月底批量处理走完全流程'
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
            'audit_remark': '月底批量-全部逾期拦截：已超过截止日期 8 天，禁止整批放行',
            'is_overdue': 1,
            'is_concurrent_conflict': 1,
            'conflict_version': 2,
            'batch_no': 'BATCH-DEMO-0601-ALL-OVERDUE',
            'production_order': 'PO-2026-06-008',
            'remark': '【演示数据-并发冲突/逾期】多人编辑+逾期，月底批量全部拦截'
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
        (6, '创建', None, 'pending', 1, '张计划', 'planner', '创建电机配件来料检验单', None, None, '192.168.1.10'),
        (1, '创建', None, 'pending', 1, '张计划', 'planner', '创建触摸屏来料检验单', None, None, '192.168.1.10'),
        # === 批次 0601：全部逾期拦截 ===
        (2, '批量检验处理失败-全部逾期', 'pending', 'pending', 2, '李主任', 'director', '【月底批量-0601】逾期单据禁止整批放行，请逐条处理', '缺材料+逾期未处理', '批次 BATCH-DEMO-0601-ALL-OVERDUE', '192.168.1.11'),
        (6, '批量检验处理失败-全部逾期', 'pending', 'pending', 2, '李主任', 'director', '【月底批量-0601】逾期单据禁止整批放行，请逐条处理', '登记前未完成检验/不良判定', '批次 BATCH-DEMO-0601-ALL-OVERDUE', '192.168.1.11'),
        (8, '批量检验处理失败-全部逾期', 'pending', 'pending', 2, '李主任', 'director', '【月底批量-0601】逾期单据禁止整批放行，请逐条处理', '外壳划痕超标+逾期', '批次 BATCH-DEMO-0601-ALL-OVERDUE', '192.168.1.11'),
        # === 批次 0602：部分失败（主任处理）===
        (1, '批量检验处理成功', 'pending', 'approved', 2, '李主任', 'director', '【月底批量-0602】车间主任批量检验：合格通过', None, '批次 BATCH-DEMO-0602-PARTIAL', '192.168.1.11'),
        (7, '批量检验处理成功', 'pending', 'approved', 2, '李主任', 'director', '【月底批量-0602】车间主任批量检验：合格通过', None, '批次 BATCH-DEMO-0602-PARTIAL', '192.168.1.11'),
        (2, '批量检验处理失败-缺材料+逾期', 'pending', 'pending', 2, '李主任', 'director', '【月底批量-0602】已逾期 9 天，且缺材料未处理，请补正后再提交', '缺材料+逾期，批量失败', '批次 BATCH-DEMO-0602-PARTIAL', '192.168.1.11'),
        (6, '批量检验处理失败-前置条件不满足+逾期', 'pending', 'pending', 2, '李主任', 'director', '【月底批量-0602】已逾期 14 天，且登记前未完成检验/不良判定', 'registration 前置条件不满足+逾期，批量失败', '批次 BATCH-DEMO-0602-PARTIAL', '192.168.1.11'),
        # === 批次 0603：并发冲突（经理同步）===
        (1, '批量复核同步成功', 'approved', 'synced', 3, '王经理', 'manager', '【月底批量-0603】厂务经理批量同步 ERP 完成', None, '批次 BATCH-DEMO-0603-MANAGER-SYNC', '192.168.1.12'),
        (7, '批量复核同步成功', 'approved', 'synced', 3, '王经理', 'manager', '【月底批量-0603】厂务经理批量同步 ERP 完成', None, '批次 BATCH-DEMO-0603-MANAGER-SYNC', '192.168.1.12'),
        (4, '批量复核同步失败-并发冲突', 'approved', 'approved', 3, '王经理', 'manager', '【月底批量-0603】并发冲突版本不匹配，请刷新后重试', '冲突版本 v3，多人同时编辑', '批次 BATCH-DEMO-0603-MANAGER-SYNC', '192.168.1.12'),
    ]
    cursor.executemany('''
        INSERT OR IGNORE INTO audit_trails
        (order_id, action_type, old_status, new_status, action_user_id, action_user_name, action_user_role, comment, abnormal_reason, correction_detail, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', trails)
    print(f'审计轨迹数据初始化完成，共 {len(trails)} 条（含 {len([t for t in trails if "批量" in t[1]])} 条批量留痕）')


def seed_batch_records(cursor):
    batch_records = [
        (
            'BATCH-DEMO-0601-ALL-OVERDUE',
            3, 0, 3,
            '[]',
            '[{"id":2,"order_no":"INSP-2026-06002","reason":"逾期单据，月底禁止整批放行，请逐条处理（已逾期 9 天）"},{"id":6,"order_no":"INSP-2026-06006","reason":"逾期单据，月底禁止整批放行，请逐条处理（已逾期 14 天）"},{"id":8,"order_no":"INSP-2026-06008","reason":"逾期单据，月底禁止整批放行，请逐条处理（已逾期 8 天）"}]',
            2, '李主任',
            'all_overdue_blocked',
            '所选 3 张单据全部逾期（INSP-06002/06006/06008），月底集中处理时按规则禁止整批放行，已全部拦截并生成失败留痕，车间主任需逐条打开详情处理'
        ),
        (
            'BATCH-DEMO-0602-PARTIAL',
            4, 2, 2,
            '[{"id":1,"order_no":"INSP-2026-06001","status":"approved","remark":"检验合格，批量通过"},{"id":7,"order_no":"INSP-2026-06007","status":"approved","remark":"检验合格，批量通过"}]',
            '[{"id":6,"order_no":"INSP-2026-06006","reason":"已逾期 14 天，且登记业务线前未完成检验/不良判定，需先补正（批量失败）"},{"id":2,"order_no":"INSP-2026-06002","reason":"已逾期 9 天，且缺材料未处理，请补正后再提交（批量失败）"}]',
            2, '李主任',
            'partial_with_overdue',
            '4 张单据混合批量（含部分逾期）：INSP-06001/06007 检验合格批量通过；INSP-06006 因登记业务线前置条件不满足+逾期失败；INSP-06002 因缺材料+逾期失败；逾期单据共 2 张，单独失败留痕'
        ),
        (
            'BATCH-DEMO-0603-MANAGER-SYNC',
            3, 2, 1,
            '[{"id":1,"order_no":"INSP-2026-06001"},{"id":7,"order_no":"INSP-2026-06007"}]',
            '[{"id":4,"order_no":"INSP-2026-06004","reason":"并发冲突版本不匹配，请刷新后重试（当前冲突版本 v3）"}]',
            3, '王经理',
            'manager_sync_with_conflict',
            '厂务经理月底批量复核同步：INSP-06001/06007 成功同步 ERP 闭环；INSP-06004 因多人同时编辑产生并发冲突，失败后建议手动打开详情复核处理'
        ),
    ]
    for rec in batch_records:
        cursor.execute('''
            INSERT OR REPLACE INTO batch_records
            (batch_no, order_count, success_count, fail_count, success_details, fail_details, operator_id, operator_name, rule_type, audit_summary)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', rec)
    print(f'批量记录初始化完成，共 {len(batch_records)} 条（含逾期拦截/部分失败/并发冲突三类演示）')

def seed_attachments(cursor):
    attachments = [
        (5, '出厂检验报告.pdf', '/uploads/report_mkb005.pdf', 'application/pdf', 1, '张计划', 'create'),
        (5, '全检合格单.jpg', '/uploads/qc_pass_005.jpg', 'image/jpeg', 2, '李主任', 'process'),
        (5, 'ERP同步凭证.pdf', '/uploads/erp_sync_005.pdf', 'application/pdf', 3, '王经理', 'review'),
        (2, '送货单扫描件.pdf', '/uploads/delivery_dl002.pdf', 'application/pdf', 1, '张计划', 'correction'),
        (2, '缺料沟通截图.png', '/uploads/shortage_dl002.png', 'image/png', 1, '张计划', 'correction'),
        (3, '硬度检测报告.xlsx', '/uploads/hardness_cl003.xlsx', 'application/vnd.ms-excel', 2, '李主任', 'process'),
        (3, '不合格照片.zip', '/uploads/defect_cl003.zip', 'application/zip', 2, '李主任', 'process'),
        (4, '老化裂纹照片集.zip', '/uploads/cracks_mf004.zip', 'application/zip', 2, '李主任', 'process'),
        (7, '转速测试报告.pdf', '/uploads/rpm_fs007.pdf', 'application/pdf', 2, '李主任', 'process'),
        (8, '划痕检测表.xlsx', '/uploads/scratch_wk008.xlsx', 'application/vnd.ms-excel', 2, '李主任', 'process'),
        (6, '开箱验收视频说明.txt', '/uploads/unboxing_yf006.txt', 'text/plain', 1, '张计划', 'create'),
        (1, '送货单.pdf', '/uploads/delivery_bm001.pdf', 'application/pdf', 1, '张计划', 'create'),
        (1, '来料检验记录表.xlsx', '/uploads/inspection_bm001.xlsx', 'application/vnd.ms-excel', 2, '李主任', 'process'),
        (1, 'ERP同步凭证.pdf', '/uploads/erp_sync_001.pdf', 'application/pdf', 3, '王经理', 'review'),
        (7, '噪音检测报告.pdf', '/uploads/noise_fs007.pdf', 'application/pdf', 2, '李主任', 'process'),
        (7, '合格标签样张.png', '/uploads/label_fs007.png', 'image/png', 2, '李主任', 'process'),
        (6, '供应商质量承诺函.pdf', '/uploads/supplier_yf006.pdf', 'application/pdf', 1, '张计划', 'create'),
        (2, '材料补正说明.docx', '/uploads/correction_dl002.docx', 'application/msword', 1, '张计划', 'correction'),
    ]
    for att in attachments:
        order_id, file_name, file_path, file_type, upload_user_id, upload_user_name, stage = att
        rel_path = file_path.lstrip('/')
        fname = os.path.basename(rel_path)
        real_size = _write_demo_file(fname)
        cursor.execute('''
            INSERT OR IGNORE INTO attachments
            (order_id, file_name, file_path, file_size, file_type, upload_user_id, upload_user_name, stage)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (order_id, file_name, file_path, real_size, file_type, upload_user_id, upload_user_name, stage))
    print(f'附件数据初始化完成，已生成 {len(attachments)} 个可下载演示文件')

def run_seed():
    init_db()
    conn = get_db()
    cursor = conn.cursor()
    try:
        seed_users(cursor)
        seed_orders(cursor)
        seed_audit_trails(cursor)
        seed_batch_records(cursor)
        seed_attachments(cursor)
        conn.commit()
        user_count = cursor.execute('SELECT COUNT(*) FROM users').fetchone()[0]
        order_count = cursor.execute('SELECT COUNT(*) FROM inspection_orders').fetchone()[0]
        trail_count = cursor.execute('SELECT COUNT(*) FROM audit_trails').fetchone()[0]
        batch_count = cursor.execute('SELECT COUNT(*) FROM batch_records').fetchone()[0]
        att_count = cursor.execute('SELECT COUNT(*) FROM attachments').fetchone()[0]
        print('\n=========== 种子数据全部执行完成 ===========')
        print(f'统计：{user_count} 用户 / {order_count} 单据 / {trail_count} 审计轨迹 / {batch_count} 批量记录 / {att_count} 附件')
        print('演示账号：')
        print('  生产计划员 (创建/补正): planner01 / 123456')
        print('  车间主任   (处理)     : director01 / 123456')
        print('  厂务经理   (复核)     : manager01 / 123456')
        print('异常入口（演示数据）：')
        print('  缺材料   : INSP-2026-06002, INSP-2026-06006')
        print('  逾期     : INSP-2026-06002, INSP-2026-06006, INSP-2026-06008')
        print('  退回     : INSP-2026-06003')
        print('  并发冲突 : INSP-2026-06004, INSP-2026-06008')
        print('批量演示（BATCH-DEMO-*）：')
        print('  全部逾期拦截  : BATCH-DEMO-0601')
        print('  部分逾期+失败 : BATCH-DEMO-0602')
        print('  并发冲突失败  : BATCH-DEMO-0603')
        print(f'附件下载路径   : {UPLOAD_DIR}')
        print('============================================\n')
    except Exception as e:
        conn.rollback()
        print(f'种子数据执行失败: {e}')
        raise
    finally:
        conn.close()

if __name__ == '__main__':
    run_seed()
