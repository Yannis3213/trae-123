import { Hono } from 'hono';
import { db } from '../db/index.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { logOperation, updateOrderTimestamp, generateOrderNo } from '../utils/order.js';
import { buildOrderPermissionFilter, canAccessOrder, roleQueueNames } from '../utils/permission.js';
import type { Role, OrderStatus, OrderCategory, ExceptionType } from '../types.js';

const roleLabels: Record<Role, string> = {
  registrar: '家政登记员',
  audit_supervisor: '家政审核主管',
  review_leader: '复核负责人',
  dispatch_customer_service: '派单客服',
  service_supervisor: '服务督导',
  city_manager: '城市经理',
};

export const ordersRouter = new Hono();

ordersRouter.use('*', authMiddleware());

function getUserFromContext(c: any): { userId: number; role: Role; city?: string; name: string; username: string } {
  return (c as any).get('user');
}

ordersRouter.get('/queue-info', (c) => {
  const user = getUserFromContext(c);
  return c.json({
    success: true,
    data: {
      queueName: roleQueueNames[user.role as Role],
      role: user.role,
    },
  });
});

ordersRouter.get('/', (c) => {
  const user = getUserFromContext(c);
  const {
    status,
    category,
    exceptionType,
    isOverdue,
    keyword,
    page = '1',
    pageSize = '10',
  } = c.req.query();

  const permFilter = buildOrderPermissionFilter(user);
  const whereClauses: string[] = [permFilter.sql];
  const params: any[] = [...permFilter.params];

  if (status) {
    whereClauses.push('status = ?');
    params.push(status);
  }

  if (category) {
    whereClauses.push('category = ?');
    params.push(category);
  }

  if (exceptionType) {
    whereClauses.push('exception_type = ?');
    params.push(exceptionType);
  }

  if (isOverdue !== undefined) {
    whereClauses.push('is_overdue = ?');
    params.push(isOverdue === 'true' ? 1 : 0);
  }

  if (keyword) {
    whereClauses.push('(order_no LIKE ? OR title LIKE ? OR customer_name LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }

  const whereSql = `WHERE ${whereClauses.join(' AND ')}`;
  const orderBy = 'ORDER BY is_overdue DESC, created_at DESC';

  const limit = parseInt(pageSize as string);
  const offset = (parseInt(page as string) - 1) * limit;

  const listSql = `SELECT * FROM orders ${whereSql} ${orderBy} LIMIT ? OFFSET ?`;
  const listParams = [...params, limit, offset];
  const orders = db.prepare(listSql).all(...listParams) as any[];

  const countSql = `SELECT COUNT(*) as total FROM orders ${whereSql}`;
  const countResult = db.prepare(countSql).get(...params) as { total: number };

  const registrarNames: Record<number, string> = {};
  const auditNames: Record<number, string> = {};
  const reviewNames: Record<number, string> = {};
  const dispatchNames: Record<number, string> = {};
  const supervisorNames: Record<number, string> = {};
  const managerNames: Record<number, string> = {};

  const getUserName = (id: number | undefined, cache: Record<number, string>) => {
    if (!id) return undefined;
    if (cache[id]) return cache[id];
    const row = db.prepare('SELECT name FROM users WHERE id = ?').get(id) as { name: string } | undefined;
    if (row) cache[id] = row.name;
    return row?.name;
  };

  const enrichedOrders = orders.map((o: any) => ({
    ...o,
    registrar_name: getUserName(o.registrar_id, registrarNames),
    audit_supervisor_name: getUserName(o.audit_supervisor_id, auditNames),
    review_leader_name: getUserName(o.review_leader_id, reviewNames),
    dispatch_customer_service_name: getUserName(o.dispatch_customer_service_id, dispatchNames),
    service_supervisor_name: getUserName(o.service_supervisor_id, supervisorNames),
    city_manager_name: getUserName(o.city_manager_id, managerNames),
  }));

  return c.json({
    success: true,
    data: enrichedOrders,
    total: countResult.total,
    page: parseInt(page as string),
    pageSize: limit,
    queueName: roleQueueNames[user.role as Role],
  });
});

ordersRouter.get('/summary', (c) => {
  const user = getUserFromContext(c);
  const permFilter = buildOrderPermissionFilter(user);
  const permParams = permFilter.params;

  const categories: OrderCategory[] = ['customer_appointment', 'service_dispatch', 'completion_followup'];
  const result: Record<string, { total: number; pending: number; processing: number; closed: number }> = {};

  for (const cat of categories) {
    const sql = `SELECT status, COUNT(*) as count FROM orders WHERE category = ? AND ${permFilter.sql} GROUP BY status`;
    const rows = db.prepare(sql).all(cat, ...permParams) as { status: string; count: number }[];

    const summary = { total: 0, pending: 0, processing: 0, closed: 0 };
    for (const row of rows) {
      summary.total += row.count;
      if (row.status === 'pending_dispatch') summary.pending += row.count;
      if (row.status === 'processing' || row.status === 'returned_for_correction' || row.status === 'reviewing') summary.processing += row.count;
      if (row.status === 'closed' || row.status === 'completed') summary.closed += row.count;
    }
    result[cat] = summary;
  }

  const overdueCount = db.prepare(
    `SELECT COUNT(*) as count FROM orders WHERE is_overdue = 1 AND status != ? AND ${permFilter.sql}`
  ).get('closed', ...permParams) as { count: number };

  const exceptionCount = db.prepare(
    `SELECT COUNT(*) as count FROM orders WHERE exception_type != ? AND status != ? AND ${permFilter.sql}`
  ).get('none', 'closed', ...permParams) as { count: number };

  const totalCount = (db.prepare(
    `SELECT COUNT(*) as count FROM orders WHERE ${permFilter.sql}`
  ).get(...permParams) as { count: number }).count;

  const pendingCount = (db.prepare(
    `SELECT COUNT(*) as count FROM orders WHERE status = ? AND ${permFilter.sql}`
  ).get('pending_dispatch', ...permParams) as { count: number }).count;

  const processingCount = (db.prepare(
    `SELECT COUNT(*) as count FROM orders WHERE status = ? AND ${permFilter.sql}`
  ).get('processing', ...permParams) as { count: number }).count;

  const reviewingCount = (db.prepare(
    `SELECT COUNT(*) as count FROM orders WHERE status = ? AND ${permFilter.sql}`
  ).get('reviewing', ...permParams) as { count: number }).count;

  const closedCount = (db.prepare(
    `SELECT COUNT(*) as count FROM orders WHERE status = ? AND ${permFilter.sql}`
  ).get('closed', ...permParams) as { count: number }).count;

  const myCorrectionCount = user.role === 'registrar'
    ? (db.prepare(
        `SELECT COUNT(*) as count FROM orders WHERE status = ? AND ${permFilter.sql}`
      ).get('returned_for_correction', ...permParams) as { count: number }).count
    : 0;

  const myAuditCount = user.role === 'audit_supervisor'
    ? (db.prepare(
        `SELECT COUNT(*) as count FROM orders WHERE status = ? AND ${permFilter.sql}`
      ).get('pending_dispatch', ...permParams) as { count: number }).count
    : 0;

  const myReviewCount = user.role === 'review_leader'
    ? (db.prepare(
        `SELECT COUNT(*) as count FROM orders WHERE (status = ? OR status = ?) AND ${permFilter.sql}`
      ).get('processing', 'reviewing', ...permParams) as { count: number }).count
    : 0;

  const myDispatchCount = user.role === 'dispatch_customer_service'
    ? pendingCount
    : 0;

  const mySuperviseCount = user.role === 'service_supervisor'
    ? processingCount + reviewingCount
    : 0;

  const myManagerCount = user.role === 'city_manager'
    ? processingCount + reviewingCount
    : 0;

  const myPendingCount = myCorrectionCount + myAuditCount + myReviewCount + myDispatchCount + mySuperviseCount + myManagerCount;

  return c.json({
    success: true,
    data: {
      categories: result,
      overdue: overdueCount.count,
      exceptions: exceptionCount.count,
      myPendingCount,
      queueName: roleQueueNames[user.role as Role],
      total: totalCount,
      processing: processingCount,
      reviewing: reviewingCount,
      pending: pendingCount,
      closed: closedCount,
    },
  });
});

ordersRouter.get('/:id', (c) => {
  const user = getUserFromContext(c);
  const id = parseInt(c.req.param('id'));

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;

  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (!canAccessOrder(user, order)) {
    return c.json({
      success: false,
      message: `权限不足：当前角色(${roleQueueNames[user.role as Role]})无权查看此订单`,
    }, 403);
  }

  const userMap: Record<number, string> = {};
  const userIds = [
    order.registrar_id,
    order.audit_supervisor_id,
    order.review_leader_id,
    order.dispatch_customer_service_id,
    order.service_supervisor_id,
    order.city_manager_id,
  ].filter(Boolean);

  if (userIds.length > 0) {
    const users = db.prepare(
      `SELECT id, name, role FROM users WHERE id IN (${userIds.map(() => '?').join(',')})`
    ).all(...userIds) as { id: number; name: string; role: string }[];
    for (const u of users) {
      userMap[u.id] = u.name;
    }
  }

  const enrichedOrder = {
    ...order,
    registrar_name: order.registrar_id ? userMap[order.registrar_id] : undefined,
    audit_supervisor_name: order.audit_supervisor_id ? userMap[order.audit_supervisor_id] : undefined,
    review_leader_name: order.review_leader_id ? userMap[order.review_leader_id] : undefined,
    dispatch_customer_service_name: order.dispatch_customer_service_id ? userMap[order.dispatch_customer_service_id] : undefined,
    service_supervisor_name: order.service_supervisor_id ? userMap[order.service_supervisor_id] : undefined,
    city_manager_name: order.city_manager_id ? userMap[order.city_manager_id] : undefined,
  };

  const logs = db.prepare(`
    SELECT * FROM operation_logs
    WHERE order_id = ?
    ORDER BY created_at DESC
  `).all(id) as any[];

  const attachments = db.prepare(`
    SELECT a.*, u.name as uploaded_by_name
    FROM attachments a
    LEFT JOIN users u ON a.uploaded_by = u.id
    WHERE a.order_id = ?
    ORDER BY a.created_at DESC
  `).all(id) as any[];

  return c.json({
    success: true,
    data: {
      order: enrichedOrder,
      logs,
      attachments,
      queueName: roleQueueNames[user.role as Role],
    },
  });
});

ordersRouter.post('/', roleMiddleware(['registrar']), async (c) => {
  const user = getUserFromContext(c);
  const body = await c.req.json();

  const orderNo = generateOrderNo();

  const stmt = db.prepare(`
    INSERT INTO orders (
      order_no, title, category, customer_name, customer_phone,
      customer_address, service_type, appointment_time, amount,
      registrar_id, city
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    orderNo,
    body.title,
    body.category || 'customer_appointment',
    body.customer_name,
    body.customer_phone,
    body.customer_address,
    body.service_type,
    body.appointment_time,
    body.amount || 0,
    user.userId,
    user.city || '北京'
  );

  const orderId = Number(result.lastInsertRowid);

  logOperation({
    orderId,
    userId: user.userId,
    userName: user.name,
    userRole: user.role,
    action: 'create',
    description: `创建订单：${body.title}`,
    toStatus: 'pending_dispatch',
  });

  return c.json({ success: true, data: { id: orderId, order_no: orderNo } });
});

ordersRouter.post('/:id/audit', roleMiddleware(['audit_supervisor']), async (c) => {
  const user = getUserFromContext(c);
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (!canAccessOrder(user, order)) {
    return c.json({ success: false, message: '权限不足，无法审核此订单' }, 403);
  }

  if (order.status !== 'pending_dispatch') {
    return c.json({ success: false, message: `订单状态不允许审核，当前状态：${order.status}` }, 400);
  }

  if (body.pass === false) {
    const opinion = (body.opinion || '').trim();
    if (!opinion) {
      return c.json({ success: false, message: '审核退回必须填写退回原因' }, 400);
    }
  }

  const newStatus: OrderStatus = body.pass ? 'processing' : 'returned_for_correction';
  const opinion = (body.opinion || '').trim() || null;

  db.prepare(`
    UPDATE orders
    SET status = ?, audit_supervisor_id = ?, review_opinion = ?
    WHERE id = ?
  `).run(newStatus, user.userId, opinion, id);

  updateOrderTimestamp(id);

  const opinionText = opinion ? `，意见：${opinion}` : '';
  const description = body.pass
    ? `审核主管[${user.name}]审核通过，责任人已更新${opinionText}`
    : `审核主管[${user.name}]审核退回，失败原因：${opinion || '未填写原因'}`;

  logOperation({
    orderId: id,
    userId: user.userId,
    userName: user.name,
    userRole: user.role,
    action: body.pass ? 'audit_pass' : 'audit_reject',
    description,
    fromStatus: order.status,
    toStatus: newStatus,
  });

  return c.json({ success: true, message: body.pass ? '审核通过' : '已退回，原因已记录' });
});

ordersRouter.post('/:id/review', roleMiddleware(['review_leader']), async (c) => {
  const user = getUserFromContext(c);
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (!canAccessOrder(user, order)) {
    return c.json({ success: false, message: '权限不足，无法复核此订单' }, 403);
  }

  if (order.status !== 'processing' && order.status !== 'reviewing') {
    return c.json({ success: false, message: `订单状态不允许复核，当前状态：${order.status}` }, 400);
  }

  const opinion = (body.opinion || '').trim();
  if (!opinion) {
    return c.json({ success: false, message: '复核必须填写复核意见' }, 400);
  }

  if (body.pass && order.is_overdue === 1) {
    return c.json({ success: false, message: '逾期订单不能通过归档，只能退回补正' }, 400);
  }

  const newStatus: OrderStatus = body.pass ? 'closed' : 'returned_for_correction';

  if (body.pass) {
    db.prepare(`
      UPDATE orders
      SET status = 'closed', review_leader_id = ?, review_opinion = ?, closed_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(user.userId, opinion, id);

    logOperation({
      orderId: id,
      userId: user.userId,
      userName: user.name,
      userRole: user.role,
      action: 'review_pass',
      description: `复核负责人[${user.name}]复核通过，责任人已更新，归档意见：${opinion}`,
      fromStatus: order.status,
      toStatus: 'closed',
    });
  } else {
    db.prepare(`
      UPDATE orders
      SET status = 'returned_for_correction', review_leader_id = ?, review_opinion = ?
      WHERE id = ?
    `).run(user.userId, opinion, id);

    logOperation({
      orderId: id,
      userId: user.userId,
      userName: user.name,
      userRole: user.role,
      action: 'review_return',
      description: order.is_overdue === 1
        ? `复核负责人[${user.name}]逾期退回补正，退回原因：${opinion}，责任人已更新`
        : `复核负责人[${user.name}]退回补正，失败原因：${opinion}，责任人已更新`,
      fromStatus: order.status,
      toStatus: 'returned_for_correction',
    });
  }

  updateOrderTimestamp(id);

  return c.json({ success: true, message: body.pass ? '复核通过，已归档' : '已退回补正，原因已记录' });
});

ordersRouter.post('/:id/correct', roleMiddleware(['registrar']), async (c) => {
  const user = getUserFromContext(c);
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (!canAccessOrder(user, order)) {
    return c.json({ success: false, message: '权限不足，只能补正自己登记的订单' }, 403);
  }

  if (order.status !== 'returned_for_correction') {
    return c.json({ success: false, message: `订单状态不允许补正，当前状态：${order.status}` }, 400);
  }

  const correctionNote = (body.correction_note || '').trim();
  if (!correctionNote) {
    return c.json({ success: false, message: '补正必须填写补正说明' }, 400);
  }

  const updateFields: string[] = [];
  const updateParams: any[] = [];
  const changedFields: string[] = [];

  if (body.title !== undefined && body.title !== order.title) {
    updateFields.push('title = ?');
    updateParams.push(body.title);
    changedFields.push(`标题: "${order.title}" → "${body.title}"`);
  }
  if (body.customer_name !== undefined && body.customer_name !== order.customer_name) {
    updateFields.push('customer_name = ?');
    updateParams.push(body.customer_name);
    changedFields.push(`客户姓名: "${order.customer_name}" → "${body.customer_name}"`);
  }
  if (body.customer_phone !== undefined && body.customer_phone !== order.customer_phone) {
    updateFields.push('customer_phone = ?');
    updateParams.push(body.customer_phone);
    changedFields.push(`联系电话变更`);
  }
  if (body.customer_address !== undefined && body.customer_address !== order.customer_address) {
    updateFields.push('customer_address = ?');
    updateParams.push(body.customer_address);
    changedFields.push(`服务地址变更`);
  }
  if (body.service_type !== undefined && body.service_type !== order.service_type) {
    updateFields.push('service_type = ?');
    updateParams.push(body.service_type);
    changedFields.push(`服务类型: "${order.service_type}" → "${body.service_type}"`);
  }
  if (body.appointment_time !== undefined && body.appointment_time !== order.appointment_time) {
    updateFields.push('appointment_time = ?');
    updateParams.push(body.appointment_time);
    changedFields.push(`预约时间: "${order.appointment_time}" → "${body.appointment_time}"`);
  }
  if (body.amount !== undefined && body.amount !== order.amount) {
    updateFields.push('amount = ?');
    updateParams.push(body.amount);
    changedFields.push(`金额: ¥${order.amount} → ¥${body.amount}`);
  }

  updateFields.push('correction_note = ?');
  updateParams.push(correctionNote);
  updateFields.push('status = ?');
  updateParams.push('pending_dispatch');

  updateParams.push(id);

  db.prepare(`UPDATE orders SET ${updateFields.join(', ')} WHERE id = ?`).run(...updateParams);

  updateOrderTimestamp(id);

  const changeText = changedFields.length > 0 ? `，修改项：${changedFields.join('；')}` : '';
  const description = `登记员[${user.name}]提交补正，补正说明：${correctionNote}${changeText}`;

  logOperation({
    orderId: id,
    userId: user.userId,
    userName: user.name,
    userRole: user.role,
    action: 'correction_submit',
    description,
    fromStatus: 'returned_for_correction',
    toStatus: 'pending_dispatch',
  });

  return c.json({ success: true, message: '补正已提交，重新进入审核流程' });
});

ordersRouter.post('/:id/report-exception', roleMiddleware(['service_supervisor', 'dispatch_customer_service']), async (c) => {
  const user = getUserFromContext(c);
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (!canAccessOrder(user, order)) {
    return c.json({ success: false, message: '权限不足' }, 403);
  }

  if (order.status !== 'processing') {
    return c.json({ success: false, message: `只能上报处理中订单的异常，当前状态：${order.status}` }, 400);
  }

  const exceptionReason = (body.exception_reason || '').trim();
  if (!exceptionReason) {
    return c.json({ success: false, message: '异常上报必须填写异常原因' }, 400);
  }

  const previousException = order.exception_type;
  const previousReason = order.exception_reason;

  db.prepare(`
    UPDATE orders
    SET exception_type = ?, exception_reason = ?
    WHERE id = ?
  `).run(body.exception_type, exceptionReason, id);

  updateOrderTimestamp(id);

  const previousText = previousException && previousException !== 'none'
    ? `（原异常：${previousException} - ${previousReason || '无'}）`
    : '';

  const description = `${roleLabels[user.role as Role]}[${user.name}]上报异常 [${body.exception_type}]，失败原因：${exceptionReason}${previousText}`;

  logOperation({
    orderId: id,
    userId: user.userId,
    userName: user.name,
    userRole: user.role,
    action: 'report_exception',
    description,
  });

  return c.json({ success: true, message: '异常已上报，原因已记录' });
});

ordersRouter.post('/:id/dispatch', roleMiddleware(['dispatch_customer_service']), async (c) => {
  const user = getUserFromContext(c);
  const id = parseInt(c.req.param('id'));

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (!canAccessOrder(user, order)) {
    return c.json({ success: false, message: '权限不足' }, 403);
  }

  if (order.status !== 'pending_dispatch') {
    return c.json({ success: false, message: `订单状态不允许派单，当前状态：${order.status}` }, 400);
  }

  db.prepare(`
    UPDATE orders
    SET status = 'processing', dispatch_customer_service_id = ?
    WHERE id = ?
  `).run(user.userId, id);

  updateOrderTimestamp(id);

  logOperation({
    orderId: id,
    userId: user.userId,
    userName: user.name,
    userRole: user.role,
    action: 'dispatch',
    description: `${roleLabels[user.role as Role]}[${user.name}]确认派单，责任人已更新，订单进入处理中`,
    fromStatus: 'pending_dispatch',
    toStatus: 'processing',
  });

  return c.json({ success: true, message: '派单成功' });
});

ordersRouter.post('/month-end-batch', roleMiddleware(['review_leader', 'city_manager']), async (c) => {
  const user = getUserFromContext(c);
  const body = await c.req.json();
  const { orderIds, action, reason } = body;

  if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
    return c.json({ success: false, message: '请选择要处理的订单' }, 400);
  }

  const permFilter = buildOrderPermissionFilter(user);
  const placeholders = orderIds.map(() => '?').join(',');
  const orders = db.prepare(
    `SELECT * FROM orders WHERE id IN (${placeholders}) AND ${permFilter.sql}`
  ).all(...orderIds, ...permFilter.params) as any[];

  const accessibleIds = orders.map((o) => o.id);
  const forbiddenIds = orderIds.filter((id: number) => !accessibleIds.includes(id));

  if (forbiddenIds.length > 0) {
    return c.json({
      success: false,
      message: `有 ${forbiddenIds.length} 个订单无权限操作`,
      data: { forbiddenIds },
    }, 403);
  }

  const overdueOrders = orders.filter((o) => o.is_overdue === 1 && o.status !== 'closed');

  if (action === 'batch_close' && overdueOrders.length > 0) {
    return c.json({
      success: false,
      message: `存在 ${overdueOrders.length} 个逾期订单，不能整批放行，请逐个处理`,
      data: { overdueCount: overdueOrders.length, overdueOrderIds: overdueOrders.map((o) => o.id) },
    }, 400);
  }

  let successCount = 0;
  let failCount = 0;
  const failedOrders: { id: number; order_no: string; reason: string }[] = [];

  for (const order of orders) {
    try {
      if (action === 'batch_close') {
        if (order.is_overdue === 1) {
          failCount++;
          failedOrders.push({ id: order.id, order_no: order.order_no, reason: '逾期订单不能批量关闭' });
          continue;
        }
        if (order.status === 'closed') {
          failCount++;
          failedOrders.push({ id: order.id, order_no: order.order_no, reason: '订单已关闭' });
          continue;
        }
        if (order.status !== 'processing' && order.status !== 'reviewing') {
          failCount++;
          failedOrders.push({ id: order.id, order_no: order.order_no, reason: `状态不允许关闭，当前状态：${order.status}` });
          continue;
        }

        const reviewLeaderId = user.role === 'review_leader' ? user.userId : order.review_leader_id;
        const cityManagerId = user.role === 'city_manager' ? user.userId : order.city_manager_id;
        const closeReason = reason || '月底集中处理结案';

        db.prepare(`
          UPDATE orders
          SET status = 'closed', review_leader_id = ?, city_manager_id = ?,
              review_opinion = ?, closed_at = datetime('now', 'localtime')
          WHERE id = ?
        `).run(reviewLeaderId, cityManagerId, closeReason, order.id);

        const description = `月底批量处理 - ${roleLabels[user.role as Role]}[${user.name}]关闭归档，责任人已更新，关闭原因：${closeReason}`;

        logOperation({
          orderId: order.id,
          userId: user.userId,
          userName: user.name,
          userRole: user.role,
          action: 'month_end_batch_close',
          description,
          fromStatus: order.status,
          toStatus: 'closed',
        });
        successCount++;
      } else if (action === 'batch_mark_overdue') {
        if (order.status === 'closed') {
          failCount++;
          failedOrders.push({ id: order.id, order_no: order.order_no, reason: '已关闭订单不能标记逾期' });
          continue;
        }
        if (order.is_overdue === 1) {
          failCount++;
          failedOrders.push({ id: order.id, order_no: order.order_no, reason: '订单已标记逾期' });
          continue;
        }

        db.prepare('UPDATE orders SET is_overdue = 1 WHERE id = ?').run(order.id);

        const markReason = reason || '月底检查标记逾期';
        const description = `月底批量处理 - ${roleLabels[user.role as Role]}[${user.name}]标记逾期，原因：${markReason}`;

        logOperation({
          orderId: order.id,
          userId: user.userId,
          userName: user.name,
          userRole: user.role,
          action: 'mark_overdue',
          description,
        });
        successCount++;
      } else {
        failCount++;
        failedOrders.push({ id: order.id, order_no: order.order_no, reason: `不支持的操作：${action}` });
      }
    } catch (e: any) {
      failCount++;
      failedOrders.push({ id: order.id, order_no: order.order_no, reason: e.message || '未知错误' });
    }
  }

  return c.json({
    success: true,
    message: `处理完成：成功 ${successCount} 个，失败 ${failCount} 个`,
    data: { successCount, failCount, failedOrders },
  });
});

ordersRouter.get('/:id/logs', (c) => {
  const user = getUserFromContext(c);
  const id = parseInt(c.req.param('id'));

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (!canAccessOrder(user, order)) {
    return c.json({ success: false, message: '权限不足' }, 403);
  }

  const logs = db.prepare(`
    SELECT * FROM operation_logs
    WHERE order_id = ?
    ORDER BY created_at DESC
  `).all(id);

  return c.json({ success: true, data: logs });
});

ordersRouter.get('/:id/attachments', (c) => {
  const user = getUserFromContext(c);
  const id = parseInt(c.req.param('id'));

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (!canAccessOrder(user, order)) {
    return c.json({ success: false, message: '权限不足' }, 403);
  }

  const attachments = db.prepare(`
    SELECT a.*, u.name as uploaded_by_name
    FROM attachments a
    LEFT JOIN users u ON a.uploaded_by = u.id
    WHERE a.order_id = ?
    ORDER BY a.created_at DESC
  `).all(id);

  return c.json({ success: true, data: attachments });
});
