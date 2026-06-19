const { getDb, get, all } = require("../db");

async function auditTrailRoutes(fastify) {
  fastify.get("/api/audit-trail", async (request) => {
    await getDb();
    const { task_id, action, operator_id, page = "1", pageSize = "20" } = request.query;
    const p = parseInt(page, 10);
    const ps = parseInt(pageSize, 10);
    const offset = (p - 1) * ps;

    let where = "1=1";
    const params = [];

    if (task_id) { where += " AND at.task_id = ?"; params.push(parseInt(task_id, 10)); }
    if (action) { where += " AND at.action LIKE ?"; params.push(`%${action}%`); }
    if (operator_id) { where += " AND at.operator_id = ?"; params.push(parseInt(operator_id, 10)); }

    const countRow = get(`SELECT COUNT(*) as total FROM audit_trail at WHERE ${where}`, params);
    const rows = all(
      `SELECT at.*, u.name as operator_name
       FROM audit_trail at
       LEFT JOIN users u ON at.operator_id = u.id
       WHERE ${where}
       ORDER BY at.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, ps, offset]
    );

    return { trails: rows, total: countRow?.total || 0, page: p, pageSize: ps };
  });

  fastify.get("/api/audit-trail/task/:taskId", async (request) => {
    await getDb();
    const rows = all(
      `SELECT at.*, u.name as operator_name
       FROM audit_trail at
       LEFT JOIN users u ON at.operator_id = u.id
       WHERE at.task_id = ?
       ORDER BY at.created_at DESC`,
      [request.params.taskId]
    );
    return { trails: rows };
  });
}

module.exports = auditTrailRoutes;
