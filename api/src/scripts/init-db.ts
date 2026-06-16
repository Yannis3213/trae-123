import { db, initTables, getDbPath } from '../db'
import dayjs from 'dayjs'
import crypto from 'crypto'

function uid(): string {
  return crypto.randomUUID()
}

export const seedUsers = [
  {
    id: 'u_sqj_001',
    name: '张伟',
    role: 'community_worker',
    department: '阳光社区居委会',
    username: 'zhangwei'
  },
  {
    id: 'u_sqj_002',
    name: '李娜',
    role: 'community_worker',
    department: '春风社区居委会',
    username: 'lina'
  },
  {
    id: 'u_jd_001',
    name: '王强',
    role: 'street_clerk',
    department: '街道办事处-网格管理科',
    username: 'wangqiang'
  },
  {
    id: 'u_jd_002',
    name: '陈静',
    role: 'street_clerk',
    department: '街道办事处-综合治理办',
    username: 'chenjing'
  },
  {
    id: 'u_ld_001',
    name: '刘建国',
    role: 'leader',
    department: '街道办事处',
    username: 'liujianguo'
  }
]

function seedUserTable() {
  const insert = db.prepare(
    'INSERT OR IGNORE INTO users (id, name, role, department, username) VALUES (?, ?, ?, ?, ?)'
  )
  const tx = db.transaction(() => {
    for (const u of seedUsers) {
      insert.run(u.id, u.name, u.role, u.department, u.username)
    }
  })
  tx()
  console.log('✓ 用户表初始化完成，共', seedUsers.length, '条记录')
}

const eventTitles = [
  { t: '小区楼道杂物堆积存在消防隐患', loc: '阳光社区3号楼2单元', grid: 'GRID-YG-003' },
  { t: '沿街商铺违规占道经营', loc: '春风路88-96号', grid: 'GRID-CF-012' },
  { t: '路灯故障夜间照明缺失', loc: '和平街东段12盏', grid: 'GRID-HP-007' },
  { t: '生活垃圾未及时清运气味扰民', loc: '阳光社区5号垃圾点', grid: 'GRID-YG-005' },
  { t: '老旧小区外墙瓷砖脱落风险', loc: '幸福里小区7号楼外墙', grid: 'GRID-XF-007' },
  { t: '非机动车乱停放堵塞消防通道', loc: '春风社区2号门', grid: 'GRID-CF-002' },
  { t: '流动摊贩无照经营影响交通', loc: '建设路与人民路交叉口', grid: 'GRID-JS-001' },
  { t: '排水井盖破损需紧急更换', loc: '和平街与文化路交叉口', grid: 'GRID-HP-009' },
  { t: '养犬不牵绳粪便不清理', loc: '阳光社区中心花园', grid: 'GRID-YG-001' },
  { t: '小广告乱张贴影响市容', loc: '春风路沿线公交站亭', grid: 'GRID-CF-008' },
  { t: '老旧管线外露存在安全隐患', loc: '幸福里小区1-3号楼间', grid: 'GRID-XF-001' },
  { t: '餐饮商户油烟排放扰民', loc: '美食街15-23号', grid: 'GRID-MS-003' },
  { t: '路面坑洼积水影响通行', loc: '建设路西段200米范围', grid: 'GRID-JS-005' },
  { t: '绿化带被占为私人菜地', loc: '阳光社区东侧绿化带', grid: 'GRID-YG-008' },
  { t: '噪音污染夜间施工扰民', loc: '春风路建筑工地', grid: 'GRID-CF-015' },
  { t: '健身器材老化损坏需维修', loc: '幸福里社区活动广场', grid: 'GRID-XF-011' },
  { t: '电动车飞线充电消防隐患', loc: '阳光社区4号楼下', grid: 'GRID-YG-004' },
  { t: '公共卫生间设施损坏', loc: '和平街中段公共厕所', grid: 'GRID-HP-011' },
  { t: '盲道被占用影响残障人士', loc: '人民路沿线商铺门前', grid: 'GRID-RM-004' },
  { t: '围墙倾斜开裂存在倒塌风险', loc: '幸福里小区东侧围墙', grid: 'GRID-XF-009' }
]

