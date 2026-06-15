const db = require('./db');
const dayjs = require('dayjs');

function initDatabase() {
  console.log('开始初始化数据库...');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      real_name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      phone TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      source TEXT NOT NULL,
      import_type TEXT NOT NULL,
      total_count INTEGER DEFAULT 0,
      success_count INTEGER DEFAULT 0,
      fail_count INTEGER DEFAULT 0,
      retry_count INTEGER DEFAULT 0,
      import_user TEXT NOT NULL,
      import_time TEXT DEFAULT (datetime('now', 'localtime')),
      remark TEXT
    );

    CREATE TABLE IF NOT EXISTS import_failures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT NOT NULL,
      source TEXT,
      row_no INTEGER,
      row_index INTEGER,
      order_id INTEGER,
      order_no TEXT,
      offline_ledger_no TEXT,
      failure_type TEXT NOT NULL,
      failure_code TEXT,
      failure_message TEXT NOT NULL,
      failure_detail TEXT,
      raw_data TEXT,
      evidence_type TEXT,
      retry_status TEXT DEFAULT 'pending',
      retry_count INTEGER DEFAULT 0,
      last_retry_at TEXT,
      resolved INTEGER DEFAULT 0,
      resolved_at TEXT,
      resolved_by TEXT,
      operator TEXT,
      operator_role TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS equipment_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      applicant TEXT NOT NULL,
      applicant_dept TEXT,
      applicant_phone TEXT,
      venue TEXT NOT NULL,
      borrow_date TEXT NOT NULL,
      return_date TEXT,
      deadline TEXT,
      priority TEXT DEFAULT 'normal',
      status TEXT NOT NULL DEFAULT 'draft',
      version INTEGER DEFAULT 1,
      current_handler TEXT,
      responsible_person TEXT,
      registrar TEXT,
      supervisor TEXT,
      manager TEXT,
      batch_no TEXT,
      source TEXT,
      offline_ledger_no TEXT,
      borrow_purpose TEXT,
      equipment_count INTEGER DEFAULT 0,
      total_value REAL DEFAULT 0,
      has_loss INTEGER DEFAULT 0,
      loss_amount REAL DEFAULT 0,
      return_status TEXT,
      acceptance_result TEXT,
      loss_confirmation TEXT,
      handling_opinion TEXT,
      audit_remark TEXT,
      exception_reason TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      created_by TEXT,
      updated_by TEXT
    );

    CREATE TABLE IF NOT EXISTS equipment_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      order_no TEXT NOT NULL,
      equipment_name TEXT NOT NULL,
      equipment_code TEXT,
      specification TEXT,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit TEXT,
      unit_price REAL DEFAULT 0,
      total_price REAL DEFAULT 0,
      borrow_condition TEXT,
      return_condition TEXT,
      is_damaged INTEGER DEFAULT 0,
      damage_description TEXT,
      loss_amount REAL DEFAULT 0,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (order_id) REFERENCES equipment_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER,
      order_no TEXT,
      batch_no TEXT,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER,
      file_type TEXT,
      evidence_type TEXT,
      upload_by TEXT,
      upload_time TEXT DEFAULT (datetime('now', 'localtime')),
      remark TEXT
    );

    CREATE TABLE IF NOT EXISTS processing_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER,
      order_no TEXT,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      processor TEXT NOT NULL,
      processor_role TEXT NOT NULL,
      processing_opinion TEXT,
      processing_time TEXT DEFAULT (datetime('now', 'localtime')),
      evidence_ids TEXT,
      version INTEGER,
      source TEXT,
      batch_no TEXT,
      success INTEGER DEFAULT 1,
      error_code TEXT,
      error_message TEXT,
      retry_status TEXT DEFAULT 'done',
      remark TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER,
      order_no TEXT,
      action TEXT NOT NULL,
      operator TEXT NOT NULL,
      operator_role TEXT,
      old_value TEXT,
      new_value TEXT,
      audit_remark TEXT,
      batch_no TEXT,
      source TEXT,
      success INTEGER DEFAULT 1,
      error_code TEXT,
      retry_status TEXT DEFAULT 'done',
      operation_time TEXT DEFAULT (datetime('now', 'localtime')),
      ip_address TEXT,
      user_agent TEXT
    );

    CREATE TABLE IF NOT EXISTS exception_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER,
      order_no TEXT,
      exception_type TEXT NOT NULL,
      exception_code TEXT,
      exception_message TEXT NOT NULL,
      exception_detail TEXT,
      operator TEXT,
      operator_role TEXT,
      evidence_type TEXT,
      evidence_content TEXT,
      batch_no TEXT,
      source TEXT,
      retry_status TEXT DEFAULT 'pending',
      retry_count INTEGER DEFAULT 0,
      last_retry_at TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      resolved INTEGER DEFAULT 0,
      resolved_at TEXT,
      resolved_by TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_orders_status ON equipment_orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_current_handler ON equipment_orders(current_handler);
    CREATE INDEX IF NOT EXISTS idx_orders_responsible_person ON equipment_orders(responsible_person);
    CREATE INDEX IF NOT EXISTS idx_orders_deadline ON equipment_orders(deadline);
    CREATE INDEX IF NOT EXISTS idx_orders_priority ON equipment_orders(priority);
    CREATE INDEX IF NOT EXISTS idx_records_order_id ON processing_records(order_id);
  CREATE INDEX IF NOT EXISTS idx_records_batch_no ON processing_records(batch_no);
  CREATE INDEX IF NOT EXISTS idx_items_order_id ON equipment_items(order_id);
  CREATE INDEX IF NOT EXISTS idx_audit_order_id ON audit_logs(order_id);
  CREATE INDEX IF NOT EXISTS idx_audit_batch_no ON audit_logs(batch_no);
  CREATE INDEX IF NOT EXISTS idx_exception_order_id ON exception_logs(order_id);
  CREATE INDEX IF NOT EXISTS idx_exception_batch_no ON exception_logs(batch_no);
  CREATE INDEX IF NOT EXISTS idx_import_failures_batch_no ON import_failures(batch_no);
  CREATE INDEX IF NOT EXISTS idx_import_failures_retry ON import_failures(retry_status);
  `);

  console.log('表结构创建完成');

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount === 0) {
    console.log('开始插入演示用户数据...');
    
    const insertUser = db.prepare(`
      INSERT INTO users (username, password, real_name, role, department, phone)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const users = [
      { username: 'qiantai01', password: '123456', real_name: '张前台', role: 'registrar', department: '场馆前台', phone: '13800000001' },
      { username: 'zhuguan01', password: '123456', real_name: '李主管', role: 'supervisor', department: '运营部', phone: '13800000002' },
      { username: 'jingli01', password: '123456', real_name: '王经理', role: 'manager', department: '场馆管理部', phone: '13800000003' }
    ];

    users.forEach(u => {
      insertUser.run(u.username, u.password, u.real_name, u.role, u.department, u.phone);
    });

    console.log('演示用户数据插入完成');
  }

  const orderCount = db.prepare('SELECT COUNT(*) as count FROM equipment_orders').get().count;
  if (orderCount === 0) {
    console.log('开始插入演示器材借用单数据...');
    seedDemoData();
    console.log('演示器材借用单数据插入完成');
  }

  console.log('数据库初始化完成！');
}

