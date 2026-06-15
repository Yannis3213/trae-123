import { getDb } from '../db.js';
import { ROLES, STATUS, STATUS_NAMES, FOLLOWUP_TYPE_NAMES, ROLE_NAMES, URGENCY } from '../constants.js';
import { computeUrgency, genId, getOrderDetail, validateHandleRequest } from '../utils.js';
import dayjs from 'dayjs';

function buildListQuery(user) {
  let sql = 'SELECT * FROM followup_orders WHERE 1=1';
  const params = [];

  switch (user.role) {
    case ROLES.CREDIT_OFFICER:
      sql += ' AND (responsible_person = ? OR current_handler = ?)';
      params.push(user.id, user.id);
      break;
    case ROLES.REGISTRAR:
      sql += ' AND (current_handler = ? OR responsible_person = ?)';
      params.push(user.id, user.id);
      break;
    case ROLES.RISK_AUDITOR:
      sql += ' AND status IN (?, ?, ?)';
      params.push(STATUS.PENDING_AUDIT, STATUS.UNDER_REVIEW, STATUS.PENDING_CORRECTION);
      break;
    case ROLES.SUPERVISOR:
      sql += ' AND status IN (?, ?, ?)';
      params.push(STATUS.PENDING_AUDIT, STATUS.UNDER_REVIEW, STATUS.PENDING_CORRECTION);
      break;
    case ROLES.REVIEWER:
      break;
    default:
      sql += ' AND 1=0';
  }

  return { sql, params };
}

function canUserView(order, user) {
  if (user.role === ROLES.REVIEWER) return { allowed: true };
  if (user.role === ROLES.SUPERVISOR || user.role === ROLES.RISK_AUDITOR) {
    if ([STATUS.PENDING_AUDIT, STATUS.UNDER_REVIEW, STATUS.PENDING_CORRECTION].includes(order.status)) {
      return { allowed: true };
    }
  }
  if (user.role === ROLES.CREDIT_OFFICER || user.role === ROLES.REGISTRAR) {
    if (order.responsible_person === user.id || order.current_handler === user.id) {
      return { allowed: true };
    }
  }
  return { allowed: false, reason: '您无权查看此跟进单' };
}

function canUserHandle(order, user, action) {
  if (order.status === STATUS.COMPLETED) {
    return { allowed: false, reason: '该跟进单已办结，无法继续处理' };
  }

  if (action === 'approve' || action === 'reject') {
    if (order.status === STATUS.PENDING_AUDIT) {
      if (user.role !== ROLES.SUPERVISOR && user.role !== ROLES.RISK_AUDITOR) {
        return { allowed: false, reason: '只有审核主管或风控审核员可以审核待审核单据' };
      }
    } else if (order.status === STATUS.UNDER_REVIEW) {
      if (user.role !== ROLES.REVIEWER) {
        return { allowed: false, reason: '只有复核负责人可以复核中单据' };
      }
    } else {
      return { allowed: false, reason: `当前状态"${STATUS_NAMES[order.status]}"不支持审核动作` };
    }
  }

  if (action === 'submit' || action === 'resubmit') {
    if (order.status !== STATUS.DRAFT && order.status !== STATUS.PENDING_CORRECTION) {
      return { allowed: false, reason: `当前状态"${STATUS_NAMES[order.status]}"不支持提交动作` };
    }
    if (order.current_handler !== user.id) {
      return { allowed: false, reason: `当前处理人不是您，无权提交此跟进单` };
    }
    return { allowed: true };
  }

  if (action === 'archive') {
    if (order.status !== STATUS.UNDER_REVIEW) {
      return { allowed: false, reason: '只有复核中状态可以归档' };
    }
    if (user.role !== ROLES.REVIEWER) {
      return { allowed: false, reason: '只有复核负责人可以归档' };
    }
  }

  if (order.current_handler !== user.id) {
    return { allowed: false, reason: `当前处理人不是您（${order.current_handler_name || order.current_handler}），无权处理此跟进单` };
  }

  return { allowed: true };
}

