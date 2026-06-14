const bcrypt = require('bcryptjs');
const dayjs = require('dayjs');
const { getDb, closeDb } = require('./index');
const { ROLES, STATUS, EXCEPTION_TYPES, EXCEPTION_LEVELS, EVIDENCE_STAGES } = require('../utils/constants');

const db = getDb();

const users = [
  {
    username: 'registrar',
    password: '123456',
    real_name: '张登记',
    role: ROLES.EXCEPTION_REGISTRAR,
    department: '运营部',
    phone: '13800138001'
  },
  {
    username: 'supervisor',
    password: '123456',
    real_name: '李审核',
    role: ROLES.AUDIT_SUPERVISOR,
    department: '质控部',
    phone: '13800138002'
  },
  {
    username: 'reviewer',
    password: '123456',
    real_name: '王复核',
    role: ROLES.REVIEW_MANAGER,
    department: '复核部',
    phone: '13800138003'
  },
  {
    username: 'service',
    password: '123456',
    real_name: '赵客服',
    role: ROLES.CUSTOMER_SERVICE,
    department: '客服部',
    phone: '13800138004'
  },
  {
    username: 'dispatch',
    password: '123456',
    real_name: '钱调度',
    role: ROLES.DISPATCH_SUPERVISOR,
    department: '调度部',
    phone: '13800138005'
  },
  {
    username: 'manager',
    password: '123456',
    real_name: '孙经理',
    role: ROLES.OPERATIONS_MANAGER,
    department: '运营部',
    phone: '13800138006'
  }
];

function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

function generateOrderNo(index) {
  const dateStr = dayjs().format('YYYYMMDD');
  return `EXC${dateStr}${String(index).padStart(4, '0')}`;
}

function generateTransportNo(index) {
  return `TRS${dayjs().format('YYYYMM')}${String(index).padStart(6, '0')}`;
}

