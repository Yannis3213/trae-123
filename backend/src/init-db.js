import { initDatabase, getDb } from './db.js';

const db = initDatabase();

const users = [
  { id: 'u_requester', name: '张报销', role: 'requester', department: '市场部' },
  { id: 'u_accountant', name: '李会计', role: 'accountant', department: '财务部' },
  { id: 'u_manager', name: '王经理', role: 'manager', department: '财务部' },
];

const insertUser = db.prepare(
  'INSERT OR IGNORE INTO users (id, name, role, department) VALUES (?, ?, ?, ?)'
);
users.forEach(u => insertUser.run(u.id, u.name, u.role, u.department));

const now = new Date();
const iso = d => d.toISOString().slice(0, 19).replace('T', ' ');

function daysFromNow(n) {
  const d = new Date(now);
  d.setDate(d.getDate() + n);
  return iso(d);
}

function daysAgo(n) {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  return iso(d);
}

const adjustments = [
  {
    id: 'ba_001',
    batch_no: null,
    source: 'online',
    doc_no: 'BA-2026-0001',
    title: '市场部Q2活动推广预算追加',
    department: '市场部',
    requester_id: 'u_requester',
    current_handler_id: 'u_requester',
    responsible_person: '张报销',
    priority: 'high',
    deadline: daysFromNow(5),
    original_budget: 100000,
    adjust_amount: 50000,
    adjust_reason: '618大促活动效果超预期，需追加投放预算',
    status: 'draft',
    version: 1,
    return_reason: null,
    process_result: null,
    audit_remark: null,
    exception_tags: JSON.stringify([]),
  },
  {
    id: 'ba_002',
    batch_no: 'BATCH-2026-001',
    source: 'import_excel',
    doc_no: 'BA-2026-0002',
    title: '销售部差旅费预算调整',
    department: '销售部',
    requester_id: 'u_requester',
    current_handler_id: 'u_requester',
    responsible_person: '张报销',
    priority: 'normal',
    deadline: daysFromNow(3),
    original_budget: 80000,
    adjust_amount: -10000,
    adjust_reason: 'Q2出差计划减少，下调差旅费预算',
    status: 'returned',
    version: 2,
    return_reason: '缺少出差计划变更说明附件，请补充后重新提交',
    process_result: null,
    audit_remark: '第一次提交时附件不全',
    exception_tags: JSON.stringify(['missing_attachment']),
  },
  {
    id: 'ba_003',
    batch_no: 'BATCH-2026-001',
    source: 'import_excel',
    doc_no: 'BA-2026-0003',
    title: '研发部云服务器费用预算追加',
    department: '研发部',
    requester_id: 'u_requester',
    current_handler_id: 'u_accountant',
    responsible_person: '张报销',
    priority: 'urgent',
    deadline: daysAgo(1),
    original_budget: 200000,
    adjust_amount: 80000,
    adjust_reason: '新业务上线服务器资源扩容',
    status: 'submitted',
    version: 1,
    return_reason: null,
    process_result: null,
    audit_remark: null,
    exception_tags: JSON.stringify(['overdue']),
  },
  {
    id: 'ba_004',
    batch_no: null,
    source: 'online',
    doc_no: 'BA-2026-0004',
    title: '行政部办公耗材预算调整',
    department: '行政部',
    requester_id: 'u_requester',
    current_handler_id: 'u_manager',
    responsible_person: '张报销',
    priority: 'low',
    deadline: daysFromNow(10),
    original_budget: 30000,
    adjust_amount: 5000,
    adjust_reason: '新员工入职，办公耗材需求增加',
    status: 'dept_confirmed',
    version: 3,
    return_reason: null,
    process_result: null,
    audit_remark: '前两次退回：调整理由不充分；本次已补充详细人员清单',
    exception_tags: JSON.stringify(['resubmitted_multi']),
  },
  {
    id: 'ba_005',
    batch_no: 'BATCH-2026-002',
    source: 'import_excel',
    doc_no: 'BA-2026-0005',
    title: '财务部审计软件续费预算',
    department: '财务部',
    requester_id: 'u_requester',
    current_handler_id: null,
    responsible_person: '张报销',
    priority: 'normal',
    deadline: daysFromNow(15),
    original_budget: 50000,
    adjust_amount: 5000,
    adjust_reason: '审计软件年度续费，价格上涨10%',
    status: 'effective',
    version: 1,
    return_reason: null,
    process_result: '审批通过，预算已生效',
    audit_remark: '流程正常完结',
    exception_tags: JSON.stringify([]),
  },
];

