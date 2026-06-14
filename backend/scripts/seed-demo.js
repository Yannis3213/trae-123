import { db } from '../db.js'
import bcrypt from 'bcryptjs'
import { genId, now, genTicketCode } from '../utils.js'
import { ROLES, STATUS, MODULE_KEYS } from '../config.js'
import dayjs from 'dayjs'

const seed = () => {
  const hash = bcrypt.hashSync('123456', 10)

  const users = [
    { id: genId('u_'), username: 'csm01', password: hash, name: '张明', role: ROLES.CSM, created_at: now() },
    { id: genId('u_'), username: 'consultant01', password: hash, name: '李华', role: ROLES.CONSULTANT, created_at: now() },
    { id: genId('u_'), username: 'leader01', password: hash, name: '王芳', role: ROLES.LEADER, created_at: now() }
  ]

  const insertUser = db.prepare('INSERT OR IGNORE INTO users (id, username, password, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  for (const u of users) insertUser.run(u.id, u.username, u.password, u.name, u.role, u.created_at)
  console.log('用户数据写入完成')

  const csm = users[0]
  const consultant = users[1]
  const leader = users[2]

  const makeTicket = (overrides = {}) => ({
    id: genId('t_'),
    code: genTicketCode(),
    title: overrides.title || '默认需求标题',
    customer_name: overrides.customer_name || '测试客户',
    product_line: overrides.product_line || 'CRM标准版',
    priority: overrides.priority || 'medium',
    status: overrides.status || STATUS.PENDING_VERIFY,
    current_role: overrides.current_role || ROLES.CSM,
    current_handler: overrides.current_handler || null,
    submitter: overrides.submitter || csm.id,
    version: 1,
    deadline: overrides.deadline || dayjs().add(7, 'day').format('YYYY-MM-DD'),
    created_at: now(),
    updated_at: now(),
    is_overdue: overrides.is_overdue || 0,
    feedback_status: overrides.feedback_status || 'pending',
    review_status: overrides.review_status || 'pending',
    visit_status: overrides.visit_status || 'pending',
    exception_reason: overrides.exception_reason || null,
    import_batch_id: overrides.import_batch_id || null
  })

  const tickets = [
    makeTicket({
      title: '【正常流转示例-正常全流程', customer_name: 'ABC科技', status: STATUS.PENDING_VERIFY, current_role: ROLES.CSM, feedback_status: 'done', review_status: 'done', visit_status: 'done'
    }),
    makeTicket({
      title: '缺材料示例-缺需求反馈', customer_name: 'XYZ集团', status: STATUS.PENDING_VERIFY, current_role: ROLES.CONSULTANT, current_handler: consultant.id, feedback_status: 'pending', review_status: 'done', visit_status: 'done'
    }),
    makeTicket({
      title: '核验失败示例-被退回', customer_name: '123公司', status: STATUS.VERIFY_FAILED, current_role: ROLES.CONSULTANT, current_handler: consultant.id, feedback_status: 'done', review_status: 'done', visit_status: 'done', exception_reason: '产品评审证据不足，需要补正', deadline: dayjs().subtract(1, 'day').format('YYYY-MM-DD'), is_overdue: 1
    }),
    makeTicket({
      title: '状态冲突示例-已完成', customer_name: '测试科技', status: STATUS.VERIFY_DONE, current_role: ROLES.LEADER, current_handler: leader.id, feedback_status: 'done', review_status: 'done', visit_status: 'done'
    })
  ]

  const insertTicket = db.prepare('INSERT INTO tickets (id, code, title, customer_name, product_line, priority, status, current_role, current_handler, submitter, version, deadline, created_at, updated_at, is_overdue, feedback_status, review_status, visit_status, exception_reason, import_batch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  for (const t of tickets) {
    insertTicket.run(t.id, t.code, t.title, t.customer_name, t.product_line, t.priority, t.status, t.current_role, t.current_handler, t.submitter, t.version, t.deadline, t.created_at, t.updated_at, t.is_overdue, t.feedback_status, t.review_status, t.visit_status, t.exception_reason, t.import_batch_id)
  }

  const insertModule = db.prepare('INSERT INTO ticket_modules (id, ticket_id, module_key, content, evidence, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  for (const t of tickets) {
    if (t.feedback_status === 'done') {
      insertModule.run(genId('m_'), t.id, MODULE_KEYS.FEEDBACK, '客户反馈数据导出慢，希望优化导出性能', 'https://example.com/feedback.pdf', 'done', now(), now())
    }
    if (t.review_status === 'done') {
      insertModule.run(genId('m_'), t.id, MODULE_KEYS.REVIEW, '产品评审结论：Q3版本支持大数据导出优化方案评审通过', 'https://example.com/review.pdf', 'done', now(), now())
    }
    if (t.visit_status === 'done') {
      insertModule.run(genId('m_'), t.id, MODULE_KEYS.VISIT, '发布后客户回访：导出速度从2分钟优化至10秒内', 'https://example.com/visit.pdf', 'done', now(), now())
    }
  }

  const insertRecord = db.prepare('INSERT INTO process_records (id, ticket_id, handler_id, handler_name, handler_role, from_status, to_status, action, opinion, is_exception, exception_reason, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  for (const t of tickets) {
    if (t.status === STATUS.VERIFY_DONE) {
      insertRecord.run(genId('pr_'), t.id, leader.id, leader.name, leader.role, STATUS.PENDING_VERIFY, STATUS.VERIFY_DONE, 'complete', '核验通过', 0, null, 1, now())
    } else if (t.status === STATUS.VERIFY_FAILED) {
      insertRecord.run(genId('pr_'), t.id, leader.id, leader.name, leader.role, STATUS.PENDING_VERIFY, STATUS.VERIFY_FAILED, 'reject', '产品评审证据不足，需要补正', 1, '产品评审证据不足，需要补正', 1, now())
      insertRecord.run(genId('pr_'), t.id, consultant.id, consultant.name, consultant.role, STATUS.VERIFY_FAILED, STATUS.VERIFY_FAILED, 'submit', '已补正后重新提交', 0, null, 1, now())
    }
  }

  console.log('演示数据初始化完成')
}

seed()
