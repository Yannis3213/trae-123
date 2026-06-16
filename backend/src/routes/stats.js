const Router = require('koa-router');

const router = new Router();

router.get('/overview', async (ctx) => {
  const { campus, grade } = ctx.query;

  let sql = 'SELECT status, COUNT(*) as count FROM requisitions WHERE 1=1';
  const params = [];

  if (campus) {
    sql += ' AND campus = ?';
    params.push(campus);
  }
  if (grade) {
    sql += ' AND grade = ?';
    params.push(grade);
  }

  sql += ' GROUP BY status';

  const statusCounts = await ctx.state.db.query(sql, params);

  const stats = {
    pending: 0,
    abnormal: 0,
    completed: 0,
    total: 0
  };

  for (const item of statusCounts) {
    stats[item.status] = item.count;
    stats.total += item.count;
  }

  let qtySql = `
    SELECT
      SUM(total_quantity) as total_qty,
      SUM(received_quantity) as received_qty,
      SUM(abnormal_quantity) as abnormal_qty,
      SUM(backorder_quantity) as backorder_qty
    FROM requisitions WHERE 1=1
  `;
  const qtyParams = [];

  if (campus) {
    qtySql += ' AND campus = ?';
    qtyParams.push(campus);
  }
  if (grade) {
    qtySql += ' AND grade = ?';
    qtyParams.push(grade);
  }

  const qtyStats = await ctx.state.db.queryOne(qtySql, qtyParams) || {};

  const textbookStats = await ctx.state.db.queryOne(`
    SELECT
      COUNT(*) as total_textbooks,
      SUM(stock) as total_stock,
      SUM(CASE WHEN stock < 50 THEN 1 ELSE 0 END) as low_stock_count
    FROM textbooks
  `, []);

  ctx.body = {
    success: true,
    data: {
      requisition_count: {
        ...stats,
        ...qtyStats
      },
      textbook: textbookStats
    }
  };
});

router.get('/by-status', async (ctx) => {
  const { campus, grade, group_by = 'campus' } = ctx.query;

  let groupField = group_by === 'grade' ? 'grade' : 'campus';

  let sql = `
    SELECT
      ${groupField} as group_name,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_count,
      SUM(CASE WHEN status = 'abnormal' THEN 1 ELSE 0 END) as abnormal_count,
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count,
      COUNT(*) as total_count
    FROM requisitions
    WHERE 1=1
  `;
  const params = [];

  if (campus && groupField !== 'campus') {
    sql += ' AND campus = ?';
    params.push(campus);
  }
  if (grade && groupField !== 'grade') {
    sql += ' AND grade = ?';
    params.push(grade);
  }

  sql += ` GROUP BY ${groupField} ORDER BY group_name`;

  const list = await ctx.state.db.query(sql, params);

  ctx.body = {
    success: true,
    data: list
  };
});

module.exports = router;
