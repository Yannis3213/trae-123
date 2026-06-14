import db from '../db.js';
import dayjs from 'dayjs';
import { v4 as uuidv4 } from 'uuid';
import {
  validateRole,
  validateOrderStatus,
  validateVersion,
  validateHandler,
  checkDeadlineStatus,
  checkEvidenceCompletion,
  statusLabel,
  priorityLabel,
  logException,
  ROLES,
  STATUS
} from '../validators.js';

export default async function orderRoutes(fastify) {
  fastify.get('/orders', async (request, reply) => {
    const { status, priority, deadline_level, keyword, currentUserId } = request.query;

    let sql = `SELECT * FROM inspection_orders WHERE 1=1`;
    const params = [];

    if (status) {
      sql += ` AND status = ?`;
      params.push(status);
    }
    if (priority) {
      sql += ` AND priority = ?`;
      params.push(priority);
    }
    if (currentUserId) {
      sql += ` AND current_handler = ?`;
      params.push(currentUserId);
    }
    if (keyword) {
      sql += ` AND (title LIKE ? OR order_no LIKE ? OR facility_name LIKE ?)`;
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw);
    }

    sql += ` ORDER BY created_at DESC`;

    const orders = db.prepare(sql).all(...params);

    const result = orders.map(order => {
      const deadlineInfo = checkDeadlineStatus(order);
      const evidenceInfo = checkEvidenceCompletion(order);
      return {
        ...order,
        status_label: statusLabel(order.status),
        priority_label: priorityLabel(order.priority),
        deadline_level: deadlineInfo.level,
        deadline_label: deadlineInfo.label,
        evidence_complete: evidenceInfo.complete,
        evidence_missing: evidenceInfo.missing,
        evidence_message: evidenceInfo.message
      };
    });

    let filtered = result;
    if (deadline_level) {
      if (deadline_level === 'overdue') {
        filtered = result.filter(o => o.deadline_level === 'overdue');
      } else if (deadline_level === 'urgent') {
        filtered = result.filter(o => o.deadline_level === 'urgent');
      } else if (deadline_level === 'normal') {
        filtered = result.filter(o => o.deadline_level === 'normal');
      }
    }

    const stats = {
      total: filtered.length,
      draft: filtered.filter(o => o.status === STATUS.DRAFT).length,
      pending_review: filtered.filter(o => o.status === STATUS.PENDING_REVIEW).length,
      archived: filtered.filter(o => o.status === STATUS.ARCHIVED).length,
      overdue: filtered.filter(o => o.deadline_level === 'overdue').length,
      urgent: filtered.filter(o => o.deadline_level === 'urgent').length,
      normal: filtered.filter(o => o.deadline_level === 'normal').length
    };

    return {
      code: 0,
      data: filtered,
      stats
    };
  });

  fastify.get('/orders/stats', async (request, reply) => {
    const orders = db.prepare('SELECT * FROM inspection_orders').all();
    const enriched = orders.map(o => ({
      ...o,
      deadline_level: checkDeadlineStatus(o).level
    }));

    return {
      code: 0,
      data: {
        total: enriched.length,
        byStatus: {
          draft: enriched.filter(o => o.status === STATUS.DRAFT).length,
          pending_review: enriched.filter(o => o.status === STATUS.PENDING_REVIEW).length,
          archived: enriched.filter(o => o.status === STATUS.ARCHIVED).length
        },
        byDeadline: {
          normal: enriched.filter(o => o.deadline_level === 'normal').length,
          urgent: enriched.filter(o => o.deadline_level === 'urgent').length,
          overdue: enriched.filter(o => o.deadline_level === 'overdue').length
        }
      }
    };
  });

  fastify.get('/orders/:id', async (request, reply) => {
    const order = db.prepare('SELECT * FROM inspection_orders WHERE id = ?').get(request.params.id);
    if (!order) {
      reply.code(404);
      return { code: 1, message: '巡检单不存在' };
    }

    const attachments = db.prepare('SELECT * FROM attachments WHERE order_id = ? ORDER BY uploaded_at DESC').all(order.id);
    const records = db.prepare('SELECT * FROM processing_records WHERE order_id = ? ORDER BY created_at DESC').all(order.id);
    const notes = db.prepare('SELECT * FROM audit_notes WHERE order_id = ? ORDER BY created_at DESC').all(order.id);
    const exceptions = db.prepare('SELECT * FROM exception_logs WHERE order_id = ? ORDER BY created_at DESC').all(order.id);

    const deadlineInfo = checkDeadlineStatus(order);
    const evidenceInfo = checkEvidenceCompletion(order);

    return {
      code: 0,
      data: {
        ...order,
        status_label: statusLabel(order.status),
        priority_label: priorityLabel(order.priority),
        deadline_level: deadlineInfo.level,
        deadline_label: deadlineInfo.label,
        evidence_complete: evidenceInfo.complete,
        evidence_missing: evidenceInfo.missing,
        evidence_message: evidenceInfo.message,
        attachments,
        processing_records: records.map(r => ({
          ...r,
          from_status_label: r.from_status === 'none' ? '无' : statusLabel(r.from_status),
          to_status_label: statusLabel(r.to_status),
          operator_role_label: r.operator_role ? ({
            [ROLES.TICKET_CLERK]: '票务专员',
            [ROLES.SITE_DISPATCHER]: '现场调度',
            [ROLES.SCENIC_MANAGER]: '景区经理'
          })[r.operator_role] || r.operator_role : ''
        })),
        audit_notes: notes,
        exception_logs: exceptions
      }
    };
  });

  fastify.post('/orders', async (request, reply) => {
    const { title, facilityName, facilityLocation, description, priority, deadline, createdBy } = request.body;

    const roleCheck = validateRole(createdBy, ROLES.TICKET_CLERK);
    if (!roleCheck.valid) {
      logException('unauthorized_create', roleCheck.reason, { operatorId: createdBy });
      reply.code(403);
      return { code: 1, message: roleCheck.reason };
    }

    const user = roleCheck.user;
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const id = uuidv4();
    const orderNo = `INSP-${dayjs().format('YYYYMMDD')}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    db.prepare(`
      INSERT INTO inspection_orders (
        id, order_no, title, facility_name, facility_location, description,
        status, priority, created_by, created_by_name, current_handler,
        current_handler_name, deadline, version,
        inspection_evidence_count, hazard_evidence_count, rectification_evidence_count,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, 0, ?, ?)
    `).run(
      id, orderNo, title, facilityName, facilityLocation, description || '',
      STATUS.DRAFT, priority || 'normal', createdBy, user.name, createdBy, user.name,
      deadline, now, now
    );

    db.prepare(`
      INSERT INTO processing_records (
        id, order_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, created_at
      ) VALUES (?, ?, ?, 'none', ?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), id, 'create', STATUS.DRAFT, createdBy, user.name, ROLES.TICKET_CLERK, '创建设施巡检单', now);

    return {
      code: 0,
      message: '创建成功',
      data: { id, order_no: orderNo }
    };
  });

  fastify.put('/orders/:id/submit', async (request, reply) => {
    const { userId, version } = request.body;
    const orderId = request.params.id;

    const order = db.prepare('SELECT * FROM inspection_orders WHERE id = ?').get(orderId);
    if (!order) {
      reply.code(404);
      return { code: 1, message: '巡检单不存在' };
    }

    const roleCheck = validateRole(userId, ROLES.TICKET_CLERK);
    if (!roleCheck.valid) {
      logException('unauthorized_submit', roleCheck.reason, { orderId, operatorId: userId });
      reply.code(403);
      return { code: 1, message: roleCheck.reason };
    }

    const statusCheck = validateOrderStatus(order, STATUS.DRAFT);
    if (!statusCheck.valid) {
      logException('status_conflict', statusCheck.reason, { orderId, operatorId: userId });
      reply.code(409);
      return { code: 1, message: statusCheck.reason };
    }

    const versionCheck = validateVersion(order, version);
    if (!versionCheck.valid) {
      logException('version_conflict', versionCheck.reason, { orderId, operatorId: userId });
      reply.code(409);
      return { code: 1, message: versionCheck.reason };
    }

    const handlerCheck = validateHandler(order, userId);
    if (!handlerCheck.valid) {
      logException('handler_mismatch', handlerCheck.reason, { orderId, operatorId: userId });
      reply.code(403);
      return { code: 1, message: handlerCheck.reason };
    }

    if (order.inspection_evidence_count === 0) {
      logException('missing_evidence', '提交失败：缺少设施巡检证据', { orderId, operatorId: userId });
      reply.code(400);
      return { code: 1, message: '资料缺失：缺少设施巡检证据' };
    }

    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const dispatchUser = db.prepare("SELECT * FROM users WHERE role = 'site_dispatcher' LIMIT 1").get();

    db.prepare(`
      UPDATE inspection_orders
      SET status = ?, current_handler = ?, current_handler_name = ?, version = version + 1, updated_at = ?
      WHERE id = ? AND version = ?
    `).run(STATUS.PENDING_REVIEW, dispatchUser.id, dispatchUser.name, now, orderId, version);

    db.prepare(`
      INSERT INTO processing_records (
        id, order_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuidv4(), orderId, 'submit', STATUS.DRAFT, STATUS.PENDING_REVIEW,
      userId, roleCheck.user.name, ROLES.TICKET_CLERK,
      '提交巡检单，申请现场调度复核', now
    );

    return { code: 0, message: '提交成功，已进入待复核队列' };
  });

  fastify.put('/orders/:id/review', async (request, reply) => {
    const { userId, version, remark, action } = request.body;
    const orderId = request.params.id;

    const order = db.prepare('SELECT * FROM inspection_orders WHERE id = ?').get(orderId);
    if (!order) {
      reply.code(404);
      return { code: 1, message: '巡检单不存在' };
    }

    const roleCheck = validateRole(userId, ROLES.SITE_DISPATCHER);
    if (!roleCheck.valid) {
      logException('unauthorized_review', roleCheck.reason, { orderId, operatorId: userId });
      reply.code(403);
      return { code: 1, message: roleCheck.reason };
    }

    const statusCheck = validateOrderStatus(order, STATUS.PENDING_REVIEW);
    if (!statusCheck.valid) {
      logException('status_conflict', statusCheck.reason, { orderId, operatorId: userId });
      reply.code(409);
      return { code: 1, message: statusCheck.reason };
    }

    const versionCheck = validateVersion(order, version);
    if (!versionCheck.valid) {
      logException('version_conflict', versionCheck.reason, { orderId, operatorId: userId });
      reply.code(409);
      return { code: 1, message: versionCheck.reason };
    }

    const handlerCheck = validateHandler(order, userId);
    if (!handlerCheck.valid) {
      logException('handler_mismatch', handlerCheck.reason, { orderId, operatorId: userId });
      reply.code(403);
      return { code: 1, message: handlerCheck.reason };
    }

    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

    if (action === 'reject') {
      db.prepare(`
        UPDATE inspection_orders
        SET status = ?, current_handler = ?, current_handler_name = ?, version = version + 1, updated_at = ?
        WHERE id = ? AND version = ?
      `).run(STATUS.DRAFT, order.created_by, order.created_by_name, now, orderId, version);

      db.prepare(`
        INSERT INTO processing_records (
          id, order_id, action, from_status, to_status,
          operator_id, operator_name, operator_role, remark, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(), orderId, 'reject', STATUS.PENDING_REVIEW, STATUS.DRAFT,
        userId, roleCheck.user.name, ROLES.SITE_DISPATCHER,
        remark || '退回补正', now
      );

      if (remark) {
        db.prepare(`
          INSERT INTO audit_notes (id, order_id, content, operator_id, operator_name, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(uuidv4(), orderId, remark, userId, roleCheck.user.name, now);
      }

      return { code: 0, message: '已退回补正，返回票务专员' };
    }

    if (action === 'pass') {
      if (order.hazard_evidence_count > 0 && order.rectification_evidence_count === 0) {
        logException('missing_evidence', '复核失败：存在隐患但缺少整改复查证据', { orderId, operatorId: userId });
        reply.code(400);
        return { code: 1, message: '资料缺失：存在隐患记录但缺少整改复查证据，无法归档' };
      }

      const managerUser = db.prepare("SELECT * FROM users WHERE role = 'scenic_manager' LIMIT 1").get();

      db.prepare(`
        UPDATE inspection_orders
        SET status = ?, current_handler = ?, current_handler_name = ?, version = version + 1, updated_at = ?
        WHERE id = ? AND version = ?
      `).run(STATUS.ARCHIVED, managerUser.id, managerUser.name, now, orderId, version);

      db.prepare(`
        INSERT INTO processing_records (
          id, order_id, action, from_status, to_status,
          operator_id, operator_name, operator_role, remark, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(), orderId, 'review_pass', STATUS.PENDING_REVIEW, STATUS.ARCHIVED,
        userId, roleCheck.user.name, ROLES.SITE_DISPATCHER,
        remark || '复核通过，已归档', now
      );

      if (remark) {
        db.prepare(`
          INSERT INTO audit_notes (id, order_id, content, operator_id, operator_name, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(uuidv4(), orderId, remark, userId, roleCheck.user.name, now);
      }

      return { code: 0, message: '复核通过，已归档' };
    }

    reply.code(400);
    return { code: 1, message: '无效的操作类型' };
  });

  fastify.put('/orders/:id/return', async (request, reply) => {
    const { userId, version, remark } = request.body;
    const orderId = request.params.id;

    const order = db.prepare('SELECT * FROM inspection_orders WHERE id = ?').get(orderId);
    if (!order) {
      reply.code(404);
      return { code: 1, message: '巡检单不存在' };
    }

    const roleCheck = validateRole(userId, ROLES.SITE_DISPATCHER);
    if (!roleCheck.valid) {
      logException('unauthorized_return', roleCheck.reason, { orderId, operatorId: userId });
      reply.code(403);
      return { code: 1, message: roleCheck.reason };
    }

    const statusCheck = validateOrderStatus(order, STATUS.PENDING_REVIEW);
    if (!statusCheck.valid) {
      logException('status_conflict', statusCheck.reason, { orderId, operatorId: userId });
      reply.code(409);
      return { code: 1, message: statusCheck.reason };
    }

    const versionCheck = validateVersion(order, version);
    if (!versionCheck.valid) {
      logException('version_conflict', versionCheck.reason, { orderId, operatorId: userId });
      reply.code(409);
      return { code: 1, message: versionCheck.reason };
    }

    const handlerCheck = validateHandler(order, userId);
    if (!handlerCheck.valid) {
      logException('handler_mismatch', handlerCheck.reason, { orderId, operatorId: userId });
      reply.code(403);
      return { code: 1, message: handlerCheck.reason };
    }

    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

    db.prepare(`
      UPDATE inspection_orders
      SET status = ?, current_handler = ?, current_handler_name = ?, version = version + 1, updated_at = ?
      WHERE id = ? AND version = ?
    `).run(STATUS.DRAFT, order.created_by, order.created_by_name, now, orderId, version);

    db.prepare(`
      INSERT INTO processing_records (
        id, order_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuidv4(), orderId, 'return', STATUS.PENDING_REVIEW, STATUS.DRAFT,
      userId, roleCheck.user.name, ROLES.SITE_DISPATCHER,
      remark || '退回补正', now
    );

    if (remark) {
      db.prepare(`
        INSERT INTO audit_notes (id, order_id, content, operator_id, operator_name, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(uuidv4(), orderId, remark, userId, roleCheck.user.name, now);
    }

    return { code: 0, message: '已退回补正' };
  });

  fastify.post('/orders/batch-review', async (request, reply) => {
    const { userIds, orderIds, action, userId } = request.body;

    const batchId = uuidv4();
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

    const roleCheck = validateRole(userId, ROLES.SITE_DISPATCHER);
    if (!roleCheck.valid) {
      logException('unauthorized_batch_review', roleCheck.reason, { batchId, operatorId: userId });
      reply.code(403);
      return { code: 1, message: roleCheck.reason };
    }

    const results = [];

    for (const orderId of orderIds) {
      const order = db.prepare('SELECT * FROM inspection_orders WHERE id = ?').get(orderId);

      if (!order) {
        results.push({ orderId, success: false, reason: '巡检单不存在' });
        logException('batch_not_found', '巡检单不存在', { orderId, batchId, operatorId: userId });
        continue;
      }

      if (order.status !== STATUS.PENDING_REVIEW) {
        results.push({ orderId, success: false, reason: `状态冲突：当前为「${statusLabel(order.status)}」，非待复核状态` });
        logException('batch_status_conflict', `状态冲突：${order.status}`, { orderId, batchId, operatorId: userId });
        continue;
      }

      if (order.current_handler !== userId) {
        results.push({ orderId, success: false, reason: '越权推进：非当前处理人' });
        logException('batch_handler_mismatch', '非当前处理人', { orderId, batchId, operatorId: userId });
        continue;
      }

      if (action === 'pass') {
        if (order.hazard_evidence_count > 0 && order.rectification_evidence_count === 0) {
          results.push({ orderId, success: false, reason: '资料缺失：存在隐患但缺少整改复查证据' });
          logException('batch_missing_evidence', '缺整改复查证据', { orderId, batchId, operatorId: userId });
          continue;
        }

        const deadlineInfo = checkDeadlineStatus(order);
        if (deadlineInfo.level === 'overdue') {
          results.push({ orderId, success: false, reason: `超期未处理：已逾期 ${deadlineInfo.days} 天，需先处理逾期` });
          logException('batch_overdue', `逾期 ${deadlineInfo.days} 天`, { orderId, batchId, operatorId: userId });
          continue;
        }
      }

      const targetStatus = action === 'pass' ? STATUS.ARCHIVED : STATUS.DRAFT;
      const actionText = action === 'pass' ? 'batch_review_pass' : 'batch_return';

      db.prepare(`
        UPDATE inspection_orders
        SET status = ?, version = version + 1, updated_at = ?
        WHERE id = ?
      `).run(targetStatus, now, orderId);

      if (action === 'pass') {
        const managerUser = db.prepare("SELECT * FROM users WHERE role = 'scenic_manager' LIMIT 1").get();
        db.prepare(`
          UPDATE inspection_orders
          SET current_handler = ?, current_handler_name = ?
          WHERE id = ?
        `).run(managerUser.id, managerUser.name, orderId);
      } else {
        db.prepare(`
          UPDATE inspection_orders
          SET current_handler = ?, current_handler_name = ?
          WHERE id = ?
        `).run(order.created_by, order.created_by_name, orderId);
      }

      db.prepare(`
        INSERT INTO processing_records (
          id, order_id, action, from_status, to_status,
          operator_id, operator_name, operator_role, remark, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(), orderId, actionText, STATUS.PENDING_REVIEW, targetStatus,
        userId, roleCheck.user.name, ROLES.SITE_DISPATCHER,
        action === 'pass' ? '批量复核通过' : '批量退回补正', now
      );

      results.push({
        orderId,
        orderNo: order.order_no,
        title: order.title,
        success: true,
        reason: action === 'pass' ? '复核通过，已归档' : '已退回补正'
      });
    }

    const successCount = results.filter(r => r.success).length;
    const failCount = results.filter(r => !r.success).length;

    return {
      code: 0,
      message: `批量处理完成：成功 ${successCount} 条，失败 ${failCount} 条`,
      data: {
        batchId,
        total: results.length,
        success: successCount,
        failed: failCount,
        results
      }
    };
  });
}
