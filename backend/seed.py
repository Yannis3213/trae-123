import os
import sys
import hashlib
import json
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(__file__))

from models import init_db, get_db

DEFAULT_PASSWORD = 'demo123'


def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()


def seed_users():
    conn = get_db()
    cursor = conn.cursor()
    
    users = [
        {'username': 'registrant1', 'role': 'registrant', 'full_name': '张登记'},
        {'username': 'supervisor1', 'role': 'supervisor', 'full_name': '李审核'},
        {'username': 'reviewer1', 'role': 'reviewer', 'full_name': '王复核'},
        {'username': 'assistant1', 'role': 'case_assistant', 'full_name': '赵助理'},
        {'username': 'lawyer1', 'role': 'lawyer', 'full_name': '刘律师'},
        {'username': 'director1', 'role': 'director', 'full_name': '陈主任'},
    ]
    
    for user in users:
        cursor.execute('''
            INSERT OR IGNORE INTO users (username, password, role, full_name)
            VALUES (?, ?, ?, ?)
        ''', (user['username'], hash_password(DEFAULT_PASSWORD), user['role'], user['full_name']))
    
    conn.commit()
    conn.close()
    print(f'已创建 {len(users)} 个用户，密码均为: {DEFAULT_PASSWORD}')


def seed_legal_bills():
    conn = get_db()
    cursor = conn.cursor()
    
    users = conn.execute('SELECT id, username, role FROM users').fetchall()
    user_map = {u['username']: u['id'] for u in users}
    
    registrant_id = user_map['registrant1']
    supervisor_id = user_map['supervisor1']
    reviewer_id = user_map['reviewer1']
    
    normal_bills = [
        {
            'bill_no': 'BILL-NORM-001',
            'batch_no': 'BATCH-2024-001',
            'source': '诉讼案件部',
            'client_name': '北京科技有限公司',
            'case_no': 'CASE-2024-001',
            'lawyer_name': '李明律师',
            'amount': 50000.00,
            'bill_date': '2024-01-15',
            'due_date': '2024-02-15',
            'status': 'verified',
            'registrant_id': registrant_id,
            'supervisor_id': supervisor_id,
            'reviewer_id': reviewer_id
        },
        {
            'bill_no': 'BILL-NORM-002',
            'batch_no': 'BATCH-2024-001',
            'source': '非诉讼案件部',
            'client_name': '上海贸易集团',
            'case_no': 'CASE-2024-002',
            'lawyer_name': '王芳律师',
            'amount': 85000.00,
            'bill_date': '2024-01-18',
            'due_date': '2024-02-18',
            'status': 'accepted',
            'registrant_id': registrant_id,
            'supervisor_id': supervisor_id,
            'reviewer_id': None
        },
        {
            'bill_no': 'BILL-NORM-003',
            'batch_no': 'BATCH-2024-002',
            'source': '知识产权部',
            'client_name': '深圳电子科技公司',
            'case_no': 'CASE-2024-003',
            'lawyer_name': '张伟律师',
            'amount': 120000.00,
            'bill_date': '2024-01-20',
            'due_date': '2024-02-20',
            'status': 'pending',
            'registrant_id': registrant_id,
            'supervisor_id': None,
            'reviewer_id': None
        }
    ]
    
    needs_correction_bills = [
        {
            'bill_no': 'BILL-CORR-001',
            'batch_no': 'BATCH-2024-002',
            'source': '公司法律部',
            'client_name': '广州房地产开发公司',
            'case_no': 'CASE-2024-004',
            'lawyer_name': '刘洋律师',
            'amount': 75000.00,
            'bill_date': '2024-01-22',
            'due_date': '2024-02-22',
            'status': 'accepted',
            'registrant_id': registrant_id,
            'supervisor_id': supervisor_id,
            'reviewer_id': None
        },
        {
            'bill_no': 'BILL-CORR-002',
            'batch_no': 'BATCH-2024-003',
            'source': '诉讼案件部',
            'client_name': '杭州互联网公司',
            'case_no': 'CASE-2024-005',
            'lawyer_name': '陈静律师',
            'amount': 95000.00,
            'bill_date': '2024-01-25',
            'due_date': '2024-02-25',
            'status': 'pending',
            'registrant_id': registrant_id,
            'supervisor_id': None,
            'reviewer_id': None
        }
    ]
    
    with_evidence_bills = [
        {
            'bill_no': 'BILL-EVID-001',
            'batch_no': 'BATCH-2024-003',
            'source': '刑事辩护部',
            'client_name': '成都制造企业',
            'case_no': 'CASE-2024-006',
            'lawyer_name': '周杰律师',
            'amount': 200000.00,
            'bill_date': '2024-01-28',
            'due_date': '2024-02-28',
            'status': 'accepted',
            'registrant_id': registrant_id,
            'supervisor_id': supervisor_id,
            'reviewer_id': None
        },
        {
            'bill_no': 'BILL-EVID-002',
            'batch_no': 'BATCH-2024-004',
            'source': '涉外法律部',
            'client_name': '外资企业（中国）有限公司',
            'case_no': 'CASE-2024-007',
            'lawyer_name': '吴敏律师',
            'amount': 350000.00,
            'bill_date': '2024-02-01',
            'due_date': '2024-03-01',
            'status': 'verified',
            'registrant_id': registrant_id,
            'supervisor_id': supervisor_id,
            'reviewer_id': reviewer_id
        }
    ]
    
    with_exception_bills = [
        {
            'bill_no': 'BILL-EXCP-001',
            'batch_no': 'BATCH-2024-004',
            'source': '劳动争议部',
            'client_name': '武汉人力资源公司',
            'case_no': 'CASE-2024-008',
            'lawyer_name': '郑华律师',
            'amount': 45000.00,
            'bill_date': '2024-02-05',
            'due_date': '2024-03-05',
            'status': 'accepted',
            'registrant_id': registrant_id,
            'supervisor_id': supervisor_id,
            'reviewer_id': None
        },
        {
            'bill_no': 'BILL-EXCP-002',
            'batch_no': 'BATCH-2024-005',
            'source': '破产清算部',
            'client_name': '南京化工集团',
            'case_no': 'CASE-2024-009',
            'lawyer_name': '孙磊律师',
            'amount': 180000.00,
            'bill_date': '2024-02-08',
            'due_date': '2024-03-08',
            'status': 'pending',
            'registrant_id': registrant_id,
            'supervisor_id': None,
            'reviewer_id': None
        },
        {
            'bill_no': 'BILL-EXCP-003',
            'batch_no': 'BATCH-2024-005',
            'source': '建筑工程部',
            'client_name': '重庆建设集团',
            'case_no': 'CASE-2024-010',
            'lawyer_name': '钱峰律师',
            'amount': 420000.00,
            'bill_date': '2024-02-10',
            'due_date': '2024-03-10',
            'status': 'verified',
            'registrant_id': registrant_id,
            'supervisor_id': supervisor_id,
            'reviewer_id': reviewer_id
        }
    ]
    
    all_bills = normal_bills + needs_correction_bills + with_evidence_bills + with_exception_bills
    
    bill_ids = {}
    for bill in all_bills:
        existing = cursor.execute('SELECT id FROM legal_bills WHERE bill_no = ?', (bill['bill_no'],)).fetchone()
        if existing:
            bill_ids[bill['bill_no']] = existing['id']
            continue
        
        cursor.execute('''
            INSERT INTO legal_bills 
            (bill_no, batch_no, source, client_name, case_no, lawyer_name, 
             amount, bill_date, due_date, status, registrant_id, supervisor_id, reviewer_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            bill['bill_no'], bill['batch_no'], bill['source'],
            bill['client_name'], bill['case_no'], bill['lawyer_name'],
            bill['amount'], bill['bill_date'], bill['due_date'],
            bill['status'], bill['registrant_id'], bill['supervisor_id'], bill['reviewer_id']
        ))
        bill_ids[bill['bill_no']] = cursor.lastrowid
    
    conn.commit()
    conn.close()
    print(f'已创建 {len(all_bills)} 条账单')
    return bill_ids


def seed_evidence(bill_ids):
    conn = get_db()
    cursor = conn.cursor()
    
    users = conn.execute('SELECT id, username, full_name FROM users').fetchall()
    user_map = {u['username']: {'id': u['id'], 'full_name': u['full_name']} for u in users}
    
    evidence_list = [
        {
            'bill_no': 'BILL-EVID-001',
            'type': '合同',
            'description': '服务合同原件扫描件',
            'file_name': 'service_contract_001.pdf',
            'uploader': 'supervisor1',
            'stage': 'verification',
            'difference': '补充合同附件',
            'audit_remark': '[核验阶段] 添加证据: 服务合同原件扫描件 (差异: 补充合同附件)'
        },
        {
            'bill_no': 'BILL-EVID-001',
            'type': '发票',
            'description': '增值税专用发票',
            'file_name': 'invoice_001.pdf',
            'uploader': 'supervisor1',
            'stage': 'verification',
            'difference': '发票金额与账单一致',
            'audit_remark': '[核验阶段] 添加证据: 增值税专用发票 (差异: 发票金额与账单一致)'
        },
        {
            'bill_no': 'BILL-EVID-002',
            'type': '合同',
            'description': '涉外法律服务协议',
            'file_name': 'international_agreement.pdf',
            'uploader': 'registrant1',
            'stage': 'registration',
            'difference': '登记时上传的基础材料',
            'audit_remark': '[登记阶段] 添加证据: 涉外法律服务协议 (差异: 登记时上传的基础材料)'
        },
        {
            'bill_no': 'BILL-EVID-002',
            'type': '工作记录',
            'description': '工作成果交付确认单',
            'file_name': 'delivery_note.pdf',
            'uploader': 'supervisor1',
            'stage': 'verification',
            'difference': '核验阶段补充交付凭证',
            'audit_remark': '[核验阶段] 添加证据: 工作成果交付确认单 (差异: 核验阶段补充交付凭证)'
        },
        {
            'bill_no': 'BILL-NORM-001',
            'type': '其他',
            'description': '案件进展报告',
            'file_name': 'case_report.pdf',
            'uploader': 'registrant1',
            'stage': 'registration',
            'difference': '登记阶段收集的进展材料',
            'audit_remark': '[登记阶段] 添加证据: 案件进展报告 (差异: 登记阶段收集的进展材料)'
        },
        {
            'bill_no': 'BILL-EXCP-003',
            'type': '委托函',
            'description': '客户名称更正说明函',
            'file_name': 'name_correction_letter.pdf',
            'uploader': 'reviewer1',
            'stage': 'review',
            'difference': '复核阶段发现客户名称不完整，补充更正说明',
            'audit_remark': '[复核阶段] 添加证据: 客户名称更正说明函 (差异: 复核阶段发现客户名称不完整，补充更正说明)'
        },
        {
            'bill_no': 'BILL-CORR-001',
            'type': '出庭证明',
            'description': '案件编号调整申请单',
            'file_name': 'case_no_adjustment.pdf',
            'uploader': 'supervisor1',
            'stage': 'verification',
            'difference': '核验阶段发现编号格式问题，补充申请单',
            'audit_remark': '[核验阶段] 添加证据: 案件编号调整申请单 (差异: 核验阶段发现编号格式问题，补充申请单)'
        }
    ]
    
    for ev in evidence_list:
        bill_id = bill_ids.get(ev['bill_no'])
        if not bill_id:
            continue
        
        uploader = user_map[ev['uploader']]
        cursor.execute('''
            INSERT INTO bill_evidence 
            (bill_id, type, description, file_name, uploader_id, stage, handler_name, difference, audit_remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            bill_id, ev['type'], ev['description'],
            ev['file_name'], uploader['id'],
            ev['stage'], uploader['full_name'], ev['difference'], ev['audit_remark']
        ))
    
    conn.commit()
    conn.close()
    print(f'已创建 {len(evidence_list)} 条证据记录')


