import http from 'http';
import { app } from './routes.js';
import { initDbEngine } from './db/connection.js';
import { initDatabase } from './db/init.js';
import { DB_PATH } from './db/connection.js';

const port = parseInt(process.env.BACKEND_PORT || '8105');
const frontendPort = process.env.FRONTEND_PORT || '3105';

(async () => {
  await initDbEngine();
  await initDatabase();
  console.log('========================================================');
  console.log('燃气服务公司-批量导入后校验换表申请系统');
  console.log('后端服务启动中...');
  console.log(`监听端口: ${port}`);
  console.log(`数据库文件: ${DB_PATH}`);
  console.log(`CORS 白名单: http://localhost:${frontendPort}`);
  console.log('========================================================');

  const server = http.createServer(async (req, res) => {
    try {
      let bodyBuffer = [];
      for await (const chunk of req) bodyBuffer.push(chunk);
      const body = Buffer.concat(bodyBuffer);
      const headersArray = [];
      for (const k of Object.keys(req.headers)) {
        const val = req.headers[k];
        if (Array.isArray(val)) {
          for (const v of val) headersArray.push([k, v]);
        } else if (val !== undefined) {
          headersArray.push([k, val]);
        }
      }
      const url = (req.socket.encrypted ? 'https://' : 'http://') + (req.headers.host || `localhost:${port}`) + req.url;
      const request = new Request(url, {
        method: req.method,
        headers: headersArray,
        body: req.method !== 'GET' && req.method !== 'HEAD' && body.length > 0 ? body : null,
      });
      const webRes = await app.fetch(request);
      res.statusCode = webRes.status;
      webRes.headers.forEach((v, k) => {
        if (k.toLowerCase() === 'content-encoding') return;
        res.setHeader(k, v);
      });
      const respBody = await webRes.arrayBuffer();
      if (respBody.byteLength > 0) res.write(Buffer.from(respBody));
      res.end();
    } catch (e) {
      console.error('Server error:', e);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: false, error: e.message }));
    }
  });

  server.listen(port, '0.0.0.0');
})();