const responsiblePersons = ['赵师傅', '钱组长', '孙队长', '周主任', '吴科长']
const abnormalTagsList = ['超期未处理', '多次退回', '附件缺失', '结果不详实', '责任人联系不上']

function buildEvent(
  idx: number,
  status: 'pending_receipt' | 'abnormal_return' | 'receipt_completed',
  submitter: typeof seedUsers[0],
  handler: typeof seedUsers[0],
  overdue: boolean,
  withReturn = false,
  withResult = false,
  withAbnormal: string[] = []
) {
  const base = eventTitles[idx % eventTitles.length]
  const seq = String(idx + 1).padStart(4, '0')
  const priority = (['high', 'medium', 'low'] as const)[idx % 3]
  const daysOffset = overdue ? -5 : (idx % 2 === 0 ? 3 : 10)
  return {
    id: uid(),
    event_no: `GE${dayjs().format('YYYYMM')}${seq}`,
    title: base.t,
    description: `日常巡查发现：${base.t}。具体位置：${base.loc}。请相关部门按网格管理要求处置，确保月底前完成闭环。`,
    location: base.loc,
    grid_code: base.grid,
    responsible_person: responsiblePersons[idx % responsiblePersons.length],
    priority,
    deadline: dayjs().add(daysOffset, 'day').format('YYYY-MM-DD HH:mm:ss'),
    submitter_id: submitter.id,
    submitter_name: submitter.name,
    current_handler_id: handler.id,
    current_handler_name: handler.name,
    current_handler_role: handler.role,
    status,
    result: withResult ? `已按规范完成处置：${base.t}已清理/修复/整改到位，现场复查合格，拍照留证存档。` : '',
    return_reason: withReturn ? '处置结果描述过于简单，未附现场处置后对比照片，需补充佐证材料后重新提交。' : '',
    abnormal_tags: JSON.stringify(withAbnormal),
    attachments: JSON.stringify([
      { name: '现场照片1.jpg', size: '2.3MB', uploadTime: dayjs().subtract(2, 'hour').format('YYYY-MM-DD HH:mm') },
      { name: '巡查记录.pdf', size: '560KB', uploadTime: dayjs().subtract(3, 'hour').format('YYYY-MM-DD HH:mm') }
    ]),
    audit_remark: '',
    is_overdue: overdue ? 1 : 0,
    created_at: dayjs().subtract(1 + idx, 'day').format('YYYY-MM-DD HH:mm:ss'),
    updated_at: dayjs().subtract(idx % 3, 'hour').format('YYYY-MM-DD HH:mm:ss')
  }
}

