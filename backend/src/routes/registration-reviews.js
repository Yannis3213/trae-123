const { db } = require('../db');

async function registrationRoutes(fastify) {
  fastify.get('/api/registration-reviews', async (request) => {
    const { activity_id, status } = request.query || {};
    let sql = 'SELECT r.*, u.display_name as reviewer_name FROM registration_reviews r LEFT JOIN users u ON r.reviewed_by = u.id WHERE 1=1';
    const params = [];
    if (activity_id) {
      sql += ' AND r.activity_id = ?';
      params.push(activity_id);
    }
    if (status) {
      sql += ' AND r.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY r.created_at DESC';
    return db.prepare(sql).all(...params);
  });

  fastify.post('/api/registration-reviews', async (request, reply) => {
    const { activity_id, volunteer_name, volunteer_phone, created_by } = request.body || {};
    if (!activity_id || !volunteer_name) {
      return reply.status(400).send({ error: '活动ID和志愿者姓名不能为空' });
    }
    const now = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO registration_reviews (activity_id, volunteer_name, volunteer_phone, status, created_by, created_at, updated_at)
      VALUES (?, ?, ?, '待审核', ?, ?, ?)
    `).run(activity_id, volunteer_name, volunteer_phone || null, created_by || null, now, now);
    return { id: result.lastInsertRowid, message: '登记创建成功' };
  });

  fastify.put('/api/registration-reviews/:id/review', async (request, reply) => {
    const { id } = request.params;
    const { status, review_remark, reviewed_by } = request.body || {};
    if (!status || !['已通过', '已拒绝'].includes(status)) {
      return reply.status(400).send({ error: '审核状态无效' });
    }
    const existing = db.prepare('SELECT * FROM registration_reviews WHERE id = ?').get(id);
    if (!existing) {
      return reply.status(404).send({ error: '登记记录不存在' });
    }
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE registration_reviews SET status = ?, review_remark = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?
    `).run(status, review_remark || null, reviewed_by || null, now, now, id);
    return { message: '审核完成' };
  });
}

module.exports = registrationRoutes;
