const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, '..', 'data', 'complaint.db');
const db = new Database(dbPath);

function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username VARCHAR(50) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      name VARCHAR(100) NOT NULL,
      role VARCHAR(20) NOT NULL,
      role_name VARCHAR(50) NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_no VARCHAR(50) UNIQUE NOT NULL,
      product_model VARCHAR(100) NOT NULL,
      complaint_type VARCHAR(50) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'pending_correction',
      phase VARCHAR(30) NOT NULL DEFAULT 'analysis',
      current_handler VARCHAR(50) NOT NULL,
      handler_role VARCHAR(20) NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      due_date DATETIME,
      complaint_source TEXT,
      problem_description TEXT,
      preliminary_analysis TEXT,
      d1_team TEXT,
      d2_problem TEXT,
      d3_containment TEXT,
      d4_root_cause TEXT,
      d5_corrective TEXT,
      d6_verification TEXT,
      d7_prevention TEXT,
      d8_closure TEXT,
      verification_cycle TEXT,
      verification_result TEXT,
      verification_conclusion TEXT,
      batch_no VARCHAR(50),
      source_type VARCHAR(50),
      original_text TEXT,
      difference TEXT,
      duplicate_blocked BOOLEAN DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id INTEGER,
      operator VARCHAR(100) NOT NULL,
      operator_role VARCHAR(50) NOT NULL,
      action VARCHAR(50) NOT NULL,
      old_status VARCHAR(30),
      new_status VARCHAR(30),
      remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    );

    CREATE TABLE IF NOT EXISTS ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no VARCHAR(50) NOT NULL,
      source_type VARCHAR(50) NOT NULL,
      original_text TEXT,
      difference TEXT,
      duplicate_blocked BOOLEAN DEFAULT 0,
      duplicate_reason TEXT,
      operator VARCHAR(100),
      operator_role VARCHAR(50),
      import_time DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
    CREATE INDEX IF NOT EXISTS idx_complaints_handler ON complaints(current_handler);
    CREATE INDEX IF NOT EXISTS idx_audit_complaint ON audit_logs(complaint_id);
  `);

  runMigrations();

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount === 0) {
    seedUsers();
    seedComplaints();
    seedLedger();
  }
}

function runMigrations() {
  const ledgerMigrations = [
    { table: 'ledger', column: 'duplicate_reason', type: 'TEXT', default: "''" },
    { table: 'ledger', column: 'operator', type: 'VARCHAR(100)', default: "''" },
    { table: 'ledger', column: 'operator_role', type: 'VARCHAR(50)', default: "''" },
  ];

  for (const m of ledgerMigrations) {
    const colExists = db.prepare(
      "SELECT COUNT(*) as cnt FROM pragma_table_info(?) WHERE name = ?"
    ).get(m.table, m.column);
    if (colExists.cnt === 0) {
      db.exec(`ALTER TABLE ${m.table} ADD COLUMN ${m.column} ${m.type} DEFAULT ${m.default}`);
      console.log(`Migration: added ${m.column} to ${m.table}`);
    }
  }

  const auditCols = db.prepare("PRAGMA table_info(audit_logs)").all();
  const complaintIdCol = auditCols.find(c => c.name === 'complaint_id');
  if (complaintIdCol && complaintIdCol.notnull === 1) {
    const foreignKeyInfo = db.prepare("PRAGMA foreign_key_list(audit_logs)").all();
    const fkDefs = foreignKeyInfo.map(fk =>
      `FOREIGN KEY (${fk.from}) REFERENCES ${fk.table}(${fk.to})`
    ).join(', ');
    const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='audit_logs'").get();
    if (tableExists) {
      try {
        db.exec(`
          PRAGMA foreign_keys = OFF;
          CREATE TABLE IF NOT EXISTS audit_logs_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id INTEGER,
            operator VARCHAR(100) NOT NULL,
            operator_role VARCHAR(50) NOT NULL,
            action VARCHAR(50) NOT NULL,
            old_status VARCHAR(30),
            new_status VARCHAR(30),
            remark TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            ${fkDefs ? ', ' + fkDefs : ''}
          );
          INSERT INTO audit_logs_new SELECT * FROM audit_logs;
          DROP TABLE audit_logs;
          ALTER TABLE audit_logs_new RENAME TO audit_logs;
          CREATE INDEX IF NOT EXISTS idx_audit_complaint ON audit_logs(complaint_id);
          PRAGMA foreign_keys = ON;
        `);
        console.log('Migration: rebuilt audit_logs (complaint_id nullable)');
      } catch (e) {
        console.error('Migration: audit_logs rebuild failed', e.message);
      }
    }
  }

  const indexExists = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='index' AND name='idx_audit_complaint'"
  ).get();
  if (!indexExists) {
    db.exec('CREATE INDEX IF NOT EXISTS idx_audit_complaint ON audit_logs(complaint_id)');
  }
}

function seedUsers() {
  const salt = bcrypt.genSaltSync(10);
  const hash = bcrypt.hashSync('123456', salt);

  const users = [
    { username: 'registrar', name: '张登记', role: 'registrar', roleName: '客诉整改登记员' },
    { username: 'supervisor', name: '李主管', role: 'supervisor', roleName: '客诉整改审核主管' },
    { username: 'manager', name: '王经理', role: 'manager', roleName: '电子元器件工厂复核负责人' },
    { username: 'material', name: '赵物料', role: 'material', roleName: '物料员' },
    { username: 'quality', name: '陈品质', role: 'quality', roleName: '品质工程师' },
    { username: 'production', name: '刘生产', role: 'production', roleName: '生产经理' },
  ];

  const stmt = db.prepare('INSERT INTO users (username, password_hash, name, role, role_name) VALUES (?, ?, ?, ?, ?)');
  const tx = db.transaction((users) => {
    for (const user of users) {
      stmt.run(user.username, hash, user.name, user.role, user.roleName);
    }
  });
  tx(users);
  console.log('Users seeded');
}

function seedComplaints() {
  const today = new Date();
  const pastDate = new Date(today);
  pastDate.setDate(today.getDate() - 15);
  const futureDate = new Date(today);
  futureDate.setDate(today.getDate() + 7);
  const overdueDate = new Date(today);
  overdueDate.setDate(today.getDate() - 3);

  const complaints = [
    {
      complaint_no: 'KS-2026-001',
      product_model: 'MCU-STM32F103',
      complaint_type: '虚焊',
      status: 'pending_correction',
      phase: 'analysis',
      current_handler: '张登记',
      handler_role: 'registrar',
      due_date: futureDate.toISOString(),
      complaint_source: '客户A-华为终端',
      problem_description: 'SMT焊接后出现引脚虚焊，不良率3%',
      preliminary_analysis: '初步判断为焊盘氧化导致',
      batch_no: 'B20260601',
      source_type: '客户投诉',
      original_text: '华为反馈STM32F103芯片焊接不良',
      duplicate_blocked: 0,
    },
    {
      complaint_no: 'KS-2026-002',
      product_model: 'RES-0805-10K',
      complaint_type: '阻值偏差',
      status: 'pending_correction',
      phase: '8d_correction',
      current_handler: '张登记',
      handler_role: 'registrar',
      due_date: futureDate.toISOString(),
      complaint_source: '客户B-小米',
      problem_description: '贴片电阻阻值超出公差范围±5%',
      preliminary_analysis: '待补充8D报告',
      d1_team: '整改小组：物料、品质、生产',
      d2_problem: '',
      batch_no: 'B20260602',
      source_type: '客户投诉',
      original_text: '小米反馈电阻阻值偏差',
      duplicate_blocked: 0,
    },
    {
      complaint_no: 'KS-2026-003',
      product_model: 'CAP-0603-104',
      complaint_type: '漏件',
      status: 'pending_correction',
      phase: 'analysis',
      current_handler: '赵物料',
      handler_role: 'material',
      due_date: overdueDate.toISOString(),
      complaint_source: '客户C-OPPO',
      problem_description: 'PCB板上电容漏贴',
      preliminary_analysis: '',
      batch_no: 'B20260603',
      source_type: '客户投诉',
      original_text: 'OPPO反馈电容漏件',
      duplicate_blocked: 0,
    },
    {
      complaint_no: 'KS-2026-004',
      product_model: 'DIODE-1N4007',
      complaint_type: '反向击穿',
      status: 'under_review',
      phase: '8d_correction',
      current_handler: '李主管',
      handler_role: 'supervisor',
      due_date: futureDate.toISOString(),
      complaint_source: '客户D-VIVO',
      problem_description: '二极管反向耐压测试失败',
      preliminary_analysis: '芯片工艺问题',
      d1_team: '整改小组：品质主导',
      d2_problem: 'D2问题描述：1N4007反向击穿电压低于规格值1000V',
      d3_containment: 'D3围堵措施：全数检验已出货批次',
      d4_root_cause: 'D4根本原因：晶圆掺杂浓度不均匀',
      d5_corrective: 'D5纠正措施：优化晶圆工艺参数',
      d6_verification: 'D6效果验证：待生产验证',
      batch_no: 'B20260604',
      source_type: '客户投诉',
      original_text: 'VIVO反馈二极管反向击穿',
      duplicate_blocked: 0,
    },
    {
      complaint_no: 'KS-2026-005',
      product_model: 'TRANSISTOR-2N2222',
      complaint_type: '放大倍数偏低',
      status: 'under_review',
      phase: '8d_correction',
      current_handler: '陈品质',
      handler_role: 'quality',
      due_date: futureDate.toISOString(),
      complaint_source: '客户E-魅族',
      problem_description: '三极管放大倍数hFE低于规格下限',
      preliminary_analysis: '封装过程参数异常',
      d1_team: '整改小组：品质、生产',
      d2_problem: 'D2：hFE最小值要求100，实测仅60-80',
      d3_containment: 'D3：全检库存20000PCS',
      d4_root_cause: 'D4：基区扩散时间不足',
      batch_no: 'B20260605',
      source_type: '客户投诉',
      original_text: '魅族反馈三极管放大倍数偏低',
      duplicate_blocked: 0,
    },
    {
      complaint_no: 'KS-2026-006',
      product_model: 'LED-0805-RED',
      complaint_type: '亮度不均',
      status: 'pending_archive',
      phase: 'recurrence_verification',
      current_handler: '王经理',
      handler_role: 'manager',
      due_date: futureDate.toISOString(),
      complaint_source: '客户F-一加',
      problem_description: 'LED灯珠亮度差异超过20%',
      preliminary_analysis: '荧光粉涂布不均',
      d1_team: '整改小组：全员参与',
      d2_problem: 'D2：亮度差异超标',
      d3_containment: 'D3：分光机筛选',
      d4_root_cause: 'D4：荧光粉喷涂压力不稳定',
      d5_corrective: 'D5：增加压力传感器闭环控制',
      d6_verification: 'D6：连续3批次验证通过',
      d7_prevention: 'D7：压力监控纳入SPC',
      d8_closure: 'D8：待确认闭环',
      verification_cycle: '3个月',
      verification_result: '首批验证通过率99.8%',
      batch_no: 'B20260606',
      source_type: '客户投诉',
      original_text: '一加反馈LED亮度不均',
      duplicate_blocked: 0,
    },
    {
      complaint_no: 'KS-2026-007',
      product_model: 'IC-74HC00',
      complaint_type: '功能失效',
      status: 'completed',
      phase: 'recurrence_verification',
      current_handler: '王经理',
      handler_role: 'manager',
      due_date: pastDate.toISOString(),
      complaint_source: '客户G-联想',
      problem_description: '逻辑门输出异常',
      preliminary_analysis: 'ESD损伤',
      d1_team: '整改小组：品质、研发',
      d2_problem: 'D2：与非门功能失效',
      d3_containment: 'D3：更换ESD防护包装',
      d4_root_cause: 'D4：生产车间ESD接地不良',
      d5_corrective: 'D5：增加ESD点检频次',
      d6_verification: 'D6：连续10批次无异常',
      d7_prevention: 'D7：ESD培训每月一次',
      d8_closure: 'D8：已闭环',
      verification_cycle: '6个月',
      verification_result: '验证通过，零复发',
      verification_conclusion: '整改有效，同意办结',
      batch_no: 'B20260607',
      source_type: '客户投诉',
      original_text: '联想反馈74HC00功能失效',
      duplicate_blocked: 0,
    },
    {
      complaint_no: 'KS-2026-008',
      product_model: 'FUSE-1206-1A',
      complaint_type: '熔断电流不符',
      status: 'pending_correction',
      phase: '8d_correction',
      current_handler: '刘生产',
      handler_role: 'production',
      due_date: overdueDate.toISOString(),
      complaint_source: '客户H-戴尔',
      problem_description: '保险丝熔断电流偏差±20%',
      preliminary_analysis: '合金丝成分偏差',
      d1_team: '',
      batch_no: 'B20260608',
      source_type: '客户投诉',
      original_text: '戴尔反馈保险丝熔断电流不符',
      duplicate_blocked: 0,
    },
    {
      complaint_no: 'KS-2026-009',
      product_model: 'CONNECTOR-USB-C',
      complaint_type: '插拔力不足',
      status: 'pending_correction',
      phase: 'analysis',
      current_handler: '张登记',
      handler_role: 'registrar',
      due_date: futureDate.toISOString(),
      complaint_source: '客户I-华硕',
      problem_description: '',
      preliminary_analysis: '',
      batch_no: 'B20260609',
      source_type: '内部自检',
      original_text: '华硕反馈USB-C插拔力不足',
      duplicate_blocked: 0,
    },
    {
      complaint_no: 'KS-2026-010',
      product_model: 'CRYSTAL-16MHz',
      complaint_type: '频偏',
      status: 'under_review',
      phase: '8d_correction',
      current_handler: '李主管',
      handler_role: 'supervisor',
      due_date: futureDate.toISOString(),
      complaint_source: '客户J-宏碁',
      problem_description: '晶振频率偏差超过±20ppm',
      preliminary_analysis: '封装应力导致',
      d1_team: '整改小组：品质、研发',
      d2_problem: 'D2：频偏超标',
      d3_containment: 'D3：100%频偏测试',
      d4_root_cause: 'D4：点胶量过多导致应力',
      d5_corrective: 'D5：优化点胶工艺',
      d6_verification: '',
      batch_no: 'B20260610',
      source_type: '客户投诉',
      original_text: '宏碁反馈晶振频偏',
      duplicate_blocked: 0,
    },
  ];

  const stmt = db.prepare(`
    INSERT INTO complaints (
      complaint_no, product_model, complaint_type, status, phase,
      current_handler, handler_role, due_date, complaint_source,
      problem_description, preliminary_analysis, d1_team, d2_problem,
      d3_containment, d4_root_cause, d5_corrective, d6_verification,
      d7_prevention, d8_closure, verification_cycle, verification_result,
      verification_conclusion, batch_no, source_type, original_text,
      difference, duplicate_blocked
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction((complaints) => {
    for (const c of complaints) {
      stmt.run(
        c.complaint_no, c.product_model, c.complaint_type, c.status, c.phase,
        c.current_handler, c.handler_role, c.due_date, c.complaint_source,
        c.problem_description, c.preliminary_analysis, c.d1_team, c.d2_problem,
        c.d3_containment, c.d4_root_cause, c.d5_corrective, c.d6_verification,
        c.d7_prevention, c.d8_closure, c.verification_cycle, c.verification_result,
        c.verification_conclusion, c.batch_no, c.source_type, c.original_text,
        c.difference, c.duplicate_blocked
      );
    }
  });
  tx(complaints);
  console.log('Complaints seeded');

  seedAuditLogs();
}

