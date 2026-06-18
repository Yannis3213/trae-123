const Router = require('koa-router');
const db = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const { getRoleName, getStageName, getStatusName } = require('../middleware/auth');

const router = new Router({ prefix: '/api/audit' });

router.use(authMiddleware);

router.get('/logs', async (ctx) => {
  const {
    order_id,
    user_id,
    action,
    start_date,
    end_date,
    page = 1,
    page_size = 50
  } = ctx.query;

  let whereClauses = [];
  let params = [];

  if (order_id) {
    whereClauses.push('order_id = ?');
    params.push(order_id);
  }
  if (user_id) {
    whereClauses.push('user_id = ?');
    params.push(user_id);
  }
  if (action) {
    whereClauses.push('action LIKE ?');
    params.push(`%${action}%`);
  }
  if (start_date) {
    whereClauses.push('DATE(created_at) >= ?');
    params.push(start_date);
  }
  if (end_date) {
    whereClauses.push('DATE(created_at) <= ?');
    params.push(end_date);
  }

  const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';
  const offset = (Number(page) - 1) * Number(page_size);

  const { count: total } = db.prepare(`
    SELECT COUNT(*) as count FROM audit_logs ${whereSql}
  `).get(...params);

  const logs = db.prepare(`
    SELECT al.*, o.order_no
    FROM audit_logs al
    LEFT JOIN decoration_orders o ON al.order_id = o.id
    ${whereSql}
    ORDER BY al.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(page_size), offset);

  ctx.body = {
    code: 200,
    data: {
      list: logs.map(l => ({
        ...l,
        old_status_name: l.old_status ? getStatusName(l.old_status) : null,
        new_status_name: l.new_status ? getStatusName(l.new_status) : null,
        old_stage_name: l.old_stage ? getStageName(l.old_stage) : null,
        new_stage_name: l.new_stage ? getStageName(l.new_stage) : null,
        user_role_name: l.user_role ? getRoleName(l.user_role) : null
      })),
      total,
      page: Number(page),
      page_size: Number(page_size)
    }
  };
});

router.get('/order/:order_id/timeline', async (ctx) => {
  const { order_id } = ctx.params;

  const order = db.prepare('SELECT * FROM decoration_orders WHERE id = ?').get(order_id);
  if (!order) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '施工单不存在' };
    return;
  }

  const auditLogs = db.prepare(`
    SELECT * FROM audit_logs
    WHERE order_id = ?
    ORDER BY created_at ASC
  `).all(order_id);

  const processRecords = db.prepare(`
    SELECT * FROM process_records
    WHERE order_id = ?
    ORDER BY created_at ASC
  `).all(order_id);

  const exceptions = db.prepare(`
    SELECT * FROM exception_reasons
    WHERE order_id = ?
    ORDER BY created_at ASC
  `).all(order_id);

  const timeline = [];

  for (const log of auditLogs) {
    timeline.push({
      time: log.created_at,
      type: 'audit',
      title: log.action,
      description: log.action_detail || '',
      user: log.user_name,
      user_role: getRoleName(log.user_role),
      status_change: log.new_status ? {
        from: log.old_status ? getStatusName(log.old_status) : null,
        to: getStatusName(log.new_status)
      } : null,
      stage_change: log.new_stage ? {
        from: log.old_stage ? getStageName(log.old_stage) : null,
        to: getStageName(log.new_stage)
      } : null,
      field_change: log.field_name ? {
        field: log.field_name,
        from: log.old_value,
        to: log.new_value
      } : null
    });
  }

  for (const rec of processRecords) {
    timeline.push({
      time: rec.created_at,
      type: 'process',
      title: rec.action,
      description: rec.content || '',
      user: rec.operator_name,
      user_role: getRoleName(rec.operator_role),
      stage: getStageName(rec.stage),
      evidence: rec.evidence_description,
      exception: rec.exception_reason
    });
  }

  for (const exc of exceptions) {
    timeline.push({
      time: exc.created_at,
      type: exc.resolved ? 'exception_resolved' : 'exception',
      title: exc.resolved ? '异常已解决' : '异常记录',
      description: exc.reason_text,
      stage: getStageName(exc.stage),
      category: exc.category,
      resolved: !!exc.resolved,
      resolution_note: exc.resolution_note
    });
  }

  timeline.sort((a, b) => new Date(a.time) - new Date(b.time));

  const statusFlow = [
    { status: 'pending_accept', name: '待接单', stage: 'registration' },
    { status: 'accepted', name: '已接单', stage: 'verification' },
    { status: 'supplement_needed', name: '待补正', stage: 'verification' },
    { status: 'passed', name: '验收通过', stage: 'review' },
    { status: 'archived', name: '已归档', stage: 'review' }
  ];

  const reachedStatuses = new Set(auditLogs.filter(l => l.new_status).map(l => l.new_status));
  reachedStatuses.add(order.status);

  const statusFlowWithState = statusFlow.map(s => ({
    ...s,
    stage_name: getStageName(s.stage),
    reached: reachedStatuses.has(s.status),
    current: order.status === s.status
  }));

  ctx.body = {
    code: 200,
    data: {
      order: {
        id: order.id,
        order_no: order.order_no,
        current_status: getStatusName(order.status),
        current_stage: getStageName(order.current_stage)
      },
      status_flow: statusFlowWithState,
      timeline
    }
  };
});

module.exports = router;
