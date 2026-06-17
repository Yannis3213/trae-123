const fastify = require('fastify')({ logger: false });
const cors = require('@fastify/cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { initDatabase, DB_PATH } = require('./database');

const db = initDatabase();

const JWT_SECRET = 'customs-declaration-super-secret-key-2026';
const JWT_EXPIRES_IN = '24h';

fastify.register(cors, {
  origin: ['http://localhost:3007'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-Token', 'Authorization']
});

fastify.addHook('preHandler', (request, reply, done) => {
  if (request.method !== 'GET' && !request.body) {
    request.body = {};
  }
  done();
});

function authenticate(request, reply) {
  const token = request.headers['x-token'] || request.headers['authorization']?.replace('Bearer ', '');
  if (!token) {
    reply.code(401).send({ code: 401, message: '未登录，请先登录', data: null });
    return null;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id, username, real_name, role, created_at FROM users WHERE id = ?').get(decoded.userId);
    if (!user) {
      reply.code(401).send({ code: 401, message: '用户不存在', data: null });
      return null;
    }
    return user;
  } catch (e) {
    reply.code(401).send({ code: 401, message: '登录已过期，请重新登录', data: null });
    return null;
  }
}

function computeTimeGroups(rows) {
  const now = new Date();
  return rows.map(row => {
    let timeGroup = 'normal';
    let overdue = false;
    let approaching = false;
    if (row.deadline_at) {
      const deadline = new Date(row.deadline_at);
      const diffDays = (deadline - now) / (1000 * 60 * 60 * 24);
      if (diffDays < 0) {
        timeGroup = 'overdue';
        overdue = true;
      } else if (diffDays <= 3) {
        timeGroup = 'approaching';
        approaching = true;
      }
    }
    return { ...row, timeGroup, overdue, approaching };
  });
}

function addProcessingLog(businessId, action, oldStatus, newStatus, oldSub, newSub, remark, operator) {
  const stmt = db.prepare(`
    INSERT INTO processing_logs
    (business_type, business_id, action, old_status, new_status, old_sub_status, new_sub_status, remark, operator_id, operator_name)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run('declaration', businessId, action, oldStatus, newStatus, oldSub, newSub, remark,
    operator ? operator.id : null, operator ? operator.real_name : null);
}

function addAnomalyCause(businessId, causeType, causeDetail, operator) {
  const stmt = db.prepare(`
    INSERT INTO anomaly_causes (business_type, business_id, cause_type, cause_detail, operator_id, operator_name)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  stmt.run('declaration', businessId, causeType, causeDetail,
    operator ? operator.id : null, operator ? operator.real_name : null);
}

const REQUIRED_MATERIALS = [
  { key: 'commercial_invoice', name: '商业发票' },
  { key: 'packing_list', name: '装箱单' },
  { key: 'certificate_of_origin', name: '原产地证明' },
  { key: 'bill_of_lading', name: '提单' }
];

function getMissingMaterials(materialsJson) {
  try {
    const materials = JSON.parse(materialsJson || '{}');
    return REQUIRED_MATERIALS.filter(m => !materials[m.key]).map(m => m.name);
  } catch (e) {
    return REQUIRED_MATERIALS.map(m => m.name);
  }
}

function checkMaterialsComplete(materialsJson) {
  return getMissingMaterials(materialsJson).length === 0;
}

function getAttachmentCount(declarationId) {
  return db.prepare('SELECT COUNT(*) as cnt FROM attachments WHERE business_type = ? AND business_id = ?')
    .get('declaration', declarationId).cnt;
}

function isOverdue(deadlineAt) {
  if (!deadlineAt) return false;
  return new Date(deadlineAt) < new Date();
}

function success(data, message = 'ok') {
  return { code: 0, message, data };
}

function error(code, message) {
  return { code, message, data: null };
}

fastify.get('/', (request, reply) => {
  return {
    name: '外贸公司-月底集中处理报关单证单系统 API',
    version: '1.0.0',
    status: 'running',
    database: DB_PATH
  };
});

fastify.post('/api/auth/login', (request, reply) => {
  const { username, password } = request.body || {};
  if (!username || !password) {
    reply.code(400);
    return error(400, '用户名和密码不能为空');
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user) {
    reply.code(401);
    return error(401, '用户名或密码错误');
  }
  const valid = bcrypt.compareSync(password, user.password);
  if (!valid) {
    reply.code(401);
    return error(401, '用户名或密码错误');
  }
  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
  const userInfo = { id: user.id, username: user.username, real_name: user.real_name, role: user.role, created_at: user.created_at };
  return success({ token, user: userInfo }, '登录成功');
});

fastify.get('/api/auth/me', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;
  return success(user);
});

fastify.get('/api/auth/users', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;
  const users = db.prepare('SELECT id, username, real_name, role, created_at FROM users ORDER BY id').all();
  return success(users);
});

fastify.get('/api/declarations', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  const { status, keyword } = request.query || {};
  let sql = 'SELECT * FROM customs_declarations WHERE 1=1';
  const params = [];

  if (status && status !== 'all') {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (keyword) {
    sql += ' AND (declaration_no LIKE ? OR customer_name LIKE ? OR product_name LIKE ?)';
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }
  sql += ' ORDER BY id DESC';

  const rows = db.prepare(sql).all(...params);
  const enriched = computeTimeGroups(rows).map(r => {
    const materials = JSON.parse(r.materials_json || '{}');
    const missing = getMissingMaterials(r.materials_json);
    const attachmentCount = getAttachmentCount(r.id);
    return { ...r, materials, missing_materials: missing, attachment_count: attachmentCount };
  });
  return success(enriched);
});

fastify.get('/api/declarations/:id', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  const { id } = request.params;
  const decl = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(id);
  if (!decl) {
    reply.code(404);
    return error(404, '报关单证单不存在');
  }

  const enriched = computeTimeGroups([decl])[0];
  enriched.materials = JSON.parse(enriched.materials_json || '{}');
  enriched.missing_materials = getMissingMaterials(decl.materials_json);
  enriched.attachment_count = getAttachmentCount(decl.id);

  const attachments = db.prepare('SELECT * FROM attachments WHERE business_type = ? AND business_id = ? ORDER BY id DESC')
    .all('declaration', id);
  const logs = db.prepare('SELECT * FROM processing_logs WHERE business_type = ? AND business_id = ? ORDER BY id DESC')
    .all('declaration', id);
  const anomalies = db.prepare('SELECT * FROM anomaly_causes WHERE business_type = ? AND business_id = ? ORDER BY id DESC')
    .all('declaration', id);

  return success({
    declaration: enriched,
    attachments,
    processing_logs: logs,
    anomaly_causes: anomalies
  });
});

