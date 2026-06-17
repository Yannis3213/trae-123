import { initDatabase, db } from './index.js'
import { initSchema } from './schema.js'
import { v4 as uuid } from 'uuid'

async function seed() {
  await initDatabase()
  initSchema()

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }
  if (userCount.count > 0) {
    console.log('Seed data already exists, skipping...')
    db.save()
    return
  }

  const insertUser = db.prepare(`
    INSERT INTO users (id, username, password_hash, name, role, branch)
    VALUES (?, ?, ?, ?, ?, ?)
  `)

  const users = [
    { id: uuid(), username: 'zhangsan', passwordHash: 'hashed_123456', name: '张三', role: 'customer_manager' as const, branch: '城东支行' },
    { id: uuid(), username: 'lisi', passwordHash: 'hashed_123456', name: '李四', role: 'operations_supervisor' as const, branch: '城东支行' },
    { id: uuid(), username: 'wangwu', passwordHash: 'hashed_123456', name: '王五', role: 'branch_manager' as const, branch: '城东支行' },
  ]

  for (const u of users) {
    insertUser.run(u.id, u.username, u.passwordHash, u.name, u.role, u.branch)
  }

  const zhangsan = users[0]
  const lisi = users[1]
  const wangwu = users[2]

  const insertComplaint = db.prepare(`
    INSERT INTO complaints (id, complaint_no, customer_name, customer_phone, complaint_content, stage, status, current_handler_id, overdue, version, exception_reason, responsible_person, responsibility_result, rectification_plan, visit_result, visit_satisfaction, audit_remark, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertProcessRecord = db.prepare(`
    INSERT INTO process_records (id, complaint_id, operator_id, action, from_stage, to_stage, from_status, to_status, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertAttachment = db.prepare(`
    INSERT INTO attachments (id, complaint_id, file_name, file_size, file_type, file_path, uploaded_by, uploaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertAuditNote = db.prepare(`
    INSERT INTO audit_notes (id, complaint_id, author_id, content, created_at)
    VALUES (?, ?, ?, ?, ?)
  `)

  const now = new Date()
  const fmt = (d: Date) => d.toISOString().replace('T', ' ').substring(0, 19)

  const c1Id = uuid()
  insertComplaint.run(
    c1Id, 'TS-2024-001', '王建国', '13800138001',
    '账户被莫名扣费，要求银行核实扣款原因并退还被扣金额',
    'return_visit_closure', 'completed', zhangsan.id, 0, 4, null,
    '张三', '银行系统维护导致误扣，责任在银行方', '1. 退还被扣金额500元；2. 补偿客户话费50元；3. 优化系统维护通知流程',
    '已联系客户，款项已退回，客户表示接受处理结果', '非常满意',
    null,
    fmt(new Date(now.getTime() - 30 * 86400000)), fmt(new Date(now.getTime() - 1 * 86400000))
  )

  const c1Records = [
    { id: uuid(), operatorId: zhangsan.id, action: 'create', fromStage: null, toStage: 'complaint_acceptance', fromStatus: null, toStatus: 'pending_submit', comment: '创建投诉单', offset: -30 },
    { id: uuid(), operatorId: zhangsan.id, action: 'submit', fromStage: 'complaint_acceptance', toStage: 'complaint_acceptance', fromStatus: 'pending_submit', toStatus: 'submitted', comment: '提交审核', offset: -28 },
    { id: uuid(), operatorId: lisi.id, action: 'approve', fromStage: 'complaint_acceptance', toStage: 'liability_determination', fromStatus: 'submitted', toStatus: 'submitted', comment: '审核通过，进入责任认定', offset: -25 },
    { id: uuid(), operatorId: lisi.id, action: 'approve', fromStage: 'liability_determination', toStage: 'return_visit_closure', fromStatus: 'submitted', toStatus: 'submitted', comment: '责任认定完成，提交复核', offset: -20 },
    { id: uuid(), operatorId: wangwu.id, action: 'complete', fromStage: 'return_visit_closure', toStage: 'return_visit_closure', fromStatus: 'submitted', toStatus: 'completed', comment: '回访销项完成', offset: -1 },
  ]
  for (const r of c1Records) {
    insertProcessRecord.run(r.id, c1Id, r.operatorId, r.action, r.fromStage, r.toStage, r.fromStatus, r.toStatus, r.comment, fmt(new Date(now.getTime() + r.offset * 86400000)))
  }

  insertAttachment.run(uuid(), c1Id, '扣费记录.pdf', 102400, 'application/pdf', '/uploads/ts-2024-001-fee-record.pdf', zhangsan.id, fmt(new Date(now.getTime() - 29 * 86400000)))
  insertAttachment.run(uuid(), c1Id, '客户身份证.jpg', 51200, 'image/jpeg', '/uploads/ts-2024-001-id.jpg', zhangsan.id, fmt(new Date(now.getTime() - 29 * 86400000)))

  insertAuditNote.run(uuid(), c1Id, lisi.id, '材料齐全，扣费记录清晰', fmt(new Date(now.getTime() - 25 * 86400000)))

  const c2Id = uuid()
  insertComplaint.run(
    c2Id, 'TS-2024-002', '刘美华', '13900139002',
    '理财产品收益与宣传不符，要求按宣传收益率补足差额',
    'complaint_acceptance', 'pending_submit', zhangsan.id, 1, 1, '投诉受理阶段缺少客户签字确认书和产品说明书附件',
    null, null, null, null, null, null,
    fmt(new Date(now.getTime() - 15 * 86400000)), fmt(new Date(now.getTime() - 15 * 86400000))
  )

  insertProcessRecord.run(uuid(), c2Id, zhangsan.id, 'create', null, 'complaint_acceptance', null, 'pending_submit', '创建投诉单', fmt(new Date(now.getTime() - 15 * 86400000)))

  const c3Id = uuid()
  insertComplaint.run(
    c3Id, 'TS-2024-003', '陈志强', '13700137003',
    '跨行转账延迟到账导致资金损失，要求赔偿利息损失',
    'liability_determination', 'submitted', lisi.id, 1, 2, null,
    '李四', '人民银行清算系统延迟导致到账超时，银行承担主要责任', '1. 赔偿客户利息损失50元；2. 向客户书面致歉；3. 升级清算监控预警机制',
    null, null,
    null,
    fmt(new Date(now.getTime() - 45 * 86400000)), fmt(new Date(now.getTime() - 5 * 86400000))
  )

  const c3Records = [
    { id: uuid(), operatorId: zhangsan.id, action: 'create', fromStage: null, toStage: 'complaint_acceptance', fromStatus: null, toStatus: 'pending_submit', comment: '创建投诉单', offset: -45 },
    { id: uuid(), operatorId: zhangsan.id, action: 'submit', fromStage: 'complaint_acceptance', toStage: 'complaint_acceptance', fromStatus: 'pending_submit', toStatus: 'submitted', comment: '提交审核', offset: -43 },
    { id: uuid(), operatorId: lisi.id, action: 'approve', fromStage: 'complaint_acceptance', toStage: 'liability_determination', fromStatus: 'submitted', toStatus: 'submitted', comment: '审核通过，进入责任认定', offset: -40 },
  ]
  for (const r of c3Records) {
    insertProcessRecord.run(r.id, c3Id, r.operatorId, r.action, r.fromStage, r.toStage, r.fromStatus, r.toStatus, r.comment, fmt(new Date(now.getTime() + r.offset * 86400000)))
  }

  insertAttachment.run(uuid(), c3Id, '转账记录.pdf', 81920, 'application/pdf', '/uploads/ts-2024-003-transfer.pdf', zhangsan.id, fmt(new Date(now.getTime() - 44 * 86400000)))
  insertAuditNote.run(uuid(), c3Id, lisi.id, '已超过10日处理时限，需尽快完成责任认定', fmt(new Date(now.getTime() - 10 * 86400000)))

  const c4Id = uuid()
  insertComplaint.run(
    c4Id, 'TS-2024-004', '赵雅琴', '13600136004',
    '信用卡年费未经告知自动扣收，要求退还年费并书面道歉',
    'complaint_acceptance', 'returned', zhangsan.id, 0, 2, null,
    null, null, null, null, null, null,
    fmt(new Date(now.getTime() - 12 * 86400000)), fmt(new Date(now.getTime() - 8 * 86400000))
  )

  const c4Records = [
    { id: uuid(), operatorId: zhangsan.id, action: 'create', fromStage: null, toStage: 'complaint_acceptance', fromStatus: null, toStatus: 'pending_submit', comment: '创建投诉单', offset: -12 },
    { id: uuid(), operatorId: zhangsan.id, action: 'submit', fromStage: 'complaint_acceptance', toStage: 'complaint_acceptance', fromStatus: 'pending_submit', toStatus: 'submitted', comment: '提交审核', offset: -10 },
    { id: uuid(), operatorId: lisi.id, action: 'return', fromStage: 'complaint_acceptance', toStage: 'complaint_acceptance', fromStatus: 'submitted', toStatus: 'returned', comment: '客户签字不清晰，请补正后重新提交', offset: -8 },
  ]
  for (const r of c4Records) {
    insertProcessRecord.run(r.id, c4Id, r.operatorId, r.action, r.fromStage, r.toStage, r.fromStatus, r.toStatus, r.comment, fmt(new Date(now.getTime() + r.offset * 86400000)))
  }

  insertAttachment.run(uuid(), c4Id, '年费扣收截图.png', 40960, 'image/png', '/uploads/ts-2024-004-fee.png', zhangsan.id, fmt(new Date(now.getTime() - 11 * 86400000)))
  insertAuditNote.run(uuid(), c4Id, lisi.id, '客户签字不清晰，需重新提供', fmt(new Date(now.getTime() - 8 * 86400000)))

  const c5Id = uuid()
  insertComplaint.run(
    c5Id, 'IMP-SEED-001', '孙丽华', '13500135001',
    'ATM机取款未吐钞，要求核实并返还资金',
    'complaint_acceptance', 'pending_submit', zhangsan.id, 0, 1, null,
    null, null, null, null, null, null,
    fmt(new Date(now.getTime() - 5 * 86400000)), fmt(new Date(now.getTime() - 5 * 86400000))
  )
  insertProcessRecord.run(
    uuid(), c5Id, zhangsan.id, 'import',
    null, 'complaint_acceptance', null, 'pending_submit',
    `从批次 BATCH-20240601-8888 批量导入入库`,
    fmt(new Date(now.getTime() - 5 * 86400000))
  )
  insertAuditNote.run(
    uuid(), c5Id, zhangsan.id,
    `批量导入创建，来源批次：BATCH-20240601-8888`,
    fmt(new Date(now.getTime() - 5 * 86400000))
  )

  const insertBatch = db.prepare(`
    INSERT INTO import_batches (id, batch_no, source, total_rows, success_count, fail_count, duplicate_count, diff_count, imported_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertImportRow = db.prepare(`
    INSERT INTO import_rows (id, batch_id, complaint_no, complaint_id, raw_data, status, error_message, diff_detail, is_duplicate, customer_name, raw_batch, intercept_time, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const batch1Id = uuid()
  const batch1No = 'BATCH-20240601-8888'
  insertBatch.run(
    batch1Id, batch1No, '线下台账-20240601.xlsx', 5, 1, 1, 2, 1,
    fmt(new Date(now.getTime() - 5 * 86400000))
  )

  const batchRows = [
    {
      id: uuid(),
      complaintNo: 'IMP-SEED-001',
      complaintId: c5Id,
      rawData: JSON.stringify({
        complaintNo: 'IMP-SEED-001',
        customerName: '孙丽华',
        customerPhone: '13500135001',
        complaintContent: 'ATM机取款未吐钞，要求核实并返还资金',
      }),
      status: 'imported',
      errorMessage: null,
      diffDetail: null,
      isDuplicate: 0,
      customerName: '孙丽华',
      rawBatch: batch1No,
      interceptTime: fmt(new Date(now.getTime() - 5 * 86400000)),
      reason: null,
    },
    {
      id: uuid(),
      complaintNo: '(空)',
      complaintId: null,
      rawData: JSON.stringify({
        complaintNo: '',
        customerName: '',
        customerPhone: '',
        complaintContent: '',
      }),
      status: 'failed',
      errorMessage: '缺少必填字段: 投诉单号、客户姓名、客户电话、投诉内容',
      diffDetail: null,
      isDuplicate: 0,
      customerName: '(空)',
      rawBatch: batch1No,
      interceptTime: null,
      reason: '缺少必填字段',
    },
    {
      id: uuid(),
      complaintNo: 'TS-2024-001',
      complaintId: null,
      rawData: JSON.stringify({
        complaintNo: 'TS-2024-001',
        customerName: '王建国',
        customerPhone: '13800138001',
        complaintContent: '账户被莫名扣费，要求银行核实扣款原因并退还被扣金额',
      }),
      status: 'duplicate',
      errorMessage: null,
      diffDetail: null,
      isDuplicate: 1,
      customerName: '王建国',
      rawBatch: batch1No,
      interceptTime: fmt(new Date(now.getTime() - 5 * 86400000)),
      reason: '与已有投诉单重复',
    },
    {
      id: uuid(),
      complaintNo: 'TS-2024-002',
      complaintId: null,
      rawData: JSON.stringify({
        complaintNo: 'TS-2024-002',
        customerName: '刘美华',
        customerPhone: '13900139999',
        complaintContent: '理财产品收益与宣传不符，要求按宣传收益率补足差额（新）',
      }),
      status: 'diff',
      errorMessage: null,
      diffDetail: JSON.stringify({
        customerPhone: { old: '13900139002', new: '13900139999' },
        complaintContent: { old: '理财产品收益与宣传不符，要求按宣传收益率补足差额', new: '理财产品收益与宣传不符，要求按宣传收益率补足差额（新）' },
      }),
      isDuplicate: 1,
      customerName: '刘美华',
      rawBatch: batch1No,
      interceptTime: fmt(new Date(now.getTime() - 5 * 86400000)),
      reason: '字段与已有数据存在差异',
    },
    {
      id: uuid(),
      complaintNo: 'IMP-SEED-002',
      complaintId: null,
      rawData: JSON.stringify({
        complaintNo: 'IMP-SEED-002',
        customerName: '周文杰',
        customerPhone: '13600136002',
        complaintContent: '网银转账失败但款项已扣除，要求尽快处理',
      }),
      status: 'success',
      errorMessage: null,
      diffDetail: null,
      isDuplicate: 0,
      customerName: '周文杰',
      rawBatch: batch1No,
      interceptTime: null,
      reason: null,
    },
  ]

  for (const r of batchRows) {
    insertImportRow.run(
      r.id, batch1Id, r.complaintNo, r.complaintId, r.rawData, r.status,
      r.errorMessage, r.diffDetail, r.isDuplicate,
      r.customerName, r.rawBatch, r.interceptTime, r.reason
    )
  }

  insertAuditNote.run(
    uuid(), c1Id, zhangsan.id,
    `批量导入拦截：批次 ${batch1No} 尝试导入该投诉单，因单号重复被拦截。`,
    fmt(new Date(now.getTime() - 5 * 86400000))
  )

  db.save()

  console.log('Seed data inserted successfully!')
  console.log(`Users: ${users.length}`)
  console.log('Complaints: 5 (TS-001~004 + IMP-SEED-001 批量导入样例)')
  console.log('Import batches: 1 (含 imported/failed/duplicate/diff/success 5条样例)')
}

seed()
