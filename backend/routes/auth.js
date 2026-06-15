const Router = require('koa-router');
const db = require('../db/init');

const router = new Router({ prefix: '/api/auth' });

router.post('/login', (ctx) => {
    const { username, password } = ctx.request.body;
    if (!username || !password) {
        ctx.status = 400;
        ctx.body = { error: '用户名和密码不能为空' };
        return;
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);
    if (!user) {
        ctx.status = 401;
        ctx.body = { error: '用户名或密码错误' };
        return;
    }

    const token = Buffer.from(`${username}:${password}`).toString('base64');
    ctx.body = {
        token,
        user: {
            id: user.id,
            username: user.username,
            display_name: user.display_name,
            role: user.role
        }
    };
});

router.get('/me', (ctx) => {
    const user = ctx.state.user;
    ctx.body = {
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        role: user.role
    };
});

module.exports = router;
