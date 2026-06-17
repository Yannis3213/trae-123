import { Hono } from 'hono';
import { ensureDb, dbPrepare } from './_db-helper.js';

export const auditRoutes = new Hono();

auditRoutes.get('/order/:orderId', async (c) => {
  const { db } = await ensureDb();
  const orderId = parseInt(c.req.param('orderId'));
  const sO = dbPrepare(db, 'SELECT order_no FROM inspection_orders WHERE id = ?');
  const order = sO.get(orderId);
  sO.free();
  if (!order) return c.json({ code: 404, message: '巡检整改单不存在' }, 404);
  const sA = dbPrepare(db, `SELECT * FROM audit_trails WHERE order_id = ? ORDER BY id DESC`);
  const trails = sA.all(orderId);
  sA.free();
  return c.json({ code: 0, data: { order_no: order.order_no, trails } });
});

auditRoutes.get('/batch/:batchId', async (c) => {
  const { db } = await ensureDb();
  const batchId = parseInt(c.req.param('batchId'));
  const sB = dbPrepare(db, 'SELECT batch_no FROM batch_imports WHERE id = ?');
  const batch = sB.get(batchId);
  sB.free();
  if (!batch) return c.json({ code: 404, message: '批次不存在' }, 404);
  const sA = dbPrepare(db, `SELECT * FROM batch_audits WHERE batch_id = ? ORDER BY id DESC`);
  const audits = sA.all(batchId);
  sA.free();
  return c.json({ code: 0, data: { batch_no: batch.batch_no, audits } });
});

auditRoutes.get('/all', async (c) => {
  const { db } = await ensureDb();
  const { page = '1', size = '50', type = 'order' } = c.req.query();
  const pageNum = parseInt(page) || 1;
  const pageSize = parseInt(size) || 50;
  const offset = (pageNum - 1) * pageSize;

  if (type === 'batch') {
    const sT = dbPrepare(db, 'SELECT COUNT(*) as c FROM batch_audits');
    const total = sT.get()?.c || 0;
    sT.free();
    const sL = dbPrepare(db, `
      SELECT ba.*, b.batch_no
      FROM batch_audits ba
      LEFT JOIN batch_imports b ON ba.batch_id = b.id
      ORDER BY ba.id DESC LIMIT ? OFFSET ?
    `);
    const list = sL.all(pageSize, offset);
    sL.free();
    return c.json({ code: 0, data: { list, total, page: pageNum, size: pageSize } });
  }

  const sT = dbPrepare(db, 'SELECT COUNT(*) as c FROM audit_trails');
  const total = sT.get()?.c || 0;
  sT.free();
  const sL = dbPrepare(db, `
    SELECT at.*, io.order_no, io.title
    FROM audit_trails at
    LEFT JOIN inspection_orders io ON at.order_id = io.id
    ORDER BY at.id DESC LIMIT ? OFFSET ?
  `);
  const list = sL.all(pageSize, offset);
  sL.free();
  return c.json({ code: 0, data: { list, total, page: pageNum, size: pageSize } });
});
