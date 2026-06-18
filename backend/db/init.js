const Database = require('better-sqlite3');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

function initDB() {
  const dataDir = path.join(__dirname, '..', 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, 'app.db');
  const db = new Database(dbPath);

  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('站点巡检员', '运维工程师', '区域负责人')),
      name TEXT NOT NULL,
      region TEXT
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      site_name TEXT NOT NULL,
      inspector_id TEXT NOT NULL,
      engineer_id TEXT,
      manager_id TEXT,
      status TEXT NOT NULL DEFAULT '草稿' CHECK(status IN ('草稿', '待复核', '已归档')),
      current_handler_role TEXT NOT NULL DEFAULT '站点巡检员',
      current_handler_id TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      is_overdue INTEGER NOT NULL DEFAULT 0,
      is_evidence_missing INTEGER NOT NULL DEFAULT 0,
      return_reason TEXT,
      deadline TEXT,
      exception_type TEXT,
      exception_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (inspector_id) REFERENCES users(id),
      FOREIGN KEY (engineer_id) REFERENCES users(id),
      FOREIGN KEY (manager_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS order_audits (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      handler_id TEXT NOT NULL,
      handler_role TEXT NOT NULL,
      remark TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );

    CREATE TABLE IF NOT EXISTS order_evidence (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      type TEXT NOT NULL,
      description TEXT,
      file_name TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );

    CREATE TABLE IF NOT EXISTS material_requisitions (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      material_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit TEXT DEFAULT '个',
      status TEXT NOT NULL DEFAULT '待领用',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );

    CREATE TABLE IF NOT EXISTS inventory_writes (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      material_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      written_back INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );
  `);

  seedData(db);

  return db;
}

function seedData(db) {
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount > 0) return;

  const insertUser = db.prepare(
    `INSERT INTO users (id, username, password, role, name, region) VALUES (?, ?, ?, ?, ?, ?)`
  );

  const inspectorId = uuidv4();
  const engineerId = uuidv4();
  const managerId = uuidv4();

  insertUser.run(inspectorId, 'inspector01', '123456', '站点巡检员', '张巡检', '华东区');
  insertUser.run(engineerId, 'engineer01', '123456', '运维工程师', '李工程师', '华东区');
  insertUser.run(managerId, 'manager01', '123456', '区域负责人', '王经理', '华东区');

  const now = new Date();
  const deadline3Days = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000)
    .toISOString().slice(0, 19).replace('T', ' ');
  const deadline1Day = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000)
    .toISOString().slice(0, 19).replace('T', ' ');
  const deadlinePast = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000)
    .toISOString().slice(0, 19).replace('T', ' ');

  const insertOrder = db.prepare(
    `INSERT INTO orders (id, title, site_name, inspector_id, engineer_id, manager_id, status, current_handler_role, current_handler_id, version, is_overdue, is_evidence_missing, return_reason, deadline, exception_type, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const orderId1 = uuidv4();
  const orderId2 = uuidv4();
  const orderId3 = uuidv4();
  const orderId4 = uuidv4();
  const orderId5 = uuidv4();

  insertOrder.run(orderId1, '1号站逆变器备件更换', '华东1号光伏站', inspectorId, null, null, '草稿', '站点巡检员', inspectorId, 1, 0, 0, null, deadline3Days, null, null);
  insertOrder.run(orderId2, '3号站汇流箱熔丝更换', '华东3号光伏站', inspectorId, engineerId, null, '待复核', '运维工程师', engineerId, 1, 0, 0, null, deadline1Day, null, null);
  insertOrder.run(orderId3, '5号站组件接线盒更换', '华东5号光伏站', inspectorId, engineerId, managerId, '已归档', '区域负责人', managerId, 2, 1, 0, null, deadlinePast, null, null);
  insertOrder.run(orderId4, '7号站支架螺栓更换', '华东7号光伏站', inspectorId, engineerId, null, '待复核', '运维工程师', engineerId, 1, 0, 1, null, deadline1Day, 'MISSING_EVIDENCE', '缺少证据材料');
  insertOrder.run(orderId5, '9号站配电柜开关更换', '华东9号光伏站', inspectorId, null, null, '草稿', '站点巡检员', inspectorId, 2, 0, 0, '缺少现场照片', deadline3Days, null, null);

  const insertAudit = db.prepare(
    `INSERT INTO order_audits (id, order_id, action, from_status, to_status, handler_id, handler_role, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertAudit.run(uuidv4(), orderId1, 'create', null, '草稿', inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId2, 'create', null, '草稿', inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId2, 'submit', '草稿', '待复核', inspectorId, '站点巡检员', '提交复核');
  insertAudit.run(uuidv4(), orderId2, 'review', '待复核', '待复核', engineerId, '运维工程师', '已审核');
  insertAudit.run(uuidv4(), orderId3, 'create', null, '草稿', inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId3, 'submit', '草稿', '待复核', inspectorId, '站点巡检员', '提交复核');
  insertAudit.run(uuidv4(), orderId3, 'review', '待复核', '待复核', engineerId, '运维工程师', '已审核');
  insertAudit.run(uuidv4(), orderId3, 'approve', '待复核', '已归档', managerId, '区域负责人', '审批通过');
  insertAudit.run(uuidv4(), orderId4, 'create', null, '草稿', inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId4, 'submit', '草稿', '待复核', inspectorId, '站点巡检员', '提交复核（缺少证据）');
  insertAudit.run(uuidv4(), orderId5, 'create', null, '草稿', inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId5, 'return', '待复核', '草稿', engineerId, '运维工程师', '缺少现场照片，退回修改');

  const insertEvidence = db.prepare(
    `INSERT INTO order_evidence (id, order_id, type, description, file_name, status) VALUES (?, ?, ?, ?, ?, ?)`
  );

  insertEvidence.run(uuidv4(), orderId2, 'photo', '现场设备照片', 'site_photo_1.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId2, 'photo', '损坏部件照片', 'damage_photo_1.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId3, 'photo', '现场设备照片', 'site_photo_2.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId3, 'video', '维修过程录像', 'repair_video.mp4', 'verified');
  insertEvidence.run(uuidv4(), orderId3, 'document', '检测报告', 'test_report.pdf', 'verified');

  const insertMaterial = db.prepare(
    `INSERT INTO material_requisitions (id, order_id, material_name, quantity, unit, status) VALUES (?, ?, ?, ?, ?, ?)`
  );

  insertMaterial.run(uuidv4(), orderId2, '熔丝', 10, '个', '已领用');
  insertMaterial.run(uuidv4(), orderId3, '接线盒', 5, '个', '已领用');
  insertMaterial.run(uuidv4(), orderId3, '电缆接头', 20, '个', '已领用');

  const insertInventory = db.prepare(
    `INSERT INTO inventory_writes (id, order_id, material_name, quantity, written_back) VALUES (?, ?, ?, ?, ?)`
  );

  insertInventory.run(uuidv4(), orderId3, '接线盒', 5, 1);
  insertInventory.run(uuidv4(), orderId3, '电缆接头', 20, 1);
}

module.exports = { initDB };
