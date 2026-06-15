import { Hono } from 'hono';
import { getDb } from '../db/schema.js';
import { allRoles } from '../middleware/auth.js';

const app = new Hono();

app.get('/', allRoles, async (c) => {
  const db = getDb();
  const { claim_id, user_id, action, module, page = 1, pageSize = 50 } = c.req.query();

  let sql = `
    SELECT al.*, u.name as user_name
    FROM audit_logs al
    LEFT JOIN users u ON al.user_id = u.id
    WHERE 1=1
  `;
  const params = [];

  if (claim_id) {
    sql += ` AND al.claim_id = ?`;
    params.push(claim_id);
  }
  if (user_id) {
    sql += ` AND al.user_id = ?`;
    params.push(user_id);
  }
  if (action) {
    sql += ` AND al.action LIKE ?`;
    params.push(`%${action}%`);
  }
  if (module) {
    sql += ` AND al.module = ?`;
    params.push(module);
  }

  sql += ` ORDER BY al.created_at DESC LIMIT ? OFFSET ?`;
  params.push(Number(pageSize), (Number(page) - 1) * Number(pageSize));

  const logs = db.prepare(sql).all(...params);

  const countSql = sql.replace(/SELECT.*FROM/, 'SELECT COUNT(*) as total FROM').replace(/ORDER BY.*LIMIT.*OFFSET.*/, '');
  const countParams = params.slice(0, -2);
  const { total } = db.prepare(countSql).get(...countParams);

  return c.json({
    list: logs,
    total,
    page: Number(page),
    pageSize: Number(pageSize)
  });
});

app.get('/summary', allRoles, async (c) => {
  const db = getDb();
  const summary = db.prepare(`
    SELECT
      action,
      module,
      COUNT(*) as count,
      DATE(created_at) as date
    FROM audit_logs
    WHERE created_at >= DATE('now', '-30 days')
    GROUP BY action, module, DATE(created_at)
    ORDER BY date DESC, count DESC
  `).all();

  const userActivity = db.prepare(`
    SELECT
      user_name,
      action,
      COUNT(*) as count
    FROM audit_logs
    WHERE created_at >= DATE('now', '-7 days')
    GROUP BY user_name, action
    ORDER BY count DESC
    LIMIT 20
  `).all();

  return c.json({ summary, userActivity });
});

app.get('/exceptions', allRoles, async (c) => {
  const db = getDb();
  const { claim_id, resolved, exception_type } = c.req.query();

  let sql = `
    SELECT e.*,
           pc.claim_no,
           pc.company_name,
           u1.name as detected_by_name,
           u2.name as resolved_by_name
    FROM exception_records e
    LEFT JOIN policy_claims pc ON e.claim_id = pc.id
    LEFT JOIN users u1 ON e.detected_by = u1.id
    LEFT JOIN users u2 ON e.resolved_by = u2.id
    WHERE 1=1
  `;
  const params = [];

  if (claim_id) {
    sql += ` AND e.claim_id = ?`;
    params.push(claim_id);
  }
  if (resolved !== undefined) {
    sql += ` AND e.resolved = ?`;
    params.push(resolved === 'true' ? 1 : 0);
  }
  if (exception_type) {
    sql += ` AND e.exception_type = ?`;
    params.push(exception_type);
  }

  sql += ` ORDER BY e.detected_at DESC`;

  const exceptions = db.prepare(sql).all(...params);

  const stats = db.prepare(`
    SELECT
      exception_type,
      SUM(CASE WHEN resolved = 0 THEN 1 ELSE 0 END) as unresolved,
      SUM(CASE WHEN resolved = 1 THEN 1 ELSE 0 END) as resolved,
      COUNT(*) as total
    FROM exception_records
    GROUP BY exception_type
  `).all();

  return c.json({ exceptions, stats });
});

export default app;
