const db = require('../db/init');

async function authMiddleware(ctx, next) {
    if (ctx.path === '/api/auth/login' && ctx.method === 'POST') {
        return await next();
    }

    const authHeader = ctx.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        ctx.status = 401;
        ctx.body = { error: '未提供认证令牌' };
        return;
    }

    const token = authHeader.slice(7);
    try {
        const decoded = Buffer.from(token, 'base64').toString('utf-8');
        const [username, password] = decoded.split(':');

        const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);
        if (!user) {
            ctx.status = 401;
            ctx.body = { error: '无效的认证令牌' };
            return;
        }

        ctx.state.user = {
            id: user.id,
            username: user.username,
            display_name: user.display_name,
            role: user.role
        };
        await next();
    } catch (e) {
        ctx.status = 401;
        ctx.body = { error: '无效的认证令牌' };
    }
}

function requireRole(...roles) {
    return async function (ctx, next) {
        const user = ctx.state.user;
        if (!user) {
            ctx.status = 401;
            ctx.body = { error: '未认证' };
            return;
        }
        if (!roles.includes(user.role)) {
            ctx.status = 403;
            ctx.body = { error: '无权限执行此操作' };
            return;
        }
        await next();
    };
}

module.exports = { authMiddleware, requireRole };
