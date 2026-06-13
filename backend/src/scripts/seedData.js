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
      version: 3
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
      version: 1,
      anomaly_reason: 'MISSING_ID',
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
      is_overdue: 1
    },
    {
      record_no: 'REC-2024-0004',
      patient_name: '赵六',
      patient_id_card: '110101199004044567',
      examination_type: '综合检查',
      status: 'pending_review',
      current_handler: operationSupervisor.id,
      created_by: optometrist.id,
      deadline: addDays(now, 1),
      version: 3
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
    (record_id, action, from_status, to_status, operator_id, operator_role, remark, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  
  const record1 = db.prepare("SELECT id FROM examination_records WHERE record_no = 'REC-2024-0001'").get();
  if (record1) {
    insertProcessing.run(record1.id, 'create', 'draft', 'draft', optometrist.id, 'optometrist', '创建检查记录', 1);
    insertProcessing.run(record1.id, 'submit', 'draft', 'pending_review', optometrist.id, 'optometrist', '提交复核', 1);
    insertProcessing.run(record1.id, 'verify', 'pending_review', 'pending_review', ophthalmologist.id, 'ophthalmologist', '核验通过', 2);
    insertProcessing.run(record1.id, 'archive', 'pending_review', 'archived', operationSupervisor.id, 'operation_supervisor', '归档完成', 3);
  }
  
  const record2 = db.prepare("SELECT id FROM examination_records WHERE record_no = 'REC-2024-0002'").get();
  if (record2) {
    insertProcessing.run(record2.id, 'create', 'draft', 'draft', optometrist.id, 'optometrist', '创建检查记录', 1);
    insertProcessing.run(record2.id, 'submit', 'draft', 'pending_review', optometrist.id, 'optometrist', '提交复核', 1);
    insertProcessing.run(record2.id, 'reject', 'pending_review', 'draft', ophthalmologist.id, 'ophthalmologist', '缺少身份证件，退回补正', 1);
    insertProcessing.run(record2.id, 'anomaly_mark', 'draft', 'draft', ophthalmologist.id, 'ophthalmologist', '标记异常：缺少身份证件', 1);
  }
  
  const record3 = db.prepare("SELECT id FROM examination_records WHERE record_no = 'REC-2024-0003'").get();
  if (record3) {
    insertProcessing.run(record3.id, 'create', 'draft', 'draft', optometrist.id, 'optometrist', '创建检查记录', 1);
    insertProcessing.run(record3.id, 'submit', 'draft', 'pending_review', optometrist.id, 'optometrist', '提交复核', 1);
    insertProcessing.run(record3.id, 'verify', 'pending_review', 'pending_review', ophthalmologist.id, 'ophthalmologist', '核验通过，待运营复核', 2);
  }
  
  const record4 = db.prepare("SELECT id FROM examination_records WHERE record_no = 'REC-2024-0004'").get();
  if (record4) {
    insertProcessing.run(record4.id, 'create', 'draft', 'draft', optometrist.id, 'optometrist', '创建检查记录', 1);
    insertProcessing.run(record4.id, 'submit', 'draft', 'pending_review', optometrist.id, 'optometrist', '提交复核', 1);
    insertProcessing.run(record4.id, 'verify', 'pending_review', 'pending_review', ophthalmologist.id, 'ophthalmologist', '核验通过，待运营复核', 2);
    insertProcessing.run(record4.id, 'return', 'pending_review', 'pending_review', operationSupervisor.id, 'operation_supervisor', '需补充材料说明', 3);
  }
  
  console.log('检查记录数据插入完成');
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