function validateOrderPayload(order, user, payload, action) {
  const errors = [];
  const errorTypes = [];

  if (payload.version !== undefined && payload.version !== order.version) {
    errors.push(`版本冲突：当前版本为 v${order.version}，您提交的版本为 v${payload.version}，请刷新后重试`);
    errorTypes.push('version_conflict');
  }

  if (action === 'reject' && !payload.exception_reason) {
    errors.push('退回必须填写异常原因');
    errorTypes.push('missing_exception_reason');
  }

  if (!payload.opinion || !String(payload.opinion).trim()) {
    errors.push('处理意见不能为空');
    errorTypes.push('missing_opinion');
  }

  if (!payload.audit_note || !String(payload.audit_note).trim()) {
    errors.push('审计备注不能为空');
    errorTypes.push('missing_audit_note');
  }

  if (action === 'resubmit' || action === 'submit') {
    if (!payload.responsible_person || !String(payload.responsible_person).trim()) {
      errors.push('责任人不能为空');
      errorTypes.push('missing_responsible');
    }
    if (!payload.deadline || !String(payload.deadline).trim()) {
      errors.push('截止时间不能为空');
      errorTypes.push('missing_deadline');
    }
  }

  const urgency = computeUrgency(order.deadline);
  if (action === 'approve' && urgency === URGENCY.OVERDUE) {
    errors.push('该单据已逾期，需先处理逾期说明再审核');
    errorTypes.push('overdue_blocked');
  }

  return { errors, errorTypes };
}

function buildErrorPayload(errors, errorTypes) {
  return {
    error: errors.join('；'),
    errors,
    errorType: errorTypes[0] || 'validation_error',
  };
}

function getActionForStatus(status) {
  switch (status) {
    case STATUS.DRAFT:
    case STATUS.PENDING_CORRECTION:
      return 'submit';
    case STATUS.PENDING_AUDIT:
    case STATUS.UNDER_REVIEW:
      return 'approve';
    default:
      return 'none';
  }
}

function validateCreatePayload(payload) {
  const errors = [];
  const errorTypes = [];
  if (!payload.customer_name || !String(payload.customer_name).trim()) { errors.push('客户姓名不能为空'); errorTypes.push('missing_customer_name'); }
  if (!payload.loan_no || !String(payload.loan_no).trim()) { errors.push('借据号不能为空'); errorTypes.push('missing_loan_no'); }
  if (!payload.followup_type) { errors.push('跟进类型不能为空'); errorTypes.push('missing_followup_type'); }
  if (!payload.responsible_person || !String(payload.responsible_person).trim()) { errors.push('责任人不能为空'); errorTypes.push('missing_responsible'); }
  if (!payload.deadline || !String(payload.deadline).trim()) { errors.push('截止时间不能为空'); errorTypes.push('missing_deadline'); }
  if (!payload.opinion || !String(payload.opinion).trim()) { errors.push('处理意见不能为空'); errorTypes.push('missing_opinion'); }
  if (!payload.audit_note || !String(payload.audit_note).trim()) { errors.push('审计备注不能为空'); errorTypes.push('missing_audit_note'); }
  return { errors, errorTypes };
}

