import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_PATH = path.resolve(DATA_DIR, 'calibration.db');

function createTables(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('collector', 'engineer', 'director'))
    );

    CREATE TABLE IF NOT EXISTS calibration_forms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formNo TEXT NOT NULL UNIQUE,
      equipmentName TEXT NOT NULL,
      equipmentModel TEXT NOT NULL,
      calibrationDate TEXT NOT NULL,
      calibrationResult TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('待确认', '异常', '已复查')) DEFAULT '待确认',
      alertLevel TEXT NOT NULL CHECK(alertLevel IN ('正常', '缺材料', '逾期', '退回补正', '状态冲突')) DEFAULT '正常',
      responsiblePersonId INTEGER NOT NULL,
      responsiblePersonName TEXT NOT NULL,
      deadline TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      updatedAt TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (responsiblePersonId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formId INTEGER NOT NULL,
      filename TEXT NOT NULL,
      fileType TEXT NOT NULL,
      filePath TEXT NOT NULL,
      uploadedBy TEXT NOT NULL,
      uploadedAt TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (formId) REFERENCES calibration_forms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS usage_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formId INTEGER NOT NULL,
      usageDate TEXT NOT NULL,
      usagePerson TEXT NOT NULL,
      usageDescription TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (formId) REFERENCES calibration_forms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS process_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formId INTEGER NOT NULL,
      action TEXT NOT NULL,
      content TEXT NOT NULL,
      operatorId INTEGER NOT NULL,
      operatorName TEXT NOT NULL,
      operatorRole TEXT NOT NULL CHECK(operatorRole IN ('collector', 'engineer', 'director')),
      status TEXT NOT NULL CHECK(status IN ('待确认', '异常', '已复查')),
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (formId) REFERENCES calibration_forms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formId INTEGER NOT NULL,
      note TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('待确认', '异常', '已复查')),
      createdBy TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (formId) REFERENCES calibration_forms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exception_reasons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formId INTEGER NOT NULL,
      reason TEXT NOT NULL,
      category TEXT NOT NULL,
      createdBy TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (formId) REFERENCES calibration_forms(id) ON DELETE CASCADE
    );
  `);
}

function insertDemoData(db: Database.Database) {
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (userCount.count > 0) return;

  const insertUser = db.prepare(
    'INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)'
  );

  insertUser.run('collector1', '123456', '张收样', 'collector');
  insertUser.run('engineer1', '123456', '李工程师', 'engineer');
  insertUser.run('director1', '123456', '王主任', 'director');

  const insertForm = db.prepare(`
    INSERT INTO calibration_forms (formNo, equipmentName, equipmentModel, calibrationDate, calibrationResult, status, alertLevel, responsiblePersonId, responsiblePersonName, deadline, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const now = new Date().toISOString();
  const forms = [
    { formNo: 'EQ-2026-001', equipmentName: '高效液相色谱仪', equipmentModel: 'Agilent 1260', calibrationDate: '2026-05-15', calibrationResult: '合格', status: '待确认', alertLevel: '正常', responsiblePersonId: 2, responsiblePersonName: '李工程师', deadline: '2026-06-30' },
    { formNo: 'EQ-2026-002', equipmentName: '气相色谱仪', equipmentModel: 'Shimadzu GC-2010', calibrationDate: '2026-05-20', calibrationResult: '合格', status: '异常', alertLevel: '缺材料', responsiblePersonId: 2, responsiblePersonName: '李工程师', deadline: '2026-06-25' },
    { formNo: 'EQ-2026-003', equipmentName: '原子吸收光谱仪', equipmentModel: 'PerkinElmer AAnalyst 800', calibrationDate: '2026-05-10', calibrationResult: '不合格', status: '待确认', alertLevel: '逾期', responsiblePersonId: 1, responsiblePersonName: '张收样', deadline: '2026-06-10' },
    { formNo: 'EQ-2026-004', equipmentName: '紫外可见分光光度计', equipmentModel: 'UV-2600', calibrationDate: '2026-06-01', calibrationResult: '合格', status: '已复查', alertLevel: '正常', responsiblePersonId: 2, responsiblePersonName: '李工程师', deadline: '2026-07-01' },
    { formNo: 'EQ-2026-005', equipmentName: '电子天平', equipmentModel: 'Mettler ME204', calibrationDate: '2026-05-25', calibrationResult: '合格', status: '异常', alertLevel: '退回补正', responsiblePersonId: 1, responsiblePersonName: '张收样', deadline: '2026-06-20' },
    { formNo: 'EQ-2026-006', equipmentName: 'pH计', equipmentModel: 'Mettler FE28', calibrationDate: '2026-06-05', calibrationResult: '待校准', status: '待确认', alertLevel: '状态冲突', responsiblePersonId: 2, responsiblePersonName: '李工程师', deadline: '2026-06-28' },
  ];

  for (const f of forms) {
    insertForm.run(f.formNo, f.equipmentName, f.equipmentModel, f.calibrationDate, f.calibrationResult, f.status, f.alertLevel, f.responsiblePersonId, f.responsiblePersonName, f.deadline, now, now);
  }

  const insertProcessRecord = db.prepare(
    'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );

  insertProcessRecord.run(1, '提交校准单', '收样员提交设备校准单至工程师队列', 1, '张收样', 'collector', '待确认', now);
  insertProcessRecord.run(1, '开始办理', '检测工程师开始办理校准单', 2, '李工程师', 'engineer', '待确认', now);
  insertProcessRecord.run(2, '标记异常', '设备校准结果异常，需补充材料', 2, '李工程师', 'engineer', '异常', now);
  insertProcessRecord.run(2, '退回补正', '退回收样员补充校准证书', 3, '王主任', 'director', '异常', now);
  insertProcessRecord.run(3, '提交校准单', '收样员提交逾期设备校准单', 1, '张收样', 'collector', '待确认', now);
  insertProcessRecord.run(4, '提交校准单', '收样员提交设备校准单', 1, '张收样', 'collector', '已复查', now);
  insertProcessRecord.run(4, '办理完成', '检测工程师办理完成并提交复核', 2, '李工程师', 'engineer', '已复查', now);
  insertProcessRecord.run(4, '确认归档', '实验室主任确认归档', 3, '王主任', 'director', '已复查', now);
  insertProcessRecord.run(5, '标记异常', '天平校准结果偏差超标', 2, '李工程师', 'engineer', '异常', now);
  insertProcessRecord.run(5, '退回补正', '退回收样员重新校准', 3, '王主任', 'director', '异常', now);
  insertProcessRecord.run(6, '提交校准单', '收样员提交pH计校准单，状态存疑', 1, '张收样', 'collector', '待确认', now);

  const insertAuditNote = db.prepare(
    'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
  );

  insertAuditNote.run(1, '校准单已提交，等待工程师确认', '待确认', '张收样', now);
  insertAuditNote.run(2, '校准证书材料缺失，需补充', '异常', '李工程师', now);
  insertAuditNote.run(2, '已退回收样员补充材料', '异常', '王主任', now);
  insertAuditNote.run(3, '设备已超过校准截止日期', '待确认', '张收样', now);
  insertAuditNote.run(4, '校准结果合格，已完成复核', '已复查', '王主任', now);
  insertAuditNote.run(5, '天平偏差超标，需重新校准', '异常', '李工程师', now);
  insertAuditNote.run(6, '校准状态与系统记录不一致', '待确认', '李工程师', now);

  const insertExceptionReason = db.prepare(
    'INSERT INTO exception_reasons (formId, reason, category, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
  );

  insertExceptionReason.run(2, '校准证书未上传', '材料缺失', '李工程师', now);
  insertExceptionReason.run(5, '天平校准偏差超过允许范围', '设备异常', '李工程师', now);
  insertExceptionReason.run(6, '系统记录与实际校准状态不符', '数据异常', '李工程师', now);

  const insertUsageRecord = db.prepare(
    'INSERT INTO usage_records (formId, usageDate, usagePerson, usageDescription, createdAt) VALUES (?, ?, ?, ?, ?)'
  );

  insertUsageRecord.run(1, '2026-06-01', '李工程师', '使用高效液相色谱仪进行食品添加剂检测', now);
  insertUsageRecord.run(1, '2026-06-05', '李工程师', '使用高效液相色谱仪进行农药残留检测', now);
  insertUsageRecord.run(2, '2026-06-02', '李工程师', '使用气相色谱仪进行溶剂残留检测', now);
  insertUsageRecord.run(4, '2026-06-03', '李工程师', '使用紫外分光光度计进行甲醛检测', now);
  insertUsageRecord.run(4, '2026-06-06', '李工程师', '使用紫外分光光度计进行亚硝酸盐检测', now);
  insertUsageRecord.run(5, '2026-06-04', '张收样', '使用电子天平进行样品称量', now);
}

function main() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  createTables(db);
  insertDemoData(db);

  db.close();
  console.log('数据库初始化完成！');
  console.log(`数据库路径: ${DB_PATH}`);
}

main();
