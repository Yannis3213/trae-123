const Router = require('koa-router');

const router = new Router();

router.get('/', async (ctx) => {
  const users = await ctx.state.db.query(
    'SELECT id, username, name, role, campus, created_at FROM users ORDER BY id'
  );
  ctx.body = { success: true, data: users };
});

router.get('/roles', async (ctx) => {
  const roles = [
    { value: 'teacher', label: '教务老师' },
    { value: 'headteacher', label: '班主任' },
    { value: 'principal', label: '校区校长' }
  ];
  ctx.body = { success: true, data: roles };
});

router.get('/by-role/:role', async (ctx) => {
  const { role } = ctx.params;
  const users = await ctx.state.db.query(
    'SELECT id, name, role, campus FROM users WHERE role = ? ORDER BY id',
    [role]
  );
  ctx.body = { success: true, data: users };
});

module.exports = router;
