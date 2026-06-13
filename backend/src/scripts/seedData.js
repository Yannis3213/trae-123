const bcrypt = require('bcryptjs');
const db = require('../config/database');

const passwordHash = bcrypt.hashSync('123456', 10);

const users = [
  { username: 'yanguangshi', password: passwordHash, role: 'optometrist', name: '张验光师' },
  { username: 'yanke', password: passwordHash, role: 'ophthalmologist', name: '李医生' },
  { username: 'yunying', password: passwordHash, role: 'operation_supervisor', name: '王主管' }
];

const exceptionReasons = [
  { code: 'MISSING_ID', name: '缺少身份证件', description: '患者未提供有效身份证件', applicable_stage: 'registration' },
  { code: 'MISSING_INSURANCE', name: '缺少保险凭证', description: '患者未提供保险相关凭证', applicable_stage: 'registration' },
  { code: 'INCOMPLETE_EXAM', name: '检查项目不完整', description: '部分检查项目未完成', applicable_stage: 'verification' },
  { code: 'AMBIGUOUS_RESULT', name: '检查结果存疑', description: '检查结果不明确，需要重新检查', applicable_stage: 'verification' },
  { code: 'DOCUMENT_ERROR', name: '文档填写错误', description: '检查文档存在填写错误', applicable_stage: 'review' },
  { code: 'SIGNATURE_MISSING', name: '缺少签名', description: '缺少必要的医生签名', applicable_stage: 'review' },
  { code: 'EXPIRED', name: '超时未处理', description: '单据处理超时', applicable_stage: 'all' }
];

