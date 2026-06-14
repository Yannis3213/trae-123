import { Hono } from 'hono';
import { cors } from 'hono/cors';
import http from 'http';
import { initDatabase } from './db/init.js';
import authRoutes from './routes/auth.js';
import approvalRoutes from './routes/approvals.js';

initDatabase();

const app = new Hono();

app.use('*', cors({
  origin: ['http://localhost:3109', 'http://127.0.0.1:3109'],
  allowHeaders: ['Content-Type', 'Authorization'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true
}));

app.get('/api/health', (c) => {
  return c.json({ code: 0, data: { status: 'ok', time: new Date().toISOString() }, message: '物业服务中心装修审批系统后端服务正常' });
});

app.route('/api/auth', authRoutes);
app.route('/api/approvals', approvalRoutes);

app.notFound((c) => {
  return c.json({ code: 404, message: '接口不存在' }, 404);
});

app.onError((err, c) => {
  console.error('[ERROR]', err);
  return c.json({ code: 500, message: '服务器内部错误：' + err.message }, 500);
});

const PORT = 8109;

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function honoToNodeHandler(honoApp) {
  return async (req, res) => {
    try {
      const protocol = req.socket.encrypted ? 'https' : 'http';
      const url = new URL(req.url, `${protocol}://${req.headers.host}`);

      let body;
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        const buf = await readRequestBody(req);
        if (buf.length > 0) body = buf;
      }

      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (Array.isArray(v)) v.forEach(x => headers.append(k, x));
        else if (v !== undefined) headers.set(k, v);
      }

      const request = new Request(url, {
        method: req.method,
        headers,
        body
      });

      const response = await honoApp.fetch(request);

      res.statusCode = response.status;
      for (const [key, value] of response.headers) {
        if (key.toLowerCase() === 'content-length') continue;
        res.setHeader(key, value);
      }

      if (response.body) {
        const reader = response.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(value);
        }
      }
      res.end();
    } catch (err) {
      console.error('[REQUEST ERROR]', err);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ code: 500, message: String(err?.message || err) }));
    }
  };
}

const server = http.createServer(honoToNodeHandler(app));

server.listen(PORT, '0.0.0.0', () => {
  console.log(`============================================`);
  console.log(`  物业服务中心-月底集中处理装修审批单系统`);
  console.log(`  后端服务已启动`);
  console.log(`  端口: ${PORT}`);
  console.log(`  健康检查: http://localhost:${PORT}/api/health`);
  console.log(`  CORS 白名单: http://localhost:3109`);
  console.log(`============================================`);
});
