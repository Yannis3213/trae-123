import { getDb } from '../db.js';
import { ROLES, STATUS, STATUS_NAMES, FOLLOWUP_TYPE_NAMES, ROLE_NAMES } from '../constants.js';
import { computeUrgency, genId, getOrderDetail, validateHandleRequest } from '../utils.js';
import dayjs from 'dayjs';

export default async function (fastify) {
  fastify.get('/', async (request, reply) => {
    const { status, followup_type, urgency, keyword } = request.query;
    const db = getDb();
    const user = request.user;

    let sql = 'SELECT * FROM followup_orders WHERE 1=1';
    const params = [];

    if (user.role === ROLES.REGISTRAR) {
      sql += ' AND (current_handler = ? OR responsible_person = ?)';
      params.push(user.id, user.id);
    } else if (user.role === ROLES.SUPERVISOR || user.role === ROLES.RISK_AUDITOR) {
      sql += ' AND status IN (?, ?, ?)';
      params.push(STATUS.PENDING_AUDIT, STATUS.UNDER_REVIEW, STATUS.PENDING_CORRECTION);
    } else if (user.role === ROLES.REVIEWER || user.role === ROLES.CREDIT_OFFICER) {
    } else {
      sql += ' AND 1=0';
    }

    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (followup_type) {
      sql += ' AND followup_type = ?';
      params.push(followup_type);
    }
    if (keyword) {
      sql += ' AND (customer_name LIKE ? OR loan_no LIKE ? OR id LIKE ?)';
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw);
    }

    sql += ' ORDER BY deadline ASC, created_at DESC';

    let orders = db.prepare(sql).all(...params);

    if (urgency) {
      orders = orders.filter(o => computeUrgency(o.deadline) === urgency);
    }

    const users = db.prepare('SELECT id, name, role FROM users').all();
    const userMap = {};
    for (const u of users) userMap[u.id] = u;

    orders = orders.map(o => ({
      ...o,
      statusName: STATUS_NAMES[o.status] || o.status,
      followupTypeName: FOLLOWUP_TYPE_NAMES[o.followup_type] || o.followup_type,
      urgency: computeUrgency(o.deadline),
      responsible_person_name: userMap[o.responsible_person]?.name || o.responsible_person,
      current_handler_name: userMap[o.current_handler]?.name || o.current_handler,
      current_role_name: ROLE_NAMES[o.current_role] || o.current_role,
    }));

    db.close();

    const counts = {
      total: orders.length,
      normal: orders.filter(o => o.urgency === 'normal').length,
      approaching: orders.filter(o => o.urgency === 'approaching').length,
      overdue: orders.filter(o => o.urgency === 'overdue').length,
      pending_correction: orders.filter(o => o.status === STATUS.PENDING_CORRECTION).length,
      under_review: orders.filter(o => o.status === STATUS.UNDER_REVIEW).length,
      completed: orders.filter(o => o.status === STATUS.COMPLETED).length,
    };

    return { list: orders, counts };
  });

  fastify.get('/:id', async (request, reply) => {
    const { id } = request.params;
    const db = getDb();
    const order = getOrderDetail(db, id, request.user);
    db.close();
    if (!order) {
      reply.code(404).send({ error: '跟进单不存在' });
      return;
    }
    order.statusName = STATUS_NAMES[order.status] || order.status;
    order.followupTypeName = FOLLOWUP_TYPE_NAMES[order.followup_type] || order.followup_type;
    order.current_role_name = ROLE_NAMES[order.current_role] || order.current_role;
    return order;
  });

  fastify.post('/', async (request, reply) => {
    const user = request.user;
    if (user.role !== ROLES.REGISTRAR) {
      reply.code(403).send({ error: '只有登记员可以创建跟进单' });
      return;
    }
    const { customer_name, loan_no, loan_amount, followup_type, deadline, responsible_person, description } = request.body;
    if (!customer_name || !loan_no || !loan_amount || !followup_type || !deadline || !responsible_person || !description) {
      reply.code(400).send({ error: '缺少必填字段' });
      return;
    }
    const db = getDb();
    const id = 'F' + dayjs().format('YYYYMMDDHHmmss');
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    db.prepare(`
      INSERT INTO followup_orders
      (id, customer_name, loan_no, loan_amount, followup_type, status, current_handler, current_role, deadline, responsible_person, description, version, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, customer_name, loan_no, loan_amount, followup_type, STATUS.PENDING_AUDIT, user.id, user.role, deadline, responsible_person, description, 1, now, now);

    db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      genId('R'), id, 'draft', STATUS.PENDING_AUDIT, 'submit', user.id, user.role, '创建并提交跟进单', now
    );
    db.close();
    return { id };
  });

  fastify.post('/:id/submit', async (request, reply) => {
    const { id } = request.params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
    if (!order) { reply.code(404).send({ error: '跟进单不存在' }); db.close(); return; }

    const errors = validateHandleRequest(order, request.user, request.body);
    if (errors.length) { reply.code(400).send({ error: errors.join('；') }); db.close(); return; }

    const { opinion, audit_note, attachments } = request.body;
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const nextStatus = STATUS.PENDING_AUDIT;
    const nextHandler = request.user.id;
    const nextRole = ROLES.REGISTRAR;

    const tx = db.transaction(() => {
      db.prepare('UPDATE followup_orders SET status = ?, current_handler = ?, current_role = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
        .run(nextStatus, nextHandler, nextRole, now, id, order.version);

      db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(genId('R'), id, order.status, nextStatus, 'resubmit', request.user.id, request.user.role, opinion || '重新提交', now);

      db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
        .run(genId('N'), id, audit_note || '重新提交', request.user.id, now);

      if (attachments && attachments.length) {
        const stmt = db.prepare('INSERT INTO attachments (id, order_id, name, type, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)');
        for (const a of attachments) stmt.run(genId('A'), id, a.name, a.type || 'document', request.user.id, now);
      }
    });
    tx();
    db.close();
    return { success: true, id };
  });

  fastify.post('/:id/approve', async (request, reply) => {
    const { id } = request.params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
    if (!order) { reply.code(404).send({ error: '跟进单不存在' }); db.close(); return; }

    const user = request.user;
    if (order.status === STATUS.PENDING_AUDIT && user.role !== ROLES.SUPERVISOR) {
      reply.code(403).send({ error: '只有审核主管可以审核待审核单据' }); db.close(); return;
    }
    if (order.status === STATUS.UNDER_REVIEW && user.role !== ROLES.REVIEWER) {
      reply.code(403).send({ error: '只有复核负责人可以复核单据' }); db.close(); return;
    }

    const errors = validateHandleRequest(order, user, request.body);
    if (errors.length) { reply.code(400).send({ error: errors.join('；') }); db.close(); return; }

    const { opinion, audit_note, responsible_person, deadline } = request.body;
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const isSupervisorStep = order.status === STATUS.PENDING_AUDIT;
    const nextStatus = isSupervisorStep ? STATUS.UNDER_REVIEW : STATUS.COMPLETED;
    const nextHandler = isSupervisorStep ? 'U003' : user.id;
    const nextRole = isSupervisorStep ? ROLES.REVIEWER : user.role;
    const newDeadline = deadline || order.deadline;
    const newResponsible = responsible_person || order.responsible_person;

    const tx = db.transaction(() => {
      db.prepare('UPDATE followup_orders SET status = ?, current_handler = ?, current_role = ?, deadline = ?, responsible_person = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
        .run(nextStatus, nextHandler, nextRole, newDeadline, newResponsible, now, id, order.version);

      db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(genId('R'), id, order.status, nextStatus, 'approve', user.id, user.role, opinion || '审核通过', now);

      db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
        .run(genId('N'), id, audit_note || '审核通过', user.id, now);
    });
    tx();
    db.close();
    return { success: true, id };
  });

  fastify.post('/:id/reject', async (request, reply) => {
    const { id } = request.params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
    if (!order) { reply.code(404).send({ error: '跟进单不存在' }); db.close(); return; }

    const user = request.user;
    if (order.status === STATUS.PENDING_AUDIT && user.role !== ROLES.SUPERVISOR) {
      reply.code(403).send({ error: '只有审核主管可以退回待审核单据' }); db.close(); return;
    }
    if (order.status === STATUS.UNDER_REVIEW && user.role !== ROLES.REVIEWER) {
      reply.code(403).send({ error: '只有复核负责人可以退回复核中单据' }); db.close(); return;
    }

    const errors = validateHandleRequest(order, user, request.body);
    if (errors.length) { reply.code(400).send({ error: errors.join('；') }); db.close(); return; }

    const { opinion, audit_note, exception_reason, exception_type, deadline } = request.body;
    if (!exception_reason) { reply.code(400).send({ error: '退回必须填写异常原因' }); db.close(); return; }

    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const nextStatus = STATUS.PENDING_CORRECTION;
    const nextHandler = order.responsible_person;
    const nextRole = ROLES.REGISTRAR;
    const newDeadline = deadline || order.deadline;

    const tx = db.transaction(() => {
      db.prepare('UPDATE followup_orders SET status = ?, current_handler = ?, current_role = ?, deadline = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
        .run(nextStatus, nextHandler, nextRole, newDeadline, now, id, order.version);

      db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(genId('R'), id, order.status, nextStatus, 'reject', user.id, user.role, opinion || '退回补正', now);

      db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
        .run(genId('N'), id, audit_note || '退回补正', user.id, now);

      db.prepare(`INSERT INTO exception_reasons (id, order_id, reason, type, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
        .run(genId('E'), id, exception_reason, exception_type || 'missing_material', user.id, now);
    });
    tx();
    db.close();
    return { success: true, id };
  });

  fastify.post('/:id/archive', async (request, reply) => {
    const { id } = request.params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
    if (!order) { reply.code(404).send({ error: '跟进单不存在' }); db.close(); return; }

    const user = request.user;
    if (user.role !== ROLES.REVIEWER) {
      reply.code(403).send({ error: '只有复核负责人可以归档' }); db.close(); return;
    }
    if (order.status !== STATUS.UNDER_REVIEW) {
      reply.code(400).send({ error: '只有复核中状态可以归档' }); db.close(); return;
    }

    const errors = validateHandleRequest(order, user, request.body);
    if (errors.length) { reply.code(400).send({ error: errors.join('；') }); db.close(); return; }

    const { opinion, audit_note } = request.body;
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

    const tx = db.transaction(() => {
      db.prepare('UPDATE followup_orders SET status = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
        .run(STATUS.COMPLETED, now, id, order.version);

      db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(genId('R'), id, order.status, STATUS.COMPLETED, 'archive', user.id, user.role, opinion || '归档办结', now);

      db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
        .run(genId('N'), id, audit_note || '归档办结', user.id, now);
    });
    tx();
    db.close();
    return { success: true, id };
  });

  fastify.post('/batch/process', async (request, reply) => {
    const { ids, action, opinion, audit_note, exception_reason, exception_type } = request.body;
    if (!ids || !ids.length) { reply.code(400).send({ error: '请选择要处理的单据' }); return; }
    if (!action) { reply.code(400).send({ error: '请指定处理动作' }); return; }

    const results = [];
    const db = getDb();

    for (const id of ids) {
      try {
        const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
        if (!order) {
          results.push({ id, success: false, error: '单据不存在' });
          continue;
        }

        let actionAllowed = true;
        let allowedRoles = [];

        if (action === 'approve') {
          if (order.status === STATUS.PENDING_AUDIT) allowedRoles = [ROLES.SUPERVISOR];
          else if (order.status === STATUS.UNDER_REVIEW) allowedRoles = [ROLES.REVIEWER];
          else actionAllowed = false;
        } else if (action === 'reject') {
          if (order.status === STATUS.PENDING_AUDIT) allowedRoles = [ROLES.SUPERVISOR];
          else if (order.status === STATUS.UNDER_REVIEW) allowedRoles = [ROLES.REVIEWER];
          else actionAllowed = false;
        } else if (action === 'archive') {
          allowedRoles = [ROLES.REVIEWER];
          if (order.status !== STATUS.UNDER_REVIEW) actionAllowed = false;
        } else {
          results.push({ id, success: false, error: `未知动作: ${action}` });
          continue;
        }

        if (!actionAllowed) {
          results.push({ id, success: false, error: `当前状态(${STATUS_NAMES[order.status]})不支持此动作` });
          continue;
        }
        if (!allowedRoles.includes(request.user.role)) {
          results.push({ id, success: false, error: `当前角色无此操作权限` });
          continue;
        }
        if (order.current_handler !== request.user.id && order.status !== STATUS.UNDER_REVIEW) {
          results.push({ id, success: false, error: `当前处理人不是您` });
          continue;
        }
        if (!opinion) {
          results.push({ id, success: false, error: '处理意见不能为空' });
          continue;
        }
        if (!audit_note) {
          results.push({ id, success: false, error: '审计备注不能为空' });
          continue;
        }
        if (action === 'reject' && !exception_reason) {
          results.push({ id, success: false, error: '退回必须填写异常原因' });
          continue;
        }

        const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

        if (action === 'approve') {
          const isSupervisorStep = order.status === STATUS.PENDING_AUDIT;
          const nextStatus = isSupervisorStep ? STATUS.UNDER_REVIEW : STATUS.COMPLETED;
          const nextHandler = isSupervisorStep ? 'U003' : request.user.id;
          const nextRole = isSupervisorStep ? ROLES.REVIEWER : request.user.role;
          const tx = db.transaction(() => {
            db.prepare('UPDATE followup_orders SET status = ?, current_handler = ?, current_role = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
              .run(nextStatus, nextHandler, nextRole, now, id, order.version);
            db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
              .run(genId('R'), id, order.status, nextStatus, 'approve', request.user.id, request.user.role, opinion, now);
            db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
              .run(genId('N'), id, audit_note, request.user.id, now);
          });
          tx();
          results.push({ id, success: true, message: '审核通过' });
        } else if (action === 'reject') {
          const tx = db.transaction(() => {
            db.prepare('UPDATE followup_orders SET status = ?, current_handler = ?, current_role = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
              .run(STATUS.PENDING_CORRECTION, order.responsible_person, ROLES.REGISTRAR, now, id, order.version);
            db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
              .run(genId('R'), id, order.status, STATUS.PENDING_CORRECTION, 'reject', request.user.id, request.user.role, opinion, now);
            db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
              .run(genId('N'), id, audit_note, request.user.id, now);
            db.prepare(`INSERT INTO exception_reasons (id, order_id, reason, type, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
              .run(genId('E'), id, exception_reason, exception_type || 'missing_material', request.user.id, now);
          });
          tx();
          results.push({ id, success: true, message: '已退回补正' });
        } else if (action === 'archive') {
          const tx = db.transaction(() => {
            db.prepare('UPDATE followup_orders SET status = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
              .run(STATUS.COMPLETED, now, id, order.version);
            db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
              .run(genId('R'), id, order.status, STATUS.COMPLETED, 'archive', request.user.id, request.user.role, opinion, now);
            db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
              .run(genId('N'), id, audit_note, request.user.id, now);
          });
          tx();
          results.push({ id, success: true, message: '已归档办结' });
        }
      } catch (err) {
        results.push({ id, success: false, error: err.message || '处理失败' });
      }
    }

    db.close();
    const successCount = results.filter(r => r.success).length;
    const failCount = results.length - successCount;
    return { results, summary: { total: results.length, success: successCount, fail: failCount } };
  });

  fastify.post('/:id/attachments', async (request, reply) => {
    const { id } = request.params;
    const { name, type } = request.body;
    if (!name) { reply.code(400).send({ error: '附件名称不能为空' }); return; }
    const db = getDb();
    const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
    if (!order) { reply.code(404).send({ error: '跟进单不存在' }); db.close(); return; }
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const aid = genId('A');
    db.prepare('INSERT INTO attachments (id, order_id, name, type, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(aid, id, name, type || 'document', request.user.id, now);
    db.close();
    return { id: aid };
  });
}
