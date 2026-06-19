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
    CREATE TABLE IF NOT EXISTS member_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id TEXT UNIQUE NOT NULL,
      member_name TEXT NOT NULL,
      member_phone TEXT,
      membership_type TEXT,
      expiry_date TEXT,
      join_date TEXT,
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

    db.run("INSERT INTO member_profiles (member_id, member_name, member_phone, membership_type, expiry_date, join_date) VALUES ('M001', '赵强', '13800001001', '年卡', '2026-06-27', '2025-06-27')");
    db.run("INSERT INTO member_profiles (member_id, member_name, member_phone, membership_type, expiry_date, join_date) VALUES ('M002', '钱芳', '13800001002', '季卡', '2026-06-23', '2026-03-23')");
    db.run("INSERT INTO member_profiles (member_id, member_name, member_phone, membership_type, expiry_date, join_date) VALUES ('M003', '孙伟', '13800001003', '月卡', '2026-06-19', '2026-05-19')");
    db.run("INSERT INTO member_profiles (member_id, member_name, member_phone, membership_type, expiry_date, join_date) VALUES ('M004', '李娜', '13800001004', '年卡', '2026-07-05', '2025-07-05')");
    db.run("INSERT INTO member_profiles (member_id, member_name, member_phone, membership_type, expiry_date, join_date) VALUES ('M005', '周杰', '13800001005', '季卡', '2026-06-25', '2026-03-25')");
    db.run("INSERT INTO member_profiles (member_id, member_name, member_phone, membership_type, expiry_date, join_date) VALUES ('M006', '王磊', '13900001006', '年卡', '2026-07-15', '2025-07-15')");
    db.run("INSERT INTO member_profiles (member_id, member_name, member_phone, membership_type, expiry_date, join_date) VALUES ('M007', '李梅', '13900001007', '季卡', '2026-06-25', '2026-03-25')");
    db.run("INSERT INTO member_profiles (member_id, member_name, member_phone, membership_type, expiry_date, join_date) VALUES ('M008', '赵刚', '13900001008', '月卡', '2026-06-28', '2026-05-28')");
    db.run("INSERT INTO member_profiles (member_id, member_name, member_phone, membership_type, expiry_date, join_date) VALUES ('M009', '陈晨', '13900001009', '年卡', '2026-08-01', '2025-08-01')");
    db.run("INSERT INTO member_profiles (member_id, member_name, member_phone, membership_type, expiry_date, join_date) VALUES ('M010', '刘洋', '13900001010', '季卡', '2026-07-10', '2026-04-10')");

    const now = new Date();
    const fmt = (d) => d.toISOString().slice(0, 10);

    db.run(`INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, current_handler, current_handler_id, deadline, exception_tags, source, created_by) VALUES ('赵强', '13800001001', 'M001', '年卡', '${fmt(new Date(now.getTime() + 7 * 86400000))}', '提醒', '待派发', '高', '张顾问', NULL, NULL, '${fmt(new Date(now.getTime() + 3 * 86400000))}', '["即将过期"]', '线下台账', 1)`);
    db.run(`INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, current_handler, current_handler_id, deadline, exception_tags, source, batch_id, created_by) VALUES ('钱芳', '13800001002', 'M002', '季卡', '${fmt(new Date(now.getTime() + 3 * 86400000))}', '优惠', '处理中', '高', '张顾问', '李主管', 2, '${fmt(new Date(now.getTime() + 2 * 86400000))}', '["即将过期","优惠待批"]', '批量导入', 'BATCH-DEMO-SUCCESS-01', 1)`);
    db.run(`INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, current_handler, current_handler_id, deadline, exception_tags, source, batch_id, created_by) VALUES ('孙伟', '13800001003', 'M003', '月卡', '${fmt(new Date(now.getTime() - 1 * 86400000))}', '支付回写', '处理中', '中', '张顾问', '李主管', 2, '${fmt(new Date(now.getTime() + 1 * 86400000))}', '["已过期"]', '批量导入', 'BATCH-DEMO-DIFF-02', 1)`);
    db.run(`INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, current_handler, current_handler_id, deadline, exception_tags, source, batch_id, created_by, version) VALUES ('李娜', '13800001004', 'M004', '年卡', '${fmt(new Date(now.getTime() + 15 * 86400000))}', '提醒', '已关闭', '低', '张顾问', '王经理', 3, '${fmt(new Date(now.getTime() + 10 * 86400000))}', '[]', '线下台账', NULL, 1, 3)`);
    db.run(`INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, current_handler, current_handler_id, deadline, exception_tags, source, batch_id, created_by) VALUES ('周杰', '13800001005', 'M005', '季卡', '${fmt(new Date(now.getTime() + 5 * 86400000))}', '优惠', '待派发', '中', '张顾问', NULL, NULL, '${fmt(new Date(now.getTime() + 4 * 86400000))}', '["优惠待批","字段差异"]', '批量导入', 'BATCH-DEMO-DIFF-02', 1)`);
    db.run(`INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, current_handler, current_handler_id, deadline, exception_tags, source, batch_id, created_by) VALUES ('王磊', '13900001006', 'M006', '年卡', '${fmt(new Date(now.getTime() + 25 * 86400000))}', '提醒', '待派发', '中', '张顾问', NULL, NULL, '${fmt(new Date(now.getTime() + 20 * 86400000))}', '[]', '批量导入', 'BATCH-DEMO-SUCCESS-01', 1)`);

    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (1, '创建续费任务', NULL, '待派发', 1, '张顾问', 'membership_consultant', '会员即将到期，创建续费提醒；差异校验：无差异')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (2, '创建续费任务', NULL, '待派发', 1, '张顾问', 'membership_consultant', '批量导入创建（BATCH-DEMO-SUCCESS-01）；差异校验：无差异')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (2, '派发任务', '待派发', '处理中', 2, '李主管', 'pt_supervisor', '开始处理优惠审批')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (3, '创建续费任务', NULL, '待派发', 1, '张顾问', 'membership_consultant', '批量导入创建（BATCH-DEMO-DIFF-02）；差异校验：手机号不一致：导入「13811112222」 vs 系统「13800001003」')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (3, '派发任务', '待派发', '处理中', 2, '李主管', 'pt_supervisor', '处理支付回写')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (4, '创建续费任务', NULL, '待派发', 1, '张顾问', 'membership_consultant', '线下台账录入；差异校验：无差异')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (4, '派发任务', '待派发', '处理中', 2, '李主管', 'pt_supervisor', '处理续费')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (4, '复核通过', '处理中', '已关闭', 3, '王经理', 'store_manager', '会员已续费，任务关闭')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (5, '创建续费任务', NULL, '待派发', 1, '张顾问', 'membership_consultant', '批量导入创建（BATCH-DEMO-DIFF-02）；差异校验：到期日不一致：导入「2026-07-01」 vs 系统「2026-06-25」；会籍类型不一致：导入「年卡」 vs 系统「季卡」')");
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (6, '创建续费任务', NULL, '待派发', 1, '张顾问', 'membership_consultant', '批量导入创建（BATCH-DEMO-SUCCESS-01）；差异校验：无差异')");

    db.run("INSERT INTO batch_imports (batch_id, file_name, total_count, success_count, fail_count, duplicate_count, status, source, created_at) VALUES ('BATCH-DEMO-SUCCESS-01', 'demo_success.csv', 2, 2, 0, 0, '已完成', '批量导入', datetime('now','localtime'))");
    db.run("INSERT INTO batch_imports (batch_id, file_name, total_count, success_count, fail_count, duplicate_count, status, source, created_at) VALUES ('BATCH-DEMO-DIFF-02', 'demo_diff.csv', 3, 2, 1, 0, '部分失败', '批量导入', datetime('now','localtime'))");
    db.run("INSERT INTO batch_imports (batch_id, file_name, total_count, success_count, fail_count, duplicate_count, status, source, created_at) VALUES ('BATCH-DEMO-DUP-03', 'demo_duplicate.csv', 3, 1, 0, 2, '部分失败', '线下台账', datetime('now','localtime'))");

    db.run("INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, duplicate_of, is_intercepted, interception_reason, task_id, created_at) VALUES ('BATCH-DEMO-SUCCESS-01', '钱芳,13800001002,M002,季卡,2026-06-23', '{\"member_name\":\"钱芳\",\"member_phone\":\"13800001002\",\"member_id\":\"M002\",\"membership_type\":\"季卡\",\"expiry_date\":\"2026-06-23\",\"diff_details\":[]}', '批量导入', '无差异', 0, NULL, 0, NULL, 2, datetime('now','localtime'))");
    db.run("INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, duplicate_of, is_intercepted, interception_reason, task_id, created_at) VALUES ('BATCH-DEMO-SUCCESS-01', '王磊,13900001006,M006,年卡,2026-07-15', '{\"member_name\":\"王磊\",\"member_phone\":\"13900001006\",\"member_id\":\"M006\",\"membership_type\":\"年卡\",\"expiry_date\":\"2026-07-15\",\"diff_details\":[]}', '批量导入', '无差异', 0, NULL, 0, NULL, 6, datetime('now','localtime'))");

    const diffM003 = JSON.stringify({
      member_name: "孙伟", member_phone: "13811112222", member_id: "M003",
      membership_type: "月卡", expiry_date: "2026-06-19",
      diff_details: [
        { field: "member_phone", label: "手机号", standard: "13800001003", imported: "13811112222", type: "不一致" }
      ]
    });
    const diffM005 = JSON.stringify({
      member_name: "周杰", member_phone: "13800001005", member_id: "M005",
      membership_type: "年卡", expiry_date: "2026-07-01",
      diff_details: [
        { field: "membership_type", label: "会籍类型", standard: "季卡", imported: "年卡", type: "不一致" },
        { field: "expiry_date", label: "到期日", standard: "2026-06-25", imported: "2026-07-01", type: "不一致" }
      ]
    });
    const failM00X = JSON.stringify({
      member_name: "", member_id: "",
      diff_details: [{ field: "required", label: "必填字段", type: "缺失" }]
    });
    db.run("INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, duplicate_of, is_intercepted, interception_reason, task_id, created_at) VALUES ('BATCH-DEMO-DIFF-02', '孙伟,13811112222,M003,月卡,2026-06-19', ?, '批量导入', '手机号不一致：导入「13811112222」 vs 系统「13800001003」', 0, NULL, 0, NULL, 3, datetime('now','localtime'))", [diffM003]);
    db.run("INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, duplicate_of, is_intercepted, interception_reason, task_id, created_at) VALUES ('BATCH-DEMO-DIFF-02', '周杰,13800001005,M005,年卡,2026-07-01', ?, '批量导入', '会籍类型不一致：导入「年卡」 vs 系统「季卡」；到期日不一致：导入「2026-07-01」 vs 系统「2026-06-25」', 0, NULL, 0, NULL, 5, datetime('now','localtime'))", [diffM005]);
    db.run("INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, duplicate_of, is_intercepted, interception_reason, task_id, created_at) VALUES ('BATCH-DEMO-DIFF-02', ', , , , ', ?, '批量导入', '缺少必填字段', 0, NULL, 1, '缺少必填字段（会员姓名或会员编号）', NULL, datetime('now','localtime'))", [failM00X]);

    const dupM001 = JSON.stringify({
      member_name: "赵强", member_phone: "13800001001", member_id: "M001",
      membership_type: "年卡", expiry_date: "2026-06-27",
      diff_details: []
    });
    const dupM004 = JSON.stringify({
      member_name: "李娜", member_phone: "13800001004", member_id: "M004",
      membership_type: "年卡", expiry_date: "2026-07-05",
      diff_details: []
    });
    const newM009 = JSON.stringify({
      member_name: "陈晨", member_phone: "13900001009", member_id: "M009",
      membership_type: "年卡", expiry_date: "2026-08-01",
      diff_details: []
    });
    const task7Id = db.exec("SELECT COALESCE(MAX(id),0) as mx FROM renewal_tasks")[0].values[0][0] + 1;
    db.run(`INSERT INTO renewal_tasks (id, member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, deadline, exception_tags, source, batch_id, created_by) VALUES (?, '陈晨', '13900001009', 'M009', '年卡', '2026-08-01', '提醒', '待派发', '低', '张顾问', '2026-07-25', '[]', '线下台账', 'BATCH-DEMO-DUP-03', 1)`, [task7Id]);
    db.run("INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment) VALUES (?, '创建续费任务', NULL, '待派发', 1, '张顾问', 'membership_consultant', '批量导入创建（BATCH-DEMO-DUP-03）；差异校验：无差异')", [task7Id]);

    db.run("INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, duplicate_of, is_intercepted, interception_reason, task_id, created_at) VALUES ('BATCH-DEMO-DUP-03', '赵强,13800001001,M001,年卡,2026-06-27', ?, '线下台账', '无差异', 1, 1, 1, '重复回填拦截：会员M001已有续费任务 #1（状态：待派发）', 1, datetime('now','localtime'))", [dupM001]);
    db.run("INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, duplicate_of, is_intercepted, interception_reason, task_id, created_at) VALUES ('BATCH-DEMO-DUP-03', '李娜,13800001004,M004,年卡,2026-07-05', ?, '线下台账', '无差异', 1, 4, 1, '重复回填拦截：会员M004已有续费任务 #4（状态：已关闭）', 4, datetime('now','localtime'))", [dupM004]);
    db.run("INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, duplicate_of, is_intercepted, interception_reason, task_id, created_at) VALUES ('BATCH-DEMO-DUP-03', '陈晨,13900001009,M009,年卡,2026-08-01', ?, '线下台账', '无差异', 0, NULL, 0, NULL, ?, datetime('now','localtime'))", [newM009, task7Id]);
  }

  const saveData = db.export();
  const buffer = Buffer.from(saveData);
  fs.writeFileSync(DB_PATH, buffer);
  db.close();
  console.log("SQLite database initialized at:", DB_PATH);
  console.log("Demo batches created: BATCH-DEMO-SUCCESS-01, BATCH-DEMO-DIFF-02, BATCH-DEMO-DUP-03");
}

initDatabase().catch(console.error);
