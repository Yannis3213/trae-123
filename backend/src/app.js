const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
const cors = require('koa-cors');

const { init } = require('./db');
const { seed } = require('./seed');
const authRoutes = require('./routes/auth');
const settlementRoutes = require('./routes/settlements');
const reconciliationRoutes = require('./routes/reconciliations');
const paymentRoutes = require('./routes/payments');
const importRoutes = require('./routes/import');

init();
seed();

const app = new Koa();

app.use(cors({
  origin: 'http://localhost:3007',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
}));

app.use(bodyParser({
  jsonLimit: '10mb'
}));

app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    console.error(err);
    ctx.status = err.statusCode || err.status || 500;
    ctx.body = { error: err.message || '服务器内部错误' };
  }
});

app.use(authRoutes.routes());
app.use(authRoutes.allowedMethods());
app.use(settlementRoutes.routes());
app.use(settlementRoutes.allowedMethods());
app.use(reconciliationRoutes.routes());
app.use(reconciliationRoutes.allowedMethods());
app.use(paymentRoutes.routes());
app.use(paymentRoutes.allowedMethods());
app.use(importRoutes.routes());
app.use(importRoutes.allowedMethods());

const PORT = process.env.PORT || 8007;
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});

module.exports = app;
