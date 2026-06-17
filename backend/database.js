const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'app.db');

function initDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
  const tableNames = tables.map(t => t.name);

  if (tableNames.length === 0) {
    createTables(db);
    seedData(db);
  }

  return db;
}

function createTables(db) {
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      real_name TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE customs_declarations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      declaration_no TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      product_name TEXT NOT NULL,
      hs_code TEXT,
      amount REAL,
      port TEXT,
      destination_country TEXT,
      deadline_at TEXT,
      status TEXT NOT NULL DEFAULT '待审核',
      sub_status TEXT NOT NULL DEFAULT '正常',
      materials_json TEXT DEFAULT '{}',
      version INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_type TEXT NOT NULL,
      business_id INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      file_size INTEGER,
      file_type TEXT,
      uploaded_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE processing_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_type TEXT NOT NULL DEFAULT 'declaration',
      business_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      old_status TEXT,
      new_status TEXT,
      old_sub_status TEXT,
      new_sub_status TEXT,
      remark TEXT,
      operator_id INTEGER,
      operator_name TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE anomaly_causes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_type TEXT NOT NULL DEFAULT 'declaration',
      business_id INTEGER NOT NULL,
      cause_type TEXT NOT NULL,
      cause_detail TEXT,
      operator_id INTEGER,
      operator_name TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX idx_declarations_status ON customs_declarations(status);
    CREATE INDEX idx_declarations_sub_status ON customs_declarations(sub_status);
    CREATE INDEX idx_declarations_deadline ON customs_declarations(deadline_at);
    CREATE INDEX idx_attachments_business ON attachments(business_type, business_id);
    CREATE INDEX idx_logs_business ON processing_logs(business_type, business_id);
    CREATE INDEX idx_anomaly_business ON anomaly_causes(business_type, business_id);
  `);
}

function seedData(db) {
  const salt = bcrypt.genSaltSync(10);
  const password = bcrypt.hashSync('123456', salt);

  const insertUser = db.prepare(`
    INSERT INTO users (username, password, real_name, role)
    VALUES (?, ?, ?, ?)
  `);

  const salesmanId = insertUser.run('salesman', password, '李业务', '外贸业务员').lastInsertRowid;
  const supervisorId = insertUser.run('supervisor', password, '王单证', '单证主管').lastInsertRowid;
  const managerId = insertUser.run('manager', password, '张经理', '业务经理').lastInsertRowid;

  const now = new Date();
  const futureDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const approachingDate = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const overdueDate = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
  const pastDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const formatDate = (d) => d.toISOString().slice(0, 19).replace('T', ' ');

  const insertDecl = db.prepare(`
    INSERT INTO customs_declarations 
    (declaration_no, customer_name, product_name, hs_code, amount, port, destination_country, 
     deadline_at, status, sub_status, materials_json, version, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const materialsComplete = JSON.stringify({
    commercial_invoice: true,
    packing_list: true,
    certificate_of_origin: true,
    bill_of_lading: true
  });

  const materialsIncomplete = JSON.stringify({
    commercial_invoice: true,
    packing_list: false,
    certificate_of_origin: false,
    bill_of_lading: false
  });

  const materialsPartial = JSON.stringify({
    commercial_invoice: true,
    packing_list: true,
    certificate_of_origin: false,
    bill_of_lading: true
  });

  const id1 = insertDecl.run(
    'BG202606001', '美国ABC贸易公司', '电子元器件', '85423100',
    25000.00, '上海港', '美国',
    formatDate(futureDate), '待审核', '正常', materialsComplete, 1, salesmanId
  ).lastInsertRowid;

  const id2 = insertDecl.run(
    'BG202606002', '欧盟XYZ公司', '纺织面料', '52081100',
    18500.00, '宁波港', '德国',
    formatDate(approachingDate), '待审核', '缺材料', materialsIncomplete, 1, salesmanId
  ).lastInsertRowid;

  const id3 = insertDecl.run(
    'BG202606003', '日本SUN株式会社', '机械设备', '84713000',
    58000.00, '深圳港', '日本',
    formatDate(pastDate), '已同步', '正常', materialsComplete, 1, salesmanId
  ).lastInsertRowid;

  const id4 = insertDecl.run(
    'BG202606004', '东南亚TRADING公司', '家居用品', '94036000',
    12000.00, '广州港', '马来西亚',
    formatDate(futureDate), '待审核', '退回补正', materialsPartial, 1, salesmanId
  ).lastInsertRowid;

  const id5 = insertDecl.run(
    'BG202606005', '澳洲EXPORT公司', '汽车配件', '87082900',
    32000.00, '青岛港', '澳大利亚',
    formatDate(overdueDate), '待审核', '逾期', materialsComplete, 1, salesmanId
  ).lastInsertRowid;

  const id6 = insertDecl.run(
    'BG202606006', '中东OIL公司', '工业阀门', '84814000',
    45000.00, '天津港', '阿联酋',
    formatDate(futureDate), '待审核', '状态冲突', materialsComplete, 2, salesmanId
  ).lastInsertRowid;

  const id7 = insertDecl.run(
    'BG202606007', '韩国IMPORT公司', '化工原料', '38249999',
    28000.00, '大连港', '韩国',
    formatDate(pastDate), '已同步', '正常', materialsComplete, 1, salesmanId
  ).lastInsertRowid;

  const insertAttachment = db.prepare(`
    INSERT INTO attachments (business_type, business_id, file_name, file_size, file_type, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertAttachment.run('declaration', id1, '商业发票_BG202606001.pdf', 245000, 'application/pdf', salesmanId);
  insertAttachment.run('declaration', id1, '装箱单_BG202606001.pdf', 189000, 'application/pdf', salesmanId);
  insertAttachment.run('declaration', id3, '商业发票_BG202606003.pdf', 256000, 'application/pdf', salesmanId);
  insertAttachment.run('declaration', id3, '原产地证明_BG202606003.pdf', 312000, 'application/pdf', supervisorId);
  insertAttachment.run('declaration', id4, '商业发票_BG202606004.pdf', 198000, 'application/pdf', salesmanId);
  insertAttachment.run('declaration', id5, '商业发票_BG202606005.pdf', 234000, 'application/pdf', salesmanId);
  insertAttachment.run('declaration', id6, '商业发票_BG202606006.pdf', 278000, 'application/pdf', salesmanId);
  insertAttachment.run('declaration', id7, '商业发票_BG202606007.pdf', 223000, 'application/pdf', salesmanId);

  const insertLog = db.prepare(`
    INSERT INTO processing_logs 
    (business_type, business_id, action, old_status, new_status, old_sub_status, new_sub_status, remark, operator_id, operator_name)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertLog.run('declaration', id1, '创建单证', null, '待审核', null, '正常', '外贸业务员发起单证制作', salesmanId, '李业务');

  insertLog.run('declaration', id2, '创建单证', null, '待审核', null, '缺材料', '缺少装箱单和原产地证明', salesmanId, '李业务');

  insertLog.run('declaration', id3, '创建单证', null, '待审核', null, '正常', '单证制作完成', salesmanId, '李业务');
  insertLog.run('declaration', id3, '报关校验', '待审核', '审核通过', '正常', '正常', '材料齐全，校验通过', supervisorId, '王单证');
  insertLog.run('declaration', id3, '放行回写', '审核通过', '已同步', '正常', '正常', '业务经理确认放行', managerId, '张经理');

  insertLog.run('declaration', id4, '创建单证', null, '待审核', null, '正常', '单证制作完成', salesmanId, '李业务');
  insertLog.run('declaration', id4, '退回补正', '待审核', '待审核', '正常', '退回补正', '原产地证明格式不符，需重新上传', supervisorId, '王单证');

  insertLog.run('declaration', id5, '创建单证', null, '待审核', null, '正常', '单证制作完成', salesmanId, '李业务');

  insertLog.run('declaration', id6, '创建单证', null, '待审核', null, '正常', '单证制作完成', salesmanId, '李业务');
  insertLog.run('declaration', id6, '编辑材料', '待审核', '待审核', '正常', '正常', '材料更新（旧版本）', salesmanId, '李业务');

  insertLog.run('declaration', id7, '创建单证', null, '待审核', null, '正常', '单证制作完成', salesmanId, '李业务');
  insertLog.run('declaration', id7, '报关校验', '待审核', '审核通过', '正常', '正常', '校验通过', supervisorId, '王单证');
  insertLog.run('declaration', id7, '放行回写', '审核通过', '已同步', '正常', '正常', '放行回写完成', managerId, '张经理');

  const insertAnomaly = db.prepare(`
    INSERT INTO anomaly_causes (business_type, business_id, cause_type, cause_detail, operator_id, operator_name)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertAnomaly.run('declaration', id2, '缺材料', '缺少装箱单、原产地证明、提单', null, '系统');
  insertAnomaly.run('declaration', id4, '退回补正', '原产地证明格式不符，需提供官方格式文件', supervisorId, '王单证');
  insertAnomaly.run('declaration', id5, '逾期', '报关截止日期已过，月底批量处理将被拦截', null, '系统');
  insertAnomaly.run('declaration', id6, '状态冲突', '当前版本与服务器版本不一致（乐观锁），请刷新后重试', null, '系统');
}

module.exports = { initDatabase, DB_PATH };