def seed_exceptions(bill_ids):
    conn = get_db()
    cursor = conn.cursor()
    
    users = conn.execute('SELECT id, username, full_name, role FROM users').fetchall()
    user_map = {u['username']: {'id': u['id'], 'full_name': u['full_name'], 'role': u['role']} for u in users}
    
    exceptions = [
        {
            'bill_no': 'BILL-EXCP-001',
            'field': '金额不符',
            'original_value': '45000.00',
            'corrected_value': '48000.00',
            'reason': '客户反馈金额计算有误，经核实确实少算3000元服务费',
            'handler': 'reviewer1',
            'stage': 'review',
            'difference': '45000.00 → 48000.00',
            'audit_remark': '[复核阶段] 异常记录: 金额不符 - 45000.00 → 48000.00'
        },
        {
            'bill_no': 'BILL-EXCP-001',
            'field': '信息错误',
            'original_value': '郑华律师',
            'corrected_value': '郑华律师、王芳律师',
            'reason': '遗漏了协办律师信息',
            'handler': 'supervisor1',
            'stage': 'verification',
            'difference': '单人 → 双人',
            'audit_remark': '[核验阶段] 异常记录: 信息错误 - 单人 → 双人'
        },
        {
            'bill_no': 'BILL-EXCP-002',
            'field': '时间冲突',
            'original_value': '2024-03-08',
            'corrected_value': '2024-04-08',
            'reason': '客户申请延期付款一个月',
            'handler': 'registrant1',
            'stage': 'registration',
            'difference': '延期30天',
            'audit_remark': '[登记阶段] 异常记录: 时间冲突 - 延期30天'
        },
        {
            'bill_no': 'BILL-EXCP-003',
            'field': '信息错误',
            'original_value': '重庆建设集团',
            'corrected_value': '重庆建设（集团）有限责任公司',
            'reason': '客户名称不完整，补充完整工商注册名称',
            'handler': 'reviewer1',
            'stage': 'review',
            'difference': '简称 → 全称',
            'audit_remark': '[复核阶段] 异常记录: 信息错误 - 简称 → 全称'
        },
        {
            'bill_no': 'BILL-CORR-001',
            'field': '格式问题',
            'original_value': 'CASE-2024-004',
            'corrected_value': 'CASE-2024-004-LAW',
            'reason': '案件编号格式不规范，需要添加部门标识',
            'handler': 'supervisor1',
            'stage': 'verification',
            'difference': 'CASE-2024-004 → CASE-2024-004-LAW',
            'audit_remark': '[核验阶段] 异常记录: 格式问题 - CASE-2024-004 → CASE-2024-004-LAW'
        },
        {
            'bill_no': 'BILL-CORR-002',
            'field': '资料缺失',
            'original_value': '陈静律师',
            'corrected_value': '陈静律师（主办）、赵磊律师（协办）',
            'reason': '律师信息不完整，需补充协办律师',
            'handler': 'registrant1',
            'stage': 'registration',
            'difference': '单人 → 主协办两人',
            'audit_remark': '[登记阶段] 异常记录: 资料缺失 - 单人 → 主协办两人'
        }
    ]
    
    for exc in exceptions:
        bill_id = bill_ids.get(exc['bill_no'])
        if not bill_id:
            continue
        
        handler = user_map[exc['handler']]
        
        cursor.execute('''
            INSERT INTO bill_exceptions 
            (bill_id, field, original_value, corrected_value, reason, handler_id, stage, handler_name, difference, audit_remark)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            bill_id, exc['field'], exc['original_value'],
            exc['corrected_value'], exc['reason'], handler['id'],
            exc['stage'], handler['full_name'], exc['difference'], exc['audit_remark']
        ))
    
    conn.commit()
    conn.close()
    print(f'已创建 {len(exceptions)} 条异常记录')


def seed_audits(bill_ids):
    conn = get_db()
    cursor = conn.cursor()
    
    users = conn.execute('SELECT id, username, role FROM users').fetchall()
    user_map = {u['username']: {'id': u['id'], 'role': u['role']} for u in users}
    
    audits = [
        {
            'bill_no': 'BILL-NORM-001',
            'operator': 'registrant1',
            'action': 'create',
            'old_status': None,
            'new_status': 'pending',
            'remark': '创建账单'
        },
        {
            'bill_no': 'BILL-NORM-001',
            'operator': 'registrant1',
            'action': '接单',
            'old_status': 'pending',
            'new_status': 'accepted',
            'remark': '登记员接单处理'
        },
        {
            'bill_no': 'BILL-NORM-001',
            'operator': 'supervisor1',
            'action': '审核通过',
            'old_status': 'accepted',
            'new_status': 'verified',
            'remark': '审核通过，材料齐全'
        },
        {
            'bill_no': 'BILL-NORM-001',
            'operator': 'reviewer1',
            'action': '复核通过',
            'old_status': 'verified',
            'new_status': 'verified',
            'remark': '复核无误，予以归档'
        },
        {
            'bill_no': 'BILL-NORM-002',
            'operator': 'registrant1',
            'action': 'create',
            'old_status': None,
            'new_status': 'pending',
            'remark': '创建账单'
        },
        {
            'bill_no': 'BILL-NORM-002',
            'operator': 'supervisor1',
            'action': '接单',
            'old_status': 'pending',
            'new_status': 'accepted',
            'remark': '审核主管接单'
        },
        {
            'bill_no': 'BILL-NORM-003',
            'operator': 'registrant1',
            'action': 'create',
            'old_status': None,
            'new_status': 'pending',
            'remark': '创建账单'
        },
        {
            'bill_no': 'BILL-EVID-002',
            'operator': 'registrant1',
            'action': 'create',
            'old_status': None,
            'new_status': 'pending',
            'remark': '创建账单'
        },
        {
            'bill_no': 'BILL-EVID-002',
            'operator': 'registrant1',
            'action': '接单',
            'old_status': 'pending',
            'new_status': 'accepted',
            'remark': '登记员接单'
        },
        {
            'bill_no': 'BILL-EVID-002',
            'operator': 'supervisor1',
            'action': 'add_evidence',
            'old_status': 'accepted',
            'new_status': 'accepted',
            'remark': '添加证据: 工作成果交付确认单'
        },
        {
            'bill_no': 'BILL-EVID-002',
            'operator': 'supervisor1',
            'action': '审核通过',
            'old_status': 'accepted',
            'new_status': 'verified',
            'remark': '审核通过，证据链完整'
        },
        {
            'bill_no': 'BILL-EVID-002',
            'operator': 'reviewer1',
            'action': '复核通过',
            'old_status': 'verified',
            'new_status': 'verified',
            'remark': '复核通过'
        },
        {
            'bill_no': 'BILL-EXCP-001',
            'operator': 'registrant1',
            'action': 'create',
            'old_status': None,
            'new_status': 'pending',
            'remark': '创建账单'
        },
        {
            'bill_no': 'BILL-EXCP-001',
            'operator': 'supervisor1',
            'action': '接单',
            'old_status': 'pending',
            'new_status': 'accepted',
            'remark': '接单处理'
        },
        {
            'bill_no': 'BILL-EXCP-001',
            'operator': 'reviewer1',
            'action': 'add_exception',
            'old_status': 'accepted',
            'new_status': 'accepted',
            'remark': '异常记录: amount - 客户反馈金额计算有误，经核实确实少算'
        }
    ]
    
    for audit in audits:
        bill_id = bill_ids.get(audit['bill_no'])
        if not bill_id:
            continue
        
        operator = user_map[audit['operator']]
        
        cursor.execute('''
            INSERT INTO bill_audits 
            (bill_id, operator_id, operator_role, action, old_status, new_status, remark, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            bill_id, operator['id'], operator['role'],
            audit['action'], audit['old_status'], audit['new_status'],
            audit['remark'], 
            (datetime.now() - timedelta(minutes=len(audits) - audits.index(audit))).isoformat()
        ))
    
    conn.commit()
    conn.close()
    print(f'已创建 {len(audits)} 条审计记录')