let auditIndex = 0
function addAudit(
  eventId: string,
  action: string,
  operator: typeof seedUsers[0],
  oldStatus: string,
  newStatus: string,
  remark: string
) {
  auditIndex++
  const stmt = db.prepare(`
    INSERT INTO audit_logs (id, event_id, action, operator_id, operator_name, operator_role, old_status, new_status, remark, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  stmt.run(
    `AUDIT_${Date.now()}_${auditIndex}`,
    eventId,
    action,
    operator.id,
    operator.name,
    operator.role,
    oldStatus,
    newStatus,
    remark,
    dayjs().subtract(auditIndex % 5, 'hour').format('YYYY-MM-DD HH:mm:ss')
  )
}

function seedGridEvents() {
  const sqj001 = seedUsers[0]
  const sqj002 = seedUsers[1]
  const jd001 = seedUsers[2]
  const jd002 = seedUsers[3]
  const ld001 = seedUsers[4]

  const events: any[] = []

  for (let i = 0; i < 4; i++) {
    const ev = buildEvent(i, 'pending_receipt', sqj001, jd001, i === 3, false, false, i === 2 ? [abnormalTagsList[0]] : [])
    events.push(ev)
  }
  for (let i = 4; i < 7; i++) {
    const ev = buildEvent(i, 'pending_receipt', sqj002, jd002, i === 6, false, false, i === 5 ? [abnormalTagsList[4]] : [])
    events.push(ev)
  }

  for (let i = 7; i < 10; i++) {
    const ev = buildEvent(i, 'abnormal_return', sqj001, sqj001, i === 9, true, false, [abnormalTagsList[1], abnormalTagsList[2]])
    events.push(ev)
  }
  for (let i = 10; i < 12; i++) {
    const ev = buildEvent(i, 'abnormal_return', sqj002, sqj002, false, true, false, [abnormalTagsList[3]])
    events.push(ev)
  }

  for (let i = 12; i < 15; i++) {
    const ev = buildEvent(i, 'receipt_completed', sqj001, ld001, false, false, true, [])
    events.push(ev)
  }
  for (let i = 15; i < 18; i++) {
    const ev = buildEvent(i, 'receipt_completed', sqj002, ld001, false, false, true, [])
    events.push(ev)
  }
  events.push(buildEvent(18, 'pending_receipt', sqj001, ld001, false, false, false, []))
  events.push(buildEvent(19, 'pending_receipt', sqj002, ld001, true, false, false, [abnormalTagsList[0]]))

  const insertStmt = db.prepare(`
    INSERT INTO grid_events (
      id, event_no, title, description, location, grid_code, responsible_person, priority, deadline,
      submitter_id, submitter_name, current_handler_id, current_handler_name, current_handler_role,
      status, result, return_reason, abnormal_tags, attachments, audit_remark, is_overdue,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const tx = db.transaction(() => {
    for (const ev of events) {
      insertStmt.run(
        ev.id, ev.event_no, ev.title, ev.description, ev.location, ev.grid_code,
        ev.responsible_person, ev.priority, ev.deadline,
        ev.submitter_id, ev.submitter_name, ev.current_handler_id, ev.current_handler_name, ev.current_handler_role,
        ev.status, ev.result, ev.return_reason, ev.abnormal_tags, ev.attachments, ev.audit_remark, ev.is_overdue,
        ev.created_at, ev.updated_at
      )
    }
  })
  tx()
  console.log('✓ 网格事件单初始化完成，共', events.length, '条记录')

  for (const ev of events) {
    addAudit(ev.id, '发起事件单', { ...seedUsers.find(u => u.id === ev.submitter_id)! }, '', 'pending_receipt', `社区专干发起事件：${ev.title}`)
    if (ev.status === 'abnormal_return') {
      addAudit(ev.id, '分派处置', jd001, 'pending_receipt', 'pending_receipt', '分派至对应科室处理')
      addAudit(ev.id, '提交结果', { ...seedUsers.find(u => u.id === ev.submitter_id)! }, 'pending_receipt', 'pending_receipt', '初次提交处置结果')
      addAudit(ev.id, '异常回传', jd001, 'pending_receipt', 'abnormal_return', ev.return_reason)
    }
    if (ev.status === 'receipt_completed') {
      addAudit(ev.id, '分派处置', jd001, 'pending_receipt', 'pending_receipt', '分派至对应科室处理')
      addAudit(ev.id, '提交结果', { ...seedUsers.find(u => u.id === ev.submitter_id)! }, 'pending_receipt', 'pending_receipt', '提交处置结果及佐证材料')
      addAudit(ev.id, '复核关闭', ld001, 'pending_receipt', 'receipt_completed', '复核通过，结果符合要求，予以关闭')
    }
  }
  console.log('✓ 审计轨迹初始化完成')
}

export function runInit() {
  console.log('开始初始化 SQLite 数据库...')
  console.log('数据库路径:', getDbPath())
  initTables()
  seedUserTable()
  seedGridEvents()
  console.log('\n========================================')
  console.log('  数据库初始化完成 ✅')
  console.log('========================================\n')
}

if (process.argv[1] && process.argv[1].includes('init-db')) {
  runInit()
}