function seedAuditLogs() {
  const logs = [
    { complaint_id: 7, operator: '张登记', operator_role: 'registrar', action: '创建客诉', old_status: null, new_status: 'pending_correction', remark: '客诉整改单创建' },
    { complaint_id: 7, operator: '张登记', operator_role: 'registrar', action: '提交审核', old_status: 'pending_correction', new_status: 'under_review', remark: '客诉分析和8D整改已完成，提交审核' },
    { complaint_id: 7, operator: '李主管', operator_role: 'supervisor', action: '审核通过', old_status: 'under_review', new_status: 'pending_archive', remark: '8D报告审核通过，提交归档' },
    { complaint_id: 7, operator: '王经理', operator_role: 'manager', action: '归档办结', old_status: 'pending_archive', new_status: 'completed', remark: '复发验证通过，同意办结' },
    { complaint_id: 4, operator: '张登记', operator_role: 'registrar', action: '创建客诉', old_status: null, new_status: 'pending_correction', remark: '客诉整改单创建' },
    { complaint_id: 4, operator: '张登记', operator_role: 'registrar', action: '提交审核', old_status: 'pending_correction', new_status: 'under_review', remark: '8D整改已完成，提交审核' },
    { complaint_id: 6, operator: '张登记', operator_role: 'registrar', action: '创建客诉', old_status: null, new_status: 'pending_correction', remark: '客诉整改单创建' },
    { complaint_id: 6, operator: '张登记', operator_role: 'registrar', action: '提交审核', old_status: 'pending_correction', new_status: 'under_review', remark: '提交审核' },
    { complaint_id: 6, operator: '李主管', operator_role: 'supervisor', action: '审核通过', old_status: 'under_review', new_status: 'pending_archive', remark: '审核通过' },
    { complaint_id: 5, operator: '张登记', operator_role: 'registrar', action: '创建客诉', old_status: null, new_status: 'pending_correction', remark: '客诉整改单创建' },
    { complaint_id: 5, operator: '张登记', operator_role: 'registrar', action: '提交审核', old_status: 'pending_correction', new_status: 'under_review', remark: '品质工程师补充证据后提交' },
    { complaint_id: 10, operator: '张登记', operator_role: 'registrar', action: '创建客诉', old_status: null, new_status: 'pending_correction', remark: '客诉整改单创建' },
    { complaint_id: 10, operator: '张登记', operator_role: 'registrar', action: '提交审核', old_status: 'pending_correction', new_status: 'under_review', remark: '提交审核' },
    { complaint_id: 2, operator: '张登记', operator_role: 'registrar', action: '创建客诉', old_status: null, new_status: 'pending_correction', remark: '客诉整改单创建，缺证据场景' },
    { complaint_id: 2, operator: '李主管', operator_role: 'supervisor', action: '退回补正', old_status: 'under_review', new_status: 'pending_correction', remark: 'D2-D6 内容不完整，请补充' },
    { complaint_id: 3, operator: '张登记', operator_role: 'registrar', action: '创建客诉', old_status: null, new_status: 'pending_correction', remark: '客诉整改单创建，逾期场景' },
    { complaint_id: 8, operator: '张登记', operator_role: 'registrar', action: '创建客诉', old_status: null, new_status: 'pending_correction', remark: '生产经理待处理' },
    { complaint_id: 9, operator: '张登记', operator_role: 'registrar', action: '创建客诉', old_status: null, new_status: 'pending_correction', remark: '内部自检发现' },
    { complaint_id: 1, operator: '张登记', operator_role: 'registrar', action: '批量导入创建', old_status: null, new_status: 'pending_correction', remark: '批量导入客诉KS-2026-001，来源客户投诉，差异：原文无产品批次，已补充B20260601' },
    { complaint_id: 2, operator: '张登记', operator_role: 'registrar', action: '批量导入创建', old_status: null, new_status: 'pending_correction', remark: '批量导入客诉KS-2026-002，来源客户投诉，差异：原文描述不一致，已按实际调整' },
    { complaint_id: null, operator: '张登记', operator_role: 'registrar', action: '批量导入', old_status: null, new_status: null, remark: '成功8条，失败1条，重复拦截2条' },
  ];

  const stmt = db.prepare('INSERT INTO audit_logs (complaint_id, operator, operator_role, action, old_status, new_status, remark) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const tx = db.transaction((logs) => {
    for (const log of logs) {
      stmt.run(log.complaint_id, log.operator, log.operator_role, log.action, log.old_status, log.new_status, log.remark);
    }
  });
  tx(logs);
  console.log('Audit logs seeded');
}

