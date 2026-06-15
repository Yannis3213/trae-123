const Koa = require('koa');
const cors = require('@koa/cors');
const { koaBody } = require('koa-body');
const { authMiddleware } = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const applicationRoutes = require('./routes/applications');
const evidenceRoutes = require('./routes/evidence');
const statsRoutes = require('./routes/stats');

require('./db/init');
const seed = require('./db/seed');
seed();

const app = new Koa();

app.use(cors({
    origin: 'http://localhost:3010',
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true
}));

app.use(koaBody({ multipart: true }));

app.use(authMiddleware);

app.use(authRoutes.routes());
app.use(authRoutes.allowedMethods());
app.use(applicationRoutes.routes());
app.use(applicationRoutes.allowedMethods());
app.use(evidenceRoutes.routes());
app.use(evidenceRoutes.allowedMethods());
app.use(statsRoutes.routes());
app.use(statsRoutes.allowedMethods());

const PORT = 8010;
app.listen(PORT, () => {
    console.log('后端服务运行在 http://localhost:8010');
});