export default async function (fastify) {
  fastify.post('/', async (request, reply) => {
    const user = request.user;
    if (user.role !== ROLES.REGISTRAR && user.role !== ROLES.CREDIT_OFFICER) {
      reply.code(403).send({ error: '只有登记员或信贷员可以发起跟进单', errorType: 'permission_denied' });
      return;
    }

    const { errors, errorTypes } = validateCreatePayload(request.body);
    if (errors.length) { reply.code(400).send(buildErrorPayload(errors, errorTypes)); return; }

    const { customer_name, loan_no, loan_amount, followup_type, urgency, title, description, deadline, responsible_person, opinion, audit_note, attachments } = request.body;

    const db = getDb();
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const id = genId('F202606');

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO followup_orders
        (id, customer_name, loan_no, loan_amount, followup_type, urgency, title, status, current_handler, current_role, deadline, responsible_person, description, version, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, customer_name, loan_no, Number(loan_amount) || 0, followup_type, urgency || 'normal', title || '', STATUS.DRAFT, user.id, user.role, deadline, responsible_person, description || '', 1, now, now);

      db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(genId('R'), id, STATUS.DRAFT, STATUS.DRAFT, 'create', user.id, user.role, opinion, now);

      db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
        .run(genId('N'), id, audit_note, user.id, now);

      if (attachments && attachments.length) {
        const stmt = db.prepare('INSERT INTO attachments (id, order_id, name, type, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)');
        for (const a of attachments) stmt.run(genId('A'), id, a.name, a.type || 'document', user.id, now);
      }
    });

    try {
      tx();
    } catch (err) {
      db.close();
      reply.code(500).send({ error: '创建失败：' + err.message, errorType: 'db_error' });
      return;
    }
    db.close();
    return { id, status: STATUS.DRAFT, statusName: STATUS_NAMES[STATUS.DRAFT] };
  });

  fastify.get('/', async (request, reply) => {
    const { status, followup_type, urgency, keyword } = request.query;
    const db = getDb();
    const user = request.user;

    const { sql, params } = buildListQuery(user);
    let fullSql = sql;
    const fullParams = [...params];

    if (status) {
      fullSql += ' AND status = ?';
      fullParams.push(status);
    }
    if (followup_type) {
      fullSql += ' AND followup_type = ?';
      fullParams.push(followup_type);
    }
    if (keyword) {
      fullSql += ' AND (customer_name LIKE ? OR loan_no LIKE ? OR id LIKE ?)';
      const kw = `%${keyword}%`;
      fullParams.push(kw, kw, kw);
    }

    fullSql += ' ORDER BY deadline ASC, created_at DESC';

    let orders = db.prepare(fullSql).all(...fullParams);

    if (urgency) {
      orders = orders.filter(o => computeUrgency(o.deadline) === urgency);
    }

    const users = db.prepare('SELECT id, name, role FROM users').all();
    const userMap = {};
    for (const u of users) userMap[u.id] = { ...u, roleName: ROLE_NAMES[u.role] || u.role };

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
      pending_audit: orders.filter(o => o.status === STATUS.PENDING_AUDIT).length,
      pending_correction: orders.filter(o => o.status === STATUS.PENDING_CORRECTION).length,
      under_review: orders.filter(o => o.status === STATUS.UNDER_REVIEW).length,
      completed: orders.filter(o => o.status === STATUS.COMPLETED).length,
    };

    return { list: orders, counts };
  });

  fastify.get('/:id', async (request, reply) => {
    const { id } = request.params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
    if (!order) {
      db.close();
      reply.code(404).send({ error: '跟进单不存在', errorType: 'not_found' });
      return;
    }

    const viewAuth = canUserView(order, request.user);
    if (!viewAuth.allowed) {
      db.close();
      reply.code(403).send({ error: viewAuth.reason, errorType: 'permission_denied' });
      return;
    }

    const detail = getOrderDetail(db, id, request.user);
    db.close();
    detail.statusName = STATUS_NAMES[detail.status] || detail.status;
    detail.followupTypeName = FOLLOWUP_TYPE_NAMES[detail.followup_type] || detail.followup_type;
    detail.current_role_name = ROLE_NAMES[detail.current_role] || detail.current_role;
    detail.urgency = computeUrgency(detail.deadline);
    detail.canHandle = canUserHandle(detail, request.user, getActionForStatus(detail.status)).allowed;
    return detail;
  });

  fastify.post('/:id/submit', async (request, reply) => {
    const { id } = request.params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
    if (!order) { reply.code(404).send({ error: '跟进单不存在', errorType: 'not_found' }); db.close(); return; }

    const user = request.user;
    const action = order.status === STATUS.DRAFT ? 'submit' : 'resubmit';
    const authCheck = canUserHandle(order, user, action);
    if (!authCheck.allowed) {
      reply.code(403).send({ error: authCheck.reason, errorType: 'permission_denied' });
      db.close();
      return;
    }

    const { errors, errorTypes } = validateOrderPayload(order, user, request.body, action);
    if (errors.length) { reply.code(400).send(buildErrorPayload(errors, errorTypes)); db.close(); return; }

    const { opinion, audit_note, attachments, deadline, responsible_person } = request.body;
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const nextStatus = STATUS.PENDING_AUDIT;
    const nextHandler = 'U002';
    const nextRole = ROLES.SUPERVISOR;
    const newDeadline = deadline || order.deadline;
    const newResponsible = responsible_person || order.responsible_person;

    const tx = db.transaction(() => {
      db.prepare('UPDATE followup_orders SET status = ?, current_handler = ?, current_role = ?, deadline = ?, responsible_person = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
        .run(nextStatus, nextHandler, nextRole, newDeadline, newResponsible, now, id, order.version);

      db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(genId('R'), id, order.status, nextStatus, 'resubmit', user.id, user.role, opinion || '重新提交', now);

      db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
        .run(genId('N'), id, audit_note || '重新提交', user.id, now);

      if (attachments && attachments.length) {
        const stmt = db.prepare('INSERT INTO attachments (id, order_id, name, type, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)');
        for (const a of attachments) stmt.run(genId('A'), id, a.name, a.type || 'document', user.id, now);
      }
    });
    try {
      tx();
    } catch (err) {
      db.close();
      reply.code(500).send({ error: '提交失败：' + err.message, errorType: 'db_error' });
      return;
    }
    db.close();
    return { success: true, id, nextStatus, nextStatusName: STATUS_NAMES[nextStatus] };
  });

  fastify.post('/:id/approve', async (request, reply) => {
    const { id } = request.params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
    if (!order) { reply.code(404).send({ error: '跟进单不存在', errorType: 'not_found' }); db.close(); return; }

    const user = request.user;
    const authCheck = canUserHandle(order, user, 'approve');
    if (!authCheck.allowed) {
      reply.code(403).send({ error: authCheck.reason, errorType: 'permission_denied' });
      db.close();
      return;
    }

    const { errors, errorTypes } = validateOrderPayload(order, user, request.body, 'approve');
    if (errors.length) { reply.code(400).send(buildErrorPayload(errors, errorTypes)); db.close(); return; }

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
    try {
      tx();
    } catch (err) {
      db.close();
      reply.code(500).send({ error: '审核失败：' + err.message, errorType: 'db_error' });
      return;
    }
    db.close();
    return { success: true, id, nextStatus, nextStatusName: STATUS_NAMES[nextStatus] };
  });

  fastify.post('/:id/reject', async (request, reply) => {
    const { id } = request.params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
    if (!order) { reply.code(404).send({ error: '跟进单不存在', errorType: 'not_found' }); db.close(); return; }

    const user = request.user;
    const authCheck = canUserHandle(order, user, 'reject');
    if (!authCheck.allowed) {
      reply.code(403).send({ error: authCheck.reason, errorType: 'permission_denied' });
      db.close();
      return;
    }

    const { errors, errorTypes } = validateOrderPayload(order, user, request.body, 'reject');
    if (errors.length) { reply.code(400).send(buildErrorPayload(errors, errorTypes)); db.close(); return; }

    const { opinion, audit_note, exception_reason, exception_type, deadline } = request.body;
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const nextStatus = STATUS.PENDING_CORRECTION;
    const nextHandler = order.responsible_person;
    const nextRole = order.status === STATUS.PENDING_AUDIT ? ROLES.REGISTRAR : ROLES.RISK_AUDITOR;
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
    try {
      tx();
    } catch (err) {
      db.close();
      reply.code(500).send({ error: '退回失败：' + err.message, errorType: 'db_error' });
      return;
    }
    db.close();
    return { success: true, id, nextStatus, nextStatusName: STATUS_NAMES[nextStatus] };
  });

  fastify.post('/:id/archive', async (request, reply) => {
    const { id } = request.params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
    if (!order) { reply.code(404).send({ error: '跟进单不存在', errorType: 'not_found' }); db.close(); return; }

    const user = request.user;
    if (user.role !== ROLES.REVIEWER) {
      reply.code(403).send({ error: '只有复核负责人可以归档', errorType: 'permission_denied' }); db.close(); return;
    }
    if (order.status !== STATUS.UNDER_REVIEW) {
      reply.code(400).send({ error: '只有复核中状态可以归档', errorType: 'status_conflict' }); db.close(); return;
    }
    if (order.current_handler !== user.id) {
      reply.code(403).send({ error: '当前处理人不是您，无权归档', errorType: 'permission_denied' }); db.close(); return;
    }

    const { errors, errorTypes } = validateOrderPayload(order, user, request.body, 'archive');
    if (errors.length) { reply.code(400).send(buildErrorPayload(errors, errorTypes)); db.close(); return; }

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
    try {
      tx();
    } catch (err) {
      db.close();
      reply.code(500).send({ error: '归档失败：' + err.message, errorType: 'db_error' });
      return;
    }
    db.close();
    return { success: true, id, nextStatus: STATUS.COMPLETED, nextStatusName: STATUS_NAMES[STATUS.COMPLETED] };
  });

  fastify.post('/batch/process', async (request, reply) => {
    const { ids, action, opinion, audit_note, exception_reason, exception_type, deadline } = request.body;
    if (!ids || !ids.length) { reply.code(400).send({ error: '请选择要处理的单据' }); return; }
    if (!action) { reply.code(400).send({ error: '请指定处理动作' }); return; }

    const results = [];
    const db = getDb();
    const user = request.user;

    for (const id of ids) {
      try {
        const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(id);
        if (!order) {
          results.push({ id, success: false, error: '单据不存在', errorType: 'not_found' });
          continue;
        }

        if (action === 'approve') {
          const auth = canUserHandle(order, user, 'approve');
          if (!auth.allowed) {
            results.push({ id, success: false, error: auth.reason, errorType: 'permission_denied' });
            continue;
          }
        } else if (action === 'reject') {
          const auth = canUserHandle(order, user, 'reject');
          if (!auth.allowed) {
            results.push({ id, success: false, error: auth.reason, errorType: 'permission_denied' });
            continue;
          }
        } else if (action === 'archive') {
          if (order.status !== STATUS.UNDER_REVIEW) {
            results.push({ id, success: false, error: '只有复核中状态可以归档', errorType: 'status_conflict' });
            continue;
          }
          if (user.role !== ROLES.REVIEWER) {
            results.push({ id, success: false, error: '只有复核负责人可以归档', errorType: 'permission_denied' });
            continue;
          }
          if (order.current_handler !== user.id) {
            results.push({ id, success: false, error: '当前处理人不是您', errorType: 'permission_denied' });
            continue;
          }
        } else {
          results.push({ id, success: false, error: `未知动作: ${action}`, errorType: 'invalid_action' });
          continue;
        }

        if (!opinion || !String(opinion).trim()) {
          results.push({ id, success: false, error: '处理意见不能为空', errorType: 'missing_opinion' });
          continue;
        }
        if (!audit_note || !String(audit_note).trim()) {
          results.push({ id, success: false, error: '审计备注不能为空', errorType: 'missing_audit_note' });
          continue;
        }
        if (action === 'reject' && !exception_reason) {
          results.push({ id, success: false, error: '退回必须填写异常原因', errorType: 'missing_exception_reason' });
          continue;
        }

        const urgency = computeUrgency(order.deadline);
        if (action === 'approve' && urgency === URGENCY.OVERDUE) {
          results.push({ id, success: false, error: '该单据已逾期，需先处理逾期说明再批量审核', errorType: 'overdue_blocked' });
          continue;
        }

        const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

        if (action === 'approve') {
          const isSupervisorStep = order.status === STATUS.PENDING_AUDIT;
          const nextStatus = isSupervisorStep ? STATUS.UNDER_REVIEW : STATUS.COMPLETED;
          const nextHandler = isSupervisorStep ? 'U003' : user.id;
          const nextRole = isSupervisorStep ? ROLES.REVIEWER : user.role;
          const tx = db.transaction(() => {
            db.prepare('UPDATE followup_orders SET status = ?, current_handler = ?, current_role = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
              .run(nextStatus, nextHandler, nextRole, now, id, order.version);
            db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
              .run(genId('R'), id, order.status, nextStatus, 'approve', user.id, user.role, opinion, now);
            db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
              .run(genId('N'), id, audit_note, user.id, now);
          });
          try {
            tx();
            results.push({ id, success: true, message: '审核通过', nextStatus, nextStatusName: STATUS_NAMES[nextStatus] });
          } catch (err) {
            results.push({ id, success: false, error: err.message || '版本冲突或数据库错误', errorType: 'db_error' });
          }
        } else if (action === 'reject') {
          const nextHandler = order.responsible_person;
          const nextRole = order.status === STATUS.PENDING_AUDIT ? ROLES.REGISTRAR : ROLES.RISK_AUDITOR;
          const tx = db.transaction(() => {
            db.prepare('UPDATE followup_orders SET status = ?, current_handler = ?, current_role = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
              .run(STATUS.PENDING_CORRECTION, nextHandler, nextRole, now, id, order.version);
            db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
              .run(genId('R'), id, order.status, STATUS.PENDING_CORRECTION, 'reject', user.id, user.role, opinion, now);
            db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
              .run(genId('N'), id, audit_note, user.id, now);
            db.prepare(`INSERT INTO exception_reasons (id, order_id, reason, type, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
              .run(genId('E'), id, exception_reason, exception_type || 'missing_material', user.id, now);
          });
          try {
            tx();
            results.push({ id, success: true, message: '已退回补正', nextStatus: STATUS.PENDING_CORRECTION, nextStatusName: STATUS_NAMES[STATUS.PENDING_CORRECTION] });
          } catch (err) {
            results.push({ id, success: false, error: err.message || '版本冲突或数据库错误', errorType: 'db_error' });
          }
        } else if (action === 'archive') {
          const tx = db.transaction(() => {
            db.prepare('UPDATE followup_orders SET status = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
              .run(STATUS.COMPLETED, now, id, order.version);
            db.prepare(`INSERT INTO processing_records (id, order_id, from_status, to_status, action, handler, handler_role, opinion, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
              .run(genId('R'), id, order.status, STATUS.COMPLETED, 'archive', user.id, user.role, opinion, now);
            db.prepare(`INSERT INTO audit_notes (id, order_id, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)`)
              .run(genId('N'), id, audit_note, user.id, now);
          });
          try {
            tx();
            results.push({ id, success: true, message: '已归档办结', nextStatus: STATUS.COMPLETED, nextStatusName: STATUS_NAMES[STATUS.COMPLETED] });
          } catch (err) {
            results.push({ id, success: false, error: err.message || '版本冲突或数据库错误', errorType: 'db_error' });
          }
        }
      } catch (err) {
        results.push({ id, success: false, error: err.message || '处理失败', errorType: 'unknown' });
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
