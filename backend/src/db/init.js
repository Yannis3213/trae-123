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
       warning_level, responsible_person, audit_remark, version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertEvidence = db.prepare(`
      INSERT INTO after_sales_evidences (order_id, evidence_type, evidence_content, uploader)
      VALUES (?, ?, ?, ?)
    `);

    const insertMaterial = db.prepare(`
      INSERT INTO after_sales_materials (order_id, material_type, material_name, is_provided, missing_reason)
      VALUES (?, ?, ?, ?, ?)
    `);

    const insertAuditLog = db.prepare(`
      INSERT INTO after_sales_audit_logs 
      (order_id, action, operator, operator_role, remark, old_status, new_status, version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = new Date();
    const hours = 60 * 60 * 1000;
    const days = 24 * hours;

    const orders = [
      {
        order_no: 'ME2026062001',
        live_room_name: '优选好物直播间',
        product_name: '高端护肤套装',
        sku_info: '滋润型 50ml+30ml',
        customer_name: '刘女士',
        customer_phone: '13800138001',
        after_sales_type: 'refund',
        amount: 299.00,
        apply_reason: '使用后皮肤过敏，要求全额退款，已上传红疹照片',
        status: 'pending_receipt',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() - 6 * hours).toISOString(),
        warning_level: 'overdue',
        responsible_person: '赵运营',
        version: 1,
        audit_remark: '【待签收】客户情绪激动，2小时内打了3次400电话，收到后立即处理，优先联系客户确认过敏情况',
        missingCustomer: true
      },
      {
        order_no: 'ME2026062002',
        live_room_name: '优选好物直播间',
        product_name: '保温杯',
        sku_info: '500ml 粉色',
        customer_name: '吴女士',
        customer_phone: '13800138004',
        after_sales_type: 'return',
        amount: 128.00,
        apply_reason: '不喜欢，申请七天无理由退货',
        status: 'exception_return',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() - 2 * days).toISOString(),
        warning_level: 'overdue',
        responsible_person: '赵运营',
        version: 3,
        audit_remark: '【异常回传v3】选品负责人退回：缺少客服回访证据（客户电话无人接听已达3次，回访未完成）；需补充客户签字的退货确认单；请补正后重新提交',
        returned: true,
        missingCustomer: true,
        customMissingReason: '客户电话无人接听已达3次，回访未完成|客户尚未回传签字确认单'
      },
      {
        order_no: 'ME2026062003',
        live_room_name: '优选好物直播间',
        product_name: '洗衣液',
        sku_info: '3L 薰衣草香',
        customer_name: '蒋女士',
        customer_phone: '13800138009',
        after_sales_type: 'refund',
        amount: 45.00,
        apply_reason: '收到时漏液，包装箱有明显污渍',
        status: 'exception_return',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() + 4 * days).toISOString(),
        warning_level: 'normal',
        responsible_person: '赵运营',
        version: 3,
        audit_remark: '【异常回传v3】选品负责人退回：缺少仓库核实照片（仓库尚未反馈开箱视频和破损照片），需要补充入库检验记录和快递破损证明',
        returned: true,
        missingWarehouse: true,
        customMissingReason: '仓库尚未反馈开箱视频和破损照片|缺少入库检验记录和快递破损证明'
      },
      {
        order_no: 'ME2026062004',
        live_room_name: '数码达人直播间',
        product_name: '无线蓝牙耳机',
        sku_info: '黑色 旗舰版',
        customer_name: '周先生',
        customer_phone: '13800138003',
        after_sales_type: 'refund',
        amount: 499.00,
        apply_reason: '音质与描述不符，降噪功能几乎无效',
        status: 'pending_receipt',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() + 1 * days).toISOString(),
        warning_level: 'urgent',
        responsible_person: '赵运营',
        version: 1,
        audit_remark: '【待签收v1】直播间弹幕有人反馈同款问题，需尽快核实，避免舆情扩散；补充对比测试录音后提交审核',
        missingWarehouse: true
      },
      {
        order_no: 'ME2026062005',
        live_room_name: '美食探店直播间',
        product_name: '网红零食大礼包',
        sku_info: '混合口味 1kg',
        customer_name: '褚先生',
        customer_phone: '13800138007',
        after_sales_type: 'refund',
        amount: 89.90,
        apply_reason: '临期产品，距离保质期还有7天，页面未标注',
        status: 'pending_receipt',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() + 5 * days).toISOString(),
        warning_level: 'normal',
        responsible_person: '赵运营',
        version: 1,
        audit_remark: '【待签收v1】直播间选品标注保质期6个月，实际发货批次不符，需供应商提供批次证明后确认责任方'
      },
      {
        order_no: 'ME2026062006',
        live_room_name: '美妆小课堂直播间',
        product_name: '口红礼盒',
        sku_info: '3色套装',
        customer_name: '冯女士',
        customer_phone: '13800138006',
        after_sales_type: 'exchange',
        amount: 268.00,
        apply_reason: '其中一支膏体断裂，需换货',
        status: 'pending_receipt',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() + 12 * hours).toISOString(),
        warning_level: 'urgent',
        responsible_person: '赵运营',
        version: 1,
        audit_remark: '【待签收v1】客户要求今日内发出新货，否则要求全额退款+平台投诉，快递签收后立即联系仓库发新品',
        missingCustomer: true
      },
      {
        order_no: 'ME2026062007',
        live_room_name: '亲子乐园直播间',
        product_name: '儿童积木套装',
        sku_info: '200粒 木质',
        customer_name: '郑女士',
        customer_phone: '13800138005',
        after_sales_type: 'refund',
        amount: 168.00,
        apply_reason: '零件缺失，缺少说明书和6块核心积木',
        status: 'pending_receipt',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() + 3 * days).toISOString(),
        warning_level: 'normal',
        responsible_person: '赵运营',
        version: 3,
        audit_remark: '【并发冲突样例v3】当前为第3个版本（两人同时操作过）：直播运营刚补充了缺件照片，选品负责人同时更新了供应商反馈，演示若客户端版本号v1/v2提交将触发409冲突',
        missingRefund: true
      },
      {
        order_no: 'ME2026062008',
        live_room_name: '美食探店直播间',
        product_name: '进口牛排礼盒',
        sku_info: '200g*5片',
        customer_name: '陈先生',
        customer_phone: '13800138002',
        after_sales_type: 'exchange',
        amount: 358.00,
        apply_reason: '收到时冰袋已化，部分牛排已变质发臭',
        status: 'processing',
        current_handler: 'supervisor',
        deadline: new Date(now.getTime() - 5 * hours).toISOString(),
        warning_level: 'overdue',
        responsible_person: '钱选品',
        version: 2,
        audit_remark: '【处理中v2】直播运营已签收：已联系仓库核实冷链包装破损情况，快递方确认途中延误12小时；等供应商回复补发方案后通过审核',
        processing: true,
        missingCustomer: true
      },
      {
        order_no: 'ME2026062009',
        live_room_name: '数码达人直播间',
        product_name: '智能手表',
        sku_info: '银色 运动版',
        customer_name: '卫先生',
        customer_phone: '13800138008',
        after_sales_type: 'repair',
        amount: 50.00,
        apply_reason: '屏幕进灰，影响显示，已购买延保',
        status: 'processing',
        current_handler: 'supervisor',
        deadline: new Date(now.getTime() - 3 * days).toISOString(),
        warning_level: 'overdue',
        responsible_person: '钱选品',
        version: 2,
        audit_remark: '【处理中v2】直播运营签收：已送修厂家，厂家反馈零件缺货，预计还要7天；客户要求提供备用机，已协调',
        processing: true
      },
      {
        order_no: 'ME2026062010',
        live_room_name: '美妆小课堂直播间',
        product_name: '粉底液',
        sku_info: '自然色 30ml',
        customer_name: '许女士',
        customer_phone: '13800138011',
        after_sales_type: 'refund',
        amount: 198.00,
        apply_reason: '色号与直播间展示差异太大，上脸后严重过敏',
        status: 'processing',
        current_handler: 'supervisor',
        deadline: new Date(now.getTime() + 1 * days).toISOString(),
        warning_level: 'urgent',
        responsible_person: '钱选品',
        version: 2,
        audit_remark: '【处理中v2】直播运营签收：客户提供了过敏诊断证明，品牌方要求先做第三方检测，已联系沟通；需尽快给出处理方案',
        processing: true
      },
      {
        order_no: 'ME2026062011',
        live_room_name: '优选好物直播间',
        product_name: '扫地机器人',
        sku_info: '旗舰款 自动集尘',
        customer_name: '何先生',
        customer_phone: '13800138012',
        after_sales_type: 'exchange',
        amount: 2499.00,
        apply_reason: '充电底座接触不良，多次充不上电',
        status: 'processing',
        current_handler: 'supervisor',
        deadline: new Date(now.getTime() + 2 * days).toISOString(),
        warning_level: 'normal',
        responsible_person: '钱选品',
        version: 2,
        audit_remark: '【处理中v2】直播运营签收：技术部门远程排查确认硬件故障，同意换货；已通知客户返回旧机器，新机器已发出',
        processing: true
      },
      {
        order_no: 'ME2026062012',
        live_room_name: '亲子乐园直播间',
        product_name: '早教机',
        sku_info: 'WiFi版 粉色',
        customer_name: '沈女士',
        customer_phone: '13800138010',
        after_sales_type: 'return',
        amount: 299.00,
        apply_reason: '孩子不感兴趣，已申请七天无理由',
        status: 'pending_receipt',
        current_handler: 'supervisor',
        deadline: new Date(now.getTime() - 12 * hours).toISOString(),
        warning_level: 'overdue',
        responsible_person: '钱选品',
        version: 2,
        audit_remark: '【待主管签收v2】直播运营已签收：退货商品已收到，外观完好配件齐全；等主管确认无误后推进到复核环节',
        supervisorReceipt: true,
        missingCustomer: true
      },
      {
        order_no: 'ME2026062013',
        live_room_name: '美妆小课堂直播间',
        product_name: '口红礼盒',
        sku_info: '正红色+豆沙色',
        customer_name: '韩女士',
        customer_phone: '13800138013',
        after_sales_type: 'refund',
        amount: 268.00,
        apply_reason: '口红外壳有划痕，膏体有气泡，疑为二手',
        status: 'pending_review',
        current_handler: 'reviewer',
        deadline: new Date(now.getTime() + 6 * hours).toISOString(),
        warning_level: 'urgent',
        responsible_person: '孙总监',
        version: 3,
        audit_remark: '【待复核v3】选品负责人审核通过：客户提供了完整开箱视频，确认为出厂瑕疵；建议全额退款+补偿50元无门槛券；客户表示不接受优惠券，要求额外赔偿精神损失费',
        pendingReview: true
      },
      {
        order_no: 'ME2026062014',
        live_room_name: '优选好物直播间',
        product_name: '空气炸锅',
        sku_info: '5L 可视款',
        customer_name: '吕先生',
        customer_phone: '13800138014',
        after_sales_type: 'refund',
        amount: 399.00,
        apply_reason: '加热不均匀，烤焦食物，与宣传不符',
        status: 'pending_review',
        current_handler: 'reviewer',
        deadline: new Date(now.getTime() + 2 * days).toISOString(),
        warning_level: 'normal',
        responsible_person: '孙总监',
        version: 3,
        audit_remark: '【待复核v3】选品负责人审核通过：客户对比实验视频已核实，确有烤焦现象；同意全额退款，建议产品部重新测试后再上架',
        pendingReview: true
      },
      {
        order_no: 'ME2026062015',
        live_room_name: '亲子乐园直播间',
        product_name: '儿童积木套装',
        sku_info: '500粒 木质+ABS',
        customer_name: '施女士',
        customer_phone: '13800138015',
        after_sales_type: 'exchange',
        amount: 398.00,
        apply_reason: '积木有毛刺，划伤孩子手指',
        status: 'pending_review',
        current_handler: 'reviewer',
        deadline: new Date(now.getTime() - 1 * days).toISOString(),
        warning_level: 'overdue',
        responsible_person: '孙总监',
        version: 6,
        audit_remark: '【高并发冲突样例v6】【紧急】客户已向12315投诉，务必今天处理完毕；经多轮协商：运营(v1→v2)→主管签收(v2→v3)→主管退回补医药费(v3→v4)→重提(v4→v5)→主管再次通过(v5→v6)，客户端若拿旧版本v4提交将直接409冲突',
        pendingReview: true,
        highVersion: true,
        customMissingReasonForPending: '客户尚未提交医院正式发票'
      },
      {
        order_no: 'ME2026062016',
        live_room_name: '数码达人直播间',
        product_name: '无线蓝牙耳机',
        sku_info: '白色 标准版',
        customer_name: '张先生',
        customer_phone: '13800138016',
        after_sales_type: 'refund',
        amount: 299.00,
        apply_reason: '连接断断续续，通话时对方听不清',
        status: 'completed',
        current_handler: 'archived',
        deadline: new Date(now.getTime() - 5 * days).toISOString(),
        warning_level: 'normal',
        responsible_person: '孙总监',
        version: 4,
        audit_remark: '【已归档v4】总监复核：全额退款299元已到账，客户反馈满意；完整证据链：测试视频、客服记录、退款凭证全部齐全；案例归档，供后续选品参考',
        completed: true
      },
      {
        order_no: 'ME2026062017',
        live_room_name: '优选好物直播间',
        product_name: '净水器滤芯',
        sku_info: '3支装 通用款',
        customer_name: '孔先生',
        customer_phone: '13800138017',
        after_sales_type: 'refund',
        amount: 159.00,
        apply_reason: '型号不匹配，无法安装',
        status: 'completed',
        current_handler: 'archived',
        deadline: new Date(now.getTime() - 4 * days).toISOString(),
        warning_level: 'normal',
        responsible_person: '孙总监',
        version: 4,
        audit_remark: '【已归档v4】总监复核：已完成退货退款，商品原路退回，货款原路返还；直播间详情页型号参数已更新加粗标注',
        completed: true
      },
      {
        order_no: 'ME2026062018',
        live_room_name: '美食探店直播间',
        product_name: '坚果礼盒',
        sku_info: '混合坚果 1.5kg',
        customer_name: '曹女士',
        customer_phone: '13800138018',
        after_sales_type: 'refund',
        amount: 128.00,
        apply_reason: '打开后发现有哈喇味，疑似变质',
        status: 'pending_receipt',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() + 4 * days).toISOString(),
        warning_level: 'normal',
        responsible_person: '赵运营',
        version: 1,
        audit_remark: '【待签收v1】食品安全问题，立即处理；需要先送第三方质检机构检测，确认是否变质；客户拒绝先寄回样品，需协调',
        allEvidenceMissing: true
      },
      {
        order_no: 'ME2026062019',
        live_room_name: '美妆小课堂直播间',
        product_name: '精华液',
        sku_info: '30ml 抗老款',
        customer_name: '严女士',
        customer_phone: '13800138019',
        after_sales_type: 'exchange',
        amount: 598.00,
        apply_reason: '瓶身有裂纹，有液体渗漏',
        status: 'processing',
        current_handler: 'supervisor',
        deadline: new Date(now.getTime() + 3 * days).toISOString(),
        warning_level: 'normal',
        responsible_person: '钱选品',
        version: 2,
        audit_remark: '【处理中v2】直播运营签收：渗漏照片核实，同意换货；新货已发出顺丰特快；快递单号已同步客户',
        processing: true,
        allEvidenceMissing: true
      },
      {
        order_no: 'ME2026062020',
        live_room_name: '亲子乐园直播间',
        product_name: '儿童滑板车',
        sku_info: '可折叠 闪光轮',
        customer_name: '华先生',
        customer_phone: '13800138020',
        after_sales_type: 'refund',
        amount: 258.00,
        apply_reason: '螺丝松动，孩子骑行时摔倒擦伤膝盖',
        status: 'pending_review',
        current_handler: 'reviewer',
        deadline: new Date(now.getTime() + 8 * hours).toISOString(),
        warning_level: 'urgent',
        responsible_person: '孙总监',
        version: 3,
        audit_remark: '【安全问题待复核v3】选品负责人审核：螺丝松动确认为出厂装配问题，同意全额退款；客户要求赔偿医药费及营养费3000元，需总监立即决策',
        pendingReview: true,
        customMissingReasonForPending: '客户尚未提交医院正式发票'
      },
      {
        order_no: 'ME2026062021',
        live_room_name: '数码达人直播间',
        product_name: '机械键盘',
        sku_info: '87键 青轴 RGB',
        customer_name: '秦先生',
        customer_phone: '13800138021',
        after_sales_type: 'refund',
        amount: 459.00,
        apply_reason: '【证据缺口样例】3种证据全部未上传',
        status: 'pending_receipt',
        current_handler: 'registrar',
        deadline: new Date(now.getTime() + 2 * days).toISOString(),
        warning_level: 'urgent',
        responsible_person: '赵运营',
        version: 1,
        audit_remark: '【证据缺口样例v1】【退款凭证缺口】【仓库核实缺口】【客服回访缺口】3种证据全部未上传，所有必填材料均缺失；点击首页证据摘要的任意卡片跳转到此单据，需完整补充后才能推进',
        allEvidenceMissing: true,
        missingCustomer: true,
        missingWarehouse: true,
        missingRefund: true
      }
    ];

    orders.forEach((order, index) => {
      const result = insertOrder.run(
        order.order_no, order.live_room_name, order.product_name, order.sku_info,
        order.customer_name, order.customer_phone, order.after_sales_type,
        order.amount, order.apply_reason, order.status, order.current_handler,
        order.deadline, order.warning_level, order.responsible_person, order.audit_remark,
        order.version
      );

      const orderId = result.lastInsertRowid;
      const isMissingCustomerVisit = order.missingCustomer || order.allEvidenceMissing;
      const isMissingWarehouse = order.missingWarehouse || order.allEvidenceMissing;
      const isMissingRefund = order.missingRefund || order.allEvidenceMissing;

      insertEvidence.run(
        orderId, 'refund_evidence',
        isMissingRefund ? '' : '退款申请单已签字确认，退款金额¥' + order.amount.toFixed(2) + '，原路返回至支付账户',
        isMissingRefund ? '' : '赵运营'
      );

      insertEvidence.run(
        orderId, 'warehouse_verify',
        isMissingWarehouse ? '' : '仓库已核实：商品已入库检验，已拍照留档，问题属实（包装破损/质量缺陷/描述不符）',
        isMissingWarehouse ? '' : '仓库管理员王师傅'
      );

      insertEvidence.run(
        orderId, 'customer_visit',
        isMissingCustomerVisit ? '' : '客服已完成电话回访，客户确认售后问题属实，同意当前处理方案，无其他附加诉求',
        isMissingCustomerVisit ? '' : '客服小李'
      );

      if (index === 1) {
        insertMaterial.run(orderId, 'required', '售后退款申请单', 1, '');
        insertMaterial.run(orderId, 'required', '客服回访证据', 0, '客户电话无人接听已达3次，回访未完成');
        insertMaterial.run(orderId, 'required', '客户签字退货确认单', 0, '客户尚未回传签字确认单');
        insertMaterial.run(orderId, 'required', '退货物流单', 1, '');
        insertMaterial.run(orderId, 'optional', '其他补充说明', 0, '');
      } else if (index === 2) {
        insertMaterial.run(orderId, 'required', '售后退款申请单', 1, '');
        insertMaterial.run(orderId, 'required', '仓库核实照片', 0, '仓库尚未反馈开箱视频和破损照片');
        insertMaterial.run(orderId, 'required', '快递破损证明', 0, '缺少快递员签字的破损证明');
        insertMaterial.run(orderId, 'required', '漏液照片', 1, '');
        insertMaterial.run(orderId, 'required', '客服回访记录', 1, '');
      } else if (index === 0) {
        insertMaterial.run(orderId, 'required', '客服回访录音', 0, '直播运营未提交回访证据，客户情绪激动需重点跟进');
        insertMaterial.run(orderId, 'required', '商品问题照片', 1, '');
        insertMaterial.run(orderId, 'required', '退款凭证', 1, '');
      } else if (index === 5) {
        insertMaterial.run(orderId, 'required', '售后申请单', 1, '');
        insertMaterial.run(orderId, 'required', '客服回访证据', 0, '客服尚未联系客户进行回访');
        insertMaterial.run(orderId, 'required', '破损商品照片', 1, '');
      } else if (index === 7) {
        insertMaterial.run(orderId, 'required', '售后申请单', 1, '');
        insertMaterial.run(orderId, 'required', '客服回访证据', 0, '冷链问题需二次回访确认变质详情');
        insertMaterial.run(orderId, 'required', '仓库核实报告', 1, '');
        insertMaterial.run(orderId, 'required', '商品变质照片', 1, '');
      } else if (index === 3) {
        insertMaterial.run(orderId, 'required', '仓库核实照片', 0, '需补充仓库同批次检测报告');
        insertMaterial.run(orderId, 'required', '售后申请单', 1, '');
        insertMaterial.run(orderId, 'required', '客服回访记录', 1, '');
        insertMaterial.run(orderId, 'required', '对比测试录音', 0, '客户尚未提供音质对比测试材料');
      } else if (index === 11) {
        insertMaterial.run(orderId, 'required', '售后申请单', 1, '');
        insertMaterial.run(orderId, 'required', '客服回访证据', 0, '退货确认回访尚未完成');
        insertMaterial.run(orderId, 'required', '商品问题照片', 1, '');
      } else if (index === 14) {
        insertMaterial.run(orderId, 'required', '售后申请单', 1, '');
        insertMaterial.run(orderId, 'required', '客户伤情照片', 1, '');
        insertMaterial.run(orderId, 'required', '客服回访记录', 1, '');
        insertMaterial.run(orderId, 'required', '医药费凭证', 0, '客户尚未提交医院正式发票');
        insertMaterial.run(orderId, 'optional', '12315投诉记录', 1, '12315平台投诉编号：TS20260620015678');
      } else if (index === 19) {
        insertMaterial.run(orderId, 'required', '售后申请单', 1, '');
        insertMaterial.run(orderId, 'required', '客户伤情照片', 1, '膝盖擦伤照片已上传，共5张');
        insertMaterial.run(orderId, 'required', '客服回访记录', 1, '');
        insertMaterial.run(orderId, 'required', '医药费凭证', 0, '客户尚未提交正式发票，称下周一复诊后统一邮寄');
      } else if (index === 20) {
        insertMaterial.run(orderId, 'required', '售后申请单', 0, '客户尚未在退款申请单上签字');
        insertMaterial.run(orderId, 'required', '商品问题照片', 0, '尚未上传键盘质量问题对比照片');
        insertMaterial.run(orderId, 'required', '客服回访记录', 0, '客服尚未联系客户进行回访');
        insertMaterial.run(orderId, 'required', '仓库核实报告', 0, '仓库尚未对同款批次进行抽样检测');
        insertMaterial.run(orderId, 'required', '退款凭证', 0, '退款流程尚未启动');
      } else if (order.completed) {
        insertMaterial.run(orderId, 'required', '售后申请单', 1, '');
        insertMaterial.run(orderId, 'required', '商品问题照片', 1, '');
        insertMaterial.run(orderId, 'required', '客服回访记录', 1, '');
        insertMaterial.run(orderId, 'required', '退款凭证', 1, '');
        insertMaterial.run(orderId, 'optional', '其他补充材料', 0, '');
      } else {
        insertMaterial.run(orderId, 'required', '售后申请单', 1, '');
        insertMaterial.run(orderId, 'required', '商品问题照片', 1, '');
        insertMaterial.run(orderId, 'required', '客服回访记录', 1, '');
        insertMaterial.run(orderId, 'optional', '其他补充材料', 0, '');
      }

      if (order.completed) {
        insertAuditLog.run(
          orderId, '签收完成', '赵运营', 'live_ops',
          '【v1→v2】材料齐全，已签收，开始处理中',
          'pending_receipt', 'processing', 2
        );
        insertAuditLog.run(
          orderId, '签收完成', '钱选品', 'selector',
          '【v2→v3】审核通过，提交总监复核',
          'processing', 'pending_review', 3
        );
        insertAuditLog.run(
          orderId, '归档完成', '孙总监', 'director',
          '【v3→v4】' + order.audit_remark,
          'pending_review', 'completed', 4
        );
        } else if (order.returned) {
        insertAuditLog.run(
          orderId, '签收完成', '赵运营', 'live_ops',
          '【v1→v2】初始签收提交审核，材料已提交',
          'pending_receipt', 'processing', 2
        );
        insertAuditLog.run(
          orderId, '异常回传', '钱选品', 'selector',
          '【v2→v3】' + order.audit_remark,
          'processing', 'exception_return', 3
        );
      }

      if (order.processing) {
        insertAuditLog.run(
          orderId, '签收完成', '赵运营', 'live_ops',
          '【v1→v2】' + order.audit_remark,
          'pending_receipt', 'processing', 2
        );
      }

      if (order.supervisorReceipt) {
        insertAuditLog.run(
          orderId, '签收完成', '赵运营', 'live_ops',
          '【v1→v2】登记员已签收，退货商品已入库，提交主管确认',
          'pending_receipt', 'pending_receipt', 2
        );
      }

      if (order.pendingReview && !order.highVersion) {
        insertAuditLog.run(
          orderId, '签收完成', '赵运营', 'live_ops',
          '【v1→v2】登记员已签收，材料已核验齐全',
          'pending_receipt', 'processing', 2
        );
        insertAuditLog.run(
          orderId, '签收完成', '钱选品', 'selector',
          '【v2→v3】' + order.audit_remark,
          'processing', 'pending_review', 3
        );
      }

      if (order.highVersion) {
        insertAuditLog.run(
          orderId, '签收完成', '赵运营', 'live_ops',
          '【v1→v2】登记员已签收，客户伤情照片已上传',
          'pending_receipt', 'processing', 2
        );
        insertAuditLog.run(
          orderId, '签收完成', '钱选品', 'selector',
          '【v2→v3】主管初审通过，提交复核',
          'processing', 'pending_review', 3
        );
        insertAuditLog.run(
          orderId, '异常回传', '孙总监', 'reviewer',
          '【v3→v4】总监退回：缺少医药费正式发票，12315投诉需附截图补充说明',
          'pending_review', 'exception_return', 4
        );
        insertAuditLog.run(
          orderId, '补正后重新推进', '赵运营', 'live_ops',
          '【v4→v5】已补充12315投诉截图，医药费仍需客户提供',
          'exception_return', 'processing', 5
        );
        insertAuditLog.run(
          orderId, '签收完成', '钱选品', 'selector',
          '【v5→v6】主管再次审核，12315材料已补，医药费可后补，再次提交复核',
          'processing', 'pending_review', 6
        );
      }
    });

    console.log(`售后处理单数据初始化完成，共${orders.length}条`);
    console.log(`  - 直播运营待办(registrar): ${orders.filter(o => o.current_handler === 'registrar').length}条`);
    console.log(`  - 选品负责人待办(supervisor): ${orders.filter(o => o.current_handler === 'supervisor').length}条`);
    console.log(`  - 直播总监待办(reviewer): ${orders.filter(o => o.current_handler === 'reviewer').length}条`);
    console.log(`  - 已归档: ${orders.filter(o => o.current_handler === 'archived').length}条`);
    console.log(`  - 逾期预警: ${orders.filter(o => o.warning_level === 'overdue').length}条`);
    console.log(`  -  紧急预警: ${orders.filter(o => o.warning_level === 'urgent').length}条`);
    console.log(`  - 异常回传: ${orders.filter(o => o.status === 'exception_return').length}条`);
    console.log(`  - 证据缺口样例(3种全缺): ${orders.filter(o => o.allEvidenceMissing).length}条`);
    console.log(`  - 并发冲突样例(高version): ${orders.filter(o => o.highVersion || (o.status === 'pending_receipt' && o.version > 2)).length}条`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  initDatabase();
  seedData();
  console.log('数据库初始化完成！');
}

export default { initDatabase, seedData };
