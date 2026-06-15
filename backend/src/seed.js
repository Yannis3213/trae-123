import { getDb, initSchema } from './db.js';
import dayjs from 'dayjs';

const db = getDb();
initSchema(db);

db.exec('DELETE FROM exception_reasons; DELETE FROM audit_notes; DELETE FROM processing_records; DELETE FROM attachments; DELETE FROM followup_orders; DELETE FROM users;');

const users = [
  { id: 'U001', name: '张明', role: 'registrar', token: 'token-registrar' },
  { id: 'U002', name: '李华', role: 'supervisor', token: 'token-supervisor' },
  { id: 'U003', name: '王芳', role: 'reviewer', token: 'token-reviewer' },
  { id: 'U004', name: '陈勇', role: 'credit_officer', token: 'token-credit' },
  { id: 'U005', name: '赵静', role: 'risk_auditor', token: 'token-risk' },
];

const insertUser = db.prepare('INSERT INTO users (id, name, role, token) VALUES (?, ?, ?, ?)');
for (const u of users) insertUser.run(u.id, u.name, u.role, u.token);

const now = dayjs();
const orders = [
  {
    id: 'F202606001', customer_name: '张三', loan_no: 'LN202601001', loan_amount: 500000,
    followup_type: 'return_visit', status: 'pending_correction',
    current_handler: 'U001', current_role: 'registrar',
    deadline: now.add(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U001',
    description: '贷款回访跟进，客户还款正常但联系方式变更需核实',
    version: 2,
  },
  {
    id: 'F202606002', customer_name: '李四', loan_no: 'LN202601002', loan_amount: 1200000,
    followup_type: 'risk_warning', status: 'under_review',
    current_handler: 'U003', current_role: 'reviewer',
    deadline: now.add(3, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U002',
    description: '风险预警：客户经营异常，需风控核实还款能力',
    version: 1,
  },
  {
    id: 'F202606003', customer_name: '王五', loan_no: 'LN202601003', loan_amount: 300000,
    followup_type: 'collection', status: 'completed',
    current_handler: 'U003', current_role: 'reviewer',
    deadline: now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U002',
    description: '催收跟进：客户已逾期15天，已完成催收协商',
    version: 3,
  },
  {
    id: 'F202606004', customer_name: '赵六', loan_no: 'LN202601004', loan_amount: 800000,
    followup_type: 'return_visit', status: 'pending_audit',
    current_handler: 'U002', current_role: 'supervisor',
    deadline: now.add(5, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U001',
    description: '贷后回访：客户大额贷款使用情况核查',
    version: 1,
  },
  {
    id: 'F202606005', customer_name: '孙七', loan_no: 'LN202601005', loan_amount: 2000000,
    followup_type: 'risk_warning', status: 'pending_audit',
    current_handler: 'U002', current_role: 'supervisor',
    deadline: now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U005',
    description: '高风险预警：抵押物价值波动较大，需紧急处理',
    version: 1,
  },
  {
    id: 'F202606006', customer_name: '周八', loan_no: 'LN202601006', loan_amount: 150000,
    followup_type: 'collection', status: 'pending_correction',
    current_handler: 'U001', current_role: 'registrar',
    deadline: now.add(12, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U001',
    description: '小额催收：客户已逾期3天，需补充联系记录',
    version: 2,
  },
  {
    id: 'F202606007', customer_name: '吴九', loan_no: 'LN202601007', loan_amount: 650000,
    followup_type: 'return_visit', status: 'under_review',
    current_handler: 'U003', current_role: 'reviewer',
    deadline: now.add(7, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U002',
    description: '正常回访：客户经营良好，按计划还款中',
    version: 1,
  },
  {
    id: 'F202606008', customer_name: '郑十', loan_no: 'LN202601008', loan_amount: 950000,
    followup_type: 'risk_warning', status: 'pending_audit',
    current_handler: 'U002', current_role: 'supervisor',
    deadline: now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U005',
    description: '逾期风险预警：客户已出现逾期征兆，需提前介入',
    version: 1,
  },
];

const insertOrder = db.prepare(`
  INSERT INTO followup_orders
  (id, customer_name, loan_no, loan_amount, followup_type, status, current_handler, current_role, deadline, responsible_person, description, version, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
for (const o of orders) {
  const ts = now.format('YYYY-MM-DD HH:mm:ss');
  insertOrder.run(o.id, o.customer_name, o.loan_no, o.loan_amount, o.followup_type, o.status, o.current_handler, o.current_role, o.deadline, o.responsible_person, o.description, o.version, ts, ts);
}

const attachments = [
  { id: 'A001', order_id: 'F202606001', name: '回访记录.pdf', type: 'document', uploaded_by: 'U001' },
  { id: 'A002', order_id: 'F202606002', name: '经营调查报告.docx', type: 'document', uploaded_by: 'U005' },
  { id: 'A003', order_id: 'F202606002', name: '抵押物评估报告.pdf', type: 'document', uploaded_by: 'U005' },
  { id: 'A004', order_id: 'F202606003', name: '催收通话录音.mp3', type: 'audio', uploaded_by: 'U002' },
  { id: 'A005', order_id: 'F202606003', name: '还款协商协议.pdf', type: 'document', uploaded_by: 'U002' },
  { id: 'A006', order_id: 'F202606004', name: '贷款用途凭证.jpg', type: 'image', uploaded_by: 'U001' },
  { id: 'A007', order_id: 'F202606005', name: '风险预警通知.pdf', type: 'document', uploaded_by: 'U005' },
  { id: 'A008', order_id: 'F202606007', name: '现场检查照片.zip', type: 'archive', uploaded_by: 'U004' },
];

const insertAttach = db.prepare('INSERT INTO attachments (id, order_id, name, type, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)');
for (const a of attachments) insertAttach.run(a.id, a.order_id, a.name, a.type, a.uploaded_by, now.format('YYYY-MM-DD HH:mm:ss'));

const records = [
  { id: 'R001', order_id: 'F202606001', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '已完成首次回访登记，提交审核' },
  { id: 'R002', order_id: 'F202606001', from_status: 'pending_audit', to_status: 'pending_correction', action: 'reject', handler: 'U002', handler_role: 'supervisor', opinion: '回访材料不完整，缺少联系方式变更证明，请补正' },
  { id: 'R003', order_id: 'F202606003', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '催收材料已收集完整，提交审核' },
  { id: 'R004', order_id: 'F202606003', from_status: 'pending_audit', to_status: 'under_review', action: 'approve', handler: 'U002', handler_role: 'supervisor', opinion: '材料齐全，催收措施得当，提交复核' },
  { id: 'R005', order_id: 'F202606003', from_status: 'under_review', to_status: 'completed', action: 'archive', handler: 'U003', handler_role: 'reviewer', opinion: '催收流程规范，客户已达成还款协议，予以归档' },
  { id: 'R006', order_id: 'F202606002', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '风险预警材料已登记，提交审核' },
  { id: 'R007', order_id: 'F202606002', from_status: 'pending_audit', to_status: 'under_review', action: 'approve', handler: 'U002', handler_role: 'supervisor', opinion: '风险情况属实，建议降低授信额度，提交复核' },
  { id: 'R008', order_id: 'F202606006', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '催收记录已登记，提交审核' },
  { id: 'R009', order_id: 'F202606006', from_status: 'pending_audit', to_status: 'pending_correction', action: 'reject', handler: 'U002', handler_role: 'supervisor', opinion: '催收记录不完整，缺少两次以上联系记录，请补正' },
  { id: 'R010', order_id: 'F202606004', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '回访材料已收集，提交审核' },
  { id: 'R011', order_id: 'F202606005', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '高风险预警已登记，提交审核' },
  { id: 'R012', order_id: 'F202606007', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '正常回访材料已提交' },
  { id: 'R013', order_id: 'F202606007', from_status: 'pending_audit', to_status: 'under_review', action: 'approve', handler: 'U002', handler_role: 'supervisor', opinion: '回访情况正常，提交复核' },
  { id: 'R014', order_id: 'F202606008', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '逾期风险预警已登记' },
];

const insertRecord = db.prepare('INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
for (const r of records) insertRecord.run(r.id, r.order_id, r.from_status, r.to_status, r.action, r.handler, r.handler_role, r.opinion, now.format('YYYY-MM-DD HH:mm:ss'));

const auditNotes = [
  { id: 'N001', order_id: 'F202606001', note: '需重点关注客户新联系方式的真实性', created_by: 'U002' },
  { id: 'N002', order_id: 'F202606002', note: '抵押物评估报告显示价值下降约15%，需持续关注', created_by: 'U005' },
  { id: 'N003', order_id: 'F202606003', note: '催收过程合规，无违规记录', created_by: 'U003' },
  { id: 'N004', order_id: 'F202606005', note: '此单属高优先级，需本周内完成处理', created_by: 'U005' },
  { id: 'N005', order_id: 'F202606006', note: '客户失联，建议尝试联系紧急联系人', created_by: 'U002' },
];

const insertNote = db.prepare('INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)');
for (const n of auditNotes) insertNote.run(n.id, n.order_id, n.note, n.created_by, now.format('YYYY-MM-DD HH:mm:ss'));

const exceptions = [
  { id: 'E001', order_id: 'F202606001', reason: '缺少联系方式变更的书面证明材料', type: 'missing_material', created_by: 'U002' },
  { id: 'E002', order_id: 'F202606006', reason: '联系记录不足，至少需要3次有效联系记录', type: 'insufficient_evidence', created_by: 'U002' },
  { id: 'E003', order_id: 'F202606005', reason: '节点处理已逾期1天，请加快处理', type: 'timeout', created_by: 'U003' },
  { id: 'E004', order_id: 'F202606008', reason: '节点处理已逾期3天，需立即处理并说明原因', type: 'timeout', created_by: 'U003' },
];

const insertException = db.prepare('INSERT INTO exception_reasons (id, order_id, reason, type, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)');
for (const e of exceptions) insertException.run(e.id, e.order_id, e.reason, e.type, e.created_by, now.format('YYYY-MM-DD HH:mm:ss'));

console.log('Seed data inserted successfully!');
console.log('Users:');
for (const u of users) {
  console.log(`  ${u.name} (${u.role}): token=${u.token}`);
}
db.close();
