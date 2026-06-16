import { Hono } from 'hono';
import { db } from '../db/index.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { logOperation, updateOrderTimestamp, generateOrderNo } from '../utils/order.js';
import type { Role, OrderStatus, OrderCategory, ExceptionType } from '../types.js';

export const ordersRouter = new Hono();

ordersRouter.use('*', authMiddleware());

ordersRouter.get('/', (c) => {
  const user = (c as any).get('user');
  const { 
    status, 
    category, 
    exceptionType, 
    isOverdue,
    keyword,
    page = '1',
    pageSize = '10'
  } = c.req.query();

  let sql = 'SELECT * FROM orders WHERE 1=1';
  const params: any[] = [];

  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }

  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }

  if (exceptionType) {
    sql += ' AND exception_type = ?';
    params.push(exceptionType);
  }

  if (isOverdue !== undefined) {
    sql += ' AND is_overdue = ?';
    params.push(isOverdue === 'true' ? 1 : 0);
  }

  if (keyword) {
    sql += ' AND (order_no LIKE ? OR title LIKE ? OR customer_name LIKE ?)';
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }

  if (user.role === 'dispatch_customer_service') {
    sql += ' AND (status = ? OR status = ? OR status = ?)';
    params.push('pending_dispatch', 'processing', 'returned_for_correction');
  } else if (user.role === 'service_supervisor') {
    sql += ' AND status = ?';
    params.push('processing');
  } else if (user.role === 'city_manager') {
    sql += ' AND city = ?';
    params.push(user.city);
  }

  sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  const limit = parseInt(pageSize as string);
  const offset = (parseInt(page as string) - 1) * limit;
  params.push(limit, offset);

  const orders = db.prepare(sql).all(...params) as any[];

  let countSql = 'SELECT COUNT(*) as total FROM orders WHERE 1=1';
  const countParams = params.slice(0, -2);
  const countResult = db.prepare(countSql).get(...countParams) as { total: number };

  return c.json({
    success: true,
    data: orders,
    total: countResult.total,
    page: parseInt(page as string),
    pageSize: limit,
  });
});

ordersRouter.get('/summary', (c) => {
  const user = (c as any).get('user');

  const categories: OrderCategory[] = ['customer_appointment', 'service_dispatch', 'completion_followup'];
  const result: Record<string, { total: number; pending: number; processing: number; closed: number }> = {};

  for (const cat of categories) {
    let sql = 'SELECT status, COUNT(*) as count FROM orders WHERE category = ?';
    const params: any[] = [cat];

    if (user.role === 'city_manager') {
      sql += ' AND city = ?';
      params.push(user.city);
    }

    sql += ' GROUP BY status';
    
    const rows = db.prepare(sql).all(...params) as { status: string; count: number }[];
    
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
    'SELECT COUNT(*) as count FROM orders WHERE is_overdue = 1 AND status != ?'
  ).get('closed') as { count: number };

  const exceptionCount = db.prepare(
    'SELECT COUNT(*) as count FROM orders WHERE exception_type != ? AND status != ?'
  ).get('none', 'closed') as { count: number };

  return c.json({
    success: true,
    data: {
      categories: result,
      overdue: overdueCount.count,
      exceptions: exceptionCount.count,
    },
  });
});

ordersRouter.get('/:id', (c) => {
  const user = (c as any).get('user');
  const id = parseInt(c.req.param('id'));

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  const logs = db.prepare(`
    SELECT * FROM operation_logs 
    WHERE order_id = ? 
    ORDER BY created_at DESC
  `).all(id) as any[];

  const attachments = db.prepare(`
    SELECT * FROM attachments 
    WHERE order_id = ? 
    ORDER BY created_at DESC
  `).all(id) as any[];

  return c.json({
    success: true,
    data: {
      order,
      logs,
      attachments,
    },
  });
});

