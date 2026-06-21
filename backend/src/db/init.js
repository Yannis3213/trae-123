import db from './connection.js';

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS after_sales_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      live_room_name TEXT NOT NULL,
      product_name TEXT NOT NULL,
      sku_info TEXT,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      after_sales_type TEXT NOT NULL,
      amount REAL NOT NULL,
      apply_reason TEXT,
      submit_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT NOT NULL DEFAULT 'pending_receipt',
      current_handler TEXT NOT NULL DEFAULT 'registrar',
      version INTEGER NOT NULL DEFAULT 1,
      deadline DATETIME,
      warning_level TEXT DEFAULT 'normal',
      responsible_person TEXT,
      audit_remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS after_sales_evidences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      evidence_type TEXT NOT NULL,
      evidence_content TEXT,
      uploader TEXT,
      upload_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (order_id) REFERENCES after_sales_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS after_sales_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      operator TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      remark TEXT,
      old_status TEXT,
      new_status TEXT,
      version INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (order_id) REFERENCES after_sales_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS after_sales_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      material_type TEXT NOT NULL,
      material_name TEXT NOT NULL,
      is_provided INTEGER DEFAULT 0,
      missing_reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (order_id) REFERENCES after_sales_orders(id) ON DELETE CASCADE
    );
  `);

  console.log('数据库表创建完成');
}

export function seedData() {
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  
  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (username, password, name, role, department)
      VALUES (?, ?, ?, ?, ?)
    `);

    const users = [
      { username: 'registrar1', password: '123456', name: '张登记', role: 'registrar', department: '售后部' },
      { username: 'supervisor1', password: '123456', name: '李主管', role: 'supervisor', department: '售后部' },
      { username: 'reviewer1', password: '123456', name: '王总监', role: 'reviewer', department: '直播电商部' },
      { username: 'liveops1', password: '123456', name: '赵运营', role: 'live_ops', department: '直播运营部' },
      { username: 'selector1', password: '123456', name: '钱选品', role: 'selector', department: '选品部' },
      { username: 'director1', password: '123456', name: '孙总监', role: 'director', department: '直播电商部' },
    ];

    users.forEach(u => {
      insertUser.run(u.username, u.password, u.name, u.role, u.department);
    });

    console.log('用户数据初始化完成');
  }

  const orderCount = db.prepare('SELECT COUNT(*) as count FROM after_sales_orders').get().count;
  
  if (orderCount === 0) {
    const insertOrder = db.prepare(`
      INSERT INTO after_sales_orders 
      (order_no, live_room_name, product_name, sku_info, customer_name, customer_phone, 
       after_sales_type, amount, apply_reason, status, current_handler, deadline, 
       warning_level, responsible_person, audit_remark)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertEvidence = db.prepare(`
      INSERT INTO after_sales_evidences (order_id, evidence_type, evidence_content, uploader)
      VALUES (?, ?, ?, ?)
    `);

    const insertMaterial = db.prepare(`
      INSERT INTO after_sales_materials (order_id, material_type, material_name, is_provided, missing_reason)
      VALUES (?, ?, ?, ?, ?)
    `);

    const now = new Date();
    const orders = [
      {
        order_no: 'AS20260601001',
        live_room_name: '优选好物直播间',
        product_name: '高端护肤套装',
        sku_info: '滋润型 50ml+30ml',
        customer_name: '刘女士',
        customer_phone: '13800138001',
        after_sales_type: 'refund',
        amount: 299.00,
        apply_reason: '使用后皮肤过敏，要求退款',
        status: 'pending_receipt',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000).toISOString(),
        warning_level: 'urgent',
        responsible_person: '张登记',
        audit_remark: '客户情绪激动，请优先处理'
      },
      {
        order_no: 'AS20260601002',
        live_room_name: '美食探店直播间',
        product_name: '进口牛排礼盒',
        sku_info: '200g*5片',
        customer_name: '陈先生',
        customer_phone: '13800138002',
        after_sales_type: 'exchange',
        amount: 358.00,
        apply_reason: '收到时包装破损，部分变质',
        status: 'processing',
        current_handler: 'supervisor',
        deadline: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString(),
        warning_level: 'normal',
        responsible_person: '李主管',
        audit_remark: '已联系仓库核实中'
      },
      {
        order_no: 'AS20260601003',
        live_room_name: '数码达人直播间',
        product_name: '无线蓝牙耳机',
        sku_info: '黑色 旗舰版',
        customer_name: '周先生',
        customer_phone: '13800138003',
        after_sales_type: 'refund',
        amount: 499.00,
        apply_reason: '音质差，与描述不符',
        status: 'pending_receipt',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        warning_level: 'normal',
        responsible_person: '张登记',
        audit_remark: null
      },
      {
        order_no: 'AS20260601004',
        live_room_name: '优选好物直播间',
        product_name: '保温杯',
        sku_info: '500ml 粉色',
        customer_name: '吴女士',
        customer_phone: '13800138004',
        after_sales_type: 'return',
        amount: 128.00,
        apply_reason: '不喜欢，七天无理由',
        status: 'exception_return',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        warning_level: 'overdue',
        responsible_person: '张登记',
        audit_remark: '客服回访证据缺失，已退回补正'
      },
      {
        order_no: 'AS20260601005',
        live_room_name: '亲子乐园直播间',
        product_name: '儿童积木套装',
        sku_info: '200粒 木质',
        customer_name: '郑女士',
        customer_phone: '13800138005',
        after_sales_type: 'refund',
        amount: 168.00,
        apply_reason: '零件缺失，孩子无法拼装',
        status: 'completed',
        current_handler: 'archived',
        deadline: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString(),
        warning_level: 'normal',
        responsible_person: '王总监',
        audit_remark: '已完成退款，客户满意'
      },
      {
        order_no: 'AS20260601006',
        live_room_name: '美妆小课堂直播间',
        product_name: '口红礼盒',
        sku_info: '3色套装',
        customer_name: '冯女士',
        customer_phone: '13800138006',
        after_sales_type: 'exchange',
        amount: 268.00,
        apply_reason: '其中一支断裂',
        status: 'pending_review',
        current_handler: 'reviewer',
        deadline: new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000).toISOString(),
        warning_level: 'urgent',
        responsible_person: '王总监',
        audit_remark: '主管已审核通过，待总监复核'
      },
      {
        order_no: 'AS20260601007',
        live_room_name: '美食探店直播间',
        product_name: '网红零食大礼包',
        sku_info: '混合口味 1kg',
        customer_name: '褚先生',
        customer_phone: '13800138007',
        after_sales_type: 'refund',
        amount: 89.90,
        apply_reason: '临期产品，还有一周过期',
        status: 'pending_receipt',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        warning_level: 'normal',
        responsible_person: '张登记',
        audit_remark: null
      },
      {
        order_no: 'AS20260601008',
        live_room_name: '数码达人直播间',
        product_name: '智能手表',
        sku_info: '银色 运动版',
        customer_name: '卫先生',
        customer_phone: '13800138008',
        after_sales_type: 'repair',
        amount: 50.00,
        apply_reason: '屏幕进灰，影响使用',
        status: 'processing',
        current_handler: 'supervisor',
        deadline: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        warning_level: 'overdue',
        responsible_person: '李主管',
        audit_remark: '已送修，等待厂家回复'
      },
      {
        order_no: 'AS20260601009',
        live_room_name: '优选好物直播间',
        product_name: '洗衣液',
        sku_info: '3L 薰衣草香',
        customer_name: '蒋女士',
        customer_phone: '13800138009',
        after_sales_type: 'refund',
        amount: 45.00,
        apply_reason: '漏液，包装破损',
        status: 'exception_return',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000).toISOString(),
        warning_level: 'normal',
        responsible_person: '张登记',
        audit_remark: '缺少仓库核实照片，退回补正'
      },
      {
        order_no: 'AS20260601010',
        live_room_name: '亲子乐园直播间',
        product_name: '早教机',
        sku_info: 'WiFi版 粉色',
        customer_name: '沈女士',
        customer_phone: '13800138010',
        after_sales_type: 'return',
        amount: 299.00,
        apply_reason: '孩子不感兴趣，想退',
        status: 'completed',
        current_handler: 'archived',
        deadline: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
        warning_level: 'normal',
        responsible_person: '王总监',
        audit_remark: '已收货退款完成'
      },
    ];

    orders.forEach((order, index) => {
      const result = insertOrder.run(
        order.order_no, order.live_room_name, order.product_name, order.sku_info,
        order.customer_name, order.customer_phone, order.after_sales_type,
        order.amount, order.apply_reason, order.status, order.current_handler,
        order.deadline, order.warning_level, order.responsible_person, order.audit_remark
      );

      const orderId = result.lastInsertRowid;

      if (index === 0) {
        insertEvidence.run(orderId, 'refund_evidence', '退款申请单已提交', 'live_ops');
        insertEvidence.run(orderId, 'warehouse_verify', '', '');
        insertEvidence.run(orderId, 'customer_visit', '', '');
        insertMaterial.run(orderId, 'required', '客服回访录音', 0, '直播运营未提交回访证据');
        insertMaterial.run(orderId, 'required', '商品问题照片', 1, '');
        insertMaterial.run(orderId, 'required', '退款凭证', 1, '');
      } else if (index === 3) {
        insertEvidence.run(orderId, 'refund_evidence', '退款申请单已提交', 'live_ops');
        insertEvidence.run(orderId, 'warehouse_verify', '仓库核实包装完好', 'warehouse');
        insertEvidence.run(orderId, 'customer_visit', '', '');
        insertMaterial.run(orderId, 'required', '客服回访证据', 0, '客户电话无人接听，回访未完成');
        insertMaterial.run(orderId, 'required', '退货物流单', 1, '');
      } else if (index === 8) {
        insertEvidence.run(orderId, 'refund_evidence', '退款申请单已提交', 'live_ops');
        insertEvidence.run(orderId, 'warehouse_verify', '', '');
        insertEvidence.run(orderId, 'customer_visit', '客服已回访确认漏液', 'customer_service');
        insertMaterial.run(orderId, 'required', '仓库核实照片', 0, '仓库尚未反馈核实照片');
        insertMaterial.run(orderId, 'required', '漏液照片', 1, '');
      } else {
        insertEvidence.run(orderId, 'refund_evidence', '退款申请单已提交', 'live_ops');
        insertEvidence.run(orderId, 'warehouse_verify', '仓库已核实', 'warehouse');
        insertEvidence.run(orderId, 'customer_visit', '客服回访完成，客户确认问题', 'customer_service');
        insertMaterial.run(orderId, 'required', '售后申请单', 1, '');
        insertMaterial.run(orderId, 'required', '商品问题照片', 1, '');
        insertMaterial.run(orderId, 'optional', '其他补充材料', 0, '');
      }
    });

    console.log('售后处理单数据初始化完成，共10条');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  initDatabase();
  seedData();
  console.log('数据库初始化完成！');
}

export default { initDatabase, seedData };
