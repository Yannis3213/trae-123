const Router = require('koa-router');

const router = new Router();

router.get('/', async (ctx) => {
  const { keyword, subject, grade, page = 1, pageSize = 20 } = ctx.query;
  const offset = (page - 1) * pageSize;

  let sql = 'SELECT * FROM textbooks WHERE 1=1';
  const params = [];

  if (keyword) {
    sql += ' AND (name LIKE ? OR isbn LIKE ?)';
    params.push(`%${keyword}%`, `%${keyword}%`);
  }
  if (subject) {
    sql += ' AND subject = ?';
    params.push(subject);
  }
  if (grade) {
    sql += ' AND grade = ?';
    params.push(grade);
  }

  sql += ' ORDER BY id DESC LIMIT ? OFFSET ?';
  params.push(parseInt(pageSize), offset);

  const list = await ctx.state.db.query(sql, params);

  let countSql = 'SELECT COUNT(*) as total FROM textbooks WHERE 1=1';
  const countParams = params.slice(0, -2);
  const { total } = await ctx.state.db.queryOne(countSql, countParams);

  ctx.body = {
    success: true,
    data: {
      list,
      total,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    }
  };
});

router.post('/', async (ctx) => {
  const { isbn, name, subject, grade, publisher, price, stock } = ctx.request.body;

  const result = await ctx.state.db.execute(`
    INSERT INTO textbooks (isbn, name, subject, grade, publisher, price, stock)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [isbn, name, subject, grade, publisher, price || 0, stock || 0]);

  ctx.body = { success: true, data: { id: result.lastInsertRowid }, message: '添加成功' };
});

router.put('/:id', async (ctx) => {
  const { id } = ctx.params;
  const { isbn, name, subject, grade, publisher, price, stock } = ctx.request.body;

  await ctx.state.db.execute(`
    UPDATE textbooks SET isbn = ?, name = ?, subject = ?, grade = ?,
    publisher = ?, price = ?, stock = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [isbn, name, subject, grade, publisher, price || 0, stock || 0, id]);

  ctx.body = { success: true, message: '更新成功' };
});

router.delete('/:id', async (ctx) => {
  const { id } = ctx.params;
  await ctx.state.db.execute('DELETE FROM textbooks WHERE id = ?', [id]);
  ctx.body = { success: true, message: '删除成功' };
});

module.exports = router;