function seedLedger() {
  const ledger = [
    { batch_no: 'B20260601', source_type: '客户投诉', original_text: '华为反馈STM32F103芯片焊接不良', difference: '原文无产品批次，已补充B20260601', duplicate_blocked: 0, duplicate_reason: '', operator: '张登记', operator_role: 'registrar' },
    { batch_no: 'B20260602', source_type: '客户投诉', original_text: '小米反馈电阻阻值偏差', difference: '原文描述不一致，已按实际调整', duplicate_blocked: 0, duplicate_reason: '', operator: '张登记', operator_role: 'registrar' },
    { batch_no: 'B20260607', source_type: '客户投诉', original_text: '联想反馈74HC00功能失效', difference: '', duplicate_blocked: 0, duplicate_reason: '', operator: '张登记', operator_role: 'registrar' },
    { batch_no: 'B20260601', source_type: '重复导入', original_text: '华为反馈STM32F103芯片焊接不良', difference: '与B20260601客诉编号重复', duplicate_blocked: 1, duplicate_reason: '客诉编号KS-2026-001已存在，与历史记录重复', operator: '张登记', operator_role: 'registrar' },
    { batch_no: 'B20260608', source_type: '客户投诉', original_text: '戴尔反馈保险丝熔断电流不符', difference: '', duplicate_blocked: 0, duplicate_reason: '', operator: '张登记', operator_role: 'registrar' },
    { batch_no: 'B20260611', source_type: '客户投诉', original_text: '中兴反馈BGA封装虚焊', difference: '原文型号为BGA-780，已更正为BGA-780-0.5', duplicate_blocked: 0, duplicate_reason: '', operator: '赵物料', operator_role: 'material' },
    { batch_no: 'B20260612', source_type: '批量导入', original_text: '批量导入3条客诉数据', difference: '', duplicate_blocked: 0, duplicate_reason: '', operator: '张登记', operator_role: 'registrar' },
    { batch_no: 'B20260613', source_type: '内部自检', original_text: '品保部自检发现IC-LDO-3.3V输出偏移', difference: '自检结果与客户反馈口径不一致，已按自检记录补全', duplicate_blocked: 0, duplicate_reason: '', operator: '陈品质', operator_role: 'quality' },
    { batch_no: 'B20260614', source_type: '批量导入', original_text: '批量导入缺少必填字段', difference: '缺少productModel和complaintType', duplicate_blocked: 0, duplicate_reason: '产品型号和客诉类型不能为空', operator: '张登记', operator_role: 'registrar' },
    { batch_no: 'B20260615', source_type: '重复导入', original_text: '重复提交KS-2026-007客诉', difference: '客诉编号与已完成单据重复', duplicate_blocked: 1, duplicate_reason: '客诉编号KS-2026-007已存在，与历史记录重复', operator: '张登记', operator_role: 'registrar' },
    { batch_no: 'B20260616', source_type: '批量导入', original_text: '批量导入5条客诉数据', difference: '', duplicate_blocked: 0, duplicate_reason: '', operator: '张登记', operator_role: 'registrar' },
  ];

  const stmt = db.prepare('INSERT INTO ledger (batch_no, source_type, original_text, difference, duplicate_blocked, duplicate_reason, operator, operator_role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const tx = db.transaction((ledger) => {
    for (const l of ledger) {
      stmt.run(l.batch_no, l.source_type, l.original_text, l.difference, l.duplicate_blocked, l.duplicate_reason, l.operator, l.operator_role);
    }
  });
  tx(ledger);
  console.log('Ledger seeded');
}

module.exports = { db, initDatabase };