fastify.post('/api/declarations', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  if (user.role !== '外贸业务员') {
    reply.code(403);
    return error(403, '只有外贸业务员可以创建报关单证单');
  }

  const body = request.body || {};
  const { customer_name, product_name, hs_code, amount, port, destination_country, deadline_at, materials } = body;

  if (!customer_name || !product_name) {
    reply.code(400);
    return error(400, '客户名称和产品名称不能为空');
  }

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM customs_declarations').get();
  const seq = String(countRow.cnt + 1).padStart(3, '0');
  const now = new Date();
  const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const declaration_no = `BG${yearMonth}${seq}`;

  const materialsJson = JSON.stringify(materials || {});
  const subStatus = checkMaterialsComplete(materialsJson) ? '正常' : '缺材料';

  const stmt = db.prepare(`
    INSERT INTO customs_declarations
    (declaration_no, customer_name, product_name, hs_code, amount, port, destination_country,
     deadline_at, status, sub_status, materials_json, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(declaration_no, customer_name, product_name, hs_code || '', amount || 0,
    port || '', destination_country || '', deadline_at || null,
    '待审核', subStatus, materialsJson, user.id);

  const newId = result.lastInsertRowid;
  addProcessingLog(newId, '创建单证', null, '待审核', null, subStatus, '外贸业务员发起单证制作', user);

  if (subStatus === '缺材料') {
    addAnomalyCause(newId, '缺材料', '材料不完整，需要补正', null);
  }

  const decl = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(newId);
  const enriched = computeTimeGroups([decl])[0];
  enriched.materials = JSON.parse(enriched.materials_json || '{}');

  reply.code(201);
  return success(enriched, '创建成功');
});

fastify.put('/api/declarations/:id/materials', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  if (user.role !== '外贸业务员') {
    reply.code(403);
    return error(403, '只有外贸业务员可以补正材料');
  }

  const { id } = request.params;
  const decl = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(id);
  if (!decl) {
    reply.code(404);
    return error(404, '报关单证单不存在');
  }

  const { materials, version } = request.body || {};
  if (version && decl.version !== version) {
    reply.code(409);
    return error(409, '数据版本冲突，请刷新后重试');
  }

  const materialsJson = JSON.stringify(materials || {});
  const isComplete = checkMaterialsComplete(materialsJson);
  const newSubStatus = isComplete ? '正常' : decl.sub_status === '缺材料' ? '缺材料' : decl.sub_status;

  const oldSub = decl.sub_status;
  const stmt = db.prepare(`
    UPDATE customs_declarations SET
      materials_json = ?,
      sub_status = ?,
      version = version + 1,
      updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `);
  stmt.run(materialsJson, newSubStatus, id);

  addProcessingLog(id, '补正材料', decl.status, decl.status, oldSub, newSubStatus,
    isComplete ? '材料补正完成' : '材料已更新（仍有缺失）', user);

  if (!isComplete && decl.sub_status !== '缺材料') {
    addAnomalyCause(id, '缺材料', '材料补正后仍不完整', user);
  }

  const updated = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(id);
  const enriched = computeTimeGroups([updated])[0];
  enriched.materials = JSON.parse(enriched.materials_json || '{}');
  return success(enriched, '材料补正成功');
});

fastify.post('/api/declarations/:id/approve', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  if (user.role !== '单证主管') {
    reply.code(403);
    return error(403, '只有单证主管可以报关校验');
  }

  const { id } = request.params;
  const decl = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(id);
  if (!decl) {
    reply.code(404);
    return error(404, '报关单证单不存在');
  }

  const { version } = request.body || {};
  if (version && decl.version !== version) {
    reply.code(409);
    addAnomalyCause(id, '状态冲突', `乐观锁校验失败：客户端版本v${version}，服务器版本v${decl.version}，请刷新后重试`, null);
    addProcessingLog(id, '报关校验(版本冲突)', decl.status, decl.status, decl.sub_status, '状态冲突', `客户端版本v${version}与服务器版本v${decl.version}不一致`, null);
    db.prepare('UPDATE customs_declarations SET sub_status = ?, version = version + 1 WHERE id = ?').run('状态冲突', id);
    return error(409, '状态冲突，数据版本不一致，请刷新后重试');
  }

  if (decl.status !== '待审核') {
    reply.code(400);
    return error(400, `当前状态为「${decl.status}」，不能报关校验`);
  }

  if (decl.sub_status === '逾期' || isOverdue(decl.deadline_at)) {
    reply.code(422);
    return error(422, '逾期单据不能办理报关校验');
  }

  const attachmentCount = getAttachmentCount(id);
  const missing = getMissingMaterials(decl.materials_json);
  const materialsComplete = missing.length === 0;

  if (!materialsComplete) {
    const msg = `材料不完整，缺少：${missing.join('、')}（附件${attachmentCount}份），不得报关校验`;
    if (decl.sub_status !== '缺材料') {
      db.prepare('UPDATE customs_declarations SET sub_status = ?, version = version + 1 WHERE id = ?').run('缺材料', id);
    }
    addAnomalyCause(id, '缺材料', msg, user);
    addProcessingLog(id, '报关校验(材料不完整)', decl.status, decl.status, decl.sub_status, '缺材料', msg, user);
    reply.code(422);
    return error(422, msg);
  }

  const oldStatus = decl.status;
  const oldSub = decl.sub_status;
  const stmt = db.prepare(`
    UPDATE customs_declarations SET
      status = ?,
      sub_status = ?,
      version = version + 1,
      updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `);
  stmt.run('审核通过', '正常', id);

  addProcessingLog(id, '报关校验', oldStatus, '审核通过', oldSub, '正常', '单证主管报关校验通过（材料完整，附件' + attachmentCount + '份）', user);

  const updated = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(id);
  const enriched = computeTimeGroups([updated])[0];
  enriched.materials = JSON.parse(enriched.materials_json || '{}');
  enriched.missing_materials = [];
  enriched.attachment_count = attachmentCount;
  return success(enriched, '报关校验通过');
});

fastify.post('/api/declarations/:id/reject', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  if (user.role !== '单证主管') {
    reply.code(403);
    return error(403, '只有单证主管可以退回补正');
  }

  const { id } = request.params;
  const decl = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(id);
  if (!decl) {
    reply.code(404);
    return error(404, '报关单证单不存在');
  }

  const { version, reason } = request.body || {};
  if (version && decl.version !== version) {
    reply.code(409);
    addAnomalyCause(id, '状态冲突', `乐观锁校验失败：客户端版本v${version}，服务器版本v${decl.version}，请刷新后重试`, null);
    addProcessingLog(id, '退回补正(版本冲突)', decl.status, decl.status, decl.sub_status, '状态冲突', `客户端版本v${version}与服务器版本v${decl.version}不一致`, null);
    db.prepare('UPDATE customs_declarations SET sub_status = ?, version = version + 1 WHERE id = ?').run('状态冲突', id);
    return error(409, '状态冲突，数据版本不一致，请刷新后重试');
  }

  if (decl.status !== '待审核') {
    reply.code(400);
    return error(400, `当前状态为「${decl.status}」，不能退回补正`);
  }

  if (!reason || !reason.trim()) {
    reply.code(400);
    return error(400, '退回原因不能为空');
  }

  const oldStatus = decl.status;
  const oldSub = decl.sub_status;
  const stmt = db.prepare(`
    UPDATE customs_declarations SET
      sub_status = ?,
      version = version + 1,
      updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `);
  stmt.run('退回补正', id);

  addProcessingLog(id, '退回补正', oldStatus, oldStatus, oldSub, '退回补正', reason, user);
  addAnomalyCause(id, '退回补正', reason, user);

  const updated = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(id);
  const enriched = computeTimeGroups([updated])[0];
  enriched.materials = JSON.parse(enriched.materials_json || '{}');
  enriched.missing_materials = getMissingMaterials(enriched.materials_json);
  enriched.attachment_count = getAttachmentCount(id);
  return success(enriched, '已退回补正');
});

fastify.post('/api/declarations/:id/release', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  if (user.role !== '业务经理') {
    reply.code(403);
    return error(403, '只有业务经理可以放行回写');
  }

  const { id } = request.params;
  const decl = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(id);
  if (!decl) {
    reply.code(404);
    return error(404, '报关单证单不存在');
  }

  const { version } = request.body || {};
  if (version && decl.version !== version) {
    reply.code(409);
    addAnomalyCause(id, '状态冲突', `乐观锁校验失败：客户端版本v${version}，服务器版本v${decl.version}，请刷新后重试`, null);
    addProcessingLog(id, '放行回写(版本冲突)', decl.status, decl.status, decl.sub_status, '状态冲突', `客户端版本v${version}与服务器版本v${decl.version}不一致`, null);
    db.prepare('UPDATE customs_declarations SET sub_status = ?, version = version + 1 WHERE id = ?').run('状态冲突', id);
    return error(409, '状态冲突，数据版本不一致，请刷新后重试');
  }

  if (decl.status !== '审核通过') {
    reply.code(400);
    return error(400, `当前状态为「${decl.status}」，不能放行回写`);
  }

  const oldStatus = decl.status;
  const oldSub = decl.sub_status;
  const stmt = db.prepare(`
    UPDATE customs_declarations SET
      status = ?,
      version = version + 1,
      updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `);
  stmt.run('已同步', id);

  addProcessingLog(id, '放行回写', oldStatus, '已同步', oldSub, oldSub, '业务经理确认放行回写', user);

  const updated = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(id);
  const enriched = computeTimeGroups([updated])[0];
  enriched.materials = JSON.parse(enriched.materials_json || '{}');
  enriched.missing_materials = getMissingMaterials(enriched.materials_json);
  enriched.attachment_count = getAttachmentCount(id);
  return success(enriched, '放行回写成功');
});

fastify.post('/api/declarations/batch', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  const body = request.body || {};
  const action = body.action;
  let items = body.items || [];
  let ids = body.ids || [];

  if (items.length > 0 && Array.isArray(items)) {
    ids = items.map(it => it.id);
  }

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    reply.code(400);
    return error(400, '请选择要处理的报关单证单');
  }
  if (!action) {
    reply.code(400);
    return error(400, '请指定批量操作类型');
  }

  if (action === 'approve' && user.role !== '单证主管') {
    reply.code(403);
    return error(403, '只有单证主管可以批量报关校验');
  }
  if (action === 'release' && user.role !== '业务经理') {
    reply.code(403);
    return error(403, '只有业务经理可以批量放行回写');
  }

  const versionMap = {};
  items.forEach(it => { versionMap[it.id] = it.version; });

  const successes = [];
  const failures = [];

  const badIds = new Set();
  if (items.length > 0) {
    for (const it of items) {
      if (!it || !it.id || it.version === undefined || it.version === null) {
        failures.push({
          id: it ? it.id : null,
          declaration_no: 'UNKNOWN',
          reason: '缺少报关单证单 id 或 version 参数，请刷新页面后重新选择再批量操作',
          cause_type: '状态冲突'
        });
        if (it && it.id) badIds.add(it.id);
      }
    }
  }

  const validIds = ids.filter(id => !badIds.has(id));
  if (validIds.length === 0) {
    const stats = {
      total: ids.length,
      successCount: successes.length,
      failureCount: failures.length
    };
    return success({ successes, failures, stats }, '批量处理完成');
  }

  const placeholders = validIds.map(() => '?').join(',');
  const decls = db.prepare(`SELECT * FROM customs_declarations WHERE id IN (${placeholders}) ORDER BY id`).all(...validIds);

  for (const decl of decls) {
    try {
      const clientVersion = versionMap[decl.id];

      if (items.length > 0 && (clientVersion === undefined || clientVersion === null)) {
        const msg = `请求缺少报关单证单 version 参数，请刷新页面后重新操作`;
        failures.push({ id: decl.id, declaration_no: decl.declaration_no, reason: msg, cause_type: '状态冲突' });
        addProcessingLog(decl.id, action === 'approve' ? '批量报关校验(缺少version)' : '批量放行回写(缺少version)',
          decl.status, decl.status, decl.sub_status, decl.sub_status, msg, null);
        continue;
      }

      if (clientVersion !== undefined && clientVersion !== null && decl.version !== clientVersion) {
        const msg = `客户端版本v${clientVersion}与服务器版本v${decl.version}不一致，请刷新后重试`;
        failures.push({ id: decl.id, declaration_no: decl.declaration_no, reason: msg, cause_type: '状态冲突' });
        if (decl.sub_status !== '状态冲突') {
          db.prepare('UPDATE customs_declarations SET sub_status = ?, version = version + 1 WHERE id = ?').run('状态冲突', decl.id);
        }
        addAnomalyCause(decl.id, '状态冲突', `批量处理版本冲突：${msg}`, null);
        addProcessingLog(decl.id, action === 'approve' ? '批量报关校验(版本冲突)' : '批量放行回写(版本冲突)',
          decl.status, decl.status, decl.sub_status, '状态冲突', msg, null);
        continue;
      }

      if (decl.sub_status === '状态冲突') {
        const msg = '当前处于状态冲突，请先进入详情页刷新确认数据后再操作';
        failures.push({ id: decl.id, declaration_no: decl.declaration_no, reason: msg, cause_type: '状态冲突' });
        addProcessingLog(decl.id, action === 'approve' ? '批量报关校验(状态冲突跳过)' : '批量放行回写(状态冲突跳过)',
          decl.status, decl.status, decl.sub_status, decl.sub_status, '状态冲突单据已跳过批量处理，请单独确认', null);
        continue;
      }

      if (action === 'approve') {
        if (decl.status !== '待审核') {
          failures.push({ id: decl.id, declaration_no: decl.declaration_no, reason: `当前状态为「${decl.status}」，不能报关校验`, cause_type: '状态不匹配' });
          continue;
        }
        if (decl.sub_status === '逾期' || isOverdue(decl.deadline_at)) {
          failures.push({ id: decl.id, declaration_no: decl.declaration_no, reason: '逾期单据不能办理报关校验', cause_type: '逾期' });
          const firstTimeOverdue = decl.sub_status !== '逾期';
          if (firstTimeOverdue) {
            db.prepare('UPDATE customs_declarations SET sub_status = ?, version = version + 1 WHERE id = ?').run('逾期', decl.id);
          }
          addAnomalyCause(decl.id, '逾期', firstTimeOverdue ? '批量处理时检测到逾期，已自动标记' : '批量处理时再次确认逾期单据，自动拦截', null);
          addProcessingLog(decl.id, '批量报关校验(逾期拦截)', decl.status, decl.status, decl.sub_status, '逾期', '逾期单据自动拦截', null);
          continue;
        }
        const attachmentCount = getAttachmentCount(decl.id);
        const missing = getMissingMaterials(decl.materials_json);
        if (missing.length > 0) {
          const msg = `材料不完整，缺少：${missing.join('、')}（附件${attachmentCount}份），不得报关校验`;
          failures.push({ id: decl.id, declaration_no: decl.declaration_no, reason: msg, cause_type: '缺材料' });
          const firstTimeMissing = decl.sub_status !== '缺材料';
          if (firstTimeMissing) {
            db.prepare('UPDATE customs_declarations SET sub_status = ?, version = version + 1 WHERE id = ?').run('缺材料', decl.id);
          }
          addAnomalyCause(decl.id, '缺材料', msg, user);
          addProcessingLog(decl.id, '批量报关校验(材料不完整)', decl.status, decl.status, decl.sub_status, '缺材料', msg, user);
          continue;
        }

        db.prepare(`
          UPDATE customs_declarations SET status = ?, sub_status = ?, version = version + 1, updated_at = datetime('now', 'localtime')
          WHERE id = ?
        `).run('审核通过', '正常', decl.id);
        addProcessingLog(decl.id, '批量报关校验', decl.status, '审核通过', decl.sub_status, '正常', '月底批量报关校验通过（材料完整）', user);

        const updated = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(decl.id);
        const enriched = computeTimeGroups([updated])[0];
        enriched.materials = JSON.parse(enriched.materials_json || '{}');
        enriched.missing_materials = [];
        enriched.attachment_count = attachmentCount;
        successes.push(enriched);
      } else if (action === 'release') {
        if (decl.status !== '审核通过') {
          failures.push({ id: decl.id, declaration_no: decl.declaration_no, reason: `当前状态为「${decl.status}」，不能放行回写`, cause_type: '状态不匹配' });
          continue;
        }
        if (isOverdue(decl.deadline_at)) {
          failures.push({ id: decl.id, declaration_no: decl.declaration_no, reason: '逾期单据不能放行回写', cause_type: '逾期' });
          continue;
        }
        db.prepare(`
          UPDATE customs_declarations SET status = ?, version = version + 1, updated_at = datetime('now', 'localtime')
          WHERE id = ?
        `).run('已同步', decl.id);
        addProcessingLog(decl.id, '批量放行回写', decl.status, '已同步', decl.sub_status, decl.sub_status, '月底批量放行回写', user);

        const updated = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(decl.id);
        const enriched = computeTimeGroups([updated])[0];
        enriched.materials = JSON.parse(enriched.materials_json || '{}');
        enriched.missing_materials = getMissingMaterials(enriched.materials_json);
        enriched.attachment_count = getAttachmentCount(decl.id);
        successes.push(enriched);
      } else {
        failures.push({ id: decl.id, declaration_no: decl.declaration_no, reason: '未知操作类型', cause_type: '未知' });
      }
    } catch (e) {
      failures.push({ id: decl.id, declaration_no: decl.declaration_no, reason: e.message || '处理失败', cause_type: '系统错误' });
    }
  }

  const stats = {
    total: ids.length,
    successCount: successes.length,
    failureCount: failures.length
  };

  return success({ successes, failures, stats }, '批量处理完成');
});

fastify.get('/api/declarations/:id/attachments', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  const { id } = request.params;
  const attachments = db.prepare('SELECT * FROM attachments WHERE business_type = ? AND business_id = ? ORDER BY id DESC')
    .all('declaration', id);
  return success(attachments);
});

fastify.post('/api/declarations/:id/attachments', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  const { id } = request.params;
  const decl = db.prepare('SELECT * FROM customs_declarations WHERE id = ?').get(id);
  if (!decl) {
    reply.code(404);
    return error(404, '报关单证单不存在');
  }

  const { file_name, file_size, file_type } = request.body || {};
  if (!file_name) {
    reply.code(400);
    return error(400, '文件名不能为空');
  }

  const stmt = db.prepare(`
    INSERT INTO attachments (business_type, business_id, file_name, file_size, file_type, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run('declaration', id, file_name, file_size || 0, file_type || 'application/octet-stream', user.id);

  const newAttachment = db.prepare('SELECT * FROM attachments WHERE id = ?').get(result.lastInsertRowid);
  addProcessingLog(id, '上传附件', decl.status, decl.status, decl.sub_status, decl.sub_status, `上传附件：${file_name}`, user);

  reply.code(201);
  return success(newAttachment, '附件上传成功');
});

fastify.get('/api/declarations/:id/logs', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  const { id } = request.params;
  const logs = db.prepare('SELECT * FROM processing_logs WHERE business_type = ? AND business_id = ? ORDER BY id DESC')
    .all('declaration', id);
  return success(logs);
});