const insertAdj = db.prepare(`
  INSERT OR IGNORE INTO budget_adjustments
  (id, batch_no, source, doc_no, title, department, requester_id, current_handler_id,
   responsible_person, priority, deadline, original_budget, adjust_amount, adjust_reason,
   status, version, return_reason, process_result, audit_remark, exception_tags)
  VALUES
  (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

adjustments.forEach(a => insertAdj.run(
  a.id, a.batch_no, a.source, a.doc_no, a.title, a.department, a.requester_id,
  a.current_handler_id, a.responsible_person, a.priority, a.deadline,
  a.original_budget, a.adjust_amount, a.adjust_reason, a.status, a.version,
  a.return_reason, a.process_result, a.audit_remark, a.exception_tags
));

const attachments = [
  { id: 'att_001', adjustment_id: 'ba_001', filename: '618活动方案.pdf', file_type: 'application/pdf', file_size: 2048000, uploader_id: 'u_requester' },
  { id: 'att_002', adjustment_id: 'ba_003', filename: '服务器扩容申请单.docx', file_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', file_size: 512000, uploader_id: 'u_requester' },
  { id: 'att_003', adjustment_id: 'ba_004', filename: '新员工入职清单.xlsx', file_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', file_size: 128000, uploader_id: 'u_requester' },
  { id: 'att_004', adjustment_id: 'ba_005', filename: '软件续费合同.pdf', file_type: 'application/pdf', file_size: 1024000, uploader_id: 'u_requester' },
  { id: 'att_005', adjustment_id: 'ba_005', filename: '续费报价单.pdf', file_type: 'application/pdf', file_size: 256000, uploader_id: 'u_requester' },
];

const insertAtt = db.prepare(`
  INSERT OR IGNORE INTO attachments
  (id, adjustment_id, filename, file_type, file_size, uploader_id)
  VALUES (?, ?, ?, ?, ?, ?)
`);
attachments.forEach(a => insertAtt.run(a.id, a.adjustment_id, a.filename, a.file_type, a.file_size, a.uploader_id));

const records = [
  { id: 'pr_001', adjustment_id: 'ba_002', operator_id: 'u_requester', from_status: 'draft', to_status: 'submitted', action: 'submit', comment: '首次提交', version: 1 },
  { id: 'pr_002', adjustment_id: 'ba_002', operator_id: 'u_accountant', from_status: 'submitted', to_status: 'returned', action: 'return', comment: '缺少出差计划变更说明附件', version: 1 },
  { id: 'pr_003', adjustment_id: 'ba_003', operator_id: 'u_requester', from_status: 'draft', to_status: 'submitted', action: 'submit', comment: '首次提交', version: 1 },
  { id: 'pr_004', adjustment_id: 'ba_004', operator_id: 'u_requester', from_status: 'draft', to_status: 'submitted', action: 'submit', comment: '第1次提交', version: 1 },
  { id: 'pr_005', adjustment_id: 'ba_004', operator_id: 'u_accountant', from_status: 'submitted', to_status: 'returned', action: 'return', comment: '调整理由不充分，请补充人员清单', version: 1 },
  { id: 'pr_006', adjustment_id: 'ba_004', operator_id: 'u_requester', from_status: 'returned', to_status: 'resubmitted', action: 'resubmit', comment: '补充人员清单后重新提交', version: 2 },
  { id: 'pr_007', adjustment_id: 'ba_004', operator_id: 'u_accountant', from_status: 'resubmitted', to_status: 'returned', action: 'return', comment: '清单格式不符合要求', version: 2 },
  { id: 'pr_008', adjustment_id: 'ba_004', operator_id: 'u_requester', from_status: 'returned', to_status: 'resubmitted', action: 'resubmit', comment: '按模板重新整理清单', version: 3 },
  { id: 'pr_009', adjustment_id: 'ba_004', operator_id: 'u_accountant', from_status: 'resubmitted', to_status: 'dept_confirmed', action: 'confirm', comment: '材料齐全，确认通过', version: 3 },
  { id: 'pr_010', adjustment_id: 'ba_005', operator_id: 'u_requester', from_status: 'draft', to_status: 'submitted', action: 'submit', comment: '首次提交', version: 1 },
  { id: 'pr_011', adjustment_id: 'ba_005', operator_id: 'u_accountant', from_status: 'submitted', to_status: 'dept_confirmed', action: 'confirm', comment: '财务会计确认', version: 1 },
  { id: 'pr_012', adjustment_id: 'ba_005', operator_id: 'u_manager', from_status: 'dept_confirmed', to_status: 'approved', action: 'approve', comment: '财务经理审批通过', version: 1 },
  { id: 'pr_013', adjustment_id: 'ba_005', operator_id: 'u_manager', from_status: 'approved', to_status: 'effective', action: 'effect', comment: '预算生效', version: 1 },
];

const insertPr = db.prepare(`
  INSERT OR IGNORE INTO processing_records
  (id, adjustment_id, operator_id, from_status, to_status, action, comment, version)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
records.forEach(r => insertPr.run(r.id, r.adjustment_id, r.operator_id, r.from_status, r.to_status, r.action, r.comment, r.version));

const auditRemarks = [
  { id: 'ar_001', adjustment_id: 'ba_002', operator_id: 'u_accountant', remark: '第一次提交材料不全，按流程退回补正' },
  { id: 'ar_002', adjustment_id: 'ba_004', operator_id: 'u_accountant', remark: '经过三次提交，材料逐步完善，最终符合要求' },
  { id: 'ar_003', adjustment_id: 'ba_005', operator_id: 'u_manager', remark: '标准流程样例，全流程无异常' },
];

const insertAr = db.prepare(`
  INSERT OR IGNORE INTO audit_remarks
  (id, adjustment_id, operator_id, remark)
  VALUES (?, ?, ?, ?)
`);
auditRemarks.forEach(a => insertAr.run(a.id, a.adjustment_id, a.operator_id, a.remark));

const importBatches = [
  { id: 'ib_001', batch_no: 'BATCH-2026-001', source: 'import_excel', imported_by: 'u_requester', total_count: 2, success_count: 2, fail_count: 0, diff_summary: JSON.stringify({ imported: 2, conflicts: 0, duplicates: 0 }) },
  { id: 'ib_002', batch_no: 'BATCH-2026-002', source: 'import_excel', imported_by: 'u_requester', total_count: 1, success_count: 1, fail_count: 0, diff_summary: JSON.stringify({ imported: 1, conflicts: 0, duplicates: 0 }) },
];

const insertIb = db.prepare(`
  INSERT OR IGNORE INTO import_batches
  (id, batch_no, source, imported_by, total_count, success_count, fail_count, diff_summary)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
importBatches.forEach(b => insertIb.run(b.id, b.batch_no, b.source, b.imported_by, b.total_count, b.success_count, b.fail_count, b.diff_summary));

console.log('数据库初始化完成！');
console.log('演示用户：');
console.log('  报销专员 (requester): u_requester / 张报销');
console.log('  费用会计 (accountant): u_accountant / 李会计');
console.log('  财务经理 (manager): u_manager / 王经理');
console.log('预算调整单样例：');
console.log('  BA-2026-0001 - 待提交 (draft) - 正常流转样例');
console.log('  BA-2026-0002 - 已退回 (returned) - 缺材料样例');
console.log('  BA-2026-0003 - 已提交 (submitted) - 超时/逾期样例');
console.log('  BA-2026-0004 - 部门已确认 (dept_confirmed) - 多次退回补正样例');
console.log('  BA-2026-0005 - 已生效 (effective) - 完整流程样例');

db.close();