ordersRouter.post('/', roleMiddleware(['registrar']), async (c) => {
  const user = (c as any).get('user');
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
  const user = (c as any).get('user');
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (order.status !== 'pending_dispatch') {
    return c.json({ success: false, message: '订单状态不允许审核' }, 400);
  }

  const newStatus: OrderStatus = body.pass ? 'processing' : 'returned_for_correction';

  db.prepare(`
    UPDATE orders 
    SET status = ?, audit_supervisor_id = ?, review_opinion = ?
    WHERE id = ?
  `).run(newStatus, user.userId, body.opinion || null, id);

  updateOrderTimestamp(id);

  logOperation({
    orderId: id,
    userId: user.userId,
    userName: user.name,
    userRole: user.role,
    action: body.pass ? 'audit_pass' : 'audit_reject',
    description: body.pass ? '审核通过' : `审核退回：${body.opinion || '资料不完整'}`,
    fromStatus: order.status,
    toStatus: newStatus,
  });

  return c.json({ success: true, message: body.pass ? '审核通过' : '已退回' });
});

ordersRouter.post('/:id/review', roleMiddleware(['review_leader']), async (c) => {
  const user = (c as any).get('user');
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (order.status !== 'processing' && order.status !== 'reviewing') {
    return c.json({ success: false, message: '订单状态不允许复核' }, 400);
  }

  if (body.pass) {
    db.prepare(`
      UPDATE orders 
      SET status = 'closed', review_leader_id = ?, review_opinion = ?, closed_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(user.userId, body.opinion || null, id);

    logOperation({
      orderId: id,
      userId: user.userId,
      userName: user.name,
      userRole: user.role,
      action: 'review_pass',
      description: `复核通过，订单归档。${body.opinion || ''}`,
      fromStatus: order.status,
      toStatus: 'closed',
    });
  } else {
    db.prepare(`
      UPDATE orders 
      SET status = 'returned_for_correction', review_leader_id = ?, review_opinion = ?
      WHERE id = ?
    `).run(user.userId, body.opinion || null, id);

    logOperation({
      orderId: id,
      userId: user.userId,
      userName: user.name,
      userRole: user.role,
      action: 'review_return',
      description: `复核退回补正：${body.opinion || '请补正资料'}`,
      fromStatus: order.status,
      toStatus: 'returned_for_correction',
    });
  }

  updateOrderTimestamp(id);

  return c.json({ success: true, message: body.pass ? '复核通过，已归档' : '已退回补正' });
});

ordersRouter.post('/:id/correct', roleMiddleware(['registrar']), async (c) => {
  const user = (c as any).get('user');
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (order.status !== 'returned_for_correction') {
    return c.json({ success: false, message: '订单状态不允许补正' }, 400);
  }

  const updateFields: string[] = [];
  const updateParams: any[] = [];

  if (body.title !== undefined) {
    updateFields.push('title = ?');
    updateParams.push(body.title);
  }
  if (body.customer_name !== undefined) {
    updateFields.push('customer_name = ?');
    updateParams.push(body.customer_name);
  }
  if (body.customer_phone !== undefined) {
    updateFields.push('customer_phone = ?');
    updateParams.push(body.customer_phone);
  }
  if (body.customer_address !== undefined) {
    updateFields.push('customer_address = ?');
    updateParams.push(body.customer_address);
  }
  if (body.service_type !== undefined) {
    updateFields.push('service_type = ?');
    updateParams.push(body.service_type);
  }
  if (body.appointment_time !== undefined) {
    updateFields.push('appointment_time = ?');
    updateParams.push(body.appointment_time);
  }
  if (body.amount !== undefined) {
    updateFields.push('amount = ?');
    updateParams.push(body.amount);
  }
  if (body.correction_note !== undefined) {
    updateFields.push('correction_note = ?');
    updateParams.push(body.correction_note);
  }

  updateFields.push('status = ?');
  updateParams.push('pending_dispatch');

  updateParams.push(id);

  db.prepare(`UPDATE orders SET ${updateFields.join(', ')} WHERE id = ?`).run(...updateParams);

  updateOrderTimestamp(id);

  logOperation({
    orderId: id,
    userId: user.userId,
    userName: user.name,
    userRole: user.role,
    action: 'correction_submit',
    description: `补正提交：${body.correction_note || '已补正资料，重新提交审核'}`,
    fromStatus: 'returned_for_correction',
    toStatus: 'pending_dispatch',
  });

  return c.json({ success: true, message: '补正已提交，重新进入审核流程' });
});

ordersRouter.post('/:id/report-exception', roleMiddleware(['service_supervisor', 'dispatch_customer_service']), async (c) => {
  const user = (c as any).get('user');
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  db.prepare(`
    UPDATE orders 
    SET exception_type = ?, exception_reason = ?
    WHERE id = ?
  `).run(body.exception_type, body.exception_reason, id);

  updateOrderTimestamp(id);

  logOperation({
    orderId: id,
    userId: user.userId,
    userName: user.name,
    userRole: user.role,
    action: 'report_exception',
    description: `上报异常 [${body.exception_type}]：${body.exception_reason}`,
  });

  return c.json({ success: true, message: '异常已上报' });
});

ordersRouter.post('/:id/dispatch', roleMiddleware(['dispatch_customer_service']), async (c) => {
  const user = (c as any).get('user');
  const id = parseInt(c.req.param('id'));

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) {
    return c.json({ success: false, message: '订单不存在' }, 404);
  }

  if (order.status !== 'pending_dispatch') {
    return c.json({ success: false, message: '订单状态不允许派单' }, 400);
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
    description: '已派发服务人员，订单进入处理中',
    fromStatus: 'pending_dispatch',
    toStatus: 'processing',
  });

  return c.json({ success: true, message: '派单成功' });
});

ordersRouter.post('/month-end-batch', roleMiddleware(['review_leader', 'city_manager']), async (c) => {
  const user = (c as any).get('user');
  const body = await c.req.json();
  const { orderIds, action, reason } = body;

  if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
    return c.json({ success: false, message: '请选择要处理的订单' }, 400);
  }

  const orders = db.prepare(
    `SELECT * FROM orders WHERE id IN (${orderIds.map(() => '?').join(',')})`
  ).all(...orderIds) as any[];

  const overdueOrders = orders.filter(o => o.is_overdue === 1 && o.status !== 'closed');
  
  if (action === 'batch_close' && overdueOrders.length > 0) {
    return c.json({
      success: false,
      message: `存在 ${overdueOrders.length} 个逾期订单，不能整批放行，请逐个处理`,
      data: { overdueCount: overdueOrders.length, overdueOrderIds: overdueOrders.map(o => o.id) },
    }, 400);
  }

  let successCount = 0;
  let failCount = 0;

  for (const order of orders) {
    try {
      if (action === 'batch_close') {
        if (order.is_overdue === 1) {
          failCount++;
          continue;
        }
        db.prepare(`
          UPDATE orders 
          SET status = 'closed', review_leader_id = ?, closed_at = datetime('now', 'localtime')
          WHERE id = ?
        `).run(user.userId, order.id);

        logOperation({
          orderId: order.id,
          userId: user.userId,
          userName: user.name,
          userRole: user.role,
          action: 'month_end_batch_close',
          description: `月底批量关闭：${reason || '正常结案'}`,
          fromStatus: order.status,
          toStatus: 'closed',
        });
        successCount++;
      } else if (action === 'batch_mark_overdue') {
        db.prepare('UPDATE orders SET is_overdue = 1 WHERE id = ?').run(order.id);

        logOperation({
          orderId: order.id,
          userId: user.userId,
          userName: user.name,
          userRole: user.role,
          action: 'mark_overdue',
          description: `标记逾期：${reason || '月底检查标记逾期'}`,
        });
        successCount++;
      }
    } catch (e) {
      failCount++;
    }
  }

  return c.json({
    success: true,
    message: `处理完成：成功 ${successCount} 个，失败 ${failCount} 个`,
    data: { successCount, failCount },
  });
});

ordersRouter.get('/:id/logs', (c) => {
  const id = parseInt(c.req.param('id'));
  const logs = db.prepare(`
    SELECT * FROM operation_logs 
    WHERE order_id = ? 
    ORDER BY created_at DESC
  `).all(id);

  return c.json({ success: true, data: logs });
});

ordersRouter.get('/:id/attachments', (c) => {
  const id = parseInt(c.req.param('id'));
  const attachments = db.prepare(`
    SELECT * FROM attachments 
    WHERE order_id = ? 
    ORDER BY created_at DESC
  `).all(id);

  return c.json({ success: true, data: attachments });
});
