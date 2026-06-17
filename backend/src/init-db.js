import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}
const dbPath = path.join(dbDir, 'inspection.db');

const SQL = await initSqlJs();
const db = fs.existsSync(dbPath)
  ? new SQL.Database(fs.readFileSync(dbPath))
  : new SQL.Database();

const save = () => {
  const data = db.export();
  fs.writeFileSync(dbPath, Buffer.from(data));
};

db.run(`PRAGMA foreign_keys = ON`);

db.run(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('customer_service', 'maintenance_supervisor', 'project_manager')),
    name TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS inspection_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    location TEXT,
    category TEXT DEFAULT '公共巡检',
    status TEXT NOT NULL DEFAULT '待签收' CHECK (status IN ('待签收', '异常回传', '签收完成')),
    current_handler TEXT,
    version INTEGER DEFAULT 1,
    created_by TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    evidence_summary TEXT,
    hidden_danger_summary TEXT,
    recheck_summary TEXT,
    audit_remark TEXT
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS batch_imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_no TEXT UNIQUE NOT NULL,
    imported_by TEXT NOT NULL,
    total_count INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'completed'
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS batch_import_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL REFERENCES batch_imports(id),
    row_index INTEGER NOT NULL,
    order_no TEXT,
    success INTEGER NOT NULL DEFAULT 0,
    fail_reason TEXT,
    fail_type TEXT,
    operator_role TEXT,
    order_id INTEGER REFERENCES inspection_orders(id),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS audit_trails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES inspection_orders(id),
    action TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT,
    operator TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    remark TEXT,
    old_version INTEGER,
    new_version INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS batch_audits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL REFERENCES batch_imports(id),
    action TEXT NOT NULL,
    operator TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    remark TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`);

db.run('CREATE INDEX IF NOT EXISTS idx_orders_status ON inspection_orders(status)');
db.run('CREATE INDEX IF NOT EXISTS idx_orders_handler ON inspection_orders(current_handler)');
db.run('CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_trails(order_id)');
db.run('CREATE INDEX IF NOT EXISTS idx_batch_items_batch ON batch_import_items(batch_id)');

function hasColumn(tableName, columnName) {
  const stmt = db.prepare(`PRAGMA table_info(${tableName})`);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows.some(r => r.name === columnName);
}

if (!hasColumn('batch_import_items', 'operator_role')) {
  db.run(`ALTER TABLE batch_import_items ADD COLUMN operator_role TEXT`);
  console.log('  🔧 兼容升级：batch_import_items.operator_role 字段已补齐');
}
if (!hasColumn('batch_import_items', 'fail_type')) {
  db.run(`ALTER TABLE batch_import_items ADD COLUMN fail_type TEXT`);
  console.log('  🔧 兼容升级：batch_import_items.fail_type 字段已补齐');
}
if (!hasColumn('audit_trails', 'operator_role')) {
  db.run(`ALTER TABLE audit_trails ADD COLUMN operator_role TEXT`);
  console.log('  🔧 兼容升级：audit_trails.operator_role 字段已补齐');
}
if (!hasColumn('batch_audits', 'operator_role')) {
  db.run(`ALTER TABLE batch_audits ADD COLUMN operator_role TEXT`);
  console.log('  🔧 兼容升级：batch_audits.operator_role 字段已补齐');
}
if (!hasColumn('inspection_orders', 'audit_remark')) {
  db.run(`ALTER TABLE inspection_orders ADD COLUMN audit_remark TEXT`);
  console.log('  🔧 兼容升级：inspection_orders.audit_remark 字段已补齐');
}

const insertUser = db.prepare(
  'INSERT OR IGNORE INTO users (username, password, role, name) VALUES (?, ?, ?, ?)'
);
const users = [
  ['kefu01', '123456', 'customer_service', '李管家'],
  ['weixiu01', '123456', 'maintenance_supervisor', '王主管'],
  ['xiangmu01', '123456', 'project_manager', '张经理']
];
users.forEach(u => insertUser.run(...u));

const needSeeds = (() => {
  const s = db.prepare('SELECT COUNT(*) as c FROM batch_imports');
  const r = s.get();
  s.free();
  return (r?.c || 0) === 0;
})();

if (needSeeds) {
  const now = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

  // 演示批次1：客服管家（customer_service）批次 —— 成功2条 + 失败3条（缺证据/旧版本/状态冲突 各 1）
  db.run(`INSERT INTO batch_imports (batch_no, imported_by, total_count, success_count, fail_count, created_at, status)
          VALUES (${q('BATCH-20260617-DEMO01')}, ${q('kefu01')}, 5, 2, 3, ${q(now())}, ${q('completed')})`);
  const b1 = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
  db.run(`INSERT INTO batch_audits (batch_id, action, operator, operator_role, remark, created_at)
          VALUES (${b1}, ${q('批量导入开始')}, ${q('李管家')}, ${q('customer_service')}, ${q('初始化演示批次【客服管家导入】')}, ${q(now())})`);

  // 成功订单1
  db.run(`INSERT INTO inspection_orders (order_no, title, description, location, category, status, current_handler, version, created_by, created_at, updated_at, evidence_summary, hidden_danger_summary, recheck_summary, audit_remark)
          VALUES (${q('XJZG202606170001')}, ${q('公共区域电梯异响')}, ${q('1号楼大堂电梯有异响需检修')}, ${q('1号楼大堂')}, ${q('公共巡检')}, ${q('待签收')}, ${q('kefu01')}, 1, ${q('kefu01')}, ${q(now())}, ${q(now())}, ${q('现场视频1段+照片3张')}, NULL, NULL, NULL)`);
  const o1 = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
  db.run(`INSERT INTO batch_import_items (batch_id, row_index, order_no, success, fail_reason, fail_type, operator_role, order_id, created_at)
          VALUES (${b1}, 0, ${q('XJZG202606170001')}, 1, NULL, NULL, ${q('customer_service')}, ${o1}, ${q(now())})`);

  // 成功订单2
  db.run(`INSERT INTO inspection_orders (order_no, title, description, location, category, status, current_handler, version, created_by, created_at, updated_at, evidence_summary, hidden_danger_summary, recheck_summary, audit_remark)
          VALUES (${q('XJZG202606170002')}, ${q('B1车库消防隐患整改')}, ${q('B1车库消防通道有杂物堆积')}, ${q('B1车库')}, ${q('隐患整改')}, ${q('待签收')}, ${q('kefu01')}, 1, ${q('kefu01')}, ${q(now())}, ${q(now())}, NULL, ${q('通道堆物约5米，含易燃纸箱')}, NULL, NULL)`);
  const o2 = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
  db.run(`INSERT INTO batch_import_items (batch_id, row_index, order_no, success, fail_reason, fail_type, operator_role, order_id, created_at)
          VALUES (${b1}, 1, ${q('XJZG202606170002')}, 1, NULL, NULL, ${q('customer_service')}, ${o2}, ${q(now())})`);

  // 失败3：缺证据
  db.run(`INSERT INTO batch_import_items (batch_id, row_index, order_no, success, fail_reason, fail_type, operator_role, order_id, created_at)
          VALUES (${b1}, 2, NULL, 0, ${q('第3行：缺证据 - 公共巡检必须填写 evidence_summary（证据摘要）')}, ${q('缺证据')}, ${q('customer_service')}, NULL, ${q(now())})`);
  // 失败4：旧版本
  db.run(`INSERT INTO batch_import_items (batch_id, row_index, order_no, success, fail_reason, fail_type, operator_role, order_id, created_at)
          VALUES (${b1}, 3, ${q('XJZG202606170001')}, 0, ${q('第4行：旧版本 - 单号 XJZG202606170001 已存在，属旧版本')}, ${q('旧版本')}, ${q('customer_service')}, NULL, ${q(now())})`);
  // 失败5：状态冲突
  db.run(`INSERT INTO batch_import_items (batch_id, row_index, order_no, success, fail_reason, fail_type, operator_role, order_id, created_at)
          VALUES (${b1}, 4, NULL, 0, ${q('第5行：非法状态 - status 只能是 [待签收/异常回传/签收完成]，实际 [已完成]')}, ${q('状态冲突')}, ${q('customer_service')}, NULL, ${q(now())})`);

  db.run(`INSERT INTO batch_audits (batch_id, action, operator, operator_role, remark, created_at)
          VALUES (${b1}, ${q('批量导入完成')}, ${q('李管家')}, ${q('customer_service')}, ${q('成功2条，失败3条（缺证据1/旧版本1/状态冲突1）')}, ${q(now())})`);

  // 演示批次2：项目经理（project_manager）越权导入 —— 全部失败，fail_type=越权
  db.run(`INSERT INTO batch_imports (batch_no, imported_by, total_count, success_count, fail_count, created_at, status)
          VALUES (${q('BATCH-20260617-DEMO02')}, ${q('xiangmu01')}, 2, 0, 2, ${q(now())}, ${q('completed')})`);
  const b2 = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
  db.run(`INSERT INTO batch_audits (batch_id, action, operator, operator_role, remark, created_at)
          VALUES (${b2}, ${q('批量导入开始')}, ${q('张经理')}, ${q('project_manager')}, ${q('初始化演示批次【项目经理越权导入】')}, ${q(now())})`);
  db.run(`INSERT INTO batch_import_items (batch_id, row_index, order_no, success, fail_reason, fail_type, operator_role, order_id, created_at)
          VALUES (${b2}, 0, NULL, 0, ${q('第1行：越权 - 项目经理无权批量导入巡检整改单，仅允许客服管家或维修主管')}, ${q('越权')}, ${q('project_manager')}, NULL, ${q(now())})`);
  db.run(`INSERT INTO batch_import_items (batch_id, row_index, order_no, success, fail_reason, fail_type, operator_role, order_id, created_at)
          VALUES (${b2}, 1, NULL, 0, ${q('第2行：越权 - 项目经理无权批量导入巡检整改单，仅允许客服管家或维修主管')}, ${q('越权')}, ${q('project_manager')}, NULL, ${q(now())})`);
  db.run(`INSERT INTO batch_audits (batch_id, action, operator, operator_role, remark, created_at)
          VALUES (${b2}, ${q('批量导入完成')}, ${q('张经理')}, ${q('project_manager')}, ${q('成功0条，失败2条（全部越权）')}, ${q(now())})`);

  // 演示订单：客服管家建单 → 维修主管推进 → 项目经理复核
  db.run(`INSERT INTO inspection_orders (order_no, title, description, location, category, status, current_handler, version, created_by, created_at, updated_at, evidence_summary, hidden_danger_summary, recheck_summary, audit_remark)
          VALUES (${q('XJZG202606170003')}, ${q('3号楼消防门复查关闭')}, ${q('复查3号楼消防门整改结果')}, ${q('3号楼1层')}, ${q('复查关闭')}, ${q('异常回传')}, ${q('xiangmu01')}, 3, ${q('kefu01')}, ${q(now())}, ${q(now())}, ${q('复查照片2张')}, NULL, ${q('复查通过 100%，消防门开关正常')}, ${q('项目经理复核：证据不够详细，需返工')})`);
  const demo3Id = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
  db.run(`INSERT INTO audit_trails (order_id, action, from_status, to_status, operator, operator_role, remark, old_version, new_version, created_at)
          VALUES (${demo3Id}, ${q('创建')}, NULL, ${q('待签收')}, ${q('李管家')}, ${q('customer_service')}, ${q('创建巡检整改单 [XJZG202606170003]')}, NULL, 1, ${q(now())})`);
  db.run(`INSERT INTO audit_trails (order_id, action, from_status, to_status, operator, operator_role, remark, old_version, new_version, created_at)
          VALUES (${demo3Id}, ${q('流转')}, ${q('待签收')}, ${q('签收完成')}, ${q('王主管')}, ${q('maintenance_supervisor')}, ${q('已完成整改')}, 1, 2, ${q(now())})`);
  db.run(`INSERT INTO audit_trails (order_id, action, from_status, to_status, operator, operator_role, remark, old_version, new_version, created_at)
          VALUES (${demo3Id}, ${q('流转')}, ${q('签收完成')}, ${q('异常回传')}, ${q('张经理')}, ${q('project_manager')}, ${q('项目经理复核：证据不够详细，需返工')}, 2, 3, ${q(now())})`);

  console.log('  🎯 已插入演示数据：2 个批次（客服管家批次 + 项目经理越权批次）+ 1 个流程串联订单');
}

save();

console.log('✅ 数据库初始化完成');
console.log('📁 数据库文件:', dbPath);
console.log('\n演示账号:');
console.log('  客服管家: kefu01 / 123456');
console.log('  维修主管: weixiu01 / 123456');
console.log('  项目经理: xiangmu01 / 123456');

db.close();
