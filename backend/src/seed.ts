import { getDb } from './db.js';
import type { User, ChangeRequest, Attachment, ProcessRecord, AuditNote, ExceptionRecord } from './types.js';

const db = getDb();

const users: Omit<User, 'id' | 'created_at'>[] = [
  { username: 'hr_zhang', name: '张人事', role: 'hr_specialist', department: '人力资源部' },
  { username: 'salary_li', name: '李薪酬', role: 'salary_supervisor', department: '人力资源部' },
  { username: 'hrbp_wang', name: '王HRBP', role: 'hrbp_manager', department: '人力资源部' },
];

function initUsers() {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO users (username, name, role, department)
    VALUES (?, ?, ?, ?)
  `);
  const tx = db.transaction((usrs: typeof users) => {
    for (const u of usrs) stmt.run(u.username, u.name, u.role, u.department);
  });
  tx(users);
}

function seedChangeRequests() {
  const count = db.prepare('SELECT COUNT(*) as cnt FROM change_requests').get() as { cnt: number };
  if (count.cnt > 0) return;

  const now = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const addDays = (n: number) => { const d = new Date(now); d.setDate(d.getDate() + n); return d; };

  const requests: Omit<ChangeRequest, 'id' | 'created_at' | 'updated_at'>[] = [
    {
      request_no: 'CR-2026-0601',
      employee_id: 'E1001',
      employee_name: '陈明',
      employee_department: '研发部',
      current_position: '初级工程师',
      current_salary: 12000,
      change_type: 'transfer_and_salary',
      target_department: '研发部',
      target_position: '高级工程师',
      target_salary: 18000,
      effective_date: fmt(addDays(7)),
      budget_impact: 6000,
      status: 'pending_transfer_salary_review',
      assignee_role: 'salary_supervisor',
      urgency: 'high',
      due_date: fmt(addDays(2)),
      is_overdue: 0,
      is_near_due: 1,
      created_by: 'hr_zhang',
      version: 1,
    },
    {
      request_no: 'CR-2026-0602',
      employee_id: 'E1002',
      employee_name: '林静',
      employee_department: '市场部',
      current_position: '市场专员',
      current_salary: 10000,
      change_type: 'salary_adjust',
      target_salary: 13000,
      effective_date: fmt(addDays(5)),
      budget_impact: 3000,
      status: 'pending_budget_verify',
      assignee_role: 'salary_supervisor',
      urgency: 'normal',
      due_date: fmt(addDays(1)),
      is_overdue: 0,
      is_near_due: 1,
      created_by: 'hr_zhang',
      version: 1,
    },
    {
      request_no: 'CR-2026-0603',
      employee_id: 'E1003',
      employee_name: '赵强',
      employee_department: '销售部',
      current_position: '销售经理',
      current_salary: 20000,
      change_type: 'transfer',
      target_department: '销售二部',
      target_position: '区域销售总监',
      target_salary: 28000,
      effective_date: fmt(addDays(10)),
      budget_impact: 8000,
      status: 'pending_effective_confirm',
      assignee_role: 'hrbp_manager',
      urgency: 'high',
      due_date: fmt(addDays(-1)),
      is_overdue: 1,
      is_near_due: 0,
      created_by: 'hr_zhang',
      version: 1,
    },
    {
      request_no: 'CR-2026-0604',
      employee_id: 'E1004',
      employee_name: '刘芳',
      employee_department: '财务部',
      current_position: '会计',
      current_salary: 11000,
      change_type: 'salary_adjust',
      target_salary: 14000,
      effective_date: fmt(addDays(15)),
      budget_impact: 3000,
      status: 'pending_correction',
      assignee_role: 'hr_specialist',
      urgency: 'low',
      due_date: fmt(addDays(3)),
      is_overdue: 0,
      is_near_due: 0,
      created_by: 'hr_zhang',
      version: 1,
    },
    {
      request_no: 'CR-2026-0605',
      employee_id: 'E1005',
      employee_name: '孙伟',
      employee_department: '运营部',
      current_position: '运营专员',
      current_salary: 9000,
      change_type: 'transfer_and_salary',
      target_department: '产品部',
      target_position: '产品经理',
      target_salary: 16000,
      effective_date: fmt(addDays(20)),
      budget_impact: 7000,
      status: 'draft',
      assignee_role: 'hr_specialist',
      urgency: 'normal',
      is_overdue: 0,
      is_near_due: 0,
      created_by: 'hr_zhang',
      version: 1,
    },
    {
      request_no: 'CR-2026-0606',
      employee_id: 'E1006',
      employee_name: '周磊',
      employee_department: '研发部',
      current_position: '测试工程师',
      current_salary: 13000,
      change_type: 'salary_adjust',
      target_salary: 16500,
      effective_date: fmt(addDays(-5)),
      budget_impact: 3500,
      status: 'archived',
      urgency: 'normal',
      is_overdue: 0,
      is_near_due: 0,
      created_by: 'hr_zhang',
      version: 2,
    },
    {
      request_no: 'CR-2026-0607',
      employee_id: 'E1007',
      employee_name: '吴敏',
      employee_department: '研发部',
      current_position: '中级工程师',
      current_salary: 15000,
      change_type: 'salary_adjust',
      target_salary: 19000,
      effective_date: fmt(addDays(8)),
      budget_impact: 4000,
      status: 'pending_transfer_salary_review',
      assignee_role: 'salary_supervisor',
      urgency: 'high',
      due_date: fmt(addDays(1)),
      is_overdue: 0,
      is_near_due: 1,
      created_by: 'hr_zhang',
      version: 3,
      last_locked_by: 'salary_li',
      last_locked_at: now.toISOString(),
    },
  ];

  const insertReq = db.prepare(`
    INSERT INTO change_requests (
      request_no, employee_id, employee_name, employee_department,
      current_position, current_salary, change_type, target_department,
      target_position, target_salary, effective_date, budget_impact,
      status, assignee_role, urgency, due_date, is_overdue, is_near_due,
      created_by, version, last_locked_by, last_locked_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction((reqs: typeof requests) => {
    for (const r of reqs) {
      insertReq.run(
        r.request_no, r.employee_id, r.employee_name, r.employee_department,
        r.current_position, r.current_salary, r.change_type,
        r.target_department ?? null, r.target_position ?? null,
        r.target_salary ?? null, r.effective_date, r.budget_impact,
        r.status, r.assignee_role ?? null, r.urgency,
        r.due_date ?? null, r.is_overdue, r.is_near_due,
        r.created_by, r.version,
        r.last_locked_by ?? null,
        r.last_locked_at ?? null
      );
    }
  });
  tx(requests);

  const attachments: Omit<Attachment, 'id' | 'uploaded_at'>[] = [
    { request_id: 1, file_name: '调岗调薪审批单.pdf', file_type: 'application/pdf', file_size: 245000, uploaded_by: 'hr_zhang' },
    { request_id: 1, file_name: '员工绩效评估表.xlsx', file_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', file_size: 45000, uploaded_by: 'hr_zhang' },
    { request_id: 2, file_name: '薪酬调整方案.pdf', file_type: 'application/pdf', file_size: 180000, uploaded_by: 'hr_zhang' },
    { request_id: 3, file_name: '岗位变动审批表.pdf', file_type: 'application/pdf', file_size: 210000, uploaded_by: 'hr_zhang' },
    { request_id: 4, file_name: '调薪申请初稿.pdf', file_type: 'application/pdf', file_size: 155000, uploaded_by: 'hr_zhang' },
    { request_id: 6, file_name: '调薪确认单.pdf', file_type: 'application/pdf', file_size: 165000, uploaded_by: 'hr_zhang' },
    { request_id: 6, file_name: '绩效评估Q2.xlsx', file_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', file_size: 52000, uploaded_by: 'hr_zhang' },
    { request_id: 6, file_name: '生效确认签字扫描件.jpg', file_type: 'image/jpeg', file_size: 1250000, uploaded_by: 'hrbp_wang' },
    { request_id: 7, file_name: '调薪申请.pdf', file_type: 'application/pdf', file_size: 175000, uploaded_by: 'hr_zhang' },
  ];
  const insertAtt = db.prepare(`
    INSERT INTO attachments (request_id, file_name, file_type, file_size, uploaded_by)
    VALUES (?, ?, ?, ?, ?)
  `);
  const txAtt = db.transaction((atts: typeof attachments) => {
    for (const a of atts) insertAtt.run(a.request_id, a.file_name, a.file_type ?? null, a.file_size, a.uploaded_by);
  });
  txAtt(attachments);

  const processRecords: Omit<ProcessRecord, 'id' | 'created_at'>[] = [
    { request_id: 1, action: 'create', from_status: null, to_status: 'draft', operator_role: 'hr_specialist', operator: 'hr_zhang', evidence: '员工异动申请单', comment: '提交调岗调薪申请' },
    { request_id: 1, action: 'submit', from_status: 'draft', to_status: 'pending_transfer_salary_review', operator_role: 'hr_specialist', operator: 'hr_zhang', evidence: '材料齐全', comment: '提交复核' },
    { request_id: 2, action: 'create', from_status: null, to_status: 'draft', operator_role: 'hr_specialist', operator: 'hr_zhang', comment: '薪酬调整申请' },
    { request_id: 2, action: 'submit', from_status: 'draft', to_status: 'pending_transfer_salary_review', operator_role: 'hr_specialist', operator: 'hr_zhang', evidence: '材料齐全', comment: '提交复核' },
    { request_id: 2, action: 'transfer_salary_review_pass', from_status: 'pending_transfer_salary_review', to_status: 'pending_budget_verify', operator_role: 'salary_supervisor', operator: 'salary_li', evidence: '薪酬审核通过', comment: '调薪幅度符合岗位职级标准' },
    { request_id: 3, action: 'create', from_status: null, to_status: 'draft', operator_role: 'hr_specialist', operator: 'hr_zhang', comment: '区域调动申请' },
    { request_id: 3, action: 'submit', from_status: 'draft', to_status: 'pending_transfer_salary_review', operator_role: 'hr_specialist', operator: 'hr_zhang', comment: '提交复核' },
    { request_id: 3, action: 'transfer_salary_review_pass', from_status: 'pending_transfer_salary_review', to_status: 'pending_budget_verify', operator_role: 'salary_supervisor', operator: 'salary_li', comment: '通过' },
    { request_id: 3, action: 'budget_verify_pass', from_status: 'pending_budget_verify', to_status: 'pending_effective_confirm', operator_role: 'salary_supervisor', operator: 'salary_li', evidence: '预算报告', comment: '部门预算充足' },
    { request_id: 4, action: 'create', from_status: null, to_status: 'draft', operator_role: 'hr_specialist', operator: 'hr_zhang' },
    { request_id: 4, action: 'submit', from_status: 'draft', to_status: 'pending_transfer_salary_review', operator_role: 'hr_specialist', operator: 'hr_zhang' },
    { request_id: 4, action: 'transfer_salary_review_reject', from_status: 'pending_transfer_salary_review', to_status: 'pending_correction', operator_role: 'salary_supervisor', operator: 'salary_li', evidence: '材料审核不通过', comment: '缺少最新绩效评估材料，请补充' },
    { request_id: 6, action: 'create', from_status: null, to_status: 'draft', operator_role: 'hr_specialist', operator: 'hr_zhang' },
    { request_id: 6, action: 'submit', from_status: 'draft', to_status: 'pending_transfer_salary_review', operator_role: 'hr_specialist', operator: 'hr_zhang' },
    { request_id: 6, action: 'transfer_salary_review_pass', from_status: 'pending_transfer_salary_review', to_status: 'pending_budget_verify', operator_role: 'salary_supervisor', operator: 'salary_li', evidence: '薪酬职级对照表', comment: '调薪符合职级标准' },
    { request_id: 6, action: 'budget_verify_pass', from_status: 'pending_budget_verify', to_status: 'pending_effective_confirm', operator_role: 'salary_supervisor', operator: 'salary_li', evidence: 'Q3部门预算执行表', comment: '预算充足，调薪不超预算' },
    { request_id: 6, action: 'effective_confirm_pass', from_status: 'pending_effective_confirm', to_status: 'archived', operator_role: 'hrbp_manager', operator: 'hrbp_wang', evidence: '生效确认签字', comment: '确认生效，已通知员工本人' },
    { request_id: 7, action: 'create', from_status: null, to_status: 'draft', operator_role: 'hr_specialist', operator: 'hr_zhang', evidence: '员工申请单', comment: '创建调薪申请' },
    { request_id: 7, action: 'submit', from_status: 'draft', to_status: 'pending_transfer_salary_review', operator_role: 'hr_specialist', operator: 'hr_zhang', evidence: '材料齐全', comment: '提交薪酬主管复核' },
  ];
  const insertProc = db.prepare(`
    INSERT INTO process_records (request_id, action, from_status, to_status, operator_role, operator, evidence, comment)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const txProc = db.transaction((recs: typeof processRecords) => {
    for (const r of recs) {
      insertProc.run(
        r.request_id, r.action, r.from_status ?? null, r.to_status,
        r.operator_role, r.operator, r.evidence ?? null, r.comment ?? null
      );
    }
  });
  txProc(processRecords);

  const auditNotes: Omit<AuditNote, 'id' | 'created_at'>[] = [
    { request_id: 1, note_type: 'comment', content: '该员工绩效连续两个季度A，符合晋升条件', operator: 'hr_zhang', operator_role: 'hr_specialist' },
    { request_id: 1, note_type: 'flag', content: '目标岗位职级审核通过，对应薪酬区间为16K-20K', operator: 'salary_li', operator_role: 'salary_supervisor' },
    { request_id: 2, note_type: 'comment', content: '市场部今年业绩达标，调薪比例符合预算', operator: 'hr_zhang', operator_role: 'hr_specialist' },
    { request_id: 3, note_type: 'warning', content: '该申请已临近截止日期，请尽快处理', operator: 'system', operator_role: 'hr_specialist' },
    { request_id: 3, note_type: 'exception', content: '已逾期1天，请HRBP负责人优先处理', operator: 'system', operator_role: 'hrbp_manager' },
    { request_id: 4, note_type: 'exception', content: '缺少2026Q2绩效评估表', operator: 'salary_li', operator_role: 'salary_supervisor' },
    { request_id: 4, note_type: 'comment', content: '已通知员工补充绩效材料，预计明天提交', operator: 'hr_zhang', operator_role: 'hr_specialist' },
    { request_id: 6, note_type: 'comment', content: '完整流转样例：草稿→调岗调薪复核→预算校验→生效确认→归档', operator: 'hr_zhang', operator_role: 'hr_specialist' },
    { request_id: 6, note_type: 'flag', content: '调薪后仍在部门预算范围内，可通过', operator: 'salary_li', operator_role: 'salary_supervisor' },
    { request_id: 7, note_type: 'warning', content: '该申请正被李薪酬编辑，存在并发冲突风险', operator: 'system', operator_role: 'hr_specialist' },
  ];
  const insertAudit = db.prepare(`
    INSERT INTO audit_notes (request_id, note_type, content, operator, operator_role)
    VALUES (?, ?, ?, ?, ?)
  `);
  const txAudit = db.transaction((notes: typeof auditNotes) => {
    for (const n of notes) {
      insertAudit.run(n.request_id, n.note_type, n.content, n.operator, n.operator_role);
    }
  });
  txAudit(auditNotes);

  const exceptions: Omit<ExceptionRecord, 'id' | 'created_at'>[] = [
    { request_id: 3, exception_type: 'overdue', exception_reason: '申请超过截止日期未完成生效确认', status: 'open', operator: 'system' },
    { request_id: 4, exception_type: 'missing_materials', exception_reason: '缺少员工最新季度绩效评估材料（2026Q2）', status: 'open', operator: 'salary_li' },
    { request_id: 4, exception_type: 'returned', exception_reason: '材料不全被薪酬主管退回，待人事专员补正', status: 'open', operator: 'salary_li' },
    { request_id: 7, exception_type: 'concurrent_conflict', exception_reason: '薪酬主管李薪酬正在编辑该调薪申请，人事专员张人事请勿同时修改', status: 'open', operator: 'system' },
  ];
  const insertEx = db.prepare(`
    INSERT INTO exception_records (request_id, exception_type, exception_reason, status, operator)
    VALUES (?, ?, ?, ?, ?)
  `);
  const txEx = db.transaction((exs: typeof exceptions) => {
    for (const e of exs) {
      insertEx.run(e.request_id, e.exception_type, e.exception_reason, e.status, e.operator ?? null);
    }
  });
  txEx(exceptions);
}

export function runSeed() {
  initUsers();
  seedChangeRequests();
  console.log('Seed data initialized successfully.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runSeed();
  process.exit(0);
}
