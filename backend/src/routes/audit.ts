import { Hono } from 'hono';
import db from '../db.js';
import { authMiddleware, AuthContext } from '../middleware.js';
import { ROLES } from '../constants.js';

const app = new Hono();
app.use('*', authMiddleware);

app.get('/', async (c: AuthContext) => {
  const user = c.user!;
  const { approval_id, page = 1, page_size = 50 } = c.req.query();

  let whereClause: string[] = [];
  let params: any[] = [];

  if (approval_id) {
    whereClause.push('approval_id = ?');
    params.push(Number(approval_id));
  }

  if (user.role === ROLES.REGISTRAR) {
    const approvals = db.prepare('SELECT id FROM approval_forms WHERE created_by = ?').all(user.userId) as any[];
    const approvalIds = approvals.map(a => a.id);
    if (approvalIds.length > 0) {
      const placeholders = approvalIds.map(() => '?').join(',');
      whereClause.push(`(approval_id IN (${placeholders}) OR module = '认证')`);
      params.push(...approvalIds);
    } else {
      whereClause.push("module = '认证'");
    }
  }

  const where = whereClause.length ? `WHERE ${whereClause.join(' AND ')}` : '';

  const totalRow = db.prepare(`SELECT COUNT(*) as total FROM audit_logs ${where}`).get(...params) as any;

  const offset = (Number(page) - 1) * Number(page_size);
  const rows = db.prepare(`
    SELECT * FROM audit_logs
    ${where}
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(page_size), offset) as any[];

  return c.json({
    code: 0,
    data: {
      list: rows,
      total: Number(totalRow.total),
      page: Number(page),
      page_size: Number(page_size)
    }
  });
});

export default app;
