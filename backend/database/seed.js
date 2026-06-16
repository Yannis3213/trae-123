const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'appointments.db');

if (fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath);
  console.log('🗑️  旧数据库已删除');
}

const db = require('./db').init();
const saltRounds = 10;

function seed() {
  const insertUser = db.prepare(`
    INSERT INTO users (username, password, name, role, queue_role, department)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertAppointment = db.prepare(`
    INSERT INTO appointments (
      appointment_no, customer_name, customer_phone, car_model, car_vin, car_price,
      viewing_date, viewing_location, status, stage, registrar_id, auditor_id,
      reviewer_id, current_handler_id, queue_owner_role, warning_level, due_date,
      is_overdue, overdue_reason, customer_confirm_status, deal_followup_status, deal_result
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAttachment = db.prepare(`
    INSERT INTO attachments (
      appointment_id, file_name, file_path, file_type, file_size, upload_type,
      stage, uploaded_by, description
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertRecord = db.prepare(`
    INSERT INTO processing_records (
      appointment_id, action, from_status, to_status, from_stage, to_stage,
      operator_id, operator_role, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAudit = db.prepare(`
    INSERT INTO audit_notes (appointment_id, note_content, note_type, created_by)
    VALUES (?, ?, ?, ?)
  `);

  const insertException = db.prepare(`
    INSERT INTO exception_reasons (
      appointment_id, reason_type, reason_content, reported_by, handler_id, resolve_status
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertTimeout = db.prepare(`
    INSERT INTO node_timeouts (
      appointment_id, stage, expected_time, actual_time, responsible_person_id,
      is_timeout, timeout_hours
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    const pwd123 = bcrypt.hashSync('123456', saltRounds);

    const users = [
      { username: 'registrar1', password: pwd123, name: '张登记', role: 'registrar', queue_role: null, department: '预约登记部' },
      { username: 'auditor1', password: pwd123, name: '李审核', role: 'auditor', queue_role: null, department: '审核管理部' },
      { username: 'reviewer1', password: pwd123, name: '王复核', role: 'reviewer', queue_role: null, department: '复核归档部' },
      { username: 'consultant1', password: pwd123, name: '陈顾问', role: 'auditor', queue_role: 'car_consultant', department: '车源部' },
      { username: 'appraiser1', password: pwd123, name: '刘评估', role: 'auditor', queue_role: 'appraiser', department: '评估部' },
      { username: 'manager1', password: pwd123, name: '赵经理', role: 'auditor', queue_role: 'store_manager', department: '门店管理部' },
    ];

    const userIds = {};
    users.forEach(u => {
      const info = insertUser.run(u.username, u.password, u.name, u.role, u.queue_role, u.department);
      userIds[u.username] = info.lastInsertRowid;
    });

    console.log('👥 用户数据插入完成');

    const now = new Date();
    const addDays = (d, days) => {
      const nd = new Date(d);
      nd.setDate(nd.getDate() + days);
      return nd.toISOString();
    };
    const addHours = (d, hours) => {
      const nd = new Date(d);
      nd.setHours(nd.getHours() + hours);
      return nd.toISOString();
    };

    const appointments = [
      {
        appointment_no: 'AP202406001',
        customer_name: '张三',
        customer_phone: '13800138001',
        car_model: '宝马5系 2023款 530Li',
        car_vin: 'LBV1Z310XKM000001',
        car_price: 428000,
        viewing_date: addDays(now, 2),
        viewing_location: '北京朝阳门店',
        status: '待派发',
        stage: '看车预约',
        registrar_id: userIds.registrar1,
        auditor_id: null,
        reviewer_id: null,
        current_handler_id: null,
        queue_owner_role: 'car_consultant',
        warning_level: '正常',
        due_date: addDays(now, 3),
        is_overdue: 0,
        overdue_reason: null,
        customer_confirm_status: '未确认',
        deal_followup_status: '未开始',
        deal_result: null
      },
      {
        appointment_no: 'AP202406002',
        customer_name: '李四',
        customer_phone: '13800138002',
        car_model: '奔驰E级 2024款 E300L',
        car_vin: 'LE4ZG8JB0RL000002',
        car_price: 498000,
        viewing_date: addDays(now, -1),
        viewing_location: '上海浦东门店',
        status: '处理中',
        stage: '客户确认',
        registrar_id: userIds.registrar1,
        auditor_id: userIds.auditor1,
        reviewer_id: null,
        current_handler_id: userIds.appraiser1,
        queue_owner_role: 'appraiser',
        warning_level: '临期',
        due_date: addDays(now, 1),
        is_overdue: 0,
        overdue_reason: null,
        customer_confirm_status: '已确认',
        deal_followup_status: '未开始',
        deal_result: null
      },
      {
        appointment_no: 'AP202406003',
        customer_name: '王五',
        customer_phone: '13800138003',
        car_model: '奥迪A6L 2023款 45TFSI',
        car_vin: 'LFV3A24F0P3000003',
        car_price: 385000,
        viewing_date: addDays(now, -5),
        viewing_location: '广州天河门店',
        status: '处理中',
        stage: '成交跟进',
        registrar_id: userIds.registrar1,
        auditor_id: userIds.auditor1,
        reviewer_id: null,
        current_handler_id: userIds.manager1,
        queue_owner_role: 'store_manager',
        warning_level: '逾期',
        due_date: addDays(now, -2),
        is_overdue: 1,
        overdue_reason: '客户拖延确认时间，导致跟进滞后',
        customer_confirm_status: '已确认',
        deal_followup_status: '进行中',
        deal_result: null
      },
      {
        appointment_no: 'AP202406004',
        customer_name: '赵六',
        customer_phone: '13800138004',
        car_model: '丰田凯美瑞 2023款 2.5G',
        car_vin: 'LVGBH40K0PG000004',
        car_price: 219800,
        viewing_date: addDays(now, -10),
        viewing_location: '深圳南山门店',
        status: '已关闭',
        stage: '成交跟进',
        registrar_id: userIds.registrar1,
        auditor_id: userIds.auditor1,
        reviewer_id: userIds.reviewer1,
        current_handler_id: null,
        queue_owner_role: null,
        warning_level: '正常',
        due_date: addDays(now, -7),
        is_overdue: 0,
        overdue_reason: null,
        customer_confirm_status: '已确认',
        deal_followup_status: '已完成',
        deal_result: '已成交'
      },
      {
        appointment_no: 'AP202406005',
        customer_name: '钱七',
        customer_phone: '13800138005',
        car_model: '比亚迪汉EV 2024款',
        car_vin: 'LHGCR2F3XR8000005',
        car_price: 239800,
        viewing_date: addDays(now, 5),
        viewing_location: '杭州西湖门店',
        status: '处理中',
        stage: '成交跟进',
        registrar_id: userIds.registrar1,
        auditor_id: userIds.auditor1,
        reviewer_id: null,
        current_handler_id: userIds.manager1,
        queue_owner_role: 'store_manager',
        warning_level: '正常',
        due_date: addDays(now, 7),
        is_overdue: 0,
        overdue_reason: null,
        customer_confirm_status: '已确认',
        deal_followup_status: '进行中',
        deal_result: null
      },
      {
        appointment_no: 'AP202406006',
        customer_name: '孙八',
        customer_phone: '13800138006',
        car_model: '特斯拉Model 3 2024款',
        car_vin: '5YJ3E1EA0RF000006',
        car_price: 261400,
        viewing_date: addDays(now, -3),
        viewing_location: '成都锦江门店',
        status: '处理中',
        stage: '客户确认',
        registrar_id: userIds.registrar1,
        auditor_id: userIds.auditor1,
        reviewer_id: null,
        current_handler_id: userIds.appraiser1,
        queue_owner_role: 'appraiser',
        warning_level: '逾期',
        due_date: addDays(now, -1),
        is_overdue: 1,
        overdue_reason: '评估师请假，未能及时处理',
        customer_confirm_status: '已确认',
        deal_followup_status: '未开始',
        deal_result: null
      },
      {
        appointment_no: 'AP202406007',
        customer_name: '周八',
        customer_phone: '13800138007',
        car_model: '蔚来ES6 2024款',
        car_vin: 'SQRDA123456789007',
        car_price: 358000,
        viewing_date: addDays(now, 1),
        viewing_location: '武汉江汉门店',
        status: '待派发',
        stage: '看车预约',
        registrar_id: userIds.registrar1,
        auditor_id: null,
        reviewer_id: null,
        current_handler_id: null,
        queue_owner_role: 'car_consultant',
        warning_level: '正常',
        due_date: addDays(now, 2),
        is_overdue: 0,
        overdue_reason: null,
        customer_confirm_status: '未确认',
        deal_followup_status: '未开始',
        deal_result: null
      },
      {
        appointment_no: 'AP202406008',
        customer_name: '吴九',
        customer_phone: '13800138008',
        car_model: '理想L7 2024款',
        car_vin: 'L6T7724Z001234008',
        car_price: 319800,
        viewing_date: addHours(now, 20),
        viewing_location: '南京鼓楼门店',
        status: '处理中',
        stage: '看车预约',
        registrar_id: userIds.registrar1,
        auditor_id: userIds.auditor1,
        reviewer_id: null,
        current_handler_id: userIds.consultant1,
        queue_owner_role: 'car_consultant',
        warning_level: '临期',
        due_date: addHours(now, 18),
        is_overdue: 0,
        overdue_reason: null,
        customer_confirm_status: '未确认',
        deal_followup_status: '未开始',
        deal_result: null
      },
    ];

    const aptIds = {};
    appointments.forEach(a => {
      const info = insertAppointment.run(
        a.appointment_no, a.customer_name, a.customer_phone, a.car_model, a.car_vin, a.car_price,
        a.viewing_date, a.viewing_location, a.status, a.stage, a.registrar_id, a.auditor_id,
        a.reviewer_id, a.current_handler_id, a.queue_owner_role, a.warning_level, a.due_date,
        a.is_overdue, a.overdue_reason, a.customer_confirm_status, a.deal_followup_status, a.deal_result
      );
      aptIds[a.appointment_no] = info.lastInsertRowid;
    });

    console.log('📋 预约单数据插入完成');

    insertAttachment.run(
      aptIds['AP202406004'], '看车预约单.pdf', '/uploads/ap004_appointment.pdf', 'application/pdf', 1024000,
      '预约凭证', '看车预约', userIds.registrar1, '客户签字的看车预约单'
    );
    insertAttachment.run(
      aptIds['AP202406004'], '客户确认截图.png', '/uploads/ap004_confirm.png', 'image/png', 512000,
      '确认凭证', '客户确认', userIds.auditor1, '微信确认看车时间截图'
    );
    insertAttachment.run(
      aptIds['AP202406004'], '成交合同照片.jpg', '/uploads/ap004_deal.jpg', 'image/jpeg', 2048000,
      '成交证据', '成交跟进', userIds.manager1, '二手车交易合同扫描件'
    );
    insertAttachment.run(
      aptIds['AP202406004'], '付款凭证.png', '/uploads/ap004_payment.png', 'image/png', 768000,
      '付款证据', '成交跟进', userIds.manager1, '首付款转账凭证'
    );
    insertAttachment.run(
      aptIds['AP202406002'], '看车预约单.pdf', '/uploads/ap002_appointment.pdf', 'application/pdf', 980000,
      '预约凭证', '看车预约', userIds.registrar1, '预约单正本'
    );
    insertAttachment.run(
      aptIds['AP202406003'], '车辆检测报告.pdf', '/uploads/ap003_report.pdf', 'application/pdf', 1536000,
      '评估证据', '成交跟进', userIds.appraiser1, '第三方评估报告'
    );

    console.log('📎 附件数据插入完成');

    insertRecord.run(aptIds['AP202406001'], '创建预约单', null, '待派发', null, '看车预约', userIds.registrar1, 'registrar', '客户通过线上预约看车');
    insertRecord.run(aptIds['AP202406002'], '创建预约单', null, '待派发', null, '看车预约', userIds.registrar1, 'registrar', '电话预约看奔驰E级');
    insertRecord.run(aptIds['AP202406002'], '派发', '待派发', '处理中', '看车预约', '客户确认', userIds.auditor1, 'auditor', '派发给评估师刘评估进行客户确认');
    insertRecord.run(aptIds['AP202406003'], '创建预约单', null, '待派发', null, '看车预约', userIds.registrar1, 'registrar', '老客户介绍');
    insertRecord.run(aptIds['AP202406003'], '派发', '待派发', '处理中', '看车预约', '客户确认', userIds.auditor1, 'auditor', '进入客户确认阶段');
    insertRecord.run(aptIds['AP202406003'], '推进到成交跟进', '处理中', '处理中', '客户确认', '成交跟进', userIds.auditor1, 'auditor', '客户已确认，进入成交跟进阶段，由门店经理赵经理负责');
    insertRecord.run(aptIds['AP202406004'], '创建预约单', null, '待派发', null, '看车预约', userIds.registrar1, 'registrar', '线上预约');
    insertRecord.run(aptIds['AP202406004'], '派发', '待派发', '处理中', '看车预约', '客户确认', userIds.auditor1, 'auditor', '派发处理');
    insertRecord.run(aptIds['AP202406004'], '推进到成交跟进', '处理中', '处理中', '客户确认', '成交跟进', userIds.auditor1, 'auditor', '客户确认看车，进入成交跟进');
    insertRecord.run(aptIds['AP202406004'], '成交确认', '处理中', '处理中', '成交跟进', '成交跟进', userIds.manager1, 'store_manager', '客户已付款，成交确认');
    insertRecord.run(aptIds['AP202406004'], '复核归档', '处理中', '已关闭', '成交跟进', '成交跟进', userIds.reviewer1, 'reviewer', '资料齐全，已归档');
    insertRecord.run(aptIds['AP202406005'], '创建预约单', null, '待派发', null, '看车预约', userIds.registrar1, 'registrar', '线上预约比亚迪汉EV');
    insertRecord.run(aptIds['AP202406005'], '派发', '待派发', '处理中', '看车预约', '客户确认', userIds.auditor1, 'auditor', '派发评估师确认客户');
    insertRecord.run(aptIds['AP202406005'], '推进到成交跟进', '处理中', '处理中', '客户确认', '成交跟进', userIds.auditor1, 'auditor', '客户已看车，进入成交跟进');
    insertRecord.run(aptIds['AP202406006'], '创建预约单', null, '待派发', null, '看车预约', userIds.registrar1, 'registrar', '老客户推荐看特斯拉');
    insertRecord.run(aptIds['AP202406006'], '派发', '待派发', '处理中', '看车预约', '客户确认', userIds.auditor1, 'auditor', '派发给评估师');
    insertRecord.run(aptIds['AP202406007'], '创建预约单', null, '待派发', null, '看车预约', userIds.registrar1, 'registrar', '到店咨询预约蔚来ES6');
    insertRecord.run(aptIds['AP202406008'], '创建预约单', null, '待派发', null, '看车预约', userIds.registrar1, 'registrar', '预约看理想L7');
    insertRecord.run(aptIds['AP202406008'], '派发', '待派发', '处理中', '看车预约', '看车预约', userIds.auditor1, 'auditor', '临期预警，已派发给车源顾问紧急处理');

    console.log('📝 处理记录插入完成');

    insertAudit.run(aptIds['AP202406003'], '该单已逾期2天，请门店经理尽快处理成交跟进事宜', 'warning', userIds.auditor1);
    insertAudit.run(aptIds['AP202406003'], '客户表示近期资金紧张，需要延期支付，请关注', 'info', userIds.manager1);
    insertAudit.run(aptIds['AP202406006'], '评估师请假3天，已安排其他人员代办', 'info', userIds.auditor1);
    insertAudit.run(aptIds['AP202406004'], '成交资料齐全，交易流程规范', 'positive', userIds.reviewer1);
    insertAudit.run(aptIds['AP202406002'], '客户确认阶段需加快，临期预警已触发', 'warning', userIds.auditor1);

    console.log('📄 审计备注插入完成');

    insertException.run(aptIds['AP202406003'], '客户原因', '客户拖延确认时间，导致跟进滞后', userIds.manager1, userIds.auditor1, '处理中');
    insertException.run(aptIds['AP202406006'], '内部原因', '评估师请假，未能及时处理', userIds.appraiser1, userIds.auditor1, '已解决');
    insertException.run(aptIds['AP202406007'], '资料缺失', '客户身份证复印件待补', userIds.registrar1, userIds.registrar1, '待处理');

    console.log('⚠️  异常原因插入完成');

    insertTimeout.run(aptIds['AP202406003'], '成交跟进', addDays(now, -2), null, userIds.manager1, 1, 48);
    insertTimeout.run(aptIds['AP202406006'], '客户确认', addDays(now, -1), null, userIds.appraiser1, 1, 24);
    insertTimeout.run(aptIds['AP202406002'], '客户确认', addDays(now, 1), null, userIds.appraiser1, 0, 0);
    insertTimeout.run(aptIds['AP202406005'], '成交跟进', addDays(now, 7), null, userIds.manager1, 0, 0);
    insertTimeout.run(aptIds['AP202406008'], '看车预约', addHours(now, 18), null, userIds.consultant1, 0, 0);
    insertTimeout.run(aptIds['AP202406001'], '看车预约', addDays(now, 3), null, userIds.registrar1, 0, 0);

    console.log('⏰ 节点超时记录插入完成');
  });

  tx();
  console.log('\n🎉 数据库 seed 完成！');
  console.log('\n📌 演示账号：');
  console.log('   看车预约登记员: registrar1 / 123456');
  console.log('   看车预约审核主管: auditor1 / 123456');
  console.log('   二手车交易平台复核负责人: reviewer1 / 123456');
  console.log('   车源顾问: consultant1 / 123456');
  console.log('   评估师: appraiser1 / 123456');
  console.log('   门店经理: manager1 / 123456');
  console.log('\n📊 四类演示数据：');
  console.log('   1. 待派发 - 等待派发处理');
  console.log('   2. 处理中-看车预约 - 车源顾问队列');
  console.log('   3. 处理中-客户确认 - 评估师队列');
  console.log('   4. 处理中-成交跟进 - 门店经理队列');
  console.log('   5. 已关闭 - 已复核归档');

  db.close();
}

seed();