fastify.get('/api/declarations/:id/anomaly-causes', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  const { id } = request.params;
  const anomalies = db.prepare('SELECT * FROM anomaly_causes WHERE business_type = ? AND business_id = ? ORDER BY id DESC')
    .all('declaration', id);
  return success(anomalies);
});

fastify.get('/api/stats/summary', (request, reply) => {
  const user = authenticate(request, reply);
  if (!user) return;

  const total = db.prepare('SELECT COUNT(*) as cnt FROM customs_declarations').get().cnt;
  const pending = db.prepare("SELECT COUNT(*) as cnt FROM customs_declarations WHERE status = '待审核'").get().cnt;
  const approved = db.prepare("SELECT COUNT(*) as cnt FROM customs_declarations WHERE status = '审核通过'").get().cnt;
  const synced = db.prepare("SELECT COUNT(*) as cnt FROM customs_declarations WHERE status = '已同步'").get().cnt;

  const overdueRows = db.prepare("SELECT * FROM customs_declarations WHERE status != '已同步'").all();
  const overdue = computeTimeGroups(overdueRows).filter(r => r.overdue).length;
  const approaching = computeTimeGroups(overdueRows).filter(r => r.approaching).length;

  const missingMaterials = db.prepare("SELECT COUNT(*) as cnt FROM customs_declarations WHERE sub_status = '缺材料'").get().cnt;
  const rejected = db.prepare("SELECT COUNT(*) as cnt FROM customs_declarations WHERE sub_status = '退回补正'").get().cnt;
  const conflict = db.prepare("SELECT COUNT(*) as cnt FROM customs_declarations WHERE sub_status = '状态冲突'").get().cnt;

  return success({
    total,
    pending,
    approved,
    synced,
    overdue,
    approaching,
    missing_materials: missingMaterials,
    rejected,
    conflict
  });
});

const start = async () => {
  try {
    await fastify.listen({ port: 8007, host: '0.0.0.0' });
    console.log('============================================================');
    console.log('外贸公司-月底集中处理报关单证单系统 API Server');
    console.log('数据库已初始化:', DB_PATH);
    console.log('服务地址: http://localhost:8007');
    console.log('============================================================');
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
