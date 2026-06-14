const { db, initSchema } = require('./db');
const { v4: uuidv4 } = require('uuid');
const dayjs = require('dayjs');

function seed() {
  initSchema();

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

  const existingUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
  if (existingUsers > 0) {
    console.log('数据已存在，跳过初始化');
    return;
  }

  const users = [
    { id: 'u_registrar', username: 'registrar', password: '123456', name: '张登记', role: 'registrar', department: '实验教学中心' },
    { id: 'u_auditor', username: 'auditor', password: '123456', name: '李审核', role: 'auditor', department: '实验室管理科' },
    { id: 'u_reviewer', username: 'reviewer', password: '123456', name: '王复核', role: 'reviewer', department: '高校实验室' },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (id, username, password, name, role, department, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const u of users) {
    insertUser.run(u.id, u.username, u.password, u.name, u.role, u.department, now);
  }
  console.log('✅ 用户初始化完成');

  const orders = [
    {
      id: 'o_normal',
      order_no: 'BY2026060001',
      applicant: '陈老师',
      department: '物理学院',
      instrument_name: '电子显微镜',
      instrument_model: 'JEM-2100',
      serial_no: 'EM-001',
      quantity: 1,
      purpose: '纳米材料形貌表征',
      borrow_date: dayjs().subtract(5, 'day').format('YYYY-MM-DD'),
      expected_return_date: dayjs().add(10, 'day').format('YYYY-MM-DD'),
      status: 'pending_auditor_verify',
      current_handler_role: 'auditor',
      current_handler_id: 'u_auditor',
      created_by: 'u_registrar',
      warning_level: 'normal',
      version: 2,
    },
    {
      id: 'o_missing',
      order_no: 'BY2026060002',
      applicant: '刘教授',
      department: '化学学院',
      instrument_name: '高效液相色谱仪',
      instrument_model: 'Agilent 1260',
      serial_no: 'HPLC-023',
      quantity: 1,
      purpose: '有机化合物分离纯化',
      borrow_date: dayjs().subtract(3, 'day').format('YYYY-MM-DD'),
      expected_return_date: dayjs().add(5, 'day').format('YYYY-MM-DD'),
      status: 'pending_auditor_verify',
      current_handler_role: 'auditor',
      current_handler_id: 'u_auditor',
      created_by: 'u_registrar',
      warning_level: 'normal',
      version: 2,
    },
    {
      id: 'o_overdue',
      order_no: 'BY2026060003',
      applicant: '赵研究员',
      department: '生命科学学院',
      instrument_name: 'PCR扩增仪',
      instrument_model: 'Bio-Rad T100',
      serial_no: 'PCR-045',
      quantity: 2,
      purpose: '基因扩增实验',
      borrow_date: dayjs().subtract(20, 'day').format('YYYY-MM-DD'),
      expected_return_date: dayjs().subtract(5, 'day').format('YYYY-MM-DD'),
      status: 'pending_reviewer_review',
      current_handler_role: 'reviewer',
      current_handler_id: 'u_reviewer',
      created_by: 'u_registrar',
      is_overdue: 1,
      warning_level: 'overdue',
      overdue_reason: '实验周期延长，申请延期未获批准',
      overdue_fixed: 0,
      version: 3,
    },
    {
      id: 'o_overdue_fixed',
      order_no: 'BY2026060005',
      applicant: '周博后',
      department: '医学院',
      instrument_name: '流式细胞仪',
      instrument_model: 'BD FACSCelesta',
      serial_no: 'FCM-089',
      quantity: 1,
      purpose: '免疫细胞表型分析',
      borrow_date: dayjs().subtract(30, 'day').format('YYYY-MM-DD'),
      expected_return_date: dayjs().subtract(3, 'day').format('YYYY-MM-DD'),
      status: 'pending_reviewer_review',
      current_handler_role: 'reviewer',
      current_handler_id: 'u_reviewer',
      created_by: 'u_registrar',
      is_overdue: 1,
      warning_level: 'overdue',
      overdue_reason: '样本量突然扩大导致延迟',
      overdue_fixed: 1,
      version: 3,
    },
    {
      id: 'o_returned',
      order_no: 'BY2026060004',
      applicant: '孙博士',
      department: '材料学院',
      instrument_name: '万能材料试验机',
      instrument_model: 'Instron 5967',
      serial_no: 'UTM-012',
      quantity: 1,
      purpose: '金属材料力学性能测试',
      borrow_date: dayjs().subtract(10, 'day').format('YYYY-MM-DD'),
      expected_return_date: dayjs().add(2, 'day').format('YYYY-MM-DD'),
      status: 'pending_registrar_correct',
      current_handler_role: 'registrar',
      current_handler_id: 'u_registrar',
      created_by: 'u_registrar',
      warning_level: 'warning',
      version: 3,
    },
  ];

  const insertOrder = db.prepare(`
    INSERT INTO borrow_orders (
      id, order_no, applicant, department, instrument_name, instrument_model,
      serial_no, quantity, purpose, borrow_date, expected_return_date,
      status, current_handler_role, current_handler_id, created_by,
      created_at, updated_at, version, is_overdue, warning_level, overdue_reason, overdue_fixed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const o of orders) {
    insertOrder.run(
      o.id, o.order_no, o.applicant, o.department, o.instrument_name, o.instrument_model,
      o.serial_no, o.quantity, o.purpose, o.borrow_date, o.expected_return_date,
      o.status, o.current_handler_role, o.current_handler_id, o.created_by,
      now, now, o.version, o.is_overdue || 0, o.warning_level, o.overdue_reason || null, o.overdue_fixed || 0
    );
  }
  console.log('✅ 仪器借用单初始化完成');

  const attachments = [
    { id: 'a1', order_id: 'o_normal', stage: 'borrow', file_name: '借用申请单_EM001.pdf', file_url: '/files/borrow_001.pdf', uploaded_by: 'u_registrar' },
    { id: 'a2', order_id: 'o_normal', stage: 'usage', file_name: '使用登记表_EM001.xlsx', file_url: '/files/usage_001.xlsx', uploaded_by: 'u_registrar' },
    { id: 'a3', order_id: 'o_normal', stage: 'return', file_name: '归还验收单_EM001.pdf', file_url: '/files/return_001.pdf', uploaded_by: 'u_auditor' },

    // o_missing: 无附件，模拟"缺材料"状态

    { id: 'a5', order_id: 'o_overdue', stage: 'borrow', file_name: '借用申请单_PCR045.pdf', file_url: '/files/borrow_003.pdf', uploaded_by: 'u_registrar' },
    { id: 'a6', order_id: 'o_overdue', stage: 'usage', file_name: '使用登记表_PCR045.xlsx', file_url: '/files/usage_003.xlsx', uploaded_by: 'u_registrar' },
    // o_overdue 无逾期说明、无催还备注，属于"未补正"逾期单

    { id: 'a7', order_id: 'o_returned', stage: 'borrow', file_name: '借用申请单_UTM012.pdf', file_url: '/files/borrow_004.pdf', uploaded_by: 'u_registrar' },

    // o_overdue_fixed: 已补正逾期样例（有逾期说明附件 + 有催还备注）
    { id: 'a8', order_id: 'o_overdue_fixed', stage: 'borrow', file_name: '借用申请单_FCM089.pdf', file_url: '/files/borrow_005.pdf', uploaded_by: 'u_registrar' },
    { id: 'a9', order_id: 'o_overdue_fixed', stage: 'usage', file_name: '使用登记表_FCM089.xlsx', file_url: '/files/usage_005.xlsx', uploaded_by: 'u_registrar' },
    { id: 'a10', order_id: 'o_overdue_fixed', stage: 'overdue', file_name: '逾期说明_FCM089.pdf', file_url: '/files/overdue_005.pdf', uploaded_by: 'u_auditor' },
  ];

  const insertAttachment = db.prepare(`
    INSERT INTO attachments (id, order_id, stage, file_name, file_type, file_url, uploaded_by, uploaded_at, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const a of attachments) {
    insertAttachment.run(a.id, a.order_id, a.stage, a.file_name, 'application/pdf', a.file_url, a.uploaded_by, now, null);
  }
  console.log('✅ 附件初始化完成');

  const records = [
    {
      id: 'r1', order_id: 'o_normal', from_status: null, to_status: 'pending_registrar_submit',
      action: 'submit', actor_id: 'u_registrar', actor_name: '张登记', actor_role: 'registrar',
      comment: '首次提交电子显微镜借用申请', evidence_stage: 'borrow', version_after: 1,
    },
    {
      id: 'r2', order_id: 'o_normal', from_status: 'pending_registrar_submit', to_status: 'pending_auditor_verify',
      action: 'submit', actor_id: 'u_registrar', actor_name: '张登记', actor_role: 'registrar',
      comment: '提交至审核主管核验', evidence_stage: 'borrow', version_after: 2,
    },

    {
      id: 'r3', order_id: 'o_missing', from_status: null, to_status: 'pending_registrar_submit',
      action: 'submit', actor_id: 'u_registrar', actor_name: '张登记', actor_role: 'registrar',
      comment: '提交液相色谱仪借用', evidence_stage: 'borrow', version_after: 1,
    },
    {
      id: 'r4', order_id: 'o_missing', from_status: 'pending_registrar_submit', to_status: 'pending_auditor_verify',
      action: 'submit', actor_id: 'u_registrar', actor_name: '张登记', actor_role: 'registrar',
      comment: '申请材料已上传', evidence_stage: 'borrow', version_after: 2,
    },

    {
      id: 'r5', order_id: 'o_overdue', from_status: null, to_status: 'pending_registrar_submit',
      action: 'submit', actor_id: 'u_registrar', actor_name: '张登记', actor_role: 'registrar',
      comment: 'PCR仪借用申请', evidence_stage: 'borrow', version_after: 1,
    },
    {
      id: 'r6', order_id: 'o_overdue', from_status: 'pending_registrar_submit', to_status: 'pending_auditor_verify',
      action: 'submit', actor_id: 'u_registrar', actor_name: '张登记', actor_role: 'registrar',
      comment: '提交审核', evidence_stage: 'borrow', version_after: 2,
    },
    {
      id: 'r7', order_id: 'o_overdue', from_status: 'pending_auditor_verify', to_status: 'pending_reviewer_review',
      action: 'verify_pass', actor_id: 'u_auditor', actor_name: '李审核', actor_role: 'auditor',
      comment: '材料齐全，通过核验', evidence_stage: 'borrow', version_after: 3,
    },

    {
      id: 'r11', order_id: 'o_overdue_fixed', from_status: null, to_status: 'pending_registrar_submit',
      action: 'submit', actor_id: 'u_registrar', actor_name: '张登记', actor_role: 'registrar',
      comment: '流式细胞仪借用申请', evidence_stage: 'borrow', version_after: 1,
    },
    {
      id: 'r12', order_id: 'o_overdue_fixed', from_status: 'pending_registrar_submit', to_status: 'pending_auditor_verify',
      action: 'submit', actor_id: 'u_registrar', actor_name: '张登记', actor_role: 'registrar',
      comment: '提交审核', evidence_stage: 'borrow', version_after: 2,
    },
    {
      id: 'r13', order_id: 'o_overdue_fixed', from_status: 'pending_auditor_verify', to_status: 'pending_reviewer_review',
      action: 'verify_pass', actor_id: 'u_auditor', actor_name: '李审核', actor_role: 'auditor',
      comment: '虽已逾期，但已补录逾期说明附件并完成催还记录', evidence_stage: 'borrow',
      exception_reason: '样本量突增导致逾期，已按流程完成补正', version_after: 3,
    },

    {
      id: 'r8', order_id: 'o_returned', from_status: null, to_status: 'pending_registrar_submit',
      action: 'submit', actor_id: 'u_registrar', actor_name: '张登记', actor_role: 'registrar',
      comment: '万能试验机借用申请', evidence_stage: 'borrow', version_after: 1,
    },
    {
      id: 'r9', order_id: 'o_returned', from_status: 'pending_registrar_submit', to_status: 'pending_auditor_verify',
      action: 'submit', actor_id: 'u_registrar', actor_name: '张登记', actor_role: 'registrar',
      comment: '提交审核', evidence_stage: 'borrow', version_after: 2,
    },
    {
      id: 'r10', order_id: 'o_returned', from_status: 'pending_auditor_verify', to_status: 'pending_registrar_correct',
      action: 'verify_fail', actor_id: 'u_auditor', actor_name: '李审核', actor_role: 'auditor',
      comment: '附件扫描件不清晰，且缺少导师签字页，请补正', evidence_stage: 'borrow',
      exception_reason: '附件不合格+缺少签字页', version_after: 3,
    },
  ];

  const insertRecord = db.prepare(`
    INSERT INTO processing_records (
      id, order_id, from_status, to_status, action, actor_id, actor_name, actor_role,
      comment, evidence_stage, exception_reason, created_at, version_after
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const r of records) {
    insertRecord.run(
      r.id, r.order_id, r.from_status, r.to_status, r.action, r.actor_id, r.actor_name, r.actor_role,
      r.comment, r.evidence_stage, r.exception_reason || null, now, r.version_after
    );
  }
  console.log('✅ 处理记录初始化完成');

  const auditNotes = [
    { id: 'n1', order_id: 'o_normal', note: '高值精密仪器，使用过程需重点关注', created_by: 'u_reviewer', tag: null, exception_reason: null },
    { id: 'n2', order_id: 'o_overdue', note: '已逾期5天，需立即催还并记录原因', created_by: 'u_auditor', tag: null, exception_reason: '逾期超过5天，尚未补正材料' },
    { id: 'n3', order_id: 'o_returned', note: '状态冲突记录：退回后需补正附件', created_by: 'u_reviewer', tag: null, exception_reason: null },
    { id: 'n4', order_id: 'o_overdue_fixed', note: '已电话联系周博后催还，承诺2026-06-16前归还并完成样本整理', created_by: 'u_auditor', tag: 'overdue_reminder', exception_reason: null },
    { id: 'n5', order_id: 'o_overdue_fixed', note: '逾期说明附件已收到，样本处理完毕即可归还', created_by: 'u_reviewer', tag: null, exception_reason: null },
  ];

  const insertNote = db.prepare(`
    INSERT INTO audit_notes (id, order_id, note, tag, exception_reason, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const n of auditNotes) {
    insertNote.run(n.id, n.order_id, n.note, n.tag || null, n.exception_reason || null, n.created_by, now);
  }
  console.log('✅ 审计备注初始化完成');

  console.log('\n🎉 所有演示数据初始化完成!');
  console.log('\n📋 演示账号:');
  console.log('  仪器借用登记员: registrar / 123456');
  console.log('  仪器借用审核主管: auditor / 123456');
  console.log('  高校实验室复核负责人: reviewer / 123456');
}

if (require.main === module) {
  seed();
}

module.exports = { seed };