const demoOrders = [
  {
    transport_order_no: generateTransportNo(1),
    customer_name: '华东电子科技有限公司',
    exception_type: EXCEPTION_TYPES.DAMAGE,
    exception_level: EXCEPTION_LEVELS.NORMAL,
    description: '运输途中电子产品外包装破损，内物疑似受潮',
    status: STATUS.PENDING_DISPATCH,
    current_handler: null,
    due_date: dayjs().add(5, 'day').format('YYYY-MM-DD HH:mm:ss'),
    creator_id: 1,
    creator_name: '张登记',
    version: 1
  },
  {
    transport_order_no: generateTransportNo(2),
    customer_name: '华南食品贸易公司',
    exception_type: EXCEPTION_TYPES.DELAY,
    exception_level: EXCEPTION_LEVELS.URGENT,
    description: '生鲜食品运输延误超过48小时，存在变质风险',
    status: STATUS.PROCESSING,
    current_handler: '王复核',
    due_date: dayjs().add(3, 'day').format('YYYY-MM-DD HH:mm:ss'),
    creator_id: 1,
    creator_name: '张登记',
    version: 3
  },
  {
    transport_order_no: generateTransportNo(3),
    customer_name: '华北机械制造厂',
    exception_type: EXCEPTION_TYPES.LOSS,
    exception_level: EXCEPTION_LEVELS.CRITICAL,
    description: '精密零件整箱丢失，价值约50万元',
    status: STATUS.PROCESSING,
    current_handler: '李审核',
    due_date: dayjs().subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
    creator_id: 1,
    creator_name: '张登记',
    version: 2
  },
  {
    transport_order_no: generateTransportNo(4),
    customer_name: '西南建材集团',
    exception_type: EXCEPTION_TYPES.MISMATCH,
    exception_level: EXCEPTION_LEVELS.NORMAL,
    description: '实际收货数量与运单不符，少3箱瓷砖',
    status: STATUS.RETURNED,
    current_handler: '张登记',
    due_date: dayjs().add(5, 'day').format('YYYY-MM-DD HH:mm:ss'),
    creator_id: 1,
    creator_name: '张登记',
    version: 3
  },
  {
    transport_order_no: generateTransportNo(5),
    customer_name: '东北药业股份有限公司',
    exception_type: EXCEPTION_TYPES.DAMAGE,
    exception_level: EXCEPTION_LEVELS.URGENT,
    description: '药品冷链运输温度超标，部分药品可能失效',
    status: STATUS.CLOSED,
    current_handler: '王复核',
    due_date: dayjs().subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'),
    actual_close_date: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
    creator_id: 1,
    creator_name: '张登记',
    version: 4
  },
  {
    transport_order_no: generateTransportNo(6),
    customer_name: '中部电商仓储中心',
    exception_type: EXCEPTION_TYPES.DELAY,
    exception_level: EXCEPTION_LEVELS.NORMAL,
    description: '双11期间运力紧张，配送延迟24小时',
    status: STATUS.PENDING_DISPATCH,
    current_handler: null,
    due_date: dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
    creator_id: 1,
    creator_name: '张登记',
    version: 1
  },
  {
    transport_order_no: generateTransportNo(7),
    customer_name: '沿海海鲜进出口公司',
    exception_type: EXCEPTION_TYPES.LOSS,
    exception_level: EXCEPTION_LEVELS.CRITICAL,
    description: '进口龙虾冷链集装箱失踪，正在追查',
    status: STATUS.PROCESSING,
    current_handler: '李审核',
    due_date: dayjs().subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'),
    creator_id: 1,
    creator_name: '张登记',
    version: 2
  },
  {
    transport_order_no: generateTransportNo(8),
    customer_name: '内地纺织服装公司',
    exception_type: EXCEPTION_TYPES.OTHER,
    exception_level: EXCEPTION_LEVELS.NORMAL,
    description: '运输车辆被交通管制扣押，需协调处理',
    status: STATUS.PENDING_DISPATCH,
    current_handler: null,
    due_date: dayjs().add(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
    creator_id: 1,
    creator_name: '张登记',
    version: 1
  }
];

const seedTransaction = db.transaction(() => {
  console.log('清空现有数据...');
  db.prepare('DELETE FROM audit_notes').run();
  db.prepare('DELETE FROM attachments').run();
  db.prepare('DELETE FROM evidence_chain').run();
  db.prepare('DELETE FROM exception_reasons').run();
  db.prepare('DELETE FROM processing_records').run();
  db.prepare('DELETE FROM exception_orders').run();
  db.prepare('DELETE FROM users').run();
  db.prepare("DELETE FROM sqlite_sequence WHERE name IN ('users', 'exception_orders', 'exception_reasons', 'attachments', 'processing_records', 'audit_notes', 'evidence_chain')").run();

  console.log('开始插入用户数据...');
  const insertUser = db.prepare(`
    INSERT INTO users (username, password, real_name, role, department, phone)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  users.forEach((user) => {
    insertUser.run(
      user.username,
      hashPassword(user.password),
      user.real_name,
      user.role,
      user.department,
      user.phone
    );
    console.log(`✓ 用户 ${user.username} (${user.real_name}) 创建成功`);
  });

  console.log('\n开始插入异常单数据...');
  const insertOrder = db.prepare(`
    INSERT INTO exception_orders (
      order_no, transport_order_no, customer_name, exception_type,
      exception_level, description, status, current_handler,
      creator_id, creator_name, due_date, actual_close_date, version
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  demoOrders.forEach((order, index) => {
    const orderNo = generateOrderNo(index + 1);
    insertOrder.run(
      orderNo,
      order.transport_order_no,
      order.customer_name,
      order.exception_type,
      order.exception_level,
      order.description,
      order.status,
      order.current_handler,
      order.creator_id,
      order.creator_name,
      order.due_date,
      order.actual_close_date,
      order.version || 1
    );
    console.log(`✓ 异常单 ${orderNo} 创建成功，状态: ${order.status}`);
  });

  console.log('\n开始插入处理记录...');
  const insertRecord = db.prepare(`
    INSERT INTO processing_records (
      exception_order_id, action, from_status, to_status,
      handler_id, handler_name, handler_role, remark,
      previous_version, new_version
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertRecord.run(
    2, 'dispatch', STATUS.PENDING_DISPATCH, STATUS.PROCESSING,
    2, '李审核', ROLES.AUDIT_SUPERVISOR, '已派发审核主管处理', 1, 2
  );
  insertRecord.run(
    2, 'process', STATUS.PROCESSING, STATUS.PROCESSING,
    2, '李审核', ROLES.AUDIT_SUPERVISOR, '已完成责任认定和补救方案，转交复核负责人复核归档', 2, 3
  );
  insertRecord.run(
    3, 'dispatch', STATUS.PENDING_DISPATCH, STATUS.PROCESSING,
    2, '李审核', ROLES.AUDIT_SUPERVISOR, '紧急异常，优先处理', 1, 2
  );
  insertRecord.run(
    5, 'dispatch', STATUS.PENDING_DISPATCH, STATUS.PROCESSING,
    2, '李审核', ROLES.AUDIT_SUPERVISOR, '已派发', 1, 2
  );
  insertRecord.run(
    5, 'process', STATUS.PROCESSING, STATUS.PROCESSING,
    2, '李审核', ROLES.AUDIT_SUPERVISOR, '已完成责任认定，待赔付', 2, 3
  );
  insertRecord.run(
    5, 'close', STATUS.PROCESSING, STATUS.CLOSED,
    3, '王复核', ROLES.REVIEW_MANAGER, '复核通过，已归档', 3, 4
  );
  insertRecord.run(
    4, 'dispatch', STATUS.PENDING_DISPATCH, STATUS.PROCESSING,
    2, '李审核', ROLES.AUDIT_SUPERVISOR, '已派发', 1, 2
  );
  insertRecord.run(
    4, 'return', STATUS.PROCESSING, STATUS.RETURNED,
    2, '李审核', ROLES.AUDIT_SUPERVISOR, '缺少破损照片和客户签收单，请补充', 2, 3
  );
  insertRecord.run(
    7, 'dispatch', STATUS.PENDING_DISPATCH, STATUS.PROCESSING,
    2, '李审核', ROLES.AUDIT_SUPERVISOR, '重大异常，立即启动调查', 1, 2
  );

  console.log('\n开始插入异常原因...');
  const insertReason = db.prepare(`
    INSERT INTO exception_reasons (
      exception_order_id, reason_type, reason_detail,
      responsible_party, identified_by
    ) VALUES (?, ?, ?, ?, ?)
  `);

  insertReason.run(1, 'package', '外包装质量不合格，运输途中挤压破损', '包装供应商A', 2);
  insertReason.run(2, 'traffic', '高速公路交通事故拥堵', '不可抗力', 2);
  insertReason.run(3, 'theft', '途中仓库被盗，监控显示内部人员作案', '仓储服务商C', 2);
  insertReason.run(4, 'loading', '仓库出库清点错误，少装3箱', '仓储服务商D', 2);
  insertReason.run(5, 'temperature', '冷链车温控设备故障，温度超标8小时', '承运商B', 2);
  insertReason.run(6, 'capacity', '双11订单暴增，临时运力不足', '调度中心', 2);
  insertReason.run(7, 'crime', '司机勾结不法分子，集装箱被调包', '司机+承运商E', 2);
  insertReason.run(8, 'regulation', '交通管制，禁止危险品车辆通行', '政府部门', 2);

  console.log('\n开始插入证据链...');
  const insertEvidence = db.prepare(`
    INSERT INTO evidence_chain (
      exception_order_id, stage, evidence_type, evidence_content,
      is_complete, completed_at, operator_id, operator_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertEvidence.run(
    1, EVIDENCE_STAGES.DETENTION, 'photo', '外包装破损照片2张，现场验货记录',
    1, dayjs().subtract(1, 'hour').format('YYYY-MM-DD HH:mm:ss'), 1, '张登记'
  );

  insertEvidence.run(
    2, EVIDENCE_STAGES.DETENTION, 'photo', '到货照片显示生鲜产品外观尚可，需进一步检测',
    1, dayjs().subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), 1, '张登记'
  );
  insertEvidence.run(
    2, EVIDENCE_STAGES.LIABILITY, 'traffic_report', '交警事故认定书，非我方责任',
    1, dayjs().format('YYYY-MM-DD HH:mm:ss'), 2, '李审核'
  );
  insertEvidence.run(
    2, EVIDENCE_STAGES.REMEDY, 'settlement_agreement', '客户谅解备忘录+运费抵扣方案，赔付金额8000元，客户无异议',
    1, dayjs().add(1, 'hour').format('YYYY-MM-DD HH:mm:ss'), 2, '李审核'
  );

  insertEvidence.run(
    3, EVIDENCE_STAGES.DETENTION, 'police_report', '报警回执，已立案调查',
    1, dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 1, '张登记'
  );

  insertEvidence.run(
    4, EVIDENCE_STAGES.DETENTION, 'photo', '到货现场照片，显示实收数量',
    1, dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 1, '张登记'
  );

  insertEvidence.run(
    5, EVIDENCE_STAGES.DETENTION, 'photo', '现场照片3张，显示药品包装完好但温度记录仪超标',
    1, dayjs().subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss'), 1, '张登记'
  );
  insertEvidence.run(
    5, EVIDENCE_STAGES.LIABILITY, 'report', '第三方检测报告，确认温控超标系设备故障',
    1, dayjs().subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 2, '李审核'
  );
  insertEvidence.run(
    5, EVIDENCE_STAGES.REMEDY, 'agreement', '赔付协议已签署，金额15万元，责任方承运商B',
    1, dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, '王复核'
  );

  insertEvidence.run(
    6, EVIDENCE_STAGES.DETENTION, 'note', '运力紧张情况说明，调度中心确认',
    1, dayjs().subtract(30, 'minute').format('YYYY-MM-DD HH:mm:ss'), 1, '张登记'
  );

  insertEvidence.run(
    7, EVIDENCE_STAGES.DETENTION, 'police_report', '集装箱失踪报案回执，警方已介入',
    1, dayjs().subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss'), 1, '张登记'
  );
  insertEvidence.run(
    7, EVIDENCE_STAGES.LIABILITY, 'report', '初步调查报告，怀疑司机监守自盗',
    1, dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 2, '李审核'
  );

  insertEvidence.run(
    8, EVIDENCE_STAGES.DETENTION, 'traffic_notice', '交通管制通知书，扣押时间72小时',
    1, dayjs().subtract(2, 'hour').format('YYYY-MM-DD HH:mm:ss'), 1, '张登记'
  );

  console.log('\n开始插入附件...');
  const insertAttachment = db.prepare(`
    INSERT INTO attachments (
      exception_order_id, evidence_type, file_name, file_path,
      file_size, uploaded_by
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertAttachment.run(5, 'damage_photo', '药品到货照片.jpg', '/attachments/5_1.jpg', 1024000, 1);
  insertAttachment.run(5, 'inspection_report', '检测报告.pdf', '/attachments/5_2.pdf', 2048000, 2);
  insertAttachment.run(5, 'compensation_agreement', '赔付协议.docx', '/attachments/5_3.docx', 512000, 3);

  console.log('\n开始插入审计备注...');
  const insertAudit = db.prepare(`
    INSERT INTO audit_notes (
      exception_order_id, note_type, content,
      author_id, author_name
    ) VALUES (?, ?, ?, ?, ?)
  `);

  insertAudit.run(5, 'review_note', '客户对赔付方案满意，无后续投诉。已完成所有证据归档，同意关闭。', 3, '王复核');
  insertAudit.run(5, 'supplement_note', '已补充第三方质检报告，确认药品失效比例30%。', 2, '李审核');
  insertAudit.run(4, 'return_note', '需要补充：1）客户签字的破损确认单 2）仓库出库称重记录 3）司机现场照片。请登记员尽快补正。', 2, '李审核');
  insertAudit.run(3, 'overdue_note', '此单已逾期1天，请李审核加快处理进度，客户已催单3次。', 6, '孙经理');
  insertAudit.run(7, 'overdue_note', '此单已逾期3天，属重大异常，已上报总经理，要求每日汇报进展。', 6, '孙经理');
  insertAudit.run(2, 'process_note', '已联系客户解释情况，客户表示理解，同意延长处理时间2天。', 4, '赵客服');
  insertAudit.run(2, 'review_ready_note', '审核主管已完成办理，三类证据齐全，可提交复核归档。赔付方案已与客户达成一致。', 2, '李审核');
  insertAudit.run(6, 'dispatch_note', '此单涉及电商大促客户，建议优先派发，避免影响平台评分。', 5, '钱调度');
});

try {
  seedTransaction();
  console.log('\n========================================');
  console.log('✓ 演示数据初始化完成！');
  console.log('========================================');
  console.log('\n测试账号（密码均为 123456）：');
  users.forEach((u) => {
    console.log(`  ${u.username} - ${u.real_name}`);
  });
  console.log('\n演示数据说明：');
  console.log('  - 共 8 条运输异常单，覆盖所有状态');
  console.log('  - 包含正常、临期、逾期三类到期预警');
  console.log('  - 已关联证据链、异常原因、处理记录');
  console.log('  - 可用于测试完整流转闭环');
} catch (error) {
  console.error('演示数据初始化失败:', error.message);
  process.exit(1);
} finally {
  closeDb();
}
