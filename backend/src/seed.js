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
    followup_type: 'return_visit', urgency: 'normal', title: '张三-贷后回访-联系方式变更核实',
    status: 'pending_correction',
    current_handler: 'U001', current_role: 'registrar',
    deadline: now.add(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U001',
    description: '贷款回访跟进，客户还款正常但联系方式变更需核实',
    version: 2,
  },
  {
    id: 'F202606002', customer_name: '李四', loan_no: 'LN202601002', loan_amount: 1200000,
    followup_type: 'risk_warning', urgency: 'approaching', title: '李四-风险预警-经营异常抵押物波动',
    status: 'under_review',
    current_handler: 'U003', current_role: 'reviewer',
    deadline: now.add(5, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U005',
    description: '风险预警：客户经营异常，需风控核实还款能力，抵押物价值波动',
    version: 3,
  },
  {
    id: 'F202606003', customer_name: '王五', loan_no: 'LN202601003', loan_amount: 300000,
    followup_type: 'collection', urgency: 'overdue', title: '王五-催收跟进-逾期15天协商还款',
    status: 'completed',
    current_handler: 'U003', current_role: 'reviewer',
    deadline: now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U005',
    description: '催收跟进：客户已逾期15天，已完成催收协商并达成还款计划',
    version: 4,
  },
  {
    id: 'F202606004', customer_name: '赵六', loan_no: 'LN202601004', loan_amount: 800000,
    followup_type: 'return_visit', urgency: 'approaching', title: '赵六-贷后回访-大额贷款用途核查',
    status: 'pending_audit',
    current_handler: 'U002', current_role: 'supervisor',
    deadline: now.add(6, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U004',
    description: '贷后回访：客户大额贷款使用情况核查，正常还款中',
    version: 1,
  },
  {
    id: 'F202606005', customer_name: '孙七', loan_no: 'LN202601005', loan_amount: 2000000,
    followup_type: 'risk_warning', urgency: 'overdue', title: '孙七-风险预警-高额度抵押物波动',
    status: 'pending_audit',
    current_handler: 'U002', current_role: 'supervisor',
    deadline: now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U005',
    description: '高风险预警：抵押物价值波动较大，已逾期1天需紧急处理',
    version: 1,
  },
  {
    id: 'F202606006', customer_name: '周八', loan_no: 'LN202601006', loan_amount: 150000,
    followup_type: 'collection', urgency: 'approaching', title: '周八-催收跟进-小额逾期联系记录补充',
    status: 'pending_correction',
    current_handler: 'U001', current_role: 'registrar',
    deadline: now.add(8, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U001',
    description: '小额催收：客户已逾期3天，需补充联系记录和催收证据',
    version: 2,
  },
  {
    id: 'F202606007', customer_name: '吴九', loan_no: 'LN202601007', loan_amount: 650000,
    followup_type: 'return_visit', urgency: 'normal', title: '吴九-贷后回访-经营状况良好',
    status: 'under_review',
    current_handler: 'U003', current_role: 'reviewer',
    deadline: now.add(10, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U005',
    description: '正常回访：客户经营良好，按计划还款中，材料齐全',
    version: 2,
  },
  {
    id: 'F202606008', customer_name: '郑十', loan_no: 'LN202601008', loan_amount: 950000,
    followup_type: 'risk_warning', urgency: 'overdue', title: '郑十-风险预警-逾期征兆提前介入',
    status: 'pending_audit',
    current_handler: 'U002', current_role: 'supervisor',
    deadline: now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U005',
    description: '逾期风险预警：客户已出现逾期征兆，需提前介入，已逾期3天',
    version: 1,
  },
  {
    id: 'F202606009', customer_name: '钱十一', loan_no: 'LN202601009', loan_amount: 450000,
    followup_type: 'return_visit', urgency: 'normal', title: '钱十一-贷后回访-新客户首次回访',
    status: 'draft',
    current_handler: 'U001', current_role: 'registrar',
    deadline: now.add(7, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U004',
    description: '新贷款客户首次回访，材料正在收集中',
    version: 1,
  },
  {
    id: 'F202606010', customer_name: '冯十二', loan_no: 'LN202601010', loan_amount: 280000,
    followup_type: 'collection', urgency: 'approaching', title: '冯十二-催收跟进-风控中段证据链补正',
    status: 'pending_correction',
    current_handler: 'U005', current_role: 'risk_auditor',
    deadline: now.add(15, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U005',
    description: '催收跟进：风控审核中段退回补正，需补充更多催收证据链',
    version: 3,
  },
  {
    id: 'F202606011', customer_name: '褚十三', loan_no: 'LN202601011', loan_amount: 1100000,
    followup_type: 'risk_warning', urgency: 'normal', title: '褚十三-风险预警-追加担保缓释',
    status: 'completed',
    current_handler: 'U003', current_role: 'reviewer',
    deadline: now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U005',
    description: '风险预警办结：客户追加担保，风险缓释，已归档',
    version: 5,
  },
  {
    id: 'F202606012', customer_name: '卫十四', loan_no: 'LN202601012', loan_amount: 520000,
    followup_type: 'return_visit', urgency: 'approaching', title: '卫十四-贷后回访-临期尽快审核',
    status: 'pending_audit',
    current_handler: 'U002', current_role: 'supervisor',
    deadline: now.add(20, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    responsible_person: 'U004',
    description: '贷后回访：临期单据，需尽快审核',
    version: 1,
  },
];

const insertOrder = db.prepare(`
  INSERT INTO followup_orders
  (id, customer_name, loan_no, loan_amount, followup_type, urgency, title, status, current_handler, current_role, deadline, responsible_person, description, version, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
for (const o of orders) {
  const ts = now.format('YYYY-MM-DD HH:mm:ss');
  insertOrder.run(o.id, o.customer_name, o.loan_no, o.loan_amount, o.followup_type, o.urgency, o.title, o.status, o.current_handler, o.current_role, o.deadline, o.responsible_person, o.description, o.version, ts, ts);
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
  { id: 'A009', order_id: 'F202606010', name: '第一次催收记录.docx', type: 'document', uploaded_by: 'U005' },
  { id: 'A010', order_id: 'F202606011', name: '追加担保合同.pdf', type: 'document', uploaded_by: 'U005' },
  { id: 'A011', order_id: 'F202606011', name: '风险缓释评估报告.pdf', type: 'document', uploaded_by: 'U005' },
  { id: 'A012', order_id: 'F202606012', name: '客户访谈记录.docx', type: 'document', uploaded_by: 'U004' },
  { id: 'A013', order_id: 'F202606009', name: '客户身份证复印件.pdf', type: 'document', uploaded_by: 'U001' },
  { id: 'A014', order_id: 'F202606009', name: '贷后回访表（初稿）.xlsx', type: 'spreadsheet', uploaded_by: 'U001' },
  { id: 'A015', order_id: 'F202606006', name: '第二次联系记录.docx', type: 'document', uploaded_by: 'U001' },
  { id: 'A016', order_id: 'F202606006', name: '上门催收照片.jpg', type: 'image', uploaded_by: 'U001' },
  { id: 'A017', order_id: 'F202606010', name: '第三方佐证材料.pdf', type: 'document', uploaded_by: 'U005' },
  { id: 'A018', order_id: 'F202606010', name: '催收短信截图.png', type: 'image', uploaded_by: 'U005' },
  { id: 'A019', order_id: 'F202606007', name: '贷后回访报告.pdf', type: 'document', uploaded_by: 'U004' },
  { id: 'A020', order_id: 'F202606007', name: '还款流水截图.png', type: 'image', uploaded_by: 'U004' },
  { id: 'A021', order_id: 'F202606003', name: '到账凭证.jpg', type: 'image', uploaded_by: 'U003' },
  { id: 'A022', order_id: 'F202606011', name: '担保公证书.pdf', type: 'document', uploaded_by: 'U005' },
  { id: 'A023', order_id: 'F202606011', name: '归档确认单.pdf', type: 'document', uploaded_by: 'U003' },
];

const insertAttach = db.prepare('INSERT INTO attachments (id, order_id, name, type, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)');
for (const a of attachments) insertAttach.run(a.id, a.order_id, a.name, a.type, a.uploaded_by, now.format('YYYY-MM-DD HH:mm:ss'));

const records = [
  { id: 'R001', order_id: 'F202606001', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '已完成首次回访登记，提交审核' },
  { id: 'R002', order_id: 'F202606001', from_status: 'pending_audit', to_status: 'pending_correction', action: 'reject', handler: 'U002', handler_role: 'supervisor', opinion: '回访材料不完整，缺少联系方式变更的书面证明，请补正' },
  { id: 'R003', order_id: 'F202606003', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '催收材料已收集完整，提交审核' },
  { id: 'R004', order_id: 'F202606003', from_status: 'pending_audit', to_status: 'under_review', action: 'approve', handler: 'U002', handler_role: 'supervisor', opinion: '材料齐全，催收措施得当，提交复核' },
  { id: 'R005', order_id: 'F202606003', from_status: 'under_review', to_status: 'completed', action: 'archive', handler: 'U003', handler_role: 'reviewer', opinion: '催收流程规范，客户已达成还款协议，予以归档办结' },
  { id: 'R006', order_id: 'F202606002', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '风险预警材料已登记，提交审核' },
  { id: 'R007', order_id: 'F202606002', from_status: 'pending_audit', to_status: 'pending_correction', action: 'reject', handler: 'U002', handler_role: 'supervisor', opinion: '风控材料不足，请补充最新经营数据' },
  { id: 'R008', order_id: 'F202606002', from_status: 'pending_correction', to_status: 'pending_audit', action: 'resubmit', handler: 'U005', handler_role: 'risk_auditor', opinion: '已补充经营调查报告和抵押物评估报告，重新提交' },
  { id: 'R009', order_id: 'F202606002', from_status: 'pending_audit', to_status: 'under_review', action: 'approve', handler: 'U002', handler_role: 'supervisor', opinion: '风险情况属实，建议降低授信额度，提交复核' },
  { id: 'R010', order_id: 'F202606006', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '催收记录已登记，提交审核' },
  { id: 'R011', order_id: 'F202606006', from_status: 'pending_audit', to_status: 'pending_correction', action: 'reject', handler: 'U002', handler_role: 'supervisor', opinion: '联系记录不足，至少需要3次有效联系记录，请补正' },
  { id: 'R012', order_id: 'F202606004', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '回访材料已收集，提交审核' },
  { id: 'R013', order_id: 'F202606005', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '高风险预警已登记，提交审核' },
  { id: 'R014', order_id: 'F202606007', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '正常回访材料已提交' },
  { id: 'R015', order_id: 'F202606007', from_status: 'pending_audit', to_status: 'under_review', action: 'approve', handler: 'U002', handler_role: 'supervisor', opinion: '回访情况正常，提交复核' },
  { id: 'R016', order_id: 'F202606008', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '逾期风险预警已登记' },
  { id: 'R017', order_id: 'F202606010', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '催收材料已提交' },
  { id: 'R018', order_id: 'F202606010', from_status: 'pending_audit', to_status: 'under_review', action: 'approve', handler: 'U002', handler_role: 'supervisor', opinion: '材料基本齐全，提交风控审核' },
  { id: 'R019', order_id: 'F202606010', from_status: 'under_review', to_status: 'pending_correction', action: 'reject', handler: 'U005', handler_role: 'risk_auditor', opinion: '证据链不完整，缺少第三方佐证材料，需补充' },
  { id: 'R020', order_id: 'F202606011', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '风险预警材料已提交' },
  { id: 'R021', order_id: 'F202606011', from_status: 'pending_audit', to_status: 'under_review', action: 'approve', handler: 'U002', handler_role: 'supervisor', opinion: '风险属实，客户已追加担保' },
  { id: 'R022', order_id: 'F202606011', from_status: 'under_review', to_status: 'pending_correction', action: 'reject', handler: 'U003', handler_role: 'reviewer', opinion: '担保合同缺少公证文件，请补正' },
  { id: 'R023', order_id: 'F202606011', from_status: 'pending_correction', to_status: 'under_review', action: 'resubmit', handler: 'U005', handler_role: 'risk_auditor', opinion: '已补充公证书，重新提交复核' },
  { id: 'R024', order_id: 'F202606011', from_status: 'under_review', to_status: 'completed', action: 'archive', handler: 'U003', handler_role: 'reviewer', opinion: '风险缓释措施到位，归档办结' },
  { id: 'R025', order_id: 'F202606012', from_status: 'draft', to_status: 'pending_audit', action: 'submit', handler: 'U001', handler_role: 'registrar', opinion: '回访材料已提交' },
  { id: 'R026', order_id: 'F202606009', from_status: 'draft', to_status: 'draft', action: 'create', handler: 'U001', handler_role: 'registrar', opinion: '草稿创建，材料收集整理中，待完善后提交' },
  { id: 'R027', order_id: 'F202606007', from_status: 'under_review', to_status: 'under_review', action: 'review', handler: 'U003', handler_role: 'reviewer', opinion: '复核中：已审核回访材料，情况属实，待归档确认' },
];

const insertRecord = db.prepare('INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
for (const r of records) insertRecord.run(r.id, r.order_id, r.from_status, r.to_status, r.action, r.handler, r.handler_role, r.opinion, now.format('YYYY-MM-DD HH:mm:ss'));

const auditNotes = [
  { id: 'N001', order_id: 'F202606001', note: '需重点关注客户新联系方式的真实性，建议电话回访核实', created_by: 'U002' },
  { id: 'N002', order_id: 'F202606002', note: '抵押物评估报告显示价值下降约15%，需持续关注市值变化', created_by: 'U005' },
  { id: 'N003', order_id: 'F202606002', note: '客户经营异常，建议实地走访核实，补充风控措施', created_by: 'U002' },
  { id: 'N004', order_id: 'F202606003', note: '催收过程合规，无违规记录，协商方案合理可行', created_by: 'U003' },
  { id: 'N005', order_id: 'F202606003', note: '还款计划已落实，首笔还款已到账，风险可控', created_by: 'U002' },
  { id: 'N006', order_id: 'F202606005', note: '此单属高优先级，需本周内完成处理，避免扩大损失', created_by: 'U005' },
  { id: 'N007', order_id: 'F202606006', note: '客户失联，建议尝试联系紧急联系人或上门核实', created_by: 'U002' },
  { id: 'N008', order_id: 'F202606008', note: '已逾期3天，需立即启动催收程序，同步登记台账', created_by: 'U003' },
  { id: 'N009', order_id: 'F202606010', note: '证据链完整性是重点，需确保催收流程合规可追溯', created_by: 'U005' },
  { id: 'N010', order_id: 'F202606011', note: '追加担保后风险缓释效果明显，可正常归档', created_by: 'U003' },
  { id: 'N011', order_id: 'F202606012', note: '临期单据，请优先处理，避免逾期', created_by: 'U002' },
  { id: 'N012', order_id: 'F202606009', note: '草稿状态，需补充客户身份证复印件和贷后回访表后再提交', created_by: 'U001' },
  { id: 'N013', order_id: 'F202606009', note: '首次贷后回访客户配合度高，但材料尚未齐全，建议尽快补全', created_by: 'U004' },
  { id: 'N014', order_id: 'F202606007', note: '复核中：客户经营状况稳定，抵押物足值，整体风险可控，建议正常办结', created_by: 'U003' },
  { id: 'N015', order_id: 'F202606007', note: '已核查所有附件材料，现场照片显示经营情况良好', created_by: 'U002' },
];

const insertNote = db.prepare('INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)');
for (const n of auditNotes) insertNote.run(n.id, n.order_id, n.note, n.created_by, now.format('YYYY-MM-DD HH:mm:ss'));

const exceptions = [
  { id: 'E001', order_id: 'F202606001', reason: '缺少联系方式变更的书面证明材料', type: 'missing_material', created_by: 'U002' },
  { id: 'E002', order_id: 'F202606006', reason: '联系记录不足，至少需要3次有效联系记录', type: 'insufficient_evidence', created_by: 'U002' },
  { id: 'E003', order_id: 'F202606005', reason: '节点处理已逾期1天，请加快处理', type: 'timeout', created_by: 'U003' },
  { id: 'E004', order_id: 'F202606008', reason: '节点处理已逾期3天，需立即处理并说明原因', type: 'timeout', created_by: 'U003' },
  { id: 'E005', order_id: 'F202606002', reason: '第一次提交缺少最新经营数据', type: 'missing_material', created_by: 'U002' },
  { id: 'E006', order_id: 'F202606010', reason: '证据链不完整，缺少第三方佐证材料', type: 'insufficient_evidence', created_by: 'U005' },
  { id: 'E007', order_id: 'F202606011', reason: '担保合同缺少公证文件，不符合归档要求', type: 'missing_material', created_by: 'U003' },
  { id: 'E008', order_id: 'F202606007', reason: '客户经营场所已搬迁，新地址工商变更正在办理中，已说明情况', type: 'other', created_by: 'U003' },
];

const insertException = db.prepare('INSERT INTO exception_reasons (id, order_id, reason, type, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)');
for (const e of exceptions) insertException.run(e.id, e.order_id, e.reason, e.type, e.created_by, now.format('YYYY-MM-DD HH:mm:ss'));

console.log('Seed data inserted successfully!');
console.log('Total orders:', orders.length);
console.log('  - draft (草稿):', orders.filter(o => o.status === 'draft').length);
console.log('  - pending_audit (待审核):', orders.filter(o => o.status === 'pending_audit').length);
console.log('  - pending_correction (待补正):', orders.filter(o => o.status === 'pending_correction').length);
console.log('  - under_review (复核中):', orders.filter(o => o.status === 'under_review').length);
console.log('  - completed (办结):', orders.filter(o => o.status === 'completed').length);
console.log('  - 正常 / 临期 / 逾期: 已按 deadline 计算');
console.log('\nUsers:');
for (const u of users) {
  console.log(`  ${u.name} (${u.role}): token=${u.token}`);
}
db.close();
