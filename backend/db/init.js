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
      from_version INTEGER,
      to_version INTEGER,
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

  const inspectorSouthId = uuidv4();
  const engineerSouthId = uuidv4();
  const managerSouthId = uuidv4();
  insertUser.run(inspectorSouthId, 'inspector02', '123456', '站点巡检员', '陈巡检', '华南区');
  insertUser.run(engineerSouthId, 'engineer02', '123456', '运维工程师', '赵工程师', '华南区');
  insertUser.run(managerSouthId, 'manager02', '123456', '区域负责人', '孙经理', '华南区');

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
  const orderId6 = uuidv4();
  const orderId7 = uuidv4();
  const orderId8 = uuidv4();
  const orderId9 = uuidv4();
  const orderId10 = uuidv4();
  const orderId11 = uuidv4();
  const orderId12 = uuidv4();

  insertOrder.run(orderId1, '1号站逆变器备件更换', '华东1号光伏站', inspectorId, null, null, '草稿', '站点巡检员', inspectorId, 1, 0, 0, null, deadline3Days, null, null);
  insertOrder.run(orderId2, '3号站汇流箱熔丝更换', '华东3号光伏站', inspectorId, engineerId, null, '待复核', '运维工程师', engineerId, 1, 0, 0, null, deadline1Day, null, null);
  insertOrder.run(orderId3, '5号站组件接线盒更换', '华东5号光伏站', inspectorId, engineerId, managerId, '已归档', '区域负责人', managerId, 2, 1, 0, null, deadlinePast, null, null);
  insertOrder.run(orderId4, '7号站支架螺栓更换', '华东7号光伏站', inspectorId, engineerId, null, '待复核', '运维工程师', engineerId, 1, 0, 1, null, deadline1Day, 'MISSING_EVIDENCE', '缺少证据材料');
  insertOrder.run(orderId5, '9号站配电柜开关更换', '华东9号光伏站', inspectorId, null, null, '草稿', '站点巡检员', inspectorId, 3, 0, 0, '缺少现场照片', deadline3Days, 'RETURNED_FOR_CORRECTION', '退回补正：缺少现场照片、领料登记不全');
  insertOrder.run(orderId6, '11号站交流接触器更换', '华东11号光伏站', inspectorId, engineerId, null, '待复核', '运维工程师', engineerId, 1, 0, 0, null, deadline1Day, 'STATUS_CONFLICT', '状态冲突：区域负责人不具备复核权限');
  insertOrder.run(orderId7, '华南2号站防雷模块更换', '华南2号光伏站', inspectorSouthId, engineerSouthId, null, '待复核', '运维工程师', engineerSouthId, 1, 0, 0, null, deadline3Days, 'STATUS_CONFLICT', '状态冲突：越权退回被拒绝');
  insertOrder.run(orderId8, '13号站温度传感器更换', '华东13号光伏站', inspectorId, engineerId, null, '待复核', '运维工程师', engineerId, 3, 0, 0, null, deadline1Day, null, null);
  insertOrder.run(orderId9, '15号站通信模块更换', '华东15号光伏站', inspectorId, engineerId, null, '待复核', '运维工程师', engineerId, 1, 0, 0, null, deadline3Days, null, null);
  insertOrder.run(orderId10, '17号站组串监控单元更换', '华东17号光伏站', inspectorId, engineerId, null, '待复核', '运维工程师', engineerId, 1, 1, 1, null, deadline1Day, null, null);
  insertOrder.run(orderId11, '19号站汇流箱通讯板更换', '华东19号光伏站', inspectorId, engineerId, null, '待复核', '运维工程师', engineerId, 3, 1, 0, null, deadline3Days, null, null);
  insertOrder.run(orderId12, '21号站防雷器更换', '华东21号光伏站', inspectorId, engineerId, null, '待复核', '运维工程师', engineerId, 3, 1, 1, null, deadline1Day, null, null);

  const insertAudit = db.prepare(
    `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertAudit.run(uuidv4(), orderId1, 'create', null, '草稿', null, 1, inspectorId, '站点巡检员', '创建工单');

  insertAudit.run(uuidv4(), orderId2, 'create', null, '草稿', null, 1, inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId2, 'submit', '草稿', '待复核', 1, 1, inspectorId, '站点巡检员', '提交复核');
  insertAudit.run(uuidv4(), orderId2, 'review', '待复核', '待复核', 1, 1, engineerId, '运维工程师', '已审核（v1）');

  insertAudit.run(uuidv4(), orderId3, 'create', null, '草稿', null, 1, inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId3, 'submit', '草稿', '待复核', 1, 1, inspectorId, '站点巡检员', '提交复核');
  insertAudit.run(uuidv4(), orderId3, 'review', '待复核', '待复核', 1, 1, engineerId, '运维工程师', '已审核（v1）');
  insertAudit.run(uuidv4(), orderId3, 'approve', '待复核', '已归档', 1, 1, managerId, '区域负责人', '审批通过');

  insertAudit.run(uuidv4(), orderId4, 'create', null, '草稿', null, 1, inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId4, 'submit', '草稿', '待复核', 1, 1, inspectorId, '站点巡检员', '提交复核（缺少证据）');
  insertAudit.run(uuidv4(), orderId4, 'review', '待复核', '待复核', 1, 1, engineerId, '运维工程师', '已审核（发现证据缺失 v1）');

  insertAudit.run(uuidv4(), orderId5, 'create', null, '草稿', null, 1, inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId5, 'submit', '草稿', '待复核', 1, 1, inspectorId, '站点巡检员', '首次提交');
  insertAudit.run(uuidv4(), orderId5, 'review', '待复核', '待复核', 1, 1, engineerId, '运维工程师', '已审核（v1）');
  insertAudit.run(uuidv4(), orderId5, 'return', '待复核', '草稿', 1, 2, engineerId, '运维工程师', '退回补正：缺少现场照片、领料登记不全（v1→v2）');
  insertAudit.run(uuidv4(), orderId5, 'correct', '草稿', '草稿', 2, 3, inspectorId, '站点巡检员', '纠正工单 v2→v3，补正说明：补充现场照片3张、新增领料登记2条');

  insertAudit.run(uuidv4(), orderId6, 'create', null, '草稿', null, 1, inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId6, 'submit', '草稿', '待复核', 1, 1, inspectorId, '站点巡检员', '提交复核');
  insertAudit.run(uuidv4(), orderId6, 'review', '待复核', '待复核', 1, 1, engineerId, '运维工程师', '已审核（v1）');
  insertAudit.run(uuidv4(), orderId6, 'approve_reject', '待复核', '待复核', 1, 1, managerSouthId, '区域负责人', '拒绝归档：区域负责人不具备复核权限');

  insertAudit.run(uuidv4(), orderId7, 'create', null, '草稿', null, 1, inspectorSouthId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId7, 'submit', '草稿', '待复核', 1, 1, inspectorSouthId, '站点巡检员', '提交复核');
  insertAudit.run(uuidv4(), orderId7, 'review', '待复核', '待复核', 1, 1, engineerSouthId, '运维工程师', '已审核（v1）');
  insertAudit.run(uuidv4(), orderId7, 'return_reject', '待复核', '待复核', 1, 1, managerId, '区域负责人', '拒绝退回：越权操作');

  insertAudit.run(uuidv4(), orderId8, 'create', null, '草稿', null, 1, inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId8, 'submit', '草稿', '待复核', 1, 1, inspectorId, '站点巡检员', '首次提交');
  insertAudit.run(uuidv4(), orderId8, 'review', '待复核', '待复核', 1, 1, engineerId, '运维工程师', '已审核（v1）');
  insertAudit.run(uuidv4(), orderId8, 'return', '待复核', '草稿', 1, 2, engineerId, '运维工程师', '退回补正：备件证据数量不足（v1→v2）');
  insertAudit.run(uuidv4(), orderId8, 'correct', '草稿', '草稿', 2, 3, inspectorId, '站点巡检员', '纠正工单 v2→v3，补正说明：补充备件更换照片2张');
  insertAudit.run(uuidv4(), orderId8, 'submit_after_correct', '草稿', '待复核', 3, 3, inspectorId, '站点巡检员', '纠正后重新提交（证据齐全 v3）');
  insertAudit.run(uuidv4(), orderId8, 'review', '待复核', '待复核', 3, 3, engineerId, '运维工程师', '已复核（v3 当前版本有效）');

  insertAudit.run(uuidv4(), orderId9, 'create', null, '草稿', null, 1, inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId9, 'submit', '草稿', '待复核', 1, 1, inspectorId, '站点巡检员', '提交复核（v1，等待工程师处理）');

  insertAudit.run(uuidv4(), orderId10, 'create', null, '草稿', null, 1, inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId10, 'submit', '草稿', '待复核', 1, 1, inspectorId, '站点巡检员', '提交复核');
  insertAudit.run(uuidv4(), orderId10, 'review', '待复核', '待复核', 1, 1, engineerId, '运维工程师', '已复核：证据齐全，流程合规（v1 当前版本有效）');

  insertAudit.run(uuidv4(), orderId11, 'create', null, '草稿', null, 1, inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId11, 'submit', '草稿', '待复核', 1, 1, inspectorId, '站点巡检员', '提交复核（v1）');
  insertAudit.run(uuidv4(), orderId11, 'review', '待复核', '待复核', 1, 1, engineerId, '运维工程师', '已复核（v1）');
  insertAudit.run(uuidv4(), orderId11, 'return', '待复核', '草稿', 1, 2, engineerId, '运维工程师', '退回补正：证据照片不清晰（v1→v2）');
  insertAudit.run(uuidv4(), orderId11, 'correct', '草稿', '草稿', 2, 3, inspectorId, '站点巡检员', '纠正工单 v2→v3，补正说明：替换清晰照片');
  insertAudit.run(uuidv4(), orderId11, 'submit_after_correct', '草稿', '待复核', 3, 3, inspectorId, '站点巡检员', '纠正后重新提交（证据齐全 v3，等待工程师重新复核）');

  insertAudit.run(uuidv4(), orderId12, 'create', null, '草稿', null, 1, inspectorId, '站点巡检员', '创建工单');
  insertAudit.run(uuidv4(), orderId12, 'submit', '草稿', '待复核', 1, 1, inspectorId, '站点巡检员', '提交复核（v1）');
  insertAudit.run(uuidv4(), orderId12, 'review', '待复核', '待复核', 1, 1, engineerId, '运维工程师', '已复核（v1）');
  insertAudit.run(uuidv4(), orderId12, 'return', '待复核', '草稿', 1, 2, engineerId, '运维工程师', '退回补正：缺少领料登记（v1→v2）');
  insertAudit.run(uuidv4(), orderId12, 'correct', '草稿', '草稿', 2, 3, inspectorId, '站点巡检员', '纠正工单 v2→v3，补正说明：补充领料单2份');
  insertAudit.run(uuidv4(), orderId12, 'submit_after_correct', '草稿', '待复核', 3, 3, inspectorId, '站点巡检员', '纠正后重新提交（v3）');
  insertAudit.run(uuidv4(), orderId12, 'review', '待复核', '待复核', 3, 3, engineerId, '运维工程师', '已复核（v3 当前版本有效）');

  const insertEvidence = db.prepare(
    `INSERT INTO order_evidence (id, order_id, type, description, file_name, status) VALUES (?, ?, ?, ?, ?, ?)`
  );

  insertEvidence.run(uuidv4(), orderId2, 'photo', '现场设备照片', 'site_photo_1.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId2, 'photo', '损坏部件照片', 'damage_photo_1.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId3, 'photo', '现场设备照片', 'site_photo_2.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId3, 'video', '维修过程录像', 'repair_video.mp4', 'verified');
  insertEvidence.run(uuidv4(), orderId3, 'document', '检测报告', 'test_report.pdf', 'verified');
  insertEvidence.run(uuidv4(), orderId5, 'photo', '配电柜开关更换前（补正）', 'site9_switch_before.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId5, 'photo', '配电柜开关更换后（补正）', 'site9_switch_after.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId6, 'photo', '交流接触器拆除照片', 'site11_contactor_1.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId6, 'photo', '交流接触器安装后', 'site11_contactor_2.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId7, 'photo', '防雷模块检测报告', 'site2_spd_report.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId8, 'photo', '温度传感器更换后（补正）', 'site13_sensor_1.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId8, 'photo', '温度传感器安装位置', 'site13_sensor_2.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId9, 'photo', '通信模块外观', 'site15_module_1.jpg', 'submitted');
  insertEvidence.run(uuidv4(), orderId10, 'photo', '组串监控单元安装前', 'site17_scu_1.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId10, 'photo', '组串监控单元接线完成', 'site17_scu_2.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId11, 'photo', '汇流箱通讯板安装（v2补正）', 'site19_comm_1.jpg', 'submitted');
  insertEvidence.run(uuidv4(), orderId12, 'photo', '防雷器更换前', 'site21_spd_1.jpg', 'verified');
  insertEvidence.run(uuidv4(), orderId12, 'photo', '防雷器更换后（v2补正）', 'site21_spd_2.jpg', 'verified');

  const insertMaterial = db.prepare(
    `INSERT INTO material_requisitions (id, order_id, material_name, quantity, unit, status) VALUES (?, ?, ?, ?, ?, ?)`
  );

  insertMaterial.run(uuidv4(), orderId2, '熔丝', 10, '个', '已领用');
  insertMaterial.run(uuidv4(), orderId3, '接线盒', 5, '个', '已领用');
  insertMaterial.run(uuidv4(), orderId3, '电缆接头', 20, '个', '已领用');
  insertMaterial.run(uuidv4(), orderId5, '配电柜开关', 2, '个', '已领用');
  insertMaterial.run(uuidv4(), orderId5, '绝缘胶带', 3, '卷', '已领用');
  insertMaterial.run(uuidv4(), orderId6, '交流接触器', 1, '个', '已领用');
  insertMaterial.run(uuidv4(), orderId7, '防雷模块', 4, '个', '已领用');
  insertMaterial.run(uuidv4(), orderId8, 'PT100温度传感器', 3, '个', '已领用');
  insertMaterial.run(uuidv4(), orderId9, 'DTU通信模块', 1, '台', '已领用');
  insertMaterial.run(uuidv4(), orderId10, '组串监控单元SCU', 2, '台', '已领用');
  insertMaterial.run(uuidv4(), orderId11, '汇流箱通讯板', 1, '块', '已领用');
  insertMaterial.run(uuidv4(), orderId12, '二级防雷器', 3, '只', '已领用');

  const insertInventory = db.prepare(
    `INSERT INTO inventory_writes (id, order_id, material_name, quantity, written_back) VALUES (?, ?, ?, ?, ?)`
  );

  insertInventory.run(uuidv4(), orderId3, '接线盒', 5, 1);
  insertInventory.run(uuidv4(), orderId3, '电缆接头', 20, 1);
  insertInventory.run(uuidv4(), orderId5, '配电柜开关', 2, 0);
  insertInventory.run(uuidv4(), orderId6, '交流接触器', 1, 1);
  insertInventory.run(uuidv4(), orderId8, 'PT100温度传感器', 3, 0);
  insertInventory.run(uuidv4(), orderId10, '组串监控单元SCU', 2, 1);
  insertInventory.run(uuidv4(), orderId12, '二级防雷器', 3, 1);
}

module.exports = { initDB };
