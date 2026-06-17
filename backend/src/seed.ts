import { db } from './db/index.js';
import { initDatabase } from './db/init.js';
import bcrypt from 'bcryptjs';

const users = [
  { username: 'registrar', name: '张登记', role: 'registrar', city: '北京', password: '123456' },
  { username: 'auditor', name: '李审核', role: 'audit_supervisor', city: '北京', password: '123456' },
  { username: 'reviewer', name: '王复核', role: 'review_leader', city: '北京', password: '123456' },
  { username: 'dispatch', name: '赵派单', role: 'dispatch_customer_service', city: '北京', password: '123456' },
  { username: 'supervisor', name: '孙督导', role: 'service_supervisor', city: '北京', password: '123456' },
  { username: 'citymanager', name: '周经理', role: 'city_manager', city: '北京', password: '123456' },
];

const orders = [
  {
    order_no: 'HJ202406010001',
    title: '顺利完成-日常保洁服务',
    category: 'customer_appointment',
    status: 'closed',
    customer_name: '陈女士',
    customer_phone: '13800138001',
    customer_address: '北京市朝阳区望京SOHO T1 1201',
    service_type: '日常保洁',
    appointment_time: '2024-06-15 09:00',
    amount: 199,
    is_overdue: 0,
    exception_type: 'none',
    city: '北京',
    scenario: '顺利场景：订单从预约到完成全流程顺畅，无任何异常'
  },
  {
    order_no: 'HJ202406020002',
    title: '缺料异常-深度清洁服务',
    category: 'service_dispatch',
    status: 'processing',
    customer_name: '刘先生',
    customer_phone: '13800138002',
    customer_address: '北京市海淀区中关村软件园 8号楼',
    service_type: '深度清洁',
    appointment_time: '2024-06-16 14:00',
    amount: 399,
    is_overdue: 0,
    exception_type: 'material_shortage',
    exception_reason: '清洁剂库存不足，需调配后继续服务',
    city: '北京',
    scenario: '缺料场景：服务过程中发现清洁材料不足，需补料后继续'
  },
  {
    order_no: 'HJ202406030003',
    title: '超时逾期-家电清洗服务',
    category: 'completion_followup',
    status: 'processing',
    customer_name: '吴女士',
    customer_phone: '13800138003',
    customer_address: '北京市西城区金融街 甲5号',
    service_type: '家电清洗',
    appointment_time: '2024-06-10 10:00',
    amount: 299,
    is_overdue: 1,
    exception_type: 'timeout',
    exception_reason: '服务人员临时请假，订单超时未完成，已逾期3天',
    city: '北京',
    scenario: '超时场景：服务人员调度问题导致订单逾期，月底处理时需关注'
  },
  {
    order_no: 'HJ202406040004',
    title: '退回补正-开荒保洁服务',
    category: 'customer_appointment',
    status: 'returned_for_correction',
    customer_name: '郑先生',
    customer_phone: '13800138004',
    customer_address: '北京市东城区东直门 东方银座 D座',
    service_type: '开荒保洁',
    appointment_time: '2024-06-18 08:00',
    amount: 899,
    is_overdue: 0,
    exception_type: 'returned_correction',
    exception_reason: '客户信息填写不完整，缺少房屋面积说明，需登记员补正',
    review_opinion: '订单资料不完整，缺少房屋面积和装修程度说明，请补正后重新提交。',
    city: '北京',
    scenario: '退回补正场景：复核时发现资料不全，退回登记员补正'
  },
  {
    order_no: 'HJ202406050005',
    title: '状态冲突-月嫂服务订单',
    category: 'service_dispatch',
    status: 'pending_dispatch',
    customer_name: '冯女士',
    customer_phone: '13800138005',
    customer_address: '北京市丰台区方庄 芳古园 二区',
    service_type: '月嫂服务',
    appointment_time: '2024-06-20 08:00',
    amount: 12800,
    is_overdue: 0,
    exception_type: 'status_conflict',
    exception_reason: '系统显示待派发，但派单系统已记录派单，状态不一致需核对',
    city: '北京',
    scenario: '状态冲突场景：派单状态与实际不符，需人工介入核对处理'
  },
  {
    order_no: 'HJ202406060006',
    title: '待派发-保姆面试服务',
    category: 'customer_appointment',
    status: 'pending_dispatch',
    customer_name: '褚先生',
    customer_phone: '13800138006',
    customer_address: '北京市通州区万达 金街 B座',
    service_type: '保姆服务',
    appointment_time: '2024-06-22 15:00',
    amount: 500,
    is_overdue: 0,
    exception_type: 'none',
    city: '北京',
    scenario: '正常待派发订单'
  },
  {
    order_no: 'HJ202406070007',
    title: '处理中-老人陪护服务',
    category: 'service_dispatch',
    status: 'processing',
    customer_name: '卫女士',
    customer_phone: '13800138007',
    customer_address: '北京市石景山区古城 现代嘉园',
    service_type: '老人陪护',
    appointment_time: '2024-06-17 07:00',
    amount: 4500,
    is_overdue: 0,
    exception_type: 'none',
    city: '北京',
    scenario: '正常处理中订单'
  },
  {
    order_no: 'HJ202406080008',
    title: '逾期-钟点工服务',
    category: 'completion_followup',
    status: 'processing',
    customer_name: '蒋先生',
    customer_phone: '13800138008',
    customer_address: '北京市昌平区回龙观 龙泽苑',
    service_type: '钟点工',
    appointment_time: '2024-06-05 09:00',
    amount: 150,
    is_overdue: 1,
    exception_type: 'timeout',
    exception_reason: '原定6月5日服务，因服务人员生病改期，至今未完成',
    city: '北京',
    scenario: '月底逾期订单，批量处理时需单独处理不能放行'
  },
];

