import { getDb, closeDb } from './db.js'
import { hashSync } from 'bcryptjs'
import { v4 as uuid } from 'uuid'

function seed() {
  const db = getDb()

  const userCount = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as any).cnt
  if (userCount > 0) {
    console.log('数据库已有数据，跳过种子。如需重置请删除 backend/data/central_kitchen.db 后重跑 npm run seed')
    closeDb()
    return
  }

  const insertUser = db.prepare(`
    INSERT INTO users (id, username, password_hash, role, display_name) VALUES (?, ?, ?, ?, ?)
  `)

  const users = [
    { id: uuid(), username: 'clerk1', password: '123456', role: 'production_clerk' as const, display_name: '排产文员-张三' },
    { id: uuid(), username: 'qc1', password: '123456', role: 'qc_supervisor' as const, display_name: '品控主管-李四' },
    { id: uuid(), username: 'mgr1', password: '123456', role: 'production_manager' as const, display_name: '生产经理-王五' },
  ]

  const userIdMap: Record<string, string> = {}
  for (const u of users) {
    const hash = hashSync(u.password, 10)
    insertUser.run(u.id, u.username, hash, u.role, u.display_name)
    userIdMap[u.role] = u.id
  }
  console.log('已创建演示用户:', users.map(u => `${u.username}/${u.password} (${u.display_name})`).join(', '))

  const insertRecord = db.prepare(`
    INSERT INTO sample_records
      (id, batch_no, source, status, version, current_step, processing_stage,
       assigned_to, assigned_role, created_by, created_at, updated_at,
       sla_deadline, is_overdue, returned_count)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertFoodSample = db.prepare(`
    INSERT INTO food_samples (id, record_id, sample_name, sample_amount, sample_time, sample_method, keeper, storage_location)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertTemp = db.prepare(`
    INSERT INTO temperature_records (id, record_id, temp_value, unit, recorded_at, recorder, equipment, is_normal)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertAnomaly = db.prepare(`
    INSERT INTO anomaly_disposals (id, record_id, has_anomaly, anomaly_type, anomaly_desc, disposal_method, disposal_result, handler, handled_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertLog = db.prepare(`
    INSERT INTO process_logs
      (id, record_id, action, from_status, to_status, from_stage, to_stage,
       operator_id, operator_role, remark, version, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertReason = db.prepare(`
    INSERT INTO anomaly_reasons (id, record_id, reason_code, reason_text, severity, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  const insertAttach = db.prepare(`
    INSERT INTO attachments (id, record_id, file_name, file_type, file_size, evidence_type, uploaded_by, uploaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const nowStr = (d = new Date()) => d.toISOString().slice(0, 19).replace('T', ' ')
  const addHours = (d: Date, h: number) => new Date(d.getTime() + h * 3600 * 1000)

  type DemoRecord = {
    batch_no: string
    source: string
    status: 'draft' | 'pending_review' | 'archived'
    version: number
    current_step: 'food_sample' | 'temperature' | 'anomaly'
    processing_stage: 'clerk' | 'qc_review' | 'manager_approval' | 'completed'
    assigned_role: 'production_clerk' | 'qc_supervisor' | 'production_manager' | null
    assigned_to_role?: string
    createdAt?: Date
    slaHours: number
    is_overdue: 0 | 1
    returned_count: number
    // food: null 表示缺该条
    food: { name: string; amount?: string; time?: string; method?: string; keeper?: string; location?: string } | null
    temp: { value: number; unit: string; at?: string; recorder?: string; equip: string; normal: boolean } | null
    anomaly: { has: boolean; type?: string; desc?: string; method?: string; result?: string; handler?: string; at?: string } | null
    reasons: { code: string; text: string; severity: 'low' | 'medium' | 'high' | 'critical'; by: string }[]
    attachments: { name: string; type: string; size: number; evidence: any; by: string }[]
  }

  const baseTime = new Date()
  const pastTime = new Date(baseTime.getTime() - 3 * 24 * 3600 * 1000) // 3天前创建，构造逾期
  const t = nowStr(baseTime)

  const demos: DemoRecord[] = [
    // ---------- 1. 正常流转：证据齐全，qc_review阶段待品控 ----------
    {
      batch_no: 'LS-2026-001', source: 'manual',
      status: 'pending_review', version: 2, current_step: 'anomaly',
      processing_stage: 'qc_review', assigned_role: 'qc_supervisor',
      slaHours: 12, is_overdue: 0, returned_count: 0,
      createdAt: baseTime,
      food: { name: '红烧肉', amount: '200g', time: t, method: '密封留样', keeper: '张三', location: 'A区冷藏柜' },
      temp: { value: 3.5, unit: '°C', at: t, recorder: '张三', equip: '温度计-A01', normal: true },
      anomaly: { has: false, method: '', result: '无异常', handler: '张三', at: t },
      reasons: [],
      attachments: [
        { name: '留样照片-红烧肉.jpg', type: 'image/jpeg', size: 45231, evidence: 'food_sample', by: 'production_clerk' },
        { name: '测温记录截图.png', type: 'image/png', size: 32109, evidence: 'temperature', by: 'production_clerk' },
      ],
    },
    // ---------- 2. 缺材料：草稿态，缺温度记录 + 食品留样缺留样量 ----------
    {
      batch_no: 'LS-2026-002', source: 'manual',
      status: 'draft', version: 1, current_step: 'food_sample',
      processing_stage: 'clerk', assigned_role: 'production_clerk', assigned_to_role: 'production_clerk',
      slaHours: 24, is_overdue: 0, returned_count: 0,
      createdAt: baseTime,
      food: { name: '清蒸鱼', amount: '', time: t, method: '密封留样', keeper: '张三', location: '' }, // 缺amount/location
      temp: null,
      anomaly: { has: false },
      reasons: [],
      attachments: [
        { name: '清蒸鱼采购单.pdf', type: 'application/pdf', size: 128000, evidence: 'other', by: 'production_clerk' },
      ],
    },
    // ---------- 3. 超时逾期：qc_review阶段，sla_deadline已过2天 ----------
    {
      batch_no: 'LS-2026-003', source: 'manual',
      status: 'pending_review', version: 2, current_step: 'anomaly',
      processing_stage: 'qc_review', assigned_role: 'qc_supervisor',
      slaHours: 12, is_overdue: 1, returned_count: 0,
      createdAt: pastTime,
      food: { name: '番茄炒蛋', amount: '180g', time: nowStr(pastTime), method: '密封留样', keeper: '张三', location: 'A区冷藏柜' },
      temp: { value: 8.2, unit: '°C', at: nowStr(pastTime), recorder: '张三', equip: '温度计-A01', normal: false },
      anomaly: { has: true, type: 'temp_abnormal', desc: '冷藏温度超标至8.2°C，超出规范范围(0-4°C)', method: 'correct', result: '调整冷藏柜后重新测温 3.8°C', handler: '张三', at: nowStr(pastTime) },
      reasons: [
        { code: 'QC-T03', text: '温度超标未及时处理', severity: 'high', by: 'qc_supervisor' },
      ],
      attachments: [
        { name: '温度异常报警截图.png', type: 'image/png', size: 28765, evidence: 'anomaly', by: 'production_clerk' },
      ],
    },
    // ---------- 4. 退回补正：已退回1次，现在clerk重新办 ----------
    {
      batch_no: 'LS-2026-004', source: 'manual',
      status: 'draft', version: 3, current_step: 'temperature',
      processing_stage: 'clerk', assigned_role: 'production_clerk', assigned_to_role: 'production_clerk',
      slaHours: 24, is_overdue: 0, returned_count: 1,
      createdAt: pastTime,
      food: { name: '宫保鸡丁', amount: '200g', time: nowStr(pastTime), method: '密封留样', keeper: '张三', location: 'C区冷藏柜' },
      temp: { value: 4.5, unit: '°C', at: nowStr(pastTime), recorder: '张三', equip: '温度计-B02', normal: true },
      anomaly: { has: false },
      reasons: [
        { code: 'QC-R01', text: '留样量记录不一致，原始台账为250g', severity: 'medium', by: 'qc_supervisor' },
        { code: 'QC-R02', text: '缺少存放位置照片', severity: 'low', by: 'qc_supervisor' },
      ],
      attachments: [
        { name: '宫保鸡丁-原始台账扫描件.jpg', type: 'image/jpeg', size: 102938, evidence: 'audit', by: 'qc_supervisor' },
      ],
    },
    // ---------- 5. 状态冲突：manager_approval阶段，品控想归档会被拒 ----------
    {
      batch_no: 'LS-2026-005', source: 'manual',
      status: 'pending_review', version: 3, current_step: 'anomaly',
      processing_stage: 'manager_approval', assigned_role: 'production_manager',
      slaHours: 8, is_overdue: 0, returned_count: 0,
      createdAt: baseTime,
      food: { name: '麻辣豆腐', amount: '150g', time: t, method: '密封留样', keeper: '张三', location: 'B区冷藏柜' },
      temp: { value: 3.2, unit: '°C', at: t, recorder: '张三', equip: '温度计-A01', normal: true },
      anomaly: { has: true, type: 'other', desc: '台账与实际批次号略有出入', method: 'correct', result: '已核对来源并更新台账', handler: '张三', at: t },
      reasons: [
        { code: 'QC-M01', text: '批次号与采购台账尾号不一致，已核实', severity: 'low', by: 'qc_supervisor' },
      ],
      attachments: [
        { name: '品控签字确认单.png', type: 'image/png', size: 54321, evidence: 'signature', by: 'qc_supervisor' },
      ],
    },
    // ---------- 6. 对照：已归档完整单据 ----------
    {
      batch_no: 'LS-2026-006', source: 'manual',
      status: 'archived', version: 4, current_step: 'anomaly',
      processing_stage: 'completed', assigned_role: null,
      slaHours: 0, is_overdue: 0, returned_count: 0,
      createdAt: pastTime,
      food: { name: '清炒时蔬', amount: '180g', time: nowStr(pastTime), method: '密封留样', keeper: '张三', location: 'B区冷藏柜' },
      temp: { value: 4.0, unit: '°C', at: nowStr(pastTime), recorder: '张三', equip: '温度计-B02', normal: true },
      anomaly: { has: false, result: '正常归档', handler: '王五', at: nowStr(pastTime) },
      reasons: [],
      attachments: [
        { name: '归档确认单.pdf', type: 'application/pdf', size: 67890, evidence: 'audit', by: 'production_manager' },
      ],
    },
  ]

  // 给每条 demo 指定谁处理
  const clerkId = userIdMap['production_clerk']
  const qcId = userIdMap['qc_supervisor']
  const mgrId = userIdMap['production_manager']
  const recordIdMap: Record<string, string> = {}

  for (const d of demos) {
    const id = uuid()
    const createdBy = clerkId
    let assignedTo: string | null = null
    if (d.assigned_to_role) {
      assignedTo = userIdMap[d.assigned_to_role] || null
    } else if (d.assigned_role === 'production_clerk') {
      assignedTo = clerkId
    }

    // 构造sla_deadline
    const createTime = d.createdAt || baseTime
    const slaDeadline = d.is_overdue
      ? nowStr(new Date(createTime.getTime() - 2 * 24 * 3600 * 1000)) // 过去时间 => 逾期
      : (d.slaHours > 0 ? nowStr(addHours(createTime, d.slaHours)) : null)

    const createdAt = nowStr(createTime)
    const updatedAt = nowStr()

    insertRecord.run(
      id, d.batch_no, d.source, d.status, d.version, d.current_step, d.processing_stage,
      assignedTo, d.assigned_role, createdBy, createdAt, updatedAt,
      slaDeadline, d.is_overdue, d.returned_count,
    )
    console.log(`  创建单据 ${d.batch_no}  status=${d.status} stage=${d.processing_stage} overdue=${d.is_overdue} returned=${d.returned_count}`)

    // food_sample
    if (d.food) {
      insertFoodSample.run(
        uuid(), id,
        d.food.name || '', d.food.amount || '', d.food.time || '',
        d.food.method || '', d.food.keeper || '', d.food.location || '',
      )
    } else {
      insertFoodSample.run(uuid(), id, '', '', '', '', '', '')
    }
    // temperature
    if (d.temp) {
      insertTemp.run(
        uuid(), id, d.temp.value, d.temp.unit, d.temp.at || '',
        d.temp.recorder || '', d.temp.equip, d.temp.normal ? 1 : 0,
      )
    }
    // anomaly
    if (d.anomaly) {
      insertAnomaly.run(
        uuid(), id, d.anomaly.has ? 1 : 0, d.anomaly.type || '', d.anomaly.desc || '',
        d.anomaly.method || '', d.anomaly.result || '', d.anomaly.handler || '', d.anomaly.at || '',
      )
    } else {
      insertAnomaly.run(uuid(), id, 0, '', '', '', '', '', '')
    }

    // 操作日志
    let logVersion = 1

    insertLog.run(
      uuid(), id, 'create', null, 'draft', null, 'clerk',
      clerkId, 'production_clerk', '创建留样记录', logVersion++, createdAt,
    )

    if (d.status === 'pending_review' || d.status === 'archived' || d.returned_count > 0) {
      // 文员提交
      insertLog.run(
        uuid(), id, 'submit', 'draft', 'pending_review', 'clerk', 'qc_review',
        clerkId, 'production_clerk', '文员提交复核', logVersion++, createdAt,
      )
    }

    if (d.processing_stage === 'manager_approval' || d.processing_stage === 'completed') {
      insertLog.run(
        uuid(), id, 'qc_approve', 'pending_review', 'pending_review', 'qc_review', 'manager_approval',
        qcId, 'qc_supervisor', '品控审核通过，转交经理', logVersion++, nowStr(),
      )
    }

    if (d.returned_count > 0) {
      // 退回操作日志
      insertLog.run(
        uuid(), id, 'return', 'pending_review', 'draft', 'qc_review', 'clerk',
        qcId, 'qc_supervisor', '品控退回补正：请核对留样量及补充照片', logVersion++, nowStr(),
      )
    }

    if (d.processing_stage === 'completed') {
      insertLog.run(
        uuid(), id, 'archive', 'pending_review', 'archived', 'manager_approval', 'completed',
        mgrId, 'production_manager', '生产经理最终归档', d.version, nowStr(),
      )
    }

    // 异常原因
    for (const r of d.reasons) {
      insertReason.run(
        uuid(), id, r.code, r.text, r.severity, userIdMap[r.by], nowStr(),
      )
    }

    // 附件
    for (const a of d.attachments) {
      insertAttach.run(
        uuid(), id, a.name, a.type, a.size, a.evidence, userIdMap[a.by], nowStr(),
      )
    }

    recordIdMap[d.batch_no] = id
  }

  // ===== 批量审计演示数据（5种动作全覆盖）=====
  const insBatchAudit = db.prepare(`
    INSERT INTO batch_audit_records
      (id, operation_type, total_count, success_count, fail_count, operator_id, operator_role, remark, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insBatchAuditDtl = db.prepare(`
    INSERT INTO batch_audit_details
      (id, audit_id, record_id, action_result, error_message)
    VALUES (?, ?, ?, ?, ?)
  `)

  // 1. submit：文员批量提交（全部成功）
  const batchSubmit = uuid()
  insBatchAudit.run(batchSubmit, 'submit', 2, 2, 0, clerkId, 'production_clerk',
    '演示：批量提交复核', nowStr(pastTime))
  insBatchAuditDtl.run(uuid(), batchSubmit, recordIdMap['LS-2026-002'], 'success', null)
  insBatchAuditDtl.run(uuid(), batchSubmit, recordIdMap['LS-2026-004'], 'success', null)

  // 2. qc_approve：品控批量品控通过（部分成功部分失败）
  const batchQc = uuid()
  insBatchAudit.run(batchQc, 'qc_approve', 3, 1, 2, qcId, 'qc_supervisor',
    '演示：批量品控通过', nowStr(pastTime))
  insBatchAuditDtl.run(uuid(), batchQc, recordIdMap['LS-2026-001'], 'success', null)
  insBatchAuditDtl.run(uuid(), batchQc, recordIdMap['LS-2026-002'], 'failed',
    '状态 draft 不可品控审核')
  insBatchAuditDtl.run(uuid(), batchQc, recordIdMap['LS-2026-005'], 'failed',
    '阶段 manager_approval 不可品控审核')

  // 3. forward_manager：品控批量转交经理（1条成功）
  const batchFwd = uuid()
  insBatchAudit.run(batchFwd, 'forward_manager', 1, 1, 0, qcId, 'qc_supervisor',
    '演示：批量转交经理', nowStr(pastTime))
  insBatchAuditDtl.run(uuid(), batchFwd, recordIdMap['LS-2026-001'], 'success', null)

  // 4. return：经理批量退回（1条成功1条失败）
  const batchRet = uuid()
  insBatchAudit.run(batchRet, 'return', 2, 1, 1, mgrId, 'production_manager',
    '演示：经理批量退回补正', nowStr(pastTime))
  insBatchAuditDtl.run(uuid(), batchRet, recordIdMap['LS-2026-001'], 'success', null)
  insBatchAuditDtl.run(uuid(), batchRet, recordIdMap['LS-2026-002'], 'failed',
    '状态 draft 不可退回')

  // 5. archive：经理批量归档（1条成功）
  const batchArc = uuid()
  insBatchAudit.run(batchArc, 'archive', 1, 1, 0, mgrId, 'production_manager',
    '演示：批量归档', nowStr(pastTime))
  insBatchAuditDtl.run(uuid(), batchArc, recordIdMap['LS-2026-005'], 'success', null)

  console.log(`已创建 5 条批量审计演示记录（${['submit','qc_approve','forward_manager','return','archive'].join('/')} 5动作全覆盖）`)

  console.log(`已创建 ${demos.length} 条穿透测试单据（5类场景+对照归档）`)
  console.log('  LS-2026-001 正常流转(品控审核中)')
  console.log('  LS-2026-002 缺材料(草稿，缺温度记录+留样量)')
  console.log('  LS-2026-003 超时逾期(qc_review + is_overdue=1)')
  console.log('  LS-2026-004 退回补正(returned_count=1，文员重新办理)')
  console.log('  LS-2026-005 状态冲突(manager_approval，用于品控越权测试)')
  console.log('  LS-2026-006 对照归档(completed)')
  closeDb()
}

seed()