function seedUsers() {
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (username, password, role, name)
    VALUES (?, ?, ?, ?)
  `);

  const transaction = db.transaction((users) => {
    for (const user of users) {
      insertUser.run(user.username, user.password, user.role, user.name);
    }
  });

  transaction(users);
  console.log('用户数据插入完成');
}

function seedExceptionReasons() {
  const insertReason = db.prepare(`
    INSERT OR IGNORE INTO exception_reasons (code, name, description, applicable_stage)
    VALUES (?, ?, ?, ?)
  `);

  const transaction = db.transaction((reasons) => {
    for (const reason of reasons) {
      insertReason.run(reason.code, reason.name, reason.description, reason.applicable_stage);
    }
  });

  transaction(exceptionReasons);
  console.log('异常原因数据插入完成');
}

function seedExaminationRecords() {
  const optometrist = db.prepare("SELECT id FROM users WHERE role = 'optometrist'").get();
  const ophthalmologist = db.prepare("SELECT id FROM users WHERE role = 'ophthalmologist'").get();
  const operationSupervisor = db.prepare("SELECT id FROM users WHERE role = 'operation_supervisor'").get();

  const now = new Date();

  const addDays = (date, days) => {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result.toISOString().replace('T', ' ').substring(0, 19);
  };

  const records = [
    {
      record_no: 'REC-2024-0001',
      patient_name: '张三',
      patient_id_card: '110101199001011234',
      examination_type: '常规验光',
      status: 'archived',
      current_handler: null,
      created_by: optometrist.id,
      deadline: addDays(now, -5),
      version: 4,
      anomaly_reason: null,
      anomaly_handler_role: null
    },
    {
      record_no: 'REC-2024-0002',
      patient_name: '李四',
      patient_id_card: '110101199002022345',
      examination_type: '眼底检查',
      status: 'draft',
      current_handler: optometrist.id,
      created_by: optometrist.id,
      deadline: addDays(now, 2),
      version: 2,
      anomaly_reason: '缺少身份证件',
      anomaly_handler_role: 'optometrist'
    },
    {
      record_no: 'REC-2024-0003',
      patient_name: '王五',
      patient_id_card: '110101199003033456',
      examination_type: '眼压测量',
      status: 'pending_review',
      current_handler: ophthalmologist.id,
      created_by: optometrist.id,
      deadline: addDays(now, -2),
      version: 2,
      is_overdue: 1,
      anomaly_reason: null,
      anomaly_handler_role: null
    },
    {
      record_no: 'REC-2024-0004',
      patient_name: '赵六',
      patient_id_card: '110101199004044567',
      examination_type: '综合检查',
      status: 'pending_review',
      current_handler: operationSupervisor.id,
      created_by: optometrist.id,
      deadline: addDays(now, 5),
      version: 3,
      anomaly_reason: null,
      anomaly_handler_role: null
    },
    {
      record_no: 'REC-2024-0005',
      patient_name: '孙七',
      patient_id_card: '110101199005055678',
      examination_type: '角膜地形图',
      status: 'pending_review',
      current_handler: ophthalmologist.id,
      created_by: optometrist.id,
      deadline: addDays(now, 1),
      version: 4,
      anomaly_reason: '检查项目不完整，需补测曲率',
      anomaly_handler_role: 'ophthalmologist'
    }
  ];

  const insertRecord = db.prepare(`
    INSERT OR IGNORE INTO examination_records
    (record_no, patient_name, patient_id_card, examination_type, status, current_handler,
     created_by, deadline, version, is_overdue, anomaly_reason, anomaly_handler_role)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const transaction = db.transaction((records) => {
    for (const record of records) {
      insertRecord.run(
        record.record_no, record.patient_name, record.patient_id_card,
        record.examination_type, record.status, record.current_handler,
        record.created_by, record.deadline, record.version,
        record.is_overdue || 0, record.anomaly_reason || null,
        record.anomaly_handler_role || null
      );
    }
  });

  transaction(records);

  const insertProcessing = db.prepare(`
    INSERT INTO processing_records
    (record_id, action, from_status, to_status, operator_id, operator_role,
     remark, anomaly_reason, evidence_ids, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAudit = db.prepare(`
    INSERT INTO audit_notes (record_id, note, operator_id, operator_role)
    VALUES (?, ?, ?, ?)
  `);

  function addProcessing(recordNo, rows) {
    const rec = db.prepare("SELECT id FROM examination_records WHERE record_no = ?").get(recordNo);
    if (!rec) return;
    for (const row of rows) {
      insertProcessing.run(
        rec.id, row.action, row.from, row.to,
        row.operator_id, row.operator_role,
        row.remark || null, row.anomaly_reason || null,
        row.evidence_ids || null, row.version
      );
      const auditNote = row.remark ? `${row.action}: ${row.remark}` : row.action;
      insertAudit.run(rec.id, auditNote, row.operator_id, row.operator_role);
    }
  }

  addProcessing('REC-2024-0001', [
    { action: 'create', from: 'draft', to: 'draft', operator_id: optometrist.id, operator_role: 'optometrist', remark: '创建检查记录', version: 1 },
    { action: 'submit', from: 'draft', to: 'pending_review', operator_id: optometrist.id, operator_role: 'optometrist', remark: '提交复核，材料已齐全', version: 2, evidence_ids: JSON.stringify([1, 2]) },
    { action: 'verify', from: 'pending_review', to: 'pending_review', operator_id: ophthalmologist.id, operator_role: 'ophthalmologist', remark: '医生核验：检查结果正常，建议配镜', version: 3, evidence_ids: JSON.stringify([3, 4]) },
    { action: 'archive', from: 'pending_review', to: 'archived', operator_id: operationSupervisor.id, operator_role: 'operation_supervisor', remark: '运营复核通过，已归档', version: 4, evidence_ids: JSON.stringify([5]) }
  ]);

  addProcessing('REC-2024-0002', [
    { action: 'create', from: 'draft', to: 'draft', operator_id: optometrist.id, operator_role: 'optometrist', remark: '创建检查记录', version: 1 },
    { action: 'submit', from: 'draft', to: 'pending_review', operator_id: optometrist.id, operator_role: 'optometrist', remark: '提交复核', version: 2 },
    { action: 'reject', from: 'pending_review', to: 'draft', operator_id: ophthalmologist.id, operator_role: 'ophthalmologist', remark: '缺少身份证件，退回补正', version: 2, anomaly_reason: '缺少身份证件' },
    { action: 'anomaly_mark', from: 'draft', to: 'draft', operator_id: ophthalmologist.id, operator_role: 'ophthalmologist', remark: '标记异常：缺少身份证件', version: 2, anomaly_reason: '缺少身份证件' }
  ]);

  addProcessing('REC-2024-0003', [
    { action: 'create', from: 'draft', to: 'draft', operator_id: optometrist.id, operator_role: 'optometrist', remark: '创建检查记录', version: 1 },
    { action: 'submit', from: 'draft', to: 'pending_review', operator_id: optometrist.id, operator_role: 'optometrist', remark: '提交复核', version: 2, evidence_ids: JSON.stringify([6]) }
  ]);

  addProcessing('REC-2024-0004', [
    { action: 'create', from: 'draft', to: 'draft', operator_id: optometrist.id, operator_role: 'optometrist', remark: '创建检查记录', version: 1 },
    { action: 'submit', from: 'draft', to: 'pending_review', operator_id: optometrist.id, operator_role: 'optometrist', remark: '提交复核，检查完成', version: 2, evidence_ids: JSON.stringify([7, 8]) },
    { action: 'verify', from: 'pending_review', to: 'pending_review', operator_id: ophthalmologist.id, operator_role: 'ophthalmologist', remark: '医生核验通过，所有结果正常，待运营主管归档', version: 3, evidence_ids: JSON.stringify([9, 10]) }
  ]);

  addProcessing('REC-2024-0005', [
    { action: 'create', from: 'draft', to: 'draft', operator_id: optometrist.id, operator_role: 'optometrist', remark: '创建检查记录', version: 1 },
    { action: 'submit', from: 'draft', to: 'pending_review', operator_id: optometrist.id, operator_role: 'optometrist', remark: '提交复核', version: 2, evidence_ids: JSON.stringify([11]) },
    { action: 'verify', from: 'pending_review', to: 'pending_review', operator_id: ophthalmologist.id, operator_role: 'ophthalmologist', remark: '核验通过，待运营复核', version: 3, evidence_ids: JSON.stringify([12]) },
    { action: 'return', from: 'pending_review', to: 'pending_review', operator_id: operationSupervisor.id, operator_role: 'operation_supervisor', remark: '需补充角膜曲率数据说明，请眼科医生补充检查项目', version: 4, anomaly_reason: '检查项目不完整，需补测曲率' }
  ]);

  console.log('检查记录数据（含 processing_records、audit_notes）插入完成');
}

try {
  seedUsers();
  seedExceptionReasons();
  seedExaminationRecords();
  console.log('所有数据种子插入成功！');
  process.exit(0);
} catch (error) {
  console.error('数据种子插入失败：', error.message);
  process.exit(1);
}
