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

  const userIdMap = {};
  users.forEach(u => {
    const info = run(insertUserSql, [u.username, u.password, u.role, u.name]);
    userIdMap[u.username] = info.lastInsertRowid;
  });

  console.log('用户数据已插入');

  const insertOrderSql = `
    INSERT INTO orders (
      order_no, sku, product_name, quantity, amount,
      destination_country, tracking_no, status, record_type,
      evidence, exception_reason, remark, created_by, created_by_id,
      verified_by, verified_by_id, reviewed_by, reviewed_by_id,
      verified_at, reviewed_at, audit_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const insertLogSql = `
    INSERT INTO operation_logs (
      order_id, order_no, operation_type, from_status, to_status,
      operator, operator_id, operator_role, evidence, exception_reason, remark,
      operation_stage, ip_address
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      created_by_id: userIdMap.operator1,
      verified_by: '李仓配',
      verified_by_id: userIdMap.warehouse1,
      reviewed_by: '王店铺',
      reviewed_by_id: userIdMap.store1,
      verified_at: '2025-06-01 14:30:00',
      reviewed_at: '2025-06-01 16:00:00',
      audit_status: '已审计',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: '报关单.pdf', exception: null, remark: '首次登记跨境订单', stage: '登记', ip: '192.168.1.101' },
        { type: '过程核验', from: '待签收', to: '待签收', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', evidence: '物流轨迹截图.png', exception: null, remark: '物流正常，待签收', stage: '核验', ip: '192.168.1.102' },
        { type: '复核归档', from: '待签收', to: '签收完成', op: '王店铺', op_id: userIdMap.store1, role: '店铺负责人', evidence: '签收单扫描件_001.pdf', exception: null, remark: '确认签收，归档完成', stage: '归档', ip: '192.168.1.103' },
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
      created_by_id: userIdMap.operator1,
      verified_by: '李仓配',
      verified_by_id: userIdMap.warehouse1,
      reviewed_by: null,
      reviewed_by_id: null,
      verified_at: '2025-06-02 10:00:00',
      reviewed_at: null,
      audit_status: '待审计',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: '报关单.pdf', exception: null, remark: '首次登记跨境订单', stage: '登记', ip: '192.168.1.101' },
        { type: '过程核验', from: '待签收', to: '异常回传', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', evidence: '海关扣留通知.pdf', exception: '缺少原产地证明文件，海关清关受阻', remark: '清关异常，回传待处理', stage: '核验', ip: '192.168.1.102' },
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
      created_by_id: userIdMap.operator1,
      verified_by: '李仓配',
      verified_by_id: userIdMap.warehouse1,
      reviewed_by: null,
      reviewed_by_id: null,
      verified_at: '2025-05-28 15:00:00',
      reviewed_at: null,
      audit_status: '待审计',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: '发货单.pdf', exception: null, remark: '登记发货', stage: '登记', ip: '192.168.1.101' },
        { type: '过程核验', from: '待签收', to: '异常回传', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', evidence: '物流延误通知.png', exception: '物流配送逾期超过7天，客户投诉风险高', remark: '配送超时，标记逾期', stage: '核验', ip: '192.168.1.102' },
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
      evidence: '退回通知.pdf,CE认证补正资料.pdf',
      exception_reason: '产品认证信息不完整，需补充CE认证资料',
      remark: '已退回补正，待重新提交',
      created_by: '张运营',
      created_by_id: userIdMap.operator1,
      verified_by: '李仓配',
      verified_by_id: userIdMap.warehouse1,
      reviewed_by: '王店铺',
      reviewed_by_id: userIdMap.store1,
      verified_at: '2025-06-03 11:00:00',
      reviewed_at: '2025-06-03 14:00:00',
      audit_status: '待审计',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: '申报资料.pdf', exception: null, remark: '首次提交', stage: '登记', ip: '192.168.1.101' },
        { type: '过程核验', from: '待签收', to: '异常回传', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', evidence: '审核不通过通知.pdf', exception: '产品认证信息不完整', remark: '审核不通过，材料不全', stage: '核验', ip: '192.168.1.102' },
        { type: '复核归档', from: '异常回传', to: '待签收', op: '王店铺', op_id: userIdMap.store1, role: '店铺负责人', evidence: '补正申请.pdf', exception: null, remark: '退回补正，待重新提交', stage: '归档', ip: '192.168.1.103' },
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
      created_by_id: userIdMap.operator1,
      verified_by: '李仓配',
      verified_by_id: userIdMap.warehouse1,
      reviewed_by: null,
      reviewed_by_id: null,
      verified_at: '2025-06-05 09:00:00',
      reviewed_at: null,
      audit_status: '待审计',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: '发货凭证.jpg', exception: null, remark: '登记发货', stage: '登记', ip: '192.168.1.101' },
        { type: '过程核验', from: '待签收', to: '异常回传', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', evidence: '状态冲突截图.png', exception: '物流显示已签收但系统未同步，两端状态不一致', remark: '状态冲突，需核实', stage: '核验', ip: '192.168.1.102' },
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
      created_by_id: userIdMap.operator1,
      verified_by: null,
      verified_by_id: null,
      reviewed_by: null,
      reviewed_by_id: null,
      verified_at: null,
      reviewed_at: null,
      audit_status: '待审计',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: '发货单.pdf', exception: null, remark: '正常登记发货', stage: '登记', ip: '192.168.1.101' },
      ]
    },
    {
      order_no: 'CB20250608007',
      sku: 'SKU-156',
      product_name: '智能门锁',
      quantity: 20,
      amount: 39600.00,
      destination_country: '法国',
      tracking_no: 'FR7788990011',
      status: '签收完成',
      record_type: '正常',
      evidence: '签收单_007.pdf,申诉处理记录.pdf',
      exception_reason: null,
      remark: '申诉通过，已完成签收',
      created_by: '张运营',
      created_by_id: userIdMap.operator1,
      verified_by: '李仓配',
      verified_by_id: userIdMap.warehouse1,
      reviewed_by: '王店铺',
      reviewed_by_id: userIdMap.store1,
      verified_at: '2025-06-08 10:00:00',
      reviewed_at: '2025-06-09 16:30:00',
      audit_status: '已审计',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: '报关单.pdf', exception: null, remark: '首次登记跨境订单', stage: '登记', ip: '192.168.1.101' },
        { type: '过程核验', from: '待签收', to: '异常回传', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', evidence: '海关扣留通知.pdf', exception: '缺少CE认证文件，法国海关不予清关', remark: '清关异常，回传待处理', stage: '核验', ip: '192.168.1.102' },
        { type: '申诉提交', from: '异常回传', to: '异常回传', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: 'CE认证扫描件.pdf', exception: '已补充CE认证文件，申请重新清关', remark: '提交异常申诉，附CE认证补正材料', stage: '申诉', ip: '192.168.1.101' },
        { type: '申诉受理', from: '异常回传', to: '异常回传', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', evidence: '材料核验记录.pdf', exception: null, remark: '申诉材料已受理，转店铺负责人审批', stage: '申诉', ip: '192.168.1.102' },
        { type: '申诉驳回', from: '异常回传', to: '异常回传', op: '王店铺', op_id: userIdMap.store1, role: '店铺负责人', evidence: '审核意见.pdf', exception: 'CE认证文件版本过旧，需提供2025年最新版本', remark: '申诉驳回，需补正最新认证文件', stage: '申诉', ip: '192.168.1.103' },
        { type: '申诉再次提交', from: '异常回传', to: '异常回传', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: 'CE认证_2025版.pdf', exception: '已补充2025年最新版CE认证文件', remark: '补正后重新提交申诉', stage: '申诉', ip: '192.168.1.101' },
        { type: '申诉受理', from: '异常回传', to: '异常回传', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', evidence: '二次核验记录.pdf', exception: null, remark: '二次申诉材料已受理，材料齐全', stage: '申诉', ip: '192.168.1.102' },
        { type: '申诉完成', from: '异常回传', to: '签收完成', op: '王店铺', op_id: userIdMap.store1, role: '店铺负责人', evidence: '申诉处理完成通知书.pdf', exception: null, remark: '申诉通过，清关已完成，订单签收', stage: '申诉', ip: '192.168.1.103' },
        { type: '复核归档', from: '签收完成', to: '签收完成', op: '王店铺', op_id: userIdMap.store1, role: '店铺负责人', evidence: '签收单_007.pdf', exception: null, remark: '复核通过，订单归档', stage: '归档', ip: '192.168.1.103' },
      ],
      appeal: {
        reason: '已补充CE认证文件，申请重新清关',
        evidence: 'CE认证扫描件.pdf',
        submitter: '张运营',
        handler: '王店铺',
        reject_reason: 'CE认证文件版本过旧，需提供2025年最新版本',
        correction_content: '已补充2025年最新版CE认证文件，证书编号：CE-2025-001234',
        resubmit_count: 1,
        status: '已完成',
        appeal_logs: [
          { action: '提交申诉', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', remark: '提交申诉，补充CE认证文件' },
          { action: '受理申诉', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', remark: '材料已收到，转店铺负责人审批' },
          { action: '驳回补正', op: '王店铺', op_id: userIdMap.store1, role: '店铺负责人', remark: 'CE认证文件版本过旧，需提供2025年最新版本' },
          { action: '再次提交', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', remark: '已补充2025年最新版CE认证文件' },
          { action: '受理申诉', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', remark: '二次材料核验通过，受理申诉' },
          { action: '申诉完成', op: '王店铺', op_id: userIdMap.store1, role: '店铺负责人', remark: '申诉通过，清关完成，订单正常签收' },
        ]
      }
    },
    {
      order_no: 'CB20250610008',
      sku: 'SKU-200',
      product_name: '游戏手柄 无线版',
      quantity: 100,
      amount: 28800.00,
      destination_country: '韩国',
      tracking_no: 'KR1234567890',
      status: '待签收',
      record_type: '退回补正',
      evidence: '退回通知.pdf',
      exception_reason: '产品规格描述与实际不符，需重新提交申报资料',
      remark: '申诉被驳回，待运营补正后重新提交',
      created_by: '张运营',
      created_by_id: userIdMap.operator1,
      verified_by: '李仓配',
      verified_by_id: userIdMap.warehouse1,
      reviewed_by: '王店铺',
      reviewed_by_id: userIdMap.store1,
      verified_at: '2025-06-10 11:00:00',
      reviewed_at: '2025-06-10 15:00:00',
      audit_status: '待审计',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: '申报资料.pdf', exception: null, remark: '首次登记', stage: '登记', ip: '192.168.1.101' },
        { type: '过程核验', from: '待签收', to: '异常回传', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', evidence: '规格不符通知.pdf', exception: '产品规格描述与实际不符', remark: '核验不通过', stage: '核验', ip: '192.168.1.102' },
        { type: '申诉提交', from: '异常回传', to: '异常回传', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: '产品规格说明书.pdf', exception: '已补充产品规格说明书', remark: '提交申诉', stage: '申诉', ip: '192.168.1.101' },
        { type: '申诉受理', from: '异常回传', to: '异常回传', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', evidence: null, exception: null, remark: '受理申诉', stage: '申诉', ip: '192.168.1.102' },
        { type: '申诉驳回', from: '异常回传', to: '异常回传', op: '王店铺', op_id: userIdMap.store1, role: '店铺负责人', evidence: null, exception: '产品规格描述与实际不符，需重新提交申报资料', remark: '申诉被驳回，需补正后重新提交', stage: '申诉', ip: '192.168.1.103' },
      ],
      appeal: {
        reason: '已补充产品规格说明书，申请重新审核',
        evidence: '产品规格说明书.pdf',
        submitter: '张运营',
        handler: '王店铺',
        reject_reason: '产品规格描述与实际不符，需重新提交申报资料',
        correction_content: null,
        resubmit_count: 0,
        status: '驳回补正',
        appeal_logs: [
          { action: '提交申诉', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', remark: '提交申诉，附产品规格说明书' },
          { action: '受理申诉', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', remark: '已受理，转店铺负责人审批' },
          { action: '驳回补正', op: '王店铺', op_id: userIdMap.store1, role: '店铺负责人', remark: '产品规格描述与实际不符，需重新提交申报资料' },
        ]
      }
    },
    {
      order_no: 'CB20250612009',
      sku: 'SKU-220',
      product_name: '无线鼠标 静音版',
      quantity: 300,
      amount: 13500.00,
      destination_country: '新加坡',
      tracking_no: 'SG9988776655',
      status: '异常回传',
      record_type: '缺材料',
      evidence: '海关扣留单.pdf',
      exception_reason: '缺少原产地证明文件，新加坡海关清关受阻',
      remark: '已提交申诉，正在处理中',
      created_by: '张运营',
      created_by_id: userIdMap.operator1,
      verified_by: '李仓配',
      verified_by_id: userIdMap.warehouse1,
      reviewed_by: null,
      reviewed_by_id: null,
      verified_at: '2025-06-12 09:00:00',
      reviewed_at: null,
      audit_status: '待审计',
      logs: [
        { type: '订单登记', from: null, to: '待签收', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: '报关单.pdf', exception: null, remark: '首次登记', stage: '登记', ip: '192.168.1.101' },
        { type: '过程核验', from: '待签收', to: '异常回传', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', evidence: '海关扣留单.pdf', exception: '缺少原产地证明文件，新加坡海关清关受阻', remark: '清关异常，回传', stage: '核验', ip: '192.168.1.102' },
        { type: '申诉提交', from: '异常回传', to: '异常回传', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', evidence: '原产地证明.pdf', exception: '已补充原产地证明文件', remark: '提交申诉，申请重新清关', stage: '申诉', ip: '192.168.1.101' },
      ],
      appeal: {
        reason: '已补充原产地证明文件，申请重新清关',
        evidence: '原产地证明.pdf',
        submitter: '张运营',
        handler: '李仓配',
        reject_reason: null,
        correction_content: null,
        resubmit_count: 0,
        status: '受理中',
        appeal_logs: [
          { action: '提交申诉', op: '张运营', op_id: userIdMap.operator1, role: '运营专员', remark: '补充原产地证明后提交申诉' },
          { action: '受理申诉', op: '李仓配', op_id: userIdMap.warehouse1, role: '仓配主管', remark: '材料已收到，正在核验中' },
        ]
      }
    },
  ];

  transaction(() => {
    orders.forEach(order => {
      const info = run(insertOrderSql, [
        order.order_no, order.sku, order.product_name, order.quantity, order.amount,
        order.destination_country, order.tracking_no, order.status, order.record_type,
        order.evidence, order.exception_reason, order.remark,
        order.created_by, order.created_by_id,
        order.verified_by, order.verified_by_id,
        order.reviewed_by, order.reviewed_by_id,
        order.verified_at, order.reviewed_at, order.audit_status
      ]);
      const orderId = info.lastInsertRowid;

      order.logs.forEach(log => {
        run(insertLogSql, [
          orderId, order.order_no, log.type, log.from, log.to,
          log.op, log.op_id, log.role, log.evidence, log.exception, log.remark,
          log.stage, log.ip
        ]);
      });
    });
  });

  console.log('订单数据已插入');

  const insertAppealSql = `
    INSERT INTO appeals (
      order_id, order_no, status, reason, evidence,
      submitter, submitter_id, handler, handler_id,
      reject_reason, correction_content, resubmit_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const insertAppealLogSql = `
    INSERT INTO appeal_logs (
      appeal_id, order_id, action, operator, operator_id, operator_role, remark, ip_address
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const orderIdMap = {};
  const allOrders = query('SELECT id, order_no FROM orders');
  allOrders.forEach(o => {
    orderIdMap[o.order_no] = o.id;
  });

  transaction(() => {
    orders.forEach(order => {
      if (order.appeal) {
        const orderId = orderIdMap[order.order_no];
        const appeal = order.appeal;

        const info = run(insertAppealSql, [
          orderId, order.order_no, appeal.status, appeal.reason, appeal.evidence,
          appeal.submitter, userIdMap[appeal.submitter === '张运营' ? 'operator1' : appeal.submitter === '李仓配' ? 'warehouse1' : 'store1'],
          appeal.handler, appeal.handler ? userIdMap[appeal.handler === '张运营' ? 'operator1' : appeal.handler === '李仓配' ? 'warehouse1' : 'store1'] : null,
          appeal.reject_reason, appeal.correction_content, appeal.resubmit_count
        ]);
        const appealId = info.lastInsertRowid;

        appeal.appeal_logs.forEach(log => {
          run(insertAppealLogSql, [
            appealId, orderId, log.action, log.op, log.op_id, log.role, log.remark, '192.168.1.100'
          ]);
        });
      }
    });
  });

  console.log('申诉数据已插入');
  console.log('Seed 完成！共插入 9 条订单数据，包含完整的补正到复核全过程演示');
}

seed().catch(err => {
  console.error('Seed 失败:', err.message);
  console.error(err.stack);
  process.exit(1);
});
