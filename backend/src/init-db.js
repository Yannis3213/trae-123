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

save();

console.log('✅ 数据库初始化完成');
console.log('📁 数据库文件:', dbPath);
console.log('\n演示账号:');
console.log('  客服管家: kefu01 / 123456');
console.log('  维修主管: weixiu01 / 123456');
console.log('  项目经理: xiangmu01 / 123456');

db.close();
