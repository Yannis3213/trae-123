const initSqlJs = require("sql.js");
const path = require("path");
const fs = require("fs");

const DATA_DIR = path.join(__dirname, "..", "..", "data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, "renewal.db");

async function initDatabase() {
  const SQL = await initSqlJs();

  let db;
  let existingData = null;
  if (fs.existsSync(DB_PATH)) {
    existingData = fs.readFileSync(DB_PATH);
  }

  db = existingData ? new SQL.Database(existingData) : new SQL.Database();

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('membership_consultant', 'pt_supervisor', 'store_manager')),
      name TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS renewal_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id TEXT,
      member_name TEXT NOT NULL,
      member_phone TEXT,
      member_id TEXT,
      membership_type TEXT,
      expiry_date TEXT,
      renewal_type TEXT NOT NULL DEFAULT '提醒' CHECK(renewal_type IN ('提醒', '优惠', '支付回写')),
      status TEXT NOT NULL DEFAULT '待派发' CHECK(status IN ('待派发', '处理中', '已关闭')),
      priority TEXT NOT NULL DEFAULT '中' CHECK(priority IN ('高', '中', '低')),
      responsible_person TEXT,
      current_handler TEXT,
      current_handler_id INTEGER,
      deadline TEXT,
      exception_tags TEXT DEFAULT '[]',
      attachments TEXT DEFAULT '[]',
      processing_result TEXT,
      return_reason TEXT,
      discount_approved INTEGER DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      payment_confirmed INTEGER DEFAULT 0,
      payment_amount REAL DEFAULT 0,
      source TEXT,
      version INTEGER DEFAULT 1,
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS batch_imports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id TEXT UNIQUE NOT NULL,
      file_name TEXT,
      total_count INTEGER DEFAULT 0,
      success_count INTEGER DEFAULT 0,
      fail_count INTEGER DEFAULT 0,
      duplicate_count INTEGER DEFAULT 0,
      status TEXT DEFAULT '处理中' CHECK(status IN ('处理中', '已完成', '部分失败')),
      source TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS audit_trail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      operator_id INTEGER,
      operator_name TEXT,
      operator_role TEXT,
      comment TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS offline_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id TEXT,
      original_text TEXT,
      parsed_data TEXT DEFAULT '{}',
      source TEXT,
      diff_description TEXT,
      is_duplicate INTEGER DEFAULT 0,
      duplicate_of INTEGER,
      is_intercepted INTEGER DEFAULT 0,
      interception_reason TEXT,
      task_id INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);

  const userCount = db.exec("SELECT COUNT(*) as count FROM users");
  const count = userCount.length > 0 && userCount[0].values.length > 0 ? userCount[0].values[0][0] : 0;

  if (count === 0) {
    db.run("INSERT INTO users (username, password, role, name) VALUES ('consultant1', '123456', 'membership_consultant', '张顾问')");
    db.run("INSERT INTO users (username, password, role, name) VALUES ('pt_supervisor1', '123456', 'pt_supervisor', '李主管')");
    db.run("INSERT INTO users (username, password, role, name) VALUES ('store_manager1', '123456', 'store_manager', '王经理')");

    const now = new Date();
    const fmt = (d) => d.toISOString().slice(0, 10);

    db.run(`INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, current_handler, current_handler_id, deadline, exception_tags, source, created_by) VALUES ('赵强', '13800001001', 'M001', '年卡', '${fmt(new Date(now.getTime() + 7 * 86400000))}', '提醒', '待派发', '高', '张顾问', NULL, NULL, '${fmt(new Date(now.getTime() + 3 * 86400000))}', '["即将过期"]', '线下台账', 1)`);
    db.run(`INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, current_handler, current_handler_id, deadline, exception_tags, source, created_by) VALUES ('钱芳', '13800001002', 'M002', '季卡', '${fmt(new Date(now.getTime() + 3 * 86400000))}', '优惠', '待派发', '高', '张顾问', '李主管', 2, '${fmt(new Date(now.getTime() + 2 * 86400000))}', '["即将过期","优惠待批"]', '批量导入', 1)`);
    db.run(`INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, current_handler, current_handler_id, deadline, exception_tags, source, created_by) VALUES ('孙伟', '13800001003', 'M003', '月卡', '${fmt(new Date(now.getTime() - 1 * 86400000))}', '支付回写', '处理中', '中', '张顾问', '李主管', 2, '${fmt(new Date(now.getTime() + 1 * 86400000))}', '["已过期"]', '批量导入', 1)`);
    db.run(`INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, current_handler, current_handler_id, deadline, exception_tags, source, created_by) VALUES ('李娜', '13800001004', 'M004', '年卡', '${fmt(new Date(now.getTime() + 15 * 86400000))}', '提醒', '已关闭', '低', '张顾问', '王经理', 3, '${fmt(new Date(now.getTime() + 10 * 86400000))}', '[]', '线下台账', 1)`);
    db.run(`INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, current_handler, current_handler_id, deadline, exception_tags, source, created_by) VALUES ('周杰', '13800001005', 'M005', '季卡', '${fmt(new Date(now.getTime() + 5 * 86400000))}', '优惠', '待派发', '中', '张顾问', NULL, NULL, '${fmt(new Date(now.getTime() + 4 * 86400000))}', '["优惠待批"]', '批量导入', 1)`);

    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (1, '创建续费任务', NULL, '待派发', 1, '张顾问', 'membership_consultant', '会员即将到期，创建续费提醒')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (2, '创建续费任务', NULL, '待派发', 1, '张顾问', 'membership_consultant', '批量导入创建')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (2, '派发任务', '待派发', '处理中', 2, '李主管', 'pt_supervisor', '开始处理优惠审批')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (3, '创建续费任务', NULL, '待派发', 1, '张顾问', 'membership_consultant', '批量导入创建')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (3, '派发任务', '待派发', '处理中', 2, '李主管', 'pt_supervisor', '处理支付回写')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (4, '创建续费任务', NULL, '待派发', 1, '张顾问', 'membership_consultant', '线下台账录入')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (4, '派发任务', '待派发', '处理中', 2, '李主管', 'pt_supervisor', '处理续费')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (4, '复核通过', '处理中', '已关闭', 3, '王经理', 'store_manager', '会员已续费，任务关闭')");

    db.run("INSERT INTO batch_imports (batch_id, file_name, total_count, success_count, fail_count, duplicate_count, status, source) VALUES ('BATCH-20260620-001', 'renewal_june.csv', 5, 3, 0, 2, '已完成', '批量导入')");

    db.run("INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, is_intercepted, interception_reason) VALUES ('BATCH-20260620-001', '赵强,13800001001,M001,年卡,2026-06-27', '{\"member_name\":\"赵强\",\"member_phone\":\"13800001001\",\"member_id\":\"M001\",\"membership_type\":\"年卡\",\"expiry_date\":\"2026-06-27\"}', '线下台账', '无差异', 0, 0, NULL)");
    db.run("INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, is_intercepted, interception_reason) VALUES ('BATCH-20260620-001', '钱芳,13800001002,M002,季卡,2026-06-23', '{\"member_name\":\"钱芳\",\"member_phone\":\"13800001002\",\"member_id\":\"M002\",\"membership_type\":\"季卡\",\"expiry_date\":\"2026-06-23\"}', '线下台账', '手机号与系统不一致', 0, 0, NULL)");
    db.run("INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, is_intercepted, interception_reason) VALUES ('BATCH-20260620-001', '李娜,13800001004,M004,年卡,2026-07-05', '{\"member_name\":\"李娜\",\"member_phone\":\"13800001004\",\"member_id\":\"M004\",\"membership_type\":\"年卡\",\"expiry_date\":\"2026-07-05\"}', '线下台账', '重复记录', 1, 1, '与已有续费任务重复，已拦截')");
  }

  saveDb(db);
  db.close();
  console.log("SQLite database initialized at:", DB_PATH);
}

function saveDb(db) {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

initDatabase().catch(console.error);
