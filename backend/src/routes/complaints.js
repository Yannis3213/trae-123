const { getDB } = require('../lib/db');
const { authHook, requireRole } = require('../lib/auth');
const { getVisibilityClause, canViewComplaint } = require('../lib/visibility');

function addAudit(db, complaintId, user, action, oldStatus, newStatus, detail) {
  db.prepare(`
    INSERT INTO audit_trails (complaint_id, user_id, username, action, old_status, new_status, detail)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    complaintId,
    user ? user.id : null,
    user ? user.username : 'system',
    action,
    oldStatus || null,
    newStatus || null,
    detail || null
  );
}

async function complaintRoutes(fastify, options) {
  const db = getDB();

  fastify.addHook('preHandler', authHook);

  fastify.get('/api/complaints', async (request, reply) => {
    const {
      status, keyword, page = 1, pageSize = 20,
      is_overdue, is_returned, has_evidence, exception_reason
    } = request.query;

    const where = [];
    const params = [];

    if (status) {
      where.push('status = ?');
      params.push(status);
    }

    if (keyword) {
      where.push('(complaint_no LIKE ? OR customer_name LIKE ? OR product_name LIKE ? OR customer_phone LIKE ?)');
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw, kw);
    }

    const vis = getVisibilityClause(request.user.role, request.user.id);
    where.push(vis.clause);
    params.push(...vis.params);

    if (is_overdue !== undefined) {
      where.push('is_overdue = ?');
      params.push(is_overdue === '1' ? 1 : 0);
    }
    if (is_returned !== undefined) {
      where.push('is_returned = ?');
      params.push(is_returned === '1' ? 1 : 0);
    }
    if (has_evidence !== undefined) {
      where.push('has_evidence = ?');
      params.push(has_evidence === '1' ? 1 : 0);
    }
    if (exception_reason) {
      where.push('exception_reason LIKE ?');
      params.push(`%${exception_reason}%`);
    }

    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';
    const p = Math.max(1, parseInt(page) || 1);
    const ps = Math.min(100, parseInt(pageSize) || 20);
    const offset = (p - 1) * ps;

    const totalStmt = db.prepare(`SELECT COUNT(*) as cnt FROM complaints ${whereClause}`);
    const total = totalStmt.get(...params).cnt;
    const rows = db.prepare(`
      SELECT * FROM complaints
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, ps, offset);

    return { total, page: p, pageSize: ps, list: rows };
  });

  fastify.get('/api/complaints/stats', async (request, reply) => {
    const baseSQL = 'SELECT status, COUNT(*) as cnt FROM complaints';
    const vis = getVisibilityClause(request.user.role, request.user.id);
    const whereClause = 'WHERE ' + vis.clause;
    const params = [...vis.params];

    const byStatus = db.prepare(`${baseSQL} ${whereClause} GROUP BY status`).all(...params);
    const extraStats = db.prepare(`
      SELECT
        SUM(CASE WHEN is_overdue = 1 THEN 1 ELSE 0 END) as overdue_cnt,
        SUM(CASE WHEN is_returned = 1 THEN 1 ELSE 0 END) as returned_cnt,
        SUM(CASE WHEN has_evidence = 0 THEN 1 ELSE 0 END) as no_evidence_cnt,
        COUNT(*) as total_cnt
      FROM complaints
      ${whereClause}
    `).get(...params);

    const result = {
      byStatus: { pending: 0, transferred: 0, visited: 0 },
      overdue: extraStats.overdue_cnt || 0,
      returned: extraStats.returned_cnt || 0,
      no_evidence: extraStats.no_evidence_cnt || 0,
      total: extraStats.total_cnt || 0
    };
    byStatus.forEach(s => {
      if (s.status === '待分派') result.byStatus.pending = s.cnt;
      if (s.status === '已转办') result.byStatus.transferred = s.cnt;
      if (s.status === '已回访') result.byStatus.visited = s.cnt;
    });

    return result;
  });

  fastify.get('/api/complaints/:id', async (request, reply) => {
    const id = parseInt(request.params.id);
    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
    if (!complaint) {
      return reply.status(404).send({ error: '投诉工单不存在' });
    }
    if (!canViewComplaint(complaint, request.user.role, request.user.id)) {
      return reply.status(403).send({ error: '无权限查看此投诉工单' });
    }
    const audits = db.prepare(`
      SELECT * FROM audit_trails
      WHERE complaint_id = ?
      ORDER BY created_at DESC
    `).all(id);
    return { complaint, audits };
  });

  fastify.post('/api/complaints', { preHandler: [requireRole('registrar')] }, async (request, reply) => {
    const body = request.body;
    const {
      customer_name, customer_phone, complaint_type,
      product_name, purchase_date, complaint_content,
      amount = 0, evidence_count = 0
    } = body;

    if (!customer_name || !customer_phone || !complaint_type ||
        !product_name || !purchase_date || !complaint_content) {
      return reply.status(400).send({ error: '必填项不能为空' });
    }

    const complaint_no = `TS${Date.now().toString().slice(-8)}` + Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    const deadline = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

    const info = db.prepare(`
      INSERT INTO complaints (
        complaint_no, customer_name, customer_phone, complaint_type,
        product_name, purchase_date, complaint_content, amount,
        status, evidence_count, has_evidence,
        registrar_id, register_time, deadline
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      complaint_no, customer_name, customer_phone, complaint_type,
      product_name, purchase_date, complaint_content, amount,
      '待分派', evidence_count, evidence_count > 0 ? 1 : 0,
      request.user.id, new Date().toISOString(), deadline.toISOString()
    );

    const id = info.lastInsertRowid;
    addAudit(db, id, request.user, '手动创建', null, '待分派', '投诉登记员手动创建投诉工单');
    return { id, complaint_no };
  });

  fastify.post('/api/complaints/:id/register', { preHandler: [requireRole('registrar')] }, async (request, reply) => {
    const id = parseInt(request.params.id);
    const { evidence_count, remark } = request.body;
    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
    if (!complaint) return reply.status(404).send({ error: '投诉工单不存在' });
    if (!canViewComplaint(complaint, request.user.role, request.user.id)) {
      return reply.status(403).send({ error: '无权限操作此投诉工单' });
    }

    const now = new Date().toISOString();
    const ec = evidence_count !== undefined ? evidence_count : complaint.evidence_count;
    db.prepare(`
      UPDATE complaints SET
        evidence_count = ?, has_evidence = ?,
        is_returned = 0, return_reason = NULL, exception_reason = NULL,
        registrar_id = ?, register_time = ?,
        remark = COALESCE(?, remark), updated_at = ?
      WHERE id = ?
    `).run(ec, ec > 0 ? 1 : 0, request.user.id, now, remark || null, now, id);

    addAudit(db, id, request.user, '投诉登记完成', complaint.status, complaint.status,
      `登记员确认登记，证据${ec}份`);
    return { success: true };
  });

  fastify.post('/api/complaints/:id/return-register', { preHandler: [requireRole('supervisor')] }, async (request, reply) => {
    const id = parseInt(request.params.id);
    const { return_reason } = request.body;
    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
    if (!complaint) return reply.status(404).send({ error: '投诉工单不存在' });
    if (!canViewComplaint(complaint, request.user.role, request.user.id)) {
      return reply.status(403).send({ error: '无权限操作此投诉工单' });
    }
    if (!return_reason) return reply.status(400).send({ error: '请填写退回原因' });

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE complaints SET
        is_returned = 1, return_reason = ?,
        exception_reason = '退回补正', updated_at = ?
      WHERE id = ?
    `).run(return_reason, now, id);

    addAudit(db, id, request.user, '退回补正', complaint.status, complaint.status, return_reason);
    return { success: true };
  });

  fastify.post('/api/complaints/:id/verify', { preHandler: [requireRole('supervisor')] }, async (request, reply) => {
    const id = parseInt(request.params.id);
    const { assigned_to, remark } = request.body;
    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
    if (!complaint) return reply.status(404).send({ error: '投诉工单不存在' });
    if (!canViewComplaint(complaint, request.user.role, request.user.id)) {
      return reply.status(403).send({ error: '无权限操作此投诉工单' });
    }
    if (complaint.has_evidence === 0) return reply.status(400).send({ error: '证据不足，无法办理，请先退回补正' });
    if (complaint.status !== '待分派') return reply.status(400).send({ error: '当前状态不支持此操作' });

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE complaints SET
        status = '已转办', assigned_to = ?,
        supervisor_id = ?, verify_time = ?,
        remark = COALESCE(?, remark), updated_at = ?
      WHERE id = ?
    `).run(assigned_to || null, request.user.id, now, remark || null, now, id);

    addAudit(db, id, request.user, '转办办理', '待分派', '已转办',
      `审核主管办理完成，转办${assigned_to || '相关部门'}`);
    return { success: true };
  });

  fastify.post('/api/complaints/:id/archive', { preHandler: [requireRole('reviewer')] }, async (request, reply) => {
    const id = parseInt(request.params.id);
    const { remark } = request.body;
    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
    if (!complaint) return reply.status(404).send({ error: '投诉工单不存在' });
    if (!canViewComplaint(complaint, request.user.role, request.user.id)) {
      return reply.status(403).send({ error: '无权限操作此投诉工单' });
    }
    if (complaint.status !== '已转办') return reply.status(400).send({ error: '当前状态不支持归档操作' });

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE complaints SET
        status = '已回访', reviewer_id = ?, archive_time = ?,
        remark = COALESCE(?, remark), updated_at = ?
      WHERE id = ?
    `).run(request.user.id, now, remark || null, now, id);

    addAudit(db, id, request.user, '回访归档', '已转办', '已回访', '复核负责人完成回访归档');
    return { success: true };
  });

  fastify.get('/api/complaints/:id/audits', async (request, reply) => {
    const id = parseInt(request.params.id);
    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
    if (!complaint) {
      return reply.status(404).send({ error: '投诉工单不存在' });
    }
    if (!canViewComplaint(complaint, request.user.role, request.user.id)) {
      return reply.status(403).send({ error: '无权限查看此投诉工单的审计记录' });
    }
    const audits = db.prepare(`
      SELECT * FROM audit_trails WHERE complaint_id = ? ORDER BY created_at DESC
    `).all(id);
    return { list: audits };
  });
}

module.exports = complaintRoutes;
