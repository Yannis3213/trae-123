const { db } = require('../db');

async function statsRoutes(fastify) {
  fastify.get('/api/stats', async (request) => {
    const { role, userId } = request.query || {};

    let voucherWhere = '1=1';
    const params = [];

    if (role === '社区专干' && userId) {
      voucherWhere += ' AND created_by = ?';
      params.push(userId);
    } else if (role === '街道科员') {
      // 街道科员可见所有
    } else if (role === '分管领导') {
      // 分管领导可见所有
    }

    const voucherStatusSql = `SELECT status, COUNT(*) as count FROM volunteer_service_vouchers WHERE ${voucherWhere} GROUP BY status`;
    const statusCounts = {};
    const statusRows = db.prepare(voucherStatusSql).all(...params);
    for (const row of statusRows) {
      statusCounts[row.status] = row.count;
    }

    const totalVouchers = Object.values(statusCounts).reduce((a, b) => a + b, 0);

    const recentExceptions = db.prepare(`
      SELECT v.id, v.volunteer_name, v.exception_reason, v.status, v.updated_at, a.title as activity_title
      FROM volunteer_service_vouchers v
      LEFT JOIN volunteer_activities a ON v.activity_id = a.id
      WHERE v.status = '异常' AND ${voucherWhere}
      ORDER BY v.updated_at DESC
      LIMIT 10
    `).all(...params);

    const batchSummary = db.prepare(`
      SELECT status, COUNT(*) as count FROM batch_import_records GROUP BY status
    `).all();
    const batchCounts = {};
    for (const row of batchSummary) {
      batchCounts[row.status] = row.count;
    }

    const recentBatches = db.prepare(`
      SELECT * FROM batch_import_records ORDER BY created_at DESC LIMIT 5
    `).all();

    return {
      totalVouchers,
      statusCounts,
      recentExceptions,
      batchSummary: batchCounts,
      recentBatches,
    };
  });
}

module.exports = statsRoutes;