function seed() {
  initDatabase();

  const insertUser = db.prepare(`
    INSERT INTO users (username, password_hash, name, role, city)
    VALUES (?, ?, ?, ?, ?)
  `);

  const userIds: Record<string, number> = {};
  
  for (const user of users) {
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(user.username) as { id: number } | undefined;
    if (existing) {
      userIds[user.role] = existing.id;
      continue;
    }
    const hash = bcrypt.hashSync(user.password, 10);
    const result = insertUser.run(user.username, hash, user.name, user.role, user.city);
    userIds[user.role] = Number(result.lastInsertRowid);
    console.log(`Created user: ${user.username} (${user.role})`);
  }

  const insertOrder = db.prepare(`
    INSERT INTO orders (
      order_no, title, category, status, customer_name, customer_phone,
      customer_address, service_type, appointment_time, amount,
      is_overdue, exception_type, exception_reason, review_opinion,
      registrar_id, audit_supervisor_id, review_leader_id,
      dispatch_customer_service_id, service_supervisor_id, city_manager_id, city
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertLog = db.prepare(`
    INSERT INTO operation_logs (order_id, user_id, user_name, user_role, action, description, from_status, to_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const order of orders) {
    const existing = db.prepare('SELECT id FROM orders WHERE order_no = ?').get(order.order_no) as { id: number } | undefined;
    if (existing) {
      console.log(`Order already exists: ${order.order_no}`);
      continue;
    }

    const result = insertOrder.run(
      order.order_no,
      order.title,
      order.category,
      order.status,
      order.customer_name,
      order.customer_phone,
      order.customer_address,
      order.service_type,
      order.appointment_time,
      order.amount,
      order.is_overdue,
      order.exception_type,
      order.exception_reason || null,
      order.review_opinion || null,
      userIds['registrar'],
      order.status !== 'pending_dispatch' ? userIds['audit_supervisor'] : null,
      ['closed', 'returned_for_correction'].includes(order.status) ? userIds['review_leader'] : null,
      ['processing', 'returned_for_correction'].includes(order.status) ? userIds['dispatch_customer_service'] : null,
      order.status === 'processing' ? userIds['service_supervisor'] : null,
      order.status === 'closed' ? userIds['city_manager'] : null,
      order.city
    );

    const orderId = Number(result.lastInsertRowid);

    insertLog.run(
      orderId,
      userIds['registrar'],
      '张登记',
      'registrar',
      'create',
      `登记员[张登记]创建订单：${order.title}`,
      null,
      'pending_dispatch'
    );

    if (order.status !== 'pending_dispatch') {
      insertLog.run(
        orderId,
        userIds['audit_supervisor'],
        '李审核',
        'audit_supervisor',
        'audit_pass',
        `审核主管[李审核]审核通过，责任人已更新`,
        'pending_dispatch',
        'processing'
      );
    }

    if (order.status === 'returned_for_correction') {
      insertLog.run(
        orderId,
        userIds['review_leader'],
        '王复核',
        'review_leader',
        'review_return',
        `复核负责人[王复核]退回补正，失败原因：${order.review_opinion || '资料不完整'}，责任人已更新`,
        'processing',
        'returned_for_correction'
      );
    }

    if (order.status === 'closed') {
      insertLog.run(
        orderId,
        userIds['review_leader'],
        '王复核',
        'review_leader',
        'review_pass',
        `复核负责人[王复核]复核通过，责任人已更新，归档意见：正常结案`,
        'processing',
        'closed'
      );
    }

    if (order.is_overdue === 1 && order.exception_type === 'timeout') {
      insertLog.run(
        orderId,
        userIds['service_supervisor'],
        '孙督导',
        'service_supervisor',
        'mark_overdue',
        `服务督导[孙督导]标记逾期，原因：${order.exception_reason}`,
        null,
        null
      );
    }

    if (order.exception_type !== 'none' && order.exception_type !== 'timeout') {
      insertLog.run(
        orderId,
        userIds['service_supervisor'],
        '孙督导',
        'service_supervisor',
        'report_exception',
        `服务督导[孙督导]上报异常 [${order.exception_type}]，失败原因：${order.exception_reason}`,
        null,
        null
      );
    }

    console.log(`Created order: ${order.order_no} - ${order.scenario}`);
  }

  const insertAttachment = db.prepare(`
    INSERT INTO attachments (order_id, file_name, file_type, file_size, uploaded_by)
    VALUES (?, ?, ?, ?, ?)
  `);

  const firstOrder = db.prepare('SELECT id FROM orders ORDER BY id LIMIT 1').get() as { id: number } | undefined;
  if (firstOrder) {
    insertAttachment.run(firstOrder.id, '服务确认单.pdf', 'application/pdf', 102400, userIds['registrar']);
    insertAttachment.run(firstOrder.id, '现场照片.jpg', 'image/jpeg', 204800, userIds['service_supervisor']);
    console.log('Added sample attachments');
  }

  console.log('\n=== Seed data completed ===');
  console.log('Demo accounts (password: 123456):');
  console.log('  - registrar / 123456  (家政登记员)');
  console.log('  - auditor / 123456    (家政审核主管)');
  console.log('  - reviewer / 123456   (家政服务平台复核负责人)');
  console.log('  - dispatch / 123456   (派单客服)');
  console.log('  - supervisor / 123456 (服务督导)');
  console.log('  - citymanager / 123456 (城市经理)');
}

seed();
