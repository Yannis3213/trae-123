import db, { save } from './db.js';
import bcrypt from 'bcryptjs';

const hashedPassword = bcrypt.hashSync('123456', 10);

const insertUser = db.prepare(
  `INSERT OR IGNORE INTO users (username, password, role, display_name) VALUES (?, ?, ?, ?)`
);

const seed = db.transaction(() => {
  insertUser.run('ticket01', hashedPassword, 'ticket_staff', '票务小王');
  insertUser.run('dispatch01', hashedPassword, 'dispatcher', '调度小李');
  insertUser.run('manager01', hashedPassword, 'manager', '经理老张');

  const users = db.prepare('SELECT id, username, role FROM users').all() as any[];
  const ticketUser = users.find((u: any) => u.username === 'ticket01')!;
  const dispatchUser = users.find((u: any) => u.username === 'dispatch01')!;
  const managerUser = users.find((u: any) => u.username === 'manager01')!;

  const insertComplaint = db.prepare(
    `INSERT INTO complaints (complaint_no, tourist_name, tourist_phone, scenic_spot, complaint_type, complaint_content, status, priority, assigned_to, created_by, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const insertRecord = db.prepare(
    `INSERT INTO processing_records (complaint_id, action_type, operator_id, remark) VALUES (?, ?, ?, ?)`
  );

  const insertException = db.prepare(
    `INSERT INTO exception_reasons (complaint_id, reason_type, description) VALUES (?, ?, ?)`
  );

  const insertNote = db.prepare(
    `INSERT INTO audit_notes (complaint_id, author_id, content) VALUES (?, ?, ?)`
  );

  const insertNotification = db.prepare(
    `INSERT INTO notifications (user_id, title, content, type, related_complaint_id) VALUES (?, ?, ?, ?, ?)`
  );

  // 1. 顺利流转
  const c1 = insertComplaint.run(
    'TS2506010001', '张三', '13800001111', '西湖景区', '服务态度', '景区售票处工作人员态度恶劣，拒绝解答游客问题',
    'verify_passed', 'normal', dispatchUser.id, ticketUser.id, 3
  );
  const c1Id = c1.lastInsertRowid as number;
  insertRecord.run(c1Id, 'create', ticketUser.id, '创建投诉工单');
  insertRecord.run(c1Id, 'process', dispatchUser.id, '已核实情况，证据充分');
  insertRecord.run(c1Id, 'review_pass', managerUser.id, '复核通过，处理得当');
  insertRecord.run(c1Id, 'visit', managerUser.id, '游客对处理结果满意，闭环回访完成');
  insertNotification.run(ticketUser.id, '工单审核通过', '投诉工单 TS2506010001 已审核通过', 'success', c1Id);
  insertNotification.run(dispatchUser.id, '工单审核通过', '投诉工单 TS2506010001 已审核通过', 'success', c1Id);

  // 2. 缺证据
  const c2 = insertComplaint.run(
    'TS2506020002', '李四', '13800002222', '千岛湖景区', '设施问题', '景区厕所设施损坏，长期无人维修',
    'verify_failed', 'high', dispatchUser.id, ticketUser.id, 2
  );
  const c2Id = c2.lastInsertRowid as number;
  insertRecord.run(c2Id, 'create', ticketUser.id, '创建投诉工单');
  insertRecord.run(c2Id, 'review_fail', dispatchUser.id, '证据材料不完整，需要补正照片');
  insertException.run(c2Id, 'missing_evidence', '证据材料不完整，缺少现场照片');
  insertNotification.run(ticketUser.id, '工单审核未通过', '投诉工单 TS2506020002 证据不足，需要补正', 'warning', c2Id);

  // 3. 逾期
  const c3 = insertComplaint.run(
    'TS2506030003', '王五', '13800003333', '灵隐寺景区', '安全隐患', '景区山路护栏损坏，存在严重安全隐患',
    'pending_verify', 'urgent', null, ticketUser.id, 1
  );
  const c3Id = c3.lastInsertRowid as number;
  insertRecord.run(c3Id, 'create', ticketUser.id, '创建投诉工单');
  insertException.run(c3Id, 'overdue', '工单超过处理时限，尚未分配处理人员');
  insertNotification.run(dispatchUser.id, '工单逾期提醒', '投诉工单 TS2506030003 超过处理时限', 'warning', c3Id);

  // 4. 退回补正
  const c4 = insertComplaint.run(
    'TS2506040004', '赵六', '13800004444', '西溪湿地景区', '价格投诉', '景区内餐饮价格虚高，存在宰客行为',
    'verify_failed', 'normal', dispatchUser.id, ticketUser.id, 2
  );
  const c4Id = c4.lastInsertRowid as number;
  insertRecord.run(c4Id, 'create', ticketUser.id, '创建投诉工单');
  insertRecord.run(c4Id, 'process', dispatchUser.id, '已初步处理');
  insertRecord.run(c4Id, 'return', managerUser.id, '处理结果不完善，需退回补正');
  insertException.run(c4Id, 'return', '管理员退回：处理方案不合理，需要重新制定');
  insertNote.run(c4Id, managerUser.id, '建议与餐饮商家沟通，制定合理定价方案');
  insertNotification.run(ticketUser.id, '工单已退回', '投诉工单 TS2506040004 已被退回，请补正', 'warning', c4Id);

  // 5. 状态冲突
  const c5 = insertComplaint.run(
    'TS2506050005', '孙七', '13800005555', '宋城景区', '服务质量', '景区导游服务态度差，强制消费',
    'pending_verify', 'high', null, ticketUser.id, 1
  );
  const c5Id = c5.lastInsertRowid as number;
  insertRecord.run(c5Id, 'create', ticketUser.id, '创建投诉工单');
  insertException.run(c5Id, 'conflict', '同类投诉已存在，可能为重复投诉');
  insertNote.run(c5Id, dispatchUser.id, '需确认是否与 TS2506010001 为同类投诉');
  insertNotification.run(managerUser.id, '状态冲突提醒', '投诉工单 TS2506050005 存在状态冲突', 'warning', c5Id);

  console.log('Seed data inserted successfully!');
  console.log('Demo accounts:');
  console.log('  ticket01 / 123456 (票务小王)');
  console.log('  dispatch01 / 123456 (调度小李)');
  console.log('  manager01 / 123456 (经理老张)');
  console.log('Demo complaints:');
  console.log('  TS2506010001 - 顺利流转 (verify_passed)');
  console.log('  TS2506020002 - 缺证据 (verify_failed)');
  console.log('  TS2506030003 - 逾期 (pending_verify)');
  console.log('  TS2506040004 - 退回补正 (verify_failed)');
  console.log('  TS2506050005 - 状态冲突 (pending_verify)');
});

seed();
save();
process.exit(0);
