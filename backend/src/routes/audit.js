const { getDB } = require('../lib/db');
const { authHook } = require('../lib/auth');
const { getVisibilityClause } = require('../lib/visibility');

async function auditRoutes(fastify, options) {
  const db = getDB();
  fastify.addHook('preHandler', authHook);

  fastify.get('/api/audits', async (request, reply) => {
    const { complaint_id, page = 1, pageSize = 50, start_date, end_date, action, username } = request.query;
    const where = [];
    const params = [];

    if (complaint_id) {
      where.push('a.complaint_id = ?');
      params.push(parseInt(complaint_id));
    }
    if (start_date) {
      where.push('a.created_at >= ?');
      params.push(start_date);
    }
    if (end_date) {
      where.push('a.created_at <= ?');
      params.push(end_date + ' 23:59:59');
    }
    if (action) {
      where.push('a.action LIKE ?');
      params.push(`%${action}%`);
    }
    if (username) {
      where.push('(a.username LIKE ? OR u.full_name LIKE ?)');
      params.push(`%${username}%`, `%${username}%`);
    }

    const vis = getVisibilityClause(request.user.role, request.user.id);
    where.push(`a.complaint_id IN (SELECT id FROM complaints WHERE ${vis.clause})`);
    params.push(...vis.params);

    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';
    const p = Math.max(1, parseInt(page) || 1);
    const ps = Math.min(200, parseInt(pageSize) || 50);
    const offset = (p - 1) * ps;

    const total = db.prepare(`
      SELECT COUNT(*) as cnt FROM audit_trails a
      LEFT JOIN users u ON a.user_id = u.id
      ${whereClause}
    `).get(...params).cnt;

    const list = db.prepare(`
      SELECT a.*, u.full_name as operator_name, c.complaint_no
      FROM audit_trails a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN complaints c ON a.complaint_id = c.id
      ${whereClause}
      ORDER BY a.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, ps, offset);

    return { total, page: p, pageSize: ps, list };
  });
}

module.exports = auditRoutes;
