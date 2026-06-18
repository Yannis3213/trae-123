const { db } = require('../db');

async function activityRoutes(fastify) {
  fastify.get('/api/volunteer-activities', async (request) => {
    const { status } = request.query || {};
    if (status) {
      return db.prepare('SELECT * FROM volunteer_activities WHERE status = ? ORDER BY created_at DESC').all(status);
    }
    return db.prepare('SELECT * FROM volunteer_activities ORDER BY created_at DESC').all();
  });

  fastify.get('/api/volunteer-activities/:id', async (request, reply) => {
    const { id } = request.params;
    const activity = db.prepare('SELECT * FROM volunteer_activities WHERE id = ?').get(id);
    if (!activity) {
      return reply.status(404).send({ error: '活动不存在' });
    }
    const regCount = db.prepare('SELECT COUNT(*) as count FROM registration_reviews WHERE activity_id = ?').get(id);
    activity.registration_count = regCount.count;
    return activity;
  });

  fastify.post('/api/volunteer-activities', async (request, reply) => {
    const { title, description, activity_date, location, organizer, created_by } = request.body || {};
    if (!title || !activity_date) {
      return reply.status(400).send({ error: '活动标题和日期不能为空' });
    }
    const now = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO volunteer_activities (title, description, activity_date, location, organizer, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(title, description || null, activity_date, location || null, organizer || null, created_by || null, now, now);
    return { id: result.lastInsertRowid, message: '活动创建成功' };
  });
}

module.exports = activityRoutes;
