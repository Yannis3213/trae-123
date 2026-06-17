import db from './database.js';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

const JWT_SECRET = 'xiaodai-mortgage-secret-key-2026';

function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

async function seedData() {
  await db.initTables();

  const userCount = (await db.queryOne('SELECT COUNT(*) as count FROM users')).count;
  if (userCount > 0) {
    console.log('Database already seeded, skipping...');
    return;
  }

  const users = [
    { username: 'registrar01', password: hashPassword('123456'), name: '张登记', role: 'registrar' },
    { username: 'supervisor01', password: hashPassword('123456'), name: '李审核', role: 'supervisor' },
    { username: 'reviewer01', password: hashPassword('123456'), name: '王复核', role: 'reviewer' },
    { username: 'creditor01', password: hashPassword('123456'), name: '赵信贷', role: 'credit_officer' },
    { username: 'risk01', password: hashPassword('123456'), name: '孙风控', role: 'risk_control' },
    { username: 'loansup01', password: hashPassword('123456'), name: '周贷后', role: 'loan_supervisor' },
  ];

  const userIds = {};
  for (const u of users) {
    const result = await db.run(
      'INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)',
      [u.username, u.password, u.name, u.role]
    );
    userIds[u.username] = result.lastID;
  }

  const demoDate = '2026-06-15';

  const registrarId = userIds['registrar01'];
  const supervisorId = userIds['supervisor01'];
  const reviewerId = userIds['reviewer01'];
  const creditorId = userIds['creditor01'];
  const riskId = userIds['risk01'];
  const loanSupId = userIds['loansup01'];

  const forms = [
    {
      form_no: 'DY-2026-001',
      loan_amount: 500000,
      property_address: '北京市朝阳区建国路88号1号楼1001室',
      property_type: '住宅',
      property_area: 89.5,
      borrower_name: '陈小明',
      borrower_id_card: '110101199001011234',
      borrower_phone: '13800138001',
      valuation_amount: 800000,
      valuation_date: demoDate,
      valuation_company: '北京中正评估有限公司',
      archiving_no: 'GD-2026-0001',
      archiving_date: demoDate,
      status: 'pending_assign',
      source: 'online',
      import_batch_no: null,
      created_by: creditorId,
      assigned_to: registrarId,
      current_handler: registrarId,
      has_diff: 0,
      diff_fields: null,
      online_data: null,
      import_data: null,
      remark: '正常流转，资料齐全'
    },
    {
      form_no: 'DY-2026-002',
      loan_amount: 300000,
      property_address: '上海市浦东新区陆家嘴环路1000号2号楼503室',
      property_type: '公寓',
      property_area: 65.2,
      borrower_name: '刘小红',
      borrower_id_card: '310101198505055678',
      borrower_phone: '13900139002',
      valuation_amount: 550000,
      valuation_date: demoDate,
      valuation_company: '上海沪港评估有限公司',
      archiving_no: null,
      archiving_date: null,
      status: 'processing',
      source: 'online',
      import_batch_no: 'PC-2026-001',
      created_by: creditorId,
      assigned_to: supervisorId,
      current_handler: registrarId,
      has_diff: 0,
      diff_fields: null,
      online_data: null,
      import_data: null,
      remark: '缺少他项权利证明，需补正'
    },
    {
      form_no: 'DY-2026-003',
      loan_amount: 800000,
      property_address: '广州市天河区珠江新城华夏路16号3栋1502室',
      property_type: '别墅',
      property_area: 220.0,
      borrower_name: '王大伟',
      borrower_id_card: '440101197808089012',
      borrower_phone: '13700137003',
      valuation_amount: 1500000,
      valuation_date: demoDate,
      valuation_company: '广州南方评估有限公司',
      archiving_no: 'GD-2026-0003',
      archiving_date: demoDate,
      status: 'closed',
      source: 'import',
      import_batch_no: 'PC-2026-001',
      created_by: creditorId,
      assigned_to: reviewerId,
      current_handler: reviewerId,
      has_diff: 0,
      diff_fields: null,
      online_data: null,
      import_data: null,
      remark: '已完成归档确认'
    },
    {
      form_no: 'DY-2026-004',
      loan_amount: 450000,
      property_address: '深圳市南山区科技园南区高新南一道8号1栋801室',
      property_type: '写字楼',
      property_area: 120.0,
      borrower_name: '李小华',
      borrower_id_card: '440301198202023456',
      borrower_phone: '13600136004',
      valuation_amount: 900000,
      valuation_date: demoDate,
      valuation_company: '深圳鹏城评估有限公司',
      archiving_no: null,
      archiving_date: null,
      status: 'processing',
      source: 'import',
      import_batch_no: 'PC-2026-001',
      created_by: creditorId,
      assigned_to: registrarId,
      current_handler: registrarId,
      has_diff: 1,
      diff_fields: JSON.stringify([
        { field: 'loan_amount', label: '贷款金额', online: 450000, import: 480000 },
        { field: 'valuation_amount', label: '估值金额', online: 900000, import: 920000 },
        { field: 'property_area', label: '房产面积', online: 120.0, import: 125.5 }
      ]),
      online_data: JSON.stringify({
        loan_amount: 450000,
        valuation_amount: 900000,
        property_area: 120.0,
        borrower_name: '李小华',
        property_address: '深圳市南山区科技园南区高新南一道8号1栋801室'
      }),
      import_data: JSON.stringify({
        loan_amount: 480000,
        valuation_amount: 920000,
        property_area: 125.5,
        borrower_name: '李小华',
        property_address: '深圳市南山区科技园南区高新南一道8号1栋801室'
      }),
      remark: '线上记录与导入来源不一致，存在字段差异'
    },
    {
      form_no: 'DY-2026-005',
      loan_amount: 600000,
      property_address: '杭州市西湖区文三路478号2栋702室',
      property_type: '住宅',
      property_area: 95.0,
      borrower_name: '赵晓燕',
      borrower_id_card: '330101199203037890',
      borrower_phone: '13500135005',
      valuation_amount: 1000000,
      valuation_date: demoDate,
      valuation_company: '杭州浙大评估有限公司',
      archiving_no: null,
      archiving_date: null,
      status: 'processing',
      source: 'online',
      import_batch_no: null,
      created_by: creditorId,
      assigned_to: supervisorId,
      current_handler: supervisorId,
      has_diff: 0,
      diff_fields: null,
      online_data: null,
      import_data: null,
      remark: '估值复核中'
    },
    {
      form_no: 'DY-2026-006',
      loan_amount: 350000,
      property_address: '成都市武侯区人民南路四段11号1栋1203室',
      property_type: '住宅',
      property_area: 78.0,
      borrower_name: '周小强',
      borrower_id_card: '510101198810102345',
      borrower_phone: '13400134006',
      valuation_amount: 650000,
      valuation_date: demoDate,
      valuation_company: '成都蓉城评估有限公司',
      archiving_no: null,
      archiving_date: null,
      status: 'processing',
      source: 'import',
      import_batch_no: 'PC-2026-002',
      created_by: creditorId,
      assigned_to: reviewerId,
      current_handler: reviewerId,
      has_diff: 0,
      diff_fields: null,
      online_data: null,
      import_data: null,
      remark: '待复核归档'
    }
  ];

  const formIds = {};
  for (const f of forms) {
    const result = await db.run(
      `INSERT INTO mortgage_forms (
        form_no, loan_amount, property_address, property_type, property_area,
        borrower_name, borrower_id_card, borrower_phone,
        valuation_amount, valuation_date, valuation_company,
        archiving_no, archiving_date,
        status, source, import_batch_no,
        created_by, assigned_to, current_handler,
        has_diff, diff_fields, online_data, import_data, remark
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        f.form_no, f.loan_amount, f.property_address, f.property_type, f.property_area,
        f.borrower_name, f.borrower_id_card, f.borrower_phone,
        f.valuation_amount, f.valuation_date, f.valuation_company,
        f.archiving_no, f.archiving_date,
        f.status, f.source, f.import_batch_no,
        f.created_by, f.assigned_to, f.current_handler,
        f.has_diff, f.diff_fields, f.online_data, f.import_data, f.remark
      ]
    );
    formIds[f.form_no] = result.lastID;
  }

  const attachments = [
    { form_no: 'DY-2026-001', file_name: '房产证.pdf', file_type: 'application/pdf', file_size: 1024000, source: 'online', upload_by: creditorId },
    { form_no: 'DY-2026-001', file_name: '评估报告.pdf', file_type: 'application/pdf', file_size: 2048000, source: 'online', upload_by: creditorId },
    { form_no: 'DY-2026-001', file_name: '抵押合同.pdf', file_type: 'application/pdf', file_size: 512000, source: 'online', upload_by: creditorId },
    { form_no: 'DY-2026-002', file_name: '房产证.pdf', file_type: 'application/pdf', file_size: 1024000, source: 'import', upload_by: creditorId },
    { form_no: 'DY-2026-002', file_name: '评估报告.pdf', file_type: 'application/pdf', file_size: 2048000, source: 'import', upload_by: creditorId },
    { form_no: 'DY-2026-003', file_name: '房产证.pdf', file_type: 'application/pdf', file_size: 1024000, source: 'online', upload_by: creditorId },
    { form_no: 'DY-2026-003', file_name: '他项权证.pdf', file_type: 'application/pdf', file_size: 1024000, source: 'online', upload_by: creditorId },
    { form_no: 'DY-2026-003', file_name: '评估报告.pdf', file_type: 'application/pdf', file_size: 2048000, source: 'online', upload_by: creditorId },
    { form_no: 'DY-2026-003', file_name: '抵押合同.pdf', file_type: 'application/pdf', file_size: 512000, source: 'online', upload_by: creditorId },
    { form_no: 'DY-2026-003', file_name: '归档确认书.pdf', file_type: 'application/pdf', file_size: 256000, source: 'online', upload_by: reviewerId },
    { form_no: 'DY-2026-004', file_name: '房产证.pdf', file_type: 'application/pdf', file_size: 1024000, source: 'import', upload_by: creditorId },
    { form_no: 'DY-2026-004', file_name: '评估报告.pdf', file_type: 'application/pdf', file_size: 2048000, source: 'online', upload_by: creditorId },
    { form_no: 'DY-2026-005', file_name: '房产证.pdf', file_type: 'application/pdf', file_size: 1024000, source: 'online', upload_by: creditorId },
    { form_no: 'DY-2026-005', file_name: '评估报告.pdf', file_type: 'application/pdf', file_size: 2048000, source: 'online', upload_by: creditorId },
    { form_no: 'DY-2026-006', file_name: '房产证.pdf', file_type: 'application/pdf', file_size: 1024000, source: 'import', upload_by: creditorId },
    { form_no: 'DY-2026-006', file_name: '评估报告.pdf', file_type: 'application/pdf', file_size: 2048000, source: 'import', upload_by: creditorId },
    { form_no: 'DY-2026-006', file_name: '抵押合同.pdf', file_type: 'application/pdf', file_size: 512000, source: 'import', upload_by: creditorId },
  ];

  for (const a of attachments) {
    await db.run(
      'INSERT INTO attachments (form_id, file_name, file_type, file_size, source, upload_by) VALUES (?, ?, ?, ?, ?, ?)',
      [formIds[a.form_no], a.file_name, a.file_type, a.file_size, a.source, a.upload_by]
    );
  }

  const processRecords = [
    { form_no: 'DY-2026-001', action: 'submit', prev_status: null, next_status: 'pending_assign', operator_id: creditorId, operator_name: '赵信贷', operator_role: 'credit_officer', remark: '信贷员提交抵押资料' },
    { form_no: 'DY-2026-001', action: 'risk_review', prev_status: 'pending_assign', next_status: 'pending_assign', operator_id: riskId, operator_name: '孙风控', operator_role: 'risk_control', remark: '风控审核通过，资料齐全，待派发登记员处理' },
    { form_no: 'DY-2026-002', action: 'submit', prev_status: null, next_status: 'pending_assign', operator_id: creditorId, operator_name: '赵信贷', operator_role: 'credit_officer', remark: '信贷员提交抵押资料' },
    { form_no: 'DY-2026-002', action: 'risk_review', prev_status: 'pending_assign', next_status: 'processing', operator_id: riskId, operator_name: '孙风控', operator_role: 'risk_control', remark: '风控审核通过，派发审核主管办理' },
    { form_no: 'DY-2026-002', action: 'verify', prev_status: 'processing', next_status: 'processing', operator_id: supervisorId, operator_name: '李审核', operator_role: 'supervisor', remark: '发现缺少他项权利证明，需补正' },
    { form_no: 'DY-2026-002', action: 'request_supplement', prev_status: 'processing', next_status: 'processing', operator_id: supervisorId, operator_name: '李审核', operator_role: 'supervisor', remark: '已发起补正要求' },
    { form_no: 'DY-2026-003', action: 'submit', prev_status: null, next_status: 'pending_assign', operator_id: creditorId, operator_name: '赵信贷', operator_role: 'credit_officer', remark: '信贷员提交抵押资料' },
    { form_no: 'DY-2026-003', action: 'risk_review', prev_status: 'pending_assign', next_status: 'processing', operator_id: riskId, operator_name: '孙风控', operator_role: 'risk_control', remark: '风控审核通过' },
    { form_no: 'DY-2026-003', action: 'verify_pass', prev_status: 'processing', next_status: 'processing', operator_id: supervisorId, operator_name: '李审核', operator_role: 'supervisor', remark: '抵押资料审核通过，估值复核通过' },
    { form_no: 'DY-2026-003', action: 'valuation_pass', prev_status: 'processing', next_status: 'processing', operator_id: supervisorId, operator_name: '李审核', operator_role: 'supervisor', remark: '估值复核通过' },
    { form_no: 'DY-2026-003', action: 'archive_confirm', prev_status: 'processing', next_status: 'closed', operator_id: reviewerId, operator_name: '王复核', operator_role: 'reviewer', remark: '贷后主管确认归档' },
    { form_no: 'DY-2026-004', action: 'submit', prev_status: null, next_status: 'pending_assign', operator_id: creditorId, operator_name: '赵信贷', operator_role: 'credit_officer', remark: '信贷员提交抵押资料' },
    { form_no: 'DY-2026-004', action: 'risk_review', prev_status: 'pending_assign', next_status: 'processing', operator_id: riskId, operator_name: '孙风控', operator_role: 'risk_control', remark: '风控审核，发现线上与导入数据不一致' },
    { form_no: 'DY-2026-004', action: 'detect_diff', prev_status: 'processing', next_status: 'processing', operator_id: null, operator_name: '系统', operator_role: 'system', remark: '系统检测到数据差异，已记录差异字段' },
    { form_no: 'DY-2026-005', action: 'submit', prev_status: null, next_status: 'pending_assign', operator_id: creditorId, operator_name: '赵信贷', operator_role: 'credit_officer', remark: '信贷员提交抵押资料' },
    { form_no: 'DY-2026-005', action: 'risk_review', prev_status: 'pending_assign', next_status: 'processing', operator_id: riskId, operator_name: '孙风控', operator_role: 'risk_control', remark: '风控审核通过' },
    { form_no: 'DY-2026-005', action: 'verify_pass', prev_status: 'processing', next_status: 'processing', operator_id: supervisorId, operator_name: '李审核', operator_role: 'supervisor', remark: '抵押资料审核通过' },
    { form_no: 'DY-2026-006', action: 'submit', prev_status: null, next_status: 'pending_assign', operator_id: creditorId, operator_name: '赵信贷', operator_role: 'credit_officer', remark: '信贷员提交抵押资料' },
    { form_no: 'DY-2026-006', action: 'risk_review', prev_status: 'pending_assign', next_status: 'processing', operator_id: riskId, operator_name: '孙风控', operator_role: 'risk_control', remark: '风控审核通过，派发复核负责人归档' },
  ];

  for (const p of processRecords) {
    await db.run(
      'INSERT INTO process_records (form_id, action, prev_status, next_status, operator_id, operator_name, operator_role, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [formIds[p.form_no], p.action, p.prev_status, p.next_status, p.operator_id, p.operator_name, p.operator_role, p.remark]
    );
    if (p.next_status) {
      await db.run(
        'UPDATE mortgage_forms SET status = ? WHERE id = ?',
        [p.next_status, formIds[p.form_no]]
      );
    }
  }

  const auditNotes = [
    { form_no: 'DY-2026-001', content: '资料齐全，流程正常', operator_id: riskId, operator_name: '孙风控' },
    { form_no: 'DY-2026-002', content: '缺少他项权利证明，需登记员补正', operator_id: supervisorId, operator_name: '李审核' },
    { form_no: 'DY-2026-003', content: '完整流程已完成归档', operator_id: reviewerId, operator_name: '王复核' },
    { form_no: 'DY-2026-004', content: '贷款金额、估值金额、房产面积存在差异，需人工核实', operator_id: riskId, operator_name: '孙风控' },
    { form_no: 'DY-2026-005', content: '估值报告已完成，待复核确认', operator_id: supervisorId, operator_name: '李审核' },
    { form_no: 'DY-2026-006', content: '批量导入数据，待复核负责人处理', operator_id: riskId, operator_name: '孙风控' },
  ];

  for (const a of auditNotes) {
    await db.run(
      'INSERT INTO audit_notes (form_id, batch_id, content, operator_id, operator_name) VALUES (?, ?, ?, ?, ?)',
      [formIds[a.form_no], null, a.content, a.operator_id, a.operator_name]
    );
  }

  const exceptions = [
    { form_no: 'DY-2026-002', type: 'missing_evidence', description: '缺少他项权利证明附件', missing_fields: JSON.stringify(['他项权利证明']) },
    { form_no: 'DY-2026-004', type: 'data_conflict', description: '线上记录与导入来源数据不一致', missing_fields: JSON.stringify(['loan_amount', 'valuation_amount', 'property_area']) },
  ];

  for (const e of exceptions) {
    await db.run(
      'INSERT INTO exception_reasons (form_id, type, description, missing_fields) VALUES (?, ?, ?, ?)',
      [formIds[e.form_no], e.type, e.description, e.missing_fields]
    );
  }

  const batch1 = await db.run(
    'INSERT INTO batch_records (batch_no, total_count, success_count, fail_count, created_by) VALUES (?, ?, ?, ?, ?)',
    ['PC-2026-001', 3, 2, 1, registrarId]
  );
  await db.run(
    'INSERT INTO batch_items (batch_id, form_id, row_index, status, error_type, error_message, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [batch1.lastID, formIds['DY-2026-002'], 1, 'success', null, null, JSON.stringify({ form_no: 'DY-2026-002' })]
  );
  await db.run(
    'INSERT INTO batch_items (batch_id, form_id, row_index, status, error_type, error_message, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [batch1.lastID, formIds['DY-2026-003'], 2, 'success', null, null, JSON.stringify({ form_no: 'DY-2026-003' })]
  );
  await db.run(
    'INSERT INTO batch_items (batch_id, form_id, row_index, status, error_type, error_message, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [batch1.lastID, formIds['DY-2026-004'], 3, 'fail', 'missing_evidence', '缺少房产证附件', JSON.stringify({ form_no: 'DY-2026-004' })]
  );

  const batch2 = await db.run(
    'INSERT INTO batch_records (batch_no, total_count, success_count, fail_count, created_by) VALUES (?, ?, ?, ?, ?)',
    ['PC-2026-002', 2, 1, 1, registrarId]
  );
  await db.run(
    'INSERT INTO batch_items (batch_id, form_id, row_index, status, error_type, error_message, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [batch2.lastID, formIds['DY-2026-006'], 1, 'success', null, null, JSON.stringify({ form_no: 'DY-2026-006' })]
  );
  await db.run(
    'INSERT INTO batch_items (batch_id, form_id, row_index, status, error_type, error_message, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [batch2.lastID, null, 2, 'fail', 'old_version', '数据版本过旧，请使用最新模板', JSON.stringify({ form_no: 'DY-2026-007', _version: 1 })]
  );

  const batch3 = await db.run(
    'INSERT INTO batch_records (batch_no, total_count, success_count, fail_count, created_by) VALUES (?, ?, ?, ?, ?)',
    ['PC-2026-003', 4, 0, 4, registrarId]
  );
  await db.run(
    'INSERT INTO batch_items (batch_id, form_id, row_index, status, error_type, error_message, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [batch3.lastID, null, 1, 'fail', 'missing_evidence', '缺少必填字段：借款人姓名、房产地址、贷款金额', JSON.stringify({ form_no: 'DY-TEST-E01' })]
  );
  await db.run(
    'INSERT INTO batch_items (batch_id, form_id, row_index, status, error_type, error_message, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [batch3.lastID, null, 2, 'fail', 'unauthorized', '受限资产需复核负责人处理', JSON.stringify({ form_no: 'DY-TEST-E02', borrower_name: '测试B', borrower_id_card: '110101199001011234', loan_amount: 200000, property_address: '测试地址B', property_type: '受限资产' })]
  );
  await db.run(
    'INSERT INTO batch_items (batch_id, form_id, row_index, status, error_type, error_message, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [batch3.lastID, null, 3, 'fail', 'old_version', '数据版本过旧，请使用最新模板', JSON.stringify({ form_no: 'DY-TEST-E03', borrower_name: '测试C', borrower_id_card: '110101199001011235', loan_amount: 300000, property_address: '测试地址C', _version: 1 })]
  );
  await db.run(
    'INSERT INTO batch_items (batch_id, form_id, row_index, status, error_type, error_message, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [batch3.lastID, null, 4, 'fail', 'status_conflict', '单据号 DY-2026-001 已存在', JSON.stringify({ form_no: 'DY-2026-001', borrower_name: '测试D', borrower_id_card: '110101199001011236', loan_amount: 400000, property_address: '测试地址D' })]
  );

  const batchIdMap = {
    'PC-2026-001': batch1.lastID,
    'PC-2026-002': batch2.lastID,
    'PC-2026-003': batch3.lastID
  };

  const batchAuditNotes = [
    { batch_no: 'PC-2026-001', content: '批次包含2条成功、1条缺证据失败，失败项已通知登记员补正', operator_id: riskId, operator_name: '孙风控' },
    { batch_no: 'PC-2026-002', content: '批次包含1条成功、1条旧版本失败，请使用V2以上模板', operator_id: supervisorId, operator_name: '李审核' },
    { batch_no: 'PC-2026-003', content: '四类失败样例演示批次：第1行缺证据、第2行越权（受限资产）、第3行旧版本（_version=1）、第4行状态冲突（单据号重复）', operator_id: registrarId, operator_name: '张登记' },
    { batch_no: 'PC-2026-003', content: '批次导入开始，共4条数据待处理', operator_id: registrarId, operator_name: '张登记' },
    { batch_no: 'PC-2026-003', content: '缺证据错误：缺少借款人姓名、房产地址、贷款金额等必填字段', operator_id: registrarId, operator_name: '张登记' },
    { batch_no: 'PC-2026-003', content: '越权错误：登记员无权导入受限资产类型数据，需由复核负责人处理', operator_id: supervisorId, operator_name: '李审核' },
    { batch_no: 'PC-2026-003', content: '旧版本错误：数据模板版本号_version < 2，需使用最新模板', operator_id: registrarId, operator_name: '张登记' },
    { batch_no: 'PC-2026-003', content: '状态冲突错误：单据号DY-2026-001已在系统中存在，不能重复导入', operator_id: reviewerId, operator_name: '王复核' },
    { batch_no: 'PC-2026-003', content: '批次处理完成，全部4条均为失败项，已生成错误报告', operator_id: creditorId, operator_name: '赵信贷' },
    { batch_no: 'PC-2026-003', content: '已通知相关人员处理失败项，待重新提交', operator_id: riskId, operator_name: '孙风控' }
  ];

  for (const note of batchAuditNotes) {
    await db.run(
      'INSERT INTO audit_notes (form_id, batch_id, content, operator_id, operator_name) VALUES (?, ?, ?, ?, ?)',
      [null, batchIdMap[note.batch_no], `[${note.batch_no}] ${note.content}`, note.operator_id, note.operator_name]
    );
  }

  console.log('Seed data inserted successfully!');
}

export { JWT_SECRET, seedData };