function seedDemoData() {
  const now = dayjs();
  
  const orders = [
    {
      order_no: 'EQ202406010001',
      title: '篮球馆日常训练器材借用',
      applicant: '刘教练',
      applicant_dept: '篮球培训部',
      applicant_phone: '13900000001',
      venue: '篮球馆',
      borrow_date: now.format('YYYY-MM-DD'),
      return_date: now.add(3, 'day').format('YYYY-MM-DD'),
      deadline: now.add(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
      priority: 'high',
      status: 'pending_dispatch',
      current_handler: '李主管',
      responsible_person: '张前台',
      registrar: '张前台',
      borrow_purpose: '日常训练使用',
      equipment_count: 5,
      total_value: 2500,
      batch_no: 'IMP20240601001',
      source: 'offline_import',
      offline_ledger_no: 'OFFLINE-001',
      created_by: '张前台'
    },
    {
      order_no: 'EQ202406010002',
      title: '游泳馆救生设备借用',
      applicant: '陈救生员',
      applicant_dept: '游泳馆',
      applicant_phone: '13900000002',
      venue: '游泳馆',
      borrow_date: now.format('YYYY-MM-DD'),
      return_date: now.add(1, 'day').format('YYYY-MM-DD'),
      deadline: now.add(12, 'hour').format('YYYY-MM-DD HH:mm:ss'),
      priority: 'urgent',
      status: 'processing',
      current_handler: '李主管',
      responsible_person: '李主管',
      registrar: '张前台',
      supervisor: '李主管',
      borrow_purpose: '日常救生使用',
      equipment_count: 3,
      total_value: 1800,
      batch_no: 'IMP20240601001',
      source: 'offline_import',
      offline_ledger_no: 'OFFLINE-002',
      created_by: '张前台'
    },
    {
      order_no: 'EQ202406010003',
      title: '羽毛球馆比赛器材借用',
      applicant: '周裁判',
      applicant_dept: '赛事组委会',
      applicant_phone: '13900000003',
      venue: '羽毛球馆',
      borrow_date: now.subtract(1, 'day').format('YYYY-MM-DD'),
      return_date: now.add(2, 'day').format('YYYY-MM-DD'),
      deadline: now.subtract(1, 'hour').format('YYYY-MM-DD HH:mm:ss'),
      priority: 'normal',
      status: 'pending_review',
      current_handler: '王经理',
      responsible_person: '王经理',
      registrar: '张前台',
      supervisor: '李主管',
      manager: '王经理',
      borrow_purpose: '羽毛球比赛使用',
      equipment_count: 10,
      total_value: 3500,
      return_status: 'returned',
      acceptance_result: 'accepted',
      batch_no: 'IMP20240601002',
      source: 'manual_create',
      handling_opinion: '器材已全部归还，验收合格，提请复核。',
      audit_remark: '待派发 → 处理中 → 待复核',
      created_by: '张前台'
    },
    {
      order_no: 'EQ202406010004',
      title: '健身房私教器材借用',
      applicant: '吴教练',
      applicant_dept: '健身部',
      applicant_phone: '13900000004',
      venue: '健身房',
      borrow_date: now.format('YYYY-MM-DD'),
      return_date: now.add(5, 'day').format('YYYY-MM-DD'),
      deadline: now.add(4, 'day').format('YYYY-MM-DD HH:mm:ss'),
      priority: 'low',
      status: 'supplement_needed',
      current_handler: '张前台',
      responsible_person: '张前台',
      registrar: '张前台',
      supervisor: '李主管',
      borrow_purpose: '私教课程使用',
      equipment_count: 4,
      total_value: 1200,
      batch_no: 'IMP20240601002',
      source: 'offline_import',
      offline_ledger_no: 'OFFLINE-003',
      exception_reason: '缺少借用单位公章，需补充申请材料',
      created_by: '张前台'
    },
    {
      order_no: 'EQ202406010005',
      title: '乒乓球馆会员活动器材借用',
      applicant: '郑会员',
      applicant_dept: '会员部',
      applicant_phone: '13900000005',
      venue: '乒乓球馆',
      borrow_date: now.subtract(3, 'day').format('YYYY-MM-DD'),
      return_date: now.subtract(1, 'day').format('YYYY-MM-DD'),
      deadline: now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
      priority: 'normal',
      status: 'completed',
      current_handler: null,
      responsible_person: '王经理',
      registrar: '张前台',
      supervisor: '李主管',
      manager: '王经理',
      borrow_purpose: '会员活动使用',
      equipment_count: 6,
      total_value: 1800,
      has_loss: 1,
      loss_amount: 50,
      return_status: 'returned',
      acceptance_result: 'accepted_with_loss',
      loss_confirmation: 'confirmed',
      handling_opinion: '器材已归还，其中1个乒乓球拍胶皮磨损，已确认损耗。',
      audit_remark: '待派发 → 处理中 → 待复核 → 已关闭',
      batch_no: 'IMP20240601003',
      source: 'manual_create',
      created_by: '张前台'
    },
    {
      order_no: 'EQ202406010006',
      title: '足球场青少年培训器材借用',
      applicant: '孙教练',
      applicant_dept: '足球青训部',
      applicant_phone: '13900000006',
      venue: '足球场',
      borrow_date: now.format('YYYY-MM-DD'),
      return_date: now.add(7, 'day').format('YYYY-MM-DD'),
      deadline: now.add(6, 'day').format('YYYY-MM-DD HH:mm:ss'),
      priority: 'normal',
      status: 'draft',
      current_handler: null,
      responsible_person: '张前台',
      registrar: '张前台',
      borrow_purpose: '青少年足球培训',
      equipment_count: 15,
      total_value: 4500,
      batch_no: 'IMP20240601003',
      source: 'offline_import',
      offline_ledger_no: 'OFFLINE-004',
      exception_reason: '线上线下数据冲突，待确认',
      created_by: '张前台'
    }
  ];

  const insertOrder = db.prepare(`
    INSERT INTO equipment_orders 
    (order_no, title, applicant, applicant_dept, applicant_phone, venue, borrow_date, return_date, deadline, priority, status, current_handler, responsible_person, registrar, supervisor, manager, batch_no, source, offline_ledger_no, borrow_purpose, equipment_count, total_value, has_loss, loss_amount, return_status, acceptance_result, loss_confirmation, handling_opinion, audit_remark, exception_reason, created_by, updated_by)
    VALUES 
    (@order_no, @title, @applicant, @applicant_dept, @applicant_phone, @venue, @borrow_date, @return_date, @deadline, @priority, @status, @current_handler, @responsible_person, @registrar, @supervisor, @manager, @batch_no, @source, @offline_ledger_no, @borrow_purpose, @equipment_count, @total_value, @has_loss, @loss_amount, @return_status, @acceptance_result, @loss_confirmation, @handling_opinion, @audit_remark, @exception_reason, @created_by, @updated_by)
  `);

  const insertItem = db.prepare(`
    INSERT INTO equipment_items 
    (order_id, order_no, equipment_name, equipment_code, specification, quantity, unit, unit_price, total_price, borrow_condition, remark)
    VALUES 
    (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertRecord = db.prepare(`
    INSERT INTO processing_records 
    (order_id, order_no, action, from_status, to_status, processor, processor_role, processing_opinion, version, source, batch_no, success)
    VALUES 
    (?, ?, ?, ?, ?, ?, ?, ?, ?, 'seed_data', ?, 1)
  `);

  const insertAudit = db.prepare(`
    INSERT INTO audit_logs 
    (order_id, order_no, action, operator, operator_role, audit_remark, source, batch_no, success)
    VALUES 
    (?, ?, ?, ?, ?, ?, 'seed_data', ?, 1)
  `);

  const itemsData = {
    'EQ202406010001': [
      { name: '篮球', code: 'BB-001', spec: '标准7号球', qty: 3, unit: '个', price: 200, condition: '完好' },
      { name: '篮球架网', code: 'BN-001', spec: '标准尺寸', qty: 2, unit: '副', price: 150, condition: '全新' }
    ],
    'EQ202406010002': [
      { name: '救生圈', code: 'LF-001', spec: '成人款', qty: 2, unit: '个', price: 500, condition: '完好' },
      { name: '救生杆', code: 'LR-001', spec: '5米伸缩', qty: 1, unit: '根', price: 800, condition: '完好' }
    ],
    'EQ202406010003': [
      { name: '羽毛球拍', code: 'BM-001', spec: '专业款', qty: 4, unit: '支', price: 300, condition: '完好' },
      { name: '羽毛球', code: 'BS-001', spec: '比赛用球', qty: 6, unit: '筒', price: 80, condition: '全新' }
    ],
    'EQ202406010004': [
      { name: '哑铃', code: 'DB-001', spec: '10kg', qty: 2, unit: '对', price: 200, condition: '完好' },
      { name: '瑜伽垫', code: 'YM-001', spec: '标准尺寸', qty: 2, unit: '张', price: 100, condition: '完好' }
    ],
    'EQ202406010005': [
      { name: '乒乓球拍', code: 'TT-001', spec: '三星级', qty: 4, unit: '支', price: 150, condition: '有磨损' },
      { name: '乒乓球', code: 'TB-001', spec: '三星球', qty: 2, unit: '盒', price: 60, condition: '全新' }
    ],
    'EQ202406010006': [
      { name: '足球', code: 'FB-001', spec: '5号球', qty: 10, unit: '个', price: 150, condition: '完好' },
      { name: '标志桶', code: 'TC-001', spec: '30cm', qty: 5, unit: '个', price: 30, condition: '完好' }
    ]
  };

  orders.forEach(order => {
    const result = insertOrder.run({
      ...order,
      updated_by: order.created_by
    });
    const orderId = result.lastInsertRowid;

    const items = itemsData[order.order_no] || [];
    items.forEach(item => {
      insertItem.run(
        orderId,
        order.order_no,
        item.name,
        item.code,
        item.spec,
        item.qty,
        item.unit,
        item.price,
        item.qty * item.price,
        item.condition,
        ''
      );
    });

    if (order.status !== 'draft') {
      insertRecord.run(
        orderId,
        order.order_no,
        '创建单据',
        null,
        'draft',
        order.registrar || '张前台',
        'registrar',
        '创建器材借用单',
        1
      );
      insertAudit.run(orderId, order.order_no, '创建单据', order.registrar || '张前台', 'registrar', '创建器材借用单');
    }

    if (order.status === 'pending_dispatch' || order.status === 'processing' || order.status === 'pending_review' || order.status === 'supplement_needed' || order.status === 'completed' || order.status === 'closed') {
      insertRecord.run(
        orderId,
        order.order_no,
        '提交待派发',
        'draft',
        'pending_dispatch',
        order.registrar || '张前台',
        'registrar',
        '提交审核，等待派发',
        1
      );
      insertAudit.run(orderId, order.order_no, '提交待派发', order.registrar || '张前台', 'registrar', '待派发');
    }

    if (order.status === 'processing' || order.status === 'pending_review' || order.status === 'supplement_needed' || order.status === 'completed' || order.status === 'closed') {
      insertRecord.run(
        orderId,
        order.order_no,
        '派发处理',
        'pending_dispatch',
        'processing',
        order.supervisor || '李主管',
        'supervisor',
        '已接收，开始办理',
        2
      );
      insertAudit.run(orderId, order.order_no, '派发处理', order.supervisor || '李主管', 'supervisor', '处理中');
    }

    if (order.status === 'supplement_needed') {
      insertRecord.run(
        orderId,
        order.order_no,
        '退回补正',
        'processing',
        'supplement_needed',
        order.supervisor || '李主管',
        'supervisor',
        '材料不齐全，退回补正：缺少借用单位公章',
        2
      );
      insertAudit.run(orderId, order.order_no, '退回补正', order.supervisor || '李主管', 'supervisor', '需补正材料');
    }

    if (order.status === 'pending_review' || order.status === 'completed' || order.status === 'closed') {
      insertRecord.run(
        orderId,
        order.order_no,
        '提交复核',
        'processing',
        'pending_review',
        order.supervisor || '李主管',
        'supervisor',
        '办理完成，提请复核',
        3
      );
      insertAudit.run(orderId, order.order_no, '提交复核', order.supervisor || '李主管', 'supervisor', '待复核');
    }

    if (order.status === 'completed' || order.status === 'closed') {
      insertRecord.run(
        orderId,
        order.order_no,
        '复核归档',
        'pending_review',
        'completed',
        order.manager || '王经理',
        'manager',
        '复核通过，归档完成',
        4
      );
      insertAudit.run(orderId, order.order_no, '复核归档', order.manager || '王经理', 'manager', '已关闭');
    }
  });

  const insertBatch = db.prepare(`
    INSERT INTO import_batches (batch_no, source, import_type, total_count, success_count, fail_count, import_user, remark)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const batches = [
    { batch_no: 'IMP20240601001', source: 'offline_ledger', import_type: 'equipment_order', total: 2, success: 2, fail: 0, user: '张前台', remark: '6月1日第一批离线台账导入' },
    { batch_no: 'IMP20240601002', source: 'offline_ledger', import_type: 'equipment_order', total: 2, success: 1, fail: 1, user: '张前台', remark: '6月1日第二批离线台账导入，1单数据冲突待处理' },
    { batch_no: 'IMP20240601003', source: 'offline_ledger', import_type: 'equipment_order', total: 2, success: 2, fail: 0, user: '张前台', remark: '6月1日第三批离线台账导入' }
  ];

  batches.forEach(b => {
    insertBatch.run(b.batch_no, b.source, b.import_type, b.total, b.success, b.fail, b.user, b.remark);
  });

  const insertException = db.prepare(`
    INSERT INTO exception_logs (order_id, order_no, exception_type, exception_code, exception_message, operator, operator_role, evidence_type, source, retry_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'seed_data', 'resolved')
  `);

  const exceptions = [
    { order_no: 'EQ202406010004', type: 'supplement_needed', code: 'E001', msg: '缺少借用单位公章，需补充申请材料', operator: '李主管', role: 'supervisor', evidence: 'supplement_notice' },
    { order_no: 'EQ202406010006', type: 'data_conflict', code: 'E002', msg: '线上线下数据冲突，借用数量不一致', operator: '张前台', role: 'registrar', evidence: 'conflict_report' },
    { order_no: 'EQ202406010003', type: 'overdue_warning', code: 'W001', msg: '即将到达截止时间，请尽快处理', operator: 'system', role: 'system', evidence: 'deadline_warning' }
  ];

  exceptions.forEach(e => {
    const order = db.prepare('SELECT id FROM equipment_orders WHERE order_no = ?').get(e.order_no);
    if (order) {
      insertException.run(order.id, e.order_no, e.type, e.code, e.msg, e.operator, e.role, e.evidence);
    }
  });
}

initDatabase();

module.exports = { initDatabase };
