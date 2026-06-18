import { Hono } from 'hono';
import { getDb } from '../db/index.js';

const app = new Hono();

app.get('/overview', (c) => {
  const db = getDb();
  const total = db.prepare('SELECT COUNT(*) as cnt FROM requisitions').get().cnt;
  const byStatus = db.prepare('SELECT status, COUNT(*) as count FROM requisitions GROUP BY status').all();
  const byPriority = db.prepare('SELECT priority, COUNT(*) as count FROM requisitions GROUP BY priority').all();
  const byException = db.prepare("SELECT exception_tag, COUNT(*) as count FROM requisitions WHERE exception_tag IS NOT NULL AND exception_tag != '' GROUP BY exception_tag").all();
  const pendingSafetyReview = db.prepare("SELECT COUNT(*) as cnt FROM requisitions WHERE safety_review_status = '未复核' AND status = '待复核'").get().cnt;
  const pendingDeduction = db.prepare("SELECT COUNT(*) as cnt FROM requisitions WHERE inventory_deducted = 0 AND status = '待复核'").get().cnt;

  return c.json({
    total,
    byStatus: Object.fromEntries(byStatus.map(r => [r.status, r.count])),
    byPriority: Object.fromEntries(byPriority.map(r => [r.priority, r.count])),
    byException: Object.fromEntries(byException.map(r => [r.exception_tag, r.count])),
    pendingSafetyReview,
    pendingDeduction
  });
});

app.get('/by-status', (c) => {
  const db = getDb();
  const data = db.prepare('SELECT status, COUNT(*) as count FROM requisitions GROUP BY status').all();
  return c.json(data);
});

app.get('/by-priority', (c) => {
  const db = getDb();
  const data = db.prepare('SELECT priority, COUNT(*) as count FROM requisitions GROUP BY priority').all();
  return c.json(data);
});

app.get('/trend', (c) => {
  const db = getDb();
  const data = db.prepare(`
    SELECT DATE(created_at) as date, COUNT(*) as count
    FROM requisitions
    WHERE created_at >= datetime('now', 'localtime', '-30 days')
    GROUP BY DATE(created_at)
    ORDER BY date ASC
  `).all();
  return c.json(data);
});

export default app;
