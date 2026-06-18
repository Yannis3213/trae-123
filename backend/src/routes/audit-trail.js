const { db } = require('../db');

async function auditTrailRoutes(fastify) {
  fastify.get('/api/service-vouchers/:id/audit-trail', async (request, reply) => {
    const { id } = request.params;
    const voucher = db.prepare('SELECT id FROM volunteer_service_vouchers WHERE id = ?').get(id);
    if (!voucher) {
      return reply.status(404).send({ error: '服务单不存在' });
    }
    const trail = db.prepare('SELECT * FROM voucher_audit_trail WHERE voucher_id = ? ORDER BY created_at ASC').all(id);
    return trail;
  });

  fastify.get('/api/audit-trail', async (request) => {
    const { limit, operator_id } = request.query || {};
    let sql = `
      SELECT t.*, v.volunteer_name as voucher_volunteer_name, v.status as voucher_status
      FROM voucher_audit_trail t
      LEFT JOIN volunteer_service_vouchers v ON t.voucher_id = v.id
      WHERE 1=1
    `;
    const params = [];
    if (operator_id) {
      sql += ' AND t.operator_id = ?';
      params.push(operator_id);
    }
    sql += ' ORDER BY t.created_at DESC';
    if (limit) {
      sql += ' LIMIT ?';
      params.push(Number(limit));
    }
    return db.prepare(sql).all(...params);
  });
}

module.exports = auditTrailRoutes;