def seed_offline_ledger(bill_ids):
    conn = get_db()
    cursor = conn.cursor()
    
    batch_import_data = [
        {
            'bill_no': 'BILL-BATCH-001',
            'batch_no': 'BATCH-IMPORT-2024-001',
            'source': 'batch_import',
            'client_name': '批量导入测试公司1',
            'case_no': 'CASE-BATCH-001',
            'lawyer_name': '批量律师1',
            'amount': 10000.00,
            'bill_date': '2024-02-12',
            'due_date': '2024-03-12'
        },
        {
            'bill_no': 'BILL-BATCH-002',
            'batch_no': 'BATCH-IMPORT-2024-001',
            'source': 'batch_import',
            'client_name': '批量导入测试公司2',
            'case_no': 'CASE-BATCH-002',
            'lawyer_name': '批量律师2',
            'amount': 20000.00,
            'bill_date': '2024-02-13',
            'due_date': '2024-03-13'
        },
        {
            'bill_no': 'BILL-BATCH-003',
            'batch_no': 'BATCH-IMPORT-2024-001',
            'source': 'batch_import',
            'client_name': '批量导入测试公司3',
            'case_no': 'CASE-BATCH-003',
            'lawyer_name': '批量律师3',
            'amount': 30000.00,
            'bill_date': '2024-02-14',
            'due_date': '2024-03-14'
        }
    ]
    
    users = conn.execute('SELECT id, username FROM users WHERE username = ?', ('registrant1',)).fetchone()
    registrant_id = users['id']
    
    for bill_data in batch_import_data:
        existing = cursor.execute('SELECT id FROM legal_bills WHERE bill_no = ?', (bill_data['bill_no'],)).fetchone()
        if existing:
            continue
        
        cursor.execute('''
            INSERT INTO legal_bills 
            (bill_no, batch_no, source, client_name, case_no, lawyer_name, 
             amount, bill_date, due_date, status, registrant_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
        ''', (
            bill_data['bill_no'], bill_data['batch_no'], bill_data['source'],
            bill_data['client_name'], bill_data['case_no'], bill_data['lawyer_name'],
            bill_data['amount'], bill_data['bill_date'], bill_data['due_date'],
            registrant_id
        ))
        
        bill_id = cursor.lastrowid
        bill_ids[bill_data['bill_no']] = bill_id
        
        cursor.execute('''
            INSERT INTO bill_offline_ledger 
            (bill_id, batch_no, source, original_content, import_time)
            VALUES (?, ?, ?, ?, ?)
        ''', (
            bill_id, bill_data['batch_no'], bill_data['source'],
            json.dumps(bill_data, ensure_ascii=False),
            datetime.now().isoformat()
        ))
        
        cursor.execute('''
            INSERT INTO bill_audits 
            (bill_id, operator_id, operator_role, action, old_status, new_status, remark)
            VALUES (?, ?, ?, 'batch_import', NULL, 'pending', '批量导入创建')
        ''', (bill_id, registrant_id, 'registrant'))
    
    cursor.execute('''
        INSERT INTO bill_offline_ledger 
        (batch_no, source, original_content, difference, duplicate_flag, import_time)
        VALUES (?, ?, ?, ?, 1, ?)
    ''', (
        'BATCH-IMPORT-2024-001',
        'batch_import',
        json.dumps({'bill_no': 'BILL-NORM-001', 'client_name': '重复账单测试'}, ensure_ascii=False),
        '账单编号重复',
        datetime.now().isoformat()
    ))
    
    conn.commit()
    conn.close()
    print(f'已创建 {len(batch_import_data)} 条批量导入账单和离线台账记录')


def main():
    print('开始初始化数据库...')
    init_db()
    print('数据库初始化完成')
    
    print('\n' + '='*50)
    print('开始导入种子数据...')
    print('='*50 + '\n')
    
    seed_users()
    bill_ids = seed_legal_bills()
    seed_evidence(bill_ids)
    seed_exceptions(bill_ids)
    seed_audits(bill_ids)
    seed_offline_ledger(bill_ids)
    
    print('\n' + '='*50)
    print('种子数据导入完成！')
    print('='*50)
    print('\n登录账号:')
    print('  registrant1 (法律服务账登记员)')
    print('  supervisor1 (法律服务账审核主管)')
    print('  reviewer1 (法务服务中心复核负责人)')
    print('  assistant1 (案件助理)')
    print('  lawyer1 (承办律师)')
    print('  director1 (律所主任)')
    print(f'\n所有账号密码: {DEFAULT_PASSWORD}')


if __name__ == '__main__':
    main()
