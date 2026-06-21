const { initDatabase, queryOne, query, run, transaction } = require('./db/database');

async function seed() {
  await initDatabase();

  const result = queryOne('SELECT COUNT(*) as count FROM users');
  const userCount = result ? result.count : 0;

  if (userCount > 0) {
    console.log('数据库已存在数据，跳过 seed');
    return;
  }

  const insertUserSql = `
    INSERT INTO users (username, password, role, name)
    VALUES (?, ?, ?, ?)
  `;

  const users = [
    { username: 'operator1', password: '123456', role: '运营专员', name: '张运营' },
    { username: 'warehouse1', password: '123456', role: '仓配主管', name: '李仓配' },
    { username: 'store1', password: '123456', role: '店铺负责人', name: '王店铺' },
  ];

  users.forEach(u => {
    run(insertUserSql, [u.username, u.password, u.role, u.name]);
  });

  console.log('用户数据已插入');

  const insertOrderSql = `
    INSERT INTO orders (
      order_no, sku, product_name, quantity, amount,
      destination_country, tracking_no, status, record_type,
      evidence, exception_reason, remark, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const insertLogSql = `
    INSERT INTO operation_logs (
      order_id, order_no, operation_type, from_status, to_status,
      operator, operator_role, evidence, exception_reason, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const orders = [
    {
      order_no: 'CB20250601001',
      sku: 'SKU-001',
      product_name: '无线蓝牙耳机',
      quantity: 50,
      amount: 12500.00,
      destination_country: '美国',
      tracking_no: 'UPS1Z999AA1234567890',
      status: '签收完成',
      record_type: '正常',
      evidence: '签收单扫描件_001.pdf',
      exception_reason: null,
      remark: '正常签收，无异常',
      created_by: '张运营',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', role: '运营专员', evidence: '报关单.pdf', exception: null, remark: '首次登记跨境订单' },
        { type: '过程核验', from: '待签收', to: '待签收', op: '李仓配', role: '仓配主管', evidence: '物流轨迹截图.png', exception: null, remark: '物流正常，待签收' },
        { type: '复核归档', from: '待签收', to: '签收完成', op: '王店铺', role: '店铺负责人', evidence: '签收单扫描件_001.pdf', exception: null, remark: '确认签收，归档完成' },
      ]
    },
    {
      order_no: 'CB20250602002',
      sku: 'SKU-023',
      product_name: '智能手表 Pro',
      quantity: 30,
      amount: 29700.00,
      destination_country: '德国',
      tracking_no: 'DHL0034567890123',
      status: '异常回传',
      record_type: '缺材料',
      evidence: '部分签收证明.jpg',
      exception_reason: '缺少原产地证明文件，海关清关受阻',
      remark: '待补充材料后重新申报',
      created_by: '张运营',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', role: '运营专员', evidence: '报关单.pdf', exception: null, remark: '首次登记跨境订单' },
        { type: '过程核验', from: '待签收', to: '异常回传', op: '李仓配', role: '仓配主管', evidence: '海关扣留通知.pdf', exception: '缺少原产地证明文件，海关清关受阻', remark: '清关异常，回传待处理' },
      ]
    },
    {
      order_no: 'CB20250528003',
      sku: 'SKU-045',
      product_name: '便携式充电宝',
      quantity: 100,
      amount: 8500.00,
      destination_country: '日本',
      tracking_no: 'JP1234567890',
      status: '异常回传',
      record_type: '逾期',
      evidence: '物流延误通知.png',
      exception_reason: '物流配送逾期超过7天，客户投诉风险高',
      remark: '库存同步逾期，已影响订单办理',
      created_by: '张运营',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', role: '运营专员', evidence: '发货单.pdf', exception: null, remark: '登记发货' },
        { type: '过程核验', from: '待签收', to: '异常回传', op: '李仓配', role: '仓配主管', evidence: '物流延误通知.png', exception: '物流配送逾期超过7天，客户投诉风险高', remark: '配送超时，标记逾期' },
      ]
    },
    {
      order_no: 'CB20250603004',
      sku: 'SKU-078',
      product_name: '无线充电器',
      quantity: 200,
      amount: 6000.00,
      destination_country: '英国',
      tracking_no: 'UK9876543210',
      status: '待签收',
      record_type: '退回补正',
      evidence: '退回通知.pdf',
      exception_reason: '产品认证信息不完整，需补充CE认证资料',
      remark: '已退回补正，待重新提交',
      created_by: '张运营',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', role: '运营专员', evidence: '申报资料.pdf', exception: null, remark: '首次提交' },
        { type: '过程核验', from: '待签收', to: '异常回传', op: '李仓配', role: '仓配主管', evidence: '审核不通过通知.pdf', exception: '产品认证信息不完整', remark: '审核不通过' },
        { type: '复核归档', from: '异常回传', to: '待签收', op: '王店铺', role: '店铺负责人', evidence: '补正申请.pdf', exception: null, remark: '退回补正，待重新提交' },
      ]
    },
    {
      order_no: 'CB20250605005',
      sku: 'SKU-099',
      product_name: '蓝牙音箱 Mini',
      quantity: 80,
      amount: 7200.00,
      destination_country: '加拿大',
      tracking_no: 'CA5678901234',
      status: '异常回传',
      record_type: '状态冲突',
      evidence: '状态冲突截图.png',
      exception_reason: '物流显示已签收但系统未同步，两端状态不一致',
      remark: '需人工核实真实签收状态',
      created_by: '张运营',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', role: '运营专员', evidence: '发货凭证.jpg', exception: null, remark: '登记发货' },
        { type: '过程核验', from: '待签收', to: '异常回传', op: '李仓配', role: '仓配主管', evidence: '状态冲突截图.png', exception: '物流显示已签收但系统未同步，两端状态不一致', remark: '状态冲突，需核实' },
      ]
    },
    {
      order_no: 'CB20250606006',
      sku: 'SKU-112',
      product_name: 'USB-C 数据线 套装',
      quantity: 500,
      amount: 4500.00,
      destination_country: '澳大利亚',
      tracking_no: 'AU1122334455',
      status: '待签收',
      record_type: '正常',
      evidence: null,
      exception_reason: null,
      remark: '运输中，预计3天后到达',
      created_by: '张运营',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', role: '运营专员', evidence: '发货单.pdf', exception: null, remark: '正常登记发货' },
      ]
    },
  ];

  orders.forEach(order => {
    const info = run(insertOrderSql, [
      order.order_no, order.sku, order.product_name, order.quantity, order.amount,
      order.destination_country, order.tracking_no, order.status, order.record_type,
      order.evidence, order.exception_reason, order.remark, order.created_by
    ]);
    const orderId = info.lastInsertRowid;

    order.logs.forEach(log => {
      run(insertLogSql, [
        orderId, order.order_no, log.type, log.from, log.to,
        log.op, log.role, log.evidence, log.exception, log.remark
      ]);
    });
  });

  console.log('订单数据已插入');

  const insertAppealSql = `
    INSERT INTO appeals (
      order_id, order_no, status, reason, evidence,
      submitter, handler, reject_reason, correction_content, resubmit_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const insertAppealLogSql = `
    INSERT INTO appeal_logs (
      appeal_id, order_id, action, operator, operator_role, remark
    ) VALUES (?, ?, ?, ?, ?, ?)
  `;

  const appeals = [
    {
      order_no: 'CB20250602002',
      status: '受理中',
      reason: '已补充原产地证明文件，申请重新清关',
      evidence: '原产地证明_补正.pdf',
      submitter: '张运营',
      handler: '李仓配',
      reject_reason: null,
      correction_content: null,
      resubmit_count: 1,
      logs: [
        { action: '提交申诉', op: '张运营', role: '运营专员', remark: '补充材料后提交申诉' },
        { action: '受理申诉', op: '李仓配', role: '仓配主管', remark: '材料已收到，受理中' },
      ]
    },
    {
      order_no: 'CB20250528003',
      status: '驳回补正',
      reason: '物流延误属不可抗力，申请免除逾期处罚',
      evidence: '天气灾害报告.pdf',
      submitter: '张运营',
      handler: '王店铺',
      reject_reason: '证据不足，需提供物流服务商官方延误证明',
      correction_content: null,
      resubmit_count: 0,
      logs: [
        { action: '提交申诉', op: '张运营', role: '运营专员', remark: '逾期申诉首次提交' },
        { action: '受理申诉', op: '李仓配', role: '仓配主管', remark: '已受理，转店铺负责人审批' },
        { action: '驳回补正', op: '王店铺', role: '店铺负责人', remark: '证据不充分，需补充官方证明' },
      ]
    },
  ];

  const orderIdMap = {};
  const allOrders = query('SELECT id, order_no FROM orders');
  allOrders.forEach(o => {
    orderIdMap[o.order_no] = o.id;
  });

  appeals.forEach(appeal => {
    const orderId = orderIdMap[appeal.order_no];
    const info = run(insertAppealSql, [
      orderId, appeal.order_no, appeal.status, appeal.reason, appeal.evidence,
      appeal.submitter, appeal.handler, appeal.reject_reason,
      appeal.correction_content, appeal.resubmit_count
    ]);
    const appealId = info.lastInsertRowid;

    appeal.logs.forEach(log => {
      run(insertAppealLogSql, [
        appealId, orderId, log.action, log.op, log.role, log.remark
      ]);
    });
  });

  console.log('申诉数据已插入');
  console.log('Seed 完成！');
}

seed().catch(err => {
  console.error('Seed 失败:', err.message);
  console.error(err.stack);
  process.exit(1);
});
