const db = require('../config/database');

function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer_service', 'engineering_supervisor', 'park_manager')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS decoration_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      enterprise_name TEXT NOT NULL,
      park_name TEXT NOT NULL,
      building_no TEXT,
      floor_no TEXT,
      room_no TEXT,
      decoration_area REAL,
      construction_type TEXT,
      applicant_name TEXT,
      applicant_phone TEXT,
      planned_start_date DATE,
      planned_end_date DATE,
      status TEXT NOT NULL DEFAULT 'pending_accept' CHECK(status IN (
        'pending_accept', 'accepted', 'under_review', 'supplement_needed',
        'inspecting', 'passed', 'archived', 'rejected'
      )),
      current_stage TEXT NOT NULL DEFAULT 'registration' CHECK(current_stage IN (
        'registration', 'verification', 'review'
      )),
      current_handler_role TEXT CHECK(current_handler_role IN (
        'customer_service', 'engineering_supervisor', 'park_manager'
      )),
      created_by INTEGER REFERENCES users(id),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES decoration_orders(id) ON DELETE CASCADE,
      stage TEXT NOT NULL CHECK(stage IN ('registration', 'verification', 'review')),
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_type TEXT,
      file_size INTEGER,
      uploaded_by INTEGER REFERENCES users(id),
      evidence_type TEXT,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS process_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES decoration_orders(id) ON DELETE CASCADE,
      stage TEXT NOT NULL CHECK(stage IN ('registration', 'verification', 'review')),
      action TEXT NOT NULL,
      action_type TEXT NOT NULL CHECK(action_type IN (
        'create', 'submit', 'accept', 'review', 'supplement', 'pass',
        'reject', 'inspect', 'archive', 'update'
      )),
      operator_id INTEGER REFERENCES users(id),
      operator_name TEXT,
      operator_role TEXT,
      content TEXT,
      evidence_description TEXT,
      exception_reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER REFERENCES decoration_orders(id) ON DELETE SET NULL,
      user_id INTEGER REFERENCES users(id),
      user_name TEXT,
      user_role TEXT,
      action TEXT NOT NULL,
      action_detail TEXT,
      old_status TEXT,
      new_status TEXT,
      old_stage TEXT,
      new_stage TEXT,
      field_name TEXT,
      old_value TEXT,
      new_value TEXT,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS import_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      file_name TEXT NOT NULL,
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      conflict_count INTEGER NOT NULL DEFAULT 0,
      overwrite_count INTEGER NOT NULL DEFAULT 0,
      new_count INTEGER NOT NULL DEFAULT 0,
      import_type TEXT NOT NULL CHECK(import_type IN ('new', 'overwrite', 'skip_conflict')),
      status TEXT NOT NULL DEFAULT 'processing' CHECK(status IN (
        'processing', 'completed', 'partial_failed', 'failed'
      )),
      error_message TEXT,
      imported_by INTEGER REFERENCES users(id),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS import_details (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      import_record_id INTEGER NOT NULL REFERENCES import_records(id) ON DELETE CASCADE,
      row_index INTEGER NOT NULL,
      order_no TEXT,
      result TEXT NOT NULL CHECK(result IN ('new', 'overwrite', 'conflict', 'failed', 'skipped')),
      error_message TEXT,
      retry_count INTEGER NOT NULL DEFAULT 0,
      last_retry_at DATETIME,
      raw_data TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS exception_reasons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES decoration_orders(id) ON DELETE CASCADE,
      stage TEXT NOT NULL CHECK(stage IN ('registration', 'verification', 'review')),
      reason_code TEXT,
      reason_text TEXT NOT NULL,
      category TEXT CHECK(category IN (
        'document', 'qualification', 'site', 'safety', 'procedure', 'other'
      )),
      raised_by INTEGER REFERENCES users(id),
      resolved BOOLEAN DEFAULT 0,
      resolved_by INTEGER REFERENCES users(id),
      resolved_at DATETIME,
      resolution_note TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_orders_status ON decoration_orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_stage ON decoration_orders(current_stage);
    CREATE INDEX IF NOT EXISTS idx_orders_handler ON decoration_orders(current_handler_role);
    CREATE INDEX IF NOT EXISTS idx_attachments_order ON attachments(order_id);
    CREATE INDEX IF NOT EXISTS idx_records_order ON process_records(order_id);
    CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_logs(order_id);
    CREATE INDEX IF NOT EXISTS idx_exceptions_order ON exception_reasons(order_id);
    CREATE INDEX IF NOT EXISTS idx_import_details_record ON import_details(import_record_id);
  `);

  console.log('数据库表初始化完成');
}

function seedDemoUsers() {
  const checkStmt = db.prepare('SELECT COUNT(*) as count FROM users');
  const { count } = checkStmt.get();

  if (count === 0) {
    const insertStmt = db.prepare(`
      INSERT INTO users (username, name, role) VALUES (?, ?, ?)
    `);

    const users = [
      ['cs001', '王客服', 'customer_service'],
      ['eng001', '李工管', 'engineering_supervisor'],
      ['pm001', '张经理', 'park_manager']
    ];

    const insert = db.transaction((userList) => {
      for (const user of userList) {
        insertStmt.run(...user);
      }
    });

    insert(users);
    console.log('演示账号已创建');
  }
}

function seedDemoOrders() {
  const checkStmt = db.prepare('SELECT COUNT(*) as count FROM decoration_orders');
  const { count } = checkStmt.get();

  if (count === 0) {
    const insertOrder = db.prepare(`
      INSERT INTO decoration_orders (
        order_no, enterprise_name, park_name, building_no, floor_no, room_no,
        decoration_area, construction_type, applicant_name, applicant_phone,
        planned_start_date, planned_end_date, status, current_stage,
        current_handler_role, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertRecord = db.prepare(`
      INSERT INTO process_records (
        order_id, stage, action, action_type, operator_name, operator_role, content
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const demoOrders = [
      {
        order_no: 'ZX202606001',
        enterprise_name: '科技创新有限公司',
        park_name: '智慧产业园A区',
        building_no: 'A1栋',
        floor_no: '3层',
        room_no: '301-305',
        decoration_area: 520.5,
        construction_type: '办公室装修',
        applicant_name: '陈经理',
        applicant_phone: '13800138001',
        planned_start_date: '2026-06-20',
        planned_end_date: '2026-08-20',
        status: 'pending_accept',
        current_stage: 'registration',
        current_handler_role: 'customer_service',
        created_by: 1
      },
      {
        order_no: 'ZX202606002',
        enterprise_name: '智慧物流科技公司',
        park_name: '智慧产业园B区',
        building_no: 'B2栋',
        floor_no: '5层',
        room_no: '501',
        decoration_area: 280,
        construction_type: '仓储办公一体化',
        applicant_name: '刘主管',
        applicant_phone: '13900139002',
        planned_start_date: '2026-06-25',
        planned_end_date: '2026-07-30',
        status: 'accepted',
        current_stage: 'verification',
        current_handler_role: 'engineering_supervisor',
        created_by: 1
      },
      {
        order_no: 'ZX202606003',
        enterprise_name: '绿色环保科技有限公司',
        park_name: '智慧产业园A区',
        building_no: 'A3栋',
        floor_no: '2层',
        room_no: '201-202',
        decoration_area: 360,
        construction_type: '研发实验室',
        applicant_name: '赵主任',
        applicant_phone: '13700137003',
        planned_start_date: '2026-06-15',
        planned_end_date: '2026-09-15',
        status: 'passed',
        current_stage: 'review',
        current_handler_role: 'park_manager',
        created_by: 1
      }
    ];

    const tx = db.transaction(() => {
      for (const order of demoOrders) {
        const info = insertOrder.run(
          order.order_no, order.enterprise_name, order.park_name,
          order.building_no, order.floor_no, order.room_no,
          order.decoration_area, order.construction_type,
          order.applicant_name, order.applicant_phone,
          order.planned_start_date, order.planned_end_date,
          order.status, order.current_stage, order.current_handler_role,
          order.created_by
        );

        insertRecord.run(
          info.lastInsertRowid,
          'registration',
          '创建装修施工单',
          'create',
          '王客服',
          'customer_service',
          `企业客服创建了装修施工单 ${order.order_no}，完成基础信息登记`
        );

        if (order.status !== 'pending_accept') {
          insertRecord.run(
            info.lastInsertRowid,
            'verification',
            '工程主管接单',
            'accept',
            '李工管',
            'engineering_supervisor',
            '工程主管已接单，开始过程核验'
          );
        }
      }
    });

    tx();
    console.log('演示装修施工单已创建');
  }
}

if (require.main === module) {
  initDatabase();
  seedDemoUsers();
  seedDemoOrders();
  console.log('数据库初始化完成');
  process.exit(0);
}

module.exports = { initDatabase, seedDemoUsers, seedDemoOrders };
