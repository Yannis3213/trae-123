import { getDb, closeDb } from './db.js'
import { hashSync } from 'bcryptjs'
import { v4 as uuid } from 'uuid'

function seed() {
  const db = getDb()

  const userCount = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as any).cnt
  if (userCount > 0) {
    console.log('数据库已有数据，跳过种子')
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
    INSERT INTO sample_records (id, batch_no, source, status, version, current_step, assigned_to, assigned_role, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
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
    INSERT INTO process_logs (id, record_id, action, from_status, to_status, operator_id, operator_role, remark)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)

  type DemoRecord = {
    id: string
    batch_no: string
    source: string
    status: 'draft' | 'pending_review' | 'archived'
    version: number
    current_step: 'food_sample' | 'temperature' | 'anomaly'
    assigned_to: string | null
    assigned_role: 'production_clerk' | 'qc_supervisor' | 'production_manager' | null
    food: { name: string; amount: string; time: string; method: string; keeper: string; location: string }
    temp: { value: number; unit: string; at: string; recorder: string; equip: string; normal: boolean } | null
    anomaly: { has: boolean; type: string; desc: string; method: string; result: string; handler: string; at: string } | null
  }

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ')
  const demos: DemoRecord[] = [
    {
      id: uuid(), batch_no: 'LS-2026-001', source: 'manual', status: 'draft', version: 1,
      current_step: 'food_sample', assigned_to: userIdMap['production_clerk'], assigned_role: 'production_clerk',
      food: { name: '红烧肉', amount: '200g', time: now, method: '密封留样', keeper: '张三', location: 'A区冷藏柜' },
      temp: null, anomaly: null,
    },
    {
      id: uuid(), batch_no: 'LS-2026-002', source: 'manual', status: 'pending_review', version: 1,
      current_step: 'anomaly', assigned_to: userIdMap['qc_supervisor'], assigned_role: 'qc_supervisor',
      food: { name: '清蒸鱼', amount: '150g', time: now, method: '密封留样', keeper: '张三', location: 'B区冷藏柜' },
      temp: { value: 3.5, unit: '°C', at: now, recorder: '李四', equip: '温度计-A01', normal: true },
      anomaly: null,
    },
    {
      id: uuid(), batch_no: 'LS-2026-003', source: 'manual', status: 'pending_review', version: 2,
      current_step: 'anomaly', assigned_to: userIdMap['qc_supervisor'], assigned_role: 'qc_supervisor',
      food: { name: '番茄炒蛋', amount: '180g', time: now, method: '密封留样', keeper: '张三', location: 'A区冷藏柜' },
      temp: { value: 8.2, unit: '°C', at: now, recorder: '李四', equip: '温度计-A01', normal: false },
      anomaly: null,
    },
    {
      id: uuid(), batch_no: 'LS-2026-004', source: 'manual', status: 'archived', version: 1,
      current_step: 'anomaly', assigned_to: null, assigned_role: null,
      food: { name: '宫保鸡丁', amount: '200g', time: now, method: '密封留样', keeper: '张三', location: 'C区冷藏柜' },
      temp: { value: 4.0, unit: '°C', at: now, recorder: '李四', equip: '温度计-B02', normal: true },
      anomaly: { has: false, type: '', desc: '', method: '', result: '正常归档', handler: '王五', at: now },
    },
  ]

  for (const d of demos) {
    insertRecord.run(d.id, d.batch_no, d.source, d.status, d.version, d.current_step, d.assigned_to, d.assigned_role, userIdMap['production_clerk'])
    insertFoodSample.run(uuid(), d.id, d.food.name, d.food.amount, d.food.time, d.food.method, d.food.keeper, d.food.location)
    if (d.temp) {
      insertTemp.run(uuid(), d.id, d.temp.value, d.temp.unit, d.temp.at, d.temp.recorder, d.temp.equip, d.temp.normal ? 1 : 0)
    }
    if (d.anomaly) {
      insertAnomaly.run(uuid(), d.id, d.anomaly.has ? 1 : 0, d.anomaly.type, d.anomaly.desc, d.anomaly.method, d.anomaly.result, d.anomaly.handler, d.anomaly.at)
    }
    insertLog.run(uuid(), d.id, 'create', null, 'draft', userIdMap['production_clerk'], 'production_clerk', '创建留样记录')
    if (d.status === 'pending_review') {
      insertLog.run(uuid(), d.id, 'submit', 'draft', 'pending_review', userIdMap['production_clerk'], 'production_clerk', '提交复核')
    }
    if (d.status === 'archived') {
      insertLog.run(uuid(), d.id, 'submit', 'draft', 'pending_review', userIdMap['production_clerk'], 'production_clerk', '提交复核')
      insertLog.run(uuid(), d.id, 'archive', 'pending_review', 'archived', userIdMap['production_manager'], 'production_manager', '归档')
    }
  }

  console.log('已创建4条演示留样记录')
  closeDb()
}

seed()
